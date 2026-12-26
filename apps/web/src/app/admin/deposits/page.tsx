"use client";

import { useEffect, useState } from "react";
import { confirmAction } from "@/lib/confirm";
import { authedFetch } from "@/lib/auth-store";
import { AdminFeedback, Pill, fmtDateTime, fmtMoney, useAdmin } from "@/components/admin/admin-core";
import { notifyError, notifySuccess } from "@/lib/notify";

interface BankAccount { bankName: string; accountName: string; accountNumber: string; instructions?: string }

interface DepositRow {
  id: string;
  reference: string;
  user: { id: string; displayName: string; email: string };
  senderName: string | null;
  declaredMinor: string;
  amountMinor: string;
  currency: string;
  status: string;
  rejectionReason: string | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
  createdAt: string;
}

const AMOUNT = /^\d{1,9}(\.\d{1,2})?$/;

function minorToInput(minor: string): string {
  const n = BigInt(minor);
  const kobo = n % 100n;
  return `${n / 100n}${kobo ? `.${kobo.toString().padStart(2, "0")}` : ""}`;
}

export default function AdminDepositsPage() {
  return (
    <>
      <div className="admin-page-intro">
        <h1>Deposits</h1>
        <p>Users fund their wallets by bank transfer to the account below. Check your bank statement for each reference, then confirm what arrived. Confirming credits the user’s wallet and can’t be undone. You can’t confirm your own deposits.</p>
      </div>
      <BankAccountPanel />
      <DepositsPanel />
    </>
  );
}

function BankAccountPanel() {
  const { data, status, reload } = useAdmin<{ bankAccount: BankAccount | null }>("/admin/settings/bank-account");
  const [form, setForm] = useState<BankAccount>({ bankName: "", accountName: "", accountNumber: "", instructions: "" });
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (data) {
      setForm({ instructions: "", ...(data.bankAccount ?? { bankName: "", accountName: "", accountNumber: "" }) });
      setEditing(!data.bankAccount);
    }
  }, [data]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!/^\d{10}$/.test(form.accountNumber.trim())) {
      setError("Account number must be 10 digits.");
      return;
    }
    if (data?.bankAccount && !(await confirmAction({
      title: "Change the receiving bank account?",
      body: `Every user will be told to pay into ${form.accountName}, ${form.accountNumber.trim()} (${form.bankName}).`,
    }))) return;
    setBusy(true);
    setError(null);
    try {
      await authedFetch("/admin/settings/bank-account", {
        method: "PUT",
        body: JSON.stringify({
          bankName: form.bankName,
          accountName: form.accountName,
          accountNumber: form.accountNumber.trim(),
          ...(form.instructions?.trim() ? { instructions: form.instructions.trim() } : {}),
        }),
      });
      notifySuccess("Bank account saved", { description: "Users now see these details on their Wallet page." });
      reload();
    } catch (err) {
      notifyError(err, "Couldn’t save the bank account. Try again.");
    } finally {
      setBusy(false);
    }
  }

  const set = (k: keyof BankAccount) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  return (
    <section className="admin-panel">
      <div className="admin-panel-head">
        <div><h2>Receiving bank account</h2><p>Shown to every user on their Wallet page</p></div>
        {data?.bankAccount && !editing && (
          <button type="button" className="admin-btn admin-btn-sm" onClick={() => setEditing(true)}>Change</button>
        )}
      </div>
      <div className="admin-panel-body">
        {status !== "ready" || !data ? (
          <AdminFeedback status={status} onRetry={reload} />
        ) : !editing && data.bankAccount ? (
          <dl className="admin-dl" style={{ marginTop: 0 }}>
            <dt>Bank</dt><dd>{data.bankAccount.bankName}</dd>
            <dt>Account name</dt><dd>{data.bankAccount.accountName}</dd>
            <dt>Account number</dt><dd className="admin-mono">{data.bankAccount.accountNumber}</dd>
            {data.bankAccount.instructions && (<><dt>Instructions</dt><dd>{data.bankAccount.instructions}</dd></>)}
          </dl>
        ) : (
          <form onSubmit={save}>
            {!data.bankAccount && (
              <p className="admin-cell-muted" style={{ fontSize: ".85rem" }}>
                No account is set, so users can’t fund their wallets yet. Add the account you want payments sent to.
              </p>
            )}
            <div className="admin-field">
              <label htmlFor="bank-name">Bank name</label>
              <input id="bank-name" className="admin-input" required minLength={2} maxLength={80} value={form.bankName} onChange={set("bankName")} />
            </div>
            <div className="admin-field">
              <label htmlFor="account-name">Account name</label>
              <input id="account-name" className="admin-input" required minLength={2} maxLength={120} value={form.accountName} onChange={set("accountName")} />
            </div>
            <div className="admin-field">
              <label htmlFor="account-number">Account number (NUBAN)</label>
              <input id="account-number" className="admin-input admin-mono" required inputMode="numeric" pattern="\d{10}" maxLength={10}
                value={form.accountNumber} onChange={set("accountNumber")} />
            </div>
            <div className="admin-field">
              <label htmlFor="instructions">Instructions for users (optional)</label>
              <textarea id="instructions" className="admin-textarea" rows={2} maxLength={500}
                placeholder="e.g. Transfers are confirmed within 2 hours on business days."
                value={form.instructions ?? ""} onChange={set("instructions")} />
            </div>
            {error && <p className="admin-error-text" style={{ marginTop: ".75rem" }}>{error}</p>}
            <div className="admin-modal-actions">
              {data.bankAccount && (
                <button type="button" className="admin-btn" disabled={busy}
                  onClick={() => { setEditing(false); setError(null); reload(); }}>Cancel</button>
              )}
              <button type="submit" className="admin-btn admin-btn-primary" disabled={busy}>{busy ? "Saving…" : "Save account"}</button>
            </div>
          </form>
        )}
      </div>
    </section>
  );
}

