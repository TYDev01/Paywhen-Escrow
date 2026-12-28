import type { Metadata } from "next";
import { MarketingShell, PageHero } from "@/components/marketing/shell";

export const metadata: Metadata = { title: "Contact" };

const ART = `<svg width="200" height="170" viewBox="0 0 200 170" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M38 26h124a14 14 0 0 1 14 14v68a14 14 0 0 1-14 14H88l-32 26v-26H38a14 14 0 0 1-14-14V40a14 14 0 0 1 14-14z" fill="#000"></path><path d="M64 74h.1M100 74h.1M136 74h.1" stroke="#ffd60a" stroke-width="14"></path></svg>`;
const EMAIL = "mail@paywhenyousee.com";

export default function ContactPage() {
  return (
    <MarketingShell>
      <PageHero
        title="Get in touch"
        summary="We’re here to help with questions about escrow, your account, or a transaction."
        art={{ svg: ART, bg: "#ffd60a" }}
      />
      <section style={{ background: "#fff", color: "#1d1d1f", padding: "110px 24px 140px" }}>
        <div className="lp-contact">
          <div className="card" style={{ background: "#f5f5f7" }}>
            <h2>Email support</h2>
            <p style={{ color: "#6e6e73" }}>For general questions and help getting started.</p>
            <a href={`mailto:${EMAIL}`} style={{ color: "#1d1d1f", fontWeight: 600, overflowWrap: "anywhere" }}>{EMAIL}</a>
          </div>
          <div className="card" style={{ background: "#000", color: "#fff" }}>
            <h2>In-app support</h2>
            <p style={{ color: "#a1a1a6" }}>Signed-in users get transaction-specific support tied to each case.</p>
            <a className="btn lp-pill" href="/login">Log in to continue</a>
          </div>
        </div>
      </section>
    </MarketingShell>
  );
}
