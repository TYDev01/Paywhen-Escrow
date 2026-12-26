"use client";

import { useState } from "react";
import { confirmAction } from "@/lib/confirm";
import { authedFetch } from "@/lib/auth-store";
import { WorkspaceIcon } from "@/components/dashboard/workspace-icon";
import {
  BankAccountCard,
  FundWalletModal,
  depositStatus,
  fmtNaira,
  useWallet,
  type Wallet,
} from "@/components/dashboard/wallet";
import { notifyError, notifySuccess } from "@/lib/notify";

function fmtDateTime(iso: string): string {
  return new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

export default function WalletPage() {
  const { wallet, status, setWallet } = useWallet();
  const [fundOpen, setFundOpen] = useState(false);
  const [cancelling, setCancelling] = useState<string | null>(null);
  const pending = wallet?.deposits.filter((d) => d.status === "PENDING") ?? [];

  async function cancelDeposit(id: string, reference: string) {
    if (!(await confirmAction({
      title: "Cancel this transfer notice?",
      body: `${reference}: only do this if you didn’t send the money.`,
      danger: true,
    }))) return;
    setCancelling(id);
    try {
      setWallet(await authedFetch<Wallet>(`/wallet/deposits/${id}/cancel`, { method: "POST" }));
      notifySuccess("Transfer cancelled", { description: reference });
    } catch (err) {
      notifyError(err, "Couldn’t cancel this transfer. Try again.");
    } finally {
      setCancelling(null);
    }
  }

  return (
    <div className="workspace-content">
      <header className="workspace-page-heading">
        <div>
          <h1>Wallet</h1>
          <p>Fund your account and track your top-ups.</p>
        </div>
      </header>

      {/* Balance — yellow card (app mockup) */}
      <section className="relative overflow-hidden rounded-3xl bg-primary p-6 text-black shadow-[0_20px_50px_rgba(255,214,10,0.35)]" aria-label="Wallet balance">
        <svg className="pointer-events-none absolute -right-12 -top-12 opacity-100" width="200" height="200" viewBox="0 0 200 200" aria-hidden="true">
          <circle cx="100" cy="100" r="80" fill="none" stroke="#000" strokeOpacity="0.08" strokeWidth="30" />
        </svg>
        <div className="relative">
          <p className="flex items-center gap-2 text-sm font-semibold text-black/70">
            Available balance
            {wallet?.testMode && (
              <span className="rounded bg-black/15 px-1.5 py-0.5 text-[0.65rem] font-semibold">Test mode</span>
            )}
          </p>
          <p className="mt-1.5 font-display text-[2.6rem] font-bold leading-none tracking-tight tabular-nums">
            {status === "ready" && wallet ? fmtNaira(wallet.balanceMinor) : "—"}
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => setFundOpen(true)}
              disabled={!wallet?.fundingEnabled}
              className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-black px-6 text-[0.95rem] font-semibold text-white transition active:scale-[0.97] disabled:opacity-50"
            >
              <WorkspaceIcon name="plus" className="size-4" /> Fund account
            </button>
          </div>
          {pending.length > 0 && (
            <p className="mt-3 text-sm font-medium text-black/75">
              {fmtNaira(pending.reduce((sum, d) => sum + BigInt(d.declaredMinor), 0n))} awaiting confirmation
            </p>
          )}
          {wallet && !wallet.fundingEnabled && (
            <p className="mt-3 text-sm text-black/70">{wallet.reason ?? "Funding is not configured."}</p>
          )}
          {wallet?.testMode && (
            <p className="mt-3 text-xs text-black/70">Funds added here are test money for trying out the platform — no real payment is taken.</p>
          )}
        </div>
      </section>

      {wallet?.fundingMethod === "bank_transfer" && wallet.bankAccount && (
        <section className="workspace-panel mt-5" aria-label="Bank transfer details">
          <div className="workspace-panel-heading"><h2 className="font-display font-bold">Fund by bank transfer</h2></div>
          <div className="workspace-panel-body">
            <ol className="mb-4 list-decimal space-y-1 pl-5 text-sm text-fg-muted">
              <li>Tap <strong className="text-fg">Fund account</strong> and enter the amount to get your payment reference.</li>
              <li>Transfer that amount to the account below, with the reference as the narration.</li>
              <li>We confirm the money arrived and credit your wallet. You’ll be notified.</li>
            </ol>
            <BankAccountCard account={wallet.bankAccount} />
          </div>
        </section>
      )}

      {/* History */}
      <section className="workspace-panel mt-5" aria-label="Deposit history">
        <div className="workspace-panel-heading"><h2 className="font-display font-bold">Top-up history</h2></div>
        {status === "loading" ? (
          <div className="workspace-panel-body text-sm text-fg-muted">Loading…</div>
        ) : status === "error" ? (
          <div className="workspace-panel-body text-sm text-fg-muted">Couldn’t load your wallet.</div>
        ) : !wallet || wallet.deposits.length === 0 ? (
          <div className="workspace-panel-body text-sm text-fg-muted">No top-ups yet. Fund your account to get started.</div>
        ) : (
          <div className="workspace-table-scroll">
            <table className="workspace-table" aria-label="Deposits">
              <thead>
                <tr><th scope="col">Reference</th><th scope="col">Amount</th><th scope="col">Status</th><th scope="col">Date</th><th scope="col"><span className="sr-only">Actions</span></th></tr>
              </thead>
              <tbody>
                {wallet.deposits.map((d) => {
                  const st = depositStatus(d.status);
                  const adjusted = d.status === "SUCCEEDED" && d.declaredMinor !== d.amountMinor;
                  return (
                    <tr key={d.id}>
                      <th scope="row" className="font-mono text-sm">{d.reference}</th>
                      <td data-label="Amount" className="whitespace-nowrap font-semibold tabular-nums">
                        {fmtNaira(d.amountMinor)}
                        {adjusted && <div className="text-xs font-normal text-fg-muted">You entered {fmtNaira(d.declaredMinor)}</div>}
                      </td>
                      <td data-label="Status">
                        <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${st.tone}`}>{st.label}</span>
                        {d.status === "REJECTED" && d.rejectionReason && (
                          <div className="mt-1 max-w-xs text-xs text-fg-muted">{d.rejectionReason}</div>
                        )}
                      </td>
                      <td data-label="Date" className="whitespace-nowrap text-fg-muted">{fmtDateTime(d.createdAt)}</td>
                      <td data-label="">
                        {d.status === "PENDING" && d.provider === "bank_transfer" && (
                          <button type="button" onClick={() => cancelDeposit(d.id, d.reference)} disabled={cancelling === d.id}
                            className="text-sm font-semibold text-fg-muted underline hover:text-fg disabled:opacity-50">
                            {cancelling === d.id ? "Cancelling…" : "Cancel"}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {fundOpen && wallet && (
        <FundWalletModal wallet={wallet} onClose={() => setFundOpen(false)}
          onFunded={(w) => { setWallet(w); setFundOpen(false); }} />
      )}
    </div>
  );
}
