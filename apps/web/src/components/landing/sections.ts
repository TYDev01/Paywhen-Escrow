/**
 * Markup for the scroll-led landing sections, ported from the "Escrow Platform
 * Screens" design canvas. Layout and motion classes are in landing.css; the
 * behaviour is in scroll-effects.ts. Every section also reads correctly without
 * JavaScript and with reduced motion.
 */
import { GUIDES } from "@/lib/guides";
import { GUIDE_ART, PORTRAIT_ART, RIBBON_ART, USE_CASE_ART, stepArt } from "./art";

const H2 =
  "margin: 0; font-size: clamp(36px, 5vw, 64px); line-height: 1.05; letter-spacing: -0.04em; font-weight: 700";
const label = (text: string, color = "#6e6e73") =>
  `<p style="margin: 0 0 14px; font-weight: 600; font-size: 17px; color: ${color}">${text}</p>`;

/* ---------------------------------------------------------------- Problem */

const FALL_HEADLINE = "Stop sending money first.";
const FALL_BODY =
  "Paying strangers upfront is how most online scams start. Let the money wait safely until the deal is done.";

export const fallSection = (total: string) => `<section id="fall" class="lp-fall">
<div class="lp-fall-panel">
${RIBBON_ART}
<div aria-hidden="true" style="position: absolute; right: -120px; top: -120px; width: 520px; height: 520px; border-radius: 50%; background: radial-gradient(circle, rgba(255,214,10,0.16), rgba(255,214,10,0) 65%)"></div>
<div class="lp-fall-inner">
<div style="flex: 1 1 540px; min-width: 0">
${label("The problem", "#ffd60a")}
<h2 class="lp-fall-title"><span class="sr-only">${FALL_HEADLINE}</span><span aria-hidden="true">${FALL_HEADLINE.split(" ")
  .map(
    (word) =>
      `<span style="display: inline-block; white-space: nowrap; margin-right: 0.24em">${[...word]
        .map((ch) => `<span data-fall-letter style="display: inline-block">${ch}</span>`)
        .join("")}</span>`,
  )
  .join("")}</span></h2>
<p class="lp-fall-title" style="margin-top: 4px">Start using <span style="color: #ffd60a">escrow.</span></p>
<p style="margin: 28px 0 0; max-width: 520px; font-size: 20px; line-height: 1.5; color: #a1a1a6"><span class="sr-only">${FALL_BODY}</span><span aria-hidden="true">${FALL_BODY.split(" ")
  .map((w) => `<span data-fall-word style="display: inline-block; margin-right: 0.28em">${w}</span>`)
  .join("")}</span></p>
</div>
<div class="lp-fall-phone" aria-hidden="true">
<div data-fall-tile style="transform: rotate(-4deg)">
<div style="width: 340px; height: 440px; border-radius: 36px; background: #ffd60a; display: flex; align-items: center; justify-content: center; box-shadow: 0 40px 100px rgba(255,214,10,0.25)">
<div style="width: 214px; height: 400px; border-radius: 38px; background: #1d1d1f; padding: 8px; box-shadow: 0 30px 60px rgba(0,0,0,0.45)">
<div style="height: 100%; border-radius: 31px; background: #000; display: flex; flex-direction: column; align-items: center; padding-top: 70px">
<div class="glow" style="width: 96px; height: 96px; border-radius: 50%; border: 3px solid #ffd60a; display: flex; align-items: center; justify-content: center"><svg width="42" height="42" viewBox="0 0 64 64" fill="none" stroke="#ffd60a" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><g class="shackle"><path d="M20 30V20a12 12 0 0 1 24 0v10"></path></g><rect x="12" y="30" width="40" height="26" rx="6"></rect><path d="M25 43l5 5 9-10"></path></svg></div>
<div style="margin-top: 24px; font-size: 10px; letter-spacing: .14em; color: #ffd60a; font-weight: 600">FUNDS SECURED</div>
<div style="margin-top: 6px; font-size: 26px; font-weight: 700; letter-spacing: -0.04em">${total}</div>
<div style="margin: 8px 18px 0; text-align: center; font-size: 11px; line-height: 1.5; color: #a1a1a6">Waiting safely until you confirm delivery.</div>
<div style="margin-top: auto; margin-bottom: 22px; width: 170px; height: 38px; border-radius: 99px; background: #ffd60a; color: #000; font-size: 12px; font-weight: 600; display: flex; align-items: center; justify-content: center">Track this deal</div>
</div>
</div>
</div>
</div>
</div>
</div>
</div>
</section>`;

