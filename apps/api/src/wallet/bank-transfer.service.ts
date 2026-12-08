import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { Prisma, type WalletDeposit } from "@prisma/client";
import { moneyFromDecimalString, serializeMoney } from "@escrow/core";
import { PrismaService } from "../prisma/prisma.service";
import { LedgerService } from "../ledger/ledger.service";
import { NotificationsService } from "../notifications/notifications.service";
import { generateReference } from "../common/reference";
import { bankClearingCode, walletCode } from "../common/accounts";
import { lockUser } from "../common/tx-state";
import type { AuthUser } from "../common/decorators/current-user.decorator";
import type { BankAccountDto, CreateBankDepositDto } from "./dto";

const CURRENCY = "NGN";
export const BANK_PROVIDER = "bank_transfer";
const BANK_ACCOUNT_KEY = "bank_account";
const MIN_MINOR = 100_00n; // ₦100
const MAX_MINOR = 5_000_000_00n; // ₦5,000,000 per transfer
const MAX_OPEN_PER_USER = 3;

export interface BankAccount {
  bankName: string;
  accountName: string;
  accountNumber: string;
  instructions?: string;
}

function toMinor(amount: string): bigint {
  try {
    return BigInt(serializeMoney(moneyFromDecimalString(amount, CURRENCY)).amount);
  } catch {
    throw new BadRequestException("Enter a valid amount.");
  }
}

function naira(minor: bigint): string {
  const whole = minor / 100n;
  const kobo = minor % 100n;
  return `₦${whole.toLocaleString("en-US")}${kobo ? `.${kobo.toString().padStart(2, "0")}` : ""}`;
}

/**
 * Manual wallet funding by bank transfer. The user sends money to the platform's
 * bank account with a reference; an admin confirms it arrived, which credits the
 * wallet in the ledger. Nothing is credited until that confirmation.
 */
