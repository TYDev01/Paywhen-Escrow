import { Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";

export interface NotifyInput {
  type: string;
  title: string;
  body: string;
  data?: Prisma.InputJsonValue;
  // When set, a repeat event with the same key for the same user won't duplicate.
  dedupeKey?: string;
}

@Injectable()
export class NotificationsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Emit a notification to a user. Safe to call from inside a transaction by
   * passing the transaction client. Never throws into the caller's flow —
   * a failed notification must not fail the action that triggered it.
   */
  async notify(userId: string, input: NotifyInput, db?: Prisma.TransactionClient): Promise<void> {
    const client = db ?? this.prisma;
    const data = {
      userId,
      type: input.type,
      title: input.title,
      body: input.body,
      dataJson: input.data,
      dedupeKey: input.dedupeKey ?? null,
    };
    try {
      if (input.dedupeKey) {
        await client.notification.upsert({
          where: { userId_dedupeKey: { userId, dedupeKey: input.dedupeKey } },
          create: data,
          update: {},
        });
      } else {
        await client.notification.create({ data });
      }
    } catch {
      /* notifications are best-effort */
    }
  }

  async listForUser(userId: string) {
    const [items, unreadCount] = await Promise.all([
      this.prisma.notification.findMany({
        where: { userId },
        orderBy: { createdAt: "desc" },
        take: 30,
      }),
      this.prisma.notification.count({ where: { userId, readAt: null } }),
    ]);
    return {
      unreadCount,
      items: items.map((n) => ({
        id: n.id,
        type: n.type,
        title: n.title,
        body: n.body,
        data: n.dataJson,
        read: n.readAt !== null,
        createdAt: n.createdAt,
      })),
    };
  }

  async markRead(userId: string, id: string) {
    await this.prisma.notification.updateMany({
      where: { id, userId, readAt: null },
      data: { readAt: new Date() },
    });
    return this.listForUser(userId);
  }

  async markAllRead(userId: string) {
    await this.prisma.notification.updateMany({
      where: { userId, readAt: null },
      data: { readAt: new Date() },
    });
    return this.listForUser(userId);
  }
}
