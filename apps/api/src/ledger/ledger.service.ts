import { Injectable, ConflictException } from "@nestjs/common";
import { assertBalanced, signedEffect, type AccountType, type Posting } from "@escrow/core";
import { PrismaService } from "../prisma/prisma.service";
import { Prisma } from "@prisma/client";

export interface PostEntryInput {
  reference: string;
  idempotencyKey: string;
  transactionId?: string;
  postings: Array<{
    accountCode: string;
    accountType: AccountType;
    direction: "DEBIT" | "CREDIT";
    amountMinor: bigint;
    currency: string;
  }>;
  /**
   * Account codes that must not end up below zero after this entry (e.g. a
   * user's wallet). Checked inside the same DB transaction; the entry is rolled
   * back if any would go negative.
   */
  nonNegative?: string[];
}

@Injectable()
export class LedgerService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Post a balanced, idempotent journal entry. Re-posting the same
   * idempotencyKey is a no-op (returns the existing entry id). Account balances
   * are never stored — they are derived from postings via {@link balanceFor}.
   */
  async postEntry(input: PostEntryInput, tx?: Prisma.TransactionClient): Promise<string> {
    const db = tx ?? this.prisma;
    if (input.nonNegative?.length && !tx) {
      // Outside a transaction the entry would already be committed before the check.
      throw new Error("postEntry: nonNegative checks require a transaction client");
    }

    // In-memory balance check before touching the DB.
    const corePostings: Posting[] = input.postings.map((p) => ({
      accountId: p.accountCode,
      direction: p.direction,
      amount: p.amountMinor,
      currency: p.currency as Posting["currency"],
    }));
    assertBalanced({
      postings: corePostings,
      reference: input.reference,
      idempotencyKey: input.idempotencyKey,
    });

    const existing = await db.journalEntry.findUnique({
      where: { idempotencyKey: input.idempotencyKey },
    });
    if (existing) return existing.id;

    // Ensure all accounts exist.
    for (const p of input.postings) {
      await db.ledgerAccount.upsert({
        where: { code: p.accountCode },
        update: {},
        create: { code: p.accountCode, type: p.accountType, currency: p.currency },
      });
    }

    try {
      const entry = await db.journalEntry.create({
        data: {
          reference: input.reference,
          idempotencyKey: input.idempotencyKey,
          transactionId: input.transactionId,
          postings: {
            create: await Promise.all(
              input.postings.map(async (p) => {
                const account = await db.ledgerAccount.findUniqueOrThrow({
                  where: { code: p.accountCode },
                });
                return {
                  accountId: account.id,
                  direction: p.direction,
                  amountMinor: p.amountMinor,
                  currency: p.currency,
                };
              }),
            ),
          },
        },
      });
      for (const code of input.nonNegative ?? []) {
        if ((await this.balanceFor(code, db)) < 0n) {
          throw new InsufficientFundsError(code);
        }
      }
      return entry.id;
    } catch (err) {
      if (err instanceof InsufficientFundsError) {
        throw new ConflictException("Insufficient balance for this operation.");
      }
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
        // Concurrent post with the same idempotency key — treat as success.
        const e = await db.journalEntry.findUnique({
          where: { idempotencyKey: input.idempotencyKey },
        });
        if (e) return e.id;
      }
      throw new ConflictException("Failed to post ledger entry");
    }
  }

  /**
   * Derive an account balance (signed minor units) from its postings, summed in
   * the database. Pass the transaction client to read inside a DB transaction
   * (e.g. while holding a lock), so the result reflects that transaction's view.
   */
  async balanceFor(accountCode: string, tx?: Prisma.TransactionClient): Promise<bigint> {
    const db = tx ?? this.prisma;
    const account = await db.ledgerAccount.findUnique({
      where: { code: accountCode },
      select: { id: true, type: true },
    });
    if (!account) return 0n;
    const sums = await db.ledgerPosting.groupBy({
      by: ["direction"],
      where: { accountId: account.id },
      _sum: { amountMinor: true },
    });
    return sums.reduce(
      (sum, row) =>
        sum +
        signedEffect(account.type as AccountType, {
          accountId: account.id,
          direction: row.direction as "DEBIT" | "CREDIT",
          amount: row._sum.amountMinor ?? 0n,
          currency: "NGN" as Posting["currency"],
        }),
      0n,
    );
  }
}

class InsufficientFundsError extends Error {
  constructor(accountCode: string) {
    super(`Account ${accountCode} would go negative`);
    this.name = "InsufficientFundsError";
  }
}
