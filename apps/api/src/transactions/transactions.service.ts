import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  ServiceUnavailableException,
  ConflictException,
} from "@nestjs/common";
import { assertTransition, type TransactionState } from "@escrow/core";
import { PrismaService } from "../prisma/prisma.service";
import { PaymentsService } from "../payments/payments.service";
import { feesForAgreement } from "../common/escrow-fees";
import type { AuthUser } from "../common/decorators/current-user.decorator";

@Injectable()
export class TransactionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly payments: PaymentsService,
  ) {}

  /**
   * All transactions where the user is buyer or seller, plus deals waiting for
   * them: ones sent to their email that nobody has joined yet. Those are marked
   * `invited`; the user joins by accepting or paying, not by being listed.
   */
  async listForUser(user: AuthUser, state?: string) {
    const userId = user.id;
    const email = user.email.toLowerCase();
    const txs = await this.prisma.transaction.findMany({
      where: {
        OR: [
          { agreement: { OR: [{ buyerId: userId }, { sellerId: userId }] } },
          {
            state: "DRAFT",
            agreement: {
              OR: [
                { buyerId: null, invitedBuyerEmail: email },
                { sellerId: null, invitedSellerEmail: email },
              ],
            },
          },
        ],
        ...(state ? { state } : {}),
      },
      include: { agreement: true },
      orderBy: { updatedAt: "desc" },
    });
    return txs.map((t) => ({
      id: t.id,
      invited: t.agreement.buyerId !== userId && t.agreement.sellerId !== userId,
      reference: t.reference,
      state: t.state,
      title: t.agreement.title,
      amountMinor: t.agreement.amountMinor.toString(),
      currency: t.agreement.currency,
      role: this.roleOf(t.agreement, userId),
      payoutType: t.agreement.payoutType,
      hasBuyer: t.agreement.buyerId != null,
      updatedAt: t.updatedAt,
    }));
  }

  /** The user's side of a deal; someone invited takes the side still empty. */
  private roleOf(ag: { buyerId: string | null; sellerId: string | null }, userId: string): "BUYER" | "SELLER" {
    if (ag.buyerId === userId) return "BUYER";
    if (ag.sellerId === userId) return "SELLER";
    return ag.buyerId === null ? "BUYER" : "SELLER";
  }

  private async loadAuthorized(id: string, userId: string) {
    const tx = await this.prisma.transaction.findUnique({
      where: { id },
      include: {
        agreement: {
          include: {
            milestones: { orderBy: { order: "asc" } },
            requirements: { orderBy: { order: "asc" } },
          },
        },
        stateHistory: { orderBy: { createdAt: "asc" } },
      },
    });
    if (!tx) throw new NotFoundException("Transaction not found");
    const isParty = tx.agreement.buyerId === userId || tx.agreement.sellerId === userId;
    if (!isParty) throw new ForbiddenException("Not a party to this transaction");
    return tx;
  }

  async getForUser(id: string, userId: string) {
    const tx = await this.loadAuthorized(id, userId);
    // Tell the client which side it is on so the UI can show seller-only controls
    // (e.g. ticking requirements off) without a second request.
    const viewerRole = tx.agreement.sellerId === userId ? "SELLER" : "BUYER";
    const f = feesForAgreement(tx.agreement);
    const fees = {
      platformFeeMinor: f.platformFee.amount.toString(),
      buyerFeeMinor: f.buyerFee.amount.toString(),
      sellerFeeMinor: f.sellerFee.amount.toString(),
      buyerTotalMinor: f.buyerTotal.amount.toString(),
      sellerPayoutMinor: f.sellerPayout.amount.toString(),
    };
    // Someone else may have paid through the link: keep the invited address private.
    const { invitedBuyerEmail: _invited, ...agreement } = tx.agreement;
    return { ...tx, agreement, viewerRole, fees };
  }

  /**
   * Look up a transaction by its public reference ("payment ID"). Visible to a
   * party, or to anyone when the escrow is open (no buyer yet) so they can claim it.
   */
  async getByReferenceForUser(reference: string, userId: string) {
    const tx = await this.prisma.transaction.findUnique({
      where: { reference: reference.trim() },
      include: {
        agreement: {
          include: {
            milestones: { orderBy: { order: "asc" } },
            requirements: { orderBy: { order: "asc" } },
          },
        },
      },
    });
    if (!tx) throw new NotFoundException("No escrow found for that payment ID");
    const isSeller = tx.agreement.sellerId === userId;
    const isBuyer = tx.agreement.buyerId === userId;
    const claimable = tx.agreement.buyerId == null && !isSeller;
    if (!isSeller && !isBuyer && !claimable) {
      throw new ForbiddenException("This payment ID isn’t linked to your account");
    }
    return {
      id: tx.id,
      reference: tx.reference,
      state: tx.state,
      title: tx.agreement.title,
      description: tx.agreement.description,
      amountMinor: tx.agreement.amountMinor.toString(),
      currency: tx.agreement.currency,
      role: isBuyer || claimable ? "BUYER" : "SELLER",
      payoutType: tx.agreement.payoutType,
      claimable,
      milestones: tx.agreement.milestones.map((m) => ({
        id: m.id, order: m.order, title: m.title, amountMinor: m.amountMinor.toString(), status: m.status,
      })),
      requirements: tx.agreement.requirements.map((r) => ({
        id: r.id, order: r.order, title: r.title, detail: r.detail, status: r.status,
      })),
      updatedAt: tx.updatedAt,
    };
  }

  /**
   * Begin funding. This NEVER marks the transaction funded — that only happens
   * on a verified provider webhook. When no provider is configured, it returns a
   * truthful 503 configuration-required rather than simulating a payment.
   */
  async requestFunding(id: string, user: AuthUser) {
    const tx = await this.loadAuthorized(id, user.id);
    if (tx.agreement.buyerId !== user.id) {
      throw new ForbiddenException("Only the buyer can fund this transaction");
    }
    if (tx.state !== "AWAITING_PAYMENT") {
      throw new ConflictException(`Transaction is not awaiting payment (state=${tx.state})`);
    }

    const caps = this.payments.capabilities();
    if (!caps.liveMoneyMovementEnabled) {
      throw new ServiceUnavailableException({
        error: "PAYMENTS_NOT_CONFIGURED",
        message:
          "Funding is unavailable: no approved payment provider or fund-safeguarding " +
          "arrangement is configured. No money has been requested or moved.",
        provider: caps.provider,
      });
    }

    // With a configured provider, a PaymentIntent would be created here and the
    // transaction moved to PAYMENT_PROCESSING. Funding -> FUNDED is driven only
    // by a verified webhook event, never by this request.
    throw new ServiceUnavailableException({
      error: "PROVIDER_FLOW_NOT_IMPLEMENTED",
      message: "A live provider adapter must be implemented before funding can proceed.",
    });
  }

  /**
   * Internal server-side transition with optimistic concurrency and history.
   * `systemTriggered` must be true for provider/ledger-driven transitions.
   */
  async transition(
    id: string,
    to: TransactionState,
    opts: { actorId?: string; systemTriggered?: boolean; reason?: string },
  ) {
    return this.prisma.$transaction(async (db) => {
      const tx = await db.transaction.findUniqueOrThrow({ where: { id } });
      const from = tx.state as TransactionState;
      assertTransition(from, to, { systemTriggered: opts.systemTriggered });

      const updated = await db.transaction.updateMany({
        where: { id, version: tx.version },
        data: { state: to, version: { increment: 1 } },
      });
      if (updated.count !== 1) {
        throw new ConflictException("Transaction was modified concurrently; retry");
      }
      await db.transactionStateChange.create({
        data: {
          transactionId: id,
          fromState: from,
          toState: to,
          actorId: opts.actorId,
          systemDriven: opts.systemTriggered ?? false,
          reason: opts.reason,
        },
      });
      return { from, to };
    });
  }
}
