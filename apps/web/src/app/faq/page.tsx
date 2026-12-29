import type { Metadata } from "next";
import { MarketingShell, PageCta, PageHero } from "@/components/marketing/shell";
import { Faq } from "@/components/marketing/faq";

export const metadata: Metadata = { title: "FAQ" };

const ART = `<svg width="200" height="170" viewBox="0 0 200 170" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M38 26h124a14 14 0 0 1 14 14v68a14 14 0 0 1-14 14H88l-32 26v-26H38a14 14 0 0 1-14-14V40a14 14 0 0 1 14-14z" fill="#000"></path><path d="M84 60a16 16 0 1 1 23 14c-5 3-7 6-7 11M100 99v1" stroke="#ffd60a" stroke-width="8"></path></svg>`;

export default function FaqPage() {
  return (
    <MarketingShell>
      <PageHero title="Questions, answered" art={{ svg: ART, bg: "#ffd60a" }} />
      <Faq />
      <PageCta />
    </MarketingShell>
  );
}