@Injectable()
export class BankTransferService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ledger: LedgerService,
    private readonly notifications: NotificationsService,
  ) {}

  // ------------------------------------------------------------ bank account

  async getBankAccount(): Promise<BankAccount | null> {
    const row = await this.prisma.platformSetting.findUnique({ where: { key: BANK_ACCOUNT_KEY } });
    if (!row || typeof row.value !== "object" || row.value === null) return null;
    const v = row.value as Record<string, unknown>;
    if (typeof v.bankName !== "string" || typeof v.accountName !== "string" || typeof v.accountNumber !== "string") {
      return null;
    }
    return {
      bankName: v.bankName,
      accountName: v.accountName,
      accountNumber: v.accountNumber,
      ...(typeof v.instructions === "string" && v.instructions ? { instructions: v.instructions } : {}),
    };
  }

  async setBankAccount(actor: AuthUser, dto: BankAccountDto): Promise<BankAccount> {
    const value: BankAccount = {
      bankName: dto.bankName,
      accountName: dto.accountName,
      accountNumber: dto.accountNumber,
      ...(dto.instructions ? { instructions: dto.instructions } : {}),
    };
    await this.prisma.$transaction(async (tx) => {
      const previous = await tx.platformSetting.findUnique({ where: { key: BANK_ACCOUNT_KEY } });
      await tx.platformSetting.upsert({
        where: { key: BANK_ACCOUNT_KEY },
        create: { key: BANK_ACCOUNT_KEY, value: value as unknown as Prisma.InputJsonValue, updatedById: actor.id },
        update: { value: value as unknown as Prisma.InputJsonValue, updatedById: actor.id },
      });
      await tx.auditLog.create({
        data: {
          actorId: actor.id,
          action: "settings.bank_account_updated",
          entityType: "PlatformSetting",
          entityId: BANK_ACCOUNT_KEY,
          metadata: { previous: (previous?.value ?? null) as Prisma.InputJsonValue, next: value as unknown as Prisma.InputJsonValue },
        },
      });
    });
    return value;
  }

  // ------------------------------------------------------------------ user

  async createDeposit(userId: string, dto: CreateBankDepositDto): Promise<WalletDeposit> {
    const account = await this.getBankAccount();
    if (!account) throw new ServiceUnavailableException("Bank transfer funding isn’t set up yet. Please check back soon.");

    const amountMinor = toMinor(dto.amount);
    if (amountMinor < MIN_MINOR) throw new BadRequestException("The minimum transfer is ₦100.");
    if (amountMinor > MAX_MINOR) throw new BadRequestException("The maximum per transfer is ₦5,000,000.");

    const deposit = await this.prisma.$transaction(async (tx) => {
      // Serialize this user's requests so the open-request cap can't be raced.
      await lockUser(tx, userId);
      const open = await tx.walletDeposit.count({ where: { userId, provider: BANK_PROVIDER, status: "PENDING" } });
      if (open >= MAX_OPEN_PER_USER) {
        throw new ConflictException(
          `You already have ${MAX_OPEN_PER_USER} transfers waiting for confirmation. Wait for those, or cancel one you didn’t send.`,
        );
      }
      return tx.walletDeposit.create({
        data: {
          reference: generateReference("DEP"),
          userId,
          amountMinor,
          declaredMinor: amountMinor,
          currency: CURRENCY,
          status: "PENDING",
          provider: BANK_PROVIDER,
          senderName: dto.senderName,
        },
      });
    });

    // Let the admins know there's a transfer to look out for.
    const admins = await this.prisma.userRole.findMany({
      where: { role: { name: "ADMIN" }, user: { status: "ACTIVE" } },
      select: { userId: true },
    });
    await Promise.all(
      admins.map((a) =>
        this.notifications.notify(a.userId, {
          type: "admin.deposit_pending",
          title: "Bank transfer to confirm",
          body: `${dto.senderName} says they sent ${naira(amountMinor)} with reference ${deposit.reference}.`,
          data: { depositId: deposit.id },
        }),
      ),
    );
    return deposit;
  }

  async cancelDeposit(userId: string, id: string): Promise<void> {
    const { count } = await this.prisma.walletDeposit.updateMany({
      where: { id, userId, provider: BANK_PROVIDER, status: "PENDING" },
      data: { status: "CANCELLED" },
    });
    if (count === 0) throw new ConflictException("Only a transfer that is still awaiting confirmation can be cancelled.");
  }

  // ----------------------------------------------------------------- admin

  async listDeposits(status?: string) {
    const statuses = ["PENDING", "SUCCEEDED", "REJECTED", "CANCELLED"];
    const where: Prisma.WalletDepositWhereInput = { provider: BANK_PROVIDER };
    if (status === "ALL") {
      /* no status filter */
    } else if (status && statuses.includes(status)) where.status = status;
    else where.status = "PENDING";

    const rows = await this.prisma.walletDeposit.findMany({
      where,
      orderBy: { createdAt: where.status === "PENDING" ? "asc" : "desc" },
      take: 200,
      include: { user: { select: { id: true, displayName: true, email: true } } },
    });
    const reviewerIds = [...new Set(rows.map((r) => r.reviewedById).filter((v): v is string => Boolean(v)))];
    const reviewers = reviewerIds.length
      ? await this.prisma.user.findMany({ where: { id: { in: reviewerIds } }, select: { id: true, displayName: true } })
      : [];
    const reviewerName = new Map(reviewers.map((r) => [r.id, r.displayName]));
    return rows.map((d) => ({
      id: d.id,
      reference: d.reference,
      user: d.user,
      senderName: d.senderName,
      declaredMinor: d.declaredMinor ?? d.amountMinor,
      amountMinor: d.amountMinor,
      currency: d.currency,
      status: d.status,
      rejectionReason: d.rejectionReason,
      reviewedBy: d.reviewedById ? reviewerName.get(d.reviewedById) ?? null : null,
      reviewedAt: d.reviewedAt,
      createdAt: d.createdAt,
    }));
  }

  /** Lock a pending bank deposit that the actor is allowed to review. */
  private async lockReviewable(tx: Prisma.TransactionClient, id: string, actor: AuthUser): Promise<WalletDeposit> {
    const locked = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "WalletDeposit" WHERE id = ${id} FOR UPDATE`;
    if (locked.length === 0) throw new NotFoundException("Deposit not found.");
    const deposit = await tx.walletDeposit.findUniqueOrThrow({ where: { id } });
    if (deposit.provider !== BANK_PROVIDER) throw new NotFoundException("Deposit not found.");
    if (deposit.status !== "PENDING") {
      throw new ConflictException(`This deposit is already ${deposit.status.toLowerCase()}.`);
    }
    if (deposit.userId === actor.id) {
      throw new ForbiddenException("You can’t review your own deposit. Ask another admin.");
    }
    return deposit;
  }

  async confirmDeposit(id: string, actor: AuthUser, amount?: string) {
    await this.prisma.$transaction(async (tx) => {
      const deposit = await this.lockReviewable(tx, id, actor);
      const received = amount ? toMinor(amount) : deposit.amountMinor;
      if (received < 1n) throw new BadRequestException("Enter the amount that arrived.");
      if (received > MAX_MINOR) throw new BadRequestException("The maximum per transfer is ₦5,000,000.");

      await this.ledger.postEntry(
        {
          reference: deposit.reference,
          idempotencyKey: `wallet-deposit:${deposit.id}`,
          postings: [
            { accountCode: bankClearingCode(CURRENCY), accountType: "ASSET", direction: "DEBIT", amountMinor: received, currency: CURRENCY },
            { accountCode: walletCode(deposit.userId), accountType: "LIABILITY", direction: "CREDIT", amountMinor: received, currency: CURRENCY },
          ],
        },
        tx,
      );
      await tx.walletDeposit.update({
        where: { id },
        data: { status: "SUCCEEDED", amountMinor: received, reviewedById: actor.id, reviewedAt: new Date() },
      });
      await tx.auditLog.create({
        data: {
          actorId: actor.id,
          action: "wallet.deposit_confirmed",
          entityType: "WalletDeposit",
          entityId: id,
          metadata: {
            reference: deposit.reference,
            userId: deposit.userId,
            declaredMinor: (deposit.declaredMinor ?? deposit.amountMinor).toString(),
            receivedMinor: received.toString(),
          },
        },
      });
      const declared = deposit.declaredMinor ?? deposit.amountMinor;
      await this.notifications.notify(
        deposit.userId,
        {
          type: "wallet.funded",
          title: "Wallet funded",
          body:
            received === declared
              ? `We received your transfer (${deposit.reference}). ${naira(received)} has been added to your wallet.`
              : `We received ${naira(received)} for transfer ${deposit.reference} (you entered ${naira(declared)}). ${naira(received)} has been added to your wallet.`,
          data: { depositId: id, amountMinor: received.toString() },
        },
        tx,
      );
    });
  }

  async rejectDeposit(id: string, actor: AuthUser, reason: string) {
    await this.prisma.$transaction(async (tx) => {
      const deposit = await this.lockReviewable(tx, id, actor);
      await tx.walletDeposit.update({
        where: { id },
        data: { status: "REJECTED", rejectionReason: reason, reviewedById: actor.id, reviewedAt: new Date() },
      });
      await tx.auditLog.create({
        data: {
          actorId: actor.id,
          action: "wallet.deposit_rejected",
          entityType: "WalletDeposit",
          entityId: id,
          metadata: { reference: deposit.reference, userId: deposit.userId, reason },
        },
      });
      await this.notifications.notify(
        deposit.userId,
        {
          type: "wallet.deposit_rejected",
          title: "Transfer not confirmed",
          body: `We couldn’t confirm your transfer ${deposit.reference}: ${reason}`,
          data: { depositId: id },
        },
        tx,
      );
    });
  }
}
