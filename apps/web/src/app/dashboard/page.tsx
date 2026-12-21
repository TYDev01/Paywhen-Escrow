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

const KYC_KEY = "escrow.kycBannerDismissed";

/** What the KYC banner says for each verification status (none once verified). */
const KYC_BANNER: Record<string, { title: string; body: string; cta: string; tone: "warning" | "info" | "danger" }> = {
  UNVERIFIED: {
    title: "Complete your KYC verification",
    body: "Verify your identity with a government-issued ID to unlock the full features of your account, including larger escrows.",
    cta: "Verify identity",
    tone: "warning",
  },
  PENDING: {
    title: "KYC verification in review",
    body: "We’ve received your documents and will let you know once they’ve been checked.",
    cta: "View status",
    tone: "info",
  },
  REJECTED: {
    title: "KYC verification needs attention",
    body: "We couldn’t verify your identity from the documents you sent. Please submit them again.",
    cta: "Try again",
    tone: "danger",
  },
  EXPIRED: {
    title: "Renew your KYC verification",
    body: "Your identity verification has expired. Submit your ID again to keep the full features of your account.",
    cta: "Renew",
    tone: "warning",
  },
};
KYC_BANNER.IN_REVIEW = KYC_BANNER.PENDING;

// Paid, seller still delivering / buyer still inspecting.
const HOLDING = new Set(["FUNDED", "IN_PROGRESS", "DELIVERED", "INSPECTION"]);
// Buyer confirmed; payout to the seller is awaiting approval or in flight.
const RELEASING = new Set(["RELEASE_PENDING", "RELEASE_PROCESSING"]);
// Everything whose money is still in escrow (drives "Held in escrow" + "Active").
const IN_ESCROW = new Set([...HOLDING, ...RELEASING, "DISPUTED"]);
// Deals where money actually moved: in escrow or settled to the seller.
const PAID = new Set([...IN_ESCROW, "COMPLETED"]);
const AWAITING = new Set(["DRAFT", "PENDING_COUNTERPARTY_ACCEPTANCE", "AWAITING_PAYMENT", "PAYMENT_PROCESSING"]);

function dominantCurrency(records: TransactionSummary[]): string {
  if (!records.length) return "NGN";
  const tally = new Map<string, number>();
  for (const r of records) tally.set(r.currency, (tally.get(r.currency) ?? 0) + 1);
  return [...tally.entries()].sort((a, b) => b[1] - a[1])[0][0];
}

const STAT_TILES: { key: string; label: string; hint: string; icon: WorkspaceIconName; chip: string }[] = [
  { key: "holding", label: "Holding funds", hint: "Paid, awaiting delivery", icon: "open", chip: "bg-surface-muted text-fg-muted" },
  { key: "releasing", label: "Release pending", hint: "Buyer confirmed, payout processing", icon: "send", chip: "bg-amber-100 text-amber-900" },
  { key: "disputed", label: "Disputed", hint: "Needs your response", icon: "dispute", chip: "bg-warning text-white" },
  { key: "awaiting", label: "Awaiting payment", hint: "Link sent, unpaid", icon: "arrow", chip: "bg-surface-muted text-fg-muted" },
  { key: "completed", label: "Completed", hint: "Settled to your wallet", icon: "check", chip: "bg-success text-white" },
];

// Brand palette only: the live action is yellow, the rest are black.
const QUICK_ACTIONS: { label: string; hint: string; icon: WorkspaceIconName; tone: "yellow" | "black"; href?: string; soon?: boolean }[] = [
  { label: "Make payment", hint: "Pay with a seller’s payment ID", icon: "card", tone: "yellow", href: "/dashboard/buy" },
  { label: "Transfer", hint: "Send to a bank or wallet", icon: "send", tone: "black", soon: true },
  { label: "Wallet whitelist", hint: "Addresses that skip extra checks", icon: "verify", tone: "black", soon: true },
];

const QUICK_TONE = {
  yellow: { box: "bg-primary text-black", chip: "bg-black/10", hint: "text-black/70", soon: "bg-black/10 text-black" },
  black: { box: "bg-[#1d1d1f] text-white", chip: "bg-white/15", hint: "text-white/70", soon: "bg-white/20 text-white" },
};

