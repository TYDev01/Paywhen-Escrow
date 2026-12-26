"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm, useFieldArray } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { authedFetch, getAccessToken } from "@/lib/auth-store";
import { Input, Field } from "@/components/ui/input";
import { Container } from "@/components/ui/container";
import { notifyError, notifySuccess } from "@/lib/notify";
import { WorkspaceIcon } from "@/components/dashboard/workspace-icon";
import { computeFees, formatMoney, money as toMoney, PLATFORM_FEE_BPS } from "@escrow/core";

const FEE_PCT = PLATFORM_FEE_BPS / 100;

// Payments run through the NGN wallet, so escrows are NGN only.
const CURRENCY = "NGN";
const DAY_OPTIONS = [1, 3, 7, 14];
const MAX_MILESTONES = 20;
const MAX_DELIVERY_DAYS = 365;
const IMAGE_TYPES = ["image/png", "image/jpeg", "image/gif", "image/webp"];
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_IMAGES = 5;

/** Decimal string to kobo with exact math; null when it isn't a valid amount. */
function toMinor(value: string): bigint | null {
  const match = /^(\d{1,12})(?:\.(\d{1,2}))?$/.exec(value.trim());
  return match ? BigInt(match[1]) * 100n + BigInt((match[2] ?? "").padEnd(2, "0")) : null;
}
const toDecimal = (minor: bigint) => `${minor / 100n}.${(minor % 100n).toString().padStart(2, "0")}`;
const formatNaira = (minor: bigint) => formatMoney(toMoney(minor, CURRENCY));
const deliveryDays = (value: string, unit: "days" | "weeks") => Number(value) * (unit === "weeks" ? 7 : 1);

const schema = z
  .object({
    title: z.string().trim().min(3, "Give the transaction a title").max(120, "Use 120 characters or fewer"),
    description: z.string().min(10, "Describe the product or service"),
    category: z.string().min(2, "Enter a category"),
    counterpartyEmail: z.string().trim(),
    creatorRole: z.enum(["BUYER", "SELLER"]),
    payoutType: z.enum(["SINGLE", "MILESTONES"]),
    amount: z.string(),
    milestones: z.array(z.object({ title: z.string(), amount: z.string() })),
    feePayer: z.enum(["BUYER", "SELLER", "SPLIT"]),
    inspectionPeriodHours: z.coerce.number().int().min(1, "At least 1 hour"),
    deliveryValue: z.string().trim(),
    deliveryUnit: z.enum(["days", "weeks"]),
    releaseConditions: z.string().optional(),
    // Product requirements / desired features. Blank rows are dropped on submit.
    requirements: z
      .array(z.object({ title: z.string(), detail: z.string().optional() }))
      .optional(),
  })
  .superRefine((v, ctx) => {
    const issue = (path: (string | number)[], message: string) =>
      ctx.addIssue({ code: z.ZodIssueCode.custom, path, message });
    // Optional: without it, the creator shares a link instead.
    if (v.counterpartyEmail && !z.string().email().safeParse(v.counterpartyEmail).success) {
      issue(["counterpartyEmail"], "Enter a valid email, or leave it blank");
    }
    if (v.payoutType === "SINGLE") {
      if (!toMinor(v.amount)) issue(["amount"], "Enter an amount like 150000");
    } else {
      v.milestones.forEach((m, i) => {
        const length = m.title.trim().length;
        if (length < 2 || length > 120) issue(["milestones", i, "title"], "Name this stage (2 to 120 characters)");
        if (!toMinor(m.amount)) issue(["milestones", i, "amount"], "Enter an amount like 50000");
      });
    }
    if (v.deliveryValue) {
      const days = deliveryDays(v.deliveryValue, v.deliveryUnit);
      if (!/^\d+$/.test(v.deliveryValue) || days < 1 || days > MAX_DELIVERY_DAYS) {
        issue(["deliveryValue"], "Enter a whole number, up to one year");
      }
    }
  });
type FormValues = z.infer<typeof schema>;

export default function NewEscrowPage() {
  // useSearchParams needs a Suspense boundary for the static build.
  return (
    <React.Suspense fallback={null}>
      <NewEscrowForm />
    </React.Suspense>
  );
}

