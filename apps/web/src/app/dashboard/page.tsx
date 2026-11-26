"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { useWorkspaceAccount } from "@/components/dashboard/workspace-shell";
import { WorkspaceIcon, type WorkspaceIconName } from "@/components/dashboard/workspace-icon";
import { CreateEscrowModal } from "@/components/dashboard/create-escrow-modal";
import { EscrowShareCard } from "@/components/dashboard/escrow-share-card";
import { FundWalletModal, fmtNaira, useWallet } from "@/components/dashboard/wallet";
import {
  displayAmount,
  useTransactions,
  type TransactionSummary,
} from "@/components/dashboard/transactions";

const BVN_KEY = "escrow.bvnBannerDismissed";

const HOLDING = new Set(["FUNDED", "IN_PROGRESS", "DELIVERED", "INSPECTION", "RELEASE_PENDING", "RELEASE_PROCESSING"]);
const AWAITING = new Set(["DRAFT", "PENDING_COUNTERPARTY_ACCEPTANCE", "AWAITING_PAYMENT", "PAYMENT_PROCESSING"]);

function dominantCurrency(records: TransactionSummary[]): string {
  if (!records.length) return "NGN";
  const tally = new Map<string, number>();
  for (const r of records) tally.set(r.currency, (tally.get(r.currency) ?? 0) + 1);
  return [...tally.entries()].sort((a, b) => b[1] - a[1])[0][0];
}

const STAT_TILES: { key: string; label: string; hint: string; icon: WorkspaceIconName; chip: string }[] = [
  { key: "holding", label: "Holding funds", hint: "Paid, awaiting delivery", icon: "open", chip: "bg-surface-muted text-fg-muted" },
  { key: "disputed", label: "Disputed", hint: "Needs your response", icon: "dispute", chip: "bg-warning text-white" },
  { key: "awaiting", label: "Awaiting payment", hint: "Link sent, unpaid", icon: "arrow", chip: "bg-surface-muted text-fg-muted" },
  { key: "completed", label: "Completed", hint: "Settled to your wallet", icon: "check", chip: "bg-success text-white" },
];

const QUICK_ACTIONS: { label: string; hint: string; icon: WorkspaceIconName; box: string; href?: string; soon?: boolean }[] = [
  { label: "Make payment", hint: "Pay with a seller’s payment ID", icon: "card", box: "bg-primary", href: "/dashboard/buy" },
  { label: "Transfer", hint: "Send to a bank or wallet", icon: "send", box: "bg-violet-600", soon: true },
  { label: "Wallet whitelist", hint: "Addresses that skip extra checks", icon: "verify", box: "bg-emerald-600", soon: true },
];

