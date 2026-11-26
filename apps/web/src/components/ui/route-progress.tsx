"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";

/**
 * A thin top progress bar (NProgress-style) that appears on navigation.
 *
 * It starts when a navigation begins — detected both from internal link clicks
 * and from patched `history.pushState` (which Next's router calls, so
 * programmatic `router.push` from a button is covered too) — and completes when
 * the pathname changes. A safety timer always finishes it, so it can't stick.
 */
export function RouteProgress() {
  const pathname = usePathname();
  const [visible, setVisible] = useState(false);
  const [value, setValue] = useState(0);
  const trickle = useRef<ReturnType<typeof setInterval> | null>(null);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const safety = useRef<ReturnType<typeof setTimeout> | null>(null);

  const stopTimers = () => {
    if (trickle.current) { clearInterval(trickle.current); trickle.current = null; }
    if (safety.current) { clearTimeout(safety.current); safety.current = null; }
  };

  const done = useCallback(() => {
    stopTimers();
    setVisible((on) => {
      if (!on) return on;
      setValue(100);
      if (hideTimer.current) clearTimeout(hideTimer.current);
      hideTimer.current = setTimeout(() => { setVisible(false); setValue(0); }, 260);
      return on;
    });
  }, []);

  const start = useCallback(() => {
    if (hideTimer.current) { clearTimeout(hideTimer.current); hideTimer.current = null; }
    stopTimers();
    setVisible(true);
    setValue(8);
    // Creep toward ~92% while the route resolves.
    trickle.current = setInterval(() => {
      setValue((v) => (v >= 92 ? v : Math.min(92, v + (90 - v) * 0.12 + Math.random() * 2)));
    }, 200);
    // Never let the bar hang.
    safety.current = setTimeout(() => done(), 8000);
  }, [done]);

  useEffect(() => {
    const origPush = history.pushState;
    history.pushState = function (this: History, ...args: Parameters<History["pushState"]>) {
      start();
      return origPush.apply(this, args);
    };

    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = (event.target as HTMLElement | null)?.closest?.("a");
      const href = anchor?.getAttribute("href");
      if (!anchor || !href || href.startsWith("#") || anchor.target === "_blank") return;
      try {
        const url = new URL(href, location.href);
        if (url.origin === location.origin && (url.pathname !== location.pathname || url.search !== location.search)) start();
      } catch {
        /* non-URL href */
      }
    };
    document.addEventListener("click", onClick, true);

    return () => {
      history.pushState = origPush;
      document.removeEventListener("click", onClick, true);
    };
  }, [start]);

  // Finish whenever the committed pathname changes.
  useEffect(() => { done(); }, [pathname, done]);

  useEffect(() => () => {
    stopTimers();
    if (hideTimer.current) clearTimeout(hideTimer.current);
  }, []);

  if (!visible && value === 0) return null;
  return (
    <div className="route-progress-track" aria-hidden="true">
      <div className="route-progress-bar" style={{ width: `${value}%`, opacity: visible ? 1 : 0 }} />
    </div>
  );
}
