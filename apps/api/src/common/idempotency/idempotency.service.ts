import { ConflictException, Injectable, Logger, UnprocessableEntityException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { PrismaService } from "../../prisma/prisma.service";

/** How long a completed response is kept for replay. */
export const IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000;
/** An IN_PROGRESS row older than this is treated as abandoned (crashed process). */
export const IDEMPOTENCY_STALE_MS = 60 * 1000;

export type ClaimResult =
  | { kind: "claimed" }
  | { kind: "replay"; responseCode: number; responseBody: unknown };

@Injectable()
export class IdempotencyService {
  private readonly logger = new Logger(IdempotencyService.name);

  constructor(private readonly prisma: PrismaService) {}

  private get db() {
    return this.prisma.idempotencyRecord;
  }

  /**
   * Reserve (userId, key) for this request, or return the stored response of an
   * earlier request that used the same key with the same payload.
   */
  async claim(userId: string, key: string, requestHash: string, now = new Date()): Promise<ClaimResult> {
    // A few rounds cover the races: a row deleted or taken over between our reads.
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        await this.db.create({
          data: {
            userId,
            key,
            requestHash,
            status: "IN_PROGRESS",
            startedAt: now,
            expiresAt: new Date(now.getTime() + IDEMPOTENCY_TTL_MS),
          },
        });
        this.maybeSweep(now);
        return { kind: "claimed" };
      } catch (err) {
        if (!(err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002")) throw err;
      }

      const existing = await this.db.findUnique({ where: { userId_key: { userId, key } } });
      if (!existing) continue; // released between our create and read: try again

      const expired = existing.expiresAt <= now;
      const abandoned =
        existing.status === "IN_PROGRESS" && now.getTime() - existing.startedAt.getTime() > IDEMPOTENCY_STALE_MS;

      if (!expired && existing.requestHash !== requestHash) {
        throw new UnprocessableEntityException(
          "This Idempotency-Key was already used for a different request. Use a new key.",
        );
      }
      if (expired || abandoned) {
        // Take the row over, but only if nobody else did first.
        const { count } = await this.db.updateMany({
          where: { id: existing.id, startedAt: existing.startedAt },
          data: {
            requestHash,
            status: "IN_PROGRESS",
            responseCode: null,
            responseBody: Prisma.JsonNull,
            startedAt: now,
            expiresAt: new Date(now.getTime() + IDEMPOTENCY_TTL_MS),
          },
        });
        if (count === 1) return { kind: "claimed" };
        continue;
      }
      if (existing.status === "IN_PROGRESS") {
        throw new ConflictException(
          "A request with this Idempotency-Key is still being processed. Try again in a moment.",
        );
      }
      return {
        kind: "replay",
        responseCode: existing.responseCode ?? 200,
        responseBody: existing.responseBody,
      };
    }
    throw new ConflictException("Couldn’t reserve this Idempotency-Key. Try again in a moment.");
  }

  /** Store the successful response so retries replay it. */
  async complete(userId: string, key: string, responseCode: number, body: unknown): Promise<void> {
    // Round-trip through JSON so the stored body is exactly what went over the
    // wire (BigInt as strings, as main.ts does; Dates as strings; undefined dropped).
    const json =
      body === undefined
        ? null
        : (JSON.parse(
            JSON.stringify(body, (_k, v: unknown) => (typeof v === "bigint" ? v.toString() : v)),
          ) as Prisma.InputJsonValue | null);
    await this.db.updateMany({
      where: { userId, key, status: "IN_PROGRESS" },
      data: {
        status: "COMPLETED",
        responseCode,
        responseBody: json === null ? Prisma.JsonNull : json,
      },
    });
  }

  /** Forget a failed attempt so the client may retry with the same key. */
  async release(userId: string, key: string): Promise<void> {
    await this.db.deleteMany({ where: { userId, key, status: "IN_PROGRESS" } });
  }

  /** Occasionally drop expired rows; never blocks the request. */
  private maybeSweep(now: Date): void {
    if (Math.random() >= 0.02) return;
    this.db
      .deleteMany({ where: { expiresAt: { lt: now } } })
      .catch((err: unknown) => this.logger.warn(`Idempotency sweep failed: ${String(err)}`));
  }
}
