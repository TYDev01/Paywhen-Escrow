import "./pwys.css";
import Link from "next/link";
import { SmoothScroll } from "@/components/pwys/smooth-scroll";
import { PwysNav } from "@/components/pwys/pwys-nav";
import { PwysHero } from "@/components/pwys/pwys-hero";
import { HowItWorks } from "@/components/pwys/how-it-works";

export default function HomePage() {
  return (
    <div className="pwys">
      <SmoothScroll>
        <PwysNav />
        <main id="main">
          <PwysHero />
          <HowItWorks />

          {/* ---- Sections 4–10 land in the next steps ------------------------ */}
          <Pending id="security" label="Security" />
          <Pending id="fees" label="Fees & calculator" />
          <Pending id="disputes" label="Dispute resolution" />
        </main>

        <TempFooter />
      </SmoothScroll>
    </div>
  );
}

/** Placeholder so nav anchors resolve while later sections are being built. */
function Pending({ id, label }: { id: string; label: string }) {
  return (
    <section id={id} className="pwys-section pwys-section--dark" style={{ paddingBlock: "72px" }}>
      <div className="pwys-shell" style={{ textAlign: "center", opacity: 0.5 }}>
        <p className="pwys-eyebrow">Up next</p>
        <p style={{ marginTop: "0.5rem", fontSize: "1.05rem" }}>
          “{label}” section — building this in the next step.
        </p>
      </div>
    </section>
  );
}

function TempFooter() {
  return (
    <footer className="pwys-section--dark" style={{ borderTop: "1px solid var(--hairline-dark)", padding: "40px 0" }}>
      <div className="pwys-shell" style={{ display: "flex", flexWrap: "wrap", gap: "1rem", justifyContent: "space-between", alignItems: "center", color: "var(--gray-600)", fontSize: "0.875rem" }}>
        <span>© {new Date().getFullYear()} Pay When You See</span>
        <Link href="/register" className="pwys-btn pwys-btn-sm">Start a transaction</Link>
      </div>
    </footer>
  );
}
