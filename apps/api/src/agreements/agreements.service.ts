import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
} from "@nestjs/common";
import { createHash } from "node:crypto";
import {
  moneyFromDecimalString,
  computeFees,
  PLATFORM_FEE_BPS,
  serializeMoney,
  formatMoney,
  money,
  type CurrencyCode,
  type FeePayer,
} from "@escrow/core";
import { ConfigService } from "@nestjs/config";
import { PrismaService } from "../prisma/prisma.service";
import { renderEmail } from "../mail/templates";
import { MailService } from "../mail/mail.service";
import { NotificationsService } from "../notifications/notifications.service";
import { feesForAgreement } from "../common/escrow-fees";
import { generateReference } from "../common/reference";
import { lockTransaction, lockTransactionByReference, moveState, requireSellerId } from "../common/tx-state";
import { latestVerification, verificationStatus } from "../users/verification.service";
import type { CreateAgreementDto, InviteDto, UpdateRequirementDto } from "./dto";
import type { AuthUser } from "../common/decorators/current-user.decorator";

// Platform fee schedule. The rate (PLATFORM_FEE_BPS) lives in @escrow/core so
// the API, landing page and new-deal form always agree.
const PLATFORM_FEE_FIXED_MINOR = 0n;

// Invitation emails go to arbitrary addresses, so they are capped.
const INVITES_PER_USER_PER_DAY = 20;
const INVITES_PER_ESCROW = 5;
// Requirements can be ticked off only while the deal is still being delivered.
const REQUIREMENT_LOCKED_STATES = [
  "RELEASE_PENDING", "RELEASE_PROCESSING", "COMPLETED",
  "REFUND_PENDING", "REFUND_PROCESSING", "REFUNDED", "CANCELLED", "EXPIRED",
];

