import { ConflictException, NotFoundException } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import { assertTransition, type TransactionState } from "@escrow/core";

/**
 * Lock a transaction row for the rest of the DB transaction and return it fresh.
 * Every state change goes through this so concurrent requests are serialized and
 * decisions are made on current data, never on a stale read.
 */
export async function lockTransaction(db: Prisma.TransactionClient, id: string) {
  const rows = await db.$queryRaw<{ id: string }[]>`SELECT id FROM "Transaction" WHERE id = ${id} FOR UPDATE`;
  if (rows.length === 0) throw new NotFoundException("Transaction not found");
  return db.transaction.findUniqueOrThrow({
    where: { id },
    include: { agreement: { include: { currentVersion: true } } },
  });
}

/** Same as lockTransaction, looked up by the public reference. */
export async function lockTransactionByReference(db: Prisma.TransactionClient, reference: string) {
  const rows = await db.$queryRaw<{ id: string }[]>`SELECT id FROM "Transaction" WHERE reference = ${reference} FOR UPDATE`;
  if (rows.length === 0) return null;
  return lockTransaction(db, rows[0]!.id);
}

/**
 * The deal's seller. Deals created by a buyer have none until a seller joins,
 * and money must never move on one of those.
 */
export function requireSellerId(agreement: { sellerId: string | null }): string {
  if (!agreement.sellerId) throw new ConflictException("This escrow has no seller yet.");
  return agreement.sellerId;
}

/**
 * Lock a user row. Used to serialize everything that reads then spends a user's
 * wallet balance, so two concurrent payments can't both pass the balance check.
 */
export async function lockUser(db: Prisma.TransactionClient, userId: string): Promise<void> {
  await db.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`;
}

export interface Hop {
  to: TransactionState;
  reason: string;
  actorId?: string | null;
  /** True for transitions driven by a verified backend event (ledger settlement, sweep). */
  system?: boolean;
}

/**
 * Validate and apply one or more state hops in order, recording each in the
 * state history. Call only while holding the row lock from lockTransaction.
 */
export async function moveState(
  db: Prisma.TransactionClient,
  tx: { id: string; state: string },
  hops: Hop[],
): Promise<TransactionState> {
  let from = tx.state as TransactionState;
  const history: Prisma.TransactionStateChangeCreateWithoutTransactionInput[] = [];
  for (const hop of hops) {
    assertTransition(from, hop.to, { systemTriggered: hop.system });
    history.push({
      fromState: from,
      toState: hop.to,
      actorId: hop.system ? null : (hop.actorId ?? null),
      systemDriven: Boolean(hop.system),
      reason: hop.reason,
    });
    from = hop.to;
  }
  await db.transaction.update({
    where: { id: tx.id },
    data: { state: from, version: { increment: 1 }, stateHistory: { create: history } },
  });
  return from;
}
