import "@/app/pwys.css";
import Link from "next/link";
import type { ReactNode } from "react";

const POINTS = [
  "Your money is held in escrow — released only when you approve delivery.",
  "Every step is kept on a tamper-evident audit trail.",
  "If something's wrong, open a dispute with evidence and get a fair review.",
];

export function PwysAuthShell({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <div className="pwys">
      <main id="main" className="pwys-auth">
        <aside className="pwys-auth-aside pwys-grain">
          <span className="pwys-auth-aside-glow" aria-hidden />
          <Logo />
          <div>
            <p className="pwys-auth-aside-head">
              Pay when you <span style={{ color: "var(--yellow)" }}>see</span> it.
            </p>
            <div className="pwys-auth-points">
              {POINTS.map((p) => (
                <div key={p} className="pwys-auth-point">
                  <span className="pwys-auth-point-ic" aria-hidden>
                    <CheckGlyph />
                  </span>
                  <p>{p}</p>
                </div>
              ))}
            </div>
          </div>
          <p className="pwys-auth-aside-foot">
            
          </p>
        </aside>

        <div className="pwys-auth-main">
          <div className="pwys-auth-card">
            <Logo className="pwys-auth-logo only-mobile" />
            <h1>{title}</h1>
            <p className="sub">{description}</p>
            {children}
          </div>
        </div>
      </main>
    </div>
  );
}

function Logo({ className }: { className?: string }) {
  return (
    <Link
      href="/"
      className={`pwys-logo ${className ?? ""}`}
      aria-label="Pay When You See — home"
      style={{ textDecoration: "none" }}
    >
      {/* Real brand lockup: dark-ink logo on light theme, yellow logo on dark theme. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/logo-black.png" alt="Pay When You See" className="pwys-logo-img is-light" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/logo.png" alt="" aria-hidden className="pwys-logo-img is-dark" />
    </Link>
  );
}

function CheckGlyph() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M5 12.5l4.5 4.5L19 7.5" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
