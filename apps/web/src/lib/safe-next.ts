/**
 * Accept a post-login redirect only if it stays on this site. Rejects absolute
 * URLs, protocol-relative "//host" and "/\host" (which browsers treat as
 * "//host"), and anything that resolves to another origin.
 */
export function safeNext(value: string | null | undefined): string | null {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return null;
  if (/[\u0000-\u001f]/.test(value)) return null;
  try {
    const url = new URL(value, window.location.origin);
    if (url.origin !== window.location.origin) return null;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return null;
  }
}
