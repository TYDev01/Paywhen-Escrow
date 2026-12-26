"use client";

import { useEffect, useState } from "react";
import { AdminFeedback, fmtDateTime, useAdmin } from "@/components/admin/admin-core";
import { EmailComposer } from "@/components/admin/email-composer";

interface Person { id: string; email: string; displayName: string }
interface EmailLog {
  everyone: number;
  emails: {
    id: string;
    subject: string;
    message: string;
    audience: "ALL" | "SELECTED";
    sentBy: string | null;
    recipient: string | null;
    total: number;
    sent: number;
    failed: number;
    waiting: number;
    createdAt: string;
  }[];
}

export default function AdminEmailPage() {
  const { data, status, reload } = useAdmin<EmailLog>("/admin/emails");
  const [audience, setAudience] = useState<"SELECTED" | "ALL">("SELECTED");
  const [people, setPeople] = useState<Person[]>([]);

  // Follow delivery until everything has gone out.
  const sending = data?.emails.some((e) => e.waiting > 0) ?? false;
  useEffect(() => {
    if (!sending) return;
    const t = setInterval(reload, 3000);
    return () => clearInterval(t);
  }, [sending, reload]);

  if (!data) return <section className="admin-panel"><AdminFeedback status={status} onRetry={reload} /></section>;

  return (
    <>
      <div className="admin-page-intro">
        <h1>Email users</h1>
        <p>Write to a few people or to everyone.</p>
      </div>

      <section className="admin-panel">
        <div className="admin-panel-head"><h2>New email</h2></div>
        <div className="admin-panel-body">
          <div className="flex flex-wrap gap-4 text-sm" role="radiogroup" aria-label="Send to">
            <label className="flex items-center gap-2">
              <input type="radio" name="audience" checked={audience === "SELECTED"} onChange={() => setAudience("SELECTED")} />
              Choose people
            </label>
            <label className="flex items-center gap-2">
              <input type="radio" name="audience" checked={audience === "ALL"} onChange={() => setAudience("ALL")} />
              All users ({data.everyone})
            </label>
          </div>
          {audience === "SELECTED"
            ? <PeoplePicker people={people} onChange={setPeople} />
            : <p className="admin-cell-muted mt-2">Everyone with a verified email, except deactivated accounts.</p>}
          {/* A different audience must be confirmed again; the text typed so far is kept. */}
          <EmailComposer
            recipients={audience === "ALL" ? { audience } : { audience, userIds: people.map((p) => p.id) }}
            count={audience === "ALL" ? data.everyone : people.length}
            onSent={() => { setPeople([]); reload(); }}
          />
        </div>
      </section>

      <section className="admin-panel">
        <div className="admin-panel-head"><h2>Sent emails</h2></div>
        {data.emails.length === 0 ? (
          <div className="admin-empty">Nothing sent yet.</div>
        ) : (
          <div className="admin-table-scroll">
            <table className="admin-table">
              <thead><tr><th>Email</th><th>To</th><th>Delivery</th><th>Sent</th></tr></thead>
              <tbody>
                {data.emails.map((e) => (
                  <tr key={e.id}>
                    <td>
                      <details>
                        <summary className="admin-cell-strong cursor-pointer">{e.subject}</summary>
                        <p className="mt-2 max-w-prose whitespace-pre-line break-words text-sm">{e.message}</p>
                      </details>
                    </td>
                    <td className="admin-nowrap">
                      {e.audience === "ALL" ? `All users (${e.total})` : (e.recipient ?? `${e.total} people`)}
                    </td>
                    <td className="admin-nowrap">
                      {e.waiting > 0 ? `Sending… ${e.sent + e.failed} of ${e.total}` : `${e.sent} sent`}
                      {e.failed > 0 && <span className="text-danger"> · {e.failed} failed</span>}
                    </td>
                    <td className="admin-nowrap admin-cell-muted">
                      {fmtDateTime(e.createdAt)}{e.sentBy && <div>by {e.sentBy}</div>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}

function PeoplePicker({ people, onChange }: { people: Person[]; onChange: (next: Person[]) => void }) {
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setQuery(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);
  const { data } = useAdmin<Person[]>(query ? `/admin/users?search=${encodeURIComponent(query)}` : "");
  const matches = query && search.trim() ? (data ?? []).filter((u) => !people.some((p) => p.id === u.id)).slice(0, 6) : [];

  return (
    <div className="admin-field">
      <label htmlFor="email-people">To</label>
      {people.length > 0 && (
        <ul className="admin-roletags">
          {people.map((p) => (
            <li key={p.id} className="admin-roletag flex items-center gap-1.5">
              {p.displayName}
              <button type="button" aria-label={`Remove ${p.displayName}`} onClick={() => onChange(people.filter((x) => x.id !== p.id))}>✕</button>
            </li>
          ))}
        </ul>
      )}
      <input id="email-people" className="admin-input" placeholder="Search name or email…" autoComplete="off"
        value={search} onChange={(e) => setSearch(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== "Enter") return;
          e.preventDefault();
          if (matches[0]) { onChange([...people, matches[0]]); setSearch(""); }
        }} />
      {matches.length > 0 && (
        <ul className="overflow-hidden rounded-md border border-border" aria-label="Matching users">
          {matches.map((u) => (
            <li key={u.id} className="border-t border-border first:border-t-0">
              <button type="button" className="w-full px-3 py-2 text-left text-sm hover:bg-surface-muted"
                onClick={() => { onChange([...people, u]); setSearch(""); }}>
                <span className="font-semibold">{u.displayName}</span> <span className="admin-cell-muted break-all">{u.email}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
