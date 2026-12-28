import type { Metadata } from "next";
import { GuideCards, guideArt } from "@/components/landing/guide-parts";
import { LandingShell } from "@/components/landing/landing-shell";
import { PageCta, PageHero } from "@/components/landing/page-parts";
import { GUIDES } from "@/lib/guides";

export const metadata: Metadata = {
  title: "Guides",
  description: "Short, practical guides to buying, selling and freelancing safely online.",
};

export default function GuidesPage() {
  return (
    <LandingShell>
      <PageHero label="Guides" title="Trade smarter online." summary="Short, practical guides to buying, selling and freelancing safely." art={guideArt(GUIDES[1])} />
      <section className="lp-guide" style={{ background: "#fff", color: "#1d1d1f", padding: "110px 24px 140px" }}>
        <div style={{ maxWidth: 1200, margin: "0 auto" }}>
          <h2 className="sr-only">All guides</h2>
          <GuideCards guides={GUIDES} />
        </div>
      </section>
      <PageCta />
    </LandingShell>
  );
}
