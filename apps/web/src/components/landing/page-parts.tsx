import type { CSSProperties, ReactNode } from "react";
import { DARK, LIGHT } from "./sections";

/** Building blocks for pages in the landing page's style. Use inside LandingShell. */

export interface Art { svg: string; bg: string }

/** Black opening section. The page header floats over it. */
export function PageHero({ label, title, summary, art, children }: { label?: string; title: string; summary?: string; art?: Art; children?: ReactNode }) {
  return (
    <section className="lp-ghero">
      <div aria-hidden="true" style={{ position: "absolute", right: -80, top: -40, width: 640, height: 640, borderRadius: "50%", background: "radial-gradient(circle, rgba(255,214,10,0.18), rgba(255,214,10,0) 65%)" }} />
      <div className="lp-ghero-in">
        <div className="in" style={{ flex: "1 1 auto", minWidth: 0, maxWidth: 680 }}>
          {label && <p style={{ margin: "0 0 18px", fontWeight: 600, fontSize: 17, color: "#ffd60a" }}>{label}</p>}
          <h1>{title}</h1>
          {summary && <p style={{ margin: "24px 0 0", maxWidth: 560, fontSize: 21, lineHeight: 1.5, color: "#a1a1a6" }}>{summary}</p>}
          {children}
        </div>
        {art && (
          <div className="float" aria-hidden="true">
            {/* A black tile would vanish on the black hero. */}
            <div className="lp-ghero-art" style={{ background: art.bg === "#000" ? "#1d1d1f" : art.bg }} dangerouslySetInnerHTML={{ __html: art.svg }} />
          </div>
        )}
      </div>
    </section>
  );
}

/** The landing page's step-card colours, in the same order. */
const CARD_THEMES = [
  { ...LIGHT, bg: "#f5f5f7", tick: "#1d1d1f" },
  { ...DARK, bg: "#000", tick: "#ffd60a" },
  { ...LIGHT, bg: "#ffd60a", fg: "#000", num: "#000", body: "#3a3000", tick: "#000" },
  { ...DARK, bg: "#1d1d1f", tick: "#ffd60a" },
];

export interface StackCard { heading: string; body?: string; points?: string[]; art?: string }

/** Numbered cards that stack over each other on scroll, like the landing page's "How it works". */
export function StackCards({ cards }: { cards: StackCard[] }) {
  return (
    <section className="lp-guide" style={{ background: "#fff", color: "#1d1d1f", padding: "110px 24px 140px" }}>
      <ol className="lp-steps" style={{ maxWidth: 1100, marginInline: "auto" }}>
        {cards.map((s, i) => {
          const t = CARD_THEMES[i % CARD_THEMES.length];
          return (
            <li key={s.heading} className="lp-step" style={{ "--i": Math.min(i, 5), background: t.bg, color: t.fg, border: `1px solid ${t.border}` } as CSSProperties}>
              <div aria-hidden="true" className="lp-gnum" style={{ color: t.num }}>{String(i + 1).padStart(2, "0")}</div>
              <div className="lp-step-text" style={{ fontSize: 18, lineHeight: 1.5, color: t.body }}>
                {/* Some headings carry their own number ("1. …"); the card already shows it. */}
                <h2 style={{ margin: 0, fontSize: "clamp(26px, 3vw, 38px)", fontWeight: 700, letterSpacing: "-0.03em", lineHeight: 1.1, color: t.fg }}>{s.heading.replace(/^\d+\.\s*/, "")}</h2>
                {s.body && <p style={{ margin: "14px 0 0", maxWidth: 640 }}>{s.body}</p>}
                {s.points && (
                  <ul style={{ maxWidth: 680 }}>
                    {s.points.map((p) => (
                      <li key={p}><span aria-hidden="true" style={{ color: t.tick, fontWeight: 700 }}>✓</span><span>{p}</span></li>
                    ))}
                  </ul>
                )}
              </div>
              {s.art && <div className="lp-step-art" aria-hidden="true" style={{ background: t.bg === "#000" ? "#1d1d1f" : "#000" }} dangerouslySetInnerHTML={{ __html: s.art }} />}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

export function PageCta({ action = "Start a transaction" }: { action?: string }) {
  return (
    <section style={{ background: "#000", padding: "140px 24px", textAlign: "center" }}>
      <div className="reveal" style={{ maxWidth: 820, margin: "0 auto" }}>
        <h2 style={{ margin: 0, fontSize: "clamp(36px, 5vw, 64px)", lineHeight: 1.05, letterSpacing: "-0.04em", fontWeight: 700 }}>
          Your next deal deserves <span style={{ color: "#ffd60a" }}>peace of mind.</span>
        </h2>
        <a className="btn" href="/register" style={{ marginTop: 40, background: "#ffd60a", color: "#000", textDecoration: "none", fontWeight: 600, fontSize: 18, padding: "0 32px", minHeight: 58, borderRadius: 999, display: "inline-flex", alignItems: "center", boxShadow: "0 0 60px rgba(255,214,10,0.3)" }}>
          {action}
        </a>
      </div>
    </section>
  );
}
