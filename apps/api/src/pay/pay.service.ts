import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import { assertTransition, formatMoney, money, serializeMoney } from "@escrow/core";
import { PrismaService } from "../prisma/prisma.service";
import { LedgerService } from "../ledger/ledger.service";
import { NotificationsService } from "../notifications/notifications.service";
import { holdCode, walletCode } from "../common/accounts";
import { feesForAgreement } from "../common/escrow-fees";
import { lockTransactionByReference, lockUser, moveState, type Hop } from "../common/tx-state";
import type { AuthUser } from "../common/decorators/current-user.decorator";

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
    const pending = tx.state === "PENDING_COUNTERPARTY_ACCEPTANCE";
    const sellerAccepted = pending && (await this.sellerAccepted(this.prisma, ag));
    // A deal the buyer created before its seller joined.
    const noSeller = tx.state === "DRAFT" && ag.sellerId === null;
    const fundable = (tx.state === "DRAFT" && !noSeller) || tx.state === "AWAITING_PAYMENT" || sellerAccepted;
    const fees = feesForAgreement(ag);
    return {
      reference: tx.reference,
      title: ag.title,
      description: ag.description,
      amountMinor: ag.amountMinor.toString(),
      // What the buyer actually pays: the amount plus the buyer's share of the fee.
      buyerFeeMinor: serializeMoney(fees.buyerFee).amount,
      buyerTotalMinor: serializeMoney(fees.buyerTotal).amount,
      currency: ag.currency,
      sellerName: ag.seller?.displayName ?? null,
      state: tx.state,
      open,
      payable: fundable && ag.currency === "NGN",
      awaitingSeller: noSeller || (pending && !sellerAccepted),
      alreadyFunded: !fundable && !pending && !noSeller,
    };
  }

  /** Whether the seller has agreed to the current terms, so only the buyer is left. */
  private async sellerAccepted(
    db: Prisma.TransactionClient,
    ag: { currentVersionId: string | null; sellerId: string | null },
  ): Promise<boolean> {
    if (!ag.currentVersionId || !ag.sellerId) return false;
    const row = await db.agreementAcceptance.findUnique({
      where: { versionId_userId: { versionId: ag.currentVersionId, userId: ag.sellerId } },
      select: { id: true },
    });
    return row !== null;
  }

  /** Claim (if open) and fund an escrow from the caller's NGN wallet. */
  async pay(reference: string, user: AuthUser) {
    const result = await this.prisma.$transaction(async (db) => {
      // Lock order everywhere: escrow row, then the buyer's user row (wallet).
      const tx = await lockTransactionByReference(db, reference.trim());
      if (!tx || !tx.agreement.currentVersion) throw new NotFoundException("No escrow found for this link.");
      const ag = tx.agreement;

      if (ag.currency !== "NGN") throw new BadRequestException("Only NGN escrows can be paid from your wallet right now.");
      if (ag.sellerId === user.id) throw new BadRequestException("You can’t pay your own escrow.");
      if (ag.buyerId && ag.buyerId !== user.id) throw new ConflictException("This escrow already has a buyer.");
      const pending = tx.state === "PENDING_COUNTERPARTY_ACCEPTANCE";
      if (!ag.sellerId || (pending && !(await this.sellerAccepted(db, ag)))) {
        throw new ConflictException("The seller hasn’t accepted this deal yet. You can pay once they do.");
      }
      if (tx.state !== "DRAFT" && tx.state !== "AWAITING_PAYMENT" && !pending) {
        throw new ConflictException(`This escrow can’t be paid right now (status: ${tx.state.toLowerCase().replace(/_/g, " ")}).`);
      }

      const sellerId = ag.sellerId;
      const seller = await db.user.findUniqueOrThrow({ where: { id: sellerId }, select: { status: true } });
      if (seller.status !== "ACTIVE") {
        throw new ConflictException("This seller’s account is not active, so this escrow can’t be paid.");
      }

      // Serialize every spend from this buyer's wallet (across all escrows).
      await lockUser(db, user.id);

      const total = feesForAgreement(ag).buyerTotal.amount;
      const balance = await this.ledger.balanceFor(walletCode(user.id), db);
      if (balance < total) {
        throw new BadRequestException("Insufficient wallet balance. Fund your wallet and try again.");
      }

      const hops: Hop[] = [];
      // Attach the buyer to an open escrow and bring it to AWAITING_PAYMENT.
      if (ag.buyerId == null) {
        await db.escrowAgreement.update({ where: { id: ag.id }, data: { buyerId: user.id } });
      }
      await db.agreementAcceptance.upsert({
        where: { versionId_userId: { versionId: ag.currentVersion!.id, userId: user.id } },
        update: {},
        create: { versionId: ag.currentVersion!.id, userId: user.id, role: "BUYER" },
      });
      if (tx.state === "DRAFT") {
        hops.push(
          { to: "PENDING_COUNTERPARTY_ACCEPTANCE", actorId: user.id, reason: "Buyer attached via payment link" },
          { to: "AWAITING_PAYMENT", actorId: user.id, reason: "Both parties accepted the terms" },
        );
      }
      // A named buyer who pays from the link accepts the seller's terms by paying.
      if (pending) hops.push({ to: "AWAITING_PAYMENT", actorId: user.id, reason: "Both parties accepted the terms" });
      // AWAITING_PAYMENT -> PAYMENT_PROCESSING -> FUNDED (last hop is ledger-driven).
      assertTransition("PAYMENT_PROCESSING", "FUNDED", { systemTriggered: true });
      hops.push(
        { to: "PAYMENT_PROCESSING", actorId: user.id, reason: "Wallet payment initiated" },
        { to: "FUNDED", system: true, reason: "Wallet payment settled" },
      );
      await moveState(db, tx, hops);

      // Move the money: buyer's wallet -> this escrow's hold account. The wallet
      // is re-checked inside the transaction and may never go below zero.
      await this.ledger.postEntry(
        {
          reference: tx.reference,
          idempotencyKey: `escrow-fund:${tx.id}`,
          transactionId: tx.id,
          postings: [
            { accountCode: walletCode(user.id), accountType: "LIABILITY", direction: "DEBIT", amountMinor: total, currency: "NGN" },
            { accountCode: holdCode(tx.id), accountType: "LIABILITY", direction: "CREDIT", amountMinor: total, currency: "NGN" },
          ],
          nonNegative: [walletCode(user.id)],
        },
        db,
      );

      await db.auditLog.create({
        data: { actorId: user.id, entityType: "Transaction", entityId: tx.id, action: "escrow.funded", metadata: { totalMinor: total.toString() } },
      });

      const amountLabel = formatMoney(money(ag.amountMinor, "NGN"));
      const totalLabel = formatMoney(money(total, "NGN"));
      await this.notifications.notify(sellerId, {
        type: "escrow.funded",
        title: "Escrow funded",
        body: `"${ag.title}" has been funded (${amountLabel}). You can begin delivery.`,
        data: { reference: tx.reference },
      }, db);
      await this.notifications.notify(user.id, {
        type: "payment.success",
        title: "Payment successful",
        body: `You funded "${ag.title}" with ${totalLabel}. It’s held safely in escrow.`,
        data: { reference: tx.reference },
      }, db);

      return { reference: tx.reference, total };
    });

    return { reference: result.reference, state: "FUNDED", amountMinor: result.total.toString() };
  }
}
