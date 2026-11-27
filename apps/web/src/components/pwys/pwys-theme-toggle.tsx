"use client";

import * as React from "react";

const THEME_KEY = "escrow.theme";

/**
 * A floating light/dark toggle pinned to the side of the landing page (not the
 * nav). It shares the `escrow.theme` key and the `.dark` class used across the
 * app, so a choice here carries everywhere. The pre-paint script in the root
 * layout sets the class before hydration; this reads the applied state.
 */
export function PwysThemeToggle() {
  const [isDark, setIsDark] = React.useState(false);
  const [mounted, setMounted] = React.useState(false);

  React.useEffect(() => {
    setMounted(true);
    setIsDark(document.documentElement.classList.contains("dark"));
  }, []);

  function toggleTheme() {
    setIsDark((value) => {
      const next = !value;
      document.documentElement.classList.toggle("dark", next);
      try {
        localStorage.setItem(THEME_KEY, next ? "dark" : "light");
      } catch {
        /* storage unavailable */
      }
      return next;
    });
  }

  const label = mounted
    ? isDark
      ? "Switch to light mode"
      : "Switch to dark mode"
    : "Toggle theme";

  return (
    <button
      type="button"
      className="pwys-theme-fab"
      onClick={toggleTheme}
      aria-label={label}
      title={label}
    >
      <span className="pwys-theme-fab-icon" aria-hidden>
        {mounted && isDark ? <SunGlyph /> : <MoonGlyph />}
      </span>
    </button>
  );
}

function SunGlyph() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
      <circle cx="12" cy="12" r="4" fill="currentColor" />
      <g stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
        <line x1="12" y1="2.5" x2="12" y2="4.5" />
        <line x1="12" y1="19.5" x2="12" y2="21.5" />
        <line x1="2.5" y1="12" x2="4.5" y2="12" />
        <line x1="19.5" y1="12" x2="21.5" y2="12" />
        <line x1="5.2" y1="5.2" x2="6.6" y2="6.6" />
        <line x1="17.4" y1="17.4" x2="18.8" y2="18.8" />
        <line x1="5.2" y1="18.8" x2="6.6" y2="17.4" />
        <line x1="17.4" y1="6.6" x2="18.8" y2="5.2" />
      </g>
    </svg>
  );
}

function MoonGlyph() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z" fill="currentColor" />
    </svg>
  );
}
