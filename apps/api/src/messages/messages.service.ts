import { Injectable, NotFoundException, ForbiddenException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { NotificationsService } from "../notifications/notifications.service";
import type { SendMessageDto } from "./dto";

@Injectable()
export class MessagesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  /**
   * Load a transaction and confirm the caller is one of its two parties.
   * Deal chat is private to the buyer and seller of the escrow.
   */
  private async loadAuthorized(transactionId: string, userId: string) {
    const tx = await this.prisma.transaction.findUnique({
      where: { id: transactionId },
      include: { agreement: { select: { buyerId: true, sellerId: true, title: true } } },
    });
    if (!tx) throw new NotFoundException("Transaction not found");
    const { buyerId, sellerId } = tx.agreement;
    if (buyerId !== userId && sellerId !== userId) {
      throw new ForbiddenException("Not a party to this transaction");
    }
    const counterpartyId = buyerId === userId ? sellerId : buyerId;
    return { tx, counterpartyId };
  }

  async listForTransaction(transactionId: string, userId: string) {
    await this.loadAuthorized(transactionId, userId);
    const messages = await this.prisma.transactionMessage.findMany({
      where: { transactionId },
      orderBy: { createdAt: "asc" },
      include: { author: { select: { id: true, displayName: true } } },
    });
    return {
      messages: messages.map((m) => ({
        id: m.id,
        body: m.body,
        authorName: m.author.displayName,
        mine: m.authorId === userId,
        createdAt: m.createdAt,
      })),
    };
  }

  async send(transactionId: string, userId: string, dto: SendMessageDto) {
    const { tx, counterpartyId } = await this.loadAuthorized(transactionId, userId);

    await this.prisma.transactionMessage.create({
      data: { transactionId, authorId: userId, body: dto.body },
    });

    // Best-effort heads-up to the other party (never fails the send).
    if (counterpartyId) {
      await this.notifications.notify(counterpartyId, {
        type: "transaction.message",
        title: `New message on ${tx.agreement.title}`,
        body: dto.body.length > 120 ? `${dto.body.slice(0, 117)}…` : dto.body,
        data: { transactionId },
      });
    }

    return this.listForTransaction(transactionId, userId);
  }
}
