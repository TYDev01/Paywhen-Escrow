"use client";

import { useState } from "react";
import { WorkspaceIcon } from "@/components/dashboard/workspace-icon";
import { FundWalletModal, fmtNaira, useWallet } from "@/components/dashboard/wallet";

function fmtDateTime(iso: string): string {
  return new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

export default function WalletPage() {
  const { wallet, status, setWallet } = useWallet();
  const [fundOpen, setFundOpen] = useState(false);

  return (
    <div className="workspace-content">
      <header className="workspace-page-heading">
        <div>
          <h1>Wallet</h1>
          <p>Fund your account and review your top-up history.</p>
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
          {wallet && !wallet.fundingEnabled && (
            <p className="mt-3 text-sm text-black/70">{wallet.reason ?? "Funding is not configured."}</p>
          )}
          {wallet?.testMode && (
            <p className="mt-3 text-xs text-black/70">Funds added here are test money for trying out the platform — no real payment is taken.</p>
          )}
        </div>
      </section>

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
                <tr><th scope="col">Reference</th><th scope="col">Amount</th><th scope="col">Status</th><th scope="col">Date</th></tr>
              </thead>
              <tbody>
                {wallet.deposits.map((d) => (
                  <tr key={d.id}>
                    <th scope="row" className="font-mono text-sm">{d.reference}</th>
                    <td data-label="Amount" className="whitespace-nowrap font-semibold tabular-nums">{fmtNaira(d.amountMinor)}</td>
                    <td data-label="Status">
                      <span className="inline-flex rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-medium text-emerald-900">
                        {d.status.toLowerCase()}
                      </span>
                    </td>
                    <td data-label="Date" className="whitespace-nowrap text-fg-muted">{fmtDateTime(d.createdAt)}</td>
                  </tr>
                ))}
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
