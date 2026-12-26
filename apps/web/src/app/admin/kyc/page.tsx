"use client";

import { useMemo, useState } from "react";
import { confirmAction } from "@/lib/confirm";
import { authedFetch } from "@/lib/auth-store";
import { AdminFeedback, Pill, fmtDate, useAdmin } from "@/components/admin/admin-core";
import { notifyError, notifySuccess } from "@/lib/notify";

interface KycRow {
  id: string;
  user: { id: string; email: string; displayName: string };
  status: string;
  level: string;
  provider: string;
  documentType: string | null;
  reason: string | null;
  submittedAt: string | null;
  createdAt: string;
}

const STATUS_OPTIONS = ["PENDING", "IN_REVIEW", "VERIFIED", "REJECTED", "ALL"] as const;

export default function AdminKycPage() {
  const [status, setStatus] = useState<(typeof STATUS_OPTIONS)[number]>("PENDING");
  const [review, setReview] = useState<KycRow | null>(null);

  const path = useMemo(() => `/admin/kyc?status=${status}`, [status]);
  const { data, status: loadStatus, reload } = useAdmin<KycRow[]>(path);

  return (
    <>
      <div className="admin-page-intro">
        <h1>KYC review</h1>
        <p>Approve or reject identity verifications submitted by users.</p>
      </div>

      <section className="admin-panel">
        <div className="admin-panel-head">
          <div className="admin-toolbar">
            <select className="admin-select" value={status} onChange={(e) => setStatus(e.target.value as typeof status)} aria-label="Filter by status">
              {STATUS_OPTIONS.map((s) => <option key={s} value={s}>{s === "ALL" ? "All" : s.replace(/_/g, " ").toLowerCase()}</option>)}
            </select>
          </div>
          <p>{data ? `${data.length} shown` : ""}</p>
        </div>

        {loadStatus !== "ready" || !data ? (
          <AdminFeedback status={loadStatus} onRetry={reload} />
        ) : data.length === 0 ? (
          <div className="admin-empty">Nothing in this queue.</div>
        ) : (
          <div className="admin-table-scroll">
            <table className="admin-table">
              <thead>
                <tr><th>User</th><th>Document</th><th>Level</th><th>Status</th><th>Submitted</th><th></th></tr>
              </thead>
              <tbody>
                {data.map((v) => (
                  <tr key={v.id}>
                    <td>
                      <div className="admin-cell-strong">{v.user.displayName}</div>
                      <div className="admin-cell-muted">{v.user.email}</div>
                    </td>
                    <td className="admin-cell-muted">{v.documentType ? v.documentType.replace(/_/g, " ").toLowerCase() : "—"}</td>
                    <td className="admin-cell-muted">{v.level.toLowerCase()}</td>
                    <td><Pill label={v.status} /></td>
                    <td className="admin-nowrap admin-cell-muted">{fmtDate(v.submittedAt ?? v.createdAt)}</td>
                    <td className="admin-nowrap">
                      {v.status === "PENDING" || v.status === "IN_REVIEW" ? (
                        <button type="button" className="admin-btn admin-btn-sm admin-btn-primary" onClick={() => setReview(v)}>Review</button>
                      ) : v.documentType ? (
                        <button type="button" className="admin-btn admin-btn-sm" onClick={() => setReview(v)}>View document</button>
                      ) : (
                        <span className="admin-cell-muted">{v.reason ? v.reason : "—"}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {review && (
        <ReviewModal row={review} onClose={() => setReview(null)} onDone={() => { setReview(null); reload(); }} />
      )}
    </>
  );
}

interface DocumentView {
  type: string;
  user: string;
  front: { mimeType: string; dataUrl: string };
  back: { mimeType: string; dataUrl: string };
}

function ReviewModal({ row, onClose, onDone }: { row: KycRow; onClose: () => void; onDone: () => void }) {
  const canDecide = row.status === "PENDING" || row.status === "IN_REVIEW";
  const [level, setLevel] = useState<"BASIC" | "ENHANCED">("BASIC");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Only fetch (and decrypt server-side) when the submission actually has a document.
  const { data: doc, status: docStatus, reload } = useAdmin<DocumentView>(
    row.documentType ? `/admin/kyc/${row.id}/document` : "",
  );

  async function submit(decision: "APPROVE" | "REJECT") {
    if (decision === "REJECT" && !reason.trim()) {
      setError("A reason is required to reject.");
      return;
    }
    setError(null);
    const yes = await confirmAction(decision === "APPROVE"
      ? { title: "Approve this identity check?", body: `${row.user.displayName} will be verified at the ${level.toLowerCase()} level.` }
      : { title: "Reject this identity check?", body: `${row.user.displayName} will see your reason and can submit again.`, danger: true });
    if (!yes) return;
    setBusy(true);
    try {
      const body = decision === "APPROVE" ? { decision, level } : { decision, reason: reason.trim() };
      await authedFetch(`/admin/kyc/${row.id}`, { method: "PATCH", body: JSON.stringify(body) });
      notifySuccess(decision === "APPROVE" ? "Verification approved" : "Verification rejected", {
        description: row.user.displayName,
      });
      onDone();
    } catch (err) {
      notifyError(err, "Couldn’t submit the decision. Try again.");
      setBusy(false);
    }
  }

  return (
    <div className="admin-modal-backdrop" role="dialog" aria-modal="true" aria-label="Review verification"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="admin-modal admin-modal-wide">
        <h3>{canDecide ? "Review verification" : "Identity document"}</h3>
        <p className="admin-cell-muted">{row.user.displayName} · {row.user.email}</p>
        <div className="admin-modal-row">Document type: {row.documentType ? row.documentType.replace(/_/g, " ").toLowerCase() : "not provided"}</div>

        {/* Decrypted document images */}
        {!row.documentType ? (
          <div className="admin-empty">No document was uploaded with this request.</div>
        ) : docStatus === "ready" && doc ? (
          <div className="admin-doc-grid">
            {(["front", "back"] as const).map((side) => (
              <figure key={side} className="admin-doc">
                <figcaption>{side}</figcaption>
                <a href={doc[side].dataUrl} target="_blank" rel="noopener noreferrer" title={`Open ${side} full size`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={doc[side].dataUrl} alt={`${side} of document`} />
                </a>
              </figure>
            ))}
          </div>
        ) : (
          <AdminFeedback status={docStatus} onRetry={reload} />
        )}

        {canDecide && (
          <>
            <div className="admin-field">
              <label htmlFor="kyc-level">Grant level (on approval)</label>
              <select id="kyc-level" className="admin-select" value={level} onChange={(e) => setLevel(e.target.value as typeof level)}>
                <option value="BASIC">basic</option>
                <option value="ENHANCED">enhanced</option>
              </select>
            </div>

            <div className="admin-field">
              <label htmlFor="kyc-reason">Rejection reason (required to reject)</label>
              <textarea id="kyc-reason" className="admin-textarea" value={reason} onChange={(e) => setReason(e.target.value)}
                placeholder="Explain what was wrong with the submission…" />
            </div>
          </>
        )}

        {error && <p className="admin-error-text">{error}</p>}

        <div className="admin-modal-actions">
          <button type="button" className="admin-btn" onClick={onClose} disabled={busy}>Close</button>
          {canDecide && (
            <>
              <button type="button" className="admin-btn admin-btn-danger" onClick={() => submit("REJECT")} disabled={busy}>Reject</button>
              <button type="button" className="admin-btn admin-btn-primary" onClick={() => submit("APPROVE")} disabled={busy}>
                {busy ? "Saving…" : "Approve"}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
