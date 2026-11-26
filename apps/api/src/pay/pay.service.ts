import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { assertTransition, signedEffect, formatMoney, money, type AccountType } from "@escrow/core";
import { PrismaService } from "../prisma/prisma.service";
import { LedgerService } from "../ledger/ledger.service";
import { NotificationsService } from "../notifications/notifications.service";
import type { AuthUser } from "../common/decorators/current-user.decorator";

function walletCode(userId: string): string {
  return `user:wallet:${userId}`;
}

@Injectable()
export class PayService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ledger: LedgerService,
    private readonly notifications: NotificationsService,
  ) {}

  /** Public summary for a payment link (no auth). Leaks no buyer details. */
  async summary(reference: string) {
    const tx = await this.prisma.transaction.findUnique({
      where: { reference: reference.trim() },
      include: { agreement: { include: { seller: { select: { displayName: true } } } } },
    });
    if (!tx) throw new NotFoundException("No escrow found for this link.");
    const ag = tx.agreement;
    const open = ag.buyerId == null;
    const fundable = tx.state === "DRAFT" || tx.state === "AWAITING_PAYMENT";
    return {
      reference: tx.reference,
      title: ag.title,
      description: ag.description,
      amountMinor: ag.amountMinor.toString(),
      currency: ag.currency,
      sellerName: ag.seller.displayName,
      state: tx.state,
      open,
      payable: fundable && ag.currency === "NGN",
      alreadyFunded: !fundable,
    };
  }

  private async walletBalance(db: Prisma.TransactionClient, userId: string): Promise<bigint> {
    const account = await db.ledgerAccount.findUnique({
      where: { code: walletCode(userId) },
      include: { postings: true },
    });
    if (!account) return 0n;
    return account.postings.reduce(
      (sum, p) =>
        sum +
        signedEffect(account.type as AccountType, {
          accountId: account.id,
          direction: p.direction as "DEBIT" | "CREDIT",
          amount: p.amountMinor,
          currency: p.currency as never,
        }),
      0n,
    );
  }

  /** Claim (if open) and fund an escrow from the caller's NGN wallet. */
  async pay(reference: string, user: AuthUser) {
    const tx = await this.prisma.transaction.findUnique({
      where: { reference: reference.trim() },
      include: { agreement: { include: { currentVersion: true } } },
    });
    if (!tx || !tx.agreement.currentVersion) throw new NotFoundException("No escrow found for this link.");
    const ag = tx.agreement;

    if (ag.currency !== "NGN") throw new BadRequestException("Only NGN escrows can be paid from your wallet right now.");
    if (ag.sellerId === user.id) throw new BadRequestException("You can’t pay your own escrow.");
    if (ag.buyerId && ag.buyerId !== user.id) throw new ConflictException("This escrow already has a buyer.");
    if (tx.state !== "DRAFT" && tx.state !== "AWAITING_PAYMENT") {
      throw new ConflictException(`This escrow can’t be paid right now (status: ${tx.state.toLowerCase()}).`);
    }

    const amount = ag.amountMinor;
    const preBalance = await this.ledger.balanceFor(walletCode(user.id));
    if (preBalance < amount) {
      throw new BadRequestException("Insufficient wallet balance. Fund your wallet and try again.");
    }

    const versionId = tx.agreement.currentVersion.id;
    await this.prisma.$transaction(async (db) => {
      // Serialize concurrent payments for this escrow.
      await db.$queryRaw`SELECT id FROM "Transaction" WHERE id = ${tx.id} FOR UPDATE`;
      const fresh = await db.transaction.findUniqueOrThrow({ where: { id: tx.id } });

      const history: Prisma.TransactionStateChangeCreateWithoutTransactionInput[] = [];
      let state = fresh.state;

      // Attach the buyer to an open escrow and bring it to AWAITING_PAYMENT.
      if (ag.buyerId == null) {
        await db.escrowAgreement.update({ where: { id: ag.id }, data: { buyerId: user.id } });
      }
      await db.agreementAcceptance.upsert({
        where: { versionId_userId: { versionId, userId: user.id } },
        update: {},
        create: { versionId, userId: user.id, role: "BUYER" },
      });
      if (state === "DRAFT") {
        history.push(
          { fromState: "DRAFT", toState: "PENDING_COUNTERPARTY_ACCEPTANCE", actorId: user.id, reason: "Buyer attached via payment link" },
          { fromState: "PENDING_COUNTERPARTY_ACCEPTANCE", toState: "AWAITING_PAYMENT", actorId: user.id, reason: "Both parties accepted the terms" },
        );
        state = "AWAITING_PAYMENT";
      }
      if (state !== "AWAITING_PAYMENT") {
        throw new ConflictException(`This escrow can’t be paid right now (status: ${state.toLowerCase()}).`);
      }

      // Re-check balance under the lock to avoid double-spend.
      if ((await this.walletBalance(db, user.id)) < amount) {
        throw new BadRequestException("Insufficient wallet balance. Fund your wallet and try again.");
      }

      // AWAITING_PAYMENT -> PAYMENT_PROCESSING -> FUNDED (last hop is system-driven).
      assertTransition("AWAITING_PAYMENT", "PAYMENT_PROCESSING", {});
      assertTransition("PAYMENT_PROCESSING", "FUNDED", { systemTriggered: true });
      history.push(
        { fromState: "AWAITING_PAYMENT", toState: "PAYMENT_PROCESSING", actorId: user.id, reason: "Wallet payment initiated" },
        { fromState: "PAYMENT_PROCESSING", toState: "FUNDED", systemDriven: true, reason: "Wallet payment settled" },
      );

      await db.transaction.update({
        where: { id: tx.id },
        data: { state: "FUNDED", version: { increment: 1 }, stateHistory: { create: history } },
      });

      // Move the money: buyer's wallet -> this escrow's hold account.
      await this.ledger.postEntry(
        {
          reference: tx.reference,
          idempotencyKey: `escrow-fund:${tx.id}`,
          transactionId: tx.id,
          postings: [
            { accountCode: walletCode(user.id), accountType: "LIABILITY", direction: "DEBIT", amountMinor: amount, currency: "NGN" },
            { accountCode: `escrow:hold:${tx.id}`, accountType: "LIABILITY", direction: "CREDIT", amountMinor: amount, currency: "NGN" },
          ],
        },
        db,
      );

      await db.auditLog.create({
        data: { actorId: user.id, entityType: "Transaction", entityId: tx.id, action: "escrow.funded" },
      });

      const amountLabel = formatMoney(money(amount, "NGN"));
      await this.notifications.notify(ag.sellerId, {
        type: "escrow.funded",
        title: "Escrow funded",
        body: `"${ag.title}" has been funded (${amountLabel}). You can begin delivery.`,
        data: { reference: tx.reference },
      }, db);
      await this.notifications.notify(user.id, {
        type: "payment.success",
        title: "Payment successful",
        body: `You funded "${ag.title}" with ${amountLabel}. It’s held safely in escrow.`,
        data: { reference: tx.reference },
      }, db);
    });

    return { reference: tx.reference, state: "FUNDED", amountMinor: amount.toString() };
  }
}
