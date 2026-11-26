"use client";

import * as React from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { Reveal } from "./reveal";

if (typeof window !== "undefined") {
  gsap.registerPlugin(ScrollTrigger);
}

type Scene = "amount" | "lock" | "deliver" | "confirm" | "release";

const STEPS: {
  title: string;
  body: string;
  scene: Scene;
  badge: string;
  secured?: boolean;
}[] = [
  {
    title: "Buyer pays into escrow",
    body: "The buyer funds the deal — the money goes to Pay When You See, never straight to the seller.",
    scene: "amount",
    badge: "Step 1",
  },
  {
    title: "Funds are locked",
    body: "The money is held safely. The seller can see the deal is funded, but can't touch it yet.",
    scene: "lock",
    badge: "Secured",
    secured: true,
  },
  {
    title: "Seller delivers",
    body: "The seller ships the item or submits the work, with tracking or evidence attached to the deal.",
    scene: "deliver",
    badge: "Step 3",
  },
  {
    title: "Buyer confirms",
    body: "You inspect within the agreed window and approve — or raise a dispute if something's wrong.",
    scene: "confirm",
    badge: "Step 4",
  },
  {
    title: "Funds released",
    body: "On your approval the seller is paid. Every step is kept on a tamper-evident record.",
    scene: "release",
    badge: "Done",
    secured: true,
  },
];

export function HowItWorks() {
  const sectionRef = React.useRef<HTMLDivElement>(null);
  const pinRef = React.useRef<HTMLDivElement>(null);
  const railFillRef = React.useRef<HTMLSpanElement>(null);
  const [active, setActive] = React.useState(0);

  React.useEffect(() => {
    const mm = gsap.matchMedia();

    mm.add("(min-width: 861px) and (prefers-reduced-motion: no-preference)", () => {
      const st = ScrollTrigger.create({
        trigger: pinRef.current!,
        start: "top top",
        end: () => `+=${STEPS.length * 70}%`,
        pin: pinRef.current!,
        scrub: true,
        onUpdate(self) {
          if (railFillRef.current) {
            railFillRef.current.style.height = `${self.progress * 100}%`;
          }
          const idx = Math.min(
            STEPS.length - 1,
            Math.floor(self.progress * STEPS.length),
          );
          setActive(idx);
        },
      });
      return () => st.kill();
    });

    return () => mm.revert();
  }, []);

  return (
    <section
      id="how"
      ref={sectionRef}
      className="pwys-section pwys-how pwys-grain"
      aria-labelledby="pwys-how-title"
    >
      <div className="pwys-shell">
        <Reveal className="pwys-how-head">
          <p className="pwys-eyebrow">How it works</p>
          <h2 id="pwys-how-title" className="pwys-h2" style={{ marginTop: "0.75rem" }}>
            Five steps, from payment to payout.
          </h2>
          <p className="pwys-lead">
            The same journey every time. Scroll to follow a deal through escrow.
          </p>
        </Reveal>

        {/* Desktop: pinned scroll scenes */}
        <div className="pwys-how-pin" ref={pinRef}>
          <div className="pwys-how-rail">
            <div className="pwys-how-rail-line">
              <span className="pwys-how-rail-fill" ref={railFillRef} />
            </div>
            <ol style={{ margin: 0, padding: 0, listStyle: "none" }}>
              {STEPS.map((s, i) => (
                <li
                  key={s.title}
                  className="pwys-how-step"
                  data-active={active === i}
                >
                  <span className="pwys-how-num">{i + 1}</span>
                  <div>
                    <h3>{s.title}</h3>
                    <p>{s.body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>

          <div className="pwys-how-stage" aria-hidden>
            {STEPS.map((s, i) => (
              <div key={s.title} className="pwys-scene" data-active={active === i}>
                <SceneBody step={s} />
              </div>
            ))}
          </div>
        </div>

        {/* Mobile / reduced-motion: stacked reveals */}
        <div className="pwys-how-stack">
          {STEPS.map((s, i) => (
            <Reveal key={s.title} delay={i * 0.04} className="pwys-how-card">
              <div style={{ display: "flex", gap: "0.9rem", alignItems: "flex-start" }}>
                <span className="pwys-how-num" data-static style={{ opacity: 1 }}>
                  {i + 1}
                </span>
                <div>
                  <h3 style={{ fontSize: "1.1rem", fontWeight: 600 }}>{s.title}</h3>
                  <p style={{ marginTop: "0.3rem", color: "var(--gray-400)", lineHeight: 1.5 }}>
                    {s.body}
                  </p>
                </div>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

function SceneBody({ step }: { step: (typeof STEPS)[number] }) {
  if (step.scene === "amount") {
    return (
      <div>
        <span className="pwys-scene-badge">{step.badge}</span>
        <div className="pwys-scene-amount">₦250,000</div>
        <div className="pwys-scene-label">paid into escrow — held, not sent</div>
      </div>
    );
  }
  if (step.scene === "lock") {
    return (
      <div>
        <span className="pwys-scene-badge secured">{step.badge}</span>
        <div className="pwys-scene-ring">
          <LockGlyph />
        </div>
        <div className="pwys-scene-label">₦250,000 locked in escrow</div>
      </div>
    );
  }
  if (step.scene === "deliver") {
    return (
      <div>
        <span className="pwys-scene-badge">{step.badge}</span>
        <div className="pwys-scene-ring" style={{ background: "var(--graphite-top)", boxShadow: "inset 0 0 0 1px var(--inner-highlight)", color: "var(--yellow)" }}>
          <BoxGlyph />
        </div>
        <div className="pwys-scene-label">Shipped · tracking attached</div>
      </div>
    );
  }
  if (step.scene === "confirm") {
    return (
      <div>
        <span className="pwys-scene-badge">{step.badge}</span>
        <div className="pwys-scene-ring" style={{ background: "var(--graphite-top)", boxShadow: "inset 0 0 0 1px var(--inner-highlight)", color: "var(--yellow)" }}>
          <EyeGlyph />
        </div>
        <div className="pwys-scene-label">Inspected and approved by the buyer</div>
      </div>
    );
  }
  return (
    <div>
      <span className="pwys-scene-badge secured">{step.badge}</span>
      <div className="pwys-scene-ring">
        <CheckGlyph />
      </div>
      <div className="pwys-scene-label">Released to the seller</div>
    </div>
  );
}

function LockGlyph() {
  return (
    <svg width="46" height="46" viewBox="0 0 24 24" fill="none" aria-hidden>
      <rect x="4" y="10.5" width="16" height="10" rx="2.5" fill="currentColor" />
      <path d="M7.5 10.5V8a4.5 4.5 0 0 1 9 0v2.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
function CheckGlyph() {
  return (
    <svg width="48" height="48" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M5 12.5l4.5 4.5L19 7.5" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
function BoxGlyph() {
  return (
    <svg width="46" height="46" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M3.5 7.5 12 3l8.5 4.5v9L12 21l-8.5-4.5v-9Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M3.5 7.5 12 12m0 0 8.5-4.5M12 12v9" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
    </svg>
  );
}
function EyeGlyph() {
  return (
    <svg width="48" height="48" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      <circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}
