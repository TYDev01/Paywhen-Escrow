"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm, useFieldArray } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { authedFetch, getAccessToken } from "@/lib/auth-store";
import { ApiError } from "@/lib/api";
import { Input, Field } from "@/components/ui/input";
import { Container } from "@/components/ui/container";

// Fee shown here is an estimate for the summary card; the exact fee is
// calculated and recorded on the agreement server-side.
const FEE_PCT = 1.5;

const CURRENCIES = ["NGN", "USD", "EUR", "GBP", "JPY"] as const;
const SYMBOL: Record<string, string> = { NGN: "₦", USD: "$", EUR: "€", GBP: "£", JPY: "¥" };
const DAY_OPTIONS = [1, 3, 7, 14];

const schema = z.object({
  title: z.string().min(3, "Give the transaction a title"),
  description: z.string().min(10, "Describe the product or service"),
  category: z.string().min(2, "Enter a category"),
  counterpartyEmail: z.string().email("Enter the other party’s email"),
  creatorRole: z.enum(["BUYER", "SELLER"]),
  amount: z.string().regex(/^\d+(\.\d{1,2})?$/, "Enter an amount like 150000"),
  currency: z.enum(CURRENCIES),
  feePayer: z.enum(["BUYER", "SELLER", "SPLIT"]),
  inspectionPeriodHours: z.coerce.number().int().min(1, "At least 1 hour"),
  releaseConditions: z.string().optional(),
  // Buyer's product requirements / desired features. Blank rows are dropped on submit.
  requirements: z
    .array(z.object({ title: z.string(), detail: z.string().optional() }))
    .optional(),
});
type FormValues = z.infer<typeof schema>;