export default function DashboardPage() {
  const account = useWorkspaceAccount();
  const { data } = useTransactions();
  const [showBvn, setShowBvn] = useState(true);
  const [hideBalance, setHideBalance] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [createdId, setCreatedId] = useState<string | null>(null);
  const { wallet, setWallet } = useWallet();
  const [fundOpen, setFundOpen] = useState(false);

  // BVN banner dismissal is per-viewer.
  useEffect(() => {
    try {
      if (localStorage.getItem(BVN_KEY) === "true") setShowBvn(false);
    } catch {
      /* ignore */
    }
  }, []);

  const records = data.status === "ready" ? data.records : [];
  const currency = dominantCurrency(records);
  const counts = {
    holding: records.filter((r) => HOLDING.has(r.state)).length,
    disputed: records.filter((r) => r.state === "DISPUTED").length,
    awaiting: records.filter((r) => AWAITING.has(r.state)).length,
    completed: records.filter((r) => r.state === "COMPLETED").length,
  };
  const heldMinor = records
    .filter((r) => HOLDING.has(r.state) && r.currency === currency)
    .reduce((acc, r) => acc + BigInt(r.amountMinor), 0n);
  const held = displayAmount(heldMinor.toString(), currency);
  const available = fmtNaira(wallet?.balanceMinor ?? "0");
  const total = available; // spendable wallet balance (NGN)

  const mask = (value: string) => (hideBalance ? "••••••" : value);

  function dismissBvn() {
    setShowBvn(false);
    try { localStorage.setItem(BVN_KEY, "true"); } catch { /* ignore */ }
  }

  return (
    <div className="workspace-content">
      {showBvn && (
        <div className="mb-5 flex flex-wrap items-center gap-3 rounded-xl border border-border bg-surface p-4">
          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-warning/15 text-warning">
            <WorkspaceIcon name="dispute" className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-display font-semibold">Add your BVN</p>
            <p className="text-sm text-fg-muted">Verify your identity with your Bank Verification Number to unlock the full features of your account.</p>
          </div>
          <Button asChild size="sm"><Link href="/dashboard/kyc">Add BVN</Link></Button>
          <button type="button" aria-label="Dismiss" onClick={dismissBvn} className="grid size-8 place-items-center rounded-md text-fg-muted hover:bg-surface-muted">
            <WorkspaceIcon name="close" className="size-4" />
          </button>
        </div>
      )}

      <header className="workspace-page-heading">
        <div>
          <h1>Overview</h1>
          <p>Your balances, escrows and recent activity.</p>
        </div>
      </header>

      {createdId && (
        <EscrowShareCard reference={createdId} onDismiss={() => setCreatedId(null)} />
      )}

      {/* Balance + create-escrow promo */}
      <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
        <section className="workspace-panel" aria-labelledby="balance-title">
          <div className="workspace-panel-body">
            <div className="flex items-start justify-between">
              <div>
                <p id="balance-title" className="flex items-center gap-2 text-sm text-fg-muted">
                  Wallet balance
                  {wallet?.testMode && (
                    <span className="rounded bg-warning/15 px-1.5 py-0.5 text-[0.65rem] font-semibold text-warning">Test mode</span>
                  )}
                </p>
                <p className="mt-1 font-display text-4xl font-bold tracking-tight tabular-nums">{mask(total)}</p>
              </div>
              <button type="button" aria-label={hideBalance ? "Show balance" : "Hide balance"} onClick={() => setHideBalance((v) => !v)}
                className="grid size-9 place-items-center rounded-md text-fg-muted hover:bg-surface-muted">
                <WorkspaceIcon name={hideBalance ? "eyeoff" : "eye"} className="size-5" />
              </button>
            </div>
            <div className="mt-4 h-1.5 w-full rounded-full bg-primary" />
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <BalanceStat icon="wallet" label="Available to spend" value={mask(available)} chip="bg-primary/10 text-primary" />
              <BalanceStat icon="lock" label="Held in escrow" value={mask(held)} hint="Released when buyers confirm delivery" chip="bg-primary/10 text-primary" />
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <Button size="sm" onClick={() => setFundOpen(true)} disabled={!wallet?.fundingEnabled}>
                <WorkspaceIcon name="plus" className="size-4" /> Fund account
              </Button>
              <Link href="/dashboard/wallet" className="text-sm font-semibold text-primary hover:underline">View wallet</Link>
              {wallet && !wallet.fundingEnabled && (
                <span className="text-xs text-fg-muted">{wallet.reason ?? "Funding is not configured."}</span>
              )}
            </div>
          </div>
        </section>

        <section className="dashboard-create-card">
          <svg className="dashboard-create-art" viewBox="0 0 300 200" preserveAspectRatio="none" aria-hidden="true">
            <path d="M-10 130 C 60 70, 110 170, 180 110 S 300 70, 330 120" />
            <path d="M-10 80 C 70 140, 130 40, 200 95 S 310 150, 340 85" />
            <path d="M-10 160 C 80 120, 160 190, 240 125 S 320 95, 350 150" />
            <circle cx="90" cy="95" r="3" />
            <circle cx="200" cy="105" r="3" />
            <circle cx="150" cy="150" r="3" />
          </svg>
          <div className="relative z-10">
            <span className="grid size-9 place-items-center rounded-lg bg-white/15"><WorkspaceIcon name="verify" className="size-5" /></span>
            <h2 className="mt-3 font-display text-xl font-bold">Create escrow</h2>
            <p className="mt-1 text-sm text-white/85">Share a link, hold the payment safely, and release it when the buyer confirms.</p>
            <Button variant="accent" className="mt-4 w-full" onClick={() => setModalOpen(true)}>
              <WorkspaceIcon name="plus" className="size-4" /> New escrow
            </Button>
          </div>
        </section>
      </div>

      {/* Your escrows */}
      <div className="mt-7 flex items-center justify-between">
        <h2 className="font-display text-lg font-bold">Your escrows</h2>
        <Link href="/dashboard/transactions" className="workspace-text-link">Manage</Link>
      </div>
      <dl className="mt-3 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {STAT_TILES.map((t) => (
          <div key={t.key} className="workspace-panel workspace-metric">
            <div>
              <span className={`grid size-9 place-items-center rounded-lg ${t.chip}`}><WorkspaceIcon name={t.icon} className="size-5" /></span>
              <dt className="mt-3">{t.label}</dt>
              <dd className="!text-3xl">{data.status === "ready" ? counts[t.key as keyof typeof counts] : "—"}</dd>
              <p className="mt-1 text-xs text-fg-muted">{t.hint}</p>
            </div>
          </div>
        ))}
      </dl>

      {/* Quick actions */}
      <h2 className="mt-7 font-display text-lg font-bold">Quick actions</h2>
      <div className="mt-3 grid gap-4 sm:grid-cols-3">
        {QUICK_ACTIONS.map((a) => {
          const body = (
            <>
              <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-white/15 text-white"><WorkspaceIcon name={a.icon} className="size-5" /></span>
              <span className="min-w-0">
                <span className="flex items-center gap-2 font-display font-semibold">
                  {a.label}
                  {a.soon && <span className="rounded-full bg-white/20 px-1.5 py-0.5 text-[0.65rem] font-semibold text-white">Soon</span>}
                </span>
                <span className="block text-sm text-white/80">{a.hint}</span>
              </span>
            </>
          );
          const cls = `flex items-center gap-3 rounded-xl p-4 text-left text-white ${a.box}`;
          return a.href ? (
            <Link key={a.label} href={a.href} className={`${cls} transition-all hover:brightness-105`}>{body}</Link>
          ) : (
            <div key={a.label} className={`${cls} opacity-95`} aria-disabled>{body}</div>
          );
        })}
      </div>

      {/* Report */}
      <ReportCard records={records} currency={currency} />

      {modalOpen && (
        <CreateEscrowModal onClose={() => setModalOpen(false)} onCreated={(id) => { setModalOpen(false); setCreatedId(id); }} />
      )}

      {fundOpen && wallet && (
        <FundWalletModal wallet={wallet} onClose={() => setFundOpen(false)}
          onFunded={(w) => { setWallet(w); setFundOpen(false); }} />
      )}
    </div>
  );
}

