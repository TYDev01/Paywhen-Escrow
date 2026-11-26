"use client";

import { useState } from "react";
import { ApiError } from "@/lib/api";
import { authedFetch } from "@/lib/auth-store";
import { AdminFeedback, Pill, fmtDate, fmtMoney, useAdmin } from "@/components/admin/admin-core";

interface PayoutRow { id: string; reference: string; amountMinor: string; currency: string; status: string; provider: string; createdAt: string; reason?: string | null; }

export default function AdminApprovalsPage() {
  return (
    <>
      <div className="admin-page-intro">
        <h1>Approvals</h1>
        <p>Release held funds and authorize refunds. Pending items require an administrator’s sign-off.</p>
      </div>
      <ApprovalSection kind="payouts" title="Payouts" verb="payout" />
      <ApprovalSection kind="refunds" title="Refunds" verb="refund" />
    </>
  );
}

function ApprovalSection({ kind, title, verb }: { kind: "payouts" | "refunds"; title: string; verb: string }) {
  const { data, status, reload } = useAdmin<PayoutRow[]>(`/admin/${kind}?status=PENDING`);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function approve(id: string) {
    setBusyId(id);
    setError(null);
    try {
      await authedFetch(`/admin/${kind}/${id}/approve`, { method: "POST" });
      reload();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : `Couldn’t approve this ${verb}.`);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section className="admin-panel">
      <div className="admin-panel-head">
        <div><h2>{title}</h2><p>Pending {verb} requests</p></div>
        {data && <p>{data.length} pending</p>}
      </div>

      {error && <p className="admin-error-text" style={{ padding: "0 1.25rem" }}>{error}</p>}

      {status !== "ready" || !data ? (
        <AdminFeedback status={status} onRetry={reload} />
      ) : data.length === 0 ? (
        <div className="admin-empty">No pending {verb}s. Nothing to approve.</div>
      ) : (
        <div className="admin-table-scroll">
          <table className="admin-table">
            <thead>
              <tr><th>Transaction</th><th>Amount</th><th>Provider</th><th>Status</th><th>Requested</th><th></th></tr>
            </thead>
            <tbody>
              {data.map((p) => (
                <tr key={p.id}>
                  <td className="admin-mono admin-cell-strong">{p.reference}</td>
                  <td className="admin-nowrap admin-mono admin-cell-strong">{fmtMoney(p.amountMinor, p.currency)}</td>
                  <td className="admin-cell-muted">{p.provider}</td>
                  <td><Pill label={p.status} /></td>
                  <td className="admin-nowrap admin-cell-muted">{fmtDate(p.createdAt)}</td>
                  <td className="admin-nowrap">
                    <button type="button" className="admin-btn admin-btn-primary admin-btn-sm" disabled={busyId === p.id}
                      onClick={() => approve(p.id)}>
                      {busyId === p.id ? "Approving…" : "Approve"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
