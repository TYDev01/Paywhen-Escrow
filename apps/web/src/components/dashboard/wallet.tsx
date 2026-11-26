"use client";

import { useCallback, useEffect, useState } from "react";
import { formatMoney, deserializeMoney } from "@escrow/core";
import { ApiError } from "@/lib/api";
import { authedFetch } from "@/lib/auth-store";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export interface WalletDeposit {
  id: string;
  reference: string;
  amountMinor: string;
  currency: string;
  status: string;
  provider: string;
  createdAt: string;
}
export interface Wallet {
  currency: string;
  balanceMinor: string;
  fundingEnabled: boolean;
  testMode: boolean;
  provider: string;
  reason?: string;
  deposits: WalletDeposit[];
}

export function fmtNaira(amountMinor: string | number | bigint): string {
  return formatMoney(deserializeMoney({ amount: String(amountMinor), currency: "NGN" }));
}

type Status = "loading" | "ready" | "error";

export function useWallet() {
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [status, setStatus] = useState<Status>("loading");

  const reload = useCallback(() => {
    setStatus("loading");
    authedFetch<Wallet>("/wallet")
      .then((w) => { setWallet(w); setStatus("ready"); })
      .catch(() => setStatus("error"));
  }, []);

  useEffect(() => { reload(); }, [reload]);
  return { wallet, status, reload, setWallet };
}

const QUICK_AMOUNTS = ["1000", "5000", "10000", "50000"];

export function FundWalletModal({
  wallet,
  onClose,
  onFunded,
}: {
  wallet: Wallet;
  onClose: () => void;
  onFunded: (w: Wallet) => void;
}) {
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    const clean = amount.trim();
    if (!/^\d{1,9}(\.\d{1,2})?$/.test(clean) || Number(clean) <= 0) {
      setError("Enter a valid amount.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const updated = await authedFetch<Wallet>("/wallet/fund", {
        method: "POST",
        body: JSON.stringify({ amount: clean }),
      });
      onFunded(updated);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn’t complete the top-up.");
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog" aria-modal="true" aria-label="Fund wallet"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="w-full max-w-md rounded-lg border border-border bg-surface p-5 shadow-xl">
        <h3 className="font-display text-lg font-bold">Fund your wallet</h3>
        {wallet.testMode && (
          <p className="mt-1 inline-flex items-center gap-1 rounded bg-warning/15 px-2 py-0.5 text-xs font-semibold text-warning">
            Test mode · no real money moves
          </p>
        )}

        <label htmlFor="fund-amount" className="mt-4 block text-sm font-semibold">Amount (₦)</label>
        <Input id="fund-amount" inputMode="decimal" placeholder="5000" value={amount}
          onChange={(e) => setAmount(e.target.value)} className="mt-1" />

        <div className="mt-2 flex flex-wrap gap-2">
          {QUICK_AMOUNTS.map((a) => (
            <button key={a} type="button" onClick={() => setAmount(a)}
              className="rounded-md border border-border px-3 py-1 text-sm font-medium hover:bg-surface-muted">
              ₦{Number(a).toLocaleString()}
            </button>
          ))}
        </div>

        {error && <p className="mt-3 text-sm text-danger">{error}</p>}

        <div className="mt-5 flex justify-end gap-2">
          <Button variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button onClick={submit} disabled={busy}>{busy ? "Funding…" : "Add money"}</Button>
        </div>
      </div>
    </div>
  );
}
