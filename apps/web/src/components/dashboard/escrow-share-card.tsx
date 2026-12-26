"use client";

import { useState } from "react";
import { authedFetch } from "@/lib/auth-store";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { dealCardClass } from "./deal-card";
import { WorkspaceIcon } from "./workspace-icon";
import { notifyError, notifySuccess } from "@/lib/notify";

/**
 * The link the other party needs. Buyers are sent the payment link. For sellers,
 * pass sellerPath: the page where they accept the deal.
 */
export function EscrowShareCard({ reference, sellerPath, canInvite = true, onDismiss }: {
  reference: string; sellerPath?: string; canInvite?: boolean; onDismiss?: () => void;
}) {
  const path = sellerPath ?? `/pay/${reference}`;
  const linkName = sellerPath ? "Deal link" : "Payment link";
  const link = typeof window !== "undefined" ? `${window.location.origin}${path}` : path;
  const [copied, setCopied] = useState(false);
  const [email, setEmail] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      notifySuccess(`${linkName} copied`);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      notifyError("Couldn’t copy the link. Select it and copy it manually.", "");
    }
  }

  async function sendInvite() {
    const value = email.trim();
    if (!/^\S+@\S+\.\S+$/.test(value)) { setError("Enter a valid email."); return; }
    setSending(true);
    setError(null);
    try {
      const res = await authedFetch<{ registered: boolean }>(`/agreements/${encodeURIComponent(reference)}/invite`, {
        method: "POST",
        body: JSON.stringify({ email: value }),
      });
      notifySuccess("Invitation sent", {
        description: res.registered
          ? "They were also notified in their account."
          : sellerPath ? "They can sign up and accept from the link." : "They can sign up and pay from the link.",
      });
      setEmail("");
    } catch (err) {
      notifyError(err, "Couldn’t send the invite. Try again.");
    } finally {
      setSending(false);
    }
  }

  return (
    <div className={`${dealCardClass} p-5 sm:p-6`} role="status">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-success/15 text-success">
            <WorkspaceIcon name="check" className="size-5" />
          </span>
          <div>
            <p className="font-display font-semibold">{sellerPath ? "Waiting for the seller" : "Waiting for payment"}</p>
            <p className="text-sm text-fg-muted">
              {sellerPath
                ? canInvite
                  ? "Share this link with the seller, or invite them by email. Once you name an email, only that address can accept."
                  : "Share this link with the seller so they can review and accept the deal."
                : canInvite
                  ? "Share this payment link, or invite the buyer by email."
                  : "Share this payment link with the buyer."}
            </p>
          </div>
        </div>
        {onDismiss && (
          <button type="button" aria-label="Dismiss" onClick={onDismiss}
            className="grid size-8 place-items-center rounded-md text-fg-muted hover:bg-surface-muted">
            <WorkspaceIcon name="close" className="size-4" />
          </button>
        )}
      </div>

      {/* Share link */}
      <div className="mt-3 flex items-center gap-2">
        <input readOnly value={link} aria-label={linkName}
          className="h-10 min-w-0 flex-1 rounded-md border border-border bg-surface px-3 font-mono text-sm text-fg-muted" />
        <Button size="sm" variant="outline" onClick={copy} className="shrink-0">
          <WorkspaceIcon name={copied ? "check" : "doc"} className="size-4" /> {copied ? "Copied" : "Copy"}
        </Button>
      </div>

      {/* Invite by email */}
      {canInvite && <div className="mt-3">
        <label htmlFor="invite-email" className="text-sm font-medium">Invite {sellerPath ? "seller" : "buyer"} by email</label>
        <div className="mt-1 flex items-center gap-2">
          <Input id="invite-email" type="email" inputMode="email" placeholder={sellerPath ? "seller@email.com" : "buyer@email.com"}
            value={email} onChange={(e) => setEmail(e.target.value)} className="min-w-0 flex-1" />
          <Button size="sm" onClick={sendInvite} disabled={sending} className="shrink-0">
            <WorkspaceIcon name="send" className="size-4" /> {sending ? "Sending…" : "Invite"}
          </Button>
        </div>
        {error && <p className="mt-2 text-sm text-danger">{error}</p>}
      </div>}
    </div>
  );
}
