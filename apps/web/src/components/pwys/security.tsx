"use client";

import * as React from "react";
import { Reveal } from "./reveal";

type Guard = {
  title: string;
  body: string;
  glyph: React.ReactNode;
  wide?: boolean;
};

const GUARDS: Guard[] = [
  {
    title: "Held, never forwarded",
    body: "Money paid into a deal sits in a dedicated escrow balance — not the seller's account. The seller can see the deal is funded, but can't touch a naira until you approve.",
    glyph: <VaultGlyph />,
    wide: true,
  },
  {
    title: "Both sides verified",
    body: "Buyers and sellers complete identity checks (KYC) before funds can move, so you always know who is on the other end of the deal.",
    glyph: <IdGlyph />,
  },
  {
    title: "Released only on approval",
    body: "Funds leave escrow when you approve delivery — or when a dispute is settled. Never automatically, never on the seller's say-so.",
    glyph: <KeyGlyph />,
  },
  {
    title: "Tamper-evident record",
    body: "Every payment, release and status change is written to an audit trail, so there's a clear, ordered history if a deal is ever questioned.",
    glyph: <LedgerGlyph />,
  },
  {
    title: "Encrypted end to end",
    body: "Your account and deal data travel over encrypted connections and are protected at rest. Card and payment details are handled by the payment provider, not stored by us.",
    glyph: <ShieldGlyph />,
  },
];

export function Security() {
  return (
    <section id="security" className="pwys-section pwys-sec" aria-labelledby="pwys-sec-title">
      <div className="pwys-shell">
        <Reveal className="pwys-sec-head">
          <p className="pwys-eyebrow">Security</p>
          <h2 id="pwys-sec-title" className="pwys-h2" style={{ marginTop: "0.75rem" }}>
            Built to be trusted with your money.
          </h2>
          <p className="pwys-lead">
            Escrow only works if the money is genuinely safe. Here is exactly how we
            keep it that way — in plain language.
          </p>
        </Reveal>

        <div className="pwys-bento">
          {GUARDS.map((g, i) => (
            <Reveal
              key={g.title}
              delay={i * 0.06}
              className={`pwys-card${g.wide ? " pwys-card--wide" : ""}`}
            >
              <span className="pwys-card-icon" aria-hidden>
                {g.glyph}
              </span>
              <h3 className="pwys-card-title">{g.title}</h3>
              <p className="pwys-card-body">{g.body}</p>
            </Reveal>
          ))}
        </div>

        <Reveal delay={0.1} className="pwys-sec-note">
          Pay When You See is finalising its payment partner and operating jurisdiction.
          Regulatory and licensing details will be published here before public launch.
        </Reveal>
      </div>
    </section>
  );
}

/* ---- Icons (thin stroke, 1.6) --------------------------------------------- */
function VaultGlyph() {
  return (
    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden>
      <rect x="3" y="4" width="18" height="16" rx="2.5" stroke="currentColor" strokeWidth="1.6" />
      <circle cx="12" cy="12" r="4" stroke="currentColor" strokeWidth="1.6" />
      <path d="M12 9.5v1M12 12l1.8 1.1" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M6.5 20v1.5M17.5 20v1.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}
function IdGlyph() {
  return (
    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden>
      <rect x="3" y="5" width="18" height="14" rx="2.5" stroke="currentColor" strokeWidth="1.6" />
      <circle cx="8.5" cy="11" r="2.2" stroke="currentColor" strokeWidth="1.6" />
      <path d="M5.4 16c.5-1.6 1.9-2.4 3.1-2.4s2.6.8 3.1 2.4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M14.5 10h4M14.5 13.5h4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}
function KeyGlyph() {
  return (
    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden>
      <circle cx="8" cy="8" r="4" stroke="currentColor" strokeWidth="1.6" />
      <path d="M11 11l8 8M16 16l2-2M18.5 18.5l1.5-1.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
function LedgerGlyph() {
  return (
    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden>
      <rect x="4" y="3.5" width="16" height="17" rx="2" stroke="currentColor" strokeWidth="1.6" />
      <path d="M8 8h8M8 12h8M8 16h5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}
function ShieldGlyph() {
  return (
    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M12 3l7 3v5c0 4.5-3 7.6-7 9-4-1.4-7-4.5-7-9V6l7-3Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M9 12l2 2 4-4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
