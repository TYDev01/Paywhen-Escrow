"use client";

import { useState } from "react";
import { confirmAction } from "@/lib/confirm";
import { authedFetch } from "@/lib/auth-store";
import { StateBadge } from "@/components/dashboard/state-badge";
import { DisputeEvidence } from "@/components/dashboard/dispute-evidence";
import { AdminFeedback, Pill, fmtDate, fmtDateTime, fmtMoney, useAdmin } from "@/components/admin/admin-core";
import { notifyError, notifySuccess } from "@/lib/notify";

interface DisputeRow {
  id: string;
  status: string;
  reason: string;
  reference: string;
  transactionState: string;
  title: string;
  amountMinor: string;
  currency: string;
  buyer: string | null;
  seller: string;
  openedBy: "BUYER" | "SELLER";
  messageCount: number;
  createdAt: string;
}

interface DisputeDetail {
  id: string;
  status: string;
  reason: string;
  transaction: {
    id: string; reference: string; state: string; title: string; description: string;
    amountMinor: string; currency: string;
    buyer: { displayName: string; email: string } | null;
    seller: { displayName: string; email: string };
    deliveries: { carrier: string | null; trackingRef: string | null; status: string; createdAt: string }[];
  };
  messages: { id: string; body: string; authorName: string; role: "BUYER" | "SELLER" | "STAFF"; createdAt: string }[];
  decision: { outcome: string; rationale: string; createdAt: string } | null;
}

const STATUSES = ["OPEN_ONLY", "OPEN", "IN_REVIEW", "RESOLVED", "ALL"] as const;