export default function DashboardPage() {
  const account = useWorkspaceAccount();
  const { data } = useTransactions();
  const [showKyc, setShowKyc] = useState(true);
  const [hideBalance, setHideBalance] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [createdId, setCreatedId] = useState<string | null>(null);
  const { wallet, setWallet } = useWallet();
  const [fundOpen, setFundOpen] = useState(false);

  // KYC banner dismissal is per-viewer.
  useEffect(() => {
    try {
      if (localStorage.getItem(KYC_KEY) === "true") setShowKyc(false);
    } catch {
      /* ignore */
    }
  }, []);

  const records = data.status === "ready" ? data.records : [];
  const currency = dominantCurrency(records);
  const counts = {
    holding: records.filter((r) => HOLDING.has(r.state)).length,
    releasing: records.filter((r) => RELEASING.has(r.state)).length,
    disputed: records.filter((r) => r.state === "DISPUTED").length,
    awaiting: records.filter((r) => AWAITING.has(r.state)).length,
    completed: records.filter((r) => r.state === "COMPLETED").length,
  };
  const heldMinor = records
    .filter((r) => IN_ESCROW.has(r.state) && r.currency === currency)
    .reduce((acc, r) => acc + BigInt(r.amountMinor), 0n);
  const held = displayAmount(heldMinor.toString(), currency);
  const available = fmtNaira(wallet?.balanceMinor ?? "0");

  const active = records.filter((r) => IN_ESCROW.has(r.state)).length;
  const actions = counts.disputed + counts.awaiting;
  const mask = (value: string) => (hideBalance ? "••••••" : value);

  function dismissKyc() {
    setShowKyc(false);
    try { localStorage.setItem(KYC_KEY, "true"); } catch { /* ignore */ }
  }
  const kycBanner = account ? KYC_BANNER[account.verification] : undefined;
  const kycToneClass = {
    warning: "bg-warning/15 text-warning",
    info: "bg-primary/15 text-primary",
    danger: "bg-danger/15 text-danger",
  };

  return (
    <div className="workspace-content">
      {showKyc && kycBanner && (
        // Phones: one thin line (title + short link + close). From `sm` up: the
        // full card with the explanation and a button.
        <div className="mb-5 flex items-center gap-2.5 rounded-xl border border-border bg-surface px-3 py-2 sm:gap-3 sm:p-4">
          <span className={`grid size-6 shrink-0 place-items-center rounded-md sm:size-9 sm:rounded-lg ${kycToneClass[kycBanner.tone]}`}>
            <WorkspaceIcon name={kycBanner.tone === "info" ? "verify" : "dispute"} className="size-3.5 sm:size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold leading-snug sm:font-display sm:text-base">{kycBanner.title}</p>
            <p className="mt-0.5 hidden text-sm text-fg-muted sm:block">{kycBanner.body}</p>
          </div>
          <Link href="/dashboard/kyc" className="shrink-0 text-sm font-semibold underline underline-offset-2 sm:hidden">
            {kycBanner.cta.split(" ")[0]}
          </Link>
          <Button asChild size="sm" className="hidden sm:inline-flex">
            <Link href="/dashboard/kyc">{kycBanner.cta}</Link>
          </Button>
          <button type="button" aria-label="Dismiss" onClick={dismissKyc}
            className="grid size-7 shrink-0 place-items-center rounded-md text-fg-muted hover:bg-surface-muted sm:size-8">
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
        <section className="relative overflow-hidden rounded-3xl bg-black p-6 text-white shadow-[0_20px_50px_rgba(0,0,0,0.18)]" aria-labelledby="balance-title">
          <div className="flex items-start justify-between">
            <div>
              <p id="balance-title" className="flex items-center gap-2 text-sm text-white/60">
                <WorkspaceIcon name="lock" className="size-4 text-primary" />
                Held in escrow
                {wallet?.testMode && (
                  <span className="rounded bg-primary/20 px-1.5 py-0.5 text-[0.65rem] font-semibold text-primary">Test mode</span>
                )}
              </p>
              <p className="mt-2 font-display text-[2.6rem] font-bold leading-none tracking-tight tabular-nums">{mask(held)}</p>
            </div>
            <button type="button" aria-label={hideBalance ? "Show balance" : "Hide balance"} onClick={() => setHideBalance((v) => !v)}
              className="grid size-9 place-items-center rounded-full text-white/70 hover:bg-white/10">
              <WorkspaceIcon name={hideBalance ? "eyeoff" : "eye"} className="size-5" />
            </button>
          </div>
          <div className="mt-6 flex flex-wrap gap-x-10 gap-y-4 text-sm">
            <div>
              <div className="text-white/60">Available to spend</div>
              <div className="mt-1 font-display text-lg font-semibold tabular-nums">{mask(available)}</div>
            </div>
            <div>
              <div className="text-white/60">Active</div>
              <div className="mt-1 font-display text-lg font-semibold">{data.status === "ready" ? `${active} ${plural(active, "deal")}` : "—"}</div>
            </div>
            <div>
              <div className="text-white/60">Awaiting you</div>
              <div className="mt-1 font-display text-lg font-semibold text-primary">{data.status === "ready" ? `${actions} ${plural(actions, "action")}` : "—"}</div>
            </div>
          </div>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Button variant="accent" size="sm" onClick={() => setFundOpen(true)} disabled={!wallet?.fundingEnabled}>
              <WorkspaceIcon name="plus" className="size-4" /> Fund account
            </Button>
            <Link href="/dashboard/wallet" className="text-sm font-semibold text-primary hover:underline">View wallet</Link>
            {wallet && !wallet.fundingEnabled && (
              <span className="text-xs text-white/50">{wallet.reason ?? "Funding is not configured."}</span>
            )}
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
      <dl className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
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
          const tone = QUICK_TONE[a.tone];
          const body = (
            <>
              <span className={`grid size-10 shrink-0 place-items-center rounded-lg ${tone.chip}`}><WorkspaceIcon name={a.icon} className="size-5" /></span>
              <span className="min-w-0">
                <span className="flex items-center gap-2 font-display font-semibold">
                  {a.label}
                  {a.soon && <span className={`rounded-full px-1.5 py-0.5 text-[0.65rem] font-semibold ${tone.soon}`}>Soon</span>}
                </span>
                <span className={`block text-sm ${tone.hint}`}>{a.hint}</span>
              </span>
            </>
          );
          const cls = `flex items-center gap-3 rounded-xl p-4 text-left ${tone.box}`;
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

function plural(n: number, word: string) {
  return n === 1 ? word : `${word}s`;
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
    if (r.currency !== currency || !PAID.has(r.state)) continue;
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
  const empty = data.every((m) => m.sales === 0 && m.purchases === 0);
  const fmt = new Intl.NumberFormat("en", { maximumFractionDigits: 0 });

  return (
    <section className="workspace-panel mt-7">
      <div className="workspace-panel-body">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2>Report</h2>
            <p>Paid deals (in escrow or completed) you sold and bought, by month of last activity. Unpaid, cancelled and refunded deals aren’t counted.</p>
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
          <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-fg" /> Purchases</span>
        </div>

        {empty ? (
          <div className="mt-5 grid place-items-center rounded-lg border border-dashed border-border px-4 text-center text-sm text-fg-muted" style={{ height: "180px" }}>
            {records.length === 0
              ? "No activity yet. Your sales and purchases will show here."
              : "No paid deals in this period. Deals appear here once they’re paid into escrow."}
          </div>
        ) : mode === "table" ? (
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
          // Columns may shrink (min-w-0) so 12 months always fit; on phones the
          // bars and gaps are slimmer and months show as a single letter.
          <div className="mt-5 flex items-end gap-1 sm:gap-2" style={{ height: "180px" }} role="img" aria-label="Sales and purchases by month">
            {data.map((m) => (
              // h-full: the row aligns items to the end, so without an explicit
              // height the column collapses and the % bar heights resolve to 0.
              <div key={m.key} className="flex h-full min-w-0 flex-1 flex-col items-center gap-1">
                <div className="flex min-h-0 w-full flex-1 items-end justify-center gap-0.5 sm:gap-1">
                  <span className="w-1.5 rounded-t bg-primary sm:w-2.5" style={{ height: `${(m.sales / max) * 100}%` }} title={`Sales ${fmt.format(m.sales)}`} />
                  <span className="w-1.5 rounded-t bg-fg sm:w-2.5" style={{ height: `${(m.purchases / max) * 100}%` }} title={`Purchases ${fmt.format(m.purchases)}`} />
                </div>
                <span className="text-[0.65rem] text-fg-muted" title={m.label}>
                  <span className="sm:hidden">{m.label.charAt(0)}</span>
                  <span className="hidden sm:inline">{m.label}</span>
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
