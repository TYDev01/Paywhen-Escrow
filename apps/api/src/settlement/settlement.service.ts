import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { Prisma } from "@prisma/client";
import { formatMoney, money, type CurrencyCode } from "@escrow/core";
import { PrismaService } from "../prisma/prisma.service";
import { LedgerService } from "../ledger/ledger.service";
import { NotificationsService } from "../notifications/notifications.service";
import { holdCode, revenueCode, walletCode } from "../common/accounts";
import { feesForAgreement } from "../common/escrow-fees";
import { lockTransaction, moveState, type Hop } from "../common/tx-state";
import type { AuthUser } from "../common/decorators/current-user.decorator";

type LockedTx = Awaited<ReturnType<typeof lockTransaction>>;

const PRE_FUNDING_STATES = ["DRAFT", "PENDING_COUNTERPARTY_ACCEPTANCE", "AWAITING_PAYMENT"];
const FUNDED_UNSHIPPED_STATES = ["FUNDED", "IN_PROGRESS"];
const OPEN_DISPUTE_STATES = ["OPEN", "IN_REVIEW", "APPEALED"] as const;

export type DisputeResolution = "FULL_BUYER_REFUND" | "FULL_SELLER_PAYOUT";

/**
 * Moves escrowed money out of the hold account. Every path is:
 *
 *   request (buyer release, seller cancel, dispute decision, inspection timeout)
 *     -> Payout/Refund row PENDING + transaction RELEASE_PENDING / REFUND_PENDING
 *   approval by an independent administrator
 *     -> balanced ledger entry (hold -> wallet [+ platform fee]) + COMPLETED / REFUNDED
 *
 * All steps lock the transaction row first, so concurrent requests serialize.
 */
