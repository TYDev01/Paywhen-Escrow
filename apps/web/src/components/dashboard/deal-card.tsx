import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export const dealCardClass =
  "rounded-[1.25rem] border border-border bg-surface shadow-[0_1px_2px_rgba(0,0,0,0.04),0_18px_40px_-28px_rgba(0,0,0,0.22)]";

/** One titled card on the transaction page. */
export function DealCard({ title, meta, className, children }: {
  title: string; meta?: ReactNode; className?: string; children: ReactNode;
}) {
  return (
    <section className={cn(dealCardClass, "p-5 sm:p-6", className)}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-display text-lg font-bold">{title}</h2>
        {meta}
      </div>
      {children}
    </section>
  );
}