/* ----------------------------------------------------------- How it works */

export const DARK = { fg: "#fff", num: "#ffd60a", body: "#a1a1a6", chip: "rgba(255,255,255,0.1)", border: "rgba(255,255,255,0.08)" };
export const LIGHT = { fg: "#1d1d1f", num: "#1d1d1f", body: "#6e6e73", chip: "rgba(0,0,0,0.08)", border: "rgba(0,0,0,0.04)" };

// Copy describes what the product does today: wallet funded by bank transfer,
// carrier tracking, and release into the seller's Pay When You See wallet.
const STEPS = [
  { ...LIGHT, bg: "#f5f5f7", art: "#000", title: "Buyer pays into escrow", text: "Pay from your wallet, topped up by bank transfer. The money goes to escrow, never straight to the seller.", chips: ["Bank transfer", "Wallet", "Pay link"] },
  { ...DARK, bg: "#000", art: "#1d1d1f", title: "Funds are locked", text: "The payment is held for this deal only. Neither side can touch it while the deal is open.", chips: ["Held in escrow", "Both sides notified"] },
  { ...LIGHT, bg: "#ffd60a", fg: "#000", num: "#000", body: "#3a3000", art: "#000", title: "Seller delivers", text: "The seller ships the item or hands over the work, knowing the money is already there.", chips: ["Delivery tracking", "Deal chat"] },
  { ...DARK, bg: "#1d1d1f", art: "#000", title: "Buyer inspects and confirms", text: "Check the item within the agreed window. Something wrong? Raise a dispute and the money stays frozen.", chips: ["Inspection window", "Fair disputes"] },
  { ...DARK, bg: "#000", art: "#1d1d1f", border: "rgba(255,214,10,0.5)", title: "Seller gets paid", text: "Once you confirm, the money is released to the seller’s wallet and the deal is closed.", chips: ["Paid to wallet", "Record for both"] },
];

export const howSection = (total: string) => {
  const art = stepArt(total);
  return `<section id="how" style="background: #fff; color: #1d1d1f; padding: 160px 24px 140px">
<div style="max-width: 1100px; margin: 0 auto">
<div class="reveal" style="display: flex; flex-wrap: wrap; gap: 32px; justify-content: space-between; align-items: flex-end">
<div style="max-width: 640px">${label("How it works")}<h2 style="${H2}">Five steps. Zero guesswork.</h2></div>
<p style="margin: 0; max-width: 380px; font-size: 18px; line-height: 1.5; color: #6e6e73">Every deal follows the same safe path, from the moment you pay to the moment the seller is paid.</p>
</div>
<ol class="lp-steps">
${STEPS.map(
  (s, i) => `<li class="lp-step" style="--i: ${i}; background: ${s.bg}; color: ${s.fg}; border: 1px solid ${s.border}">
<div class="lp-step-text">
<div aria-hidden="true" style="font-size: clamp(56px, 7vw, 96px); font-weight: 700; letter-spacing: -0.06em; line-height: 1; color: ${s.num}">0${i + 1}</div>
<h3 style="margin: 20px 0 0; font-size: clamp(26px, 3vw, 38px); letter-spacing: -0.03em; line-height: 1.1">${s.title}</h3>
<p style="margin: 14px 0 0; max-width: 440px; font-size: 18px; line-height: 1.5; color: ${s.body}">${s.text}</p>
<div style="margin-top: 22px; display: flex; flex-wrap: wrap; gap: 8px">${s.chips
    .map((c) => `<span style="padding: 8px 14px; border-radius: 99px; background: ${s.chip}; font-size: 14px; font-weight: 500">${c}</span>`)
    .join("")}</div>
</div>
<div class="lp-step-art" style="background: radial-gradient(circle at center, rgba(255,214,10,0.18), rgba(255,214,10,0) 150px), ${s.art}">${art[i]}</div>
</li>`,
).join("\n")}
</ol>
</div>
</section>`;
};

