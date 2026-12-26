"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { authedFetch, getAccessToken } from "@/lib/auth-store";
import { Button } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { StateBadge, stateLabel } from "@/components/dashboard/state-badge";
import { displayAmount } from "@/components/dashboard/transactions";
import { DeliverySection } from "@/components/dashboard/delivery-section";
import { DisputeEvidence } from "@/components/dashboard/dispute-evidence";
import { notifyError, notifySuccess } from "@/lib/notify";
import { useIdempotencyKey } from "@/lib/idempotency";
import { EscrowShareCard } from "@/components/dashboard/escrow-share-card";

interface StateChange {
  id: string;
  fromState: string | null;
  toState: string;
  reason: string | null;
  createdAt: string;
}
interface Milestone {
  id: string;
  order: number;
  title: string;
  amountMinor: string;
  status: "PENDING" | "DELIVERED" | "APPROVED" | "RELEASED" | "CANCELLED";
}
interface DealImage {
  id: string;
  fileName: string;
  dataUrl: string;
}
interface Requirement {
  id: string;
  order: number;
  title: string;
  detail: string | null;
  status: "PENDING" | "MET" | "DECLINED";
}
interface ChatPreview {
  id: string;
  body: string;
  authorName: string;
  mine: boolean;
  createdAt: string;
}
interface TxDetail {
  id: string;
  reference: string;
  state: string;
  viewerRole?: "BUYER" | "SELLER";
  agreement: {
    id: string;
    title: string;
    description: string;
    category: string;
    amountMinor: string;
    currency: string;
    feePayer: string;
    sellerId?: string | null;
    createdById?: string;
    payoutType: "SINGLE" | "MILESTONES";
    milestones: Milestone[];
    requirements: Requirement[];
  };
  stateHistory: StateChange[];
  fees?: {
    platformFeeMinor: string;
    buyerFeeMinor: string;
    sellerFeeMinor: string;
    buyerTotalMinor: string;
    sellerPayoutMinor: string;
  };
}

const requirementTone: Record<Requirement["status"], string> = {
  PENDING: "bg-surface-muted text-fg-muted",
  MET: "bg-success/15 text-success",
  DECLINED: "bg-danger/15 text-danger",
};
const requirementLabel: Record<Requirement["status"], string> = {
  PENDING: "Pending",
  MET: "Met",
  DECLINED: "Can't do",
};
const CLOSED_STATES = [
  "RELEASE_PENDING", "RELEASE_PROCESSING", "COMPLETED",
  "REFUND_PENDING", "REFUND_PROCESSING", "REFUNDED", "CANCELLED", "EXPIRED",
];
const PRE_FUNDING_STATES = ["DRAFT", "PENDING_COUNTERPARTY_ACCEPTANCE", "AWAITING_PAYMENT"];

// Plain-language status for states where the next step is someone else's.
const STATE_NOTES: Record<string, string> = {
  DISPUTED: "A dispute is open. Payment is on hold until the dispute team decides.",
  REFUND_PENDING: "A refund to the buyer is awaiting final approval.",
  COMPLETED: "This escrow is complete. The seller has been paid.",
  REFUNDED: "This escrow was refunded to the buyer.",
  CANCELLED: "This escrow was cancelled before payment.",
  EXPIRED: "This escrow expired because it wasn’t paid in time.",
};

// Release notes depend on who is looking: the seller cares about their payout,
// the buyer about what happens to the money they confirmed.
const RELEASE_NOTES: Record<"BUYER" | "SELLER", string> = {
  SELLER: "Buyer confirmed. Your payout is being processed and will reach your wallet shortly.",
  BUYER: "You confirmed delivery. The seller’s payout is being processed.",
};

function stateNote(state: string, role: "BUYER" | "SELLER" | undefined): string | undefined {
  if (state === "RELEASE_PENDING" || state === "RELEASE_PROCESSING") {
    return role ? RELEASE_NOTES[role] : "The buyer confirmed. The seller’s payout is being processed.";
  }
  return STATE_NOTES[state];
}

const MILESTONE_ACTIVE = ["FUNDED", "IN_PROGRESS", "DELIVERED", "INSPECTION"];

