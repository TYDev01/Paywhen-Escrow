"use client";

import * as React from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";

const EASE = [0.22, 1, 0.36, 1] as const;
const BOLTS = Array.from({ length: 12 }, (_, i) => (i * 360) / 12);

export function PwysHero() {
  const reduced = useReducedMotion();

  const rise = (delay: number) =>
    reduced
      ? {}
      : {
          initial: { opacity: 0, y: 24, filter: "blur(6px)" },
          animate: { opacity: 1, y: 0, filter: "blur(0px)" },
          transition: { duration: 0.8, ease: EASE, delay },
        };

  return (
    <section className="pwys-hero pwys-grain" aria-labelledby="pwys-hero-title">
      <div className="pwys-shell">
        <div className="pwys-hero-grid">
          <div className="pwys-hero-copy">
            <motion.p className="pwys-eyebrow" {...rise(0)}>
              Escrow for Nigeria
            </motion.p>

            <motion.h1 id="pwys-hero-title" className="pwys-h1" {...rise(0.08)}>
              Pay when you <span style={{ color: "var(--yellow)" }}>see</span> it.
            </motion.h1>

            <motion.p className="pwys-lead" {...rise(0.16)}>
              We hold the buyer&rsquo;s money safely until the item or work is
              delivered and approved. Then &mdash; and only then &mdash; the seller
              gets paid.
            </motion.p>

            <motion.div className="pwys-hero-ctas" {...rise(0.24)}>
              <Link href="/register" className="pwys-btn">
                Start a transaction
              </Link>
              <a href="#how" className="pwys-btn-ghost">
                See how it works <span className="chev" aria-hidden>›</span>
              </a>
            </motion.div>

            <motion.p className="pwys-hero-note" {...rise(0.32)}>
              <span className="dot" aria-hidden style={{ width: 7, height: 7, borderRadius: "50%", background: "var(--yellow)", display: "inline-block" }} />
              Naira (₦) &middot; Funds released only on your approval
            </motion.p>
          </div>

          <VaultVisual reduced={!!reduced} />
        </div>
      </div>
    </section>
  );
}

function VaultVisual({ reduced }: { reduced: boolean }) {
  return (
    <motion.div
      className="pwys-vault-stage"
      initial={reduced ? undefined : { opacity: 0, scale: 0.9 }}
      animate={reduced ? undefined : { opacity: 1, scale: 1 }}
      transition={{ duration: 1, ease: EASE, delay: 0.2 }}
      aria-hidden
    >
      <motion.div
        className="pwys-vault"
        animate={reduced ? undefined : { y: [0, -10, 0] }}
        transition={{ duration: 6, ease: "easeInOut", repeat: Infinity }}
      >
        <div className="pwys-vault-ring" />
        <div className="pwys-vault-bolts">
          {BOLTS.map((deg) => (
            <span
              key={deg}
              className="pwys-vault-bolt"
              style={{ transform: `rotate(${deg}deg) translateY(-150px)` }}
            />
          ))}
        </div>
        <motion.div
          className="pwys-vault-dial"
          animate={reduced ? undefined : { rotate: [0, 8, -4, 0] }}
          transition={{ duration: 9, ease: "easeInOut", repeat: Infinity }}
        >
          <div className="pwys-vault-core">
            <svg width="38" height="38" viewBox="0 0 24 24" fill="none" aria-hidden>
              <rect x="4" y="10.5" width="16" height="10" rx="2.5" fill="currentColor" />
              <path d="M7.5 10.5V8a4.5 4.5 0 0 1 9 0v2.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </div>
        </motion.div>
      </motion.div>

      <FloatChip className="pwys-chip--tl" delay={0.6} reduced={reduced} label="Buyer paid" />
      <FloatChip className="pwys-chip--bl" delay={0.8} reduced={reduced} label="Funds secured" />
      <FloatChip className="pwys-chip--br" delay={1.0} reduced={reduced} label="Awaiting your approval" />
    </motion.div>
  );
}

function FloatChip({
  className,
  label,
  delay,
  reduced,
}: {
  className: string;
  label: string;
  delay: number;
  reduced: boolean;
}) {
  return (
    <motion.span
      className={`pwys-chip ${className}`}
      initial={reduced ? undefined : { opacity: 0, y: 10 }}
      animate={reduced ? undefined : { opacity: 1, y: [0, -6, 0] }}
      transition={{
        opacity: { duration: 0.5, delay },
        y: { duration: 5, ease: "easeInOut", repeat: Infinity, delay },
      }}
    >
      <span className="dot" aria-hidden />
      {label}
    </motion.span>
  );
}
