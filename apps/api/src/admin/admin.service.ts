import { BadRequestException, ForbiddenException, Injectable, NotFoundException, ServiceUnavailableException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { createDecipheriv } from "node:crypto";
import { Prisma, type IdentityDocumentType } from "@prisma/client";
import { signedEffect, type AccountType, type Role } from "@escrow/core";
import { avatarDataUrl } from "../users/upload-file";
import { PrismaService } from "../prisma/prisma.service";
import { NotificationsService } from "../notifications/notifications.service";
import type { ReviewKycDto, UpdateUserRolesDto, UpdateUserStatusDto } from "./dto";

// Reverse of the verification service's encryptSide: layout is iv(12) ‖ tag(16) ‖
// ciphertext, with side + mime bound into the AAD so sides can't be swapped.
function decryptSide(
  key: Buffer,
  verificationId: string,
  type: IdentityDocumentType,
  side: "front" | "back",
  mimeType: string,
  blob: Buffer,
): Buffer {
  const iv = blob.subarray(0, 12);
  const tag = blob.subarray(12, 28);
  const data = blob.subarray(28);
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAAD(Buffer.from(`${verificationId}:${type}:${side}:${mimeType}`));
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]);
}

// Dispute/ticket states that still need attention, for the overview counters.
const OPEN_DISPUTE_STATES = ["OPEN", "IN_REVIEW", "APPEALED"] as const;
const OPEN_TICKET_STATES = ["OPEN", "PENDING"] as const;
const PENDING_KYC_STATES = ["PENDING", "IN_REVIEW"] as const;

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly notifications: NotificationsService,
  ) {}

  /** Append an immutable audit entry for an administrative action. */
  private audit(
    db: Prisma.TransactionClient | PrismaService,
    actorId: string,
    action: string,
    entityType: string,
    entityId: string,
    metadata?: Prisma.InputJsonValue,
  ) {
    return db.auditLog.create({
      data: { actorId, action, entityType, entityId, metadata },
    });
  }

  // ---------------------------------------------------------------- overview

  async overview() {
    const [
      usersByStatus,
      txByState,
      openDisputes,
      openTickets,
      pendingKyc,
      pendingPayouts,
      pendingRefunds,
      pendingDeposits,
      recentUsers,
      recentTransactions,
      ledgerTotals,
    ] = await Promise.all([
      this.prisma.user.groupBy({ by: ["status"], where: { deletedAt: null }, _count: { _all: true } }),
      this.prisma.transaction.groupBy({ by: ["state"], _count: { _all: true } }),
      this.prisma.dispute.count({ where: { status: { in: [...OPEN_DISPUTE_STATES] } } }),
      this.prisma.supportTicket.count({ where: { status: { in: [...OPEN_TICKET_STATES] } } }),
      this.prisma.identityVerification.count({ where: { status: { in: [...PENDING_KYC_STATES] } } }),
      this.prisma.payout.count({ where: { status: "PENDING" } }),
      this.prisma.refund.count({ where: { status: "PENDING" } }),
      this.prisma.walletDeposit.count({ where: { provider: "bank_transfer", status: "PENDING" } }),
      this.prisma.user.findMany({
        where: { deletedAt: null },
        orderBy: { createdAt: "desc" },
        take: 6,
        select: { id: true, email: true, displayName: true, status: true, createdAt: true },
      }),
      this.prisma.transaction.findMany({
        orderBy: { createdAt: "desc" },
        take: 6,
        select: {
          id: true,
          reference: true,
          state: true,
          createdAt: true,
          agreement: { select: { title: true, amountMinor: true, currency: true } },
        },
      }),
      this.ledgerTotals(),
    ]);

    const totalUsers = usersByStatus.reduce((sum, row) => sum + row._count._all, 0);
    const totalTransactions = txByState.reduce((sum, row) => sum + row._count._all, 0);

    return {
      users: {
        total: totalUsers,
        byStatus: Object.fromEntries(usersByStatus.map((r) => [r.status, r._count._all])),
      },
      transactions: {
        total: totalTransactions,
        byState: Object.fromEntries(txByState.map((r) => [r.state, r._count._all])),
      },
      queues: {
        openDisputes,
        openTickets,
        pendingKyc,
        pendingDeposits,
        pendingPayouts,
        pendingRefunds,
      },
      ledgerTotals,
      recentUsers,
      recentTransactions: recentTransactions.map((t) => ({
        id: t.id,
        reference: t.reference,
        state: t.state,
        createdAt: t.createdAt,
        title: t.agreement.title,
        amountMinor: t.agreement.amountMinor,
        currency: t.agreement.currency,
      })),
    };
  }

  /** Derived balances per account type + currency (balances are never stored). */
  private async ledgerTotals() {
    const [accounts, grouped] = await Promise.all([
      this.prisma.ledgerAccount.findMany({ select: { id: true, type: true } }),
      this.prisma.ledgerPosting.groupBy({
        by: ["accountId", "direction", "currency"],
        _sum: { amountMinor: true },
      }),
    ]);
    const typeOf = new Map(accounts.map((a) => [a.id, a.type as AccountType]));
    // key = `${type}|${currency}` -> signed balance
    const totals = new Map<string, bigint>();
    for (const row of grouped) {
      const type = typeOf.get(row.accountId);
      if (!type) continue;
      const amount = row._sum.amountMinor ?? 0n;
      const signed = signedEffect(type, {
        accountId: row.accountId,
        direction: row.direction as "DEBIT" | "CREDIT",
        amount,
        currency: row.currency as never,
      });
      const key = `${type}|${row.currency}`;
      totals.set(key, (totals.get(key) ?? 0n) + signed);
    }
    return [...totals.entries()].map(([key, balanceMinor]) => {
      const [type, currency] = key.split("|");
      return { type, currency, balanceMinor };
    });
  }

  // ------------------------------------------------------------------- users

  async listUsers(params: { search?: string; status?: string }) {
    const where: Prisma.UserWhereInput = { deletedAt: null };
    if (params.status && params.status !== "ALL") {
      where.status = params.status as Prisma.UserWhereInput["status"];
    }
    if (params.search?.trim()) {
      const q = params.search.trim();
      where.OR = [
        { email: { contains: q, mode: "insensitive" } },
        { displayName: { contains: q, mode: "insensitive" } },
      ];
    }
    const users = await this.prisma.user.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 100,
      include: {
        roles: { include: { role: { select: { name: true } } } },
        verifications: { orderBy: { createdAt: "desc" }, take: 1, select: { status: true, level: true } },
        profileAvatar: { select: { content: true } },
      },
    });
    return users.map((u) => ({
      id: u.id,
      email: u.email,
      displayName: u.displayName,
      status: u.status,
      emailVerified: u.emailVerified,
      avatarUrl: avatarDataUrl(u.profileAvatar?.content),
      roles: u.roles.map((r) => r.role.name),
      verification: u.verifications[0]?.status ?? "UNVERIFIED",
      verificationLevel: u.verifications[0]?.level ?? "NONE",
      createdAt: u.createdAt,
    }));
  }

  async getUser(id: string) {
    const user = await this.prisma.user.findFirst({
      where: { id, deletedAt: null },
      include: {
        profile: true,
        profileAvatar: { select: { content: true } },
        roles: { include: { role: { select: { name: true } } } },
        verifications: { orderBy: { createdAt: "desc" }, take: 1 },
        _count: {
          select: {
            agreementsAsBuyer: true,
            agreementsAsSeller: true,
            supportTickets: true,
            sessions: true,
          },
        },
      },
    });
    if (!user) throw new NotFoundException("User not found");
    const deals = await this.prisma.transaction.findMany({
      where: { agreement: { OR: [{ buyerId: id }, { sellerId: id }] } },
      orderBy: { updatedAt: "desc" },
      take: 20,
      select: {
        id: true,
        reference: true,
        state: true,
        updatedAt: true,
        agreement: { select: { title: true, amountMinor: true, currency: true, buyerId: true } },
      },
    });
    return {
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      status: user.status,
      emailVerified: user.emailVerified,
      mfaEnabled: user.mfaEnabled,
      avatarUrl: avatarDataUrl(user.profileAvatar?.content),
      createdAt: user.createdAt,
      roles: user.roles.map((r) => r.role.name),
      profile: user.profile
        ? { legalName: user.profile.legalName, phone: user.profile.phone, country: user.profile.country }
        : null,
      verification: user.verifications[0]
        ? { status: user.verifications[0].status, level: user.verifications[0].level, reason: user.verifications[0].reason }
        : { status: "UNVERIFIED", level: "NONE", reason: null },
      counts: {
        asBuyer: user._count.agreementsAsBuyer,
        asSeller: user._count.agreementsAsSeller,
        tickets: user._count.supportTickets,
        sessions: user._count.sessions,
      },
      deals: deals.map((t) => ({
        id: t.id,
        reference: t.reference,
        title: t.agreement.title,
        role: t.agreement.buyerId === id ? "BUYER" : "SELLER",
        state: t.state,
        amountMinor: t.agreement.amountMinor.toString(),
        currency: t.agreement.currency,
        updatedAt: t.updatedAt,
      })),
    };
  }

  async setUserStatus(actorId: string, id: string, dto: UpdateUserStatusDto) {
    if (id === actorId && dto.status !== "ACTIVE") {
      throw new ForbiddenException("You cannot restrict or deactivate your own account.");
    }
    const user = await this.prisma.user.findFirst({ where: { id, deletedAt: null }, select: { id: true } });
    if (!user) throw new NotFoundException("User not found");

    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id },
        data: {
          status: dto.status as Prisma.UserUpdateInput["status"],
          deactivatedAt: dto.status === "DEACTIVATED" ? new Date() : null,
        },
      }),
      ...(dto.status === "DEACTIVATED"
        ? [this.prisma.session.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } })]
        : []),
    ]);
    await this.audit(this.prisma, actorId, "admin.user.status", "User", id, { status: dto.status });
    const statusBody: Record<string, string> = {
      ACTIVE: "Your account is active.",
      RESTRICTED: "Your account has been restricted. Some actions may be unavailable.",
      DEACTIVATED: "Your account has been deactivated.",
    };
    await this.notifications.notify(id, {
      type: "account.status",
      title: "Account status changed",
      body: statusBody[dto.status] ?? `Your account status is now ${dto.status}.`,
    });
    return this.getUser(id);
  }

  async setUserRoles(actorId: string, id: string, dto: UpdateUserRolesDto) {
    const roles = dto.roles as Role[];
    if (id === actorId && !roles.includes("ADMIN")) {
      throw new ForbiddenException("You cannot remove your own ADMIN role.");
    }
    const user = await this.prisma.user.findFirst({ where: { id, deletedAt: null }, select: { id: true } });
    if (!user) throw new NotFoundException("User not found");

    await this.prisma.$transaction(async (tx) => {
      // Ensure every named role row exists, then replace the user's assignments.
      for (const name of roles) {
        await tx.role.upsert({ where: { name }, update: {}, create: { name } });
      }
      const roleRows = await tx.role.findMany({ where: { name: { in: roles } }, select: { id: true } });
      await tx.userRole.deleteMany({ where: { userId: id } });
      if (roleRows.length > 0) {
        await tx.userRole.createMany({
          data: roleRows.map((r) => ({ userId: id, roleId: r.id })),
          skipDuplicates: true,
        });
      }
      await this.audit(tx, actorId, "admin.user.roles", "User", id, { roles });
      await this.notifications.notify(id, {
        type: "account.roles",
        title: "Your account roles were updated",
        body: roles.length ? `You now have the role(s): ${roles.join(", ")}.` : "Your roles were cleared.",
      }, tx);
    });
    return this.getUser(id);
  }

  // ------------------------------------------------------------ transactions

  async listTransactions(params: { state?: string; search?: string }) {
    const where: Prisma.TransactionWhereInput = {};
    if (params.state && params.state !== "ALL") where.state = params.state;
    if (params.search?.trim()) {
      const q = params.search.trim();
      where.OR = [
        { reference: { contains: q, mode: "insensitive" } },
        { agreement: { is: { title: { contains: q, mode: "insensitive" } } } },
        { agreement: { is: { reference: { contains: q, mode: "insensitive" } } } },
      ];
    }
    const txs = await this.prisma.transaction.findMany({
      where,
      orderBy: { updatedAt: "desc" },
      take: 100,
      select: {
        id: true,
        reference: true,
        state: true,
        createdAt: true,
        updatedAt: true,
        agreement: {
          select: {
            title: true,
            amountMinor: true,
            currency: true,
            buyer: { select: { email: true, displayName: true } },
            seller: { select: { email: true, displayName: true } },
          },
        },
        _count: { select: { disputes: true } },
      },
    });
    return txs.map((t) => ({
      id: t.id,
      reference: t.reference,
      state: t.state,
      title: t.agreement.title,
      amountMinor: t.agreement.amountMinor,
      currency: t.agreement.currency,
      buyer: t.agreement.buyer?.displayName ?? t.agreement.buyer?.email ?? null,
      seller: t.agreement.seller?.displayName ?? t.agreement.seller?.email ?? null,
      disputes: t._count.disputes,
      createdAt: t.createdAt,
      updatedAt: t.updatedAt,
    }));
  }

  // --------------------------------------------------------------------- kyc

  async listKyc(params: { status?: string }) {
    const where: Prisma.IdentityVerificationWhereInput = {};
    if (params.status && params.status !== "ALL") {
      where.status = params.status as Prisma.IdentityVerificationWhereInput["status"];
    } else {
      where.status = { in: [...PENDING_KYC_STATES] };
    }
    const rows = await this.prisma.identityVerification.findMany({
      where,
      orderBy: [{ submittedAt: "desc" }, { createdAt: "desc" }],
      take: 100,
      include: {
        user: { select: { id: true, email: true, displayName: true } },
        document: { select: { type: true } },
      },
    });
    return rows.map((v) => ({
      id: v.id,
      user: v.user,
      status: v.status,
      level: v.level,
      provider: v.provider,
      documentType: v.document?.type ?? null,
      reason: v.reason,
      submittedAt: v.submittedAt,
      createdAt: v.createdAt,
    }));
  }

  async reviewKyc(actorId: string, id: string, dto: ReviewKycDto) {
    const verification = await this.prisma.identityVerification.findUnique({ where: { id }, select: { id: true, userId: true } });
    if (!verification) throw new NotFoundException("Verification not found");
    if (dto.decision === "REJECT" && !dto.reason?.trim()) {
      throw new BadRequestException("A reason is required when rejecting.");
    }
    const approved = dto.decision === "APPROVE";
    await this.prisma.$transaction(async (tx) => {
      await tx.identityVerification.update({
        where: { id },
        data: {
          status: approved ? "VERIFIED" : "REJECTED",
          level: approved ? (dto.level ?? "BASIC") : "NONE",
          reason: approved ? null : dto.reason!.trim(),
          reviewedAt: new Date(),
        },
      });
      await this.audit(tx, actorId, approved ? "admin.kyc.approve" : "admin.kyc.reject", "IdentityVerification", id, {
        level: approved ? (dto.level ?? "BASIC") : undefined,
        reason: approved ? undefined : dto.reason?.trim(),
      });
      await this.notifications.notify(verification.userId, {
        type: approved ? "kyc.approved" : "kyc.rejected",
        title: approved ? "Identity verified" : "Identity verification declined",
        body: approved
          ? `Your identity was verified at ${(dto.level ?? "BASIC").toLowerCase()} level.`
          : `Your verification was declined: ${dto.reason!.trim()}`,
        data: { verificationId: id },
      }, tx);
    });
    return this.listKyc({ status: "ALL" }).then((rows) => rows.find((r) => r.id === id));
  }

  /** Decrypt and return both sides of a verification's document as data URLs. */
  async getKycDocument(actorId: string, id: string) {
    const keyB64 = this.config.get<string>("KYC_DOCUMENT_KEY");
    if (!keyB64) throw new ServiceUnavailableException("Document decryption is not configured.");

    const record = await this.prisma.identityVerification.findUnique({
      where: { id },
      select: {
        user: { select: { displayName: true } },
        document: {
          select: { type: true, mimeType: true, encrypted: true, backMimeType: true, encryptedBack: true },
        },
      },
    });
    if (!record) throw new NotFoundException("Verification not found");
    if (!record.document) throw new NotFoundException("No document was uploaded for this verification.");

    const key = Buffer.from(keyB64, "base64");
    const doc = record.document;
    let front: Buffer;
    let back: Buffer;
    try {
      front = decryptSide(key, id, doc.type, "front", doc.mimeType, Buffer.from(doc.encrypted));
      back = decryptSide(key, id, doc.type, "back", doc.backMimeType, Buffer.from(doc.encryptedBack));
    } catch {
      throw new BadRequestException("The document could not be decrypted (wrong key or corrupted data).");
    }

    // Record that an administrator viewed the identity document.
    await this.audit(this.prisma, actorId, "admin.kyc.view_document", "IdentityVerification", id);

    return {
      type: doc.type,
      user: record.user.displayName,
      front: { mimeType: doc.mimeType, dataUrl: `data:${doc.mimeType};base64,${front.toString("base64")}` },
      back: { mimeType: doc.backMimeType, dataUrl: `data:${doc.backMimeType};base64,${back.toString("base64")}` },
    };
  }

  // -------------------------------------------------------- payouts / refunds

  async listPayouts(params: { status?: string }) {
    const where: Prisma.PayoutWhereInput = {};
    if (params.status && params.status !== "ALL") where.status = params.status as Prisma.PayoutWhereInput["status"];
    else where.status = "PENDING";
    const rows = await this.prisma.payout.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 100,
      include: {
        transaction: {
          select: { reference: true, agreement: { select: { title: true, seller: { select: { displayName: true } } } } },
        },
        milestone: { select: { title: true } },
      },
    });
    return rows.map((p) => ({
      id: p.id,
      reference: p.transaction.reference,
      title: p.milestone ? `${p.transaction.agreement.title} · ${p.milestone.title}` : p.transaction.agreement.title,
      payee: p.transaction.agreement.seller?.displayName ?? null,
      origin: p.idempotencyKey.startsWith("dispute:") ? "DISPUTE" : p.milestoneId ? "MILESTONE" : "RELEASE",
      amountMinor: p.amountMinor,
      currency: p.currency,
      status: p.status,
      provider: p.provider,
      createdAt: p.createdAt,
    }));
  }

  async listRefunds(params: { status?: string }) {
    const where: Prisma.RefundWhereInput = {};
    if (params.status && params.status !== "ALL") where.status = params.status as Prisma.RefundWhereInput["status"];
    else where.status = "PENDING";
    const rows = await this.prisma.refund.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 100,
      include: {
        transaction: {
          select: { reference: true, agreement: { select: { title: true, buyer: { select: { displayName: true } } } } },
        },
      },
    });
    return rows.map((r) => ({
      id: r.id,
      reference: r.transaction.reference,
      title: r.transaction.agreement.title,
      payee: r.transaction.agreement.buyer?.displayName ?? null,
      origin: r.idempotencyKey.startsWith("dispute:") ? "DISPUTE" : "CANCELLATION",
      amountMinor: r.amountMinor,
      currency: r.currency,
      status: r.status,
      provider: r.provider,
      reason: r.reason,
      createdAt: r.createdAt,
    }));
  }

  // ---------------------------------------------------------------- disputes

  async listDisputes(params: { status?: string }) {
    const where: Prisma.DisputeWhereInput = {};
    if (params.status && params.status !== "ALL") where.status = params.status as Prisma.DisputeWhereInput["status"];
    else where.status = { in: [...OPEN_DISPUTE_STATES] };
    const rows = await this.prisma.dispute.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 100,
      include: {
        _count: { select: { messages: true } },
        transaction: {
          select: {
            id: true, reference: true, state: true,
            agreement: {
              select: {
                title: true, amountMinor: true, currency: true, buyerId: true,
                buyer: { select: { displayName: true, email: true } },
                seller: { select: { displayName: true, email: true } },
              },
            },
          },
        },
      },
    });
    return rows.map((d) => ({
      id: d.id,
      status: d.status,
      reason: d.reason,
      transactionId: d.transaction.id,
      reference: d.transaction.reference,
      transactionState: d.transaction.state,
      title: d.transaction.agreement.title,
      amountMinor: d.transaction.agreement.amountMinor,
      currency: d.transaction.agreement.currency,
      buyer: d.transaction.agreement.buyer?.displayName ?? d.transaction.agreement.buyer?.email ?? null,
      seller: d.transaction.agreement.seller?.displayName ?? null,
      openedBy: d.openedById === d.transaction.agreement.buyerId ? "BUYER" : "SELLER",
      messageCount: d._count.messages,
      createdAt: d.createdAt,
      updatedAt: d.updatedAt,
    }));
  }

  async getDispute(id: string) {
    const d = await this.prisma.dispute.findUnique({
      where: { id },
      include: {
        decision: true,
        messages: { orderBy: { createdAt: "asc" }, include: { author: { select: { id: true, displayName: true } } } },
        transaction: {
          include: {
            agreement: {
              include: {
                buyer: { select: { id: true, displayName: true, email: true } },
                seller: { select: { id: true, displayName: true, email: true } },
              },
            },
            deliveries: { orderBy: { createdAt: "desc" } },
          },
        },
      },
    });
    if (!d) throw new NotFoundException("Dispute not found");
    const ag = d.transaction.agreement;
    const roleOf = (userId: string) => (userId === ag.buyerId ? "BUYER" : userId === ag.sellerId ? "SELLER" : "STAFF");
    return {
      id: d.id,
      status: d.status,
      reason: d.reason,
      createdAt: d.createdAt,
      transaction: {
        id: d.transaction.id,
        reference: d.transaction.reference,
        state: d.transaction.state,
        title: ag.title,
        description: ag.description,
        amountMinor: ag.amountMinor,
        currency: ag.currency,
        buyer: ag.buyer,
        seller: ag.seller,
        deliveries: d.transaction.deliveries.map((x) => ({
          carrier: x.carrierName ?? x.carrier, trackingRef: x.trackingRef, status: x.status, createdAt: x.createdAt,
        })),
      },
      messages: d.messages.map((m) => ({
        id: m.id, body: m.body, authorName: m.author.displayName, role: roleOf(m.authorId), createdAt: m.createdAt,
      })),
      decision: d.decision
        ? { outcome: d.decision.outcome, rationale: d.decision.rationale, decidedById: d.decision.decidedById, createdAt: d.decision.createdAt }
        : null,
    };
  }

  async addDisputeMessage(actorId: string, id: string, body: string) {
    const dispute = await this.prisma.dispute.findUnique({
      where: { id },
      include: { transaction: { select: { id: true, agreement: { select: { buyerId: true, sellerId: true, title: true } } } } },
    });
    if (!dispute) throw new NotFoundException("Dispute not found");
    if (["RESOLVED", "CLOSED"].includes(dispute.status)) {
      throw new BadRequestException("This dispute is closed to new messages.");
    }
    const ag = dispute.transaction.agreement;
    if (actorId === ag.buyerId || actorId === ag.sellerId) {
      throw new ForbiddenException("You’re a party to this transaction; reply from your dashboard instead.");
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.disputeMessage.create({ data: { disputeId: id, authorId: actorId, body } });
      await tx.dispute.update({
        where: { id },
        data: { status: dispute.status === "OPEN" ? "IN_REVIEW" : dispute.status, updatedAt: new Date() },
      });
      await this.audit(tx, actorId, "admin.dispute.message", "Dispute", id);
      for (const party of [ag.buyerId, ag.sellerId]) {
        if (party) {
          await this.notifications.notify(party, {
            type: "dispute.message",
            title: "New message on your dispute",
            body: `The dispute team replied on "${ag.title}".`,
            data: { disputeId: id, transactionId: dispute.transaction.id },
          }, tx);
        }
      }
    });
    return this.getDispute(id);
  }

  // ----------------------------------------------------------------- support

  async listTickets(params: { status?: string }) {
    const where: Prisma.SupportTicketWhereInput = {};
    if (params.status && params.status !== "ALL") where.status = params.status as Prisma.SupportTicketWhereInput["status"];
    else where.status = { in: [...OPEN_TICKET_STATES] };
    const rows = await this.prisma.supportTicket.findMany({
      where,
      orderBy: { updatedAt: "desc" },
      take: 100,
      include: {
        user: { select: { displayName: true, email: true } },
        _count: { select: { messages: true } },
      },
    });
    return rows.map((t) => ({
      id: t.id,
      reference: t.reference,
      subject: t.subject,
      category: t.category,
      priority: t.priority,
      status: t.status,
      relatedReference: t.relatedReference,
      user: t.user.displayName ?? t.user.email,
      messageCount: t._count.messages,
      createdAt: t.createdAt,
      updatedAt: t.updatedAt,
    }));
  }

  async getTicket(id: string) {
    const t = await this.prisma.supportTicket.findUnique({
      where: { id },
      include: {
        user: { select: { id: true, displayName: true, email: true } },
        attachments: true,
        messages: { orderBy: { createdAt: "asc" }, include: { author: { select: { displayName: true } } } },
      },
    });
    if (!t) throw new NotFoundException("Ticket not found");
    return {
      id: t.id,
      reference: t.reference,
      subject: t.subject,
      category: t.category,
      priority: t.priority,
      status: t.status,
      relatedReference: t.relatedReference,
      user: t.user,
      createdAt: t.createdAt,
      attachments: t.attachments.map((a) => ({ id: a.id, fileName: a.fileName, contentType: a.contentType, sizeBytes: a.sizeBytes })),
      messages: t.messages.map((m) => ({
        id: m.id, body: m.body, authorName: m.author.displayName, fromSupport: m.fromSupport, createdAt: m.createdAt,
      })),
    };
  }

  async replyTicket(actorId: string, id: string, body: string) {
    const ticket = await this.prisma.supportTicket.findUnique({ where: { id }, select: { id: true, userId: true, status: true, subject: true } });
    if (!ticket) throw new NotFoundException("Ticket not found");
    if (ticket.status === "CLOSED") throw new BadRequestException("This ticket is closed.");
    await this.prisma.$transaction(async (tx) => {
      await tx.supportTicketMessage.create({ data: { ticketId: id, authorId: actorId, body, fromSupport: true } });
      // PENDING = waiting on the customer.
      await tx.supportTicket.update({ where: { id }, data: { status: "PENDING", updatedAt: new Date() } });
      await this.audit(tx, actorId, "admin.ticket.reply", "SupportTicket", id);
      await this.notifications.notify(ticket.userId, {
        type: "support.reply",
        title: "Support replied to your ticket",
        body: `New reply on "${ticket.subject}".`,
        data: { ticketId: id },
      }, tx);
    });
    return this.getTicket(id);
  }

  async setTicketStatus(actorId: string, id: string, status: "OPEN" | "PENDING" | "RESOLVED" | "CLOSED") {
    const ticket = await this.prisma.supportTicket.findUnique({ where: { id }, select: { id: true } });
    if (!ticket) throw new NotFoundException("Ticket not found");
    await this.prisma.supportTicket.update({ where: { id }, data: { status } });
    await this.audit(this.prisma, actorId, "admin.ticket.status", "SupportTicket", id, { status });
    return this.getTicket(id);
  }

  // ------------------------------------------------------------------- audit

  async listAudit(params: { entityType?: string; limit?: number }) {
    const where: Prisma.AuditLogWhereInput = {};
    if (params.entityType && params.entityType !== "ALL") where.entityType = params.entityType;
    const rows = await this.prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: Math.min(params.limit ?? 100, 200),
      include: { actor: { select: { email: true, displayName: true } } },
    });
    return rows.map((a) => ({
      id: a.id,
      action: a.action,
      entityType: a.entityType,
      entityId: a.entityId,
      actor: a.actor ? (a.actor.displayName ?? a.actor.email) : "System",
      metadata: a.metadata,
      createdAt: a.createdAt,
    }));
  }
}
