"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ApiError } from "@/lib/api";
import { authedFetch, getAccessToken, logout } from "@/lib/auth-store";
import { Brand } from "@/components/ui/brand";
import { WorkspaceAvatar } from "@/components/dashboard/workspace-avatar";
import { WorkspaceIcon, type WorkspaceIconName } from "@/components/dashboard/workspace-icon";
import { notifySuccess } from "@/lib/notify";

interface Me {
  displayName: string;
  email: string;
  roles: string[];
  avatarUrl: string | null;
}

type NavItem = { href: string; label: string; icon: WorkspaceIconName };
const NAV: NavItem[] = [
  { href: "/admin", label: "Overview", icon: "overview" },
  { href: "/admin/users", label: "Users", icon: "account" },
  { href: "/admin/transactions", label: "Transactions", icon: "history" },
  { href: "/admin/kyc", label: "KYC review", icon: "verify" },
  { href: "/admin/disputes", label: "Disputes", icon: "dispute" },
  { href: "/admin/deposits", label: "Deposits", icon: "card" },
  { href: "/admin/approvals", label: "Approvals", icon: "wallet" },
  { href: "/admin/support", label: "Support", icon: "support" },
  { href: "/admin/email", label: "Email users", icon: "mail" },
];

function titleFor(pathname: string): string {
  return NAV.find((n) => (n.href === "/admin" ? pathname === n.href : pathname.startsWith(n.href)))?.label ?? "Admin";
}

export function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [me, setMe] = useState<Me | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "denied" | "error">("loading");
  const [menuOpen, setMenuOpen] = useState(false);
  const menuToggle = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!getAccessToken()) {
      router.replace("/login");
      return;
    }
    const ac = new AbortController();
    authedFetch<Me>("/me", { signal: ac.signal })
      .then((data) => {
        if (ac.signal.aborted) return;
        setMe(data);
        setState(data.roles.includes("ADMIN") ? "ok" : "denied");
      })
      .catch((err: unknown) => {
        if (ac.signal.aborted) return;
        if (err instanceof ApiError && err.status === 401) {
          router.replace("/login");
          return;
        }
        setState("error");
      });
    return () => ac.abort();
  }, [router]);

  // Apply the saved theme so admin matches the dashboard light/dark choice.
  useEffect(() => {
    try {
      const stored = localStorage.getItem("escrow.theme");
      const dark = stored === "dark" || (!stored && window.matchMedia?.("(prefers-color-scheme: dark)").matches);
      document.documentElement.classList.toggle("dark", !!dark);
    } catch {
      /* storage unavailable */
    }
  }, []);

  async function signOut() {
    await logout();
    notifySuccess("You’ve been logged out", { id: "logout" });
    router.replace("/login");
  }

  if (state === "loading") {
    return <div className="admin-boot" role="status" aria-busy="true">Checking access…</div>;
  }
  if (state === "denied") {
    return (
      <div className="admin-gate" role="alert">
        <WorkspaceIcon name="lock" className="size-8 text-fg-muted" />
        <h1>Admin access required</h1>
        <p>Your account doesn’t have the ADMIN role. If you need access, ask an existing administrator to grant it.</p>
        <Link href="/dashboard" className="admin-btn admin-btn-primary">Back to dashboard</Link>
      </div>
    );
  }
  if (state === "error") {
    return (
      <div className="admin-gate" role="alert">
        <h1>Couldn’t verify your access</h1>
        <p>Check your connection and reload the page.</p>
        <Link href="/dashboard" className="admin-btn">Back to dashboard</Link>
      </div>
    );
  }

  return (
    <div className="admin" data-menu-open={menuOpen}>
      <header className="admin-mobile-header">
        <Brand />
        <button ref={menuToggle} type="button" className="admin-menu-toggle" aria-expanded={menuOpen}
          onClick={() => setMenuOpen((v) => !v)}>
          <WorkspaceIcon name={menuOpen ? "close" : "menu"} /> {menuOpen ? "Close" : "Menu"}
        </button>
      </header>

      {menuOpen && <button type="button" aria-hidden tabIndex={-1} className="admin-backdrop" onClick={() => setMenuOpen(false)} />}

      <aside className="admin-sidebar" data-open={menuOpen}>
        <div className="admin-brand">
          <Brand />
          <span className="admin-badge">Admin</span>
        </div>
        <nav className="admin-nav" aria-label="Admin">
          {NAV.map(({ href, label, icon }) => {
            const active = href === "/admin" ? pathname === href : pathname.startsWith(href);
            return (
              <Link key={href} href={href} className="admin-nav-link" aria-current={active ? "page" : undefined}
                onClick={() => setMenuOpen(false)}>
                <WorkspaceIcon name={icon} />
                <span>{label}</span>
              </Link>
            );
          })}
        </nav>
        <div className="admin-sidebar-floor">
          <Link href="/dashboard" className="admin-nav-link">
            <WorkspaceIcon name="arrow" />
            <span>Exit to dashboard</span>
          </Link>
          <button type="button" className="admin-nav-link" onClick={signOut}>
            <WorkspaceIcon name="logout" />
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      <main className="admin-main">
        <header className="admin-topbar">
          <h1 className="admin-topbar-title">{titleFor(pathname)}</h1>
          {me && (
            <div className="admin-topbar-user">
              <WorkspaceAvatar name={me.displayName} avatarUrl={me.avatarUrl} />
              <span className="admin-topbar-id">
                <strong>{me.displayName}</strong>
                <span>Administrator</span>
              </span>
            </div>
          )}
        </header>
        <div className="admin-content">{children}</div>
      </main>
    </div>
  );
}
