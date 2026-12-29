import { safeNext } from "./safe-next";

// Where a new user was heading (e.g. a payment link) before confirming their
// email. Kept in the browser because the emailed link opens in a new tab.
const KEY = "escrow.afterVerify";

export function rememberAfterVerify(next: string | null): void {
  try {
    if (next) localStorage.setItem(KEY, next);
    else localStorage.removeItem(KEY);
  } catch {
    /* storage unavailable */
  }
}

export function afterVerify(): string | null {
  try {
    return safeNext(localStorage.getItem(KEY));
  } catch {
    return null;
  }
}