@Injectable()
export class AgreementsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly mail: MailService,
    private readonly notifications: NotificationsService,
  ) {}

  private webUrl(path: string): string {
    const base =
      this.config.get<string>("WEB_APP_URL") ??
      ((this.config.get<string>("CORS_ORIGINS") ?? "http://localhost:3000").split(",")[0]?.trim() || "http://localhost:3000");
    return `${base.replace(/\/$/, "")}${path}`;
  }

  private payLink(reference: string): string {
    return this.webUrl(`/pay/${reference}`);
  }

  /** Where a seller joins a deal a buyer created. */
  private dealLink(reference: string): string {
    return this.webUrl(`/deal/${reference}`);
  }

  /** Large escrows need a seller whose identity has been verified. */
  private async assertSellerKyc(sellerId: string, amountMinor: bigint) {
    const threshold = BigInt(this.config.get<bigint | string>("KYC_REQUIRED_ABOVE_MINOR") ?? 1_000_000_00n);
    if (amountMinor <= threshold) return;
    const latest = await this.prisma.identityVerification.findFirst({
      where: { userId: sellerId },
      ...latestVerification,
    });
    if (verificationStatus(latest) !== "VERIFIED") {
      throw new ForbiddenException(
        `Escrows above ${formatMoney(money(threshold, "NGN"))} need the seller to complete identity verification first.`,
      );
    }
  }

  private hashTerms(terms: unknown): string {
    return createHash("sha256").update(JSON.stringify(terms)).digest("hex");
  }

  async create(dto: CreateAgreementDto, actor: AuthUser) {
    const amount = moneyFromDecimalString(dto.amount, dto.currency as CurrencyCode);
    if (amount.amount <= 0n) {
      throw new BadRequestException("Amount must be positive");
    }
    if (dto.deliveryDeadline) {
      const deadline = new Date(dto.deliveryDeadline).getTime();
      const now = Date.now();
      if (Number.isNaN(deadline) || deadline <= now) {
        throw new BadRequestException("The delivery deadline must be in the future.");
      }
      if (deadline > now + 366 * 24 * 60 * 60 * 1000) {
        throw new BadRequestException("The delivery deadline can be at most a year away.");
      }
    }

    // Bound escrow: the email belongs to an account, so both parties are named
    // up front. Open escrow: no email, or one without an account yet. The other
    // party attaches later: a buyer through the payment link, a seller through
    // the deal link.
    const email = dto.counterpartyEmail;
    if (email === actor.email.toLowerCase()) {
      throw new BadRequestException("Buyer and seller must be different accounts");
    }
    const counterparty = email
      ? await this.prisma.user.findFirst({ where: { email: { equals: email, mode: "insensitive" } } })
      : null;
    const open = !counterparty;
    let buyerId: string | null;
    let sellerId: string | null;

    if (!counterparty) {
      buyerId = dto.creatorRole === "BUYER" ? actor.id : null;
      sellerId = dto.creatorRole === "SELLER" ? actor.id : null;
    } else {
      if (counterparty.id === actor.id) throw new BadRequestException("Buyer and seller must be different accounts");
      if (counterparty.status !== "ACTIVE") {
        throw new BadRequestException("That account can’t take part in escrows right now.");
      }
      buyerId = dto.creatorRole === "BUYER" ? actor.id : counterparty.id;
      sellerId = dto.creatorRole === "SELLER" ? actor.id : counterparty.id;
    }
    // Without a seller yet, this is checked when one accepts.
    if (sellerId) await this.assertSellerKyc(sellerId, amount.amount);

    const payoutType = dto.payoutType ?? "SINGLE";
    const milestones = this.resolveMilestones(payoutType, dto, amount.amount);

    // Buyer's product requirements / desired features. Trimmed, de-blanked and
    // capped; order is the submission order.
    const requirements = (dto.requirements ?? [])
      .map((r) => ({ title: r.title.trim(), detail: r.detail?.trim() || null }))
      .filter((r) => r.title.length > 0)
      .slice(0, 30);

    const fees = computeFees(amount, {
      percentageBps: PLATFORM_FEE_BPS,
      fixedMinorUnits: PLATFORM_FEE_FIXED_MINOR,
      payer: dto.feePayer as FeePayer,
    });

    const terms = {
      title: dto.title,
      description: dto.description ?? "",
      category: dto.category,
      amount: serializeMoney(amount),
      feePayer: dto.feePayer,
      fee: serializeMoney(fees.platformFee),
      buyerTotal: serializeMoney(fees.buyerTotal),
      sellerPayout: serializeMoney(fees.sellerPayout),
      payoutType,
      milestones: milestones.map((m) => ({ title: m.title, amount: m.amountMinor.toString() })),
      requirements: requirements.map((r) => ({ title: r.title, detail: r.detail })),
      inspectionPeriodHours: dto.inspectionPeriodHours,
      releaseConditions: dto.releaseConditions ?? null,
      refundConditions: dto.refundConditions ?? null,
      deliveryDeadline: dto.deliveryDeadline ?? null,
    };

    const created = await this.prisma.$transaction(async (db) => {
      const agreement = await db.escrowAgreement.create({
        data: {
          reference: generateReference("ESC"),
          title: dto.title,
          description: dto.description ?? "",
          category: dto.category,
          buyerId,
          sellerId,
          invitedSellerEmail: sellerId ? null : email,
          invitedBuyerEmail: buyerId ? null : email,
          amountMinor: amount.amount,
          currency: amount.currency,
          feePayer: dto.feePayer,
          feePercentBps: PLATFORM_FEE_BPS,
          feeFixedMinor: PLATFORM_FEE_FIXED_MINOR,
          payoutType,
          createdById: actor.id,
          milestones: milestones.length
            ? { create: milestones.map((m, i) => ({ order: i, title: m.title, amountMinor: m.amountMinor })) }
            : undefined,
          requirements: requirements.length
            ? { create: requirements.map((r, i) => ({
                order: i,
                title: r.title,
                detail: r.detail,
                createdById: actor.id,
              })) }
            : undefined,
        },
      });

      const version = await db.agreementVersion.create({
        data: {
          agreementId: agreement.id,
          versionNumber: 1,
          termsJson: terms,
          termsHash: this.hashTerms(terms),
          deliveryDeadline: dto.deliveryDeadline ? new Date(dto.deliveryDeadline) : null,
          inspectionPeriodH: dto.inspectionPeriodHours,
          releaseConditions: dto.releaseConditions,
          refundConditions: dto.refundConditions,
        },
      });

      await db.escrowAgreement.update({
        where: { id: agreement.id },
        data: { currentVersionId: version.id },
      });

      // The creator implicitly accepts the terms they authored.
      await db.agreementAcceptance.create({
        data: { versionId: version.id, userId: actor.id, role: dto.creatorRole },
      });

      // Open escrows wait in DRAFT for the other party; bound escrows go straight to
      // counterparty acceptance.
      const toState = open ? "DRAFT" : "PENDING_COUNTERPARTY_ACCEPTANCE";
      const transaction = await db.transaction.create({
        data: {
          reference: generateReference("TX"),
          agreementId: agreement.id,
          state: toState,
          stateHistory: open
            ? undefined
            : {
                create: {
                  fromState: "DRAFT",
                  toState: "PENDING_COUNTERPARTY_ACCEPTANCE",
                  actorId: actor.id,
                  reason: "Agreement created and sent for acceptance",
                },
              },
        },
      });

      return { agreement, version, transaction, fees: terms };
    });

    // After the commit: the deal stands even if the email can't be sent.
    let counterpartyEmailed = false;
    if (email && (await this.invitesSentToday(actor.id)) < INVITES_PER_USER_PER_DAY) {
      counterpartyEmailed = await this.sendInvitation({
        agreement: created.agreement,
        transaction: created.transaction,
        actorId: actor.id,
        email,
        inviteeId: counterparty?.id ?? null,
        inviteeRole: dto.creatorRole === "SELLER" ? "BUYER" : "SELLER",
      }).catch(() => false);
    }
    return { ...created, counterpartyEmailed };
  }

  /** Validate milestone inputs and return normalized rows (minor units). */
  /**
   * The seller marks one of the buyer's requirements MET or DECLINED (or back to
   * PENDING). Only the seller on the agreement may do this, and not once the deal
   * has closed.
   */
  async setRequirementStatus(
    agreementId: string,
    requirementId: string,
    dto: UpdateRequirementDto,
    actor: AuthUser,
  ) {
    const requirement = await this.prisma.productRequirement.findUnique({
      where: { id: requirementId },
      include: { agreement: { include: { transaction: true } } },
    });
    if (!requirement || requirement.agreementId !== agreementId) {
      throw new NotFoundException("Requirement not found");
    }
    if (requirement.agreement.sellerId !== actor.id) {
      throw new ForbiddenException("Only the seller can update a requirement's status");
    }
    const state = requirement.agreement.transaction?.state;
    if (state && REQUIREMENT_LOCKED_STATES.includes(state)) {
      throw new ConflictException("This deal is closed; requirements can no longer be updated");
    }
    const updated = await this.prisma.productRequirement.update({
      where: { id: requirementId },
      data: { status: dto.status },
    });
    return {
      id: updated.id,
      order: updated.order,
      title: updated.title,
      detail: updated.detail,
      status: updated.status,
    };
  }

  private resolveMilestones(payoutType: string, dto: CreateAgreementDto, totalMinor: bigint) {
    if (payoutType !== "MILESTONES") return [] as { title: string; amountMinor: bigint }[];
    const inputs = dto.milestones ?? [];
    if (inputs.length < 1) throw new BadRequestException("Add at least one milestone");
    const rows = inputs.map((m) => {
      const money = moneyFromDecimalString(m.amount, dto.currency as CurrencyCode);
      if (money.amount <= 0n) throw new BadRequestException("Each milestone amount must be positive");
      return { title: m.title, amountMinor: money.amount };
    });
    const sum = rows.reduce((acc, r) => acc + r.amountMinor, 0n);
    if (sum !== totalMinor) {
      throw new BadRequestException("Milestone amounts must add up to the total amount");
    }
    return rows;
  }

  /** A buyer attaches to an open escrow by its transaction reference ("payment ID"). */
  async claim(reference: string, actor: AuthUser) {
    return this.prisma.$transaction(async (db) => {
      // Lock the escrow so two buyers can't claim it at the same time.
      const tx = await lockTransactionByReference(db, reference.trim());
      if (!tx || !tx.agreement.currentVersion) {
        throw new NotFoundException("No escrow found for that payment ID");
      }
      const agreement = tx.agreement;
      if (agreement.sellerId === actor.id) {
        throw new BadRequestException("You can’t buy your own escrow");
      }
      if (agreement.buyerId && agreement.buyerId !== actor.id) {
        throw new ConflictException("This escrow already has a buyer");
      }
      if (agreement.buyerId === actor.id) {
        // Already claimed by this buyer: nothing to do.
        return { transactionId: tx.id, reference: tx.reference };
      }
      if (tx.state !== "DRAFT") {
        throw new ConflictException(`This escrow can’t be claimed (status: ${tx.state.toLowerCase().replace(/_/g, " ")}).`);
      }

      const versionId = tx.agreement.currentVersion.id;
      await db.escrowAgreement.update({ where: { id: agreement.id }, data: { buyerId: actor.id } });
      await db.agreementAcceptance.upsert({
        where: { versionId_userId: { versionId, userId: actor.id } },
        update: {},
        create: { versionId, userId: actor.id, role: "BUYER" },
      });
      // DRAFT -> PENDING_COUNTERPARTY_ACCEPTANCE -> AWAITING_PAYMENT (both now agree).
      await moveState(db, tx, [
        { to: "PENDING_COUNTERPARTY_ACCEPTANCE", actorId: actor.id, reason: "Buyer attached to open escrow" },
        { to: "AWAITING_PAYMENT", actorId: actor.id, reason: "Both parties accepted the agreed terms" },
      ]);
      await db.auditLog.create({
        data: { actorId: actor.id, entityType: "EscrowAgreement", entityId: agreement.id, action: "escrow.claimed" },
      });
      return { transactionId: tx.id, reference: tx.reference };
    });
  }

  /** Record the counterparty's acceptance; advance to AWAITING_PAYMENT when both agree. */
  async accept(agreementId: string, actor: AuthUser) {
    const found = await this.prisma.escrowAgreement.findUnique({
      where: { id: agreementId },
      select: { transaction: { select: { id: true } } },
    });
    if (!found?.transaction) throw new NotFoundException("Agreement not found");

    const result = await this.prisma.$transaction(async (db) => {
      const tx = await lockTransaction(db, found.transaction!.id);
      const agreement = tx.agreement;
      if (!agreement.currentVersion) throw new NotFoundException("Agreement not found");
      const isParty = actor.id === agreement.buyerId || actor.id === agreement.sellerId;
      if (!isParty) throw new ForbiddenException("Not a party to this agreement");
      if (tx.state !== "PENDING_COUNTERPARTY_ACCEPTANCE") {
        if (tx.state === "DRAFT") throw new ConflictException("This escrow is still waiting for the other party to join.");
        // Already past acceptance (e.g. a repeated click): report the settled outcome.
        return { accepted: true, bothAccepted: true, payReady: null };
      }

      const role = actor.id === agreement.buyerId ? "BUYER" : "SELLER";
      const versionId = agreement.currentVersion.id;
      await db.agreementAcceptance.upsert({
        where: { versionId_userId: { versionId, userId: actor.id } },
        update: {},
        create: { versionId, userId: actor.id, role },
      });

      // Both named parties must have accepted this exact version.
      const acceptedBy = await db.agreementAcceptance.findMany({
        where: { versionId, userId: { in: [agreement.buyerId!, requireSellerId(agreement)] } },
        select: { userId: true },
      });
      const bothAccepted = new Set(acceptedBy.map((a) => a.userId)).size === 2;
      if (bothAccepted) {
        await moveState(db, tx, [
          { to: "AWAITING_PAYMENT", actorId: actor.id, reason: "Both parties accepted the agreed terms" },
        ]);
      }
      // The buyer is waiting on the seller: tell them they can pay now.
      const payReady = bothAccepted && role === "SELLER" ? { tx, buyerId: agreement.buyerId! } : null;
      return { accepted: true, bothAccepted, payReady };
    });

    // After the commit: the acceptance stands even if the message can't be sent.
    if (result.payReady) await this.sendReadyToPay(result.payReady).catch(() => undefined);
    return { accepted: result.accepted, bothAccepted: result.bothAccepted };
  }

  /**
   * What a seller sees before joining a deal a buyer created: the terms they
   * would accept. Public to anyone with the link, like a payment link, and
   * closed once a seller has joined.
   */
  async dealSummary(reference: string) {
    const tx = await this.prisma.transaction.findUnique({
      where: { reference: reference.trim() },
      include: {
        agreement: {
          include: {
            buyer: { select: { displayName: true } },
            currentVersion: true,
            milestones: { orderBy: { order: "asc" } },
            requirements: { orderBy: { order: "asc" } },
          },
        },
      },
    });
    const ag = tx?.agreement;
    if (!tx || !ag?.buyer || !ag.currentVersion || ag.createdById !== ag.buyerId) {
      throw new NotFoundException("No deal found for this link.");
    }
    if (ag.sellerId || tx.state !== "DRAFT") {
      return { reference: tx.reference, open: false as const, transactionId: tx.id };
    }
    const fees = feesForAgreement(ag);
    return {
      reference: tx.reference,
      open: true as const,
      title: ag.title,
      description: ag.description,
      buyerName: ag.buyer.displayName,
      currency: ag.currency,
      amountMinor: ag.amountMinor.toString(),
      sellerFeeMinor: fees.sellerFee.amount.toString(),
      sellerPayoutMinor: fees.sellerPayout.amount.toString(),
      inspectionPeriodHours: ag.currentVersion.inspectionPeriodH,
      deliveryDeadline: ag.currentVersion.deliveryDeadline,
      releaseConditions: ag.currentVersion.releaseConditions,
      milestones: ag.milestones.map((m) => ({ id: m.id, title: m.title, amountMinor: m.amountMinor.toString() })),
      requirements: ag.requirements.map((r) => ({ id: r.id, title: r.title, detail: r.detail })),
      // Says that a particular address is required, never which one.
      restricted: ag.invitedSellerEmail !== null,
    };
  }

  /** A seller joins a deal a buyer created, accepting its terms. */
  async acceptAsSeller(reference: string, actor: AuthUser) {
    const joined = await this.prisma.$transaction(async (db) => {
      // Lock the deal so two sellers can't join at the same time.
      const tx = await lockTransactionByReference(db, reference.trim());
      const agreement = tx?.agreement;
      if (!tx || !agreement?.currentVersion || !agreement.buyerId) {
        throw new NotFoundException("No deal found for this link.");
      }
      // Already joined by this seller (e.g. a repeated click): nothing to do.
      if (agreement.sellerId === actor.id) return { tx, buyerId: agreement.buyerId, repeat: true };
      if (agreement.buyerId === actor.id) throw new BadRequestException("You can’t be the seller on your own order.");
      if (agreement.sellerId) throw new ConflictException("This deal already has a seller.");
      if (tx.state !== "DRAFT") {
        throw new ConflictException(`This deal can’t be accepted (status: ${tx.state.toLowerCase().replace(/_/g, " ")}).`);
      }
      // The buyer named this address, so a forwarded link can't redirect their money.
      if (agreement.invitedSellerEmail && agreement.invitedSellerEmail !== actor.email.toLowerCase()) {
        throw new ForbiddenException("This deal was sent to a different email address. Sign in with the address that received it.");
      }
      await this.assertSellerKyc(actor.id, agreement.amountMinor);

      const versionId = agreement.currentVersion.id;
      await db.escrowAgreement.update({ where: { id: agreement.id }, data: { sellerId: actor.id } });
      await db.agreementAcceptance.upsert({
        where: { versionId_userId: { versionId, userId: actor.id } },
        update: {},
        create: { versionId, userId: actor.id, role: "SELLER" },
      });
      // The buyer accepted by creating the deal, so both now agree.
      await moveState(db, tx, [
        { to: "PENDING_COUNTERPARTY_ACCEPTANCE", actorId: actor.id, reason: "Seller joined the deal" },
        { to: "AWAITING_PAYMENT", actorId: actor.id, reason: "Both parties accepted the agreed terms" },
      ]);
      await db.auditLog.create({
        data: { actorId: actor.id, entityType: "EscrowAgreement", entityId: agreement.id, action: "escrow.seller_joined" },
      });
      return { tx: { ...tx, agreement: { ...agreement, sellerId: actor.id } }, buyerId: agreement.buyerId, repeat: false };
    });

    if (!joined.repeat) await this.sendReadyToPay(joined).catch(() => undefined);
    return { transactionId: joined.tx.id, reference: joined.tx.reference };
  }

  /** Tell the buyer the seller accepted, by email (with the payment link) and in the app. */
  private async sendReadyToPay({ tx, buyerId }: {
    tx: Awaited<ReturnType<typeof lockTransaction>>;
    buyerId: string;
  }): Promise<void> {
    const ag = tx.agreement;
    const [buyer, seller] = await Promise.all([
      this.prisma.user.findUniqueOrThrow({ where: { id: buyerId }, select: { email: true } }),
      this.prisma.user.findUniqueOrThrow({ where: { id: requireSellerId(ag) }, select: { displayName: true } }),
    ]);
    const link = this.payLink(tx.reference);
    // What the buyer actually pays, including their share of the fee.
    const total = formatMoney(feesForAgreement(ag).buyerTotal);

    await this.notifications.notify(buyerId, {
      type: "escrow.accepted",
      title: "Your deal was accepted",
      body: `${seller.displayName} accepted "${ag.title}". You can now pay ${total} into escrow.`,
      data: { reference: tx.reference, transactionId: tx.id, link },
      dedupeKey: `escrow.accepted:${tx.id}`,
    });
    await this.mail.send({
      to: buyer.email,
      subject: `${seller.displayName} accepted your deal. You can pay now`,
      ...renderEmail({
        preheader: `${ag.title}: pay ${total} into escrow to get started.`,
        heading: "Your deal was accepted",
        paragraphs: [`${seller.displayName} accepted the terms. Pay into escrow so they can start on your order.`],
        details: [
          { label: "Item", value: ag.title },
          { label: "You pay", value: total },
          { label: "Payment ID", value: tx.reference },
        ],
        button: { label: "Pay now", url: link },
        footnote: "Your money is held safely in escrow and only released to the seller when you confirm you’re happy with what you received.",
      }),
    });
  }

  /**
   * Invite the missing party to an open escrow by email: the seller invites a
   * buyer to pay, or the buyer invites a seller to accept. If they already have
   * an account they also get an in-app notification.
   */
  async invite(reference: string, dto: InviteDto, actor: AuthUser) {
    const email = dto.email.trim().toLowerCase();
    const tx = await this.prisma.transaction.findUnique({
      where: { reference: reference.trim() },
      include: { agreement: true },
    });
    if (!tx) throw new NotFoundException("No escrow found for that payment ID");
    const ag = tx.agreement;
    if (ag.sellerId !== actor.id && ag.buyerId !== actor.id) {
      throw new ForbiddenException("Only the escrow creator can invite the other party.");
    }
    if (ag.buyerId && ag.sellerId) {
      throw new ConflictException("This escrow already has both parties.");
    }
    const inviteeRole = ag.sellerId === null ? "SELLER" : "BUYER";
    if (tx.state !== "DRAFT") {
      throw new ConflictException("This escrow is no longer open for invitations.");
    }
    if (email === actor.email.toLowerCase()) {
      throw new BadRequestException("You can’t invite yourself.");
    }

    // Invitation emails reach arbitrary addresses: cap them per sender and per escrow.
    const [sentToday, sentForEscrow] = await Promise.all([
      this.invitesSentToday(actor.id),
      this.prisma.auditLog.count({ where: { entityType: "EscrowAgreement", entityId: ag.id, action: "escrow.invited" } }),
    ]);
    if (sentToday >= INVITES_PER_USER_PER_DAY) {
      throw new HttpException("You’ve reached today’s invitation limit. Share the payment link instead.", HttpStatus.TOO_MANY_REQUESTS);
    }
    if (sentForEscrow >= INVITES_PER_ESCROW) {
      throw new HttpException("This escrow has reached its invitation limit. Share the payment link instead.", HttpStatus.TOO_MANY_REQUESTS);
    }

    const existing = await this.prisma.user.findFirst({
      where: { email: { equals: email, mode: "insensitive" } },
      select: { id: true },
    });
    if (inviteeRole === "SELLER") {
      // The latest address the buyer names is the only one that may accept.
      const { count } = await this.prisma.escrowAgreement.updateMany({
        where: { id: ag.id, sellerId: null },
        data: { invitedSellerEmail: email },
      });
      if (count === 0) throw new ConflictException("This escrow already has a seller.");
    } else {
      // Lists the deal in this person's account, now or once they sign up.
      await this.prisma.escrowAgreement.updateMany({
        where: { id: ag.id, buyerId: null },
        data: { invitedBuyerEmail: email },
      });
    }
    await this.sendInvitation({
      agreement: ag,
      transaction: tx,
      actorId: actor.id,
      email,
      inviteeId: existing?.id ?? null,
      inviteeRole,
    });
    return {
      invited: true,
      registered: Boolean(existing),
      link: inviteeRole === "BUYER" ? this.payLink(tx.reference) : this.dealLink(tx.reference),
    };
  }

  /** Invitation emails sent by this user in the last 24 hours. */
  private invitesSentToday(actorId: string): Promise<number> {
    return this.prisma.auditLog.count({
      where: { actorId, action: "escrow.invited", createdAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) } },
    });
  }

  /**
   * Tell the other party about a deal: an email with the order details and
   * their link, plus an in-app notification if they have an account. Buyers get
   * the payment link; sellers get the page where they accept the terms. Neither
   * needs an account to receive the email, only to act on it.
   * Returns whether the email was sent.
   */
  private async sendInvitation(input: {
    agreement: { id: string; title: string; amountMinor: bigint; currency: string; sellerId: string | null };
    transaction: { id: string; reference: string };
    actorId: string;
    email: string;
    inviteeId: string | null;
    inviteeRole: "BUYER" | "SELLER";
  }): Promise<boolean> {
    const { agreement: ag, transaction: tx, email, inviteeId } = input;
    const toBuyer = input.inviteeRole === "BUYER";
    const { displayName: sender } = await this.prisma.user.findUniqueOrThrow({
      where: { id: input.actorId },
      select: { displayName: true },
    });
    const link = toBuyer
      ? this.payLink(tx.reference)
      : ag.sellerId
        ? this.webUrl(`/dashboard/transactions/${tx.id}`)
        : this.dealLink(tx.reference);
    const amountLabel = formatMoney(money(ag.amountMinor, ag.currency as CurrencyCode));

    const emailed = await this.mail.send({
      to: email,
      subject: toBuyer ? `${sender} invited you to an escrow payment` : `${sender} wants to buy from you through escrow`,
      ...renderEmail({
        preheader: toBuyer
          ? `${ag.title}: ${amountLabel}, held safely until you confirm delivery.`
          : `${ag.title}: ${amountLabel}. Review the terms to get started.`,
        heading: toBuyer ? "You’ve been invited to pay securely" : "You have a new order",
        paragraphs: [
          toBuyer
            ? `${sender} has set up a secure escrow payment and invited you as the buyer.`
            : `${sender} has set up a secure escrow deal with you as the seller. Review and accept the terms so they can pay.`,
        ],
        details: [
          { label: "Item", value: ag.title },
          { label: "Amount", value: amountLabel },
          { label: "Payment ID", value: tx.reference },
        ],
        button: {
          label: toBuyer ? "Proceed" : "Review the deal",
          url: link,
        },
        footnote: toBuyer
          ? "Your money is held safely in escrow and only released to the seller when you confirm you’re happy with what you received."
          : "Don’t deliver anything until the deal shows as paid. The buyer’s money is then held safely in escrow until they confirm delivery.",
      }),
    });

    if (inviteeId) {
      await this.notifications.notify(inviteeId, {
        type: "escrow.invite",
        title: toBuyer ? "You’ve been invited to an escrow" : "You have a new order",
        body: toBuyer
          ? `${sender} invited you to pay for "${ag.title}". Open it to review and pay.`
          : `${sender} wants to buy "${ag.title}" from you. Review and accept the terms.`,
        data: { reference: tx.reference, transactionId: tx.id, link },
        dedupeKey: `escrow.invite:${tx.id}:${inviteeId}`,
      });
    }

    await this.prisma.auditLog.create({
      data: {
        actorId: input.actorId,
        entityType: "EscrowAgreement",
        entityId: ag.id,
        action: "escrow.invited",
        metadata: { email, registered: Boolean(inviteeId), emailed },
      },
    });
    return emailed;
  }
}