/* -------------------------------------------------------------- Use cases */

const USE_CASES = [
  { name: "Gadgets", tag: "Phones and laptops", text: "Buy from Instagram and WhatsApp sellers. Test the device before anyone is paid." },
  { name: "Freelance", tag: "Milestone payments", text: "Pay developers and designers per milestone. They start knowing the budget is real." },
  { name: "Cars", tag: "Big purchases", text: "Hold the full amount while papers are checked and the car is handed over." },
  { name: "P2P crypto", tag: "USDT and naira", text: "Lock the payment until both sides confirm. No more fake payment alerts." },
  { name: "Shopping", tag: "Small vendors", text: "Shop from small online vendors with the same confidence as a big store." },
  { name: "Property", tag: "Rent and deposits", text: "Pay the deposit, inspect the apartment, then release. No ghost agents." },
];

export const useCasesSection = `<section id="usecases" class="lp-uc">
<div class="lp-uc-panel">
<div style="max-width: 1200px; width: 100%; margin: 0 auto">
<div style="display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-end; gap: 16px 24px">
<div style="max-width: 680px">${label("Use cases")}<h2 style="margin: 0; font-size: clamp(36px, 4.4vw, 60px); line-height: 1.05; letter-spacing: -0.04em; font-weight: 700">If money changes hands, we've got it.</h2></div>
<p style="margin: 0; max-width: 360px; font-size: 17px; line-height: 1.5; color: #6e6e73">From a ₦50,000 phone to a ₦15 million car, every deal gets the same protection. <a href="/register" style="color: #1d1d1f; font-weight: 600; white-space: nowrap">Start any deal ›</a></p>
</div>
<div class="lp-uc-row">
${USE_CASES.map(
  (u, i) => `<div data-uc="${i}" class="lp-ucp${i === 0 ? " on" : ""}">
<button type="button" class="lp-uc-btn" aria-label="Show ${u.name}: ${u.tag}"><span class="lp-uc-vlab"><span style="font-size: 30px; font-weight: 700; letter-spacing: -0.03em; white-space: nowrap">${u.name}</span><span style="font-size: 15px; color: #ffd60a; white-space: nowrap">${u.tag}</span></span></button>
<div class="lp-uc-body">
<div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 16px"><div><div style="font-size: 13px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase">${u.tag}</div><h3 tabindex="-1" style="margin: 8px 0 0; font-size: clamp(32px, 3.4vw, 46px); letter-spacing: -0.04em; line-height: 1; outline: none">${u.name}</h3></div><span aria-hidden="true" style="flex: none; font-size: 14px; font-weight: 700">0${i + 1} / 0${USE_CASES.length}</span></div>
<p style="margin: 14px 0 20px; max-width: 420px; font-size: 17px; line-height: 1.5; color: #3a3000">${u.text}</p>
<div class="lp-uc-art">${USE_CASE_ART[i]}</div>
</div>
</div>`,
).join("\n")}
</div>
</div>
</div>
</section>`;

/* --------------------------------------------------------------- Features */

const FEATURES = [
  { title: "Milestone payments", text: "Split big projects into stages. Each stage is paid out when the client approves it.", icon: "M3 12h4l3 8 4-16 3 8h4" },
  { title: "Fair disputes", text: "A neutral team reviews evidence from both sides before any money moves.", icon: "M12 3v18M5 8l-3 6h6zM19 8l-3 6h6zM5 8h14" },
  { title: "Naira and crypto", text: "Bank transfer, card or stablecoin.", icon: "M9 6a6 6 0 1 0 0 12a6 6 0 1 0 0-12M15 6a6 6 0 1 1 0 12" },
  { title: "Deal chat", text: "Agree on details in one place. Every message is saved with the deal.", icon: "M21 12a8 8 0 0 1-11.8 7L3 21l2-5.2A8 8 0 1 1 21 12z" },
  { title: "Deal alerts", text: "In-app updates as your deal moves forward.", icon: "M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10 21a2 2 0 0 0 4 0" },
  { title: "Business API", text: "Add escrow checkout to your own store or marketplace.", icon: "M16 3h5v5M21 3l-7 7M8 21H3v-5M3 21l7-7" },
];

