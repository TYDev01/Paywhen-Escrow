import type { Metadata } from "next";
import { PLATFORM_FEE_BPS } from "@escrow/core";
import { USE_CASE_ART } from "@/components/landing/art";
import { MarketingShell, PageCta, PageHero } from "@/components/marketing/shell";

export const metadata: Metadata = { title: "Pricing" };

const FEE_PCT = PLATFORM_FEE_BPS / 100;

const ROWS = [
  ["Escrow fee", `${FEE_PCT}% of the deal amount`],
  ["Who pays", "Buyer, seller, or split"],
  ["Shown before acceptance", "Always"],
  ["Hidden charges", "None"],
];

export default function PricingPage() {
  return (
    <MarketingShell>
      <PageHero
        title="Simple, transparent fees"
        summary="You always see the exact fee and the net amounts before both parties accept the terms."
        art={{ svg: USE_CASE_ART[3], bg: "#000" }}
      />
      <section style={{ background: "#fff", color: "#1d1d1f", padding: "110px 24px 140px" }}>
        <div className="lp-price reveal">
          <h2>Per-transaction fee</h2>
          <p style={{ color: "#a1a1a6" }}>A flat {FEE_PCT}% of the deal amount, shown before anyone accepts. Agree who pays it before you start.</p>
          <dl>
            {ROWS.map(([label, value]) => (
              <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
            ))}
          </dl>
          <p style={{ color: "#a1a1a6", fontSize: 15 }}>No fee is charged on transactions that cannot yet be funded.</p>
        </div>
      </section>
      <PageCta action="Create your first escrow" />
    </MarketingShell>
  );
}
