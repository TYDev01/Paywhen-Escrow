"use client";

import { useEffect, useMemo, useState } from "react";
import { StateBadge } from "@/components/dashboard/state-badge";
import { AdminFeedback, fmtDate, fmtMoney, useAdmin } from "@/components/admin/admin-core";

interface TxRow {
  id: string;
  reference: string;
  state: string;
  title: string;
  amountMinor: string;
  currency: string;
  buyer: string | null;
  seller: string | null;
  disputes: number;
  createdAt: string;
  updatedAt: string;
}

const STATES = [
  "ALL", "DRAFT", "PENDING_COUNTERPARTY_ACCEPTANCE", "AWAITING_PAYMENT", "FUNDED",
  "IN_PROGRESS", "DELIVERED", "INSPECTION", "DISPUTED", "COMPLETED", "REFUNDED", "CANCELLED",
] as const;

export default function AdminTransactionsPage() {
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [state, setState] = useState<(typeof STATES)[number]>("ALL");

  useEffect(() => {
    const t = setTimeout(() => setQuery(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);

  const path = useMemo(() => {
    const p = new URLSearchParams();
    if (query) p.set("search", query);
    if (state !== "ALL") p.set("state", state);
    const qs = p.toString();
    return `/admin/transactions${qs ? `?${qs}` : ""}`;
  }, [query, state]);

  const { data, status, reload } = useAdmin<TxRow[]>(path);

  return (
    <>
      <div className="admin-page-intro">
        <h1>Transactions</h1>
        <p>Every escrow transaction on the platform. Filter by state or search by reference.</p>
      </div>

      <section className="admin-panel">
        <div className="admin-panel-head">
          <div className="admin-toolbar">
            <input className="admin-input" placeholder="Search reference or title…" value={search}
              onChange={(e) => setSearch(e.target.value)} aria-label="Search transactions" />
            <select className="admin-select" value={state} onChange={(e) => setState(e.target.value as typeof state)} aria-label="Filter by state">
              {STATES.map((s) => <option key={s} value={s}>{s === "ALL" ? "All states" : s.replace(/_/g, " ").toLowerCase()}</option>)}
            </select>
          </div>
          <p>{data ? `${data.length} shown` : ""}</p>
        </div>

        {status !== "ready" || !data ? (
          <AdminFeedback status={status} onRetry={reload} />
        ) : data.length === 0 ? (
          <div className="admin-empty">No transactions match your filters.</div>
        ) : (
          <div className="admin-table-scroll">
            <table className="admin-table">
              <thead>
                <tr><th>Transaction</th><th>Parties</th><th>Amount</th><th>State</th><th>Updated</th></tr>
              </thead>
              <tbody>
                {data.map((t) => (
                  <tr key={t.id}>
                    <td>
                      <div className="admin-cell-strong">{t.title}</div>
                      <div className="admin-cell-muted admin-mono">{t.reference}{t.disputes > 0 ? ` · ${t.disputes} dispute${t.disputes > 1 ? "s" : ""}` : ""}</div>
                    </td>
                    <td className="admin-cell-muted">
                      <div>B: {t.buyer ?? "—"}</div>
                      <div>S: {t.seller ?? "—"}</div>
                    </td>
                    <td className="admin-nowrap admin-mono admin-cell-strong">{fmtMoney(t.amountMinor, t.currency)}</td>
                    <td><StateBadge state={t.state} /></td>
                    <td className="admin-nowrap admin-cell-muted">{fmtDate(t.updatedAt)}</td>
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
