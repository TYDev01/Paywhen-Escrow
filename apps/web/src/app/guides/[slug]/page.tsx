import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { GuideCards, guideArt } from "@/components/landing/guide-parts";
import { LandingShell } from "@/components/landing/landing-shell";
import { PageCta, PageHero, StackCards } from "@/components/landing/page-parts";
import { GUIDES } from "@/lib/guides";

type Props = { params: Promise<{ slug: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return GUIDES.map(({ slug }) => ({ slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const guide = GUIDES.find((g) => g.slug === slug);
  return guide ? { title: guide.title, description: guide.summary } : {};
}

export default async function GuidePage({ params }: Props) {
  const { slug } = await params;
  const guide = GUIDES.find((g) => g.slug === slug);
  if (!guide) notFound();

  return (
    <LandingShell>
      <PageHero label={guide.category} title={guide.title} summary={guide.summary} art={guideArt(guide)}>
        <a href="/guides" style={{ display: "inline-block", marginTop: 32, fontSize: 17, textDecoration: "none" }}>‹ All guides</a>
      </PageHero>

      <StackCards cards={guide.sections} />

      <section className="lp-guide" style={{ background: "#f5f5f7", color: "#1d1d1f", padding: "120px 24px" }}>
        <div style={{ maxWidth: 1000, margin: "0 auto" }}>
          <h2 className="reveal" style={{ margin: "0 0 48px", fontSize: "clamp(32px, 4vw, 48px)", lineHeight: 1.05, letterSpacing: "-0.04em", fontWeight: 700 }}>Keep reading.</h2>
          <GuideCards guides={GUIDES.filter((g) => g !== guide)} />
        </div>
      </section>
      <PageCta />
    </LandingShell>
  );
}
