import { toast } from "sonner";
import { ApiError } from "@/lib/api";

interface NotifyOptions {
  description?: string;
  /** Same id = same toast (deduplicates repeats, e.g. effects run twice in dev). */
  id?: string;
}

/** Show a success toast. */
export function notifySuccess(message: string, opts: NotifyOptions = {}): void {
  toast.success(message, opts);
}

/** Show a neutral information toast. */
export function notifyInfo(message: string, opts: NotifyOptions = {}): void {
  toast(message, opts);
}

/** The user-facing message for a failed request. */
export function errorMessage(err: unknown, fallback: string): string {
  if (err instanceof ApiError) return err.message;
  if (typeof err === "string") return err;
  if (err instanceof TypeError) return "Couldn’t reach the server. Check your connection and try again.";
  return fallback;
}

/** API error codes that ask the user to do something first; nothing went wrong. */
const REMINDER_CODES = new Set(["EMAIL_NOT_VERIFIED"]);

/** Whether a failed request is only asking the user to do something first. */
export function isReminder(err: unknown): boolean {
  if (!(err instanceof ApiError) || !err.body || typeof err.body !== "object") return false;
  return REMINDER_CODES.has(String((err.body as { code?: unknown }).code));
}

/**
 * Show an error toast (amber for reminders, red otherwise). Uses the server's message for API errors (they are
 * written for users), otherwise the fallback. Returns the message shown.
 */
export function notifyError(err: unknown, fallback: string, opts: NotifyOptions = {}): string {
  const message = errorMessage(err, fallback);
  if (isReminder(err)) toast.warning(message, opts);
  else toast.error(message, opts);
  return message;
}
