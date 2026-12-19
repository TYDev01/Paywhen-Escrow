"use client";

import { useCallback, useRef } from "react";

/**
 * One Idempotency-Key per attempt at an action. Retrying the same action with
 * the same inputs (after a timeout or a dropped connection) reuses the key, so
 * the API returns the original result instead of charging twice. Changing the
 * inputs, or calling `reset()` after success, starts a new attempt.
 *
 *   const idem = useIdempotencyKey();
 *   await authedFetch(url, { method: "POST", headers: idem.headers(body) });
 *   idem.reset();
 */
export function useIdempotencyKey() {
  const current = useRef<{ fingerprint: string; key: string } | null>(null);

  const key = useCallback((fingerprint = "") => {
    if (!current.current || current.current.fingerprint !== fingerprint) {
      current.current = { fingerprint, key: newKey() };
    }
    return current.current.key;
  }, []);

  const headers = useCallback((fingerprint = "") => ({ "Idempotency-Key": key(fingerprint) }), [key]);
  const reset = useCallback(() => {
    current.current = null;
  }, []);

  return { key, headers, reset };
}

function newKey(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  // Non-secure contexts (plain http on a LAN IP) lack randomUUID.
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}
