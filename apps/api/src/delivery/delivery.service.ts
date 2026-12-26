import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { lockTransaction, moveState, requireSellerId } from "../common/tx-state";
import { NotificationsService } from "../notifications/notifications.service";
import { CARRIERS, carrierLabel, findCarrier, trackingUrl } from "./carriers";
import type { SubmitDeliveryDto } from "./dto";

@Injectable()
export class DeliveryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  carriers() {
    return CARRIERS.map((c) => ({ code: c.code, name: c.name, hasLink: Boolean(c.url || c.page) }));
  }

  private async loadTx(transactionId: string, userId: string) {
    const tx = await this.prisma.transaction.findUnique({
      where: { id: transactionId },
      include: { agreement: { select: { title: true, buyerId: true, sellerId: true } } },
    });
    if (!tx) throw new NotFoundException("Transaction not found");
    const isSeller = tx.agreement.sellerId === userId;
    const isBuyer = tx.agreement.buyerId === userId;
    if (!isSeller && !isBuyer) throw new ForbiddenException("Not a party to this transaction");
    return { tx, isSeller, isBuyer };
  }

  private view(d: {
    id: string; carrier: string | null; carrierName: string | null; trackingRef: string | null;
    note: string | null; status: string; createdAt: Date;
  }) {
    return {
      id: d.id,
      carrier: d.carrier,
      carrierLabel: carrierLabel(d.carrier, d.carrierName),
      trackingNumber: d.trackingRef,
      trackingUrl: trackingUrl(d.carrier, d.trackingRef),
      note: d.note,
      status: d.status,
      createdAt: d.createdAt,
    };
  }

  /** Delivery details for a transaction (latest first), visible to both parties. */
  async getForTransaction(transactionId: string, userId: string) {
    const { tx, isSeller, isBuyer } = await this.loadTx(transactionId, userId);
    const deliveries = await this.prisma.delivery.findMany({
      where: { transactionId: tx.id },
      orderBy: { createdAt: "desc" },
    });
    const inspectionDueAt = deliveries.find((d) => d.inspectionDueAt)?.inspectionDueAt ?? null;
    return {
      state: tx.state,
      isSeller,
      isBuyer,
      canSubmit: isSeller && (tx.state === "FUNDED" || tx.state === "IN_PROGRESS"),
      canConfirm: isBuyer && tx.state === "DELIVERED",
      canRelease: isBuyer && (tx.state === "DELIVERED" || tx.state === "INSPECTION"),
      inspectionDueAt: tx.state === "INSPECTION" ? inspectionDueAt : null,
      deliveries: deliveries.map((d) => this.view(d)),
    };
  }

  /** Seller submits shipment details; advances the escrow to DELIVERED. */
  async submit(transactionId: string, userId: string, dto: SubmitDeliveryDto) {
    const { isSeller } = await this.loadTx(transactionId, userId);
    if (!isSeller) throw new ForbiddenException("Only the seller can submit delivery details.");
    if (!findCarrier(dto.carrier)) throw new BadRequestException("Choose a valid delivery company.");
    if (dto.carrier === "OTHER" && !dto.carrierName?.trim()) {
      throw new BadRequestException("Enter the delivery company name.");
    }

    const created = await this.prisma.$transaction(async (db) => {
      // Re-read under lock: the state may have changed (e.g. a dispute or cancel).
      const tx = await lockTransaction(db, transactionId);
      if (tx.state !== "FUNDED" && tx.state !== "IN_PROGRESS") {
        throw new ConflictException(`Delivery can’t be submitted in the current state (${tx.state.toLowerCase().replace(/_/g, " ")}).`);
      }
      const delivery = await db.delivery.create({
        data: {
          transactionId: tx.id,
          submittedById: userId,
          carrier: dto.carrier,
          carrierName: dto.carrier === "OTHER" ? dto.carrierName!.trim() : null,
          trackingRef: dto.trackingNumber.trim(),
          note: dto.note?.trim() || null,
          status: "SUBMITTED",
        },
      });

      // FUNDED -> IN_PROGRESS -> DELIVERED (both buyer/seller-allowed transitions).
      await moveState(db, tx, [
        ...(tx.state === "FUNDED" ? [{ to: "IN_PROGRESS" as const, actorId: userId, reason: "Shipment in progress" }] : []),
        { to: "DELIVERED", actorId: userId, reason: "Seller submitted delivery details" },
      ]);

      await db.auditLog.create({
        data: { actorId: userId, entityType: "Delivery", entityId: delivery.id, action: "delivery.submitted" },
      });

      if (tx.agreement.buyerId) {
        const link = trackingUrl(dto.carrier, dto.trackingNumber);
        await this.notifications.notify(tx.agreement.buyerId, {
          type: "delivery.submitted",
          title: "Your item has shipped",
          body: `${carrierLabel(dto.carrier, dto.carrierName ?? null)} · tracking ${dto.trackingNumber.trim()}. ${link ? "Track it from your transaction." : ""}`.trim(),
          data: { transactionId: tx.id, trackingUrl: link },
        }, db);
      }
      return delivery;
    });

    return this.view(created);
  }

  /** Buyer confirms they received the item; advances DELIVERED -> INSPECTION. */
  async confirmReceipt(transactionId: string, userId: string) {
    const { isBuyer } = await this.loadTx(transactionId, userId);
    if (!isBuyer) throw new ForbiddenException("Only the buyer can confirm receipt.");
    const inspectionDueAt = await this.prisma.$transaction(async (db) => {
      const tx = await lockTransaction(db, transactionId);
      if (tx.state !== "DELIVERED") {
        throw new ConflictException(`Nothing to confirm in the current state (${tx.state.toLowerCase().replace(/_/g, " ")}).`);
      }
      await moveState(db, tx, [{ to: "INSPECTION", actorId: userId, reason: "Buyer confirmed receipt" }]);
      // The inspection window starts now; when it ends without a dispute the
      // payment is released to the seller automatically.
      const hours = tx.agreement.currentVersion?.inspectionPeriodH ?? 72;
      const dueAt = new Date(Date.now() + hours * 60 * 60 * 1000);
      await db.delivery.updateMany({
        where: { transactionId: tx.id, status: "SUBMITTED" },
        data: { status: "ACCEPTED", inspectionDueAt: dueAt },
      });
      await db.auditLog.create({
        data: { actorId: userId, entityType: "Transaction", entityId: tx.id, action: "delivery.received" },
      });
      await this.notifications.notify(requireSellerId(tx.agreement), {
        type: "delivery.received",
        title: "Buyer confirmed receipt",
        body: `The buyer confirmed receiving "${tx.agreement.title}". It’s now in the inspection period.`,
        data: { transactionId: tx.id },
      }, db);
      return dueAt;
    });
    return { state: "INSPECTION", inspectionDueAt };
  }
}
