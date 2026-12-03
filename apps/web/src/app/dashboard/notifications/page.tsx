"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { authedFetch } from "@/lib/auth-store";
import { WorkspaceIcon, type WorkspaceIconName } from "@/components/dashboard/workspace-icon";
import { notifyError, notifySuccess } from "@/lib/notify";

interface NotificationItem {
  id: string;
  type: string;
  title: string;
  body: string;
  read: boolean;
  createdAt: string;
}
interface NotificationsResponse {
  unreadCount: number;
  items: NotificationItem[];
}

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} h ago`;
  return new Date(iso).toLocaleDateString("en-US", { weekday: "short", hour: "2-digit", minute: "2-digit" });
}

// Map a notification's type/title onto one of the workspace icons.
function iconFor(n: NotificationItem): WorkspaceIconName {
  const t = `${n.type} ${n.title}`.toLowerCase();
  if (/dispute/.test(t)) return "dispute";
  if (/deliver|ship|dispatch|tracking|arriv/.test(t)) return "open";
  if (/releas|paid|payout|wallet|credit|fund|refund/.test(t)) return "wallet";
  if (/verif|identit|kyc/.test(t)) return "verify";
  if (/lock|secur|escrow|held/.test(t)) return "lock";
  if (/sign|login|device|password|security/.test(t)) return "settings";
  return "bell";
}

function isToday(iso: string): boolean {
  const d = new Date(iso);
  const now = new Date();
  return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
}

export default function NotificationsPage() {
  const [data, setData] = useState<NotificationsResponse | null>(null);
  const [loadError, setLoadError] = useState(false);

  const load = useCallback(() => {
    authedFetch<NotificationsResponse>("/notifications")
      .then((d) => { setData(d); setLoadError(false); })
      .catch(() => setLoadError(true));
  }, []);

  useEffect(() => { load(); }, [load]);

  async function markRead(id: string) {
    try {
      setData(await authedFetch<NotificationsResponse>(`/notifications/${id}/read`, { method: "POST" }));
    } catch (err) {
      notifyError(err, "Couldn’t mark that notification as read.");
    }
  }
  async function markAll() {
    try {
      setData(await authedFetch<NotificationsResponse>("/notifications/read-all", { method: "POST" }));
      notifySuccess("All notifications marked as read");
    } catch (err) {
      notifyError(err, "Couldn’t mark your notifications as read.");
    }
  }

  const items = data?.items ?? [];
  const unread = data?.unreadCount ?? 0;
  const groups = [
    { label: "Today", items: items.filter((n) => isToday(n.createdAt)) },
    { label: "Earlier", items: items.filter((n) => !isToday(n.createdAt)) },
  ].filter((g) => g.items.length > 0);

  return (
    <div className="workspace-content max-w-2xl">
      <div className="flex items-center justify-between">
        <Link
          href="/dashboard"
          aria-label="Back to dashboard"
          className="grid size-11 place-items-center rounded-full bg-surface-muted text-fg transition hover:bg-black hover:text-white"
        >
          <WorkspaceIcon name="arrow" className="size-5 rotate-180" />
        </Link>
        {unread > 0 && (
          <button type="button" onClick={markAll} className="min-h-11 px-1 text-sm font-semibold text-fg-muted hover:text-fg">
            Mark all read
          </button>
        )}
      </div>

      <div className="mt-3 flex items-baseline gap-2.5">
        <h1 className="font-display text-3xl font-bold tracking-tight">Notifications</h1>
        {unread > 0 && (
          <span className="rounded-full bg-primary px-2.5 py-0.5 text-[0.8rem] font-bold text-black">{unread} new</span>
        )}
      </div>

      {loadError ? (
        <p role="alert" className="mt-8 text-sm text-fg-muted">Couldn&rsquo;t load your notifications.</p>
      ) : !data ? (
        <p role="status" className="mt-8 text-sm text-fg-muted">Loading…</p>
      ) : items.length === 0 ? (
        <div className="mt-10 flex flex-col items-center gap-3 text-center">
          <span className="grid size-14 place-items-center rounded-2xl bg-surface-muted text-fg-muted"><WorkspaceIcon name="bell" className="size-6" /></span>
          <p className="font-display text-lg font-bold">You&rsquo;re all caught up</p>
          <p className="max-w-sm text-sm text-fg-muted">Updates about your deals, payments and disputes will show up here.</p>
        </div>
      ) : (
        groups.map((g) => (
          <section key={g.label} className="mt-6">
            <h2 className="mb-2 px-1 text-xs font-semibold uppercase tracking-[0.06em] text-fg-muted">{g.label}</h2>
            <ul className="space-y-1">
              {g.items.map((n) => {
                const unreadItem = !n.read;
                return (
                  <li key={n.id}>
                    <button
                      type="button"
                      onClick={() => { if (unreadItem) markRead(n.id); }}
                      className={`flex w-full items-start gap-3.5 rounded-2xl p-3.5 text-left transition ${
                        unreadItem ? "bg-surface-muted" : "bg-transparent hover:bg-surface-muted"
                      }`}
                    >
                      <span className={`grid size-11 flex-none place-items-center rounded-2xl ${
                        unreadItem ? "bg-black text-primary" : "bg-surface-muted text-fg"
                      }`}>
                        <WorkspaceIcon name={iconFor(n)} className="size-5" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold">{n.title}</span>
                        <span className="mt-0.5 block text-sm leading-snug text-fg-muted">{n.body}</span>
                        <span className="mt-1.5 block text-xs text-fg-muted/80">{timeAgo(n.createdAt)}</span>
                      </span>
                      {unreadItem && (
                        <span aria-label="Unread" className="mt-1.5 size-2.5 flex-none rounded-full bg-primary ring-2 ring-black" />
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}
