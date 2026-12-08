"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { authedFetch } from "@/lib/auth-store";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { WorkspaceIcon } from "@/components/dashboard/workspace-icon";
import { notifyError, notifySuccess } from "@/lib/notify";

const DEPARTMENTS = [
  ["PAYMENTS", "Payments"],
  ["DISPUTES", "Disputes"],
  ["ACCOUNT", "Account"],
  ["VERIFICATION", "Identity verification"],
  ["OTHER", "Something else"],
] as const;

const PRIORITIES = [
  ["LOW", "Low"],
  ["MEDIUM", "Medium"],
  ["HIGH", "High"],
  ["URGENT", "Urgent"],
] as const;

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const MAX_FILES = 5;
const ACCEPT = "image/jpeg,image/png,image/webp,application/pdf";

interface TicketSummary {
  id: string;
  reference: string;
  subject: string;
  category: string;
  priority: "LOW" | "MEDIUM" | "HIGH" | "URGENT";
  status: "OPEN" | "PENDING" | "RESOLVED" | "CLOSED";
  messageCount: number;
  updatedAt: string;
}

const statusTone: Record<TicketSummary["status"], string> = {
  OPEN: "bg-primary/15 text-primary",
  PENDING: "bg-warning/15 text-warning",
  RESOLVED: "bg-success/15 text-success",
  CLOSED: "bg-surface-muted text-fg-muted",
};
const priorityTone: Record<TicketSummary["priority"], string> = {
  LOW: "bg-surface-muted text-fg-muted",
  MEDIUM: "bg-primary/10 text-primary",
  HIGH: "bg-warning/15 text-warning",
  URGENT: "bg-danger/15 text-danger",
};

const dateFormat = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium" });

