"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { authedFetch } from "@/lib/auth-store";
import { WorkspaceIcon } from "./workspace-icon";
import { notifyError } from "@/lib/notify";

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
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<NotificationsResponse | null>(null);

  const load = useCallback(() => {
    authedFetch<NotificationsResponse>("/notifications")
      .then(setData)
      .catch(() => { /* leave previous state */ });
  }, []);

  // Initial load + light polling so the badge stays roughly fresh.
  useEffect(() => {
    load();
    const timer = setInterval(load, 45_000);
    return () => clearInterval(timer);
  }, [load]);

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
    } catch (err) {
      notifyError(err, "Couldn’t mark your notifications as read.");
    }
  }

  const unread = data?.unreadCount ?? 0;

  return (
    <div className="workspace-usermenu workspace-notif">
      <button type="button" className="workspace-topbar-icon workspace-notif-trigger" aria-label={`Notifications${unread ? ` (${unread} unread)` : ""}`}
        aria-haspopup="menu" aria-expanded={open} onClick={() => { setOpen((v) => !v); if (!open) load(); }}>
        <WorkspaceIcon name="bell" />
        {unread > 0 && <span className="workspace-notif-badge">{unread > 9 ? "9+" : unread}</span>}
      </button>

      {open && (
        <>
          <button type="button" aria-hidden tabIndex={-1} className="workspace-usermenu-backdrop" onClick={() => setOpen(false)} />
          <div className="workspace-notif-pop" role="menu">
            <div className="workspace-notif-head">
              <strong>Notifications</strong>
              {unread > 0 && <button type="button" onClick={markAll}>Mark all read</button>}
            </div>
            <div className="workspace-notif-list">
              {!data ? (
                <div className="workspace-notif-empty">Loading…</div>
              ) : data.items.length === 0 ? (
                <div className="workspace-notif-empty">You’re all caught up.</div>
              ) : (
                data.items.map((n) => (
                  <button key={n.id} type="button" className="workspace-notif-item" data-unread={!n.read}
                    onClick={() => { if (!n.read) markRead(n.id); }}>
                    <span className="workspace-notif-dot" aria-hidden />
                    <span className="workspace-notif-body">
                      <strong>{n.title}</strong>
                      <span>{n.body}</span>
                      <time dateTime={n.createdAt}>{timeAgo(n.createdAt)}</time>
                    </span>
                  </button>
                ))
              )}
            </div>
            <Link
              href="/dashboard/notifications"
              onClick={() => setOpen(false)}
              style={{ display: "block", padding: "0.6rem", textAlign: "center", fontSize: "0.8125rem", fontWeight: 600, borderTop: "1px solid rgb(var(--border))" }}
            >
              See all notifications
            </Link>
          </div>
        </>
      )}
    </div>
  );
}
