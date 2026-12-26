import { describe, it, expect, beforeEach, vi } from "vitest";
import { ConflictException, UnprocessableEntityException, BadRequestException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { Reflector } from "@nestjs/core";
import { lastValueFrom, of, throwError } from "rxjs";
import { IdempotencyService, IDEMPOTENCY_STALE_MS, IDEMPOTENCY_TTL_MS } from "./idempotency.service";
import { IdempotencyInterceptor } from "./idempotency.interceptor";
import type { PrismaService } from "../../prisma/prisma.service";

interface Row {
  id: string;
  userId: string;
  key: string;
  requestHash: string;
  status: string;
  responseCode: number | null;
  responseBody: unknown;
  startedAt: Date;
  expiresAt: Date;
}

/** Just enough of prisma.idempotencyRecord, backed by a Map. */
function fakePrisma() {
  const rows = new Map<string, Row>();
  const id = (u: string, k: string) => `${u}|${k}`;
  const matches = (r: Row, where: Record<string, unknown>) =>
    Object.entries(where).every(([f, v]) => {
      if (v && typeof v === "object" && "lt" in v) return (r as never)[f] < (v as { lt: Date }).lt;
      const rv = (r as never)[f] as unknown;
      return rv instanceof Date && v instanceof Date ? rv.getTime() === v.getTime() : rv === v;
    });
  const unwrap = (v: unknown) => (v === Prisma.JsonNull ? null : v);
  const idempotencyRecord = {
    create: async ({ data }: { data: Omit<Row, "id" | "responseCode" | "responseBody"> }) => {
      const k = id(data.userId, data.key);
      if (rows.has(k)) {
        throw new Prisma.PrismaClientKnownRequestError("dup", { code: "P2002", clientVersion: "test" });
      }
      const row = { ...data, id: k, responseCode: null, responseBody: null };
      rows.set(k, row);
      return row;
    },
    findUnique: async ({ where }: { where: { userId_key: { userId: string; key: string } } }) =>
      rows.get(id(where.userId_key.userId, where.userId_key.key)) ?? null,
    updateMany: async ({ where, data }: { where: Record<string, unknown>; data: Partial<Row> }) => {
      let count = 0;
      for (const r of rows.values()) {
        if (!matches(r, where)) continue;
        Object.assign(r, data, "responseBody" in data ? { responseBody: unwrap(data.responseBody) } : {});
        count++;
      }
      return { count };
    },
    deleteMany: async ({ where }: { where: Record<string, unknown> }) => {
      let count = 0;
      for (const [k, r] of rows) if (matches(r, where)) (rows.delete(k), count++);
      return { count };
    },
  };
  return { rows, prisma: { idempotencyRecord } as unknown as PrismaService };
}

describe("IdempotencyService", () => {
  let rows: Map<string, Row>;
  let svc: IdempotencyService;
  const now = new Date("2026-12-19T12:00:00Z");

  beforeEach(() => {
    const f = fakePrisma();
    rows = f.rows;
    svc = new IdempotencyService(f.prisma);
  });

  it("claims a new key", async () => {
    expect(await svc.claim("u1", "k1", "h1", now)).toEqual({ kind: "claimed" });
    expect(rows.get("u1|k1")?.status).toBe("IN_PROGRESS");
  });

  it("replays a completed response for the same key and payload", async () => {
    await svc.claim("u1", "k1", "h1", now);
    await svc.complete("u1", "k1", 201, { reference: "TX1", total: 500n });
    expect(await svc.claim("u1", "k1", "h1", now)).toEqual({
      kind: "replay",
      responseCode: 201,
      responseBody: { reference: "TX1", total: "500" },
    });
  });

  it("rejects the same key with a different payload", async () => {
    await svc.claim("u1", "k1", "h1", now);
    await svc.complete("u1", "k1", 201, {});
    await expect(svc.claim("u1", "k1", "h2", now)).rejects.toBeInstanceOf(UnprocessableEntityException);
  });

  it("returns 409 while the first request is still running", async () => {
    await svc.claim("u1", "k1", "h1", now);
    await expect(svc.claim("u1", "k1", "h1", now)).rejects.toBeInstanceOf(ConflictException);
  });

  it("scopes keys per user", async () => {
    await svc.claim("u1", "k1", "h1", now);
    expect(await svc.claim("u2", "k1", "h1", now)).toEqual({ kind: "claimed" });
  });

  it("lets a failed request be retried with the same key", async () => {
    await svc.claim("u1", "k1", "h1", now);
    await svc.release("u1", "k1");
    expect(await svc.claim("u1", "k1", "h1", now)).toEqual({ kind: "claimed" });
  });

  it("takes over an abandoned in-progress row", async () => {
    await svc.claim("u1", "k1", "h1", now);
    const later = new Date(now.getTime() + IDEMPOTENCY_STALE_MS + 1);
    expect(await svc.claim("u1", "k1", "h1", later)).toEqual({ kind: "claimed" });
  });

  it("treats an expired key as new, even with a different payload", async () => {
    await svc.claim("u1", "k1", "h1", now);
    await svc.complete("u1", "k1", 201, {});
    const later = new Date(now.getTime() + IDEMPOTENCY_TTL_MS + 1);
    expect(await svc.claim("u1", "k1", "h2", later)).toEqual({ kind: "claimed" });
  });
});

describe("IdempotencyInterceptor", () => {
  function setup(headers: Record<string, string>, body: unknown = { amount: "100" }) {
    const f = fakePrisma();
    const svc = new IdempotencyService(f.prisma);
    const interceptor = new IdempotencyInterceptor(svc, new Reflector());
    const res = { setHeader: vi.fn() };
    const req = {
      method: "POST",
      originalUrl: "/api/wallet/fund",
      body,
      user: { id: "u1" },
      header: (n: string) => headers[n.toLowerCase()],
    };
    const ctx = {
      switchToHttp: () => ({ getRequest: () => req, getResponse: () => res }),
      getHandler: () => function handler() {},
    } as never;
    return { f, interceptor, ctx, res };
  }

  it("passes through when there is no header", async () => {
    const { interceptor, ctx, f } = setup({});
    const handler = vi.fn(() => of({ ok: 1 }));
    expect(await lastValueFrom(await interceptor.intercept(ctx, { handle: handler }))).toEqual({ ok: 1 });
    expect(f.rows.size).toBe(0);
  });

  it("rejects a malformed key", async () => {
    const { interceptor, ctx } = setup({ "idempotency-key": "has space" });
    await expect(interceptor.intercept(ctx, { handle: () => of(1) })).rejects.toBeInstanceOf(BadRequestException);
  });

  it("runs the handler once and replays the response on retry", async () => {
    const { interceptor, ctx, res } = setup({ "idempotency-key": "abc-123" });
    const handler = vi.fn(() => of({ balance: 1000n }));
    const first = await lastValueFrom(await interceptor.intercept(ctx, { handle: handler }));
    const second = await lastValueFrom(await interceptor.intercept(ctx, { handle: handler }));
    expect(handler).toHaveBeenCalledTimes(1);
    expect(first).toEqual({ balance: 1000n });
    expect(second).toEqual({ balance: "1000" });
    expect(res.setHeader).toHaveBeenCalledWith("Idempotent-Replayed", "true");
  });

  it("forgets the key when the handler fails, so a retry runs again", async () => {
    const { interceptor, ctx, f } = setup({ "idempotency-key": "abc-123" });
    const boom = new ConflictException("Insufficient balance");
    await expect(
      lastValueFrom(await interceptor.intercept(ctx, { handle: () => throwError(() => boom) })),
    ).rejects.toBe(boom);
    expect(f.rows.size).toBe(0);
    const handler = vi.fn(() => of({ ok: true }));
    await lastValueFrom(await interceptor.intercept(ctx, { handle: handler }));
    expect(handler).toHaveBeenCalledTimes(1);
  });
});