function NewEscrowForm() {
  const router = useRouter();
  // The Sell page links here with ?role=seller.
  const fromSell = useSearchParams().get("role") === "seller";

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
      creatorRole: fromSell ? "SELLER" : "BUYER",
      counterpartyEmail: "",
      payoutType: "SINGLE",
      milestones: [{ title: "", amount: "" }],
      deliveryValue: "",
      deliveryUnit: "days",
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
  const { fields: stageFields, append: appendStage, remove: removeStage } = useFieldArray({
    control,
    name: "milestones",
  });

  const [files, setFiles] = React.useState<File[]>([]);
  const [previews, setPreviews] = React.useState<string[]>([]);
  const [fileError, setFileError] = React.useState<string | null>(null);
  const fileInput = React.useRef<HTMLInputElement>(null);

  // Object-URL previews for the chosen photos, revoked on change/unmount.
  React.useEffect(() => {
    const urls = files.map((f) => URL.createObjectURL(f));
    setPreviews(urls);
    return () => urls.forEach((u) => URL.revokeObjectURL(u));
  }, [files]);

  function addFiles(selected: FileList | null) {
    if (!selected) return;
    const incoming = Array.from(selected);
    const valid = incoming.filter((f) => IMAGE_TYPES.includes(f.type) && f.size <= MAX_IMAGE_BYTES);
    setFileError(
      valid.length < incoming.length
        ? "Some files weren’t added. Use PNG, JPEG, GIF or WebP images up to 5 MB each."
        : files.length + valid.length > MAX_IMAGES
          ? `You can add up to ${MAX_IMAGES} photos.`
          : null,
    );
    setFiles((current) => [...current, ...valid].slice(0, MAX_IMAGES));
  }

  const role = watch("creatorRole");
  const feePayer = watch("feePayer");
  const payoutType = watch("payoutType");
  const counterpartyEmail = watch("counterpartyEmail");
  const hours = Number(watch("inspectionPeriodHours")) || 0;
  const stages = watch("milestones");
  const amountRaw = watch("amount");

  const isBuyer = role === "BUYER";
  const isStaged = payoutType === "MILESTONES";
  const stagesTotal = stages.reduce((sum, m) => sum + (toMinor(m.amount) ?? 0n), 0n);
  const amountMinor = isStaged ? stagesTotal : (toMinor(amountRaw) ?? 0n);
  // Same integer fee math the API uses, so the preview matches the deal.
  const fees = computeFees(toMoney(amountMinor, CURRENCY), {
    percentageBps: PLATFORM_FEE_BPS,
    fixedMinorUnits: 0n,
    payer: feePayer,
  });
  const total = isBuyer ? fees.buyerTotal.amount : fees.sellerPayout.amount;

  const onSubmit = async (values: FormValues) => {
    try {
      const requirements = (values.requirements ?? [])
        .map((r) => ({ title: r.title.trim(), detail: r.detail?.trim() || undefined }))
        .filter((r) => r.title.length >= 2);
      const staged = values.payoutType === "MILESTONES";
      // Unused stage rows stay blank for a single payment, so only read them when staged.
      const milestones = staged
        ? values.milestones.map((m) => ({ title: m.title.trim(), amount: toDecimal(toMinor(m.amount)!) }))
        : undefined;
      const totalMinor = staged
        ? values.milestones.reduce((sum, m) => sum + toMinor(m.amount)!, 0n)
        : toMinor(values.amount)!;
      const res = await authedFetch<{ agreement: { id: string }; transaction: { id: string }; counterpartyEmailed?: boolean }>("/agreements", {
        method: "POST",
        body: JSON.stringify({
          title: values.title,
          description: values.description,
          category: values.category,
          creatorRole: values.creatorRole,
          counterpartyEmail: values.counterpartyEmail || undefined,
          currency: CURRENCY,
          amount: toDecimal(totalMinor),
          payoutType: values.payoutType,
          milestones,
          feePayer: values.feePayer,
          inspectionPeriodHours: values.inspectionPeriodHours,
          deliveryDeadline: values.deliveryValue
            ? new Date(Date.now() + deliveryDays(values.deliveryValue, values.deliveryUnit) * 86_400_000).toISOString()
            : undefined,
          releaseConditions: values.releaseConditions?.trim() || undefined,
          requirements,
        }),
      });
      if (files.length) {
        const body = new FormData();
        files.forEach((f) => body.append("files", f));
        try {
          await authedFetch(`/agreements/${res.agreement.id}/images`, { method: "POST", body });
        } catch (err) {
          // The deal exists either way; say plainly that the photos didn't save.
          notifyError(err, "The deal was created, but the photos couldn’t be saved.");
        }
      }
      notifySuccess("Deal created", {
        description: res.counterpartyEmailed
          ? `We emailed the details to ${values.counterpartyEmail}. You can also share the link.`
          : values.counterpartyEmail
            ? "We couldn’t email the other party. Share the link with them instead."
            : values.creatorRole === "BUYER"
              ? "Share the deal link with your seller."
              : "Share the payment link with your buyer.",
      });
      router.push(`/dashboard/transactions/${res.transaction.id}`);
    } catch (err) {
      notifyError(err, "Couldn’t create the deal. Try again.");
    }
  };

  return (
    <Container className="workspace-content max-w-xl">
      <Link
        href={fromSell ? "/dashboard/sell" : "/dashboard"}
        aria-label={fromSell ? "Back to Sell" : "Back to dashboard"}
        className="grid size-11 place-items-center rounded-full bg-surface-muted text-fg transition hover:bg-black hover:text-white"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M15 18l-6-6 6-6" />
        </svg>
      </Link>
      <h1 className="mt-4 font-display text-3xl font-bold tracking-tight sm:text-4xl">New deal</h1>


      {/* Keep custom-control values in the form payload. */}
      <input type="hidden" {...register("creatorRole")} />
      <input type="hidden" {...register("payoutType")} />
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
            label={isBuyer ? "Seller's email (optional)" : "Buyer's email (optional)"}
            htmlFor="counterpartyEmail"
            description={
              isBuyer
                ? "We’ll email them the order. They only need an account to accept it. You’ll also get a link to share."
                : "We’ll email them the order and payment link. You’ll also get the link to share."
            }
            error={errors.counterpartyEmail?.message}
          >
            <Input id="counterpartyEmail" type="email" placeholder="chidi@example.com" {...register("counterpartyEmail")} />
          </Field>
        </div>

        {/* One payment or milestones */}
        <div>
          <p className="text-sm font-medium text-fg-muted">How should this be paid out?</p>
          <div role="group" aria-label="How should this be paid out" className="mt-1.5 flex gap-1.5 rounded-full bg-surface-muted p-1.5">
            {([["SINGLE", "One payment"], ["MILESTONES", "Milestones"]] as const).map(([value, label]) => {
              const on = payoutType === value;
              return (
                <button
                  key={value}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setValue("payoutType", value)}
                  className={`min-h-10 flex-1 rounded-full text-sm font-semibold transition ${
                    on ? "bg-primary text-black" : "text-fg-muted"
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
          <p className="mt-1.5 text-xs text-fg-muted">
            {isStaged
              ? "Paid in stages: each stage is paid out when the buyer approves it."
              : "Released in full when the buyer is happy with delivery."}
          </p>
        </div>

        {isStaged ? (
          <div>
            <div className="flex items-center justify-between text-sm">
              <p className="font-medium text-fg-muted">Milestones</p>
              <p className="font-semibold tabular-nums">Total {formatNaira(stagesTotal)}</p>
            </div>
            <ul className="mt-1.5 space-y-2">
              {stageFields.map((f, i) => {
                const rowError = errors.milestones?.[i];
                const message = rowError?.title?.message ?? rowError?.amount?.message;
                return (
                  <li key={f.id}>
                    <div className="flex items-center gap-2">
                      <Input
                        aria-label={`Stage ${i + 1} name`}
                        aria-invalid={Boolean(rowError?.title)}
                        placeholder={`Stage ${i + 1}`}
                        className="min-w-0 flex-1"
                        {...register(`milestones.${i}.title` as const)}
                      />
                      <Input
                        aria-label={`Stage ${i + 1} amount in naira`}
                        aria-invalid={Boolean(rowError?.amount)}
                        inputMode="decimal"
                        placeholder="Amount"
                        className="w-28 flex-none tabular-nums sm:w-36"
                        {...register(`milestones.${i}.amount` as const)}
                      />
                      <button
                        type="button"
                        aria-label={`Remove stage ${i + 1}`}
                        disabled={stageFields.length === 1}
                        onClick={() => removeStage(i)}
                        className="grid size-11 flex-none place-items-center rounded-lg text-fg-muted transition hover:bg-surface-muted hover:text-danger disabled:opacity-40"
                      >
                        <WorkspaceIcon name="close" className="size-4" />
                      </button>
                    </div>
                    {message && <p role="alert" className="mt-1 text-sm text-danger">{message}</p>}
                  </li>
                );
              })}
            </ul>
            {stageFields.length < MAX_MILESTONES && (
              <button
                type="button"
                onClick={() => appendStage({ title: "", amount: "" })}
                className="mt-2.5 inline-flex items-center gap-1.5 rounded-full border border-border px-3.5 py-2 text-sm font-semibold text-fg transition hover:bg-surface-muted"
              >
                <WorkspaceIcon name="plus" className="size-4" /> Add milestone
              </button>
            )}
          </div>
        ) : (
          <Field label="Amount" htmlFor="amount" error={errors.amount?.message}>
            <div className="flex gap-2">
              <Input
                id="amount"
                inputMode="decimal"
                placeholder="250000"
                className="h-14 min-w-0 flex-1 text-2xl font-bold tracking-tight tabular-nums"
                {...register("amount")}
              />
              <span className="flex h-14 items-center rounded-xl border border-border bg-surface-muted px-4 text-sm font-semibold">
                {CURRENCY}
              </span>
            </div>
          </Field>
        )}

        <Field label="Delivery timeline (optional)" htmlFor="deliveryValue" error={errors.deliveryValue?.message}>
          <div className="flex gap-2">
            <Input id="deliveryValue" inputMode="numeric" placeholder="e.g. 5" className="min-w-0 flex-1" {...register("deliveryValue")} />
            <select
              aria-label="Delivery unit"
              className="h-11 rounded-md border border-border bg-surface px-3 text-sm font-semibold focus-visible:border-fg focus-visible:outline-none"
              {...register("deliveryUnit")}
            >
              <option value="days">Days</option>
              <option value="weeks">Weeks</option>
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

        {/* Requirements / desired features */}
        <div>
          <p className="text-sm font-medium text-fg-muted">
            {isBuyer ? "What do you need?" : "What will you deliver?"} <span className="font-normal text-fg-muted/70">(optional)</span>
          </p>
          <p className="mt-0.5 text-xs text-fg-muted">
            {isBuyer
              ? "List the features or details you expect. The seller ticks each one off as they deliver."
              : "List the key features or deliverables. You tick each one off as you deliver."}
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

        {/* Photos */}
        <div>
          <div className="flex items-center justify-between text-sm text-fg-muted">
            <p className="font-medium">Photos <span className="font-normal text-fg-muted/70">(optional)</span></p>
            <p className="text-xs">{files.length}/{MAX_IMAGES}</p>
          </div>
          <button
            type="button"
            onClick={() => fileInput.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => { e.preventDefault(); addFiles(e.dataTransfer.files); }}
            className="mt-1.5 flex w-full flex-col items-center gap-1 rounded-xl border border-dashed border-border bg-surface-muted p-5 text-center transition hover:border-fg"
          >
            <span className="text-sm font-semibold">Drop photos here or click to upload</span>
            <span className="text-xs text-fg-muted">PNG, JPEG, GIF or WebP, up to 5 MB each</span>
          </button>
          <input
            ref={fileInput}
            type="file"
            aria-label="Photos"
            tabIndex={-1}
            accept={IMAGE_TYPES.join(",")}
            multiple
            className="sr-only"
            onChange={(e) => {
              addFiles(e.target.files);
              e.target.value = ""; // so a removed photo can be picked again
            }}
          />
          {fileError && <p role="alert" className="mt-1.5 text-sm text-danger">{fileError}</p>}
          {previews.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-3">
              {previews.map((src, i) => (
                <div key={src} className="relative">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={src} alt={`Photo ${i + 1}`} className="size-16 rounded-lg border border-border object-cover" />
                  <button
                    type="button"
                    aria-label={`Remove photo ${i + 1}`}
                    onClick={() => { setFileError(null); setFiles((current) => current.filter((_, idx) => idx !== i)); }}
                    className="absolute -right-2 -top-2 grid size-6 place-items-center rounded-full bg-black text-white"
                  >
                    <WorkspaceIcon name="close" className="size-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
          <p className="mt-1.5 text-xs text-fg-muted">Both parties can see these. They can also be used as evidence in a dispute.</p>
        </div>

        {/* Fee summary */}
        <div className="flex flex-col gap-2 rounded-2xl bg-surface-muted p-4 text-[0.95rem]">
          <div className="flex justify-between">
            <span className="text-fg-muted">Escrow fee ({FEE_PCT}%)</span>
            <span className="tabular-nums">{formatNaira(fees.platformFee.amount)}</span>
          </div>
          <div className="flex justify-between text-lg font-bold">
            <span>{isBuyer ? "You pay" : "You receive"}</span>
            <span className="tabular-nums">{formatNaira(total)}</span>
          </div>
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
              ? counterpartyEmail.trim()
                ? "Send order to seller"
                : "Create deal link"
              : counterpartyEmail.trim()
                ? "Send request to buyer"
                : "Create payment link"}
        </button>
        <p className="pb-2 text-center text-xs text-fg-muted">
          {isBuyer
            ? "You pay after the seller accepts. Funds are released only after you confirm delivery."
            : "Funds are released only after delivery is confirmed."}
        </p>
      </form>
    </Container>
  );
}
