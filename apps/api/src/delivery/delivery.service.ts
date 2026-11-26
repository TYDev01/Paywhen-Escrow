import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { assertTransition, type TransactionState } from "@escrow/core";
import { PrismaService } from "../prisma/prisma.service";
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
    return {
      state: tx.state,
      isSeller,
      isBuyer,
      canSubmit: isSeller && (tx.state === "FUNDED" || tx.state === "IN_PROGRESS"),
      canConfirm: isBuyer && tx.state === "DELIVERED",
      deliveries: deliveries.map((d) => this.view(d)),
    };
  }

  /** Seller submits shipment details; advances the escrow to DELIVERED. */
  async submit(transactionId: string, userId: string, dto: SubmitDeliveryDto) {
    const { tx, isSeller } = await this.loadTx(transactionId, userId);
    if (!isSeller) throw new ForbiddenException("Only the seller can submit delivery details.");
    if (tx.state !== "FUNDED" && tx.state !== "IN_PROGRESS") {
      throw new ConflictException(`Delivery can’t be submitted in the current state (${tx.state.toLowerCase()}).`);
    }
    if (!findCarrier(dto.carrier)) throw new BadRequestException("Choose a valid delivery company.");
    if (dto.carrier === "OTHER" && !dto.carrierName?.trim()) {
      throw new BadRequestException("Enter the delivery company name.");
    }

    const created = await this.prisma.$transaction(async (db) => {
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
      const hops: [TransactionState, TransactionState][] = tx.state === "FUNDED"
        ? [["FUNDED", "IN_PROGRESS"], ["IN_PROGRESS", "DELIVERED"]]
        : [["IN_PROGRESS", "DELIVERED"]];
      for (const [from, to] of hops) assertTransition(from, to, {});
      await db.transaction.update({
        where: { id: tx.id },
        data: {
          state: "DELIVERED",
          version: { increment: 1 },
          stateHistory: {
            create: hops.map(([from, to]) => ({
              fromState: from,
              toState: to,
              actorId: userId,
              reason: to === "DELIVERED" ? "Seller submitted delivery details" : "Shipment in progress",
            })),
          },
        },
      });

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
    const { tx, isBuyer } = await this.loadTx(transactionId, userId);
    if (!isBuyer) throw new ForbiddenException("Only the buyer can confirm receipt.");
    if (tx.state !== "DELIVERED") {
      throw new ConflictException(`Nothing to confirm in the current state (${tx.state.toLowerCase()}).`);
    }
    assertTransition("DELIVERED", "INSPECTION", {});
    await this.prisma.$transaction(async (db) => {
      await db.transaction.update({
        where: { id: tx.id },
        data: {
          state: "INSPECTION",
          version: { increment: 1 },
          stateHistory: { create: { fromState: "DELIVERED", toState: "INSPECTION", actorId: userId, reason: "Buyer confirmed receipt" } },
        },
      });
      await db.delivery.updateMany({ where: { transactionId: tx.id, status: "SUBMITTED" }, data: { status: "ACCEPTED" } });
      await db.auditLog.create({
        data: { actorId: userId, entityType: "Transaction", entityId: tx.id, action: "delivery.received" },
      });
      await this.notifications.notify(tx.agreement.sellerId, {
        type: "delivery.received",
        title: "Buyer confirmed receipt",
        body: `The buyer confirmed receiving "${tx.agreement.title}". It’s now in the inspection period.`,
        data: { transactionId: tx.id },
      }, db);
    });
    return { state: "INSPECTION" };
  }
}
