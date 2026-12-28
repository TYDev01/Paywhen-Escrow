import type { Metadata } from "next";
import { stepArt } from "@/components/landing/art";
import { MarketingShell, PageCta, PageHero, StackCards } from "@/components/marketing/shell";

export const metadata: Metadata = { title: "For sellers" };

const CARDS = [
  {
    heading: "How you’re protected",
    points: [
      "Confirm the buyer has funded escrow before committing resources.",
      "Attach delivery evidence and tracking directly to the transaction.",
      "Release conditions are agreed up front — no moving goalposts.",
      "Protection against non-payment and unfair reversals.",
    ],
  },
  {
    heading: "Built for physical goods and services",
    body: "Whether you’re shipping a product or delivering freelance work, you submit the evidence appropriate to the transaction type and the buyer reviews within the agreed window.",
  },
];

export default function SellersPage() {
  return (
    <MarketingShell>
      <PageHero
        title="Get paid for work you deliver"
        summary="See that the buyer’s funds are secured before you ship or start, and know exactly when you’ll be paid."
        art={{ svg: stepArt("")[4], bg: "#000" }}
      />
      <StackCards cards={CARDS} />
      <PageCta action="Start selling" />
    </MarketingShell>
  );
}
