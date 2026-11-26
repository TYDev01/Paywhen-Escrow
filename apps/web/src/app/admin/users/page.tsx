"use client";

import { useEffect, useMemo, useState } from "react";
import { ROLES } from "@escrow/core";
import { ApiError } from "@/lib/api";
import { authedFetch } from "@/lib/auth-store";
import { WorkspaceAvatar } from "@/components/dashboard/workspace-avatar";
import { AdminFeedback, Pill, fmtDate, useAdmin, type LoadState } from "@/components/admin/admin-core";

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
const SETTABLE_STATUS = ["ACTIVE", "RESTRICTED", "DEACTIVATED"] as const;

export default function AdminUsersPage() {
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<(typeof STATUS_OPTIONS)[number]>("ALL");
  const [editing, setEditing] = useState<UserRow | null>(null);
  const [viewingId, setViewingId] = useState<string | null>(null);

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
        <p>Search accounts, manage roles and set account status.</p>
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
                <tr><th>User</th><th>Roles</th><th>Status</th><th>KYC</th><th>Joined</th><th></th></tr>
              </thead>
              <tbody>
                {data.map((u) => (
                  <tr key={u.id} className="admin-row-clickable" onClick={() => setViewingId(u.id)}
                    tabIndex={0} role="button" aria-label={`View ${u.displayName}`}
                    onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setViewingId(u.id); } }}>
                    <td>
                      <div className="admin-user-cell">
                        <WorkspaceAvatar name={u.displayName} avatarUrl={u.avatarUrl} />
                        <div>
                          <div className="admin-cell-strong">{u.displayName}</div>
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
                    <td className="admin-nowrap">
                      <button type="button" className="admin-btn admin-btn-sm"
                        onClick={(e) => { e.stopPropagation(); setEditing(u); }}>Manage</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {viewingId && (
        <UserDetailModal
          id={viewingId}
          onClose={() => setViewingId(null)}
          onManage={() => {
            const row = data?.find((r) => r.id === viewingId) ?? null;
            setViewingId(null);
            if (row) setEditing(row);
          }}
        />
      )}

      {editing && (
        <ManageUserModal user={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} />
      )}
    </>
  );
}

interface UserDetail {
  id: string;
  email: string;
  displayName: string;
  status: string;
  emailVerified: boolean;
  mfaEnabled: boolean;
  avatarUrl: string | null;
  createdAt: string;
  roles: string[];
  profile: { legalName: string | null; phone: string | null; country: string | null } | null;
  verification: { status: string; level: string; reason: string | null };
  counts: { asBuyer: number; asSeller: number; tickets: number; sessions: number };
}

