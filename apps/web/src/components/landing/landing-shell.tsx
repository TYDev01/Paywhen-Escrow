"use client";

import { useEffect, useRef, type ReactNode } from "react";
import "./landing.css";
import { FOOTER, HEADER, startChrome } from "./chrome";

/** Wraps a page in the landing page's look: same header, footer, fonts, colours and motion. */
export function LandingShell({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => (ref.current ? startChrome(ref.current) : undefined), []);

  return (
    <div className="lp" ref={ref}>
      {/* display: contents keeps the header sticky for the whole page, not just this wrapper. */}
      <div style={{ display: "contents" }} dangerouslySetInnerHTML={{ __html: HEADER }} />
      <main id="main">{children}</main>
      <div style={{ display: "contents" }} dangerouslySetInnerHTML={{ __html: FOOTER }} />
    </div>
  );
}
