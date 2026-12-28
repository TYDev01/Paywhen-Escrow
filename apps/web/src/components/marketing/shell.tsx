import type { ReactNode } from "react";
import { LandingShell } from "@/components/landing/landing-shell";

export { PageCta, PageHero, StackCards } from "@/components/landing/page-parts";

/** Information pages: the landing page's look, plus the standing legal notice. */
export function MarketingShell({ children }: { children: ReactNode }) {
  return (
    <LandingShell>
      {children}
      <aside aria-label="Important information" style={{ background: "#0a0a0a", borderTop: "1px solid rgba(255,255,255,0.08)", padding: "28px 24px" }}>
        <p style={{ maxWidth: 1200, margin: "0 auto", fontSize: 13, lineHeight: 1.6, color: "#a1a1a6" }}>
          This platform does not hold or safeguard customer funds until the required financial
          partner arrangements and regulatory approvals have been completed and verified. Legal
          content is provisional and requires professional review before launch.
        </p>
      </aside>
    </LandingShell>
  );
}

/** Long-form text on white, for legal and explanatory copy. */
export function Prose({ children }: { children: ReactNode }) {
  return (
    <section style={{ background: "#fff", color: "#1d1d1f", padding: "96px 24px 120px" }}>
      <div className="lp-prose">{children}</div>
    </section>
  );
}

export function LegalNotice() {
  return (
    <div style={{ background: "#ffd60a", color: "#000", borderRadius: 28, padding: "24px 28px", fontSize: 16, lineHeight: 1.5 }}>
      <strong>Provisional document.</strong> This legal content is a working draft and must be
      reviewed and approved by a qualified legal professional for the confirmed operating
      jurisdiction before the platform launches. It does not constitute legal advice.
    </div>
  );
}
