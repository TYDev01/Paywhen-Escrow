"use client";

import * as React from "react";
import Link from "next/link";
import { apiFetch } from "@/lib/api";
import { afterVerify, rememberAfterVerify } from "@/lib/after-verify";
import { getAccessToken } from "@/lib/auth-store";
import { PwysAuthShell } from "@/components/pwys/pwys-auth-shell";
import { notifyError, notifySuccess } from "@/lib/notify";

export default function VerifyEmailPage() {
  const [state, setState] = React.useState<"working" | "done" | "error">("working");
  const [signedIn, setSignedIn] = React.useState(false);
  // Where they were heading when they signed up, e.g. a payment link.
  const [next, setNext] = React.useState<string | null>(null);

  React.useEffect(() => {
    setSignedIn(Boolean(getAccessToken()));
    const token = new URLSearchParams(window.location.search).get("token");
    if (!token) {
      setState("error");
      notifyError("This confirmation link is incomplete. Open the link from your email again.", "", { id: "verify-email" });
      return;
    }
    apiFetch("/auth/verify-email", { method: "POST", body: JSON.stringify({ token }) })
      .then(() => {
        setNext(afterVerify());
        rememberAfterVerify(null);
        setState("done");
        notifySuccess("Email confirmed", { id: "verify-email" });
      })
      .catch((err: unknown) => {
        setState("error");
        // The heading explains what went wrong; keep the toast to one plain sentence
        // (a malformed link would otherwise surface a raw validation message).
        notifyError(
          err instanceof TypeError ? err : "This confirmation link is invalid or has expired.",
          "This confirmation link is invalid or has expired.",
          { id: "verify-email" },
        );
      });
  }, []);

  const heading = {
    working: { title: "Confirming your email", description: "This only takes a moment." },
    done: { title: "Email confirmed", description: "You’re all set to create, fund and pay for escrows." },
    error: { title: "That link didn’t work", description: "Confirmation links expire after 24 hours and stop working once a newer one is sent." },
  }[state];

  return (
    <PwysAuthShell title={heading.title} description={heading.description}>
      <div className="pwys-auth-status">
        {state === "working" && <p role="status" className="pwys-auth-status-note">Checking your link…</p>}
        {state === "done" && (
          <Link
            href={signedIn ? (next ?? "/dashboard") : next ? `/login?next=${encodeURIComponent(next)}` : "/login"}
            className="pwys-btn pwys-btn-block"
          >
            {signedIn ? (next ? "Continue" : "Go to your dashboard") : "Log in"}
          </Link>
        )}
        {state === "error" && (
          <>
            <Link href={signedIn ? "/dashboard" : "/login"} className="pwys-btn pwys-btn-block">
              {signedIn ? "Go to your dashboard" : "Log in"}
            </Link>
            <p className="pwys-auth-status-note">
              {signedIn ? "Use “Resend the link” at the top of your dashboard to get a new one." : "After you log in, use “Resend the link” at the top of your dashboard."}
            </p>
          </>
        )}
      </div>
    </PwysAuthShell>
  );
}
