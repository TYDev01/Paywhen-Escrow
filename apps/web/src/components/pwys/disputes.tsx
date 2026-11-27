"use client";

import * as React from "react";
import { Reveal } from "./reveal";

const STEPS: { title: string; body: string; glyph: React.ReactNode }[] = [
  {
    title: "Raise a dispute",
    body: "Instead of approving, you open a dispute within the agreed inspection window. The moment you do, the funds stay locked in escrow.",
    glyph: <FlagGlyph />,
  },
  {
    title: "Both sides share evidence",
    body: "Buyer and seller submit what happened — messages, photos, delivery tracking and the terms you both accepted at the start.",
    glyph: <DocsGlyph />,
  },
  {
    title: "We review impartially",
    body: "Our team weighs the evidence against the agreed terms. Neither side can move the money while the review is open.",
    glyph: <ScaleGlyph />,
  },
  {
    title: "A fair outcome",
    body: "Funds are released, refunded, or split based on the decision — and the result is recorded on the deal's audit trail.",
    glyph: <ResolveGlyph />,
  },
];

export function Disputes() {
  return (
    <section id="disputes" className="pwys-section pwys-disp" aria-labelledby="pwys-disp-title">
      <div className="pwys-shell">
        <Reveal className="pwys-disp-head">
          <p className="pwys-eyebrow">Dispute resolution</p>
          <h2 id="pwys-disp-title" className="pwys-h2" style={{ marginTop: "0.75rem" }}>
            If something&rsquo;s wrong, the money stays put.
          </h2>
          <p className="pwys-lead">
            Most deals never need this. But if one does, nothing moves until it&rsquo;s
            resolved — here&rsquo;s exactly what happens.
          </p>
        </Reveal>

        <ol className="pwys-disp-steps">
          {STEPS.map((s, i) => (
            <Reveal as="li" key={s.title} delay={i * 0.07} className="pwys-disp-step">
              <div className="pwys-disp-step-top">
                <span className="pwys-disp-icon" aria-hidden>{s.glyph}</span>
                <span className="pwys-disp-num" aria-hidden>{String(i + 1).padStart(2, "0")}</span>
              </div>
              <h3 className="pwys-disp-step-title">{s.title}</h3>
              <p className="pwys-disp-step-body">{s.body}</p>
            </Reveal>
          ))}
        </ol>

        <Reveal delay={0.1} className="pwys-disp-assure">
          <LockDot />
          <span>
            Throughout a dispute the full amount remains locked in escrow — it can only be
            released by the resolution, never by one side acting alone.
          </span>
        </Reveal>
      </div>
    </section>
  );
}

function FlagGlyph() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M6 21V4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M6 4.5h10l-2 3 2 3H6" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  );
}
function DocsGlyph() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M8 3.5h6l4 4V18a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V5.5a2 2 0 0 1 2-2Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M14 3.5V8h4M9.5 12.5h5M9.5 15.5h5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
function ScaleGlyph() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M12 4v16M7 20h10M4.5 8h15M12 5.5 5 8l-2.3 4.2a3 3 0 0 0 5.6 0L6 8m6-2.5L19 8l2.3 4.2a3 3 0 0 1-5.6 0L18 8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
function ResolveGlyph() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden>
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.6" />
      <path d="M8 12.2l2.6 2.6L16 9.4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
function LockDot() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden className="pwys-disp-lock">
      <rect x="4" y="10.5" width="16" height="10" rx="2.5" fill="var(--yellow)" />
      <path d="M7.5 10.5V8a4.5 4.5 0 0 1 9 0v2.5" stroke="var(--yellow)" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
