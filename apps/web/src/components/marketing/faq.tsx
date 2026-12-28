"use client";

import * as Accordion from "@radix-ui/react-accordion";

const faqs = [
  {
    q: "What is escrow and how does it protect me?",
    a: "Escrow is a neutral holding of funds. The buyer pays into escrow, the seller delivers, and the money is only released once the agreed conditions are met. Neither side has to trust the other up front.",
  },
  {
    q: "When is the seller paid?",
    a: "After the buyer approves delivery within the inspection window, or when the agreed release conditions are met. Every release is recorded with an audit trail.",
  },
  {
    q: "What happens if there’s a problem?",
    a: "Either party can open a dispute with evidence. A dispute agent reviews the case and applies the agreed resolution policy — full refund, full payout, or a partial split.",
  },
  {
    q: "What are the fees?",
    a: "A transparent platform fee is shown before both parties accept the terms. You always see the exact amount the buyer funds and the amount the seller receives.",
  },
  {
    q: "Is my money safe?",
    a: "Funds are only ever handled through an approved, regulated payment partner. Until those arrangements are configured and verified, funding is disabled and the platform says so clearly.",
  },
];

export function Faq() {
  return (
    <section id="faq" aria-labelledby="faq-title" style={{ background: "#f5f5f7", color: "#1d1d1f", padding: "96px 24px 140px" }}>
      <h2 id="faq-title" className="sr-only">Frequently asked questions</h2>
      <Accordion.Root type="single" collapsible defaultValue="item-0" className="lp-faq">
        {faqs.map((item, i) => (
          <Accordion.Item key={item.q} value={`item-${i}`}>
            <Accordion.Header asChild>
              <h3>
                <Accordion.Trigger>
                  <span>{item.q}</span>
                  <span aria-hidden="true" className="lp-faq-icon">+</span>
                </Accordion.Trigger>
              </h3>
            </Accordion.Header>
            <Accordion.Content><p>{item.a}</p></Accordion.Content>
          </Accordion.Item>
        ))}
      </Accordion.Root>
    </section>
  );
}
