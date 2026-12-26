"use client";

import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { WorkspaceIcon } from "@/components/dashboard/workspace-icon";
import { StateBadge } from "@/components/dashboard/state-badge";
import {
  displayAmount,
  transactionHref,
  useTransactions,
  TransactionFeedback,
  type TransactionSummary,
} from "@/components/dashboard/transactions";

export default function SellPage() {
  const { data, retry } = useTransactions();
  const [query, setQuery] = useState("");

  const sellerRecords = data.status === "ready" ? data.records.filter((r) => r.role === "SELLER") : [];
  const search = query.trim().toLowerCase();
  const filtered = sellerRecords.filter(
    (r) => !search || r.reference.toLowerCase().includes(search) || r.title.toLowerCase().includes(search),
  );

  return (
    <div className="workspace-content">
      <header className="workspace-page-heading">
        <div>
          <h1>Sell with escrow</h1>
          <p>Create an escrow and share the payment ID with your buyer. Their money is held safely until they confirm delivery.</p>
        </div>
        <Button asChild>
          <Link href="/dashboard/new?role=seller"><WorkspaceIcon name="plus" className="size-4" /> Secure your transaction</Link>
        </Button>
      </header>

      <section className="workspace-panel" aria-labelledby="sales-title">
        <div className="workspace-panel-body">
          <h2 id="sales-title">Your escrows</h2>
          <div className="relative mt-3">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-fg-muted">
              <WorkspaceIcon name="search" className="size-4" />
            </span>
            <label className="sr-only" htmlFor="sell-search">Search your escrows by payment ID</label>
            <Input id="sell-search" type="search" placeholder="Search by payment ID" value={query}
              onChange={(e) => setQuery(e.target.value)} className="pl-9" />
          </div>

          {data.status === "loading" ? (
            <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3" role="status" aria-label="Loading your escrows">
              {[0, 1, 2].map((i) => <EscrowCardSkeleton key={i} />)}
            </div>
          ) : data.status !== "ready" ? (
            <TransactionFeedback status={data.status} onRetry={retry} />
          ) : filtered.length === 0 ? (
            <div className="workspace-message workspace-empty">
              <span className="workspace-tile-icon" aria-hidden="true"><WorkspaceIcon name="sell" /></span>
              <h3>{sellerRecords.length ? "No matching escrows" : "No escrows yet"}</h3>
              <p>{sellerRecords.length ? "Try another payment ID." : "Create an escrow and share its payment ID with a buyer."}</p>
            </div>
          ) : (
            <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filtered.map((r) => <EscrowCard key={r.id} record={r} />)}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

function EscrowCardSkeleton() {
  return (
    <div aria-hidden="true" className="rounded-xl border border-border bg-bg p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="h-5 w-2/3 animate-pulse rounded bg-surface-muted" />
        <div className="h-6 w-20 animate-pulse rounded-full bg-surface-muted" />
      </div>
      <div className="mt-2 h-3 w-1/3 animate-pulse rounded bg-surface-muted" />
      <div className="mt-4 h-6 w-1/2 animate-pulse rounded bg-surface-muted" />
    </div>
  );
}

function EscrowCard({ record }: { record: TransactionSummary }) {
  // One status per card. An open escrow with no buyer yet is "Awaiting buyer";
  // after that the deal's state says everything.
  const awaitingBuyer = record.state === "DRAFT" && !record.hasBuyer;
  return (
    <Link href={transactionHref(record)} className="block rounded-xl border border-border bg-bg p-4 transition-colors hover:border-primary">
      <div className="flex items-start justify-between gap-2">
        <p className="font-display font-semibold">{record.title}</p>
        {awaitingBuyer ? (
          <span className="inline-flex flex-none rounded-full bg-amber-100 px-2.5 py-1 text-xs font-medium text-amber-900">Awaiting buyer</span>
        ) : (
          <StateBadge state={record.state} />
        )}
      </div>
      <p className="mt-1 font-mono text-xs text-fg-muted">{record.reference}</p>
      <div className="mt-3 flex items-center justify-between gap-2">
        <span className="font-display text-lg font-bold tabular-nums">{displayAmount(record.amountMinor, record.currency)}</span>
        {record.payoutType === "MILESTONES" && (
          <span className="text-xs text-fg-muted">Paid in stages</span>
        )}
      </div>
    </Link>
  );
}
