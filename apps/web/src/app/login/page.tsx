"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { login } from "@/lib/auth-store";
import { safeNext } from "@/lib/safe-next";
import { PwysAuthShell } from "@/components/pwys/pwys-auth-shell";
import { PwysInput, PwysField } from "@/components/pwys/pwys-form";
import { WorkspaceIcon } from "@/components/dashboard/workspace-icon";
import { notifyError, notifySuccess } from "@/lib/notify";

const schema = z.object({
  email: z.string().email("Enter a valid email"),
  password: z.string().min(1, "Enter your password"),
});
type FormValues = z.infer<typeof schema>;

export default function LoginPage() {
  const router = useRouter();
  const [showPassword, setShowPassword] = React.useState(false);
  const [next, setNext] = React.useState<string | null>(null);
  React.useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("passwordChanged") === "1") {
      notifySuccess("Password updated", { id: "password-changed", description: "Log in with your new password." });
    }
    const n = params.get("next");
    setNext(safeNext(n));
  }, []);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  const onSubmit = async (values: FormValues) => {
    try {
      await login(values.email, values.password);
      notifySuccess("Welcome back!", { id: "login" });
      router.push(next ?? "/dashboard");
    } catch (err) {
      notifyError(err, "Couldn’t log you in. Try again.", { id: "login" });
    }
  };

  return (
    <PwysAuthShell title="Welcome back" description="Log in to manage your transactions.">

      <form method="post" onSubmit={handleSubmit(onSubmit)} className="pwys-form" noValidate>
        <PwysField label="Email" htmlFor="email" error={errors.email?.message}>
          <PwysInput id="email" type="email" autoComplete="email" {...register("email")} />
        </PwysField>
        <PwysField label="Password" htmlFor="password" error={errors.password?.message}>
          <div className="relative">
            <PwysInput
              id="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              autoCapitalize="none"
              spellCheck={false}
              className="pe-14"
              {...register("password")}
            />
            <button
              type="button"
              aria-controls="password"
              aria-label={showPassword ? "Hide password" : "Show password"}
              onClick={() => setShowPassword((shown) => !shown)}
              className="pwys-reveal-btn pwys-eye-btn"
            >
              <WorkspaceIcon name={showPassword ? "eyeoff" : "eye"} className="size-5" />
            </button>
          </div>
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
