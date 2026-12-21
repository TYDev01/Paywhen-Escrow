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
import { generateReference } from "../common/reference";
import { lockTransaction, lockTransactionByReference, moveState } from "../common/tx-state";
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

  private payLink(reference: string): string {
    const base =
      this.config.get<string>("WEB_APP_URL") ??
      ((this.config.get<string>("CORS_ORIGINS") ?? "http://localhost:3000").split(",")[0]?.trim() || "http://localhost:3000");
    return `${base.replace(/\/$/, "")}/pay/${reference}`;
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

    // Two modes. Legacy: a counterparty email is supplied, binding both parties
    // up front. Open escrow: no email — the creator must be the seller, and a
    // buyer attaches later by paying the reference.
    const open = !dto.counterpartyEmail;
    let buyerId: string | null;
    let sellerId: string;

    if (open) {
      if (dto.creatorRole !== "SELLER") {
        throw new BadRequestException("Open escrows must be created by the seller. Add the buyer's email to create as the buyer.");
      }
      buyerId = null;
      sellerId = actor.id;
    } else {
      const counterparty = await this.prisma.user.findFirst({
        where: { email: { equals: dto.counterpartyEmail, mode: "insensitive" } },
      });
      if (!counterparty) throw new NotFoundException("Counterparty account not found");
      if (counterparty.id === actor.id) throw new BadRequestException("Buyer and seller must be different accounts");
      if (counterparty.status !== "ACTIVE") {
        throw new BadRequestException("That account can’t take part in escrows right now.");
      }
      buyerId = dto.creatorRole === "BUYER" ? actor.id : counterparty.id;
      sellerId = dto.creatorRole === "SELLER" ? actor.id : counterparty.id;
    }
    await this.assertSellerKyc(sellerId, amount.amount);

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

    return this.prisma.$transaction(async (db) => {
      const agreement = await db.escrowAgreement.create({
        data: {
          reference: generateReference("ESC"),
          title: dto.title,
          description: dto.description ?? "",
          category: dto.category,
          buyerId,
          sellerId,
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
          images: dto.images?.length
            ? { create: dto.images.map((img) => ({
                fileName: img.fileName,
                contentType: img.contentType,
                sizeBytes: img.sizeBytes,
                uploadedById: actor.id,
              })) }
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

      // Open escrows wait in DRAFT for a buyer; bound escrows go straight to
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

    return this.prisma.$transaction(async (db) => {
      const tx = await lockTransaction(db, found.transaction!.id);
      const agreement = tx.agreement;
      if (!agreement.currentVersion) throw new NotFoundException("Agreement not found");
      const isParty = actor.id === agreement.buyerId || actor.id === agreement.sellerId;
      if (!isParty) throw new ForbiddenException("Not a party to this agreement");
      if (tx.state !== "PENDING_COUNTERPARTY_ACCEPTANCE") {
        if (tx.state === "DRAFT") throw new ConflictException("This escrow has no buyer yet.");
        // Already past acceptance (e.g. a repeated click): report the settled outcome.
        return { accepted: true, bothAccepted: true };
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
        where: { versionId, userId: { in: [agreement.buyerId!, agreement.sellerId] } },
        select: { userId: true },
      });
      const bothAccepted = new Set(acceptedBy.map((a) => a.userId)).size === 2;
      if (bothAccepted) {
        await moveState(db, tx, [
          { to: "AWAITING_PAYMENT", actorId: actor.id, reason: "Both parties accepted the agreed terms" },
        ]);
      }
      return { accepted: true, bothAccepted };
    });
  }

  /**
   * Invite a counterparty to an open escrow by email. If they already have an
   * account they also get an in-app notification; otherwise they get an email
   * invitation to sign up and pay. Only the seller/creator can invite.
   */
  async invite(reference: string, dto: InviteDto, actor: AuthUser) {
    const email = dto.email.trim().toLowerCase();
    const tx = await this.prisma.transaction.findUnique({
      where: { reference: reference.trim() },
      include: { agreement: { include: { seller: { select: { displayName: true } } } } },
    });
    if (!tx) throw new NotFoundException("No escrow found for that payment ID");
    const ag = tx.agreement;
    if (ag.sellerId !== actor.id) {
      throw new ForbiddenException("Only the escrow creator can invite a buyer.");
    }
    if (ag.buyerId) {
      throw new ConflictException("This escrow already has a buyer.");
    }
    if (tx.state !== "DRAFT") {
      throw new ConflictException("This escrow is no longer open for invitations.");
    }
    if (email === actor.email.toLowerCase()) {
      throw new BadRequestException("You can’t invite yourself.");
    }

    // Invitation emails reach arbitrary addresses: cap them per sender and per escrow.
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const [sentToday, sentForEscrow] = await Promise.all([
      this.prisma.auditLog.count({ where: { actorId: actor.id, action: "escrow.invited", createdAt: { gte: since } } }),
      this.prisma.auditLog.count({ where: { entityType: "EscrowAgreement", entityId: ag.id, action: "escrow.invited" } }),
    ]);
    if (sentToday >= INVITES_PER_USER_PER_DAY) {
      throw new HttpException("You’ve reached today’s invitation limit. Share the payment link instead.", HttpStatus.TOO_MANY_REQUESTS);
    }
    if (sentForEscrow >= INVITES_PER_ESCROW) {
      throw new HttpException("This escrow has reached its invitation limit. Share the payment link instead.", HttpStatus.TOO_MANY_REQUESTS);
    }

    const link = this.payLink(tx.reference);
    const amountLabel = formatMoney(money(ag.amountMinor, ag.currency as CurrencyCode));
    const existing = await this.prisma.user.findFirst({
      where: { email: { equals: email, mode: "insensitive" } },
      select: { id: true },
    });

    const subject = `${ag.seller.displayName} invited you to an escrow payment`;
    await this.mail.send({
      to: email,
      subject,
      ...renderEmail({
        preheader: `${ag.title}: ${amountLabel}, held safely until you confirm delivery.`,
        heading: "You’ve been invited to pay securely",
        paragraphs: [
          `${ag.seller.displayName} has set up a secure escrow payment and invited you as the buyer.`,
        ],
        details: [
          { label: "Item", value: ag.title },
          { label: "Amount", value: amountLabel },
          { label: "Payment ID", value: tx.reference },
        ],
        button: { label: existing ? "Log in and pay" : "Create an account and pay", url: link },
        footnote: "Your money is held safely in escrow and only released to the seller when you confirm you’re happy with what you received.",
      }),
    });

    if (existing) {
      await this.notifications.notify(existing.id, {
        type: "escrow.invite",
        title: "You’ve been invited to an escrow",
        body: `${ag.seller.displayName} invited you to pay for "${ag.title}". Open it to review and pay.`,
        data: { reference: tx.reference, link },
        dedupeKey: `escrow.invite:${tx.id}:${existing.id}`,
      });
    }

    await this.prisma.auditLog.create({
      data: {
        actorId: actor.id,
        entityType: "EscrowAgreement",
        entityId: ag.id,
        action: "escrow.invited",
        metadata: { email, registered: Boolean(existing) },
      },
    });

    return { invited: true, registered: Boolean(existing), link };
  }
}
