import { ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { randomBytes } from "node:crypto";
import * as argon2 from "argon2";
import { formatMoney, money, TERMINAL_STATES } from "@escrow/core";
import { walletCode } from "../common/accounts";
import { lockTransaction, lockUser, moveState } from "../common/tx-state";
import { LedgerService } from "../ledger/ledger.service";
import { NotificationsService } from "../notifications/notifications.service";
import { PrismaService } from "../prisma/prisma.service";

// No money has moved yet, so these deals can simply be cancelled.
const UNPAID_STATES = ["DRAFT", "PENDING_COUNTERPARTY_ACCEPTANCE", "AWAITING_PAYMENT"];
const OPEN_DISPUTE_STATES = ["OPEN", "IN_REVIEW", "APPEALED"] as const;

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/**
 * Deletes an account: removes the person's details and access for good. The
 * row itself stays, nameless, because deals, ledger entries and audit logs
 * refer to it and belong to the other party's records too.
 */
@Injectable()
export class AccountDeletionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ledger: LedgerService,
    private readonly notifications: NotificationsService,
  ) {}

  async deleteUser(actorId: string, id: string): Promise<{ deleted: true; cancelledDeals: number }> {
    if (id === actorId) throw new ForbiddenException("You can’t delete your own account.");
    const passwordHash = await argon2.hash(randomBytes(32).toString("hex"), { type: argon2.argon2id });
    const isParty = { agreement: { OR: [{ buyerId: id }, { sellerId: id }] } };

    return this.prisma.$transaction(async (db) => {
      // Lock order everywhere: escrow rows, then the user row.
      const unpaid = await db.transaction.findMany({
        where: { ...isParty, state: { in: UNPAID_STATES } },
        select: { id: true },
        orderBy: { id: "asc" },
      });
      const deals = [];
      for (const { id: txId } of unpaid) deals.push(await lockTransaction(db, txId));
      await lockUser(db, id);

      const user = await db.user.findUnique({
        where: { id },
        include: { roles: { include: { role: { select: { name: true } } } } },
      });
      if (!user || user.deletedAt) throw new NotFoundException("User not found");
      if (user.roles.some((r) => r.role.name === "ADMIN")) {
        throw new ConflictException("This account is an admin. Remove the ADMIN role first, then delete it.");
      }

      // Decided only now, on data nobody else can change underneath us.
      const locked = new Set(deals.map((d) => d.id));
      const [open, balance, deposits, disputes] = await Promise.all([
        db.transaction.findMany({
          where: { ...isParty, state: { notIn: [...TERMINAL_STATES] } },
          select: { id: true, state: true },
        }),
        this.ledger.balanceFor(walletCode(id), db),
        db.walletDeposit.count({ where: { userId: id, status: "PENDING" } }),
        db.dispute.count({ where: { status: { in: [...OPEN_DISPUTE_STATES] }, transaction: isParty } }),
      ]);
      const inProgress = open.filter((t) => !locked.has(t.id) || !UNPAID_STATES.includes(t.state)).length;
      const blockers = [
        balance !== 0n && `${formatMoney(money(balance, "NGN"))} in their wallet`,
        deposits > 0 && plural(deposits, "pending deposit"),
        inProgress > 0 && plural(inProgress, "deal") + " in progress",
        disputes > 0 && plural(disputes, "open dispute"),
      ].filter(Boolean);
      if (blockers.length) {
        throw new ConflictException(`This account can’t be deleted yet. It still has: ${blockers.join(", ")}.`);
      }

      for (const tx of deals) {
        if (!UNPAID_STATES.includes(tx.state)) continue;
        await moveState(db, tx, [{ to: "CANCELLED", actorId, reason: "Cancelled because an account was deleted" }]);
        const other = tx.agreement.buyerId === id ? tx.agreement.sellerId : tx.agreement.buyerId;
        if (other) {
          await this.notifications.notify(other, {
            type: "escrow.cancelled",
            title: "Escrow cancelled",
            body: `"${tx.agreement.title}" was cancelled because the other person’s account was closed. No money had been paid.`,
            data: { transactionId: tx.id },
          }, db);
        }
      }

      // Identity documents back up real deals and deposits, so they are kept
      // only for accounts that had some.
      const [hadDeals, hadDeposits] = await Promise.all([
        db.escrowAgreement.count({ where: isParty.agreement }),
        db.walletDeposit.count({ where: { userId: id } }),
      ]);
      if (hadDeals + hadDeposits === 0) {
        await db.identityVerification.deleteMany({ where: { userId: id } });
      } else {
        // Nobody is left to approve: take unfinished checks out of the review queue.
        await db.identityVerification.updateMany({
          where: { userId: id, status: { in: ["PENDING", "IN_REVIEW"] } },
          data: { status: "EXPIRED", reason: "Account deleted" },
        });
      }

      await db.session.deleteMany({ where: { userId: id } });
      await db.userRole.deleteMany({ where: { userId: id } });
      await db.notification.deleteMany({ where: { userId: id } });
      await db.idempotencyRecord.deleteMany({ where: { userId: id } });
      await db.profile.deleteMany({ where: { userId: id } });
      await db.profileAvatar.deleteMany({ where: { userId: id } });
      await db.supportTicket.updateMany({ where: { userId: id }, data: { status: "CLOSED" } });
      await db.escrowAgreement.updateMany({ where: { sellerId: id }, data: { invitedSellerEmail: null } });
      await db.escrowAgreement.updateMany({ where: { buyerId: id }, data: { invitedBuyerEmail: null } });

      const now = new Date();
      await db.user.update({
        where: { id },
        data: {
          // Frees the real address, so the person can register again.
          email: `deleted-${id}@deleted.invalid`,
          displayName: "Deleted user",
          passwordHash,
          emailVerified: false,
          mfaEnabled: false,
          mfaSecret: null,
          status: "DEACTIVATED",
          deactivatedAt: now,
          deletedAt: now,
        },
      });
      await db.auditLog.create({
        data: {
          actorId,
          action: "admin.user.deleted",
          entityType: "User",
          entityId: id,
          metadata: { cancelledDeals: deals.length },
        },
      });
      return { deleted: true as const, cancelledDeals: deals.length };
    }, { timeout: 20_000 });
  }
}
