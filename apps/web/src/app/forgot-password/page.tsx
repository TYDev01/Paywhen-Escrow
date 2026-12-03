"use client";

import * as React from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { apiFetch } from "@/lib/api";
import { PwysAuthShell } from "@/components/pwys/pwys-auth-shell";
import { PwysInput, PwysField } from "@/components/pwys/pwys-form";
import { notifyError, notifySuccess } from "@/lib/notify";

const schema = z.object({ email: z.string().email("Enter a valid email") });
type FormValues = z.infer<typeof schema>;

export default function ForgotPasswordPage() {
  const [sent, setSent] = React.useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  const onSubmit = async (values: FormValues) => {
    try {
      await apiFetch("/auth/forgot-password", { method: "POST", body: JSON.stringify(values) });
      setSent(true);
      notifySuccess("Check your email", { id: "forgot", description: "If an account uses that address, a reset link is on its way." });
    } catch (err) {
      notifyError(err, "Couldn’t send the reset link. Try again.", { id: "forgot" });
    }
  };

  return (
    <PwysAuthShell title="Reset your password" description="We’ll email you a link to choose a new password.">
      {sent ? (
        <div className="pwys-auth-status">
          <p role="status" className="pwys-alert pwys-alert--success">
            If an account uses that email, a reset link is on its way. It expires in 30 minutes.
          </p>
          <p className="pwys-auth-status-note">Don’t see it? Check your spam folder, or try again in a minute.</p>
          <Link href="/login" className="pwys-btn pwys-btn-block">Back to log in</Link>
        </div>
      ) : (
        <>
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
