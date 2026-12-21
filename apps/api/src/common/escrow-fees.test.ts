import { describe, expect, it } from "vitest";
import { feesForAgreement, finalStageShare, stageShare } from "./escrow-fees";

const agreement = (feePayer: string, amountMinor = 25_000_000n) => ({
  amountMinor,
  currency: "NGN",
  feePercentBps: 200,
  feeFixedMinor: 0n,
  feePayer,
});

describe("per-stage fee shares", () => {
  for (const payer of ["BUYER", "SELLER", "SPLIT"]) {
    it(`stages add up to the whole escrow (${payer})`, () => {
      // Uneven stages so rounding actually happens.
      const ag = agreement(payer, 10_000_001n);
      const stages = [3_333_333n, 3_333_334n, 3_333_334n];
      const fees = feesForAgreement(ag);
      const held = fees.buyerTotal.amount;

      const first = stages.slice(0, -1).map((s) => stageShare(ag, s));
      const committed = first.reduce((a, s) => a + s.holdMinor, 0n);
      const paid = first.reduce((a, s) => a + s.payoutMinor, 0n);
      const last = finalStageShare(ag, { holdMinor: held, holdCommittedMinor: committed, sellerPaidOrPendingMinor: paid });
      const all = [...first, last];

      expect(all.reduce((a, s) => a + s.holdMinor, 0n)).toBe(held);
      expect(all.reduce((a, s) => a + s.payoutMinor, 0n)).toBe(fees.sellerPayout.amount);
      expect(all.reduce((a, s) => a + s.feeMinor, 0n)).toBe(fees.platformFee.amount);
      for (const s of all) {
        expect(s.holdMinor).toBe(s.payoutMinor + s.feeMinor);
        expect(s.feeMinor >= 0n).toBe(true);
      }
    });
  }

  it("2% buyer-paid stage of ₦100,000 on a ₦250,000 deal", () => {
    expect(stageShare(agreement("BUYER"), 10_000_000n)).toEqual({
      holdMinor: 10_200_000n, payoutMinor: 10_000_000n, feeMinor: 200_000n,
    });
  });
});