function BalanceStat({ icon, label, value, hint, chip }: { icon: WorkspaceIconName; label: string; value: string; hint?: string; chip: string }) {
  return (
    <div className="flex items-start gap-3 rounded-lg border border-border bg-bg p-3">
      <span className={`grid size-9 shrink-0 place-items-center rounded-lg ${chip}`}><WorkspaceIcon name={icon} className="size-5" /></span>
      <div className="min-w-0">
        <p className="text-xs text-fg-muted">{label}</p>
        <p className="font-display text-lg font-bold tabular-nums">{value}</p>
        {hint && <p className="mt-0.5 text-xs text-fg-muted">{hint}</p>}
      </div>
    </div>
  );
}

// ------- Report (sales vs purchases) -------

type ReportMode = "year" | "6m" | "table";

function buildReport(records: TransactionSummary[], currency: string, mode: ReportMode) {
  const now = new Date();
  const zeroDecimal = currency === "JPY";
  const toMajor = (minor: string) => Number(BigInt(minor)) / (zeroDecimal ? 1 : 100);
  const months: { label: string; key: string; sales: number; purchases: number }[] = [];
  const count = mode === "6m" ? 6 : 12;
  const start = mode === "6m"
    ? new Date(now.getFullYear(), now.getMonth() - 5, 1)
    : new Date(now.getFullYear(), 0, 1);
  for (let i = 0; i < count; i++) {
    const d = new Date(start.getFullYear(), start.getMonth() + i, 1);
    months.push({ label: d.toLocaleString("en", { month: "short" }), key: `${d.getFullYear()}-${d.getMonth()}`, sales: 0, purchases: 0 });
  }
  const index = new Map(months.map((m) => [m.key, m]));
  for (const r of records) {
    if (r.currency !== currency) continue;
    const d = new Date(r.updatedAt);
    const bucket = index.get(`${d.getFullYear()}-${d.getMonth()}`);
    if (!bucket) continue;
    const major = toMajor(r.amountMinor);
    if (r.role === "SELLER") bucket.sales += major;
    else bucket.purchases += major;
  }
  return months;
}

