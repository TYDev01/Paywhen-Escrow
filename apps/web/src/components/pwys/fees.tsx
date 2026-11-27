"use client";

import * as React from "react";
import { Reveal } from "./reveal";

/**
 * Transparent fee calculator for the "Pay When You See" model: the buyer adds
 * 1% on top at funding, and the seller gives up 1% from their payout at release
 * — 2% total per deal. Computed in integer kobo, rounding half-up.
 */
const FEE_BPS = 100n; // 1% charged to each side

/** Round-half-up basis points on an integer kobo amount. */
function applyBps(amountKobo: bigint, bps: bigint): bigint {
  return (amountKobo * bps + 5000n) / 10000n;
}

function compute(amountKobo: bigint) {
  const feeEach = applyBps(amountKobo, FEE_BPS);
  return {
    feeEach,
    buyerTotal: amountKobo + feeEach,
    sellerPayout: amountKobo - feeEach,
    platformTake: feeEach * 2n,
  };
}

const naira = new Intl.NumberFormat("en-NG", {
  style: "currency",
  currency: "NGN",
  maximumFractionDigits: 2,
  minimumFractionDigits: 0,
});

function fmt(kobo: bigint): string {
  return naira.format(Number(kobo) / 100);
}

const PRESETS = [50000, 250000, 1000000];

export function Fees() {
  const [raw, setRaw] = React.useState("250000");

  const amountKobo = React.useMemo(() => {
    const n = Math.max(0, Math.floor(Number(raw.replace(/[^0-9.]/g, "")) * 100));
    return BigInt(Number.isFinite(n) ? n : 0);
  }, [raw]);

  const { feeEach, buyerTotal, sellerPayout, platformTake } = compute(amountKobo);

  return (
    <section id="fees" className="pwys-section pwys-fees" aria-labelledby="pwys-fees-title">
      <div className="pwys-shell">
        <div className="pwys-fees-grid">
          <Reveal className="pwys-fees-copy">
            <p className="pwys-eyebrow">Fees</p>
            <h2 id="pwys-fees-title" className="pwys-h2" style={{ marginTop: "0.75rem" }}>
              Flat 1% each side. Nothing hidden.
            </h2>
            <p className="pwys-lead">
              The buyer adds <strong style={{ color: "var(--txt)", fontWeight: 600 }}>1%</strong>,
              the seller gives up <strong style={{ color: "var(--txt)", fontWeight: 600 }}>1%</strong> —
              shown in full before either side accepts. You always know the exact numbers up front.
            </p>
            <ul className="pwys-fees-points">
              <li><DotCheck /> No sign-up or monthly fees</li>
              <li><DotCheck /> No charge until a deal is funded</li>
              <li><DotCheck /> The same 1% for buyers and sellers</li>
            </ul>
          </Reveal>

          <Reveal delay={0.08} className="pwys-calc">
            <label className="pwys-calc-label" htmlFor="pwys-calc-amount">
              Transaction amount
            </label>
            <div className="pwys-calc-input">
              <span aria-hidden>₦</span>
              <input
                id="pwys-calc-amount"
                inputMode="numeric"
                value={raw}
                onChange={(e) => setRaw(e.target.value)}
                aria-label="Transaction amount in naira"
              />
            </div>

            <div className="pwys-calc-presets">
              {PRESETS.map((p) => (
                <button
                  key={p}
                  type="button"
                  className="pwys-calc-chip"
                  data-active={amountKobo === BigInt(p * 100)}
                  onClick={() => setRaw(String(p))}
                >
                  {fmt(BigInt(p * 100))}
                </button>
              ))}
            </div>

            <dl className="pwys-calc-rows">
              <div className="pwys-calc-row">
                <dt>Buyer fee (1%)</dt>
                <dd>+{fmt(feeEach)}</dd>
              </div>
              <div className="pwys-calc-row">
                <dt>Seller fee (1%)</dt>
                <dd>&minus;{fmt(feeEach)}</dd>
              </div>
              <div className="pwys-calc-row pwys-calc-row--hero">
                <dt>Buyer pays</dt>
                <dd>{fmt(buyerTotal)}</dd>
              </div>
              <div className="pwys-calc-row pwys-calc-row--hero">
                <dt>Seller receives</dt>
                <dd>{fmt(sellerPayout)}</dd>
              </div>
              <div className="pwys-calc-row pwys-calc-row--take">
                <dt>Platform take (2% total)</dt>
                <dd>{fmt(platformTake)}</dd>
              </div>
            </dl>

            <p className="pwys-calc-foot">
              Estimate only. Final published rates are confirmed once our payment partner
              and jurisdiction are set.
            </p>
          </Reveal>
        </div>
      </div>
    </section>
  );
}

function DotCheck() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden className="pwys-fees-tick">
      <circle cx="12" cy="12" r="10" fill="var(--yellow)" />
      <path d="M8 12.2l2.6 2.6L16 9.4" stroke="#000" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