export const featuresSection = `<section id="features" class="lp-deck">
<div class="lp-deck-panel">
<div style="max-width: 1200px; width: 100%; margin: 0 auto; display: flex; flex-wrap: wrap; gap: 56px; align-items: center; justify-content: space-between">
<div style="flex: 1 1 560px; min-width: 0">
${label("Features")}
<h2 style="${H2}">Built for every kind of <span style="background: linear-gradient(180deg, transparent 58%, #ffd60a 58%); padding: 0 4px">deal.</span></h2>
<div class="lp-cards">
${FEATURES.map(
  (f, i) => `<div data-card="${i}" class="lp-dcard" style="--k: ${i}">
<div style="display: flex; justify-content: space-between; align-items: center"><span style="width: 52px; height: 52px; border-radius: 16px; background: #ffd60a; display: flex; align-items: center; justify-content: center"><svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${f.icon}"></path></svg></span><span aria-hidden="true" style="font-size: 13px; color: #a1a1a6; font-weight: 600">0${i + 1} / 0${FEATURES.length}</span></div>
<h3 style="margin: 24px 0 0; font-size: 30px; letter-spacing: -0.03em; line-height: 1.1; color: #fff">${f.title}</h3>
<p style="margin: auto 0 0; font-size: 18px; line-height: 1.45; color: #ffd60a">${f.text}</p>
</div>`,
).join("\n")}
</div>
<div role="group" aria-label="Choose a feature" class="lp-dots">${FEATURES.map(
  (f, i) => `<button type="button" data-dot="${i}" aria-label="Show ${f.title}" aria-pressed="${i === 0}"><span></span></button>`,
).join("")}</div>
</div>
<div class="lp-portrait">
${PORTRAIT_ART}
<div class="float2" style="position: absolute; left: -10px; top: 120px; background: #fff; border-radius: 18px; padding: 12px 16px; box-shadow: 0 20px 50px rgba(0,0,0,0.15); display: flex; align-items: center; gap: 10px; font-size: 14px; font-weight: 600"><span style="width: 30px; height: 30px; border-radius: 50%; background: #ffd60a; display: flex; align-items: center; justify-content: center; font-size: 13px">✓</span>Deal complete</div>
<div class="float3" style="position: absolute; right: -10px; bottom: 90px; background: #000; color: #fff; border-radius: 18px; padding: 12px 16px; box-shadow: 0 20px 50px rgba(0,0,0,0.3); font-size: 13px"><span style="color: #a1a1a6">Released</span><br><span style="font-size: 18px; font-weight: 700">₦180,000</span></div>
</div>
</div>
</div>
</section>`;

/* ----------------------------------------------------------------- Guides */

const GUIDE_BG = ["#000", "#ffd60a", "#f5f5f7"];

export const guidesSection = `<section id="guides" style="background: #fff; color: #1d1d1f; padding: 160px 24px">
<div style="max-width: 1200px; margin: 0 auto">
<div class="reveal" style="display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-end; gap: 24px"><div>${label("Guides")}<h2 style="margin: 0; font-size: clamp(36px, 5vw, 56px); line-height: 1.05; letter-spacing: -0.04em; font-weight: 700">Trade smarter online.</h2></div><a href="/guides" style="font-size: 17px; color: #1d1d1f; text-decoration: none; font-weight: 500">All guides ›</a></div>
<div style="margin-top: 56px; display: grid; grid-template-columns: repeat(auto-fit, minmax(min(300px, 100%), 1fr)); gap: 32px 24px">
${GUIDES.map(
  (g, i) => `<a class="card reveal" href="/guides/${g.slug}" style="text-decoration: none; color: #1d1d1f; display: block">
<div style="height: 220px; border-radius: 24px; background: ${GUIDE_BG[i % GUIDE_BG.length]}; overflow: hidden; display: flex; align-items: center; justify-content: center">${GUIDE_ART[i % GUIDE_ART.length]}</div>
<div style="margin-top: 20px; font-size: 13px; color: #6e6e73">${g.category}</div>
<h3 style="margin: 6px 0 0; font-size: 22px; letter-spacing: -0.02em; line-height: 1.25">${g.title}</h3>
</a>`,
).join("\n")}
</div>
</div>
</section>`;
