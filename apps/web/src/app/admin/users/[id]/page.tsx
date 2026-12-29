"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { ROLES } from "@escrow/core";
import { authedFetch } from "@/lib/auth-store";
import { notifyError, notifySuccess } from "@/lib/notify";
import { WorkspaceAvatar } from "@/components/dashboard/workspace-avatar";
import { EmailComposer } from "@/components/admin/email-composer";
import { AdminFeedback, Pill, fmtDate, fmtMoney, useAdmin } from "@/components/admin/admin-core";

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
  deals: {
    id: string;
    reference: string;
    title: string;
    role: "BUYER" | "SELLER";
    state: string;
    amountMinor: string;
    currency: string;
    updatedAt: string;
  }[];
}

const SETTABLE_STATUS = ["ACTIVE", "RESTRICTED", "DEACTIVATED"] as const;
const none = <span className="admin-cell-muted">—</span>;

export default function AdminUserPage() {
  const { id } = useParams<{ id: string }>();
  const { data: user, status, reload } = useAdmin<UserDetail>(`/admin/users/${id}`);

  return (
    <>
      <div><Link href="/admin/users" className="admin-link">Back to users</Link></div>
      {/* Keep showing the page while it refreshes after a change. */}
      {!user ? (
        <section className="admin-panel"><AdminFeedback status={status} onRetry={reload} /></section>
      ) : (
        <>
          <section className="admin-panel">
            <div className="admin-panel-body">
              <div className="admin-detail-head">
                <WorkspaceAvatar name={user.displayName} avatarUrl={user.avatarUrl} />
                <div className="min-w-0 flex-1">
                  <h2 className="break-words font-display text-xl font-bold">{user.displayName}</h2>
                  <p className="admin-cell-muted break-all">{user.email}</p>
                </div>
                <Pill label={user.status} />
              </div>
              <div className="admin-detail-counts">
                <div className="admin-detail-count"><b>{user.counts.asBuyer}</b><span>As buyer</span></div>
                <div className="admin-detail-count"><b>{user.counts.asSeller}</b><span>As seller</span></div>
                <div className="admin-detail-count"><b>{user.counts.tickets}</b><span>Tickets</span></div>
                <div className="admin-detail-count"><b>{user.counts.sessions}</b><span>Sessions</span></div>
              </div>
            </div>
          </section>

          <div className="admin-grid-2 items-start">
            <section className="admin-panel">
              <div className="admin-panel-head"><h2>Information</h2></div>
              <div className="admin-panel-body">
                <dl className="admin-dl" style={{ marginTop: 0 }}>
                  <dt>Email</dt><dd>{user.emailVerified ? "Verified" : "Not verified"}</dd>
                  <dt>Legal name</dt><dd>{user.profile?.legalName || none}</dd>
                  <dt>Phone</dt><dd>{user.profile?.phone || none}</dd>
                  <dt>Country</dt><dd>{user.profile?.country || none}</dd>
                  <dt>KYC</dt>
                  <dd>
                    <Pill label={user.verification.status} />
                    {user.verification.level !== "NONE" && <span className="admin-cell-muted"> · {user.verification.level.toLowerCase()}</span>}
                    {user.verification.reason && <div className="admin-cell-muted">{user.verification.reason}</div>}
                  </dd>
                  <dt>2FA</dt><dd>{user.mfaEnabled ? "Enabled" : "Not enabled"}</dd>
                  <dt>Joined</dt><dd>{fmtDate(user.createdAt)}</dd>
                </dl>
              </div>
            </section>

            {/* Remounted when the saved values change, so the form always starts from them. */}
            <ManagePanel key={`${user.status}:${user.roles.join()}`} user={user} onSaved={reload} />
          </div>

          <section className="admin-panel">
            <div className="admin-panel-head">
              <h2>Deals</h2>
              <p>{user.deals.length < user.counts.asBuyer + user.counts.asSeller ? `Latest ${user.deals.length}` : ""}</p>
            </div>
            {user.deals.length === 0 ? (
              <div className="admin-empty">No deals yet.</div>
            ) : (
              <div className="admin-table-scroll">
                <table className="admin-table">
                  <thead><tr><th>Deal</th><th>Role</th><th>Amount</th><th>Status</th><th>Updated</th></tr></thead>
                  <tbody>
                    {user.deals.map((d) => (
                      <tr key={d.id}>
                        <td>
                          <div className="admin-cell-strong">{d.title}</div>
                          <div className="admin-cell-muted">{d.reference}</div>
                        </td>
                        <td>{d.role === "BUYER" ? "Buyer" : "Seller"}</td>
                        <td className="admin-nowrap">{fmtMoney(d.amountMinor, d.currency)}</td>
                        <td><Pill label={d.state} /></td>
                        <td className="admin-nowrap admin-cell-muted">{fmtDate(d.updatedAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="admin-panel">
            <div className="admin-panel-head"><h2>Email {user.displayName}</h2><p>{user.email}</p></div>
            <div className="admin-panel-body">
              <EmailComposer recipients={{ audience: "SELECTED", userIds: [user.id] }} count={1} />
            </div>
          </section>

          <DeletePanel user={user} />
        </>
      )}
    </>
  );
}

function ManagePanel({ user, onSaved }: { user: UserDetail; onSaved: () => void }) {
  const [roles, setRoles] = useState<string[]>(user.roles);
  const [status, setStatus] = useState(user.status);
  const [busy, setBusy] = useState(false);
  const rolesChanged = roles.slice().sort().join() !== user.roles.slice().sort().join();
  const changed = rolesChanged || status !== user.status;

  function toggleRole(role: string) {
    setRoles((current) => current.includes(role) ? current.filter((r) => r !== role) : [...current, role]);
  }

  async function save() {
    setBusy(true);
    try {
      if (rolesChanged) {
        await authedFetch(`/admin/users/${user.id}/roles`, { method: "PATCH", body: JSON.stringify({ roles }) });
      }
      if (status !== user.status) {
        await authedFetch(`/admin/users/${user.id}/status`, { method: "PATCH", body: JSON.stringify({ status }) });
      }
      notifySuccess("User updated", { description: user.displayName });
    } catch (err) {
      notifyError(err, "Couldn’t save changes. Try again.");
    } finally {
      setBusy(false);
      // Also after a failure: the roles may have been saved before the status wasn't.
      onSaved();
    }
  }

  return (
    <section className="admin-panel">
      <div className="admin-panel-head"><h2>Roles and status</h2></div>
      <div className="admin-panel-body">
        <div className="admin-roletags" role="group" aria-label="Roles">
          {ROLES.map((role) => (
            <label key={role} className="admin-modal-row" style={{ gap: ".4rem", padding: ".15rem .35rem", border: "1px solid rgb(var(--border))", borderRadius: ".4rem", cursor: "pointer" }}>
              <input type="checkbox" checked={roles.includes(role)} onChange={() => toggleRole(role)} />
              {role}
            </label>
          ))}
        </div>
        <div className="admin-field">
          <label htmlFor="user-status">Account status</label>
          <select id="user-status" className="admin-select" value={status} onChange={(e) => setStatus(e.target.value)}>
            {SETTABLE_STATUS.map((s) => <option key={s} value={s}>{s.toLowerCase()}</option>)}
          </select>
        </div>
        <div className="admin-modal-actions">
          <button type="button" className="admin-btn admin-btn-primary" onClick={save} disabled={busy || !changed}>
            {busy ? "Saving…" : "Save changes"}
          </button>
        </div>
      </div>
    </section>
  );
}

function DeletePanel({ user }: { user: UserDetail }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [confirmEmail, setConfirmEmail] = useState("");
  const [busy, setBusy] = useState(false);

  async function deleteAccount() {
    setBusy(true);
    try {
      await authedFetch(`/admin/users/${user.id}`, { method: "DELETE" });
      notifySuccess("Account deleted", { description: user.email });
      router.replace("/admin/users");
    } catch (err) {
      notifyError(err, "Couldn’t delete the account. Try again.");
      setBusy(false);
    }
  }

  return (
    <section className="admin-panel">
      <div className="admin-panel-head"><h2>Delete account</h2></div>
      <form className="admin-panel-body" onSubmit={(e) => { e.preventDefault(); void deleteAccount(); }}>
        <p className="admin-cell-muted">
          {open
            ? "This can’t be undone. Their name, email, profile and logins are erased, and any unpaid deals are cancelled. Past deals and payments stay on record as “Deleted user”."
            : "Permanently erases this person’s details. To block them for now, set the status to deactivated instead."}
        </p>
        {open ? (
          <>
            <div className="admin-field" style={{ maxWidth: "28rem" }}>
              <label htmlFor="confirm-email">Type {user.email} to confirm</label>
              <input id="confirm-email" className="admin-input" autoComplete="off" spellCheck={false} autoFocus
                value={confirmEmail} onChange={(e) => setConfirmEmail(e.target.value)} />
            </div>
            <div className="admin-modal-actions" style={{ justifyContent: "flex-start" }}>
              <button type="submit" className="admin-btn admin-btn-danger"
                disabled={busy || confirmEmail.trim().toLowerCase() !== user.email.toLowerCase()}>
                {busy ? "Deleting…" : "Delete account"}
              </button>
              <button type="button" className="admin-btn" onClick={() => { setOpen(false); setConfirmEmail(""); }} disabled={busy}>Cancel</button>
            </div>
          </>
        ) : (
          <button type="button" className="admin-btn admin-btn-sm" style={{ color: "rgb(var(--danger))", marginTop: ".75rem" }}
            onClick={() => setOpen(true)}>Delete account…</button>
        )}
      </form>
    </section>
  );
}
