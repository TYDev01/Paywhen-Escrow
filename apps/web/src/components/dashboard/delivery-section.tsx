"use client";

import { useCallback, useEffect, useState } from "react";
import { confirmAction } from "@/lib/confirm";
import { authedFetch } from "@/lib/auth-store";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DealCard } from "./deal-card";
import { WorkspaceIcon } from "./workspace-icon";
import { notifyError, notifySuccess } from "@/lib/notify";

interface DeliveryItem {
  id: string;
  carrier: string | null;
  carrierLabel: string;
  trackingNumber: string | null;
  trackingUrl: string | null;
  note: string | null;
  status: string;
  createdAt: string;
}
interface DeliveryInfo {
  state: string;
  isSeller: boolean;
  isBuyer: boolean;
  canSubmit: boolean;
  canConfirm: boolean;
  canRelease?: boolean;
  inspectionDueAt?: string | null;
  deliveries: DeliveryItem[];
}
interface Carrier { code: string; name: string; hasLink: boolean }

export function DeliverySection({ transactionId, onChanged }: { transactionId: string; onChanged?: () => void }) {
  const [info, setInfo] = useState<DeliveryInfo | null>(null);
  const [carriers, setCarriers] = useState<Carrier[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    authedFetch<DeliveryInfo>(`/transactions/${transactionId}/delivery`)
      .then(setInfo)
      .catch(() => setError("Couldn’t load delivery details."));
  }, [transactionId]);

  const refresh = useCallback(() => { load(); onChanged?.(); }, [load, onChanged]);

  useEffect(() => {
    load();
    authedFetch<Carrier[]>("/deliveries/carriers").then(setCarriers).catch(() => {});
  }, [load]);

  if (!info) return null;
  const hasDelivery = info.deliveries.length > 0;

  return (
    <DealCard title="Delivery & tracking">
      {error && <p className="mt-2 text-sm text-danger">{error}</p>}

      {/* Existing shipments */}
      {hasDelivery && (
        <ul className="mt-4 space-y-3">
          {info.deliveries.map((d) => (
            <li key={d.id} className="rounded-lg border border-border bg-bg p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold">{d.carrierLabel}</p>
                  <p className="font-mono text-sm text-fg-muted">{d.trackingNumber}</p>
                  {d.note && <p className="mt-1 text-sm text-fg-muted">{d.note}</p>}
                </div>
                {d.trackingUrl ? (
                  <Button asChild size="sm" variant="outline">
                    <a href={d.trackingUrl} target="_blank" rel="noopener noreferrer">
                      <WorkspaceIcon name="globe" className="size-4" /> Track package
                    </a>
                  </Button>
                ) : (
                  <span className="text-xs text-fg-muted">Track on the carrier’s website using the number above.</span>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      {/* Seller: submit shipment */}
      {info.canSubmit && (
        <SubmitForm transactionId={transactionId} carriers={carriers} onDone={refresh} hasPrevious={hasDelivery} />
      )}

      {/* Buyer: confirm receipt */}
      {info.canConfirm && (
        <ConfirmReceipt transactionId={transactionId} onDone={refresh} />
      )}

      {/* Inspection window: buyer releases early, or it releases automatically at the end */}
      {info.state === "INSPECTION" && info.inspectionDueAt && (
        <p className="mt-4 text-sm text-fg-muted">
          {info.isBuyer ? "Check the item. If you don’t release payment or open a dispute, " : "If the buyer doesn’t open a dispute, "}
          payment is released automatically on{" "}
          <strong>{new Date(info.inspectionDueAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}</strong>.
        </p>
      )}
      {info.canRelease && (
        <ReleasePayment transactionId={transactionId} onDone={refresh} />
      )}

      {!hasDelivery && !info.canSubmit && !info.canConfirm && (
        <p className="mt-3 text-sm text-fg-muted">
          {info.isSeller
            ? "You can add shipment tracking once the escrow is funded."
            : "The seller hasn’t added shipment details yet."}
        </p>
      )}
    </DealCard>
  );
}

function SubmitForm({
  transactionId, carriers, onDone, hasPrevious,
}: { transactionId: string; carriers: Carrier[]; onDone: () => void; hasPrevious: boolean }) {
  const [carrier, setCarrier] = useState("");
  const [carrierName, setCarrierName] = useState("");
  const [tracking, setTracking] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    if (!carrier) { setError("Choose a delivery company."); return; }
    if (carrier === "OTHER" && !carrierName.trim()) { setError("Enter the company name."); return; }
    if (tracking.trim().length < 3) { setError("Enter the tracking number."); return; }
    setBusy(true);
    setError(null);
    try {
      await authedFetch(`/transactions/${transactionId}/delivery`, {
        method: "POST",
        body: JSON.stringify({
          carrier,
          carrierName: carrier === "OTHER" ? carrierName.trim() : undefined,
          trackingNumber: tracking.trim(),
          note: note.trim() || undefined,
        }),
      });
      notifySuccess("Delivery details sent", { description: "The buyer can now track the package." });
      onDone();
    } catch (err) {
      notifyError(err, "Couldn’t submit delivery details. Try again.");
      setBusy(false);
    }
  }

  return (
    <div className="mt-4 border-t border-border pt-4">
      <h3 className="text-sm font-semibold">{hasPrevious ? "Add another shipment" : "Add shipment details"}</h3>
      <p className="mt-1 text-sm text-fg-muted">Enter the courier and tracking number so the buyer can follow the package.</p>

      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="text-sm font-medium">Delivery company</span>
          <select value={carrier} onChange={(e) => setCarrier(e.target.value)}
            className="mt-1 h-10 w-full rounded-md border border-border bg-surface px-3 text-sm">
            <option value="" disabled>Select a company…</option>
            {carriers.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
          </select>
        </label>
        <label className="block">
          <span className="text-sm font-medium">Tracking number</span>
          <Input value={tracking} onChange={(e) => setTracking(e.target.value)} placeholder="e.g. 1234567890" className="mt-1" />
        </label>
      </div>

      {carrier === "OTHER" && (
        <label className="mt-3 block">
          <span className="text-sm font-medium">Company name</span>
          <Input value={carrierName} onChange={(e) => setCarrierName(e.target.value)} placeholder="Courier company" className="mt-1" />
        </label>
      )}

      <label className="mt-3 block">
        <span className="text-sm font-medium">Note <span className="text-fg-muted">(optional)</span></span>
        <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Shipped today, 2–3 days" className="mt-1" />
      </label>

      {error && <p className="mt-2 text-sm text-danger">{error}</p>}

      <Button onClick={submit} disabled={busy} className="mt-4">
        <WorkspaceIcon name="send" className="size-4" /> {busy ? "Submitting…" : "Submit delivery"}
      </Button>
    </div>
  );
}

function ConfirmReceipt({ transactionId, onDone }: { transactionId: string; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  async function confirm() {
    if (!(await confirmAction({
      title: "Have you received this item?",
      body: "This starts your inspection period. If you don’t report a problem before it ends, the seller is paid.",
    }))) return;
    setBusy(true);
    try {
      await authedFetch(`/transactions/${transactionId}/delivery/confirm`, { method: "POST" });
      notifySuccess("Receipt confirmed", { description: "Your inspection period has started." });
      onDone();
    } catch (err) {
      notifyError(err, "Couldn’t confirm receipt. Try again.");
      setBusy(false);
    }
  }
  return (
    <div className="mt-4 border-t border-border pt-4">
      <h3 className="text-sm font-semibold">Received your item?</h3>
      <p className="mt-1 text-sm text-fg-muted">Confirm receipt once the package arrives. This moves the escrow into the inspection period.</p>
      <Button onClick={confirm} disabled={busy} className="mt-3">
        <WorkspaceIcon name="check" className="size-4" /> {busy ? "Confirming…" : "Confirm receipt"}
      </Button>
    </div>
  );
}

function ReleasePayment({ transactionId, onDone }: { transactionId: string; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  async function release() {
    if (!(await confirmAction({
      title: "Release the payment to the seller?",
      body: "Only do this once you’re happy with what you received. This can’t be undone.",
    }))) return;
    setBusy(true);
    try {
      await authedFetch(`/transactions/${transactionId}/release`, { method: "POST" });
      notifySuccess("Payment release requested", { description: "The seller is paid once an admin approves it." });
      onDone();
    } catch (err) {
      notifyError(err, "Couldn’t release the payment. Try again.");
      setBusy(false);
    }
  }
  return (
    <div className="mt-4 border-t border-border pt-4">
      <h3 className="text-sm font-semibold">Happy with your item?</h3>
      <p className="mt-1 text-sm text-fg-muted">Release the payment to the seller. If something’s wrong, open a dispute instead.</p>
      <Button onClick={release} disabled={busy} className="mt-3">
        <WorkspaceIcon name="check" className="size-4" /> {busy ? "Releasing…" : "Release payment"}
      </Button>
    </div>
  );
}
