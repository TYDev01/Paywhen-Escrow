"use client";

import { useState } from "react";
import { confirmAction } from "@/lib/confirm";
import { authedFetch } from "@/lib/auth-store";
import { AdminFeedback, Pill, fmtDate, fmtMoney, useAdmin } from "@/components/admin/admin-core";
import { notifyError, notifySuccess } from "@/lib/notify";

interface PayoutRow {
  id: string; reference: string; title: string; payee: string | null; origin: string;
  amountMinor: string; currency: string; status: string; provider: string; createdAt: string; reason?: string | null;
}

export default function AdminApprovalsPage() {
  return (
    <>
      <div className="admin-page-intro">
        <h1>Approvals</h1>
        <p>Approving moves the held money in the ledger: payouts go to the seller’s wallet (minus the platform fee), refunds go back to the buyer’s wallet. You can’t approve items on your own transactions, or the outcome of a dispute you decided.</p>
      </div>
      <ApprovalSection kind="payouts" title="Payouts" verb="payout" />
      <ApprovalSection kind="refunds" title="Refunds" verb="refund" />
    </>
  );
}

function ApprovalSection({ kind, title, verb }: { kind: "payouts" | "refunds"; title: string; verb: string }) {
  const { data, status, reload } = useAdmin<PayoutRow[]>(`/admin/${kind}?status=PENDING`);
  const [busyId, setBusyId] = useState<string | null>(null);

  async function approve(row: PayoutRow) {
    const action = kind === "payouts" ? `pay ${row.payee ?? "the seller"}` : `refund ${row.payee ?? "the buyer"}`;
    if (!(await confirmAction({
      title: `Approve this ${verb}?`,
      body: `This will ${action} ${fmtMoney(row.amountMinor, row.currency)} for ${row.reference}. It moves the money and can’t be undone.`,
    }))) return;
    const id = row.id;
    setBusyId(id);
    try {
      await authedFetch(`/admin/${kind}/${id}/approve`, { method: "POST" });
      notifySuccess(kind === "payouts" ? "Payout approved" : "Refund approved", {
        description: `${fmtMoney(row.amountMinor, row.currency)} for ${row.reference}`,
      });
      reload();
    } catch (err) {
      notifyError(err, `Couldn’t approve this ${verb}. Try again.`);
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


      {status !== "ready" || !data ? (
        <AdminFeedback status={status} onRetry={reload} />
      ) : data.length === 0 ? (
        <div className="admin-empty">No pending {verb}s. Nothing to approve.</div>
      ) : (
        <div className="admin-table-scroll">
          <table className="admin-table">
            <thead>
              <tr><th>Transaction</th><th>{kind === "payouts" ? "Seller" : "Buyer"}</th><th>Amount</th><th>Source</th><th>Status</th><th>Requested</th><th></th></tr>
            </thead>
            <tbody>
              {data.map((p) => (
                <tr key={p.id}>
                  <td>
                    <div className="admin-cell-strong">{p.title}</div>
                    <div className="admin-cell-muted admin-mono">{p.reference}</div>
                  </td>
                  <td className="admin-cell-muted">{p.payee ?? "—"}</td>
                  <td className="admin-nowrap admin-mono admin-cell-strong">{fmtMoney(p.amountMinor, p.currency)}</td>
                  <td className="admin-cell-muted">{p.origin.toLowerCase()}{p.reason ? ` · ${p.reason}` : ""}</td>
                  <td><Pill label={p.status} /></td>
                  <td className="admin-nowrap admin-cell-muted">{fmtDate(p.createdAt)}</td>
                  <td className="admin-nowrap">
                    <button type="button" className="admin-btn admin-btn-primary admin-btn-sm" disabled={busyId === p.id}
                      onClick={() => approve(p)}>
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
