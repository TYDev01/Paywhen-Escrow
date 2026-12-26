/** A failed request, shown in the page. Amber when it is only a reminder, red otherwise. */
export function RequestAlert({ message, reminder, className = "" }: { message: string; reminder: boolean; className?: string }) {
  const tone = reminder ? "border-warning/40 bg-warning/15 text-fg" : "border-danger/30 bg-danger/10 text-danger";
  return (
    <p role="alert" className={`rounded-md border px-3 py-2 text-sm ${tone} ${className}`}>{message}</p>
  );
}
