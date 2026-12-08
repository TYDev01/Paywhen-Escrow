import { BadRequestException, Injectable, NotImplementedException, ServiceUnavailableException } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { moneyFromDecimalString, serializeMoney } from "@escrow/core";
import { PrismaService } from "../prisma/prisma.service";
import { LedgerService } from "../ledger/ledger.service";
import { PaymentsService } from "../payments/payments.service";
import { NotificationsService } from "../notifications/notifications.service";
import { generateReference } from "../common/reference";
import { walletCode } from "../common/accounts";
import { lockUser } from "../common/tx-state";
import type { FundWalletDto } from "./dto";
import { BankTransferService } from "./bank-transfer.service";

const CURRENCY = "NGN";
const MIN_MINOR = 100n; // ₦1.00
const MAX_MINOR = 5_000_000_00n; // ₦5,000,000.00 per top-up
// Test money is still capped so the sandbox can't be used to mint unlimited balances.
const SANDBOX_DAILY_MAX_MINOR = 10_000_000_00n; // ₦10,000,000.00 per user per 24h

// The user's spendable balance lives in a per-user LIABILITY account (the
// platform owes the user their deposited funds). Funds enter from a clearing
// ASSET account. Balances are always DERIVED from these ledger postings.
const CLEARING_CODE = `sandbox:clearing:${CURRENCY}`;

@Injectable()
export class WalletService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ledger: LedgerService,
    private readonly payments: PaymentsService,
    private readonly notifications: NotificationsService,
    private readonly bankTransfer: BankTransferService,
  ) {}

  async getWallet(userId: string) {
    const caps = this.payments.capabilities();
    const [balanceMinor, deposits, bankAccount] = await Promise.all([
      this.ledger.balanceFor(walletCode(userId)),
      this.prisma.walletDeposit.findMany({
        where: { userId },
        orderBy: { createdAt: "desc" },
        take: 20,
      }),
      this.bankTransfer.getBankAccount(),
    ]);
    // A configured bank account means funding is by manual bank transfer, which
    // takes precedence over the sandbox's instant test money.
    const fundingMethod = bankAccount ? "bank_transfer" : caps.sandbox ? "sandbox" : null;
    return {
      currency: CURRENCY,
      balanceMinor,
      fundingEnabled: fundingMethod !== null,
      fundingMethod,
      testMode: fundingMethod === "sandbox",
      provider: caps.provider,
      reason: fundingMethod ? undefined : "Wallet funding isn’t available yet. Please check back soon.",
      bankAccount,
      deposits: deposits.map((d) => ({
        id: d.id,
        reference: d.reference,
        amountMinor: d.amountMinor,
        declaredMinor: d.declaredMinor ?? d.amountMinor,
        currency: d.currency,
        status: d.status,
        provider: d.provider,
        senderName: d.senderName,
        rejectionReason: d.rejectionReason,
        createdAt: d.createdAt,
      })),
    };
  }

  async fund(userId: string, dto: FundWalletDto) {
    let amountMinor: bigint;
    try {
      amountMinor = BigInt(serializeMoney(moneyFromDecimalString(dto.amount, CURRENCY)).amount);
    } catch {
      throw new BadRequestException("Enter a valid amount.");
    }
    if (amountMinor < MIN_MINOR) throw new BadRequestException("The minimum top-up is ₦1.");
    if (amountMinor > MAX_MINOR) throw new BadRequestException("The maximum top-up is ₦5,000,000.");

    if (await this.bankTransfer.getBankAccount()) {
      throw new BadRequestException("Fund your wallet by bank transfer using the account details on your Wallet page.");
    }
    const caps = this.payments.capabilities();
    if (!caps.sandbox && !caps.liveMoneyMovementEnabled) {
      throw new ServiceUnavailableException(caps.reason ?? "Funding is not available.");
    }
    if (!caps.sandbox && caps.liveMoneyMovementEnabled) {
      // A real provider would create a payment intent and credit the wallet on a
      // verified webhook. That path isn't wired in this build.
      throw new NotImplementedException("Live wallet funding is not available in this build.");
    }

    // Sandbox (test) deposit: settle immediately and post to the ledger.
    await this.prisma.$transaction(async (tx) => {
      // Serialize this user's deposits so the daily cap can't be raced.
      await lockUser(tx, userId);
      const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
      const today = await tx.walletDeposit.aggregate({
        where: { userId, provider: "sandbox", status: "SUCCEEDED", createdAt: { gte: since } },
        _sum: { amountMinor: true },
      });
      if ((today._sum.amountMinor ?? 0n) + amountMinor > SANDBOX_DAILY_MAX_MINOR) {
        throw new BadRequestException("Test-mode funding is limited to ₦10,000,000 per 24 hours.");
      }
      const deposit = await tx.walletDeposit.create({
        data: {
          reference: generateReference("DEP"),
          userId,
          amountMinor,
          currency: CURRENCY,
          status: "SUCCEEDED",
          provider: "sandbox",
          providerRef: `sbx_${randomUUID()}`,
        },
      });
      await this.ledger.postEntry(
        {
          reference: deposit.reference,
          idempotencyKey: `wallet-deposit:${deposit.id}`,
          postings: [
            { accountCode: CLEARING_CODE, accountType: "ASSET", direction: "DEBIT", amountMinor, currency: CURRENCY },
            { accountCode: walletCode(userId), accountType: "LIABILITY", direction: "CREDIT", amountMinor, currency: CURRENCY },
          ],
        },
        tx,
      );
      await this.notifications.notify(
        userId,
        {
          type: "wallet.funded",
          title: "Wallet funded",
          body: `Your wallet was credited with ₦${dto.amount} (test mode).`,
          data: { depositId: deposit.id, amountMinor: amountMinor.toString() },
        },
        tx,
      );
    });

    return this.getWallet(userId);
  }
}
