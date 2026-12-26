import { BadRequestException, Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import { MailService } from "../mail/mail.service";
import { renderEmail } from "../mail/templates";
import { PrismaService } from "../prisma/prisma.service";
import type { SendUserEmailDto } from "./dto";

// Emails handed to the provider at the same time.
const BATCH = 5;

/** "All users": people who can use the site and whose address is confirmed. */
const EVERYONE: Prisma.UserWhereInput = { deletedAt: null, status: { not: "DEACTIVATED" }, emailVerified: true };

/**
 * Emails an admin writes to one, several or all users. The request only queues
 * them; they are sent in the background. Each recipient is claimed before
 * sending, so nobody gets the same email twice, even with several servers or
 * after a restart.
 */
@Injectable()
export class AdminEmailService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(AdminEmailService.name);
  private running = false;
  private timer?: NodeJS.Timeout;

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
  ) {}

  /** Finish whatever a restart interrupted, and keep checking for anything left behind. */
  onApplicationBootstrap() {
    void this.deliver();
    this.timer = setInterval(() => void this.deliver(), 30_000);
    this.timer.unref();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  async send(actorId: string, dto: SendUserEmailDto) {
    const where: Prisma.UserWhereInput =
      dto.audience === "ALL" ? EVERYONE : { id: { in: dto.userIds ?? [] }, deletedAt: null };
    const users = await this.prisma.user.findMany({ where, select: { id: true } });
    if (users.length === 0) throw new BadRequestException("There’s nobody to send this to.");

    const email = await this.prisma.$transaction(async (db) => {
      const created = await db.adminEmail.create({
        data: {
          subject: dto.subject.trim(),
          message: dto.message.trim(),
          audience: dto.audience,
          createdById: actorId,
          recipients: { createMany: { data: users.map((u) => ({ userId: u.id })) } },
        },
      });
      await db.auditLog.create({
        data: {
          actorId,
          action: "admin.email.sent",
          entityType: "AdminEmail",
          entityId: created.id,
          metadata: { subject: created.subject, audience: dto.audience, recipients: users.length },
        },
      });
      return created;
    });
    void this.deliver();
    return { id: email.id, recipients: users.length };
  }

  /** Recent emails with their delivery progress, and how many "all users" is. */
  async list() {
    const [everyone, emails] = await Promise.all([
      this.prisma.user.count({ where: EVERYONE }),
      this.prisma.adminEmail.findMany({ orderBy: { createdAt: "desc" }, take: 20 }),
    ]);
    const ids = emails.map((e) => e.id);
    const [counts, senders, singles] = await Promise.all([
      this.prisma.adminEmailRecipient.groupBy({ by: ["emailId", "status"], where: { emailId: { in: ids } }, _count: { _all: true } }),
      this.prisma.user.findMany({ where: { id: { in: emails.map((e) => e.createdById) } }, select: { id: true, displayName: true } }),
      // Only used to name the person when there is just one.
      this.prisma.adminEmailRecipient.findMany({
        where: { emailId: { in: ids } },
        distinct: ["emailId"],
        select: { emailId: true, user: { select: { displayName: true } } },
      }),
    ]);
    return {
      everyone,
      emails: emails.map((e) => {
        const of = (...statuses: string[]) =>
          counts.filter((c) => c.emailId === e.id && statuses.includes(c.status)).reduce((n, c) => n + c._count._all, 0);
        const total = of("PENDING", "SENDING", "SENT", "FAILED");
        return {
          id: e.id,
          subject: e.subject,
          message: e.message,
          audience: e.audience,
          sentBy: senders.find((s) => s.id === e.createdById)?.displayName ?? null,
          recipient: total === 1 ? (singles.find((s) => s.emailId === e.id)?.user.displayName ?? null) : null,
          total,
          sent: of("SENT"),
          failed: of("FAILED"),
          waiting: of("PENDING", "SENDING"),
          createdAt: e.createdAt,
        };
      }),
    };
  }

  /** Send everything queued. One loop per server; it picks up new emails as it goes. */
  private async deliver(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      // A send takes seconds. One still "sending" after this long was cut off by
      // a restart, and may have gone out: report it as failed, don't repeat it.
      await this.prisma.adminEmailRecipient.updateMany({
        where: { status: "SENDING", updatedAt: { lt: new Date(Date.now() - 5 * 60_000) } },
        data: { status: "FAILED" },
      });
      for (;;) {
        const batch = await this.prisma.adminEmailRecipient.findMany({
          where: { status: "PENDING" },
          orderBy: { createdAt: "asc" },
          take: BATCH,
          include: { email: true, user: { select: { email: true, displayName: true, deletedAt: true } } },
        });
        if (batch.length === 0) break;
        await Promise.all(batch.map((r) => this.deliverOne(r)));
      }
    } catch (err) {
      this.logger.error(`Sending queued emails stopped: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      this.running = false;
    }
  }

  private async deliverOne(r: {
    id: string;
    email: { subject: string; message: string };
    user: { email: string; displayName: string; deletedAt: Date | null };
  }): Promise<void> {
    const claimed = await this.prisma.adminEmailRecipient.updateMany({
      where: { id: r.id, status: "PENDING" },
      data: { status: "SENDING" },
    });
    if (claimed.count === 0) return;
    const sent =
      !r.user.deletedAt &&
      (await this.mail.send({
        to: r.user.email,
        subject: r.email.subject,
        ...renderEmail({
          preheader: r.email.message.replace(/\s+/g, " ").slice(0, 120),
          heading: r.email.subject,
          paragraphs: [`Hi ${r.user.displayName},`, ...r.email.message.split(/\n+/).map((p) => p.trim()).filter(Boolean)],
          footnote: "You’re receiving this because you have a Pay When You See account.",
        }),
      }));
    await this.prisma.adminEmailRecipient.update({ where: { id: r.id }, data: { status: sent ? "SENT" : "FAILED" } });
  }
}