export default function NewEscrowPage() {
  const router = useRouter();
  const [serverError, setServerError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!getAccessToken()) router.replace("/login");
  }, [router]);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    control,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      creatorRole: "BUYER",
      currency: "NGN",
      feePayer: "BUYER",
      inspectionPeriodHours: 72,
      amount: "250000",
      requirements: [],
    },
  });

  const { fields: reqFields, append: appendReq, remove: removeReq } = useFieldArray({
    control,
    name: "requirements",
  });

  const role = watch("creatorRole");
  const feePayer = watch("feePayer");
  const currency = watch("currency");
  const hours = Number(watch("inspectionPeriodHours")) || 0;
  const amountRaw = watch("amount");

  const isBuyer = role === "BUYER";
  const amt = Math.max(0, Number(amountRaw) || 0);
  const fee = (amt * FEE_PCT) / 100;
  const buyerShare = feePayer === "BUYER" ? fee : feePayer === "SPLIT" ? fee / 2 : 0;
  const sellerShare = feePayer === "SELLER" ? fee : feePayer === "SPLIT" ? fee / 2 : 0;
  const total = isBuyer ? amt + buyerShare : amt - sellerShare;

  const sym = SYMBOL[currency] ?? "";
  const money = (n: number) => `${sym}${Math.round(n).toLocaleString("en-NG")}`;

  const onSubmit = async (values: FormValues) => {
    setServerError(null);
    try {
      // Only the buyer specifies product requirements; drop blank/too-short rows.
      const requirements =
        values.creatorRole === "BUYER"
          ? (values.requirements ?? [])
              .map((r) => ({ title: r.title.trim(), detail: r.detail?.trim() || undefined }))
              .filter((r) => r.title.length >= 2)
          : [];
      const payload = { ...values, requirements };
      const res = await authedFetch<{ transaction: { id: string } }>("/agreements", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      router.push(`/dashboard/transactions/${res.transaction.id}`);
    } catch (err) {
      setServerError(err instanceof ApiError ? err.message : "Could not create the agreement.");
    }
  };

  return (
    <Container className="workspace-content max-w-xl">
      <Link
        href="/dashboard"
        aria-label="Back to dashboard"
        className="grid size-11 place-items-center rounded-full bg-surface-muted text-fg transition hover:bg-black hover:text-white"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M15 18l-6-6 6-6" />
        </svg>
      </Link>
      <h1 className="mt-4 font-display text-3xl font-bold tracking-tight sm:text-4xl">New deal</h1>

      {serverError && (
        <div role="alert" className="mt-5 rounded-xl border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger">
          {serverError}
        </div>
      )}

      {/* Keep custom-control values in the form payload. */}
      <input type="hidden" {...register("creatorRole")} />
      <input type="hidden" {...register("feePayer")} />
      <input type="hidden" {...register("inspectionPeriodHours")} />

      <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-5" noValidate>
        {/* Role toggle */}
        <div role="group" aria-label="Your role" className="flex gap-1.5 rounded-full bg-surface-muted p-1.5">
          {([["BUYER", "I'm buying"], ["SELLER", "I'm selling"]] as const).map(([value, label]) => {
            const on = role === value;
            return (
              <button
                key={value}
                type="button"
                aria-pressed={on}
                onClick={() => setValue("creatorRole", value, { shouldValidate: true })}
                className={`min-h-11 flex-1 rounded-full text-[0.95rem] font-semibold transition ${
                  on ? "bg-black text-white shadow-[0_4px_12px_rgba(0,0,0,0.15)]" : "text-fg-muted"
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        <Field label="What's the deal for?" htmlFor="title" error={errors.title?.message}>
          <Input id="title" placeholder="iPhone 15 Pro, 256GB" {...register("title")} />
        </Field>

        <Field label="Describe the item or service" htmlFor="description" error={errors.description?.message}>
          <textarea
            id="description"
            rows={3}
            placeholder="Colour, condition, what's included, delivery details…"
            className="w-full rounded-xl border border-border bg-surface p-3.5 text-sm focus-visible:border-fg focus-visible:outline-none"
            {...register("description")}
          />
        </Field>

        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Category" htmlFor="category" error={errors.category?.message}>
            <Input id="category" placeholder="e.g. Electronics" {...register("category")} />
          </Field>
          <Field
            label={isBuyer ? "Seller's email" : "Buyer's email"}
            htmlFor="counterpartyEmail"
            error={errors.counterpartyEmail?.message}
          >
            <Input id="counterpartyEmail" type="email" placeholder="chidi@example.com" {...register("counterpartyEmail")} />
          </Field>
        </div>

        {/* Amount + currency */}
        <Field label="Amount" htmlFor="amount" error={errors.amount?.message}>
          <div className="flex gap-2">
            <Input
              id="amount"
              inputMode="decimal"
              placeholder="250000"
              className="h-14 flex-1 text-2xl font-bold tracking-tight tabular-nums"
              {...register("amount")}
            />
            <select
              aria-label="Currency"
              className="h-14 rounded-xl border border-border bg-surface px-3 text-sm font-semibold focus-visible:border-fg focus-visible:outline-none"
              {...register("currency")}
            >
              {CURRENCIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
        </Field>

        {/* Inspection day chips */}
        <div>
          <p className="text-sm font-medium text-fg-muted">Inspection period</p>
          <div className="mt-1.5 flex gap-2">
            {DAY_OPTIONS.map((d) => {
              const on = hours === d * 24;
              return (
                <button
                  key={d}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setValue("inspectionPeriodHours", d * 24, { shouldValidate: true })}
                  className={`min-h-11 flex-1 rounded-xl text-sm font-semibold transition ${
                    on ? "border border-black bg-primary text-black" : "border border-border bg-surface text-fg"
                  }`}
                >
                  {d} {d === 1 ? "day" : "days"}
                </button>
              );
            })}
          </div>
          {errors.inspectionPeriodHours?.message && (
            <p className="mt-1.5 text-sm text-danger">{errors.inspectionPeriodHours.message}</p>
          )}
        </div>

        {/* Who pays the fee */}
        <div>
          <p className="text-sm font-medium text-fg-muted">Who pays the fee?</p>
          <div role="group" aria-label="Who pays the fee" className="mt-1.5 flex gap-1.5 rounded-full bg-surface-muted p-1.5">
            {([["BUYER", "Buyer"], ["SELLER", "Seller"], ["SPLIT", "Split 50/50"]] as const).map(([value, label]) => {
              const on = feePayer === value;
              return (
                <button
                  key={value}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setValue("feePayer", value, { shouldValidate: true })}
                  className={`min-h-10 flex-1 rounded-full text-sm font-semibold transition ${
                    on ? "bg-primary text-black" : "text-fg-muted"
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        <Field label="Release conditions (optional)" htmlFor="releaseConditions" error={errors.releaseConditions?.message}>
          <textarea
            id="releaseConditions"
            rows={2}
            placeholder="Anything that must be true before funds are released"
            className="w-full rounded-xl border border-border bg-surface p-3.5 text-sm focus-visible:border-fg focus-visible:outline-none"
            {...register("releaseConditions")}
          />
        </Field>

        {/* Buyer requirements / desired features */}
        {isBuyer && (
          <div>
            <p className="text-sm font-medium text-fg-muted">
              What do you need? <span className="font-normal text-fg-muted/70">(optional)</span>
            </p>
            <p className="mt-0.5 text-xs text-fg-muted">
              List the features or details you expect. The seller ticks each one off as they deliver.
            </p>
            {reqFields.length > 0 && (
              <ul className="mt-2.5 space-y-2">
                {reqFields.map((f, i) => (
                  <li key={f.id} className="rounded-xl border border-border bg-surface p-2.5">
                    <div className="flex items-start gap-2">
                      <Input
                        aria-label={`Requirement ${i + 1}`}
                        placeholder={`Requirement ${i + 1} — e.g. 256GB, factory unlocked`}
                        {...register(`requirements.${i}.title` as const)}
                      />
                      <button
                        type="button"
                        aria-label={`Remove requirement ${i + 1}`}
                        onClick={() => removeReq(i)}
                        className="grid size-11 flex-none place-items-center rounded-lg text-fg-muted transition hover:bg-surface-muted hover:text-danger"
                      >
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                        </svg>
                      </button>
                    </div>
                    <input
                      aria-label={`Requirement ${i + 1} note`}
                      placeholder="Add a note (optional)"
                      className="mt-2 w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm focus-visible:border-fg focus-visible:outline-none"
                      {...register(`requirements.${i}.detail` as const)}
                    />
                  </li>
                ))}
              </ul>
            )}
            <button
              type="button"
              onClick={() => appendReq({ title: "", detail: "" })}
              className="mt-2.5 inline-flex items-center gap-1.5 rounded-full border border-border px-3.5 py-2 text-sm font-semibold text-fg transition hover:bg-surface-muted"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 5v14M5 12h14" />
              </svg>
              Add requirement
            </button>
          </div>
        )}

        {/* Fee summary */}
        <div className="flex flex-col gap-2 rounded-2xl bg-surface-muted p-4 text-[0.95rem]">
          <div className="flex justify-between">
            <span className="text-fg-muted">Escrow fee ({FEE_PCT}% est.)</span>
            <span className="tabular-nums">{money(fee)}</span>
          </div>
          <div className="flex justify-between text-lg font-bold">
            <span>{isBuyer ? "You pay" : "You receive"}</span>
            <span className="tabular-nums">{money(total)}</span>
          </div>
          <p className="text-xs text-fg-muted">Estimate — the exact fee is confirmed on the agreement.</p>
        </div>

        {/* CTA */}
        <button
          type="submit"
          disabled={isSubmitting}
          className="flex h-14 w-full items-center justify-center gap-2.5 rounded-full bg-black text-[1.05rem] font-semibold text-white shadow-[0_14px_30px_rgba(0,0,0,0.2)] transition active:scale-[0.98] disabled:opacity-60"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#ffd60a" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <rect x="4" y="11" width="16" height="10" rx="2" />
            <path d="M8 11V7a4 4 0 0 1 8 0v4" />
          </svg>
          {isSubmitting
            ? "Creating…"
            : isBuyer
              ? `Pay ${money(total)} into escrow`
              : "Send request to buyer"}
        </button>
        <p className="pb-2 text-center text-xs text-fg-muted">
          Funds are released only after delivery is confirmed.
        </p>
      </form>
    </Container>
  );
}
