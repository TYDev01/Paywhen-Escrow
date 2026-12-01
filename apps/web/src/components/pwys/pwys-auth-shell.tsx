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
            Funds are handled only through a regulated payment partner. Until those
            arrangements are verified, funding is disabled and the app says so clearly.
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
      <span className="pwys-logo-mark" aria-hidden>
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden>
          <rect x="4" y="10.5" width="16" height="10" rx="2.5" fill="currentColor" />
          <path d="M7.5 10.5V8a4.5 4.5 0 0 1 9 0v2.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      </span>
      Pay When You See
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