export default function SupportPage() {
  const [view, setView] = useState<"list" | "new">("list");
  const [tickets, setTickets] = useState<TicketSummary[]>();
  const [loadError, setLoadError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const request = new AbortController();
    authedFetch<TicketSummary[]>("/support/tickets", { signal: request.signal })
      .then((list) => { if (!request.signal.aborted) setTickets(list); })
      .catch(() => { if (!request.signal.aborted) setLoadError(true); });
    return () => request.abort();
  }, [attempt]);

  if (view === "new") {
    return <NewTicketForm onCancel={() => setView("list")} onCreated={() => { setView("list"); setAttempt((v) => v + 1); }} />;
  }

  return (
    <div className="workspace-content">
      <header className="workspace-page-heading">
        <div>
          <h1>Support tickets</h1>
          <p>Ask our team for help and track your requests.</p>
        </div>
        <Button onClick={() => setView("new")}>
          <WorkspaceIcon name="plus" className="size-4" /> New ticket
        </Button>
      </header>

      <section className="workspace-panel">
        <div className="workspace-panel-body">
          <h2>Your tickets</h2>
          {loadError ? (
            <div className="workspace-message" role="alert">
              <p>Couldn’t load your tickets.</p>
              <Button variant="outline" onClick={() => { setLoadError(false); setAttempt((v) => v + 1); }}>Try again</Button>
            </div>
          ) : !tickets ? (
            <p className="workspace-message" role="status">Loading tickets…</p>
          ) : tickets.length === 0 ? (
            <div className="workspace-message workspace-empty">
              <span className="workspace-tile-icon" aria-hidden="true"><WorkspaceIcon name="support" /></span>
              <h3>No tickets yet</h3>
              <p>Open a ticket and our team will help you out.</p>
              <Button variant="outline" onClick={() => setView("new")}>Open a ticket</Button>
            </div>
          ) : (
            <ul className="mt-3 grid gap-3">
              {tickets.map((t) => (
                <li key={t.id} className="flex items-center justify-between gap-3 rounded-lg border border-border bg-bg p-4">
                  <div className="min-w-0">
                    <p className="truncate font-display font-semibold">{t.subject}</p>
                    <p className="text-xs text-fg-muted">{t.reference} · {t.messageCount} message{t.messageCount === 1 ? "" : "s"} · {dateFormat.format(new Date(t.updatedAt))}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <span className={`rounded-full px-2 py-0.5 text-[0.7rem] font-semibold ${priorityTone[t.priority]}`}>{t.priority.toLowerCase()}</span>
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusTone[t.status]}`}>{t.status.toLowerCase()}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}

function NewTicketForm({ onCancel, onCreated }: { onCancel: () => void; onCreated: () => void }) {
  const [department, setDepartment] = useState("");
  const [priority, setPriority] = useState("MEDIUM");
  const [relatedReference, setRelatedReference] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  function addFiles(selected: FileList | null) {
    if (!selected) return;
    const valid: File[] = [];
    for (const f of Array.from(selected)) {
      const ok = f.type.startsWith("image/") || f.type === "application/pdf";
      if (!ok) { setError("Only images or PDFs can be attached."); continue; }
      if (f.size > MAX_FILE_BYTES) { setError(`"${f.name}" is larger than 10 MB.`); continue; }
      valid.push(f);
    }
    setFiles((current) => [...current, ...valid].slice(0, MAX_FILES));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (!department) return setError("Choose a department.");
    if (subject.trim().length < 3) return setError("Add a short subject.");
    if (message.trim().length < 10) return setError("Describe your issue (at least 10 characters).");

    const payload: Record<string, unknown> = {
      subject: subject.trim(),
      category: department,
      priority,
      message: message.trim(),
    };
    if (relatedReference.trim()) payload.relatedReference = relatedReference.trim();
    if (files.length) payload.attachments = files.map((f) => ({ fileName: f.name, contentType: f.type, sizeBytes: f.size }));

    setSubmitting(true);
    try {
      await authedFetch("/support/tickets", { method: "POST", body: JSON.stringify(payload) });
      notifySuccess("Ticket opened", { description: "Our support team will reply here." });
      onCreated();
    } catch (err) {
      notifyError(err, "Couldn’t open your ticket. Try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="workspace-content max-w-3xl">
      <nav className="text-sm text-fg-muted" aria-label="Breadcrumb">
        <button type="button" className="hover:text-fg" onClick={onCancel}>Support tickets</button>
        <span className="mx-1.5">›</span>
        <span className="font-semibold text-fg">New ticket</span>
      </nav>
      <button type="button" onClick={onCancel} className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-fg-muted hover:text-fg">
        <WorkspaceIcon name="arrow" className="size-4 rotate-180" /> Back to Support tickets
      </button>
      <header className="mt-3">
        <h1 className="font-display text-2xl font-bold tracking-tight">Open a support ticket</h1>
        <p className="mt-1 text-sm text-fg-muted">Tell us what happened. A payment or escrow reference helps us find it straight away.</p>
      </header>

      <section className="workspace-panel mt-5">
        <form onSubmit={submit} className="workspace-panel-body grid gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Department" htmlFor="t-dept" required>
              <select id="t-dept" value={department} onChange={(e) => setDepartment(e.target.value)}
                className="h-11 w-full rounded-md border border-border bg-surface px-3 text-sm">
                <option value="">Choose a department</option>
                {DEPARTMENTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </Field>
            <Field label="Priority" htmlFor="t-priority">
              <select id="t-priority" value={priority} onChange={(e) => setPriority(e.target.value)}
                className="h-11 w-full rounded-md border border-border bg-surface px-3 text-sm">
                {PRIORITIES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
              <p className="mt-1 text-xs text-fg-muted">Urgent: money missing or account locked.</p>
            </Field>
          </div>

          <Field label="Related escrow or payment reference" htmlFor="t-ref" optional>
            <Input id="t-ref" value={relatedReference} onChange={(e) => setRelatedReference(e.target.value)}
              placeholder="e.g. the escrow ID or payment reference" className="h-11" />
          </Field>

          <Field label="Subject" htmlFor="t-subject" required>
            <Input id="t-subject" value={subject} onChange={(e) => setSubject(e.target.value)}
              placeholder="A short summary of the problem" className="h-11" maxLength={140} />
          </Field>

          <Field label="Message" htmlFor="t-message" required
            aside={<span className="text-xs text-fg-muted">{message.length.toLocaleString()} / 5,000</span>}>
            <textarea id="t-message" rows={5} value={message} maxLength={5000} onChange={(e) => setMessage(e.target.value)}
              placeholder="What happened, when, and what you expected to happen."
              className="w-full rounded-md border border-border bg-surface p-3 text-sm focus-visible:border-primary focus-visible:outline-none" />
          </Field>

          <div>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-sm font-semibold">
                <WorkspaceIcon name="arrow" className="size-4 -rotate-90 text-success" /> Attachments <span className="font-normal text-fg-muted">(optional)</span>
              </span>
              <span className="text-xs text-fg-muted">{files.length}/{MAX_FILES} files</span>
            </div>
            <button type="button" onClick={() => fileInput.current?.click()}
              onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); addFiles(e.dataTransfer.files); }}
              className="mt-2 flex w-full flex-col items-center gap-1 rounded-md border border-dashed border-border bg-surface-muted p-6 text-center hover:border-primary">
              <WorkspaceIcon name="arrow" className="size-6 -rotate-90 text-primary" />
              <span className="text-sm font-semibold text-primary">Drop files here or click to upload</span>
              <span className="text-xs text-fg-muted">JPEG, PNG, WEBP, PDF (max. 10 MB each, up to 5 files)</span>
            </button>
            <input ref={fileInput} type="file" accept={ACCEPT} multiple className="sr-only" onChange={(e) => addFiles(e.target.files)} />
            {files.length > 0 && (
              <ul className="mt-2 grid gap-1.5">
                {files.map((f, i) => (
                  <li key={`${f.name}-${i}`} className="flex items-center justify-between gap-2 rounded border border-border px-3 py-2 text-sm">
                    <span className="flex min-w-0 items-center gap-2">
                      <WorkspaceIcon name={f.type === "application/pdf" ? "doc" : "buy"} className="size-4 shrink-0 text-fg-muted" />
                      <span className="truncate">{f.name}</span>
                    </span>
                    <button type="button" aria-label={`Remove ${f.name}`} onClick={() => setFiles((c) => c.filter((_, idx) => idx !== i))}
                      className="shrink-0 text-fg-muted hover:text-danger">
                      <WorkspaceIcon name="close" className="size-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-2 text-xs text-fg-muted">Files aren’t stored yet (no object storage configured) — only their details are recorded.</p>
          </div>

          {error && <p role="alert" className="rounded-md border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger">{error}</p>}

          <div className="flex justify-end gap-2 border-t border-border pt-4">
            <Button type="button" variant="ghost" onClick={onCancel}>Cancel</Button>
            <Button type="submit" disabled={submitting}>
              <WorkspaceIcon name="arrow" className="size-4" /> {submitting ? "Opening…" : "Open ticket"}
            </Button>
          </div>
        </form>
      </section>
    </div>
  );
}

function Field({ label, htmlFor, required, optional, aside, children }: {
  label: string; htmlFor: string; required?: boolean; optional?: boolean; aside?: React.ReactNode; children: React.ReactNode;
}) {
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <label htmlFor={htmlFor} className="text-sm font-semibold">
          {label}
          {required && <span className="text-danger"> *</span>}
          {optional && <span className="font-normal text-fg-muted"> (optional)</span>}
        </label>
        {aside}
      </div>
      {children}
    </div>
  );
}
