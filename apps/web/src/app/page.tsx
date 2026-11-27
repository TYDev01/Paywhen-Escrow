import "./pwys.css";
import Link from "next/link";
import { SmoothScroll } from "@/components/pwys/smooth-scroll";
import { PwysNav } from "@/components/pwys/pwys-nav";
import { PwysThemeToggle } from "@/components/pwys/pwys-theme-toggle";
import { PwysHero } from "@/components/pwys/pwys-hero";
import { HowItWorks } from "@/components/pwys/how-it-works";
import { Security } from "@/components/pwys/security";
import { Fees } from "@/components/pwys/fees";
import { Disputes } from "@/components/pwys/disputes";

export default function HomePage() {
  return (
    <div className="pwys">
      <PwysThemeToggle />
      <SmoothScroll>
        <PwysNav />
        <main id="main">
          <PwysHero />
          <HowItWorks />
          <Security />
          <Fees />
          <Disputes />
        </main>

        <TempFooter />
      </SmoothScroll>
    </div>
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