export default function AdminDisputesPage() {
  const [status, setStatus] = useState<(typeof STATUSES)[number]>("OPEN_ONLY");
  const { data, status: load, reload } = useAdmin<DisputeRow[]>(
    status === "OPEN_ONLY" ? "/admin/disputes" : `/admin/disputes?status=${status}`,
  );
  const [openId, setOpenId] = useState<string | null>(null);

  return (
    <>
      <div className="admin-page-intro">
        <h1>Disputes</h1>
        <p>Review evidence, talk to both parties and decide where the held money goes. A decision creates a payout or refund that a different administrator must approve.</p>
      </div>

      <section className="admin-panel">
        <div className="admin-panel-head">
          <div className="admin-toolbar">
            <select className="admin-select" value={status} onChange={(e) => setStatus(e.target.value as typeof status)} aria-label="Filter by status">
              <option value="OPEN_ONLY">Needs attention</option>
              <option value="OPEN">Open</option>
              <option value="IN_REVIEW">In review</option>
              <option value="RESOLVED">Resolved</option>
              <option value="ALL">All</option>
            </select>
          </div>
          <p>{data ? `${data.length} shown` : ""}</p>
        </div>

        {load !== "ready" || !data ? (
          <AdminFeedback status={load} onRetry={reload} />
        ) : data.length === 0 ? (
          <div className="admin-empty">No disputes here.</div>
        ) : (
          <div className="admin-table-scroll">
            <table className="admin-table">
              <thead>
                <tr><th>Transaction</th><th>Parties</th><th>Amount</th><th>Status</th><th>Opened</th><th></th></tr>
              </thead>
              <tbody>
                {data.map((d) => (
                  <tr key={d.id}>
                    <td>
                      <div className="admin-cell-strong">{d.title}</div>
                      <div className="admin-cell-muted admin-mono">{d.reference} · {d.messageCount} message{d.messageCount === 1 ? "" : "s"}</div>
                    </td>
                    <td className="admin-cell-muted">
                      <div>B: {d.buyer ?? "—"}{d.openedBy === "BUYER" ? " (opened)" : ""}</div>
                      <div>S: {d.seller}{d.openedBy === "SELLER" ? " (opened)" : ""}</div>
                    </td>
                    <td className="admin-nowrap admin-mono admin-cell-strong">{fmtMoney(d.amountMinor, d.currency)}</td>
                    <td><Pill label={d.status} /></td>
                    <td className="admin-nowrap admin-cell-muted">{fmtDate(d.createdAt)}</td>
                    <td className="admin-nowrap">
                      <button type="button" className="admin-btn admin-btn-sm admin-btn-primary" onClick={() => setOpenId(d.id)}>Open</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {openId && <DisputeModal id={openId} onClose={() => { setOpenId(null); reload(); }} />}
    </>
  );
}

function DisputeModal({ id, onClose }: { id: string; onClose: () => void }) {
  const { data, status, reload } = useAdmin<DisputeDetail>(`/admin/disputes/${id}`);
  const [reply, setReply] = useState("");
  const [rationale, setRationale] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const decided = data ? data.decision !== null || ["RESOLVED", "CLOSED"].includes(data.status) : true;

  async function send() {
    if (!reply.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await authedFetch(`/admin/disputes/${id}/messages`, { method: "POST", body: JSON.stringify({ body: reply.trim() }) });
      setReply("");
      notifySuccess("Message sent");
      reload();
    } catch (err) {
      notifyError(err, "Couldn’t send the message. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function decide(outcome: "FULL_BUYER_REFUND" | "FULL_SELLER_PAYOUT") {
    if (rationale.trim().length < 10) {
      setError("Explain the decision (at least 10 characters). Both parties will see it.");
      return;
    }
    const who = outcome === "FULL_BUYER_REFUND" ? "refund the buyer in full" : "release the payment to the seller";
    if (!(await confirmAction({
      title: outcome === "FULL_BUYER_REFUND" ? "Decide for the buyer?" : "Decide for the seller?",
      body: `This will ${who}. Another administrator will need to approve the money movement.`,
      danger: outcome === "FULL_BUYER_REFUND",
    }))) return;
    setBusy(true);
    setError(null);
    try {
      await authedFetch(`/admin/disputes/${id}/resolve`, {
        method: "POST",
        body: JSON.stringify({ outcome, rationale: rationale.trim() }),
      });
      notifySuccess("Decision recorded", { description: "Another admin must approve the money movement." });
      reload();
    } catch (err) {
      notifyError(err, "Couldn’t record the decision. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="admin-modal-backdrop" role="dialog" aria-modal="true" aria-label="Dispute"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="admin-modal admin-modal-wide">
        {status !== "ready" || !data ? (
          <AdminFeedback status={status} onRetry={reload} />
        ) : (
          <>
            <h3>{data.transaction.title}</h3>
            <p className="admin-cell-muted admin-mono">{data.transaction.reference}</p>
            <div className="admin-modal-row">
              <span>{fmtMoney(data.transaction.amountMinor, data.transaction.currency)}</span>
              <StateBadge state={data.transaction.state} />
              <Pill label={data.status} />
            </div>
            <div className="admin-modal-row admin-cell-muted">
              Buyer: {data.transaction.buyer ? `${data.transaction.buyer.displayName} (${data.transaction.buyer.email})` : "—"}
            </div>
            <div className="admin-modal-row admin-cell-muted">
              Seller: {data.transaction.seller.displayName} ({data.transaction.seller.email})
            </div>
            {data.transaction.deliveries.map((d, i) => (
              <div key={i} className="admin-modal-row admin-cell-muted">
                Shipment: {d.carrier ?? "—"} · {d.trackingRef ?? "no tracking"} · {d.status.toLowerCase()} · {fmtDate(d.createdAt)}
              </div>
            ))}

            <div className="admin-modal-row" style={{ display: "block" }}>
              <strong>Evidence</strong>
              <div style={{ marginTop: 8 }}>
                <DisputeEvidence disputeId={data.id} canAdd={false} />
              </div>
            </div>

            <div className="admin-thread">
              {data.messages.map((m) => (
                <div key={m.id} className="admin-thread-msg" data-staff={m.role === "STAFF"}>
                  <div className="admin-thread-meta">{m.authorName} · {m.role.toLowerCase()} · {fmtDateTime(m.createdAt)}</div>
                  {m.body}
                </div>
              ))}
            </div>

            {data.decision && (
              <div className="admin-modal-row">
                Decision: <strong>{data.decision.outcome.replace(/_/g, " ").toLowerCase()}</strong> — {data.decision.rationale}
              </div>
            )}

            {!decided && (
              <>
                <div className="admin-field">
                  <label htmlFor="dispute-reply">Message both parties</label>
                  <textarea id="dispute-reply" className="admin-textarea" value={reply} onChange={(e) => setReply(e.target.value)}
                    placeholder="Ask for evidence or explain next steps…" />
                  <div><button type="button" className="admin-btn admin-btn-sm" onClick={send} disabled={busy || !reply.trim()}>Send message</button></div>
                </div>
                <div className="admin-field">
                  <label htmlFor="dispute-rationale">Decision rationale (shown to both parties)</label>
                  <textarea id="dispute-rationale" className="admin-textarea" value={rationale} onChange={(e) => setRationale(e.target.value)}
                    placeholder="What the evidence showed and why…" />
                </div>
              </>
            )}

            {error && <p className="admin-error-text">{error}</p>}

            <div className="admin-modal-actions">
              <button type="button" className="admin-btn" onClick={onClose} disabled={busy}>Close</button>
              {!decided && (
                <>
                  <button type="button" className="admin-btn admin-btn-danger" onClick={() => decide("FULL_BUYER_REFUND")} disabled={busy}>Refund buyer</button>
                  <button type="button" className="admin-btn admin-btn-primary" onClick={() => decide("FULL_SELLER_PAYOUT")} disabled={busy}>Pay seller</button>
                </>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
