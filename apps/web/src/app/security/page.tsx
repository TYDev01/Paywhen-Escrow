import type { Metadata } from "next";
import { stepArt } from "@/components/landing/art";
import { MarketingShell, PageCta, PageHero, StackCards } from "@/components/marketing/shell";

export const metadata: Metadata = { title: "Security" };

const CARDS = [
  {
    heading: "Authorization",
    body: "Every protected action is authorized on the server using role-based permissions. Frontend role checks are cosmetic only; the API is the source of truth.",
  },
  {
    heading: "Transaction integrity",
    body: "Transactions follow an explicit state machine. Illegal transitions are rejected, and sensitive transitions (funding, release, refund) require verified backend events. Concurrency is guarded with database transactions and optimistic locking.",
  },
  {
    heading: "Financial correctness",
    body: "All monetary values use integer minor units — never floating point. A double-entry ledger records immutable, balanced postings, and account balances are derived from those postings rather than stored as editable figures.",
  },
  {
    heading: "Payments",
    body: "Funding is never inferred from a browser redirect. Payments are confirmed through signature-verified provider webhooks and reconciliation. Until an approved provider and fund-safeguarding arrangement are configured, live money movement is disabled and the platform states this plainly.",
  },
  {
    heading: "Operational safeguards",
    points: [
      "Rate limiting and input validation on the API.",
      "Idempotency keys on financial requests.",
      "Append-only audit logging of sensitive actions.",
      "Secrets kept server-side and out of client code and logs.",
    ],
  },
];

export default function SecurityPage() {
  return (
    <MarketingShell>
      <PageHero
        title="Security and fund integrity"
        summary="How the platform protects accounts, transactions, and money movement."
        art={{ svg: stepArt("")[1], bg: "#000" }}
      />
      <StackCards cards={CARDS} />
      <PageCta />
    </MarketingShell>
  );
}
