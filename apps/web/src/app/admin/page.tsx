"use client";

import Link from "next/link";
import { StateBadge } from "@/components/dashboard/state-badge";
import { AdminFeedback, Pill, fmtDate, fmtMoney, useAdmin } from "@/components/admin/admin-core";

interface Overview {
  users: { total: number; byStatus: Record<string, number> };
  transactions: { total: number; byState: Record<string, number> };
  queues: { openDisputes: number; openTickets: number; pendingKyc: number; pendingDeposits: number; pendingPayouts: number; pendingRefunds: number };
  ledgerTotals: { type: string; currency: string; balanceMinor: string }[];
  recentUsers: { id: string; email: string; displayName: string; status: string; createdAt: string }[];
  recentTransactions: { id: string; reference: string; state: string; title: string; amountMinor: string; currency: string; createdAt: string }[];
}

const TERMINAL = new Set(["COMPLETED", "REFUNDED", "CANCELLED", "EXPIRED"]);

export default function AdminOverviewPage() {
  const { data, status, reload } = useAdmin<Overview>("/admin/overview");

  if (status !== "ready" || !data) {
    return (
      <section className="admin-panel">
        <AdminFeedback status={status} onRetry={reload} />
      </section>
    );
  }

  const openTx = Object.entries(data.transactions.byState)
    .filter(([state]) => !TERMINAL.has(state))
    .reduce((sum, [, n]) => sum + n, 0);
  const held = data.ledgerTotals.filter((l) => l.type === "LIABILITY");
  const revenue = data.ledgerTotals.filter((l) => l.type === "REVENUE");

  const queues = [
    { label: "Pending KYC", value: data.queues.pendingKyc, href: "/admin/kyc" },
    { label: "Open disputes", value: data.queues.openDisputes, href: "/admin/transactions" },
    { label: "Open tickets", value: data.queues.openTickets, href: "/admin/transactions" },
    { label: "Deposits to confirm", value: data.queues.pendingDeposits, href: "/admin/deposits" },
    { label: "Payouts to approve", value: data.queues.pendingPayouts, href: "/admin/approvals" },
    { label: "Refunds to approve", value: data.queues.pendingRefunds, href: "/admin/approvals" },
  ];

  return (
    <>
      <div className="admin-page-intro">
        <h1>Platform overview</h1>
        <p>Live counts across users, transactions and the review queues.</p>
      </div>

      <div className="admin-stats">
        <div className="admin-stat">
          <p className="admin-stat-label">Total users</p>
          <p className="admin-stat-value">{data.users.total}</p>
          <p className="admin-stat-sub">{data.users.byStatus.ACTIVE ?? 0} active</p>
        </div>
        <div className="admin-stat">
          <p className="admin-stat-label">Transactions</p>
          <p className="admin-stat-value">{data.transactions.total}</p>
          <p className="admin-stat-sub">{openTx} open</p>
        </div>
        <div className="admin-stat">
          <p className="admin-stat-label">Escrow held</p>
          <p className="admin-stat-value">{held.length ? fmtMoney(held[0].balanceMinor, held[0].currency) : "—"}</p>
          <p className="admin-stat-sub">{held.length > 1 ? `+${held.length - 1} more currencies` : "liability balance"}</p>
        </div>
        <div className="admin-stat">
          <p className="admin-stat-label">Platform revenue</p>
          <p className="admin-stat-value">{revenue.length ? fmtMoney(revenue[0].balanceMinor, revenue[0].currency) : "—"}</p>
          <p className="admin-stat-sub">from the ledger</p>
        </div>
      </div>

      <section className="admin-panel">
        <div className="admin-panel-head"><h2>Needs attention</h2></div>
        <div className="admin-panel-body">
          <div className="admin-queues">
            {queues.map((q) => (
              <Link key={q.label} href={q.href} className="admin-queue" data-alert={q.value > 0}>
                <span className="admin-queue-count">{q.value}</span>
                <span className="admin-queue-label">{q.label}</span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <div className="admin-grid-2">
        <section className="admin-panel">
          <div className="admin-panel-head">
            <h2>Recent signups</h2>
            <Link href="/admin/users" className="admin-link">All users</Link>
          </div>
          <div className="admin-table-scroll">
            <table className="admin-table">
              <thead><tr><th>User</th><th>Status</th><th>Joined</th></tr></thead>
              <tbody>
                {data.recentUsers.length === 0 && <tr><td colSpan={3} className="admin-empty">No users yet.</td></tr>}
                {data.recentUsers.map((u) => (
                  <tr key={u.id}>
                    <td>
                      <Link href={`/admin/users?id=${u.id}`} className="admin-cell-strong admin-link">{u.displayName}</Link>
                      <div className="admin-cell-muted">{u.email}</div>
                    </td>
                    <td><Pill label={u.status} /></td>
                    <td className="admin-nowrap admin-cell-muted">{fmtDate(u.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="admin-panel">
          <div className="admin-panel-head">
            <h2>Recent transactions</h2>
            <Link href="/admin/transactions" className="admin-link">All transactions</Link>
          </div>
          <div className="admin-table-scroll">
            <table className="admin-table">
              <thead><tr><th>Transaction</th><th>Amount</th><th>State</th></tr></thead>
              <tbody>
                {data.recentTransactions.length === 0 && <tr><td colSpan={3} className="admin-empty">No transactions yet.</td></tr>}
                {data.recentTransactions.map((t) => (
                  <tr key={t.id}>
                    <td>
                      <div className="admin-cell-strong">{t.title}</div>
                      <div className="admin-cell-muted admin-mono">{t.reference}</div>
                    </td>
                    <td className="admin-nowrap admin-mono admin-cell-strong">{fmtMoney(t.amountMinor, t.currency)}</td>
                    <td><StateBadge state={t.state} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </>
  );
}
