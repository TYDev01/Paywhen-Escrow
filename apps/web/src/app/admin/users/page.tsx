"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { WorkspaceAvatar } from "@/components/dashboard/workspace-avatar";
import { AdminFeedback, Pill, fmtDate, useAdmin } from "@/components/admin/admin-core";

interface UserRow {
  id: string;
  email: string;
  displayName: string;
  status: string;
  emailVerified: boolean;
  avatarUrl: string | null;
  roles: string[];
  verification: string;
  verificationLevel: string;
  createdAt: string;
}

const STATUS_OPTIONS = ["ALL", "ACTIVE", "RESTRICTED", "DEACTIVATED"] as const;

export default function AdminUsersPage() {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<(typeof STATUS_OPTIONS)[number]>("ALL");

  // Debounce the search box into the fetch query.
  useEffect(() => {
    const t = setTimeout(() => setQuery(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);

  const path = useMemo(() => {
    const p = new URLSearchParams();
    if (query) p.set("search", query);
    if (status !== "ALL") p.set("status", status);
    const qs = p.toString();
    return `/admin/users${qs ? `?${qs}` : ""}`;
  }, [query, status]);

  const { data, status: loadStatus, reload } = useAdmin<UserRow[]>(path);

  return (
    <>
      <div className="admin-page-intro">
        <h1>Users</h1>
        <p>Click a user to see their info and manage their account.</p>
      </div>

      <section className="admin-panel">
        <div className="admin-panel-head">
          <div className="admin-toolbar">
            <input className="admin-input" placeholder="Search name or email…" value={search}
              onChange={(e) => setSearch(e.target.value)} aria-label="Search users" />
            <select className="admin-select" value={status} onChange={(e) => setStatus(e.target.value as typeof status)} aria-label="Filter by status">
              {STATUS_OPTIONS.map((s) => <option key={s} value={s}>{s === "ALL" ? "All statuses" : s.toLowerCase()}</option>)}
            </select>
          </div>
          <p>{data ? `${data.length} shown` : ""}</p>
        </div>

        {loadStatus !== "ready" || !data ? (
          <AdminFeedback status={loadStatus} onRetry={reload} />
        ) : data.length === 0 ? (
          <div className="admin-empty">No users match your filters.</div>
        ) : (
          <div className="admin-table-scroll">
            <table className="admin-table">
              <thead>
                <tr><th>User</th><th>Roles</th><th>Status</th><th>KYC</th><th>Joined</th></tr>
              </thead>
              <tbody>
                {data.map((u) => (
                  <tr key={u.id} className="admin-row-clickable"
                    onClick={(e) => { if (!(e.target as HTMLElement).closest("a")) router.push(`/admin/users/${u.id}`); }}>
                    <td>
                      <div className="admin-user-cell">
                        <WorkspaceAvatar name={u.displayName} avatarUrl={u.avatarUrl} />
                        <div>
                          <Link href={`/admin/users/${u.id}`} className="admin-cell-strong hover:underline">{u.displayName}</Link>
                          <div className="admin-cell-muted">{u.email}{u.emailVerified ? "" : " · unverified"}</div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <div className="admin-roletags">
                        {u.roles.length ? u.roles.map((r) => <span key={r} className="admin-roletag">{r}</span>) : <span className="admin-cell-muted">none</span>}
                      </div>
                    </td>
                    <td><Pill label={u.status} /></td>
                    <td><Pill label={u.verification} /></td>
                    <td className="admin-nowrap admin-cell-muted">{fmtDate(u.createdAt)}</td>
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
