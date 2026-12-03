"use client";

import { useCallback, useEffect, useState } from "react";
import { formatMoney, deserializeMoney, isCurrencyCode } from "@escrow/core";
import { ApiError } from "@/lib/api";
import { authedFetch } from "@/lib/auth-store";

/** Format minor-unit money returned by the API (BigInt serialized as string). */
export function fmtMoney(amountMinor: string | number | bigint, currency: string): string {
  const amount = String(amountMinor);
  return isCurrencyCode(currency) ? formatMoney(deserializeMoney({ amount, currency })) : `${amount} ${currency}`;
}

export function fmtDate(value: string | Date | null | undefined): string {
  if (!value) return "—";
  const d = new Date(value);
  return d.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
}

export function fmtDateTime(value: string | Date | null | undefined): string {
  if (!value) return "—";
  const d = new Date(value);
  return d.toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

export type LoadState = "loading" | "ready" | "error" | "forbidden";

export interface AdminData<T> {
  data: T | null;
  status: LoadState;
  reload: () => void;
}

/** Fetch an authenticated admin endpoint with reload + 403 handling. */
export function useAdmin<T>(path: string): AdminData<T> {
  const [data, setData] = useState<T | null>(null);
  const [status, setStatus] = useState<LoadState>("loading");
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!path) return; // nothing to fetch (e.g. optional resource not applicable)
    let active = true;
    setStatus("loading");
    authedFetch<T>(path)
      .then((result) => {
        if (!active) return;
        setData(result);
        setStatus("ready");
      })
      .catch((err: unknown) => {
        if (!active) return;
        if (err instanceof ApiError && err.status === 403) setStatus("forbidden");
        else setStatus("error");
      });
    return () => {
      active = false;
    };
  }, [path, tick]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { data, status, reload };
}

/** Colored pill used across admin tables for statuses. */
const PILL_TONES: Record<string, string> = {
  ACTIVE: "bg-success/15 text-success",
  VERIFIED: "bg-success/15 text-success",
  APPROVED: "bg-success/15 text-success",
  SUCCEEDED: "bg-success/15 text-success",
  RESTRICTED: "bg-warning/15 text-warning",
  PENDING: "bg-warning/15 text-warning",
  IN_REVIEW: "bg-warning/15 text-warning",
  URGENT: "bg-danger/15 text-danger",
  DEACTIVATED: "bg-danger/15 text-danger",
  REJECTED: "bg-danger/15 text-danger",
  FAILED: "bg-danger/15 text-danger",
};

export function Pill({ label }: { label: string }) {
  const tone = PILL_TONES[label] ?? "bg-surface-muted text-fg-muted";
  const text = label.replace(/_/g, " ");
  return (
    <span className={`inline-flex items-center rounded px-2 py-0.5 text-xs font-semibold capitalize ${tone}`}>
      {text.toLowerCase()}
    </span>
  );
}

export function AdminFeedback({ status, onRetry }: { status: LoadState; onRetry: () => void }) {
  if (status === "loading") {
    return <div className="admin-feedback" role="status" aria-busy="true">Loading…</div>;
  }
  if (status === "forbidden") {
    return <div className="admin-feedback" role="alert">You don’t have permission to view this.</div>;
  }
  return (
    <div className="admin-feedback" role="alert">
      Couldn’t load this data.{" "}
      <button type="button" className="admin-link" onClick={onRetry}>Try again</button>
    </div>
  );
}
