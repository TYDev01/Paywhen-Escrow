"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { confirmAction } from "@/lib/confirm";
import { authedFetch, getAccessToken } from "@/lib/auth-store";
import { Button } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { StateBadge, stateLabel } from "@/components/dashboard/state-badge";
import { displayAmount } from "@/components/dashboard/transactions";
import { DealCard, dealCardClass } from "@/components/dashboard/deal-card";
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
// Deals that ended without a payout have no progress left to show.
const STOPPED_STATES = ["REFUND_PENDING", "REFUND_PROCESSING", "REFUNDED", "CANCELLED", "EXPIRED"];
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
    if (!(await confirmAction({
      title: "Accept these terms?",
      body: `You agree to “${tx.agreement.title}” for ${displayAmount(tx.agreement.amountMinor, tx.agreement.currency)}.`,
    }))) return;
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
      const ok = await confirmAction({
        title: `Approve “${m.title}”?`,
        body: `${displayAmount(m.amountMinor, tx?.agreement.currency ?? "NGN")} is this stage’s share. It will be paid out to the seller, and this can’t be undone.`,
      });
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
    if (!(await confirmAction({
      title: "Pay into escrow?",
      body: `${displayAmount(tx.fees?.buyerTotalMinor ?? tx.agreement.amountMinor, tx.agreement.currency)} will leave your wallet and be held safely until you confirm delivery.`,
    }))) return;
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
    if (!(await confirmAction({
      title: "Cancel this escrow?",
      body: funded ? "The buyer is refunded in full. This can’t be undone." : "This can’t be undone.",
      danger: true,
    }))) return;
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
  const note = stateNote(tx.state, tx.viewerRole);
  const canCancel =
    PRE_FUNDING_STATES.includes(tx.state) || (isSeller && (tx.state === "FUNDED" || tx.state === "IN_PROGRESS"));
  const requirements = tx.agreement.requirements ?? [];
  const requirementsMet = requirements.filter((r) => r.status === "MET").length;

  return (
    <Container className="workspace-content">
      <div className="mx-auto max-w-6xl space-y-5">
        <Link href="/dashboard/transactions" className="workspace-text-link">
          Back to transaction history
        </Link>

        {/* What the deal is, where it stands, and what to do next. */}
        <header className={`${dealCardClass} overflow-hidden`}>
          <div className="flex flex-wrap items-start justify-between gap-4 p-5 sm:p-6">
            <div className="min-w-0">
              <h1 className="break-words font-display text-2xl font-bold tracking-tight sm:text-3xl">{tx.agreement.title}</h1>
              <p className="mt-1 text-sm text-fg-muted">{tx.reference}</p>
            </div>
            <StateBadge state={tx.state} />
          </div>
          {!STOPPED_STATES.includes(tx.state) && <ProgressTracker state={tx.state} />}
          {(note || notice || canCancel) && (
            <div className="space-y-4 border-t border-border p-5 sm:px-6">
              {note && <p role="status" className="text-sm text-fg-muted">{note}</p>}
              {notice && (
                <div role="status" className="rounded-md border border-warning/30 bg-warning/10 px-3 py-2.5 text-sm text-fg-muted">
                  {notice}
                </div>
              )}
              {canCancel && (
                <div className="flex flex-wrap gap-3">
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
                  {canCancel && (
                    <Button variant="outline" onClick={cancel} disabled={busy}>
                      {PRE_FUNDING_STATES.includes(tx.state) ? "Cancel escrow" : "Cancel and refund buyer"}
                    </Button>
                  )}
                </div>
              )}
            </div>
          )}
        </header>

        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_20rem]">
          <aside className="grid min-w-0 items-start gap-5 md:grid-cols-2 xl:col-start-2 xl:row-start-1 xl:grid-cols-1">
            <DealCard title="Payment">
              <div className="mt-4">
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
              </div>
            </DealCard>
            {/* Deal chat preview */}
            <Link
              href={`/dashboard/transactions/${tx.id}/chat`}
              className={`${dealCardClass} flex items-center gap-3 p-4 transition hover:border-fg`}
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
          </aside>

          <div className="min-w-0 space-y-5 xl:col-start-1 xl:row-start-1">
            {/* Before payment, whoever is waiting on the other party gets a link to share. */}
            {isSeller && canPayByLink && (
              <EscrowShareCard reference={tx.reference} canInvite={tx.state === "DRAFT"} />
            )}
            {!isSeller && pendingAcceptance && !createdBySeller && (
              <EscrowShareCard reference={tx.reference} sellerPath={`/dashboard/transactions/${tx.id}`} canInvite={false} />
            )}
            {!isSeller && noSeller && (
              <EscrowShareCard reference={tx.reference} sellerPath={`/deal/${tx.reference}`} />
            )}

            <DealCard title="Details" meta={<span className="text-sm text-fg-muted">{tx.agreement.category}</span>}>
              <p className="mt-2 whitespace-pre-line break-words text-sm text-fg-muted">{tx.agreement.description || "No description."}</p>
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
            </DealCard>

            {requirements.length > 0 && (
              <DealCard
                title="Requirements"
                meta={<span className="tabular-nums text-sm text-fg-muted">{requirementsMet}/{requirements.length} met</span>}
              >
                <p className="mt-1 text-sm text-fg-muted">
                  {isSeller
                    ? "What the buyer needs. Mark each one as you deliver it."
                    : "What you asked for. The seller marks each as they deliver."}
                </p>
                <ul className="mt-4 divide-y divide-border">
                  {requirements.map((r) => (
                    <li key={r.id} className="flex flex-wrap items-start justify-between gap-3 py-3.5 first:pt-0 last:pb-0">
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
              </DealCard>
            )}

            {tx.agreement.payoutType === "MILESTONES" && tx.agreement.milestones.length > 0 && (
              <DealCard title="Milestones">
                <p className="mt-1 text-sm text-fg-muted">
                  {isSeller
                    ? "Mark each stage delivered. When the buyer approves it, that stage’s payment (minus its share of the fee) is paid to your wallet."
                    : "The seller marks each stage delivered. When you approve a stage, its share of the payment is paid out to the seller."}
                </p>
                <ol className="mt-4 divide-y divide-border">
                  {tx.agreement.milestones.map((m, i) => (
                    <li key={m.id} className="flex flex-wrap items-center justify-between gap-3 py-3.5 first:pt-0 last:pb-0">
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
              </DealCard>
            )}

            <DeliverySection transactionId={tx.id} onChanged={() => { void load(); }} />

            {dispute && (
              <DealCard title="Dispute evidence">
                <p className="mt-1 text-sm text-fg-muted">
                  {["OPEN", "IN_REVIEW", "APPEALED"].includes(dispute.status)
                    ? "Photos, chat screenshots and receipts help the dispute team decide. Both sides can see what’s added."
                    : "Files shared during the dispute."}
                </p>
                <div className="mt-4">
                  <DisputeEvidence disputeId={dispute.id} canAdd={["OPEN", "IN_REVIEW", "APPEALED"].includes(dispute.status)} />
                </div>
              </DealCard>
            )}

            {/* The full log is rarely needed, so it stays folded. */}
            <details className={`${dealCardClass} group`}>
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-[1.25rem] p-5 sm:px-6 [&::-webkit-details-marker]:hidden">
                <h2 className="font-display text-lg font-bold">Activity history</h2>
                <span className="flex items-center gap-2 text-sm text-fg-muted">
                  {tx.stateHistory.length} {tx.stateHistory.length === 1 ? "update" : "updates"}
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="transition-transform group-open:rotate-180">
                    <path d="M6 9l6 6 6-6" />
                  </svg>
                </span>
              </summary>
              <ol className="mx-5 mb-5 space-y-4 border-l sm:mx-6 sm:mb-6 border-border pl-5">
                {tx.stateHistory.map((h) => (
                  <li key={h.id} className="relative">
                    <span aria-hidden="true" className="absolute -left-[22px] top-1 h-3 w-3 rounded-full border-2 border-primary bg-surface" />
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
            </details>
          </div>
        </div>

        {zoomed && (
          <div role="dialog" aria-modal="true" aria-label={zoomed.fileName} onClick={() => setZoomed(null)}
            className="fixed inset-0 z-50 grid place-items-center bg-black/80 p-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={zoomed.dataUrl} alt={zoomed.fileName} className="max-h-full max-w-full rounded-lg" />
          </div>
        )}
      </div>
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
  const total = TRACKER_STEPS.length;

  return (
    <section aria-label="Progress" className="px-5 pb-5 sm:px-6 sm:pb-6">
      {/* Phones show the current step by name; wider screens label every step. */}
      <p className="mb-3 text-sm font-semibold sm:hidden" aria-hidden="true">
        {stage >= total ? "All steps complete" : `${disputed ? "On hold" : `Step ${stage + 1} of ${total}`}: ${TRACKER_STEPS[stage]}`}
      </p>
      <ol className="flex">
        {TRACKER_STEPS.map((title, i) => {
          const done = i < stage;
          const active = i === stage && !disputed;
          const released = done && i === total - 1;
          const dot = active || released
            ? "bg-primary text-black"
            : done
              ? "bg-black text-primary dark:ring-1 dark:ring-border"
              : "bg-surface-muted text-fg-muted";
          return (
            <li key={title} aria-current={active ? "step" : undefined} className="relative flex-1 last:flex-none sm:last:flex-1">
              {i < total - 1 && (
                <span aria-hidden="true" className={`absolute left-8 right-0 top-[15px] h-0.5 ${done ? "bg-fg" : "bg-surface-muted"}`} />
              )}
              <span className="relative block size-8">
                {active && <span aria-hidden="true" className="tracker-ping absolute inset-0 rounded-full bg-primary" />}
                <span aria-hidden="true" className={`relative grid size-8 place-items-center rounded-full text-[13px] font-bold ${dot}`}>
                  {done ? "✓" : i + 1}
                </span>
              </span>
              <span className="sr-only pr-3 sm:not-sr-only sm:mt-2 sm:block">
                <span className={`block text-sm ${active || done ? "font-semibold text-fg" : "font-medium text-fg-muted"}`}>{title}</span>
                <span className="block text-xs text-fg-muted">
                  {done ? "Completed" : active ? "In progress" : disputed && i === stage ? "On hold" : "Pending"}
                </span>
              </span>
            </li>
          );
        })}
      </ol>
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
