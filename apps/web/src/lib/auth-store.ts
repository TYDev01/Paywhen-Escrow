"use client";

import { apiFetch } from "./api";

// The short-lived access token is kept in localStorage so tabs share it. The
// long-lived refresh token is an HttpOnly cookie set by the API: page scripts
// (and so any injected script) can never read it.
const ACCESS_KEY = "escrow.accessToken";
// Sessions created before the cookie change stored the refresh token here. It is
// sent once to the refresh endpoint to migrate, then deleted.
const LEGACY_REFRESH_KEY = "escrow.refreshToken";

export interface AccessGrant {
  accessToken: string;
  expiresIn: number;
}

let refreshing: Promise<string> | undefined;

function saveAccessToken(token: string): void {
  localStorage.setItem(ACCESS_KEY, token);
  localStorage.removeItem(LEGACY_REFRESH_KEY);
}

export function getAccessToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(ACCESS_KEY);
}

export function clearTokens(): void {
  refreshing = undefined;
  localStorage.removeItem(ACCESS_KEY);
  localStorage.removeItem(LEGACY_REFRESH_KEY);
}

export async function login(email: string, password: string): Promise<void> {
  const grant = await apiFetch<AccessGrant>("/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
  saveAccessToken(grant.accessToken);
}

export async function register(
  email: string,
  displayName: string,
  password: string,
): Promise<void> {
  const grant = await apiFetch<AccessGrant>("/auth/register", {
    method: "POST",
    body: JSON.stringify({ email, displayName, password }),
  });
  saveAccessToken(grant.accessToken);
}

export async function logout(): Promise<void> {
  const legacy = localStorage.getItem(LEGACY_REFRESH_KEY);
  await apiFetch("/auth/logout", {
    method: "POST",
    body: JSON.stringify(legacy ? { refreshToken: legacy } : {}),
  }).catch(() => undefined);
  clearTokens();
}

/** Rotate the refresh cookie for a new access token. Concurrent callers share one request. */
function refreshAccessToken(): Promise<string> {
  if (!refreshing) {
    const legacy = localStorage.getItem(LEGACY_REFRESH_KEY);
    refreshing = apiFetch<AccessGrant>("/auth/refresh", {
      method: "POST",
      body: JSON.stringify(legacy ? { refreshToken: legacy } : {}),
    })
      .then((grant) => {
        saveAccessToken(grant.accessToken);
        return grant.accessToken;
      })
      .finally(() => {
        refreshing = undefined;
      });
  }
  return refreshing;
}

/** Authenticated fetch that transparently refreshes an expired access token once. */
export async function authedFetch<T>(path: string, opts: RequestInit = {}): Promise<T> {
  const token = getAccessToken();
  try {
    return await apiFetch<T>(path, { ...opts, token });
  } catch (err) {
    const status = (err as { status?: number }).status;
    // Only refresh when there was a session to refresh.
    if (status !== 401 || !token) throw err;

    // Another tab may already have refreshed and stored a newer token.
    const stored = getAccessToken();
    if (stored && stored !== token) return apiFetch<T>(path, { ...opts, token: stored });

    let fresh: string;
    try {
      fresh = await refreshAccessToken();
    } catch {
      const latest = getAccessToken();
      if (latest && latest !== token) return apiFetch<T>(path, { ...opts, token: latest });
      throw err;
    }
    return apiFetch<T>(path, { ...opts, token: fresh });
  }
}
