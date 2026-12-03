"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { authedFetch, getAccessToken } from "@/lib/auth-store";
import { ApiError } from "@/lib/api";
import { WorkspaceIcon } from "@/components/dashboard/workspace-icon";
import { displayAmount } from "@/components/dashboard/transactions";
import { notifyError } from "@/lib/notify";

interface TxDetail {
  id: string;
  reference: string;
  state: string;
  agreement: { title: string; amountMinor: string; currency: string };
}

interface ChatMessage {
  id: string;
  body: string;
  authorName: string;
  mine: boolean;
  createdAt: string;
}

const QUICK_REPLIES = ["It arrived, all good ✓", "Can you send the receipt?", "Any update on shipping?"];

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  return (parts[0][0] + (parts[1]?.[0] ?? "")).toUpperCase();
}

export default function DealChatPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [tx, setTx] = React.useState<TxDetail | null>(null);
  const [messages, setMessages] = React.useState<ChatMessage[] | null>(null);
  const [draft, setDraft] = React.useState("");
  const [sending, setSending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const endRef = React.useRef<HTMLDivElement>(null);

  // Who the other party is, for left-bubble labels and the header.
  const other = React.useMemo(
    () => messages?.find((m) => !m.mine)?.authorName ?? null,
    [messages],
  );

  const loadMessages = React.useCallback(async () => {
    const data = await authedFetch<{ messages: ChatMessage[] }>(`/transactions/${params.id}/messages`);
    setMessages(data.messages);
  }, [params.id]);

  React.useEffect(() => {
    if (!getAccessToken()) {
      router.replace("/login");
      return;
    }
    authedFetch<TxDetail>(`/transactions/${params.id}`).then(setTx).catch(() => setTx(null));
    loadMessages().catch((e) => setError(e instanceof ApiError ? e.message : "Couldn’t load messages."));
    // Light polling so the other party's replies show up.
    const timer = setInterval(() => { loadMessages().catch(() => {}); }, 15_000);
    return () => clearInterval(timer);
  }, [params.id, router, loadMessages]);

  React.useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  async function send(text: string) {
    const value = text.trim();
    if (!value || sending) return;
    setSending(true);
    setError(null);
    try {
      const data = await authedFetch<{ messages: ChatMessage[] }>(`/transactions/${params.id}/messages`, {
        method: "POST",
        body: JSON.stringify({ body: value }),
      });
      setMessages(data.messages);
      setDraft("");
    } catch (e) {
      notifyError(e, "Couldn’t send your message. Try again.");
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="workspace-content max-w-2xl">
      <div className="flex h-[74vh] min-h-[32rem] flex-col overflow-hidden rounded-3xl border border-border bg-bg">
        {/* Header */}
        <div className="flex items-center gap-3 border-b border-border bg-surface px-4 py-3">
          <Link
            href={`/dashboard/transactions/${params.id}`}
            aria-label="Back to transaction"
            className="grid size-10 flex-none place-items-center rounded-full text-fg hover:bg-surface-muted"
          >
            <WorkspaceIcon name="arrow" className="size-5 rotate-180" />
          </Link>
          <span className="grid size-10 flex-none place-items-center rounded-full bg-primary font-bold text-black">
            {initials(other ?? tx?.agreement.title ?? "Deal")}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold">{other ?? tx?.agreement.title ?? "Deal chat"}</p>
            <p className="truncate text-xs text-fg-muted">
              {tx ? `${displayAmount(tx.agreement.amountMinor, tx.agreement.currency)} · ${tx.reference}` : "Loading…"}
            </p>
          </div>
          <Link
            href={`/dashboard/transactions/${params.id}`}
            className="flex-none rounded-full bg-black px-3 py-2 text-xs font-semibold text-primary"
          >
            View deal
          </Link>
        </div>

        {/* Messages */}
        <div className="flex flex-1 flex-col gap-2.5 overflow-y-auto p-4">
          {tx && (
            <div className="mx-auto flex items-center gap-2 rounded-2xl bg-black px-3.5 py-2.5 text-[0.8rem] text-white">
              <WorkspaceIcon name="lock" className="size-3.5 text-primary" />
              {displayAmount(tx.agreement.amountMinor, tx.agreement.currency)} held in escrow
            </div>
          )}

          {messages === null ? (
            <p className="mx-auto mt-6 text-sm text-fg-muted">Loading messages…</p>
          ) : messages.length === 0 ? (
            <p className="mx-auto mt-6 max-w-xs text-center text-sm text-fg-muted">
              No messages yet. Say hello and agree the details — everything here is saved with the deal.
            </p>
          ) : (
            messages.map((m) =>
              m.mine ? (
                <div
                  key={m.id}
                  className="max-w-[78%] self-end rounded-[20px] rounded-br-md bg-black px-3.5 py-2.5 text-[0.95rem] leading-snug text-white"
                >
                  {m.body}
                </div>
              ) : (
                <div
                  key={m.id}
                  className="max-w-[78%] self-start rounded-[20px] rounded-bl-md bg-surface px-3.5 py-2.5 text-[0.95rem] leading-snug text-fg shadow-subtle"
                >
                  {m.body}
                </div>
              ),
            )
          )}
          <div ref={endRef} />
        </div>

        {error && <p role="alert" className="px-4 pb-1 text-sm text-danger">{error}</p>}

        {/* Quick replies */}
        <div className="flex gap-2 overflow-x-auto px-3 pt-3">
          {QUICK_REPLIES.map((q) => (
            <button
              key={q}
              type="button"
              disabled={sending}
              onClick={() => send(q)}
              className="flex-none whitespace-nowrap rounded-full border border-border bg-surface px-3.5 py-2 text-[0.8rem] font-medium text-fg hover:border-fg disabled:opacity-50"
            >
              {q}
            </button>
          ))}
        </div>

        {/* Composer */}
        <form
          onSubmit={(e) => { e.preventDefault(); send(draft); }}
          className="flex items-center gap-2 p-3"
        >
          <label htmlFor="chat-msg" className="sr-only">Message</label>
          <input
            id="chat-msg"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Message the other party"
            className="h-11 min-w-0 flex-1 rounded-full border border-border bg-surface px-4 text-sm focus-visible:border-fg focus-visible:outline-none"
          />
          <button
            type="submit"
            aria-label="Send"
            disabled={!draft.trim() || sending}
            className="grid size-11 flex-none place-items-center rounded-full bg-primary text-black transition active:scale-95 disabled:opacity-50"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 19V5M5 12l7-7 7 7" />
            </svg>
          </button>
        </form>
      </div>
    </div>
  );
}
