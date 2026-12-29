"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { confirmAction } from "@/lib/confirm";
import { ApiError, apiFetch } from "@/lib/api";
import { authedFetch, getAccessToken } from "@/lib/auth-store";
import { displayAmount } from "@/components/dashboard/transactions";
import { Brand } from "@/components/ui/brand";
import { Button } from "@/components/ui/button";
import { RequestAlert } from "@/components/ui/request-alert";
import { isReminder, notifyError, notifySuccess } from "@/lib/notify";

interface OpenDeal {
  reference: string;
  open: true;
  title: string;
  description: string;
  buyerName: string;
  currency: string;
  amountMinor: string;
  sellerFeeMinor: string;
  sellerPayoutMinor: string;
  inspectionPeriodHours: number;
  deliveryDeadline: string | null;
  releaseConditions: string | null;
  milestones: { id: string; title: string; amountMinor: string }[];
  requirements: { id: string; title: string; detail: string | null }[];
  restricted: boolean;
}
type Deal = OpenDeal | { reference: string; open: false; transactionId: string };

/** Where a seller reviews and accepts a deal a buyer created. No account is needed to read it. */
export default function DealPage() {
  const { reference } = useParams<{ reference: string }>();
  const router = useRouter();
  const [deal, setDeal] = useState<Deal | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "notfound" | "error">("loading");
  const [authed, setAuthed] = useState(false);
  const [accepting, setAccepting] = useState(false);
  const [error, setError] = useState<{ message: string; reminder: boolean } | null>(null);

  useEffect(() => {
    setAuthed(!!getAccessToken());
    apiFetch<Deal>(`/agreements/deal/${encodeURIComponent(reference)}`)
      .then((d) => { setDeal(d); setStatus("ready"); })
      .catch((err: unknown) => setStatus(err instanceof ApiError && err.status === 404 ? "notfound" : "error"));
  }, [reference]);

  const next = encodeURIComponent(`/deal/${reference}`);

  async function accept() {
    if (!(await confirmAction({
      title: "Accept this deal?",
      body: "You agree to deliver what’s described here, on these terms. The buyer is told they can pay.",
    }))) return;
    setAccepting(true);
    setError(null);
    try {
      const res = await authedFetch<{ transactionId: string }>(
        `/agreements/deal/${encodeURIComponent(reference)}/accept`,
        { method: "POST" },
      );
      notifySuccess("Deal accepted", { description: "We’ve told the buyer they can pay now." });
      router.push(`/dashboard/transactions/${res.transactionId}`);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        router.push(`/login?next=${next}`);
        return;
      }
      setError({ message: notifyError(err, "Couldn’t accept the deal. Try again."), reminder: isReminder(err) });
      setAccepting(false);
    }
  }

  return (
    <main className="brand-theme flex min-h-svh flex-col items-center justify-center bg-bg text-fg px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-6 flex justify-center"><Brand /></div>
        <div className="rounded-2xl border border-border bg-surface p-6 shadow-sm">
          {status === "loading" ? (
            <p className="py-10 text-center text-fg-muted" role="status">Loading…</p>
          ) : status === "notfound" ? (
            <Message title="Deal not found">This link is invalid or has been removed.</Message>
          ) : status === "error" || !deal ? (
            <Message title="Couldn’t load this deal">Check your connection, then refresh the page.</Message>
          ) : !deal.open ? (
            <Message title="This deal is no longer open">
              It already has a seller, or it was cancelled.{" "}
              <Link href={`/dashboard/transactions/${deal.transactionId}`} className="font-semibold text-fg underline">
                Open it if it’s yours
              </Link>
            </Message>
          ) : (
            <>
              <p className="text-sm text-fg-muted">
                <span className="font-semibold text-fg">{deal.buyerName}</span> wants to buy from you
              </p>
              <h1 className="mt-1 break-words font-display text-xl font-bold">{deal.title}</h1>
              {deal.description && <p className="mt-2 whitespace-pre-line break-words text-sm text-fg-muted">{deal.description}</p>}

              <div className="mt-4 rounded-xl bg-surface-muted p-4 text-center">
                <p className="text-xs text-fg-muted">You receive</p>
                <p className="font-display text-3xl font-bold tabular-nums">{displayAmount(deal.sellerPayoutMinor, deal.currency)}</p>
                {deal.sellerFeeMinor !== "0" && (
                  <p className="mt-1 text-xs text-fg-muted">
                    {displayAmount(deal.amountMinor, deal.currency)} minus {displayAmount(deal.sellerFeeMinor, deal.currency)} escrow fee
                  </p>
                )}
                <p className="mt-1 font-mono text-xs text-fg-muted">{deal.reference}</p>
              </div>

              <dl className="mt-4 space-y-3 text-sm">
                {deal.deliveryDeadline && (
                  <Term label="Deliver by">{new Date(deal.deliveryDeadline).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}</Term>
                )}
                <Term label="Buyer’s inspection period">{inspection(deal.inspectionPeriodHours)}</Term>
                {deal.releaseConditions && <Term label="Release conditions">{deal.releaseConditions}</Term>}
                {deal.milestones.length > 0 && (
                  <Term label="Paid in stages">
                    <ul className="space-y-1">
                      {deal.milestones.map((m) => (
                        <li key={m.id} className="flex justify-between gap-3">
                          <span className="min-w-0 break-words">{m.title}</span>
                          <span className="tabular-nums">{displayAmount(m.amountMinor, deal.currency)}</span>
                        </li>
                      ))}
                    </ul>
                  </Term>
                )}
                {deal.requirements.length > 0 && (
                  <Term label="What the buyer needs">
                    <ul className="list-disc space-y-1 pl-4">
                      {deal.requirements.map((r) => (
                        <li key={r.id} className="break-words">
                          {r.title}
                          {r.detail && <span className="block text-fg-muted">{r.detail}</span>}
                        </li>
                      ))}
                    </ul>
                  </Term>
                )}
              </dl>

              {error && <RequestAlert {...error} className="mt-5" />}
              {authed ? (
                <Button className="mt-5 w-full" onClick={accept} disabled={accepting}>
                  {accepting ? "Accepting…" : "Accept deal"}
                </Button>
              ) : (
                <div className="mt-5 space-y-2">
                  <Button asChild className="w-full"><Link href={`/register?next=${next}`}>Create an account to accept</Link></Button>
                  <Button asChild variant="outline" className="w-full"><Link href={`/login?next=${next}`}>Log in to accept</Link></Button>
                </div>
              )}
              {deal.restricted && (
                <p className="mt-3 text-center text-xs text-fg-muted">Use the email address this deal was sent to.</p>
              )}
              <p className="mt-4 text-center text-xs text-fg-muted">
                Don’t deliver anything until the deal shows as paid. The money is then held in escrow until the buyer confirms delivery.
              </p>
            </>
          )}
        </div>
      </div>
    </main>
  );
}

function inspection(hours: number): string {
  const [n, unit] = hours % 24 === 0 ? [hours / 24, "day"] : [hours, "hour"];
  return `${n} ${unit}${n === 1 ? "" : "s"}`;
}

function Message({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="py-6 text-center">
      <h1 className="font-display text-xl font-bold">{title}</h1>
      <p className="mt-2 text-sm text-fg-muted">{children}</p>
    </div>
  );
}

function Term({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-fg-muted">{label}</dt>
      <dd className="mt-0.5 whitespace-pre-line break-words">{children}</dd>
    </div>
  );
}
