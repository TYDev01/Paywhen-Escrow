"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { register as registerUser } from "@/lib/auth-store";
import { rememberAfterVerify } from "@/lib/after-verify";
import { safeNext } from "@/lib/safe-next";
import { PwysAuthShell } from "@/components/pwys/pwys-auth-shell";
import { PwysInput, PwysField } from "@/components/pwys/pwys-form";
import { notifyError, notifySuccess } from "@/lib/notify";

const schema = z
  .object({
    displayName: z.string().trim().min(2, "Enter your name").max(80, "Use 80 characters or fewer"),
    email: z.string().trim().email("Enter a valid email address"),
    password: z.string().min(10, "Use at least 10 characters").max(200, "Use 200 characters or fewer"),
    confirmPassword: z.string().min(1, "Re-enter your password"),
  })
  .refine(({ password, confirmPassword }) => password === confirmPassword, {
    message: "Passwords don’t match",
    path: ["confirmPassword"],
  });
type FormValues = z.infer<typeof schema>;

const fields: {
  name: keyof FormValues;
  label: string;
  type: "text" | "email" | "password";
  autoComplete: string;
  description?: string;
  placeholder?: string;
}[] = [
  {
    name: "displayName",
    label: "Full name",
    type: "text",
    autoComplete: "name",
    description: "This is the name shown on your Pay When You See account.",
    placeholder: "e.g. Amara Okafor",
  },
  {
    name: "email",
    label: "Email address",
    type: "email",
    autoComplete: "email",
    description: "You’ll use this address to log in.",
    placeholder: "you@example.com",
  },
  {
    name: "password",
    label: "Password",
    type: "password",
    autoComplete: "new-password",
    description: "Use at least 10 characters.",
  },
  {
    name: "confirmPassword",
    label: "Confirm password",
    type: "password",
    autoComplete: "new-password",
  },
];

export default function RegisterPage() {
  const router = useRouter();
  const [next, setNext] = React.useState<string | null>(null);
  React.useEffect(() => {
    const n = new URLSearchParams(window.location.search).get("next");
    setNext(safeNext(n));
  }, []);
  const [visiblePasswords, setVisiblePasswords] = React.useState<Partial<Record<keyof FormValues, boolean>>>({});
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  const onSubmit = async (values: FormValues) => {
    try {
      await registerUser(values.email, values.displayName, values.password);
      notifySuccess("Account created", {
        id: "register",
        description: `We’ve sent a confirmation link to ${values.email.trim()}.`,
      });
      // Wait there for the emailed link, then carry on to where they were going.
      rememberAfterVerify(next);
      router.push("/check-email");
    } catch (err) {
      notifyError(err, "Couldn’t create your account. Try again.", { id: "register" });
    }
  };

  return (
    <PwysAuthShell title="Create your account" description="Create escrow agreements and manage them in one place.">

      <form method="post" onSubmit={handleSubmit(onSubmit)} className="pwys-form" noValidate>
        {fields.map(({ name, label, type, autoComplete, description, placeholder }) => {
          const isPassword = type === "password";
          const isVisible = isPassword && visiblePasswords[name] === true;
          const error = errors[name]?.message;
          const describedBy = [
            description && `${name}-description`,
            error && `${name}-error`,
          ].filter(Boolean).join(" ");
          const input = (
            <PwysInput
              id={name}
              type={isVisible ? "text" : type}
              autoComplete={autoComplete}
              autoCapitalize={isPassword ? "none" : undefined}
              spellCheck={isPassword ? false : undefined}
              placeholder={placeholder}
              aria-describedby={describedBy || undefined}
              aria-invalid={error ? true : undefined}
              className={isPassword ? "pe-20" : undefined}
              required
              {...register(name)}
            />
          );

          return (
            <PwysField key={name} label={label} htmlFor={name} description={description} error={error}>
              {isPassword ? (
                <div className="relative">
                  {input}
                  <button
                    type="button"
                    aria-controls={name}
                    aria-label={`${isVisible ? "Hide" : "Show"} ${name === "confirmPassword" ? "password confirmation" : "password"}`}
                    onClick={() => setVisiblePasswords((current) => ({ ...current, [name]: !current[name] }))}
                    className="pwys-reveal-btn"
                  >
                    {isVisible ? "Hide" : "Show"}
                  </button>
                </div>
              ) : input}
            </PwysField>
          );
        })}
        <button type="submit" className="pwys-btn pwys-btn-block" disabled={isSubmitting}>
          {isSubmitting ? "Creating account…" : "Create account"}
        </button>
      </form>

      <p className="pwys-auth-switch">
        Already have an account?{" "}
        <Link href={next ? `/login?next=${encodeURIComponent(next)}` : "/login"} className="pwys-link">
          Log in
        </Link>
      </p>
    </PwysAuthShell>
  );
}
