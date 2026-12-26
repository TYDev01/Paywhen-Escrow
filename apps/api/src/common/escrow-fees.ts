import { computeFees, money, type CurrencyCode, type FeeBreakdown, type FeePayer } from "@escrow/core";

/** Fee breakdown for an agreement, from the fee schedule frozen on it at creation. */
export function feesForAgreement(agreement: {
  amountMinor: bigint;
  currency: string;
  feePercentBps: number;
  feeFixedMinor: bigint;
  feePayer: string;
}): FeeBreakdown {
  return computeFees(money(agreement.amountMinor, agreement.currency as CurrencyCode), {
    percentageBps: agreement.feePercentBps,
    fixedMinorUnits: agreement.feeFixedMinor,
    payer: agreement.feePayer as FeePayer,
  });
}

type FeeAgreement = Parameters<typeof feesForAgreement>[0];

/** What paying out one milestone moves: hold debit = payout + fee. */
export interface StageShare {
  /** Taken out of the escrow hold. */
  holdMinor: bigint;
  /** Credited to the seller's wallet. */
  payoutMinor: bigint;
  /** Credited to platform revenue. */
  feeMinor: bigint;
}

/**
 * A milestone's proportional share of the escrow's fees, rounded down. The
 * buyer funded `amount + buyerFee` and the seller nets `amount - sellerFee`, so
 * a stage worth `s` of the amount takes `s + buyerFee*s/amount` from the hold
 * and pays `s - sellerFee*s/amount` to the seller.
 *
 * Rounding down leaves a few kobo in the hold; the last stage to be approved
 * settles exactly what's left (see {@link finalStageShare}), so the hold always
 * ends at zero and the totals match the whole-escrow fee breakdown.
 */
export function stageShare(agreement: FeeAgreement, stageAmountMinor: bigint): StageShare {
  const fees = feesForAgreement(agreement);
  const total = agreement.amountMinor;
  if (total <= 0n) throw new Error("Escrow amount must be positive");
  const buyerFee = (fees.buyerFee.amount * stageAmountMinor) / total;
  const sellerFee = (fees.sellerFee.amount * stageAmountMinor) / total;
  return {
    holdMinor: stageAmountMinor + buyerFee,
    payoutMinor: stageAmountMinor - sellerFee,
    feeMinor: buyerFee + sellerFee,
  };
}

/**
 * The share for the final stage: whatever the hold and the seller's net payout
 * have left once every other stage (paid or awaiting approval) is accounted for.
 */
export function finalStageShare(
  agreement: FeeAgreement,
  remaining: { holdMinor: bigint; sellerPaidOrPendingMinor: bigint; holdCommittedMinor: bigint },
): StageShare {
  const fees = feesForAgreement(agreement);
  const holdMinor = remaining.holdMinor - remaining.holdCommittedMinor;
  const payoutMinor = fees.sellerPayout.amount - remaining.sellerPaidOrPendingMinor;
  return { holdMinor, payoutMinor, feeMinor: holdMinor - payoutMinor };
}
