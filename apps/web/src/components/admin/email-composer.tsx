"use client";

import { useState } from "react";
import { authedFetch } from "@/lib/auth-store";
import { useIdempotencyKey } from "@/lib/idempotency";
import { notifyError, notifySuccess } from "@/lib/notify";

export type EmailRecipients = { audience: "ALL" } | { audience: "SELECTED"; userIds: string[] };

/** Subject, message and send button. `count` people receive it; above one, sending is confirmed first. */
export function EmailComposer({ recipients, count, onSent }: {
  recipients: EmailRecipients; count: number; onSent?: () => void;
}) {
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const idem = useIdempotencyKey();
  const ready = count > 0 && subject.trim().length > 0 && message.trim().length > 0;
  const people = `${count} ${count === 1 ? "person" : "people"}`;

  async function send() {
    if (count > 1 && !confirming) { setConfirming(true); return; }
    setBusy(true);
    const body = JSON.stringify({ ...recipients, subject: subject.trim(), message: message.trim() });
    try {
      const res = await authedFetch<{ recipients: number }>("/admin/emails", { method: "POST", body, headers: idem.headers(body) });
      idem.reset();
      notifySuccess("Email on its way", {
        description: `Sending to ${res.recipients} ${res.recipients === 1 ? "person" : "people"}.`,
      });
      setSubject("");
      setMessage("");
      onSent?.();
    } catch (err) {
      notifyError(err, "Couldn’t send the email. Try again.");
    } finally {
      setBusy(false);
      setConfirming(false);
    }
  }

  return (
    <form onSubmit={(e) => { e.preventDefault(); if (ready && !busy) void send(); }}>
      <div className="admin-field">
        <label htmlFor="email-subject">Subject</label>
        <input id="email-subject" className="admin-input" maxLength={150} value={subject}
          onChange={(e) => { setSubject(e.target.value); setConfirming(false); }} />
      </div>
      <div className="admin-field">
        <label htmlFor="email-message">Message</label>
        <textarea id="email-message" className="admin-textarea" rows={7} maxLength={5000} value={message}
          onChange={(e) => { setMessage(e.target.value); setConfirming(false); }} />
        <p className="admin-cell-muted">Starts with “Hi” and their name, in the same design as your other emails.</p>
      </div>
      <div className="admin-modal-actions" style={{ justifyContent: "flex-start", alignItems: "center", flexWrap: "wrap" }}>
        <button type="submit" className="admin-btn admin-btn-primary" disabled={!ready || busy}>
          {busy ? "Sending…" : confirming ? `Yes, send to ${people}` : "Send email"}
        </button>
        {confirming && !busy && (
          <>
            <button type="button" className="admin-btn" onClick={() => setConfirming(false)}>Cancel</button>
            <span className="admin-cell-muted" role="status">This can’t be undone.</span>
          </>
        )}
      </div>
    </form>
  );
}
