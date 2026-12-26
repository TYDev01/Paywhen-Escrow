export interface ConfirmRequest {
  /** A yes/no question, e.g. "Approve this payout?" */
  title: string;
  /** What happens on "Yes". */
  body?: string;
  /** Red "Yes" for refusals, refunds and cancellations. */
  danger?: boolean;
}

type Asker = (request: ConfirmRequest) => Promise<boolean>;
let asker: Asker | null = null;

/** Set by ConfirmHost, which draws the prompt. */
export function setConfirmAsker(next: Asker | null): void {
  asker = next;
}

/** Ask "Yes" or "No" before doing something that matters. Resolves to true only on "Yes". */
export function confirmAction(request: ConfirmRequest): Promise<boolean> {
  return asker ? asker(request) : Promise.resolve(false);
}