@Injectable()
export class SettlementService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(SettlementService.name);
  private timer?: NodeJS.Timeout;
  private sweeping = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly ledger: LedgerService,
    private readonly notifications: NotificationsService,
    private readonly config: ConfigService,
  ) {}

  // ------------------------------------------------------------ party actions

  /** Buyer releases the escrow to the seller (from DELIVERED or INSPECTION). */
  async release(transactionId: string, user: AuthUser) {
    return this.prisma.$transaction(async (db) => {
      const tx = await lockTransaction(db, transactionId);
      if (tx.agreement.buyerId !== user.id) {
        throw new ForbiddenException("Only the buyer can release this escrow.");
      }
      if (tx.state !== "DELIVERED" && tx.state !== "INSPECTION") {
        throw new ConflictException(
          tx.state === "FUNDED" || tx.state === "IN_PROGRESS"
            ? "You can release payment once the seller has delivered."
            : `This escrow can’t be released right now (status: ${label(tx.state)}).`,
        );
      }
      const hops: Hop[] = [];
      if (tx.state === "DELIVERED") {
        hops.push({ to: "INSPECTION", actorId: user.id, reason: "Buyer confirmed receipt" });
        await db.delivery.updateMany({ where: { transactionId: tx.id, status: "SUBMITTED" }, data: { status: "ACCEPTED" } });
      }
      hops.push({ to: "RELEASE_PENDING", actorId: user.id, reason: "Buyer released the payment" });
      await moveState(db, tx, hops);
      await this.createPayout(db, tx, `release:${tx.id}`);
      await db.auditLog.create({
        data: { actorId: user.id, entityType: "Transaction", entityId: tx.id, action: "escrow.release_requested" },
      });
      await this.notifications.notify(tx.agreement.sellerId, {
        type: "escrow.released",
        title: "Payment released",
        body: `The buyer released payment for "${tx.agreement.title}". It will reach your wallet once it’s approved.`,
        data: { transactionId: tx.id },
      }, db);
      return { state: "RELEASE_PENDING" };
    });
  }

  /**
   * Cancel an escrow. Before payment either party can cancel. After payment but
   * before shipping, only the seller can cancel, which refunds the buyer. Once
   * shipped, the buyer must open a dispute instead.
   */
  async cancel(transactionId: string, user: AuthUser) {
    return this.prisma.$transaction(async (db) => {
      const tx = await lockTransaction(db, transactionId);
      const isSeller = tx.agreement.sellerId === user.id;
      const isBuyer = tx.agreement.buyerId === user.id;
      if (!isSeller && !isBuyer) throw new ForbiddenException("Not a party to this transaction");

      if (PRE_FUNDING_STATES.includes(tx.state)) {
        await moveState(db, tx, [
          { to: "CANCELLED", actorId: user.id, reason: `Cancelled by the ${isSeller ? "seller" : "buyer"} before payment` },
        ]);
        await db.auditLog.create({
          data: { actorId: user.id, entityType: "Transaction", entityId: tx.id, action: "escrow.cancelled" },
        });
        const other = isSeller ? tx.agreement.buyerId : tx.agreement.sellerId;
        if (other) {
          await this.notifications.notify(other, {
            type: "escrow.cancelled",
            title: "Escrow cancelled",
            body: `"${tx.agreement.title}" was cancelled before payment.`,
            data: { transactionId: tx.id },
          }, db);
        }
        return { state: "CANCELLED" };
      }

      if (FUNDED_UNSHIPPED_STATES.includes(tx.state)) {
        if (!isSeller) {
          throw new ConflictException("The escrow is already paid. Ask the seller to cancel, or open a dispute.");
        }
        await moveState(db, tx, [
          { to: "REFUND_PENDING", actorId: user.id, reason: "Seller cancelled; buyer to be refunded" },
        ]);
        await this.createRefund(db, tx, `refund:${tx.id}`, "Seller cancelled the escrow");
        await db.auditLog.create({
          data: { actorId: user.id, entityType: "Transaction", entityId: tx.id, action: "escrow.cancel_refund_requested" },
        });
        await this.notifications.notify(tx.agreement.buyerId!, {
          type: "escrow.cancelled",
          title: "Escrow cancelled by the seller",
          body: `The seller cancelled "${tx.agreement.title}". Your refund will reach your wallet once it’s approved.`,
          data: { transactionId: tx.id },
        }, db);
        return { state: "REFUND_PENDING" };
      }

      throw new ConflictException(
        tx.state === "DELIVERED" || tx.state === "INSPECTION"
          ? "This escrow has been delivered. Open a dispute if something is wrong."
          : `This escrow can’t be cancelled (status: ${label(tx.state)}).`,
      );
    });
  }

  // --------------------------------------------------------- dispute decision

  /** A dispute agent decides a dispute; the money then awaits independent approval. */
  async resolveDispute(disputeId: string, actor: AuthUser, outcome: DisputeResolution, rationale: string) {
    const found = await this.prisma.dispute.findUnique({ where: { id: disputeId }, select: { transactionId: true } });
    if (!found) throw new NotFoundException("Dispute not found");

    return this.prisma.$transaction(async (db) => {
      const tx = await lockTransaction(db, found.transactionId);
      const dispute = await db.dispute.findUniqueOrThrow({ where: { id: disputeId }, include: { decision: true } });
      if (!OPEN_DISPUTE_STATES.includes(dispute.status as (typeof OPEN_DISPUTE_STATES)[number]) || dispute.decision) {
        throw new ConflictException("This dispute has already been decided.");
      }
      if (tx.state !== "DISPUTED") {
        throw new ConflictException(`The transaction is not in dispute (status: ${label(tx.state)}).`);
      }
      if (actor.id === tx.agreement.buyerId || actor.id === tx.agreement.sellerId) {
        throw new ForbiddenException("You can’t decide a dispute on your own transaction.");
      }

      const fees = feesForAgreement(tx.agreement);
      const toSeller = outcome === "FULL_SELLER_PAYOUT";
      const held = await this.ledger.balanceFor(holdCode(tx.id), db);
      await db.disputeDecision.create({
        data: {
          disputeId,
          decidedById: actor.id,
          outcome,
          rationale,
          sellerPayoutMinor: toSeller ? minBig(fees.sellerPayout.amount, held) : 0n,
          buyerRefundMinor: toSeller ? 0n : held,
        },
      });
      await db.dispute.update({ where: { id: disputeId }, data: { status: "RESOLVED" } });
      await db.disputeMessage.create({
        data: {
          disputeId,
          authorId: actor.id,
          body: `Decision: ${toSeller ? "payment released to the seller" : "full refund to the buyer"}. ${rationale}`,
        },
      });

      if (toSeller) {
        await moveState(db, tx, [{ to: "RELEASE_PENDING", actorId: actor.id, reason: "Dispute decided for the seller" }]);
        await this.createPayout(db, tx, `dispute:${disputeId}:payout`);
      } else {
        await moveState(db, tx, [{ to: "REFUND_PENDING", actorId: actor.id, reason: "Dispute decided for the buyer" }]);
        await this.createRefund(db, tx, `dispute:${disputeId}:refund`, `Dispute decided for the buyer: ${rationale}`);
      }
      await db.auditLog.create({
        data: {
          actorId: actor.id, entityType: "Dispute", entityId: disputeId, action: "dispute.resolved",
          metadata: { outcome, transactionId: tx.id },
        },
      });

      const body = `The dispute on "${tx.agreement.title}" was decided: ${toSeller ? "payment goes to the seller" : "the buyer is refunded"}.`;
      for (const party of [tx.agreement.buyerId, tx.agreement.sellerId]) {
        if (party) {
          await this.notifications.notify(party, {
            type: "dispute.resolved", title: "Dispute decided", body, data: { disputeId, transactionId: tx.id },
          }, db);
        }
      }
      return { state: toSeller ? "RELEASE_PENDING" : "REFUND_PENDING", outcome };
    });
  }

  // ------------------------------------------------------ admin money approval

  /** Approve a pending payout: move the hold to the seller's wallet and the fee to revenue. */
  async approvePayout(payoutId: string, approver: AuthUser) {
    const found = await this.prisma.payout.findUnique({ where: { id: payoutId }, select: { transactionId: true } });
    if (!found) throw new NotFoundException("Payout not found");

    return this.prisma.$transaction(async (db) => {
      const tx = await lockTransaction(db, found.transactionId);
      const payout = await db.payout.findUniqueOrThrow({ where: { id: payoutId } });
      if (payout.status !== "PENDING") throw new BadRequestException("Only pending payouts can be approved.");
      if (tx.state !== "RELEASE_PENDING") {
        throw new ConflictException(`The transaction is not awaiting release (status: ${label(tx.state)}).`);
      }
      await this.assertIndependentApprover(db, tx, approver.id, payout.idempotencyKey);

      const held = await this.ledger.balanceFor(holdCode(tx.id), db);
      if (held < payout.amountMinor || payout.amountMinor <= 0n) {
        throw new ConflictException("The held balance doesn’t cover this payout. Check the ledger before approving.");
      }
      const fee = held - payout.amountMinor;
      const currency = tx.agreement.currency;
      const postings: Parameters<LedgerService["postEntry"]>[0]["postings"] = [
        { accountCode: holdCode(tx.id), accountType: "LIABILITY", direction: "DEBIT", amountMinor: held, currency },
        { accountCode: walletCode(tx.agreement.sellerId), accountType: "LIABILITY", direction: "CREDIT", amountMinor: payout.amountMinor, currency },
      ];
      if (fee > 0n) {
        postings.push({ accountCode: revenueCode(currency), accountType: "REVENUE", direction: "CREDIT", amountMinor: fee, currency });
      }
      const entryId = await this.ledger.postEntry(
        {
          reference: tx.reference,
          idempotencyKey: `payout:${payout.id}`,
          transactionId: tx.id,
          postings,
          nonNegative: [holdCode(tx.id)],
        },
        db,
      );

      await db.payout.update({
        where: { id: payout.id },
        data: { status: "PAID", approvedById: approver.id, providerRef: `ledger:${entryId}` },
      });
      await moveState(db, tx, [
        { to: "RELEASE_PROCESSING", actorId: approver.id, reason: "Payout approved" },
        { to: "COMPLETED", system: true, reason: "Payout settled to the seller’s wallet" },
      ]);
      await db.milestone.updateMany({
        where: { agreementId: tx.agreementId, status: { in: ["PENDING", "DELIVERED"] } },
        data: { status: "RELEASED" },
      });
      await db.auditLog.create({
        data: {
          actorId: approver.id, entityType: "Payout", entityId: payout.id, action: "admin.payout.approve",
          metadata: { transactionId: tx.id, amountMinor: payout.amountMinor.toString(), feeMinor: fee.toString() },
        },
      });

      const amountLabel = formatMoney(money(payout.amountMinor, currency as CurrencyCode));
      await this.notifications.notify(tx.agreement.sellerId, {
        type: "payout.paid",
        title: "Payment received",
        body: `${amountLabel} for "${tx.agreement.title}" was added to your wallet.`,
        data: { transactionId: tx.id },
      }, db);
      if (tx.agreement.buyerId) {
        await this.notifications.notify(tx.agreement.buyerId, {
          type: "escrow.completed",
          title: "Escrow completed",
          body: `"${tx.agreement.title}" is complete. The seller has been paid.`,
          data: { transactionId: tx.id },
        }, db);
      }
      return { id: payout.id, status: "PAID" };
    });
  }

  /** Approve a pending refund: move the whole hold back to the buyer's wallet. */
  async approveRefund(refundId: string, approver: AuthUser) {
    const found = await this.prisma.refund.findUnique({ where: { id: refundId }, select: { transactionId: true } });
    if (!found) throw new NotFoundException("Refund not found");

    return this.prisma.$transaction(async (db) => {
      const tx = await lockTransaction(db, found.transactionId);
      const refund = await db.refund.findUniqueOrThrow({ where: { id: refundId } });
      if (refund.status !== "PENDING") throw new BadRequestException("Only pending refunds can be approved.");
      if (tx.state !== "REFUND_PENDING") {
        throw new ConflictException(`The transaction is not awaiting a refund (status: ${label(tx.state)}).`);
      }
      if (!tx.agreement.buyerId) throw new ConflictException("This escrow has no buyer to refund.");
      await this.assertIndependentApprover(db, tx, approver.id, refund.idempotencyKey);

      const held = await this.ledger.balanceFor(holdCode(tx.id), db);
      if (held !== refund.amountMinor || held <= 0n) {
        throw new ConflictException("The held balance doesn’t match this refund. Check the ledger before approving.");
      }
      const currency = tx.agreement.currency;
      const entryId = await this.ledger.postEntry(
        {
          reference: tx.reference,
          idempotencyKey: `refund:${refund.id}`,
          transactionId: tx.id,
          postings: [
            { accountCode: holdCode(tx.id), accountType: "LIABILITY", direction: "DEBIT", amountMinor: held, currency },
            { accountCode: walletCode(tx.agreement.buyerId), accountType: "LIABILITY", direction: "CREDIT", amountMinor: held, currency },
          ],
          nonNegative: [holdCode(tx.id)],
        },
        db,
      );

      await db.refund.update({
        where: { id: refund.id },
        data: { status: "REFUNDED", approvedById: approver.id, providerRef: `ledger:${entryId}` },
      });
      await moveState(db, tx, [
        { to: "REFUND_PROCESSING", actorId: approver.id, reason: "Refund approved" },
        { to: "REFUNDED", system: true, reason: "Refund settled to the buyer’s wallet" },
      ]);
      await db.milestone.updateMany({
        where: { agreementId: tx.agreementId, status: { in: ["PENDING", "DELIVERED"] } },
        data: { status: "CANCELLED" },
      });
      await db.auditLog.create({
        data: {
          actorId: approver.id, entityType: "Refund", entityId: refund.id, action: "admin.refund.approve",
          metadata: { transactionId: tx.id, amountMinor: held.toString() },
        },
      });

      const amountLabel = formatMoney(money(held, currency as CurrencyCode));
      await this.notifications.notify(tx.agreement.buyerId, {
        type: "refund.paid",
        title: "Refund received",
        body: `${amountLabel} for "${tx.agreement.title}" was returned to your wallet.`,
        data: { transactionId: tx.id },
      }, db);
      await this.notifications.notify(tx.agreement.sellerId, {
        type: "escrow.refunded",
        title: "Escrow refunded",
        body: `"${tx.agreement.title}" was refunded to the buyer.`,
        data: { transactionId: tx.id },
      }, db);
      return { id: refund.id, status: "REFUNDED" };
    });
  }

  // ----------------------------------------------------------------- helpers

  private async createPayout(db: Prisma.TransactionClient, tx: LockedTx, idempotencyKey: string) {
    const held = await this.ledger.balanceFor(holdCode(tx.id), db);
    const amountMinor = minBig(feesForAgreement(tx.agreement).sellerPayout.amount, held);
    if (amountMinor <= 0n) throw new ConflictException("There are no held funds to release.");
    return db.payout.create({
      data: { transactionId: tx.id, provider: "wallet", amountMinor, currency: tx.agreement.currency, idempotencyKey },
    });
  }

  private async createRefund(db: Prisma.TransactionClient, tx: LockedTx, idempotencyKey: string, reason: string) {
    const held = await this.ledger.balanceFor(holdCode(tx.id), db);
    if (held <= 0n) throw new ConflictException("There are no held funds to refund.");
    return db.refund.create({
      data: { transactionId: tx.id, provider: "wallet", amountMinor: held, currency: tx.agreement.currency, idempotencyKey, reason },
    });
  }

  /**
   * The approver must not be a party to the transaction, and must not be the
   * person who decided the dispute that produced this payout/refund.
   */
  private async assertIndependentApprover(
    db: Prisma.TransactionClient,
    tx: LockedTx,
    approverId: string,
    idempotencyKey: string,
  ) {
    if (approverId === tx.agreement.buyerId || approverId === tx.agreement.sellerId) {
      throw new ForbiddenException("You can’t approve money movement on your own transaction.");
    }
    const match = /^dispute:([^:]+):/.exec(idempotencyKey);
    if (match) {
      const decision = await db.disputeDecision.findUnique({ where: { disputeId: match[1] }, select: { decidedById: true } });
      if (decision?.decidedById === approverId) {
        throw new ForbiddenException("A different administrator must approve the outcome of a dispute you decided.");
      }
    }
  }

  // ------------------------------------------------------------------- sweep

  onApplicationBootstrap() {
    const interval = Number(this.config.get("SETTLEMENT_SWEEP_INTERVAL_MS") ?? 300_000);
    if (interval > 0) {
      this.timer = setInterval(() => void this.sweep(), interval);
      this.timer.unref();
    }
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  /** Auto-release escrows whose inspection window has passed, and expire stale unpaid ones. */
  async sweep(): Promise<{ released: number; expired: number }> {
    if (this.sweeping) return { released: 0, expired: 0 };
    this.sweeping = true;
    try {
      const released = await this.autoRelease();
      const expired = await this.expireStale();
      if (released || expired) this.logger.log(`Settlement sweep: ${released} auto-released, ${expired} expired`);
      return { released, expired };
    } catch (err) {
      this.logger.error(`Settlement sweep failed: ${err instanceof Error ? err.message : String(err)}`);
      return { released: 0, expired: 0 };
    } finally {
      this.sweeping = false;
    }
  }

  private async autoRelease(): Promise<number> {
    const candidates = await this.prisma.transaction.findMany({
      where: { state: "INSPECTION" },
      select: { id: true },
      orderBy: { updatedAt: "asc" },
      take: 100,
    });
    let count = 0;
    for (const { id } of candidates) {
      try {
        const done = await this.prisma.$transaction(async (db) => {
          const tx = await lockTransaction(db, id);
          if (tx.state !== "INSPECTION") return false;
          const due = await this.inspectionDueAt(db, tx);
          if (!due || due.getTime() > Date.now()) return false;
          await moveState(db, tx, [
            { to: "RELEASE_PENDING", system: true, reason: "Inspection period ended without a dispute" },
          ]);
          await this.createPayout(db, tx, `release:${tx.id}`);
          await db.auditLog.create({
            data: { entityType: "Transaction", entityId: tx.id, action: "escrow.auto_release_requested" },
          });
          for (const party of [tx.agreement.buyerId, tx.agreement.sellerId]) {
            if (party) {
              await this.notifications.notify(party, {
                type: "escrow.released",
                title: "Inspection period ended",
                body: `The inspection period for "${tx.agreement.title}" ended without a dispute, so payment is being released to the seller.`,
                data: { transactionId: tx.id },
              }, db);
            }
          }
          return true;
        });
        if (done) count++;
      } catch (err) {
        this.logger.warn(`Auto-release of ${id} skipped: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
    return count;
  }

  private async inspectionDueAt(db: Prisma.TransactionClient, tx: LockedTx): Promise<Date | null> {
    const delivery = await db.delivery.findFirst({
      where: { transactionId: tx.id, inspectionDueAt: { not: null } },
      orderBy: { createdAt: "desc" },
      select: { inspectionDueAt: true },
    });
    if (delivery?.inspectionDueAt) return delivery.inspectionDueAt;
    // Escrows that entered inspection before due dates were recorded.
    const entered = await db.transactionStateChange.findFirst({
      where: { transactionId: tx.id, toState: "INSPECTION" },
      orderBy: { createdAt: "desc" },
      select: { createdAt: true },
    });
    const hours = tx.agreement.currentVersion?.inspectionPeriodH;
    if (!entered || !hours) return null;
    return new Date(entered.createdAt.getTime() + hours * 60 * 60 * 1000);
  }

  private async expireStale(): Promise<number> {
    const days = Number(this.config.get("ESCROW_EXPIRY_DAYS") ?? 30);
    const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    const candidates = await this.prisma.transaction.findMany({
      where: { state: { in: PRE_FUNDING_STATES }, updatedAt: { lt: cutoff } },
      select: { id: true },
      take: 100,
    });
    let count = 0;
    for (const { id } of candidates) {
      try {
        const done = await this.prisma.$transaction(async (db) => {
          const tx = await lockTransaction(db, id);
          if (!PRE_FUNDING_STATES.includes(tx.state) || tx.updatedAt >= cutoff) return false;
          await moveState(db, tx, [{ to: "EXPIRED", system: true, reason: `Not paid within ${days} days` }]);
          return true;
        });
        if (done) count++;
      } catch (err) {
        this.logger.warn(`Expiry of ${id} skipped: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
    return count;
  }
}

function minBig(a: bigint, b: bigint): bigint {
  return a < b ? a : b;
}

function label(state: string): string {
  return state.toLowerCase().replace(/_/g, " ");
}