function ReportCard({ records, currency }: { records: TransactionSummary[]; currency: string }) {
  const [mode, setMode] = useState<ReportMode>("year");
  const data = useMemo(() => buildReport(records, currency, mode === "table" ? "year" : mode), [records, currency, mode]);
  const max = Math.max(1, ...data.map((m) => Math.max(m.sales, m.purchases)));
  const fmt = new Intl.NumberFormat("en", { maximumFractionDigits: 0 });

  return (
    <section className="workspace-panel mt-7">
      <div className="workspace-panel-body">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2>Report</h2>
            <p>What you sold and what you bought, month by month.</p>
          </div>
          <div className="flex gap-1 rounded-md bg-surface-muted p-1 text-sm">
            {([["year", "This year"], ["6m", "Last 6 months"], ["table", "Table"]] as const).map(([m, label]) => (
              <button key={m} type="button" onClick={() => setMode(m)}
                className={`rounded px-2.5 py-1 font-medium ${mode === m ? "bg-surface text-fg shadow-subtle" : "text-fg-muted hover:text-fg"}`}>
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-3 flex items-center gap-4 text-xs text-fg-muted">
          <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-primary" /> Sales</span>
          <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-success" /> Purchases</span>
        </div>

        {mode === "table" ? (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-fg-muted"><th className="py-2 font-medium">Month</th><th className="py-2 text-right font-medium">Sales</th><th className="py-2 text-right font-medium">Purchases</th></tr></thead>
              <tbody>
                {data.map((m) => (
                  <tr key={m.key} className="border-t border-border">
                    <td className="py-2">{m.label}</td>
                    <td className="py-2 text-right tabular-nums">{fmt.format(m.sales)}</td>
                    <td className="py-2 text-right tabular-nums">{fmt.format(m.purchases)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="mt-5 flex items-end gap-2" style={{ height: "180px" }} role="img" aria-label="Sales and purchases by month">
            {data.map((m) => (
              <div key={m.key} className="flex flex-1 flex-col items-center gap-1">
                <div className="flex h-full w-full items-end justify-center gap-1">
                  <span className="w-2.5 rounded-t bg-primary" style={{ height: `${(m.sales / max) * 100}%` }} title={`Sales ${fmt.format(m.sales)}`} />
                  <span className="w-2.5 rounded-t bg-success" style={{ height: `${(m.purchases / max) * 100}%` }} title={`Purchases ${fmt.format(m.purchases)}`} />
                </div>
                <span className="text-[0.65rem] text-fg-muted">{m.label}</span>
              </div>
            ))}
          </div>
        )}
        {records.length === 0 && <p className="mt-3 text-center text-sm text-fg-muted">No activity yet — your sales and purchases will show here.</p>}
      </div>
    </section>
  );
}