const milestoneTone: Record<Milestone["status"], string> = {
  PENDING: "bg-surface-muted text-fg-muted",
  DELIVERED: "bg-amber-100 text-amber-900",
  APPROVED: "bg-amber-100 text-amber-900",
  RELEASED: "bg-emerald-100 text-emerald-900",
  CANCELLED: "bg-surface-muted text-fg-muted",
};
const milestoneLabel: Record<Milestone["status"], string> = {
  PENDING: "Not delivered",
  DELIVERED: "Awaiting approval",
  APPROVED: "Payout processing",
  RELEASED: "Paid",
  CANCELLED: "Cancelled",
};
const FEE_PAYER_LABEL: Record<string, string> = { BUYER: "paid by buyer", SELLER: "paid by seller", SPLIT: "split 50/50" };

export default function TransactionDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [tx, setTx] = React.useState<TxDetail | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const payIdem = useIdempotencyKey();
  const [lastMessage, setLastMessage] = React.useState<ChatPreview | null>(null);
  const [images, setImages] = React.useState<DealImage[]>([]);
  const [zoomed, setZoomed] = React.useState<DealImage | null>(null);
  const [dispute, setDispute] = React.useState<{ id: string; status: string } | null>(null);

  const load = React.useCallback(async () => {
    const data = await authedFetch<TxDetail>(`/transactions/${params.id}`);
    setTx(data);
  }, [params.id]);

  React.useEffect(() => {
    if (!getAccessToken()) {
      router.replace(`/login?next=${encodeURIComponent(`/dashboard/transactions/${params.id}`)}`);
      return;
    }
    load()
      .catch(() => setNotice("Could not load this transaction."))
      .finally(() => setLoading(false));
    authedFetch<{ messages: ChatPreview[] }>(`/transactions/${params.id}/messages`)
      .then((d) => setLastMessage(d.messages.at(-1) ?? null))
      .catch(() => { /* chat preview is best-effort */ });
  }, [load, router, params.id]);

  const accept = async () => {
    if (!tx) return;
    setBusy(true);
    setNotice(null);
    try {
      await authedFetch(`/agreements/${tx.agreement.id}/accept`, { method: "POST" });
      notifySuccess("Terms accepted");
      await load();
    } catch (err) {
      notifyError(err, "Couldn’t accept the terms. Try again.");
    } finally {
      setBusy(false);
    }
  };

  // Supporting images load separately (they're the heavy part of the deal).
  const agreementId = tx?.agreement.id;
  React.useEffect(() => {
    if (!agreementId) return;
    authedFetch<DealImage[]>(`/agreements/${agreementId}/images`)
      .then(setImages)
      .catch(() => { /* images are best-effort */ });
  }, [agreementId]);

  // The latest dispute on this deal, for its evidence section.
  const txState = tx?.state;
  React.useEffect(() => {
    if (!txState) return;
    authedFetch<{ id: string; status: string; transactionId: string }[]>("/disputes")
      .then((list) => setDispute(list.find((d) => d.transactionId === params.id) ?? null))
      .catch(() => { /* best-effort */ });
  }, [txState, params.id]);

  const advanceMilestone = async (m: Milestone) => {
    if (m.status === "DELIVERED") {
      const ok = window.confirm(`Approve "${m.title}"? Its share of the payment will be paid out to the seller. This can’t be undone.`);
      if (!ok) return;
    }
    const id = m.id;
    setBusy(true);
    setNotice(null);
    try {
      await authedFetch(`/milestones/${id}/advance`, { method: "POST" });
      notifySuccess(m.status === "DELIVERED" ? "Milestone approved" : "Milestone marked delivered",
        m.status === "DELIVERED" ? { description: "The seller’s payout for this stage is being processed." } : {});
      await load();
    } catch (err) {
      notifyError(err, "Couldn’t update the milestone. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const setRequirement = async (requirementId: string, status: Requirement["status"]) => {
    if (!tx) return;
    setBusy(true);
    setNotice(null);
    try {
      await authedFetch(`/agreements/${tx.agreement.id}/requirements/${requirementId}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      notifySuccess("Requirement updated");
      await load();
    } catch (err) {
      notifyError(err, "Couldn’t update the requirement. Try again.");
    } finally {
      setBusy(false);
    }
  };

  // The buyer pays from their wallet (the same flow as the payment link).
  const fund = async () => {
    if (!tx) return;
    setBusy(true);
    setNotice(null);
    try {
      await authedFetch(`/pay/${encodeURIComponent(tx.reference)}`, {
        method: "POST",
        headers: payIdem.headers(tx.reference),
      });
      payIdem.reset();
      notifySuccess("Payment complete", { description: "Your money is held safely in escrow." });
      await load();
    } catch (err) {
      notifyError(err, "Couldn’t complete the payment. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const cancel = async () => {
    if (!tx) return;
    const funded = !PRE_FUNDING_STATES.includes(tx.state);
    const question = funded
      ? "Cancel this escrow and refund the buyer in full? This can’t be undone."
      : "Cancel this escrow? This can’t be undone.";
    if (!window.confirm(question)) return;
    setBusy(true);
    setNotice(null);
    try {
      await authedFetch(`/transactions/${tx.id}/cancel`, { method: "POST" });
      notifySuccess(
        funded ? "Refund requested" : "Escrow cancelled",
        funded ? { description: "The buyer is refunded once an admin approves it." } : {},
      );
      await load();
    } catch (err) {
      notifyError(err, "Couldn’t cancel the escrow. Try again.");
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <Container className="py-20">
        <div className="h-8 w-56 animate-pulse rounded bg-surface-muted" />
      </Container>
    );
  }

  if (!tx) {
    return (
      <Container className="py-20">
        <p className="text-fg-muted">{notice ?? "Transaction not found."}</p>
        <Button asChild variant="outline" className="mt-4">
          <Link href="/dashboard/transactions">Back to transaction history</Link>
        </Button>
      </Container>
    );
  }

  const amount = displayAmount(tx.agreement.amountMinor, tx.agreement.currency);
  const isSeller = tx.viewerRole === "SELLER";
  const createdBySeller = Boolean(tx.agreement.sellerId) && tx.agreement.createdById === tx.agreement.sellerId;
  const pendingAcceptance = tx.state === "PENDING_COUNTERPARTY_ACCEPTANCE";
  // The payment link works once the seller has agreed; a seller agrees by creating the deal.
  const noSeller = tx.state === "DRAFT" && !tx.agreement.sellerId;
  const canPayByLink =
    (tx.state === "DRAFT" && !noSeller) || tx.state === "AWAITING_PAYMENT" || (pendingAcceptance && createdBySeller);
  const dealClosed = CLOSED_STATES.includes(tx.state);
  const requirements = tx.agreement.requirements ?? [];
  const requirementsMet = requirements.filter((r) => r.status === "MET").length;

  return (
    <Container className="workspace-content max-w-4xl">
      <Link href="/dashboard/transactions" className="workspace-text-link">
        Back to transaction history
      </Link>

      <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="break-words font-display text-3xl font-bold tracking-tight sm:text-4xl">{tx.agreement.title}</h1>
          <p className="mt-1 text-sm text-fg-muted">{tx.reference}</p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href={`/dashboard/transactions/${tx.id}/chat`}
            className="inline-flex items-center gap-1.5 rounded-full bg-black px-3.5 py-2 text-sm font-semibold text-primary transition active:scale-95"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M21 12a8 8 0 0 1-11.8 7L3 21l2-5.2A8 8 0 1 1 21 12z" />
            </svg>
            Message
          </Link>
          <StateBadge state={tx.state} />
        </div>
      </div>

      {/* Before payment, whoever is waiting on the other party gets a link to share. */}
      {isSeller && canPayByLink && (
        <div className="mt-6"><EscrowShareCard reference={tx.reference} canInvite={tx.state === "DRAFT"} /></div>
      )}
      {!isSeller && pendingAcceptance && !createdBySeller && (
        <div className="mt-6"><EscrowShareCard reference={tx.reference} sellerPath={`/dashboard/transactions/${tx.id}`} canInvite={false} /></div>
      )}
      {!isSeller && noSeller && (
        <div className="mt-6"><EscrowShareCard reference={tx.reference} sellerPath={`/deal/${tx.reference}`} /></div>
      )}

      {/* One summary card instead of a grid of fee tiles: reads top to bottom
          as the money flows, and stays short on phones. */}
      <section aria-label="Payment summary" className="mt-6 rounded-2xl border border-border bg-surface p-5">
        <dl className="space-y-2.5 text-sm">
          <SummaryRow label="Amount" value={amount} />
          {tx.fees && (
            <>
              <SummaryRow
                label={`Platform fee (${FEE_PAYER_LABEL[tx.agreement.feePayer] ?? tx.agreement.feePayer.toLowerCase()})`}
                value={displayAmount(tx.fees.platformFeeMinor, tx.agreement.currency)}
                muted
              />
              <SummaryRow label="Buyer pays" value={displayAmount(tx.fees.buyerTotalMinor, tx.agreement.currency)} />
              <div className="border-t border-border pt-2.5">
                <SummaryRow label="Seller receives" value={displayAmount(tx.fees.sellerPayoutMinor, tx.agreement.currency)} strong />
              </div>
            </>
          )}
        </dl>
        <p className="mt-3 text-xs text-fg-muted">Category: {tx.agreement.category}</p>
      </section>

      {stateNote(tx.state, tx.viewerRole) && (
        <p role="status" className="mt-4 rounded-md border border-border bg-surface px-3 py-2.5 text-sm text-fg-muted">
          {stateNote(tx.state, tx.viewerRole)}
        </p>
      )}

      <ProgressTracker state={tx.state} />

      {/* Deal chat preview */}
      <Link
        href={`/dashboard/transactions/${tx.id}/chat`}
        className="mt-6 flex items-center gap-3 rounded-2xl border border-border bg-surface p-4 transition hover:border-fg"
      >
        <span className="grid size-11 flex-none place-items-center rounded-2xl bg-black text-primary">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M21 12a8 8 0 0 1-11.8 7L3 21l2-5.2A8 8 0 1 1 21 12z" />
          </svg>
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center justify-between gap-2">
            <span className="text-sm font-semibold">Deal chat</span>
            {lastMessage && (
              <span className="flex-none text-xs text-fg-muted">
                {new Date(lastMessage.createdAt).toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}
              </span>
            )}
          </span>
          {lastMessage ? (
            <span className="mt-0.5 block truncate text-sm text-fg-muted">
              <span className="font-medium text-fg">{lastMessage.mine ? "You" : lastMessage.authorName}:</span> {lastMessage.body}
            </span>
          ) : (
            <span className="mt-0.5 block text-sm text-fg-muted">No messages yet — start the conversation.</span>
          )}
        </span>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="flex-none text-fg-muted">
          <path d="M9 18l6-6-6-6" />
        </svg>
      </Link>

      <div className="mt-6 rounded-lg border border-border bg-surface p-5">
        <h2 className="text-sm font-semibold">Description</h2>
        <p className="mt-2 text-sm text-fg-muted">{tx.agreement.description || "No description."}</p>
        {images.length > 0 && (
          <>
            <h3 className="mt-4 text-sm font-semibold">Photos</h3>
            <div className="mt-2 flex flex-wrap gap-2">
              {images.map((img) => (
                <button key={img.id} type="button" onClick={() => setZoomed(img)} aria-label={`View ${img.fileName}`}
                  className="overflow-hidden rounded-lg border border-border transition hover:border-fg">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={img.dataUrl} alt={img.fileName} className="size-20 object-cover sm:size-24" />
                </button>
              ))}
            </div>
          </>
        )}
      </div>

      {zoomed && (
        <div role="dialog" aria-modal="true" aria-label={zoomed.fileName} onClick={() => setZoomed(null)}
          className="fixed inset-0 z-50 grid place-items-center bg-black/80 p-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={zoomed.dataUrl} alt={zoomed.fileName} className="max-h-full max-w-full rounded-lg" />
        </div>
      )}

      {requirements.length > 0 && (
        <section className="mt-6 rounded-lg border border-border bg-surface p-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-lg font-bold">Requirements</h2>
            <span className="tabular-nums text-sm text-fg-muted">{requirementsMet}/{requirements.length} met</span>
          </div>
          <p className="mt-1 text-sm text-fg-muted">
            {isSeller
              ? "What the buyer needs. Mark each one as you deliver it."
              : "What you asked for. The seller marks each as they deliver."}
          </p>
          <ul className="mt-4 space-y-2.5">
            {requirements.map((r) => (
              <li key={r.id} className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-border bg-bg p-3.5">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{r.title}</p>
                  {r.detail && <p className="mt-0.5 text-sm text-fg-muted">{r.detail}</p>}
                </div>
                <div className="flex flex-none items-center gap-2">
                  {isSeller && !dealClosed ? (
                    <>
                      <button
                        type="button"
                        disabled={busy}
                        aria-pressed={r.status === "MET"}
                        onClick={() => setRequirement(r.id, r.status === "MET" ? "PENDING" : "MET")}
                        className={`rounded-full px-3 py-1.5 text-xs font-semibold transition disabled:opacity-60 ${
                          r.status === "MET" ? "bg-success text-white" : "border border-border text-fg hover:bg-surface-muted"
                        }`}
                      >
                        Met
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        aria-pressed={r.status === "DECLINED"}
                        onClick={() => setRequirement(r.id, r.status === "DECLINED" ? "PENDING" : "DECLINED")}
                        className={`rounded-full px-3 py-1.5 text-xs font-semibold transition disabled:opacity-60 ${
                          r.status === "DECLINED" ? "bg-danger text-white" : "border border-border text-fg hover:bg-surface-muted"
                        }`}
                      >
                        Can&apos;t do
                      </button>
                    </>
                  ) : (
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${requirementTone[r.status]}`}>
                      {requirementLabel[r.status]}
                    </span>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {notice && (
        <div role="status" className="mt-6 rounded-md border border-warning/30 bg-warning/10 px-3 py-2.5 text-sm text-fg-muted">
          {notice}
        </div>
      )}

      <div className="mt-6 flex flex-wrap gap-3">
        {tx.state === "PENDING_COUNTERPARTY_ACCEPTANCE" && (
          <Button onClick={accept} disabled={busy}>
            {busy ? "Working…" : "Accept terms"}
          </Button>
        )}
        {tx.state === "AWAITING_PAYMENT" && !isSeller && (
          <Button onClick={fund} disabled={busy}>
            {busy ? "Working…" : `Pay ${tx.fees ? displayAmount(tx.fees.buyerTotalMinor, tx.agreement.currency) : amount} from wallet`}
          </Button>
        )}
        {(PRE_FUNDING_STATES.includes(tx.state) || (isSeller && (tx.state === "FUNDED" || tx.state === "IN_PROGRESS"))) && (
          <Button variant="outline" onClick={cancel} disabled={busy}>
            {PRE_FUNDING_STATES.includes(tx.state) ? "Cancel escrow" : "Cancel and refund buyer"}
          </Button>
        )}
      </div>

      {tx.agreement.payoutType === "MILESTONES" && tx.agreement.milestones.length > 0 && (
        <section className="mt-8">
          <h2 className="font-display text-xl font-bold">Milestones</h2>
          <p className="mt-1 text-sm text-fg-muted">
            {isSeller
              ? "Mark each stage delivered. When the buyer approves it, that stage’s payment (minus its share of the fee) is paid to your wallet."
              : "The seller marks each stage delivered. When you approve a stage, its share of the payment is paid out to the seller."}
          </p>
          <ol className="mt-4 space-y-3">
            {tx.agreement.milestones.map((m, i) => (
              <li key={m.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-surface p-4">
                <div className="min-w-0">
                  <p className="font-semibold">{i + 1}. {m.title}</p>
                  <p className="text-sm tabular-nums text-fg-muted">{displayAmount(m.amountMinor, tx.agreement.currency)}</p>
                </div>
                <div className="flex items-center gap-3">
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${milestoneTone[m.status]}`}>{milestoneLabel[m.status]}</span>
                  {m.status === "PENDING" && isSeller && MILESTONE_ACTIVE.includes(tx.state) && (
                    <Button size="sm" variant="outline" onClick={() => advanceMilestone(m)} disabled={busy}>Mark delivered</Button>
                  )}
                  {m.status === "DELIVERED" && !isSeller && MILESTONE_ACTIVE.includes(tx.state) && (
                    <Button size="sm" onClick={() => advanceMilestone(m)} disabled={busy}>Approve and pay</Button>
                  )}
                </div>
              </li>
            ))}
          </ol>
        </section>
      )}

      {dispute && (
        <section className="mt-8 rounded-lg border border-border bg-surface p-5">
          <h2 className="font-display text-lg font-bold">Dispute evidence</h2>
          <p className="mt-1 text-sm text-fg-muted">
            {["OPEN", "IN_REVIEW", "APPEALED"].includes(dispute.status)
              ? "Photos, chat screenshots and receipts help the dispute team decide. Both sides can see what’s added."
              : "Files shared during the dispute."}
          </p>
          <div className="mt-4">
            <DisputeEvidence disputeId={dispute.id} canAdd={["OPEN", "IN_REVIEW", "APPEALED"].includes(dispute.status)} />
          </div>
        </section>
      )}

      <DeliverySection transactionId={tx.id} onChanged={() => { void load(); }} />

      <h2 className="mt-10 font-display text-xl font-bold">Activity history</h2>
      <ol className="mt-4 space-y-4 border-l border-border pl-5">
        {tx.stateHistory.map((h) => (
          <li key={h.id} className="relative">
            <span aria-hidden="true" className="absolute -left-[22px] top-1 h-3 w-3 rounded-full border-2 border-primary bg-bg" />
            <p className="text-sm font-medium">
              {h.fromState ? `${stateLabel(h.fromState)} → ` : ""}
              {stateLabel(h.toState)}
            </p>
            {h.reason && <p className="text-sm text-fg-muted">{h.reason}</p>}
            <p className="mt-0.5 text-xs text-fg-muted">
              {new Date(h.createdAt).toLocaleString()}
            </p>
          </li>
        ))}
      </ol>
    </Container>
  );
}

// Canonical escrow lifecycle shown as the Tracker timeline (app mockup).
const TRACKER_STEPS = ["Paid into escrow", "Funds locked", "Seller shipped", "Confirm delivery", "Payment released"];

// How far the current transaction state has advanced through the 5 stages above
// (returns the index of the *active* stage; 5 means every stage is complete).
function trackerStage(state: string): number {
  switch (state) {
    case "DRAFT":
    case "PENDING_COUNTERPARTY_ACCEPTANCE":
    case "AWAITING_PAYMENT":
    case "PAYMENT_PROCESSING":
      return 0;
    case "FUNDED":
      return 1;
    case "IN_PROGRESS":
      return 2;
    case "DELIVERED":
    case "INSPECTION":
      return 3;
    case "RELEASE_PENDING":
    case "RELEASE_PROCESSING":
      return 4;
    case "COMPLETED":
      return 5;
    default:
      return 1;
  }
}

function ProgressTracker({ state }: { state: string }) {
  const disputed = state === "DISPUTED";
  const stage = trackerStage(state);
  const doneCount = Math.min(stage, TRACKER_STEPS.length);

  return (
    <section className="workspace-panel mt-6">
      <div className="workspace-panel-body">
        <div className="mb-5 flex items-center justify-between gap-3">
          <h2 className="font-display text-lg font-bold">Progress</h2>
          {disputed && (
            <span className="rounded-full bg-warning/15 px-2.5 py-1 text-xs font-semibold text-warning">In dispute</span>
          )}
        </div>
        <div className="relative">
          <div aria-hidden className="absolute left-[15px] top-4 bottom-4 w-0.5 rounded bg-surface-muted" />
          <div
            aria-hidden
            className="absolute left-[15px] top-4 w-0.5 rounded bg-fg transition-[height] duration-700"
            style={{ height: `${doneCount * 64}px` }}
          />
          {TRACKER_STEPS.map((title, i) => {
            const done = i < stage;
            const active = i === stage && stage < TRACKER_STEPS.length && !disputed;
            const released = done && i === TRACKER_STEPS.length - 1;
            const dot = active || released
              ? "bg-primary text-black"
              : done
                ? "bg-black text-primary"
                : "bg-surface-muted text-fg-muted";
            return (
              <div key={title} className="relative flex min-h-16 items-start gap-4">
                <div className="relative size-8 flex-none">
                  {active && <span aria-hidden className="tracker-ping absolute inset-0 rounded-full bg-primary" />}
                  <span className={`relative grid size-8 place-items-center rounded-full text-[13px] font-bold ${dot}`}>
                    {done ? "✓" : String(i + 1)}
                  </span>
                </div>
                <div className="pt-1">
                  <div className={`text-base ${active || done ? "font-semibold text-fg" : "font-medium text-fg-muted"}`}>{title}</div>
                  <div className="mt-0.5 text-sm text-fg-muted">
                    {done ? "Completed" : active ? "In progress" : "Pending"}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function SummaryRow({ label, value, muted = false, strong = false }: { label: string; value: string; muted?: boolean; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <dt className="text-fg-muted">{label}</dt>
      <dd className={`tabular-nums ${strong ? "font-display text-lg font-bold" : muted ? "text-fg-muted" : "font-semibold"}`}>{value}</dd>
    </div>
  );
}
