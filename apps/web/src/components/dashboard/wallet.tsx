"use client";

import { useCallback, useEffect, useState } from "react";
import { formatMoney, deserializeMoney } from "@escrow/core";
import { authedFetch } from "@/lib/auth-store";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { notifyError, notifySuccess } from "@/lib/notify";
import { useIdempotencyKey } from "@/lib/idempotency";

export interface WalletDeposit {
  id: string;
  reference: string;
  amountMinor: string;
  declaredMinor: string;
  currency: string;
  status: string;
  provider: string;
  senderName: string | null;
  rejectionReason: string | null;
  createdAt: string;
}
export interface BankAccount {
  bankName: string;
  accountName: string;
  accountNumber: string;
  instructions?: string;
}
export interface Wallet {
  currency: string;
  balanceMinor: string;
  fundingEnabled: boolean;
  fundingMethod: "bank_transfer" | "sandbox" | null;
  testMode: boolean;
  provider: string;
  reason?: string;
  bankAccount: BankAccount | null;
  deposits: WalletDeposit[];
}

export function fmtNaira(amountMinor: string | number | bigint): string {
  return formatMoney(deserializeMoney({ amount: String(amountMinor), currency: "NGN" }));
}

/** Plain-language label and colours for a deposit's status. */
export function depositStatus(status: string): { label: string; tone: string } {
  switch (status) {
    case "SUCCEEDED":
      return { label: "Credited", tone: "bg-emerald-100 text-emerald-900" };
    case "PENDING":
      return { label: "Awaiting confirmation", tone: "bg-amber-100 text-amber-900" };
    case "REJECTED":
      return { label: "Not received", tone: "bg-red-100 text-red-900" };
    case "CANCELLED":
      return { label: "Cancelled", tone: "bg-slate-100 text-slate-700" };
    default:
      return { label: status.toLowerCase(), tone: "bg-slate-100 text-slate-700" };
  }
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

function CopyButton({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      aria-label={`Copy ${label}`}
      onClick={() => {
        void navigator.clipboard?.writeText(value).then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        });
      }}
      className="shrink-0 rounded-md border border-border px-2 py-0.5 text-xs font-semibold hover:bg-surface-muted"
    >
      {copied ? "Copied" : "Copy"}
    </button>
  );
}

/** The platform's bank account, with copy buttons. Shown to every user. */
export function BankAccountCard({ account, reference }: { account: BankAccount; reference?: string }) {
  const rows: { label: string; value: string; copy?: boolean; mono?: boolean }[] = [
    { label: "Bank", value: account.bankName },
    { label: "Account name", value: account.accountName },
    { label: "Account number", value: account.accountNumber, copy: true, mono: true },
  ];
  if (reference) rows.push({ label: "Narration / reference", value: reference, copy: true, mono: true });
  return (
    <div className="rounded-lg border border-border bg-surface-muted/50 p-3">
      <dl className="space-y-2 text-sm">
        {rows.map((r) => (
          <div key={r.label} className="flex items-center justify-between gap-3">
            <dt className="text-fg-muted">{r.label}</dt>
            <dd className="flex min-w-0 items-center gap-2">
              <span className={`truncate font-semibold ${r.mono ? "font-mono tabular-nums" : ""}`}>{r.value}</span>
              {r.copy && <CopyButton value={r.value} label={r.label.toLowerCase()} />}
            </dd>
          </div>
        ))}
      </dl>
      {account.instructions && <p className="mt-3 text-xs text-fg-muted">{account.instructions}</p>}
    </div>
  );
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
  const bank = wallet.fundingMethod === "bank_transfer" ? wallet.bankAccount : null;
  const [amount, setAmount] = useState("");
  const [senderName, setSenderName] = useState("");
  const idem = useIdempotencyKey();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // After a bank-transfer notice is filed: the reference to use and the fresh wallet.
  const [filed, setFiled] = useState<{ reference: string; amount: string; wallet: Wallet } | null>(null);

  async function submit() {
    const clean = amount.trim().replace(/,/g, "");
    if (!/^\d{1,9}(\.\d{1,2})?$/.test(clean) || Number(clean) <= 0) {
      setError("Enter a valid amount.");
      return;
    }
    if (bank && Number(clean) < 100) {
      setError("The minimum transfer is ₦100.");
      return;
    }
    if (bank && senderName.trim().length < 2) {
      setError("Enter the name on the account you’re sending from.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      if (bank) {
        const body = JSON.stringify({ amount: clean, senderName: senderName.trim() });
        const res = await authedFetch<{ reference: string; wallet: Wallet }>("/wallet/deposits", {
          method: "POST",
          body,
          headers: idem.headers(`deposits:${body}`),
        });
        idem.reset();
        setFiled({ reference: res.reference, amount: clean, wallet: res.wallet });
        notifySuccess("Payment reference created", { description: `Use ${res.reference} as your transfer narration.` });
        setBusy(false);
      } else {
        const body = JSON.stringify({ amount: clean });
        const updated = await authedFetch<Wallet>("/wallet/fund", {
          method: "POST",
          body,
          headers: idem.headers(`fund:${body}`),
        });
        idem.reset();
        notifySuccess("Wallet funded", { description: `${fmtNaira(Math.round(Number(clean) * 100))} added (test money).` });
        onFunded(updated);
      }
    } catch (err) {
      notifyError(err, "Couldn’t complete the request. Try again.");
      setBusy(false);
    }
  }

  const close = () => (filed ? onFunded(filed.wallet) : onClose());

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog" aria-modal="true" aria-label="Fund wallet"
      onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-lg border border-border bg-surface p-5 shadow-xl">
        {filed && bank ? (
          <>
            <h3 className="font-display text-lg font-bold">Make the transfer</h3>
            <p className="mt-1 text-sm text-fg-muted">
              Send exactly <strong className="text-fg">{fmtNaira(Math.round(Number(filed.amount) * 100))}</strong> to
              the account below and put <strong className="text-fg">{filed.reference}</strong> in the narration.
            </p>
            <div className="mt-4"><BankAccountCard account={bank} reference={filed.reference} /></div>
            <p className="mt-3 text-sm text-fg-muted">
              Your wallet is credited once we confirm the money has arrived. You’ll get a notification when it’s done.
            </p>
            <div className="mt-5 flex justify-end">
              <Button onClick={close}>Done</Button>
            </div>
          </>
        ) : (
          <>
            <h3 className="font-display text-lg font-bold">Fund your wallet</h3>
            {wallet.testMode && (
              <p className="mt-1 inline-flex items-center gap-1 rounded bg-warning/15 px-2 py-0.5 text-xs font-semibold text-warning">
                Test mode · no real money moves
              </p>
            )}
            {bank && (
              <>
                <p className="mt-1 text-sm text-fg-muted">
                  Pay by bank transfer. Tell us how much you’re sending and we’ll give you a reference for the narration.
                </p>
                <div className="mt-4"><BankAccountCard account={bank} /></div>
              </>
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

            {bank && (
              <>
                <label htmlFor="fund-sender" className="mt-4 block text-sm font-semibold">Sender’s account name</label>
                <Input id="fund-sender" autoComplete="name" placeholder="Name on the account you’re paying from"
                  value={senderName} maxLength={120} onChange={(e) => setSenderName(e.target.value)} className="mt-1" />
              </>
            )}

            {error && <p className="mt-3 text-sm text-danger" role="alert">{error}</p>}

            <div className="mt-5 flex justify-end gap-2">
              <Button variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>
              <Button onClick={submit} disabled={busy}>
                {busy ? (bank ? "Saving…" : "Funding…") : bank ? "Get payment reference" : "Add money"}
              </Button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
