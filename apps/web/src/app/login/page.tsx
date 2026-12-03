"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { login } from "@/lib/auth-store";
import { ApiError } from "@/lib/api";
import { safeNext } from "@/lib/safe-next";
import { PwysAuthShell } from "@/components/pwys/pwys-auth-shell";
import { PwysInput, PwysField } from "@/components/pwys/pwys-form";

const schema = z.object({
  email: z.string().email("Enter a valid email"),
  password: z.string().min(1, "Enter your password"),
});
type FormValues = z.infer<typeof schema>;

export default function LoginPage() {
  const router = useRouter();
  const [passwordChanged, setPasswordChanged] = React.useState(false);
  const [next, setNext] = React.useState<string | null>(null);
  React.useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setPasswordChanged(params.get("passwordChanged") === "1");
    const n = params.get("next");
    setNext(safeNext(n));
  }, []);
  const [serverError, setServerError] = React.useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  const onSubmit = async (values: FormValues) => {
    setServerError(null);
    try {
      await login(values.email, values.password);
      router.push(next ?? "/dashboard");
    } catch (err) {
      setServerError(
        err instanceof ApiError ? err.message : "Could not reach the server. Try again.",
      );
    }
  };

  return (
    <PwysAuthShell title="Welcome back" description="Log in to manage your transactions.">
      {passwordChanged && (
        <p role="status" className="pwys-alert pwys-alert--success">
          Password updated. Sign in with your new password.
        </p>
      )}
      {serverError && (
        <div role="alert" className="pwys-alert pwys-alert--error">
          {serverError}
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)} className="pwys-form" noValidate>
        <PwysField label="Email" htmlFor="email" error={errors.email?.message}>
          <PwysInput id="email" type="email" autoComplete="email" {...register("email")} />
        </PwysField>
        <PwysField label="Password" htmlFor="password" error={errors.password?.message}>
          <PwysInput id="password" type="password" autoComplete="current-password" {...register("password")} />
        </PwysField>
        <button type="submit" className="pwys-btn pwys-btn-block" disabled={isSubmitting}>
          {isSubmitting ? "Logging in…" : "Log in"}
        </button>
      </form>

      <p className="pwys-auth-switch">
        <Link href="/forgot-password" className="pwys-link">Forgot your password?</Link>
      </p>

      <p className="pwys-auth-switch">
        New here?{" "}
        <Link href={next ? `/register?next=${encodeURIComponent(next)}` : "/register"} className="pwys-link">
          Create an account
        </Link>
      </p>
    </PwysAuthShell>
  );
}
