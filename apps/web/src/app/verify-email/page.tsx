"use client";

import * as React from "react";
import Link from "next/link";
import { apiFetch, ApiError } from "@/lib/api";
import { getAccessToken } from "@/lib/auth-store";
import { PwysAuthShell } from "@/components/pwys/pwys-auth-shell";

export default function VerifyEmailPage() {
  const [state, setState] = React.useState<"working" | "done" | "error">("working");
  const [message, setMessage] = React.useState<string | null>(null);
  const [signedIn, setSignedIn] = React.useState(false);

  React.useEffect(() => {
    setSignedIn(Boolean(getAccessToken()));
    const token = new URLSearchParams(window.location.search).get("token");
    if (!token) {
      setState("error");
      setMessage("This verification link is incomplete. Open the link from your email again.");
      return;
    }
    apiFetch("/auth/verify-email", { method: "POST", body: JSON.stringify({ token }) })
      .then(() => setState("done"))
      .catch((err: unknown) => {
        setState("error");
        setMessage(err instanceof ApiError ? err.message : "Could not reach the server. Try again.");
      });
  }, []);

  return (
    <PwysAuthShell title="Confirm your email" description="One quick step before you can create and pay for escrows.">
      {state === "working" && <p role="status">Confirming your email address…</p>}
      {state === "done" && (
        <>
          <p role="status" className="pwys-alert pwys-alert--success">Your email address is confirmed.</p>
          <Link href={signedIn ? "/dashboard" : "/login"} className="pwys-btn pwys-btn-block">
            {signedIn ? "Go to your dashboard" : "Log in"}
          </Link>
        </>
      )}
      {state === "error" && (
        <>
          <div role="alert" className="pwys-alert pwys-alert--error">{message}</div>
          <p className="pwys-auth-switch">
            You can send a new link from your dashboard.{" "}
            <Link href={signedIn ? "/dashboard" : "/login"} className="pwys-link">
              {signedIn ? "Go to dashboard" : "Log in"}
            </Link>
          </p>
        </>
      )}
    </PwysAuthShell>
  );
}
