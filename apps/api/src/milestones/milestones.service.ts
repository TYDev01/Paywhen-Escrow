import { Injectable, NotFoundException, ForbiddenException, ConflictException } from "@nestjs/common";
import type { MilestoneStatus } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { lockTransaction } from "../common/tx-state";
import { SettlementService } from "../settlement/settlement.service";

// Each milestone is paid out on its own: once the buyer approves a delivered
// stage, that stage's share of the held money is queued for payout (admin
// approval moves it to the seller's wallet; see SettlementService).
const ACTIVE_STATES = ["FUNDED", "IN_PROGRESS", "DELIVERED", "INSPECTION"];

@Injectable()
export class MilestonesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settlement: SettlementService,
  ) {}

  /**
   * Advance a milestone one step: PENDING -> DELIVERED (seller marks it done),
   * DELIVERED -> APPROVED (buyer approves it, which queues that stage's
   * payout; it becomes RELEASED once the payout is approved). Only while the
   * escrow is funded and not frozen by a dispute.
   */
  async advance(id: string, userId: string) {
    const found = await this.prisma.milestone.findUnique({
      where: { id },
      select: { agreement: { select: { transaction: { select: { id: true } } } } },
    });
    if (!found) throw new NotFoundException("Milestone not found");
    const transactionId = found.agreement.transaction?.id;
    if (!transactionId) throw new ConflictException("This escrow has no transaction yet.");

    return this.prisma.$transaction(async (db) => {
      const tx = await lockTransaction(db, transactionId);
      const milestone = await db.milestone.findUniqueOrThrow({ where: { id } });

      const isSeller = tx.agreement.sellerId === userId;
      const isBuyer = tx.agreement.buyerId === userId;
      if (!isSeller && !isBuyer) throw new ForbiddenException("Not a party to this escrow");
      if (!ACTIVE_STATES.includes(tx.state)) {
        throw new ConflictException(
          tx.state === "DISPUTED"
            ? "Milestones are on hold while the dispute is open."
            : "Milestones can be updated only while the escrow is paid and in progress.",
        );
      }

      let next: MilestoneStatus;
      if (milestone.status === "PENDING") {
        if (!isSeller) throw new ForbiddenException("Only the seller can mark a milestone delivered");
        next = "DELIVERED";
      } else if (milestone.status === "DELIVERED") {
        if (!isBuyer) throw new ForbiddenException("Only the buyer can approve a milestone");
        next = "APPROVED";
      } else {
        throw new ConflictException(`Milestone is ${milestone.status.toLowerCase()} and can’t be advanced`);
      }

      const updated = await db.milestone.update({ where: { id }, data: { status: next } });
      if (next === "APPROVED") {
        await this.settlement.requestStagePayout(db, tx, milestone);
      }
      await db.auditLog.create({
        data: { actorId: userId, entityType: "Milestone", entityId: id, action: `milestone.${next.toLowerCase()}` },
      });
      return { id: updated.id, status: updated.status };
    });
  }
}
