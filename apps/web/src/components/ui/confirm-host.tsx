"use client";

import { useEffect, useRef, useState } from "react";
import { setConfirmAsker, type ConfirmRequest } from "@/lib/confirm";
import { cn } from "@/lib/utils";

/** Draws the Yes/No prompt for confirmAction(). Mounted once, in the root layout. */
export function ConfirmHost() {
  const dialog = useRef<HTMLDialogElement>(null);
  const answer = useRef<((yes: boolean) => void) | null>(null);
  const [request, setRequest] = useState<ConfirmRequest | null>(null);

  useEffect(() => {
    setConfirmAsker((next) => new Promise((resolve) => {
      answer.current?.(false);
      answer.current = resolve;
      setRequest(next);
      // Modal <dialog>: sits above every other layer, keeps focus inside, Esc closes it.
      if (!dialog.current?.open) dialog.current?.showModal();
    }));
    return () => {
      setConfirmAsker(null);
      answer.current?.(false);
      answer.current = null;
    };
  }, []);

  function reply(yes: boolean) {
    answer.current?.(yes);
    answer.current = null;
    dialog.current?.close();
  }

  const button = "h-12 flex-1 rounded-full text-base font-semibold transition hover:brightness-105 active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg";

  return (
    <dialog
      ref={dialog}
      aria-labelledby="confirm-title"
      aria-describedby="confirm-body"
      // Esc, or anything else that closes it without an answer, means "No".
      onClose={() => reply(false)}
      onClick={(e) => { if (e.target === e.currentTarget) reply(false); }}
      className="m-auto w-[min(26rem,calc(100vw-2rem))] rounded-[1.75rem] border border-border bg-surface p-0 text-fg shadow-[0_28px_64px_-20px_rgba(0,0,0,0.45)] backdrop:bg-black/60"
    >
      <div className="p-6">
        <h2 id="confirm-title" className="break-words font-display text-xl font-bold">{request?.title}</h2>
        <p id="confirm-body" className="mt-2 break-words text-sm text-fg-muted">{request?.body}</p>
        <div className="mt-6 flex gap-3">
          {/* First, so it has focus: pressing Enter by reflex never approves anything. */}
          <button type="button" onClick={() => reply(false)} className={cn(button, "border border-border bg-surface text-fg")}>No</button>
          <button type="button" onClick={() => reply(true)}
            className={cn(button, request?.danger ? "bg-danger text-white" : "bg-black text-white dark:bg-[#ffd60a] dark:text-black")}>
            Yes
          </button>
        </div>
      </div>
    </dialog>
  );
}