function DepositsPanel() {
  const [filter, setFilter] = useState<"PENDING" | "ALL">("PENDING");
  const { data, status, reload } = useAdmin<DepositRow[]>(`/admin/deposits?status=${filter}`);
  const [reviewing, setReviewing] = useState<{ row: DepositRow; action: "confirm" | "reject" } | null>(null);

  return (
    <section className="admin-panel">
      <div className="admin-panel-head">
        <div><h2>Bank transfers</h2><p>{filter === "PENDING" ? "Waiting for you to confirm, oldest first" : "All bank transfers, newest first"}</p></div>
        <select className="admin-select" value={filter} aria-label="Show"
          onChange={(e) => setFilter(e.target.value as "PENDING" | "ALL")}>
          <option value="PENDING">Awaiting confirmation</option>
          <option value="ALL">All</option>
        </select>
      </div>

      {status !== "ready" || !data ? (
        <AdminFeedback status={status} onRetry={reload} />
      ) : data.length === 0 ? (
        <div className="admin-empty">{filter === "PENDING" ? "No transfers waiting. You’re all caught up." : "No bank transfers yet."}</div>
      ) : (
        <div className="admin-table-scroll">
          <table className="admin-table">
            <thead>
              <tr><th>Reference</th><th>User</th><th>Sender name</th><th>Amount</th><th>Status</th><th>Filed</th><th></th></tr>
            </thead>
            <tbody>
              {data.map((d) => (
                <tr key={d.id}>
                  <td className="admin-mono admin-cell-strong">{d.reference}</td>
                  <td>
                    <div className="admin-cell-strong">{d.user.displayName}</div>
                    <div className="admin-cell-muted">{d.user.email}</div>
                  </td>
                  <td>{d.senderName ?? "—"}</td>
                  <td className="admin-nowrap admin-mono admin-cell-strong">
                    {fmtMoney(d.amountMinor, d.currency)}
                    {d.status === "SUCCEEDED" && d.declaredMinor !== d.amountMinor && (
                      <div className="admin-cell-muted">declared {fmtMoney(d.declaredMinor, d.currency)}</div>
                    )}
                  </td>
                  <td>
                    <Pill label={d.status} />
                    {d.reviewedBy && <div className="admin-cell-muted">by {d.reviewedBy}</div>}
                    {d.rejectionReason && <div className="admin-cell-muted">{d.rejectionReason}</div>}
                  </td>
                  <td className="admin-nowrap admin-cell-muted">{fmtDateTime(d.createdAt)}</td>
                  <td className="admin-nowrap">
                    {d.status === "PENDING" && (
                      <div style={{ display: "flex", gap: ".4rem" }}>
                        <button type="button" className="admin-btn admin-btn-primary admin-btn-sm"
                          onClick={() => setReviewing({ row: d, action: "confirm" })}>Confirm</button>
                        <button type="button" className="admin-btn admin-btn-sm"
                          onClick={() => setReviewing({ row: d, action: "reject" })}>Reject</button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {reviewing && (
        <ReviewModal row={reviewing.row} action={reviewing.action}
          onClose={() => setReviewing(null)} onDone={() => { setReviewing(null); reload(); }} />
      )}
    </section>
  );
}

function ReviewModal({ row, action, onClose, onDone }: {
  row: DepositRow; action: "confirm" | "reject"; onClose: () => void; onDone: () => void;
}) {
  const [amount, setAmount] = useState(minorToInput(row.declaredMinor));
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const confirming = action === "confirm";

  async function submit() {
    const clean = amount.trim().replace(/,/g, "");
    if (confirming && (!AMOUNT.test(clean) || Number(clean) <= 0)) { setError("Enter the amount that arrived."); return; }
    if (!confirming && reason.trim().length < 3) { setError("Give the user a reason."); return; }
    setError(null);
    const yes = await confirmAction(confirming
      ? {
          title: "Approve this deposit?",
          body: `${fmtMoney(Math.round(Number(clean) * 100), row.currency)} will be added to ${row.user.displayName}’s wallet. This can’t be undone.`,
        }
      : { title: "Reject this transfer?", body: `${row.user.displayName} will be told why, and nothing is added to their wallet.`, danger: true });
    if (!yes) return;
    setBusy(true);
    try {
      await authedFetch(`/admin/deposits/${row.id}/${action}`, {
        method: "POST",
        body: JSON.stringify(confirming ? { amount: clean } : { reason: reason.trim() }),
      });
      notifySuccess(confirming ? "Deposit confirmed" : "Deposit rejected", {
        description: confirming
          ? `${fmtMoney(Math.round(Number(amount.trim().replace(/,/g, "")) * 100), row.currency)} credited to ${row.user.displayName}.`
          : `${row.user.displayName} has been told why.`,
      });
      onDone();
    } catch (err) {
      notifyError(err, `Couldn’t ${action} this deposit. Try again.`);
      setBusy(false);
    }
  }

  return (
    <div className="admin-modal-backdrop" role="dialog" aria-modal="true" aria-label={confirming ? "Confirm deposit" : "Reject deposit"}
      onClick={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
      <div className="admin-modal">
        <h3>{confirming ? "Confirm money received" : "Reject transfer"}</h3>
        <dl className="admin-dl">
          <dt>Reference</dt><dd className="admin-mono">{row.reference}</dd>
          <dt>User</dt><dd>{row.user.displayName} · {row.user.email}</dd>
          <dt>Sender name</dt><dd>{row.senderName ?? "—"}</dd>
          <dt>Declared</dt><dd className="admin-mono">{fmtMoney(row.declaredMinor, row.currency)}</dd>
        </dl>
        {confirming ? (
          <div className="admin-field">
            <label htmlFor="received">Amount received (₦)</label>
            <input id="received" className="admin-input admin-mono" inputMode="decimal" value={amount}
              onChange={(e) => setAmount(e.target.value)} />
            <span className="admin-cell-muted">Change this only if a different amount arrived. The wallet is credited with this amount.</span>
          </div>
        ) : (
          <div className="admin-field">
            <label htmlFor="reason">Reason (shown to the user)</label>
            <input id="reason" className="admin-input" maxLength={300} value={reason}
              placeholder="e.g. No transfer with this reference arrived" onChange={(e) => setReason(e.target.value)} />
          </div>
        )}
        {error && <p className="admin-error-text" style={{ marginTop: ".75rem" }}>{error}</p>}
        <div className="admin-modal-actions">
          <button type="button" className="admin-btn" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="button" className={`admin-btn ${confirming ? "admin-btn-primary" : "admin-btn-danger"}`} onClick={submit} disabled={busy}>
            {busy ? "Saving…" : confirming ? "Confirm and credit wallet" : "Reject"}
          </button>
        </div>
      </div>
    </div>
  );
}
