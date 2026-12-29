"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ApiError } from "@/lib/api";
import { afterVerify, rememberAfterVerify } from "@/lib/after-verify";
import { authedFetch, getAccessToken } from "@/lib/auth-store";
import { PwysAuthShell } from "@/components/pwys/pwys-auth-shell";
import { notifyError, notifySuccess } from "@/lib/notify";

const CHECK_EVERY_MS = 4000;
const RESEND_WAIT_S = 60;

/** Shown after sign-up: waits for the emailed link to be opened, then moves on by itself. */
export default function CheckEmailPage() {
  const router = useRouter();
  const [email, setEmail] = React.useState<string | null>(null);
  const [next, setNext] = React.useState("/dashboard");
  const [wait, setWait] = React.useState(RESEND_WAIT_S);
  const [sending, setSending] = React.useState(false);

  React.useEffect(() => {
    const target = afterVerify() ?? "/dashboard";
    setNext(target);
    if (!getAccessToken()) {
      router.replace(`/login?next=${encodeURIComponent(target)}`);
      return;
    }
    let active = true;
    const check = async () => {
      if (document.hidden) return;
      try {
        const me = await authedFetch<{ email: string; emailVerified: boolean }>("/me");
        if (!active) return;
        setEmail(me.email);
        if (me.emailVerified) {
          active = false;
          rememberAfterVerify(null);
          notifySuccess("Email confirmed", { id: "verify-email" });
          router.replace(target);
        }
      } catch (err) {
        if (active && err instanceof ApiError && err.status === 401) {
          active = false;
          router.replace(`/login?next=${encodeURIComponent(target)}`);
        }
        // Anything else is a hiccup: the next check tries again.
      }
    };
    void check();
    const timer = setInterval(check, CHECK_EVERY_MS);
    document.addEventListener("visibilitychange", check);
    return () => {
      active = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [router]);

  React.useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  async function resend() {
    setSending(true);
    try {
      await authedFetch("/auth/resend-verification", { method: "POST" });
      notifySuccess("New link sent", { id: "verify-email", description: "Use the newest email. It can take a minute to arrive." });
      setWait(RESEND_WAIT_S);
    } catch (err) {
      notifyError(err, "Couldn’t send a new link. Try again.", { id: "verify-email" });
    } finally {
      setSending(false);
    }
  }

  return (
    <PwysAuthShell
      title="Check your email"
      description={`We sent a confirmation link to ${email ?? "your email address"}. Open it to finish setting up your account.`}
    >
      <div className="pwys-auth-status">
        <p role="status" className="pwys-auth-status-note">
          Waiting for you to confirm… This page moves on by itself once you do.
        </p>
        <button type="button" className="pwys-btn pwys-btn-block" onClick={resend} disabled={sending || wait > 0}>
          {sending ? "Sending…" : wait > 0 ? `Resend the link in ${wait}s` : "Resend the link"}
        </button>
        <p className="pwys-auth-status-note">Can’t find it? Check your spam or junk folder.</p>
      </div>
      <p className="pwys-auth-switch">
        <Link href={next} className="pwys-link">I’ll do this later</Link>
      </p>
    </PwysAuthShell>
  );
}
