"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { formatMoney, deserializeMoney, isCurrencyCode } from "@escrow/core";
import { confirmAction } from "@/lib/confirm";
import { ApiError, apiFetch } from "@/lib/api";
import { authedFetch, getAccessToken } from "@/lib/auth-store";
import { Brand } from "@/components/ui/brand";
import { Button } from "@/components/ui/button";
import { RequestAlert } from "@/components/ui/request-alert";
import { isReminder, notifyError, notifySuccess } from "@/lib/notify";
import { useIdempotencyKey } from "@/lib/idempotency";

interface PaySummary {
  reference: string;
  title: string;
  description: string;
  amountMinor: string;
  buyerFeeMinor?: string;
  buyerTotalMinor?: string;
  currency: string;
  sellerName: string | null;
  state: string;
  open: boolean;
  payable: boolean;
  awaitingSeller?: boolean;
  alreadyFunded: boolean;
}

function fmt(amountMinor: string, currency: string): string {
  return isCurrencyCode(currency) ? formatMoney(deserializeMoney({ amount: amountMinor, currency })) : `${amountMinor} ${currency}`;
}

export default function PayPage() {
  const params = useParams<{ reference: string }>();
  const reference = params.reference;
  const router = useRouter();
  const idem = useIdempotencyKey();

  const [summary, setSummary] = useState<PaySummary | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "notfound">("loading");
  const [authed, setAuthed] = useState(false);
  const [paying, setPaying] = useState(false);
  const [paid, setPaid] = useState(false);
  const [error, setError] = useState<{ message: string; reminder: boolean } | null>(null);
  const [insufficient, setInsufficient] = useState(false);

  const load = useCallback(() => {
    setStatus("loading");
    apiFetch<PaySummary>(`/pay/${encodeURIComponent(reference)}`)
      .then((s) => { setSummary(s); setStatus("ready"); })
      .catch(() => setStatus("notfound"));
  }, [reference]);

  useEffect(() => {
    setAuthed(!!getAccessToken());
    load();
  }, [load]);

  async function pay() {
    if (!summary) return;
    if (!(await confirmAction({
      title: "Pay into escrow?",
      body: `${fmt(summary.buyerTotalMinor ?? summary.amountMinor, summary.currency)} will leave your wallet and be held safely until you confirm delivery.`,
    }))) return;
    setPaying(true);
    setError(null);
    setInsufficient(false);
    try {
      await authedFetch(`/pay/${encodeURIComponent(reference)}`, {
        method: "POST",
        headers: idem.headers(reference),
      });
      idem.reset();
      setPaid(true);
      notifySuccess("Payment complete", { description: "Your money is held safely in escrow." });
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : "Couldn’t complete the payment.";
      if (err instanceof ApiError && err.status === 401) {
        router.push(`/login?next=${encodeURIComponent(`/pay/${reference}`)}`);
        return;
      }
      if (/insufficient/i.test(msg)) setInsufficient(true);
      // Kept inline too: it carries the next step (fund wallet / try again).
      setError({ message: notifyError(err, "Couldn’t complete the payment."), reminder: isReminder(err) });
      setPaying(false);
    }
  }

  const loginHref = `/login?next=${encodeURIComponent(`/pay/${reference}`)}`;
  const registerHref = `/register?next=${encodeURIComponent(`/pay/${reference}`)}`;

  return (
    <main className="brand-theme flex min-h-svh flex-col items-center justify-center bg-bg text-fg px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-6 flex justify-center"><Brand /></div>

        <div className="rounded-2xl border border-border bg-surface p-6 shadow-sm">
          {status === "loading" ? (
            <p className="py-10 text-center text-fg-muted" role="status">Loading…</p>
          ) : status === "notfound" ? (
            <div className="py-6 text-center">
              <h1 className="font-display text-xl font-bold">Payment link not found</h1>
              <p className="mt-2 text-sm text-fg-muted">This escrow link is invalid or has been removed.</p>
            </div>
          ) : summary && paid ? (
            <div className="py-4 text-center">
              <div className="mx-auto mb-3 grid size-12 place-items-center rounded-full bg-success/15 text-success">✓</div>
              <h1 className="font-display text-xl font-bold">Payment successful</h1>
              <p className="mt-2 text-sm text-fg-muted">
                You funded <span className="font-semibold">{summary.title}</span> with {fmt(summary.buyerTotalMinor ?? summary.amountMinor, summary.currency)}. It’s held safely in escrow.
              </p>
              <Button asChild className="mt-5 w-full"><Link href="/dashboard/transactions">View in dashboard</Link></Button>
            </div>
          ) : summary ? (
            <>
              <p className="text-sm text-fg-muted">Escrow payment{summary.sellerName && <> to <span className="font-semibold text-fg">{summary.sellerName}</span></>}</p>
              <h1 className="mt-1 font-display text-xl font-bold">{summary.title}</h1>
              {summary.description && <p className="mt-2 text-sm text-fg-muted">{summary.description}</p>}

              <div className="mt-4 rounded-xl bg-surface-muted p-4 text-center">
                <p className="text-xs text-fg-muted">Amount</p>
                <p className="font-display text-3xl font-bold tabular-nums">{fmt(summary.amountMinor, summary.currency)}</p>
                {summary.buyerFeeMinor && summary.buyerFeeMinor !== "0" && summary.buyerTotalMinor && (
                  <p className="mt-1 text-xs text-fg-muted">
                    + {fmt(summary.buyerFeeMinor, summary.currency)} escrow fee · you pay{" "}
                    <span className="font-semibold text-fg">{fmt(summary.buyerTotalMinor, summary.currency)}</span>
                  </p>
                )}
                <p className="mt-1 font-mono text-xs text-fg-muted">{summary.reference}</p>
              </div>

              {summary.awaitingSeller ? (
                <p className="mt-5 rounded-md border border-border bg-surface-muted px-3 py-3 text-center text-sm text-fg-muted">
                  The seller hasn’t accepted this deal yet. You can pay here once they do.
                </p>
              ) : summary.alreadyFunded ? (
                <p className="mt-5 rounded-md border border-border bg-surface-muted px-3 py-3 text-center text-sm text-fg-muted">
                  This escrow can no longer be paid (status: {summary.state.toLowerCase().replace(/_/g, " ")}).
                </p>
              ) : error ? (
                <div className="mt-5 space-y-3">
                  <RequestAlert {...error} />
                  {insufficient ? (
                    <Button asChild className="w-full"><Link href="/dashboard/wallet">Fund your wallet</Link></Button>
                  ) : (
                    <Button className="w-full" onClick={pay} disabled={paying}>{paying ? "Paying…" : "Try again"}</Button>
                  )}
                </div>
              ) : authed ? (
                <Button className="mt-5 w-full" onClick={pay} disabled={paying}>
                  {paying ? "Processing payment…" : `Pay ${fmt(summary.buyerTotalMinor ?? summary.amountMinor, summary.currency)}`}
                </Button>
              ) : (
                <div className="mt-5 space-y-3">
                  <Button asChild className="w-full"><Link href={loginHref}>Log in to pay</Link></Button>
                  <p className="text-center text-sm text-fg-muted">
                    New here?{" "}
                    <Link href={registerHref} className="font-semibold text-fg underline underline-offset-4 hover:no-underline">Create an account</Link>
                  </p>
                </div>
              )}

              <p className="mt-4 text-center text-xs text-fg-muted">
                Your money is held in escrow and only released when you confirm delivery.
              </p>
            </>
          ) : null}
        </div>
      </div>
    </main>
  );
}
