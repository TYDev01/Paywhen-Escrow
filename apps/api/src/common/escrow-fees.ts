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
