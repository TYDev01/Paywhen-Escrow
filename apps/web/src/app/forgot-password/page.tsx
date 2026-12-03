"use client";

import * as React from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { apiFetch, ApiError } from "@/lib/api";
import { PwysAuthShell } from "@/components/pwys/pwys-auth-shell";
import { PwysInput, PwysField } from "@/components/pwys/pwys-form";

const schema = z.object({ email: z.string().email("Enter a valid email") });
type FormValues = z.infer<typeof schema>;

export default function ForgotPasswordPage() {
  const [sent, setSent] = React.useState(false);
  const [serverError, setServerError] = React.useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  const onSubmit = async (values: FormValues) => {
    setServerError(null);
    try {
      await apiFetch("/auth/forgot-password", { method: "POST", body: JSON.stringify(values) });
      setSent(true);
    } catch (err) {
      setServerError(err instanceof ApiError ? err.message : "Could not reach the server. Try again.");
    }
  };

  return (
    <PwysAuthShell title="Reset your password" description="We’ll email you a link to choose a new password.">
      {sent ? (
        <p role="status" className="pwys-alert pwys-alert--success">
          If an account uses that email, a reset link is on its way. It expires in 30 minutes.
        </p>
      ) : (
        <>
          {serverError && <div role="alert" className="pwys-alert pwys-alert--error">{serverError}</div>}
          <form onSubmit={handleSubmit(onSubmit)} className="pwys-form" noValidate>
            <PwysField label="Email" htmlFor="email" error={errors.email?.message}>
              <PwysInput id="email" type="email" autoComplete="email" {...register("email")} />
            </PwysField>
            <button type="submit" className="pwys-btn pwys-btn-block" disabled={isSubmitting}>
              {isSubmitting ? "Sending…" : "Send reset link"}
            </button>
          </form>
        </>
      )}
      <p className="pwys-auth-switch">
        Remembered it? <Link href="/login" className="pwys-link">Log in</Link>
      </p>
    </PwysAuthShell>
  );
}
