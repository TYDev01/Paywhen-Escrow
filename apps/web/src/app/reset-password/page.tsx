"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { apiFetch, ApiError } from "@/lib/api";
import { clearTokens } from "@/lib/auth-store";
import { PwysAuthShell } from "@/components/pwys/pwys-auth-shell";
import { PwysInput, PwysField } from "@/components/pwys/pwys-form";

const schema = z
  .object({
    newPassword: z.string().min(10, "Use at least 10 characters").max(200),
    confirmPassword: z.string(),
  })
  .refine((v) => v.newPassword === v.confirmPassword, {
    message: "Passwords don’t match",
    path: ["confirmPassword"],
  });
type FormValues = z.infer<typeof schema>;

export default function ResetPasswordPage() {
  const router = useRouter();
  const [token, setToken] = React.useState<string | null>(null);
  const [ready, setReady] = React.useState(false);
  const [serverError, setServerError] = React.useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  React.useEffect(() => {
    setToken(new URLSearchParams(window.location.search).get("token"));
    setReady(true);
  }, []);

  const onSubmit = async (values: FormValues) => {
    setServerError(null);
    try {
      await apiFetch("/auth/reset-password", {
        method: "POST",
        body: JSON.stringify({ token, newPassword: values.newPassword }),
      });
      // Every session was signed out by the reset.
      clearTokens();
      router.replace("/login?passwordChanged=1");
    } catch (err) {
      setServerError(err instanceof ApiError ? err.message : "Could not reach the server. Try again.");
    }
  };

  return (
    <PwysAuthShell title="Choose a new password" description="This signs you out everywhere else.">
      {ready && !token ? (
        <div role="alert" className="pwys-alert pwys-alert--error">
          This reset link is incomplete. Open the link from your email again.
        </div>
      ) : (
        <>
          {serverError && <div role="alert" className="pwys-alert pwys-alert--error">{serverError}</div>}
          <form onSubmit={handleSubmit(onSubmit)} className="pwys-form" noValidate>
            <PwysField label="New password" htmlFor="newPassword" error={errors.newPassword?.message}>
              <PwysInput id="newPassword" type="password" autoComplete="new-password" {...register("newPassword")} />
            </PwysField>
            <PwysField label="Confirm new password" htmlFor="confirmPassword" error={errors.confirmPassword?.message}>
              <PwysInput id="confirmPassword" type="password" autoComplete="new-password" {...register("confirmPassword")} />
            </PwysField>
            <button type="submit" className="pwys-btn pwys-btn-block" disabled={isSubmitting || !token}>
              {isSubmitting ? "Saving…" : "Set new password"}
            </button>
          </form>
        </>
      )}
      <p className="pwys-auth-switch">
        Need a new link? <Link href="/forgot-password" className="pwys-link">Request one</Link>
      </p>
    </PwysAuthShell>
  );
}
