import type { Metadata } from "next";
import { stepArt } from "@/components/landing/art";
import { MarketingShell, PageCta, PageHero, StackCards } from "@/components/marketing/shell";

export const metadata: Metadata = { title: "For buyers" };

const CARDS = [
  {
    heading: "How you’re protected",
    points: [
      "Funds are held — the seller can’t access them until conditions are met.",
      "You get a defined inspection window to review the item or work.",
      "You can approve, or raise a dispute with supporting evidence.",
      "Clear refund paths when the agreed terms aren’t met.",
    ],
  },
  {
    heading: "What you control",
    body: "You and the seller set the amount, delivery requirements, inspection period and release conditions together. Nothing progresses until both of you accept.",
  },
];

export default function BuyersPage() {
  return (
    <MarketingShell>
      <PageHero
        title="Pay with confidence"
        summary="Your money is held in escrow and only released when you’re satisfied with what you received."
        art={{ svg: stepArt("")[3], bg: "#000" }}
      />
      <StackCards cards={CARDS} />
      <PageCta action="Create an account" />
    </MarketingShell>
  );
}
