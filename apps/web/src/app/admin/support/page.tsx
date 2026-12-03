"use client";

import { useState } from "react";
import { ApiError } from "@/lib/api";
import { authedFetch } from "@/lib/auth-store";
import { AdminFeedback, Pill, fmtDate, fmtDateTime, useAdmin } from "@/components/admin/admin-core";

interface TicketRow {
  id: string;
  reference: string;
  subject: string;
  category: string;
  priority: string;
  status: string;
  relatedReference: string | null;
  user: string;
  messageCount: number;
  updatedAt: string;
}

interface TicketDetail {
  id: string;
  reference: string;
  subject: string;
  category: string;
  priority: string;
  status: "OPEN" | "PENDING" | "RESOLVED" | "CLOSED";
  relatedReference: string | null;
  user: { displayName: string; email: string };
  attachments: { id: string; fileName: string }[];
  messages: { id: string; body: string; authorName: string; fromSupport: boolean; createdAt: string }[];
}

export default function AdminSupportPage() {
  const [status, setStatus] = useState("ACTIVE");
  const { data, status: load, reload } = useAdmin<TicketRow[]>(
    status === "ACTIVE" ? "/admin/support" : `/admin/support?status=${status}`,
  );
  const [openId, setOpenId] = useState<string | null>(null);

  return (
    <>
      <div className="admin-page-intro">
        <h1>Support</h1>
        <p>Answer customer tickets. Replying marks a ticket as waiting on the customer.</p>
      </div>

      <section className="admin-panel">
        <div className="admin-panel-head">
          <div className="admin-toolbar">
            <select className="admin-select" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter by status">
              <option value="ACTIVE">Open and pending</option>
              <option value="OPEN">Open</option>
              <option value="PENDING">Waiting on customer</option>
              <option value="RESOLVED">Resolved</option>
              <option value="CLOSED">Closed</option>
              <option value="ALL">All</option>
            </select>
          </div>
          <p>{data ? `${data.length} shown` : ""}</p>
        </div>

        {load !== "ready" || !data ? (
          <AdminFeedback status={load} onRetry={reload} />
        ) : data.length === 0 ? (
          <div className="admin-empty">No tickets here.</div>
        ) : (
          <div className="admin-table-scroll">
            <table className="admin-table">
              <thead>
                <tr><th>Ticket</th><th>Customer</th><th>Category</th><th>Priority</th><th>Status</th><th>Updated</th><th></th></tr>
              </thead>
              <tbody>
                {data.map((t) => (
                  <tr key={t.id}>
                    <td>
                      <div className="admin-cell-strong">{t.subject}</div>
                      <div className="admin-cell-muted admin-mono">{t.reference}{t.relatedReference ? ` · ${t.relatedReference}` : ""}</div>
                    </td>
                    <td className="admin-cell-muted">{t.user}</td>
                    <td className="admin-cell-muted">{t.category.toLowerCase()}</td>
                    <td><Pill label={t.priority} /></td>
                    <td><Pill label={t.status} /></td>
                    <td className="admin-nowrap admin-cell-muted">{fmtDate(t.updatedAt)}</td>
                    <td className="admin-nowrap">
                      <button type="button" className="admin-btn admin-btn-sm admin-btn-primary" onClick={() => setOpenId(t.id)}>Open</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {openId && <TicketModal id={openId} onClose={() => { setOpenId(null); reload(); }} />}
    </>
  );
}

function TicketModal({ id, onClose }: { id: string; onClose: () => void }) {
  const { data, status, reload } = useAdmin<TicketDetail>(`/admin/support/${id}`);
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(action: () => Promise<unknown>, fallback: string) {
    setBusy(true);
    setError(null);
    try {
      await action();
      reload();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : fallback);
    } finally {
      setBusy(false);
    }
  }

  const send = () =>
    run(async () => {
      await authedFetch(`/admin/support/${id}/messages`, { method: "POST", body: JSON.stringify({ body: reply.trim() }) });
      setReply("");
    }, "Couldn’t send the reply.");

  const setTicketStatus = (next: TicketDetail["status"]) =>
    run(() => authedFetch(`/admin/support/${id}/status`, { method: "PATCH", body: JSON.stringify({ status: next }) }),
      "Couldn’t change the status.");

  return (
    <div className="admin-modal-backdrop" role="dialog" aria-modal="true" aria-label="Support ticket"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="admin-modal admin-modal-wide">
        {status !== "ready" || !data ? (
          <AdminFeedback status={status} onRetry={reload} />
        ) : (
          <>
            <h3>{data.subject}</h3>
            <p className="admin-cell-muted admin-mono">{data.reference}{data.relatedReference ? ` · about ${data.relatedReference}` : ""}</p>
            <div className="admin-modal-row">
              <Pill label={data.status} /> <Pill label={data.priority} />
              <span className="admin-cell-muted">{data.user.displayName} ({data.user.email})</span>
            </div>
            {data.attachments.length > 0 && (
              <div className="admin-modal-row admin-cell-muted">
                Attachments (details only, files not stored): {data.attachments.map((a) => a.fileName).join(", ")}
              </div>
            )}

            <div className="admin-thread">
              {data.messages.map((m) => (
                <div key={m.id} className="admin-thread-msg" data-staff={m.fromSupport}>
                  <div className="admin-thread-meta">{m.authorName}{m.fromSupport ? " · support" : ""} · {fmtDateTime(m.createdAt)}</div>
                  {m.body}
                </div>
              ))}
            </div>

            {data.status !== "CLOSED" && (
              <div className="admin-field">
                <label htmlFor="ticket-reply">Reply to the customer</label>
                <textarea id="ticket-reply" className="admin-textarea" value={reply} onChange={(e) => setReply(e.target.value)} />
                <div><button type="button" className="admin-btn admin-btn-sm admin-btn-primary" onClick={send} disabled={busy || !reply.trim()}>Send reply</button></div>
              </div>
            )}

            {error && <p className="admin-error-text">{error}</p>}

            <div className="admin-modal-actions">
              <button type="button" className="admin-btn" onClick={onClose} disabled={busy}>Close</button>
              {data.status !== "RESOLVED" && data.status !== "CLOSED" && (
                <button type="button" className="admin-btn" onClick={() => setTicketStatus("RESOLVED")} disabled={busy}>Mark resolved</button>
              )}
              {data.status !== "CLOSED" ? (
                <button type="button" className="admin-btn admin-btn-danger" onClick={() => setTicketStatus("CLOSED")} disabled={busy}>Close ticket</button>
              ) : (
                <button type="button" className="admin-btn" onClick={() => setTicketStatus("OPEN")} disabled={busy}>Reopen</button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
