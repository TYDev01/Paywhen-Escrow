"use client";

import { useState } from "react";
import { ApiError } from "@/lib/api";
import { authedFetch } from "@/lib/auth-store";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { WorkspaceIcon } from "./workspace-icon";

export function EscrowShareCard({ reference, onDismiss }: { reference: string; onDismiss?: () => void }) {
  const link = typeof window !== "undefined" ? `${window.location.origin}/pay/${reference}` : `/pay/${reference}`;
  const [copied, setCopied] = useState(false);
  const [email, setEmail] = useState("");
  const [sending, setSending] = useState(false);
  const [invite, setInvite] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch { /* clipboard unavailable */ }
  }

  async function sendInvite() {
    const value = email.trim();
    if (!/^\S+@\S+\.\S+$/.test(value)) { setError("Enter a valid email."); return; }
    setSending(true);
    setError(null);
    setInvite(null);
    try {
      const res = await authedFetch<{ registered: boolean }>(`/agreements/${encodeURIComponent(reference)}/invite`, {
        method: "POST",
        body: JSON.stringify({ email: value }),
      });
      setInvite(res.registered
        ? "Invitation sent — they were also notified in their account."
        : "Invitation email sent. They can sign up and pay from the link.");
      setEmail("");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn’t send the invite.");
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="mb-5 rounded-xl border border-success/30 bg-success/[0.06] p-4" role="status">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="grid size-8 place-items-center rounded-lg bg-success/15 text-success">
            <WorkspaceIcon name="check" className="size-5" />
          </span>
          <div>
            <p className="font-display font-semibold">Escrow created</p>
            <p className="text-sm text-fg-muted">Share this payment link, or invite the buyer by email.</p>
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
        <input readOnly value={link} aria-label="Payment link"
          className="h-10 min-w-0 flex-1 rounded-md border border-border bg-surface px-3 font-mono text-sm text-fg-muted" />
        <Button size="sm" variant="outline" onClick={copy} className="shrink-0">
          <WorkspaceIcon name={copied ? "check" : "doc"} className="size-4" /> {copied ? "Copied" : "Copy"}
        </Button>
      </div>

      {/* Invite by email */}
      <div className="mt-3">
        <label htmlFor="invite-email" className="text-sm font-medium">Invite buyer by email</label>
        <div className="mt-1 flex items-center gap-2">
          <Input id="invite-email" type="email" inputMode="email" placeholder="buyer@email.com"
            value={email} onChange={(e) => setEmail(e.target.value)} className="min-w-0 flex-1" />
          <Button size="sm" onClick={sendInvite} disabled={sending} className="shrink-0">
            <WorkspaceIcon name="send" className="size-4" /> {sending ? "Sending…" : "Invite"}
          </Button>
        </div>
        {invite && <p className="mt-2 text-sm text-success">{invite}</p>}
        {error && <p className="mt-2 text-sm text-danger">{error}</p>}
      </div>
    </div>
  );
}
