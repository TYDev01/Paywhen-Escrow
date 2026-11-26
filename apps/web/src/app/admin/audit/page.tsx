"use client";

import { useMemo, useState } from "react";
import { AdminFeedback, fmtDateTime, useAdmin } from "@/components/admin/admin-core";

interface AuditRow {
  id: string;
  action: string;
  entityType: string;
  entityId: string | null;
  actor: string;
  metadata: unknown;
  createdAt: string;
}

const ENTITY_OPTIONS = ["ALL", "User", "IdentityVerification", "Payout", "Refund", "Transaction", "Dispute"] as const;

export default function AdminAuditPage() {
  const [entity, setEntity] = useState<(typeof ENTITY_OPTIONS)[number]>("ALL");
  const path = useMemo(() => `/admin/audit${entity === "ALL" ? "" : `?entityType=${entity}`}`, [entity]);
  const { data, status, reload } = useAdmin<AuditRow[]>(path);

  return (
    <>
      <div className="admin-page-intro">
        <h1>Audit log</h1>
        <p>Append-only record of administrative and system actions.</p>
      </div>

      <section className="admin-panel">
        <div className="admin-panel-head">
          <div className="admin-toolbar">
            <select className="admin-select" value={entity} onChange={(e) => setEntity(e.target.value as typeof entity)} aria-label="Filter by entity">
              {ENTITY_OPTIONS.map((e) => <option key={e} value={e}>{e === "ALL" ? "All entities" : e}</option>)}
            </select>
          </div>
          <p>{data ? `${data.length} entries` : ""}</p>
        </div>

        {status !== "ready" || !data ? (
          <AdminFeedback status={status} onRetry={reload} />
        ) : data.length === 0 ? (
          <div className="admin-empty">No audit entries yet.</div>
        ) : (
          <div className="admin-table-scroll">
            <table className="admin-table">
              <thead>
                <tr><th>When</th><th>Action</th><th>Entity</th><th>Actor</th><th>Details</th></tr>
              </thead>
              <tbody>
                {data.map((a) => (
                  <tr key={a.id}>
                    <td className="admin-nowrap admin-cell-muted">{fmtDateTime(a.createdAt)}</td>
                    <td className="admin-cell-strong admin-mono">{a.action}</td>
                    <td className="admin-cell-muted">{a.entityType}{a.entityId ? <div className="admin-cell-muted admin-mono">{a.entityId.slice(0, 8)}…</div> : null}</td>
                    <td className="admin-cell-muted">{a.actor}</td>
                    <td className="admin-cell-muted">
                      {a.metadata ? <code style={{ fontSize: ".75rem" }}>{JSON.stringify(a.metadata)}</code> : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
