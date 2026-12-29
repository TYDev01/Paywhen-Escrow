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

/** The form's steps, and the fields each one checks before moving on. */
const STEPS: { name: string; heading: string; fields: (keyof FormValues)[] }[] = [
  { name: "Deal", heading: "What’s the deal?", fields: ["title", "description", "category", "counterpartyEmail"] },
  { name: "Payment", heading: "How will it be paid?", fields: ["amount", "milestones"] },
  { name: "Delivery", heading: "Delivery and review", fields: ["deliveryValue", "inspectionPeriodHours"] },
];
const LAST_STEP = STEPS.length - 1;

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
    trigger,
    getFieldState,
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

  // Clear an error as soon as its field is fixed, not on the next Continue.
  React.useEffect(() => {
    const subscription = watch((_, { name }) => {
      if (name && getFieldState(name).error) void trigger(name);
    });
    return () => subscription.unsubscribe();
  }, [watch, getFieldState, trigger]);

  const [step, setStep] = React.useState(0);
  const stepHeading = React.useRef<HTMLHeadingElement>(null);
  const movedAt = React.useRef(0);

  function goTo(next: number) {
    movedAt.current = Date.now();
    setStep(next);
    // After the new step renders: start at its top, and tell screen readers where we are.
    requestAnimationFrame(() => {
      window.scrollTo({ top: 0 });
      stepHeading.current?.focus({ preventScroll: true });
    });
  }

  // One submit button for every step, so Enter also means "Continue".
  async function onFormSubmit(event: React.FormEvent) {
    event.preventDefault();
    // The second half of a double-click must not act on the step it just opened.
    if (Date.now() - movedAt.current < 500) return;
    if (step < LAST_STEP) {
      if (await trigger([...STEPS[step].fields], { shouldFocus: true })) goTo(step + 1);
      return;
    }
    await handleSubmit(onSubmit, (invalid) => {
      const first = STEPS.findIndex((s) => s.fields.some((f) => invalid[f]));
      if (first >= 0 && first !== step) goTo(first);
    })();
  }

  const role = watch("creatorRole");
  const title = watch("title");
  const releaseConditions = watch("releaseConditions");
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
    <Container className="workspace-content">
      <div className="mx-auto max-w-2xl overflow-hidden rounded-[1.75rem] border border-border bg-surface shadow-[0_1px_2px_rgba(0,0,0,0.04),0_28px_64px_-28px_rgba(0,0,0,0.22)]">
        <header className="border-b border-border px-5 py-6 sm:px-8 sm:py-7">
          <div className="flex items-center gap-4">
            <Link
              href={fromSell ? "/dashboard/sell" : "/dashboard"}
              aria-label={fromSell ? "Back to Sell" : "Back to dashboard"}
              className="grid size-11 place-items-center rounded-full flex-none bg-surface-muted text-fg transition hover:bg-black hover:text-white"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M15 18l-6-6 6-6" />
              </svg>
            </Link>
            <div className="min-w-0">
              <h1 className="font-display text-2xl font-bold leading-tight tracking-tight sm:text-3xl">New deal</h1>
              <p className="text-sm text-fg-muted">Payment is held safely until delivery.</p>
            </div>
          </div>

          <ol className="mt-6 grid grid-cols-3 gap-2">
            {STEPS.map((s, i) => (
              <li key={s.name}>
                {/* Earlier steps can be reopened; later ones open through Continue. */}
                <button
                  type="button"
                  disabled={i >= step || isSubmitting}
                  aria-current={i === step ? "step" : undefined}
                  onClick={() => goTo(i)}
                  className="block w-full text-left"
                >
                  <span aria-hidden className={`block h-1.5 rounded-full transition-colors ${i <= step ? "bg-primary" : "bg-border"}`} />
                  <span className={`mt-2 block text-sm ${i === step ? "font-semibold text-fg" : "text-fg-muted"}`}>
                    {i + 1}. {s.name}
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </header>

        {/* Keep custom-control values in the form payload. */}
        <input type="hidden" {...register("creatorRole")} />
        <input type="hidden" {...register("payoutType")} />
        <input type="hidden" {...register("feePayer")} />
        <input type="hidden" {...register("inspectionPeriodHours")} />

        <form onSubmit={onFormSubmit} noValidate>
          <div className="space-y-6 px-5 py-6 sm:px-8 sm:py-8">
            <h2 ref={stepHeading} tabIndex={-1} className="font-display text-xl font-bold outline-none">{STEPS[step].heading}</h2>

            <div hidden={step !== 0} className="space-y-6">
              {/* Role toggle */}
              <Segmented
                label="Your role"
                tone="black"
                value={role}
                options={[["BUYER", "I'm buying"], ["SELLER", "I'm selling"]]}
                onChange={(value) => setValue("creatorRole", value, { shouldValidate: true })}
              />

              <div className="grid gap-5 sm:grid-cols-[1.7fr_1fr]">
                <Field label="What's the deal for?" htmlFor="title" error={errors.title?.message}>
                  <Input id="title" placeholder="iPhone 15 Pro, 256GB" {...register("title")} />
                </Field>
                <Field label="Category" htmlFor="category" error={errors.category?.message}>
                  <Input id="category" placeholder="e.g. Electronics" {...register("category")} />
                </Field>
              </div>

              <Field label="Describe the item or service" htmlFor="description" error={errors.description?.message}>
                <textarea
                  id="description"
                  rows={3}
                  placeholder="Colour, condition, what's included, delivery details…"
                  className="w-full rounded-md border border-border bg-surface p-3.5 text-sm focus-visible:border-fg focus-visible:outline-none"
                  {...register("description")}
                />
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

            <div hidden={step !== 1} className="space-y-6">
              {/* One payment or milestones */}
              <div>
                <p className="text-sm font-medium text-fg">How should this be paid out?</p>
                <Segmented
                  label="How should this be paid out"
                  className="mt-1.5"
                  value={payoutType}
                  options={[["SINGLE", "One payment"], ["MILESTONES", "Milestones"]]}
                  onChange={(value) => setValue("payoutType", value)}
                />
                <p className="mt-1.5 text-xs text-fg-muted">
                  {isStaged
                    ? "Paid in stages: each stage is paid out when the buyer approves it."
                    : "Released in full when the buyer is happy with delivery."}
                </p>
              </div>

              {isStaged ? (
                <div>
                  <div className="flex items-center justify-between text-sm">
                    <p className="font-medium text-fg">Milestones</p>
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
                    <span className="flex h-14 items-center rounded-md border border-border bg-surface-muted px-4 text-sm font-semibold">
                      {CURRENCY}
                    </span>
                  </div>
                </Field>
              )}

              {/* Who pays the fee */}
              <div>
                <p className="text-sm font-medium text-fg">Who pays the fee?</p>
                <Segmented
                  label="Who pays the fee"
                  className="mt-1.5"
                  value={feePayer}
                  options={[["BUYER", "Buyer"], ["SELLER", "Seller"], ["SPLIT", "Split 50/50"]]}
                  onChange={(value) => setValue("feePayer", value, { shouldValidate: true })}
                />
              </div>
            </div>

            <div hidden={step !== 2} className="space-y-6">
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
                <p className="text-sm font-medium text-fg">Inspection period</p>
                <div className="mt-1.5 flex gap-2">
                  {DAY_OPTIONS.map((d) => {
                    const on = hours === d * 24;
                    return (
                      <button
                        key={d}
                        type="button"
                        aria-pressed={on}
                        onClick={() => setValue("inspectionPeriodHours", d * 24, { shouldValidate: true })}
                        className={`min-h-11 flex-1 rounded-md text-sm font-semibold transition ${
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

              {/* Optional extras, folded away until needed */}
              <div className="space-y-2.5">
                <Extra title="Release conditions" note={releaseConditions?.trim() ? "Added" : undefined}>
                  <textarea
                    id="releaseConditions"
                    aria-label="Release conditions"
                    rows={2}
                    placeholder="Anything that must be true before funds are released"
                    className="w-full rounded-md border border-border bg-surface p-3.5 text-sm focus-visible:border-fg focus-visible:outline-none"
                    {...register("releaseConditions")}
                  />
                </Extra>
                <Extra
                  title={isBuyer ? "What you need" : "What you’ll deliver"}
                  note={reqFields.length ? `${reqFields.length} added` : undefined}
                >
                  {/* Requirements / desired features */}
                  <div>
                    <p className="text-xs text-fg-muted">
                      {isBuyer
                        ? "List the features or details you expect. The seller ticks each one off as they deliver."
                        : "List the key features or deliverables. You tick each one off as you deliver."}
                    </p>
                    {reqFields.length > 0 && (
                      <ul className="mt-2.5 space-y-2">
                        {reqFields.map((f, i) => (
                          <li key={f.id} className="rounded-md border border-border bg-surface p-2.5">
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
                </Extra>
                <Extra title="Photos" note={files.length ? `${files.length} added` : undefined}>
                  {/* Photos */}
                  <div>
                    <button
                      type="button"
                      onClick={() => fileInput.current?.click()}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => { e.preventDefault(); addFiles(e.dataTransfer.files); }}
                      className="flex w-full flex-col items-center gap-1 rounded-md border border-dashed border-border bg-surface-muted p-5 text-center transition hover:border-fg"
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
                </Extra>
              </div>
            </div>

            {/* What the deal comes to, with a recap before creating it */}
            <div hidden={step === 0} className="rounded-2xl bg-surface-muted p-4 text-[0.95rem]">
              {step === LAST_STEP && (
                <div className="mb-3 border-b border-border pb-3">
                  <p className="break-words font-semibold">{title}</p>
                  <p className="mt-0.5 break-words text-sm text-fg-muted">
                    {isBuyer ? "Buying from" : "Selling to"}{" "}
                    {counterpartyEmail.trim() || "whoever you share the link with"}
                    {isStaged && ` · ${stages.length} ${stages.length === 1 ? "milestone" : "milestones"}`}
                  </p>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-fg-muted">Escrow fee ({FEE_PCT}%)</span>
                <span className="tabular-nums">{formatNaira(fees.platformFee.amount)}</span>
              </div>
              <div className="mt-2 flex justify-between text-lg font-bold">
                <span>{isBuyer ? "You pay" : "You receive"}</span>
                <span className="tabular-nums">{formatNaira(total)}</span>
              </div>
            </div>
          </div>

          {/* CTA */}
          <div className="border-t border-border px-5 py-5 sm:px-8 sm:py-6">
            <div className="flex flex-wrap gap-3 sm:justify-between">
              {step > 0 && (
                <button
                  type="button"
                  onClick={() => goTo(step - 1)}
                  disabled={isSubmitting}
                  className="h-12 flex-none rounded-full border border-border bg-surface px-5 font-semibold sm:px-6 transition hover:bg-surface-muted disabled:opacity-60"
                >
                  Back
                </button>
              )}
              <button
                type="submit"
                disabled={isSubmitting}
                className="ml-auto flex h-12 min-w-fit flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-full bg-black px-3 font-semibold sm:px-8 text-white transition hover:bg-black/85 active:scale-[0.98] dark:bg-primary dark:text-black sm:max-w-xs disabled:opacity-60"
              >
                {step === LAST_STEP && (
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" className="flex-none text-primary dark:text-black max-sm:hidden" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <rect x="4" y="11" width="16" height="10" rx="2" />
                    <path d="M8 11V7a4 4 0 0 1 8 0v4" />
                  </svg>
                )}
                {step < LAST_STEP
                  ? "Continue"
                  : isSubmitting
                    ? "Creating…"
                    : "Complete order"}
              </button>
            </div>
            <p hidden={step !== LAST_STEP} className="mt-4 text-center text-xs text-fg-muted">
              {isBuyer
                ? "You pay after the seller accepts. Funds are released only after you confirm delivery."
                : "Funds are released only after delivery is confirmed."}
            </p>
          </div>
        </form>
      </div>
    </Container>
  );
}

/** An optional part of the form, closed until someone wants it. */
function Extra({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <details className="group rounded-md border border-border bg-surface">
      <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 px-4 text-sm font-semibold [&::-webkit-details-marker]:hidden">
        <span className="flex-1">
          {title} {!note && <span className="font-normal text-fg-muted">(optional)</span>}
        </span>
        {note && <span className="rounded-full bg-primary px-2 py-0.5 text-xs text-black">{note}</span>}
        <WorkspaceIcon name="plus" className="size-4 transition-transform group-open:rotate-45" />
      </summary>
      <div className="px-4 pb-4">{children}</div>
    </details>
  );
}

/** A row of choices with a pill that slides to the selected one. */
function Segmented<T extends string>({ label, value, options, onChange, tone = "yellow", className = "" }: {
  label: string;
  value: T;
  options: readonly (readonly [T, string])[];
  onChange: (value: T) => void;
  tone?: "yellow" | "black";
  className?: string;
}) {
  const index = Math.max(0, options.findIndex(([v]) => v === value));
  const black = tone === "black";
  return (
    <div role="group" aria-label={label} className={`relative flex gap-1.5 rounded-full bg-surface-muted p-1.5 ${className}`}>
      <span
        aria-hidden
        className={`absolute inset-y-1.5 left-1.5 rounded-full transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none ${
          black ? "bg-black shadow-[0_4px_12px_rgba(0,0,0,0.15)]" : "bg-primary"
        }`}
        // One equal share of the track: its width minus the 0.375rem padding and gaps.
        style={{
          width: `calc((100% - ${(options.length + 1) * 0.375}rem) / ${options.length})`,
          transform: `translateX(calc(${index} * (100% + 0.375rem)))`,
        }}
      />
      {options.map(([v, text]) => {
        const on = v === value;
        return (
          <button
            key={v}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(v)}
            className={`relative min-w-0 flex-1 basis-0 rounded-full font-semibold transition-colors duration-300 motion-reduce:transition-none ${
              black ? "min-h-11 text-[0.95rem]" : "min-h-10 text-sm"
            } ${on ? (black ? "text-white" : "text-black") : "text-fg-muted hover:text-fg"}`}
          >
            {text}
          </button>
        );
      })}
    </div>
  );
}
