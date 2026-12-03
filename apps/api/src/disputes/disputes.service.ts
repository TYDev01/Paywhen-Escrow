import { Injectable, NotFoundException, ForbiddenException, ConflictException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { NotificationsService } from "../notifications/notifications.service";
import { lockTransaction, moveState } from "../common/tx-state";
import type { OpenDisputeDto, DisputeMessageDto } from "./dto";

// Money is held in these states, so a dispute can freeze it.
const DISPUTABLE_STATES = ["FUNDED", "IN_PROGRESS", "DELIVERED", "INSPECTION"];
const PRE_PAYMENT_STATES = ["DRAFT", "PENDING_COUNTERPARTY_ACCEPTANCE", "AWAITING_PAYMENT"];

// A dispute is visible to both parties of the underlying transaction.
const partyWhere = (userId: string) => ({
  transaction: { agreement: { OR: [{ buyerId: userId }, { sellerId: userId }] } },
});

@Injectable()
export class DisputesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  async listForUser(userId: string) {
    const disputes = await this.prisma.dispute.findMany({
      where: partyWhere(userId),
      include: {
        transaction: { include: { agreement: true } },
        _count: { select: { messages: true } },
      },
      orderBy: { updatedAt: "desc" },
    });
    return disputes.map((d) => this.summary(d, userId));
  }

  async getForUser(id: string, userId: string) {
    const dispute = await this.prisma.dispute.findFirst({
      where: { id, ...partyWhere(userId) },
      include: {
        transaction: { include: { agreement: true } },
        _count: { select: { messages: true } },
        messages: {
          orderBy: { createdAt: "asc" },
          include: { author: { select: { id: true, displayName: true } } },
        },
        decision: true,
      },
    });
    if (!dispute) throw new NotFoundException("Dispute not found");
    return {
      ...this.summary(dispute, userId),
      messages: dispute.messages.map((m) => ({
        id: m.id,
        body: m.body,
        authorName: m.author.displayName,
        mine: m.authorId === userId,
        // Messages from neither party come from the platform's dispute team.
        fromStaff:
          m.authorId !== dispute.transaction.agreement.buyerId &&
          m.authorId !== dispute.transaction.agreement.sellerId,
        createdAt: m.createdAt,
      })),
      decision: dispute.decision
        ? { outcome: dispute.decision.outcome, rationale: dispute.decision.rationale, createdAt: dispute.decision.createdAt }
        : null,
    };
  }

  async open(userId: string, dto: OpenDisputeDto) {
    const disputeId = await this.prisma.$transaction(async (db) => {
      // Lock the escrow so the dispute and any release/cancel can't interleave.
      const tx = await lockTransaction(db, dto.transactionId);
      const isParty = tx.agreement.buyerId === userId || tx.agreement.sellerId === userId;
      if (!isParty) throw new ForbiddenException("Not a party to this transaction");
      const open = await db.dispute.count({
        where: { transactionId: tx.id, status: { in: ["OPEN", "IN_REVIEW", "APPEALED"] } },
      });
      if (open > 0 || tx.state === "DISPUTED") {
        throw new ConflictException("This transaction already has an open dispute");
      }
      if (!DISPUTABLE_STATES.includes(tx.state)) {
        throw new ConflictException(
          PRE_PAYMENT_STATES.includes(tx.state)
            ? "There’s nothing to dispute until the escrow is paid. You can cancel it instead."
            : `This transaction can’t be disputed (status: ${tx.state.toLowerCase().replace(/_/g, " ")}).`,
        );
      }

      // Freeze the escrow: no release, auto-release or cancel while disputed.
      await moveState(db, tx, [{ to: "DISPUTED", actorId: userId, reason: "Dispute opened" }]);
      const dispute = await db.dispute.create({
        data: {
          transactionId: tx.id,
          openedById: userId,
          reason: dto.reason,
          messages: { create: { authorId: userId, body: dto.reason } },
        },
      });
      await db.auditLog.create({
        data: { actorId: userId, entityType: "Dispute", entityId: dispute.id, action: "dispute.opened" },
      });
      const other = tx.agreement.buyerId === userId ? tx.agreement.sellerId : tx.agreement.buyerId;
      if (other) {
        await this.notifications.notify(other, {
          type: "dispute.opened",
          title: "A dispute was opened",
          body: `A dispute was opened on "${tx.agreement.title}". Payment is on hold until it’s resolved.`,
          data: { disputeId: dispute.id, transactionId: tx.id },
        }, db);
      }
      return dispute.id;
    });
    return this.getForUser(disputeId, userId);
  }

  async addMessage(id: string, userId: string, dto: DisputeMessageDto) {
    const dispute = await this.prisma.dispute.findFirst({ where: { id, ...partyWhere(userId) } });
    if (!dispute) throw new NotFoundException("Dispute not found");
    if (["RESOLVED", "CLOSED"].includes(dispute.status)) {
      throw new ConflictException("This dispute is closed to new messages");
    }
    await this.prisma.$transaction([
      this.prisma.disputeMessage.create({ data: { disputeId: id, authorId: userId, body: dto.body } }),
      this.prisma.dispute.update({ where: { id }, data: { updatedAt: new Date() } }),
    ]);
    return this.getForUser(id, userId);
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private summary(d: any, userId: string) {
    return {
      id: d.id,
      status: d.status,
      reason: d.reason,
      transactionId: d.transactionId,
      transactionReference: d.transaction.reference,
      title: d.transaction.agreement.title,
      amountMinor: d.transaction.agreement.amountMinor.toString(),
      currency: d.transaction.agreement.currency,
      role: d.transaction.agreement.buyerId === userId ? "BUYER" : "SELLER",
      openedByMe: d.openedById === userId,
      messageCount: d._count?.messages ?? 0,
      responseDueAt: d.responseDueAt,
      createdAt: d.createdAt,
      updatedAt: d.updatedAt,
    };
  }
}