function UserDetailModal({ id, onClose, onManage }: { id: string; onClose: () => void; onManage: () => void }) {
  const { data, status, reload } = useAdmin<UserDetail>(`/admin/users/${id}`);

  return (
    <div className="admin-modal-backdrop" role="dialog" aria-modal="true" aria-label="User profile"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="admin-modal">
        {status !== "ready" || !data ? (
          <AdminFeedback status={status} onRetry={reload} />
        ) : (
          <>
            <div className="admin-detail-head">
              <WorkspaceAvatar name={data.displayName} avatarUrl={data.avatarUrl} />
              <div>
                <h3>{data.displayName}</h3>
                <p className="admin-cell-muted">{data.email}{data.emailVerified ? " · verified" : " · unverified email"}</p>
              </div>
            </div>

            <div className="admin-detail-counts">
              <div className="admin-detail-count"><b>{data.counts.asBuyer}</b><span>As buyer</span></div>
              <div className="admin-detail-count"><b>{data.counts.asSeller}</b><span>As seller</span></div>
              <div className="admin-detail-count"><b>{data.counts.tickets}</b><span>Tickets</span></div>
              <div className="admin-detail-count"><b>{data.counts.sessions}</b><span>Sessions</span></div>
            </div>

            <dl className="admin-dl">
              <dt>Status</dt><dd><Pill label={data.status} /></dd>
              <dt>Roles</dt>
              <dd>
                <div className="admin-roletags">
                  {data.roles.length ? data.roles.map((r) => <span key={r} className="admin-roletag">{r}</span>) : <span className="admin-cell-muted">none</span>}
                </div>
              </dd>
              <dt>KYC</dt>
              <dd>
                <Pill label={data.verification.status} />
                {data.verification.level !== "NONE" && <span className="admin-cell-muted"> · {data.verification.level.toLowerCase()}</span>}
                {data.verification.reason && <div className="admin-cell-muted">{data.verification.reason}</div>}
              </dd>
              <dt>Legal name</dt><dd>{data.profile?.legalName || <span className="admin-cell-muted">—</span>}</dd>
              <dt>Phone</dt><dd>{data.profile?.phone || <span className="admin-cell-muted">—</span>}</dd>
              <dt>Country</dt><dd>{data.profile?.country || <span className="admin-cell-muted">—</span>}</dd>
              <dt>2FA</dt><dd>{data.mfaEnabled ? "Enabled" : <span className="admin-cell-muted">Not enabled</span>}</dd>
              <dt>Joined</dt><dd>{fmtDate(data.createdAt)}</dd>
            </dl>

            <div className="admin-modal-actions">
              <button type="button" className="admin-btn" onClick={onClose}>Close</button>
              <button type="button" className="admin-btn admin-btn-primary" onClick={onManage}>Manage roles &amp; status</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function ManageUserModal({ user, onClose, onSaved }: { user: UserRow; onClose: () => void; onSaved: () => void }) {
  const [roles, setRoles] = useState<string[]>(user.roles);
  const [status, setStatus] = useState(user.status);
  const [busy, setBusy] = useState<false | LoadState>(false);
  const [error, setError] = useState<string | null>(null);

  function toggleRole(role: string) {
    setRoles((current) => current.includes(role) ? current.filter((r) => r !== role) : [...current, role]);
  }

  async function save() {
    setBusy("loading");
    setError(null);
    try {
      const rolesChanged = roles.slice().sort().join(",") !== user.roles.slice().sort().join(",");
      if (rolesChanged) {
        await authedFetch(`/admin/users/${user.id}/roles`, { method: "PATCH", body: JSON.stringify({ roles }) });
      }
      if (status !== user.status) {
        await authedFetch(`/admin/users/${user.id}/status`, { method: "PATCH", body: JSON.stringify({ status }) });
      }
      onSaved();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn’t save changes.");
      setBusy(false);
    }
  }

  return (
    <div className="admin-modal-backdrop" role="dialog" aria-modal="true" aria-label={`Manage ${user.displayName}`}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="admin-modal">
        <h3>{user.displayName}</h3>
        <p className="admin-cell-muted">{user.email}</p>

        <div className="admin-field">
          <label>Roles</label>
          <div className="admin-roletags" role="group" aria-label="Roles">
            {ROLES.map((role) => (
              <label key={role} className="admin-modal-row" style={{ gap: ".4rem", padding: ".15rem .35rem", border: "1px solid rgb(var(--border))", borderRadius: ".4rem", cursor: "pointer" }}>
                <input type="checkbox" checked={roles.includes(role)} onChange={() => toggleRole(role)} />
                {role}
              </label>
            ))}
          </div>
        </div>

        <div className="admin-field">
          <label htmlFor="user-status">Account status</label>
          <select id="user-status" className="admin-select" value={status} onChange={(e) => setStatus(e.target.value)}>
            {SETTABLE_STATUS.map((s) => <option key={s} value={s}>{s.toLowerCase()}</option>)}
          </select>
        </div>

        {error && <p className="admin-error-text">{error}</p>}

        <div className="admin-modal-actions">
          <button type="button" className="admin-btn" onClick={onClose} disabled={busy === "loading"}>Cancel</button>
          <button type="button" className="admin-btn admin-btn-primary" onClick={save} disabled={busy === "loading"}>
            {busy === "loading" ? "Saving…" : "Save changes"}
          </button>
        </div>
      </div>
    </div>
  );
}
