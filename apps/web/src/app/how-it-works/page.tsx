import type { Metadata } from "next";
import { PLATFORM_FEE_BPS } from "@escrow/core";
import { stepArt } from "@/components/landing/art";
import { MarketingShell, PageCta, PageHero, Prose, StackCards } from "@/components/marketing/shell";

export const metadata: Metadata = { title: "How it works" };

// The drawing shows a ₦250,000 deal with the buyer paying the fee, as on the landing page.
const ART = stepArt(`₦${((250_000 * (10_000 + PLATFORM_FEE_BPS)) / 10_000).toLocaleString("en-NG")}`);
const TERMS_ART = `<svg width="260" height="240" viewBox="0 0 260 240" fill="none" stroke-linecap="round" stroke-linejoin="round"><rect x="66" y="24" width="128" height="176" rx="16" fill="#f5f5f7"></rect><path d="M88 58h84M88 82h84M88 106h52" stroke="#a1a1a6" stroke-width="7"></path><path d="M88 158c10-16 18-16 20 0s10 10 18-4" stroke="#1d1d1f" stroke-width="5"></path><circle cx="188" cy="178" r="32" fill="#ffd60a"></circle><path d="M174 178l10 10 19-20" stroke="#000" stroke-width="6"></path></svg>`;

const STEPS = [
  { heading: "Agree the terms", body: "Buyer and seller set the amount, delivery, inspection window and release conditions. Both must accept before anything moves.", art: TERMS_ART },
  { heading: "Buyer funds escrow", body: "The buyer pays into escrow through a regulated payment partner. The seller sees the funds are secured — but can’t touch them yet.", art: ART[0] },
  { heading: "Seller delivers", body: "The seller ships the item or submits the work, with tracking or evidence attached to the transaction.", art: ART[2] },
  { heading: "Buyer inspects", body: "The buyer reviews within the agreed inspection period and approves — or raises a dispute with evidence.", art: ART[3] },
  { heading: "Funds released", body: "On approval, escrow releases payment to the seller. A full audit trail records every step.", art: ART[4] },
];

export default function HowItWorksPage() {
  return (
    <MarketingShell>
      <PageHero
        title="Escrow in five transparent steps"
        summary="From agreeing the terms to releasing the funds, every stage is tracked and server-verified."
        art={{ svg: ART[1], bg: "#000" }}
      />
      <StackCards cards={STEPS} />
      <Prose>
        <h2>Why a state machine matters</h2>
        <p>
          Each transaction moves through an explicit, server-validated lifecycle. A
          transaction can only reach a “funded” or “completed” state through verified
          backend events — never from a browser request alone. This is what makes the
          outcome trustworthy for both sides.
        </p>
        <h2>What happens if there’s a disagreement</h2>
        <p>
          Either party can open a dispute with evidence. Trained dispute agents review the
          case and apply the agreed resolution policy. Every decision is recorded with a
          full audit trail.
        </p>
      </Prose>
      <PageCta />
    </MarketingShell>
  );
}
