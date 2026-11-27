"use client";

import * as React from "react";
import Link from "next/link";

const LINKS = [
  { href: "#how", label: "How it works" },
  { href: "#fees", label: "Fees" },
  { href: "#security", label: "Security" },
  { href: "#disputes", label: "Disputes" },
];

export function PwysNav() {
  const [open, setOpen] = React.useState(false);

  return (
    <header className="pwys-nav">
      <div className="pwys-nav-inner">
        <Link href="/" className="pwys-logo" aria-label="Pay When You See — home">
          <span className="pwys-logo-mark" aria-hidden>
            <LockGlyph />
          </span>
          Pay&nbsp;When&nbsp;You&nbsp;See
        </Link>

        <nav className="pwys-nav-links" aria-label="Primary">
          {LINKS.map((l) => (
            <a key={l.href} href={l.href}>
              {l.label}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-2 sm:gap-3">
          <Link
            href="/login"
            className="hidden text-[0.9375rem] font-medium text-[var(--txt-dim)] transition-colors hover:text-[var(--txt)] sm:inline-flex"
          >
            Sign in
          </Link>
          <Link href="/register" className="pwys-btn pwys-btn-sm">
            Start a transaction
          </Link>
          <button
            type="button"
            className="pwys-menu-btn"
            aria-expanded={open}
            aria-controls="pwys-mobile-menu"
            aria-label={open ? "Close menu" : "Open menu"}
            onClick={() => setOpen((v) => !v)}
          >
            {open ? <CloseGlyph /> : <MenuGlyph />}
          </button>
        </div>
      </div>

      {open && (
        <div className="pwys-mobile-sheet" id="pwys-mobile-menu">
          {LINKS.map((l) => (
            <a key={l.href} href={l.href} onClick={() => setOpen(false)}>
              {l.label}
            </a>
          ))}
          <a href="/login" onClick={() => setOpen(false)}>
            Sign in
          </a>
        </div>
      )}
    </header>
  );
}

function LockGlyph() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden>
      <rect x="4" y="10.5" width="16" height="10" rx="2.5" fill="currentColor" />
      <path
        d="M7.5 10.5V8a4.5 4.5 0 0 1 9 0v2.5"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

function MenuGlyph() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M4 8h16M4 16h16" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function CloseGlyph() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}
