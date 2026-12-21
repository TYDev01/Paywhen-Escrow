"use client";

import { useEffect, useRef } from "react";
import "./landing.css";
import { PLATFORM_FEE_BPS } from "@escrow/core";

/**
 * Escrow marketing landing page.
 *
 * Ported faithfully from the "Escrow Platform Screens" design canvas
 * (Main.dc.html). The visual markup is injected as-is and scoped under `.lp`
 * (see landing.css); a small controller below reproduces the four interactive
 * pieces from the original design:
 *   1. the auto-cycling 5-step "How it works" explainer,
 *   2. the live fee calculator (amount + who-pays toggle),
 *   3. the FAQ accordion,
 *   4. the payment-method marquee (pure CSS).
 *
 * The fee percentage comes from @escrow/core (PLATFORM_FEE_BPS), the same
 * constant the API uses to price agreements, so the site can't drift from what
 * a deal actually charges. The hero mockups show a ₦250,000 deal with the buyer
 * paying the fee.
 */

const FEE_PCT = PLATFORM_FEE_BPS / 100;
const DEMO_AMOUNT = 250_000;
const DEMO_FEE = (DEMO_AMOUNT * FEE_PCT) / 100;
const naira = (n: number) => `₦${n.toLocaleString("en-NG", { maximumFractionDigits: 2 })}`;

const STEP_DATA = [
  { title: "Buyer pays", body: "Money goes into escrow, not straight to the seller." },
  { title: "Funds locked", body: "Held securely. Neither side can touch it." },
  { title: "Seller delivers", body: "The item ships or the work is handed over." },
  { title: "Buyer confirms", body: "You inspect it and approve within the agreed window." },
  { title: "Funds released", body: "The seller is paid instantly. Deal closed." },
];

const HERO_STATUS = ["Paid", "Locked", "Shipped", "Confirm", "Released"];

const PAY_METHODS = [
  "Bank transfer", "Debit card", "USSD", "USDT", "USDC", "Pay link", "Virtual account", "Mobile app",
];

const FAQS = [
  ["Who holds my money during a deal?", "The Escrow holds the money during a deal in a secured account"],
  ["When does the seller get paid?", "Only after the buyer confirms delivery, or the inspection period ends with no dispute raised."],
  ["What if the item never arrives?", "Open a dispute before the deadline. The funds stay frozen and are returned to you if the claim is upheld."],
  ["Can I use it for crypto P2P trades?", "Yes. Lock naira or stablecoins until both sides confirm the transfer. "],
  ["Does the seller need an account?", "Yes, both sides verify their identity once. Sellers can then share a pay link with any buyer."],
  ["How long does a payout take?", "Released funds reach the seller within minutes."],
];

const STORIES = [
  { quote: "I bought a MacBook from a seller in Lagos without ever meeting him. I checked it for two days before the money moved. That is how online buying should feel.", name: "Ifeoma N.", role: "Buyer · Port Harcourt", initials: "IN", avBg: "#ffd60a", avFg: "#000" },
  { quote: "Clients used to ask me to start work without a deposit. Now the budget is locked before I write a line of code, and I get paid per milestone.", name: "Tunde A.", role: "Freelance developer · Abuja", initials: "TA", avBg: "#f5f5f7", avFg: "#000" },
  { quote: "For big USDT trades I no longer worry about fake payment alerts. The naira is locked first, then I release the coins.", name: "Emeka U.", role: "P2P trader · Uyo", initials: "EU", avBg: "#3a3a3c", avFg: "#ffd60a" },
];

const fmt = (n: number) => Math.round(n).toLocaleString("en-NG");

function stepRowStyle(on: boolean) {
  return `display:flex;align-items:center;gap:18px;width:100%;padding:20px 24px;border-radius:22px;cursor:pointer;font-family:inherit;color:#1d1d1f;transition:all .5s cubic-bezier(.22,1,.36,1);border:1px solid ${on ? "#1d1d1f" : "transparent"};background:${on ? "#fff" : "transparent"};box-shadow:${on ? "0 10px 30px rgba(0,0,0,.08)" : "none"};transform:${on ? "scale(1.02)" : "none"}`;
}
function stepDotStyle(on: boolean, done: boolean) {
  return `flex:none;width:42px;height:42px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:15px;transition:all .5s;background:${on ? "#ffd60a" : done ? "#000" : "#e8e8ed"};color:${on ? "#000" : done ? "#ffd60a" : "#6e6e73"}`;
}
function payerStyle(on: boolean) {
  return `flex:1;min-height:44px;border:0;border-radius:999px;cursor:pointer;font-weight:600;font-size:15px;font-family:var(--font-sans);transition:all .35s cubic-bezier(.22,1,.36,1);background:${on ? "#ffd60a" : "transparent"};color:${on ? "#000" : "#d2d2d7"}`;
}
function heroChipStyle(cur: number) {
  const bright = cur === 3 || cur === 4;
  return `display:inline-flex;align-items:center;gap:5px;font-size:11px;font-weight:700;padding:4px 8px;border-radius:99px;transition:all .5s;background:${bright ? "#ffd60a" : "#000"};color:${bright ? "#000" : "#ffd60a"}`;
}

export function Landing() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = ref.current;
    if (!root) return;

    const state = { step: 0, amount: 250000, payer: "buyer", faq: 0 };

    const $ = (sel: string) => root.querySelector(sel) as HTMLElement | null;
    const $$ = (sel: string) => Array.from(root.querySelectorAll(sel)) as HTMLElement[];

    // ---- How it works -------------------------------------------------
    function renderStep() {
      const cur = state.step;
      $$("[data-scene]").forEach((el) => {
        const i = Number(el.getAttribute("data-scene"));
        el.style.display = i === cur ? "flex" : "none";
      });
      const stepNo = $("#lp-step-no");
      const stepTitle = $("#lp-step-title");
      const stepBody = $("#lp-step-body");
      const progress = $("#lp-progress");
      if (stepNo) stepNo.textContent = `Step ${cur + 1} of 5`;
      if (stepTitle) {
        stepTitle.textContent = STEP_DATA[cur].title;
        stepTitle.style.color = cur === 1 || cur === 4 ? "#ffd60a" : "#ffffff";
      }
      if (stepBody) stepBody.textContent = STEP_DATA[cur].body;
      if (progress) progress.style.width = `${((cur + 1) / 5) * 100}%`;

      $$("[data-step]").forEach((btn) => {
        const i = Number(btn.getAttribute("data-step"));
        const on = i === cur;
        const done = i < cur;
        btn.setAttribute("style", stepRowStyle(on));
        const dot = btn.querySelector("[data-dot]") as HTMLElement | null;
        if (dot) {
          dot.setAttribute("style", stepDotStyle(on, done));
          dot.textContent = done ? "✓" : String(i + 1);
        }
      });

      const chip = $("#lp-hero-chip");
      const status = $("#lp-hero-status");
      if (chip) chip.setAttribute("style", heroChipStyle(cur));
      if (status) status.textContent = HERO_STATUS[cur];
    }

    $$("[data-step]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.step = Number(btn.getAttribute("data-step"));
        renderStep();
      });
    });

    const timer = window.setInterval(() => {
      state.step = (state.step + 1) % 5;
      renderStep();
    }, 3000);

    // ---- Fee calculator ----------------------------------------------
    function renderFee() {
      const amt = Math.max(0, Number(state.amount) || 0);
      const fee = (amt * FEE_PCT) / 100;
      const p = state.payer;
      const buyerFee = p === "buyer" ? fee : p === "split" ? fee / 2 : 0;
      const feeEl = $("#lp-fee");
      const buyerEl = $("#lp-buyer");
      const sellerEl = $("#lp-seller");
      if (feeEl) feeEl.textContent = `₦${fmt(fee)}`;
      if (buyerEl) buyerEl.textContent = `₦${fmt(amt + buyerFee)}`;
      if (sellerEl) sellerEl.textContent = `₦${fmt(amt - (fee - buyerFee))}`;
      $$("[data-payer]").forEach((btn) => {
        const on = btn.getAttribute("data-payer") === p;
        btn.setAttribute("style", payerStyle(on));
        btn.setAttribute("aria-pressed", on ? "true" : "false");
      });
    }

    const amtInput = $("#lp-amt") as HTMLInputElement | null;
    amtInput?.addEventListener("input", (e) => {
      state.amount = Number((e.target as HTMLInputElement).value);
      renderFee();
    });
    $$("[data-payer]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.payer = btn.getAttribute("data-payer") || "buyer";
        renderFee();
      });
    });

    // ---- FAQ ----------------------------------------------------------
    function renderFaq() {
      $$("[data-faq]").forEach((btn) => {
        const i = Number(btn.getAttribute("data-faq"));
        const open = state.faq === i;
        btn.setAttribute("aria-expanded", open ? "true" : "false");
        const icon = btn.querySelector("[data-faq-icon]") as HTMLElement | null;
        if (icon) icon.style.transform = `rotate(${open ? 45 : 0}deg)`;
        const answer = root!.querySelector(`[data-faq-answer="${i}"]`) as HTMLElement | null;
        if (answer) answer.style.display = open ? "block" : "none";
      });
    }
    $$("[data-faq]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const i = Number(btn.getAttribute("data-faq"));
        state.faq = state.faq === i ? -1 : i;
        renderFaq();
      });
    });

    // ---- Mobile menu --------------------------------------------------
    const menuBtn = $("#lp-menu-btn");
    const menu = $("#lp-menu");
    const setMenu = (open: boolean) => {
      if (!menu || !menuBtn) return;
      menu.hidden = !open;
      menuBtn.setAttribute("aria-expanded", String(open));
      menuBtn.setAttribute("aria-label", open ? "Close menu" : "Open menu");
      menuBtn.classList.toggle("open", open);
    };
    menuBtn?.addEventListener("click", () => setMenu(menu?.hidden ?? false));
    menu?.querySelectorAll("a").forEach((a) => a.addEventListener("click", () => setMenu(false)));
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setMenu(false); };
    window.addEventListener("keydown", onKey);

    // ---- Back to top --------------------------------------------------
    const topBtn = $("#lp-top");
    const header = $("#lp-header");
    const onScroll = () => {
      const y = window.scrollY;
      topBtn?.classList.toggle("show", y > 600);
      header?.classList.toggle("scrolled", y > 20);
    };
    topBtn?.addEventListener("click", () => {
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();

    renderStep();
    renderFee();
    renderFaq();

    return () => {
      window.clearInterval(timer);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  return <div className="lp" ref={ref} dangerouslySetInnerHTML={{ __html: MARKUP }} />;
}

/* ------------------------------------------------------------------ */
/* Markup builders (templated regions resolved to their initial state) */
/* ------------------------------------------------------------------ */

const marquee = PAY_METHODS.concat(PAY_METHODS)
  .map(
    (m) =>
      `<span style="display: inline-flex; align-items: center; gap: 10px; padding: 14px 22px; border-radius: 999px; border: 1px solid rgba(255,255,255,0.12); background: #0f0f10; font-size: 15px; font-weight: 500; color: #d2d2d7; white-space: nowrap"><span style="width: 8px; height: 8px; border-radius: 50%; background: #ffd60a"></span>${m}</span>`,
  )
  .join("");

const stepButtons = STEP_DATA.map(
  (d, i) =>
    `<button data-step="${i}" style="${stepRowStyle(i === 0)}">
<span data-dot style="${stepDotStyle(i === 0, false)}">${i === 0 ? "1" : String(i + 1)}</span>
<span style="display: flex; flex-direction: column; gap: 3px; text-align: left">
<span style="font-size: 19px; font-weight: 600; letter-spacing: -0.01em">${d.title}</span>
<span style="font-size: 15px; color: #6e6e73; line-height: 1.4">${d.body}</span>
</span>
</button>`,
).join("");

const payerButtons = [
  ["buyer", "Buyer"],
  ["seller", "Seller"],
  ["split", "Split 50/50"],
]
  .map(
    ([id, label]) =>
      `<button data-payer="${id}" aria-pressed="${id === "buyer" ? "true" : "false"}" style="${payerStyle(id === "buyer")}">${label}</button>`,
  )
  .join("");

const faqItems = FAQS.map(
  ([q, a], i) =>
    `<div style="border-bottom: 1px solid #d2d2d7">
<button data-faq="${i}" aria-expanded="${i === 0 ? "true" : "false"}" style="width: 100%; background: none; border: 0; padding: 26px 0; display: flex; justify-content: space-between; align-items: center; gap: 16px; font-weight: 600; font-size: 20px; font-family: var(--font-sans); color: #1d1d1f; text-align: left; cursor: pointer; letter-spacing: -0.01em">
<span>${q}</span><span data-faq-icon aria-hidden="true" style="flex: none; font-size: 28px; font-weight: 300; color: #1d1d1f; transition: transform .4s cubic-bezier(.22,1,.36,1); transform: rotate(${i === 0 ? 45 : 0}deg)">+</span>
</button>
<p data-faq-answer="${i}" style="margin: 0; padding: 0 0 26px; font-size: 17px; line-height: 1.6; color: #6e6e73; max-width: 680px; display: ${i === 0 ? "block" : "none"}">${a}</p>
</div>`,
).join("");

const storyCards = STORIES.map(
  (t) =>
    `<figure class="card reveal" style="margin: 0; background: linear-gradient(180deg, #242426 0%, #1d1d1f 100%); border: 1px solid rgba(255,255,255,0.08); border-radius: 28px; padding: 36px; display: flex; flex-direction: column; gap: 24px">
<span style="align-self: flex-start; font-size: 11px; font-weight: 600; letter-spacing: .08em; text-transform: uppercase; color: #a1a1a6; border: 1px dashed rgba(255,255,255,0.25); padding: 4px 10px; border-radius: 99px">Reviews</span>
<blockquote style="margin: 0; font-size: 19px; line-height: 1.5; letter-spacing: -0.01em">${t.quote}</blockquote>
<figcaption style="margin-top: auto; display: flex; align-items: center; gap: 14px">
<span style="flex:none;width:48px;height:48px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:16px;background:${t.avBg};color:${t.avFg}">${t.initials}</span>
<span><span style="display: block; font-weight: 600; font-size: 16px">${t.name}</span><span style="display: block; font-size: 14px; color: #a1a1a6">${t.role}</span></span>
</figcaption>
</figure>`,
).join("");

const MARKUP = `
<header id="lp-header" class="lp-header">
<nav aria-label="Main" class="lp-nav">
<a href="#top" aria-label="Pay When You See — home" style="display: flex; align-items: center; text-decoration: none">
<img src="/logo.png" alt="Pay When You See" style="height: 34px; width: auto; display: block" />
</a>
<div class="navlinks" style="display: flex; gap: 32px; font-size: 14px">
<a href="#how" style="color: #d2d2d7; text-decoration: none">How it works</a>
<a href="#usecases" style="color: #d2d2d7; text-decoration: none">Use cases</a>
<a href="#fees" style="color: #d2d2d7; text-decoration: none">Fees</a>
<a href="#security" style="color: #d2d2d7; text-decoration: none">Security</a>
<a href="#disputes" style="color: #d2d2d7; text-decoration: none">Disputes</a>
</div>
<div style="display: flex; align-items: center; gap: 16px; font-size: 14px">
<a class="hide-sm" href="/login" style="color: #d2d2d7; text-decoration: none">Sign in</a>
<a class="btn" href="/register" style="background: #ffd60a; color: #000; text-decoration: none; font-weight: 600; padding: 10px 18px; border-radius: 999px; min-height: 40px; display: inline-flex; align-items: center">Start a transaction</a>
<button id="lp-menu-btn" type="button" aria-label="Open menu" aria-expanded="false" aria-controls="lp-menu" class="lp-menu-btn">
<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path class="lp-menu-open" d="M4 7h16M4 12h16M4 17h16"></path><path class="lp-menu-close" d="M6 6l12 12M18 6L6 18"></path></svg>
</button>
</div>
</nav>
<div id="lp-menu" class="lp-menu" hidden>
<a href="#how">How it works</a>
<a href="#usecases">Use cases</a>
<a href="#fees">Fees</a>
<a href="#security">Security</a>
<a href="#disputes">Disputes</a>
<a href="/login" class="lp-menu-signin">Sign in</a>
</div>
</header>

<section id="top" style="padding: 110px 24px 0; text-align: center; position: relative; overflow: hidden">
<div aria-hidden="true" style="position: absolute; left: 50%; top: 420px; width: 1100px; height: 1100px; margin-left: -550px; border-radius: 50%; background: radial-gradient(circle, rgba(255,214,10,0.13) 0%, rgba(255,214,10,0) 60%)"></div>
<h1 class="in d1" style="position: relative; margin: 0 auto; max-width: 960px; font-size: clamp(46px, 7.6vw, 112px); line-height: 1.02; letter-spacing: -0.05em; font-weight: 700">Pay <span style="color: #ffd60a">safely.</span><br>Every time.</h1>
<p class="in d2" style="position: relative; margin: 28px auto 0; max-width: 620px; font-size: clamp(18px, 1.6vw, 22px); line-height: 1.5; color: #a1a1a6">Buying a phone on Instagram? Hiring a developer? Trading USDT? Your money waits safely in escrow and the seller is paid only when you say the deal is right.</p>
<div class="in d3" style="position: relative; margin-top: 40px; display: flex; gap: 28px; justify-content: center; align-items: center; flex-wrap: wrap">
<a class="btn" href="/register" style="background: #ffd60a; color: #000; text-decoration: none; font-weight: 600; font-size: 17px; padding: 0 30px; min-height: 54px; border-radius: 999px; display: inline-flex; align-items: center">Start a transaction</a>
<a href="#how" style="font-size: 17px; text-decoration: none">See how it works ›</a>
</div>
<div class="in d3" style="position: relative; margin-top: 22px; text-align: center">
<a href="/pwys-certificate-of-incorporation.pdf" target="_blank" rel="noopener noreferrer" style="display: inline-flex; align-items: center; gap: 8px; font-size: 13px; font-weight: 500; color: #a1a1a6; text-decoration: none"><svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#ffd60a" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"></path><path d="M9 12l2 2 4-4"></path></svg>Registered in Nigeria · RC 10030202</a>
</div>

<div class="in d4" style="position: relative; margin: 80px auto 0; max-width: 1100px; height: 680px; display: flex; justify-content: center">
<div class="drift" aria-hidden="true" style="position: absolute; top: -60px; bottom: -40px; left: -300px; right: -300px; background-image: radial-gradient(rgba(255,255,255,0.10) 1px, transparent 1.6px); background-size: 28px 28px; -webkit-mask-image: radial-gradient(ellipse at 50% 45%, #000 20%, transparent 62%); mask-image: radial-gradient(ellipse at 50% 45%, #000 20%, transparent 62%)"></div>
<div class="ring" aria-hidden="true" style="position: absolute; left: 50%; top: 20px; width: min(640px, 96vw); height: min(640px, 96vw); margin-left: calc(min(640px, 96vw) / -2); border-radius: 50%; border: 1px dashed rgba(255,214,10,0.3)"></div>
<div class="ring2" aria-hidden="true" style="position: absolute; left: 50%; top: calc(20px + min(80px, 12vw)); width: min(480px, 72vw); height: min(480px, 72vw); margin-left: calc(min(480px, 72vw) / -2); border-radius: 50%; border: 1px solid rgba(255,255,255,0.06); border-top-color: rgba(255,214,10,0.9); border-right-color: rgba(255,214,10,0.3)">
<span style="position: absolute; left: 50%; top: -5px; width: 10px; height: 10px; margin-left: -5px; border-radius: 50%; background: #ffd60a; box-shadow: 0 0 18px 4px rgba(255,214,10,0.7)"></span>
<span style="position: absolute; left: 50%; bottom: -4px; width: 7px; height: 7px; margin-left: -3px; border-radius: 50%; background: #ffd60a; box-shadow: 0 0 14px 3px rgba(255,214,10,0.6)"></span>
</div>
<div class="orbit" aria-hidden="true" style="position: absolute; z-index: 1; left: 50%; top: 20px; width: min(640px, 96vw); height: min(640px, 96vw); margin-left: calc(min(640px, 96vw) / -2)">
<div style="position: absolute; left: 50%; top: -26px; margin-left: -26px;"><div class="counter" style="display: flex; align-items: center; justify-content: center; width: 52px; height: 52px; border-radius: 50%; background: #1d1d1f; border: 1px solid rgba(255,255,255,0.14); box-shadow: 0 10px 30px rgba(0,0,0,0.5)"><svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#ffd60a" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="11" width="16" height="10" rx="2"></rect><path d="M8 11V7a4 4 0 0 1 8 0v4"></path></svg></div></div>
<div style="position: absolute; right: -26px; top: 50%; margin-top: -26px;"><div class="counter" style="display: flex; align-items: center; justify-content: center; width: 52px; height: 52px; border-radius: 50%; background: #1d1d1f; border: 1px solid rgba(255,255,255,0.14); box-shadow: 0 10px 30px rgba(0,0,0,0.5)"><svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#ffd60a" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 6h12v11H2zM14 10h4l4 4v3h-8z"></path><circle cx="6" cy="18" r="2"></circle><circle cx="18" cy="18" r="2"></circle></svg></div></div>
<div style="position: absolute; left: 50%; bottom: -26px; margin-left: -26px;"><div class="counter" style="display: flex; align-items: center; justify-content: center; width: 52px; height: 52px; border-radius: 50%; background: #ffd60a; border: 1px solid #ffd60a; box-shadow: 0 0 30px rgba(255,214,10,0.5)"><span style="font-weight: 700; font-size: 20px; color: #000">₦</span></div></div>
<div style="position: absolute; left: -26px; top: 50%; margin-top: -26px;"><div class="counter" style="display: flex; align-items: center; justify-content: center; width: 52px; height: 52px; border-radius: 50%; background: #1d1d1f; border: 1px solid rgba(255,255,255,0.14); box-shadow: 0 10px 30px rgba(0,0,0,0.5)"><svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#ffd60a" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"></path><path d="M9 12l2 2 4-4"></path></svg></div></div>
</div>

<div class="glow" style="position: relative; z-index: 2; width: 300px; height: 620px; border-radius: 52px; background: #1d1d1f; padding: 12px; border: 1px solid rgba(255,255,255,0.14); box-shadow: 0 50px 120px rgba(0,0,0,0.6)">
<div style="width: 100%; height: 100%; border-radius: 42px; background: #f5f5f7; overflow: hidden; text-align: left; color: #1d1d1f; position: relative">
<div class="glass" aria-hidden="true" style="position: absolute; z-index: 6; top: -20%; bottom: -20%; width: 45%; background: linear-gradient(100deg, transparent, rgba(255,255,255,0.35), transparent); pointer-events: none"></div>
<div style="width: 96px; height: 28px; border-radius: 20px; background: #000; margin: 10px auto 0"></div>
<div class="toast" style="position: absolute; z-index: 5; left: 10px; right: 10px; top: 46px; background: rgba(0,0,0,0.92); color: #fff; border-radius: 20px; padding: 12px; display: flex; gap: 10px; align-items: center; box-shadow: 0 14px 30px rgba(0,0,0,0.3)">
<span style="flex: none; width: 34px; height: 34px; border-radius: 10px; background: #ffd60a; display: flex; align-items: center; justify-content: center"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l5 5 9-10"></path></svg></span>
<span style="flex: 1; min-width: 0"><span style="display: block; font-size: 12px; font-weight: 600">₦85,000 released to you</span><span style="display: block; font-size: 11px; color: #a1a1a6">Amaka confirmed delivery · now</span></span>
</div>
<div style="padding: 18px 18px 0"><div style="font-size: 12px; color: #6e6e73">Good morning</div><div style="font-size: 22px; font-weight: 700; letter-spacing: -0.03em">Your deals</div></div>
<div style="margin: 14px 14px 0; background: #000; color: #fff; border-radius: 22px; padding: 18px; position: relative; overflow: hidden">
<svg aria-hidden="true" width="140" height="60" viewBox="0 0 140 60" fill="none" style="position: absolute; right: 8px; top: 10px"><path class="spark" d="M2 50 C20 46, 30 30, 46 34 S70 12, 88 20 S118 8, 138 4" stroke="#ffd60a" stroke-width="2.4" stroke-linecap="round"></path></svg>
<div style="font-size: 11px; color: #a1a1a6">Held in escrow</div>
<div style="font-size: 30px; font-weight: 700; letter-spacing: -0.04em; margin-top: 4px">₦515,000</div>
<div style="margin-top: 12px; height: 5px; border-radius: 9px; background: rgba(255,255,255,0.12); overflow: hidden"><div class="mile" style="height: 100%; background: #ffd60a"></div></div>
</div>
<div style="margin: 12px 14px 0; display: flex; gap: 8px"><div style="flex: 1; height: 42px; border-radius: 14px; background: #ffd60a; display: flex; align-items: center; justify-content: center; font-size: 13px; font-weight: 600; color: #000">+ New deal</div><div style="flex: 1; height: 42px; border-radius: 14px; background: #fff; display: flex; align-items: center; justify-content: center; font-size: 13px; font-weight: 600">Track</div></div>
<div style="margin: 14px 14px 0; background: #fff; border-radius: 18px; overflow: hidden">
<div style="display: flex; align-items: center; gap: 10px; padding: 12px; border-bottom: 1px solid #f0f0f2"><div style="width: 34px; height: 34px; border-radius: 10px; background: #000; display: flex; align-items: center; justify-content: center"><svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#ffd60a" stroke-width="1.8"><rect x="7" y="2" width="10" height="20" rx="2"></rect></svg></div><div style="flex: 1"><div style="font-size: 13px; font-weight: 600">iPhone 15 Pro</div><div style="font-size: 11px; color: #6e6e73">₦250,000</div></div><div id="lp-hero-chip" style="${heroChipStyle(0)}"><span class="blink" style="width: 5px; height: 5px; border-radius: 50%; background: currentColor"></span><span id="lp-hero-status">Paid</span></div></div>
<div style="padding: 12px; border-bottom: 1px solid #f0f0f2"><div style="display: flex; align-items: center; gap: 10px"><div style="width: 34px; height: 34px; border-radius: 10px; background: #f5f5f7; display: flex; align-items: center; justify-content: center"><svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#1d1d1f" stroke-width="1.8"><path d="M16 18l6-6-6-6M8 6l-6 6 6 6"></path></svg></div><div style="flex: 1"><div style="font-size: 13px; font-weight: 600">Website build</div><div style="font-size: 11px; color: #6e6e73">Milestone 2 of 3</div></div><div style="font-size: 13px; font-weight: 600">₦180k</div></div><div style="margin: 10px 0 0 44px; height: 4px; border-radius: 9px; background: #f0f0f2; overflow: hidden"><div class="mile" style="height: 100%; background: #000; animation-duration: 5s"></div></div></div>
<div style="display: flex; align-items: center; gap: 10px; padding: 12px"><div style="width: 34px; height: 34px; border-radius: 10px; background: #f5f5f7; display: flex; align-items: center; justify-content: center"><svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#1d1d1f" stroke-width="1.8"><circle cx="12" cy="12" r="8"></circle><path d="M9 9h6M9 15h6M12 6v12"></path></svg></div><div style="flex: 1"><div style="font-size: 13px; font-weight: 600">500 USDT</div><div style="font-size: 11px; color: #6e6e73">P2P trade · Locked</div></div><div style="font-size: 13px; font-weight: 600">₦85k</div></div>
</div>
</div>
</div>

<div class="show-sm float" style="display: none; position: absolute; z-index: 3; left: 2px; top: 150px; align-items: center; gap: 6px; background: rgba(29,29,31,0.92); border: 1px solid rgba(255,255,255,0.12); border-radius: 14px; padding: 8px 12px; font-size: 12px; font-weight: 600; box-shadow: 0 14px 30px rgba(0,0,0,0.5)"><span style="color: #ffd60a">✓</span>Verified seller</div>
<div class="show-sm float2" style="display: none; position: absolute; z-index: 3; right: 2px; top: 420px; align-items: center; gap: 6px; background: #ffd60a; color: #000; border-radius: 14px; padding: 8px 12px; font-size: 12px; font-weight: 700; box-shadow: 0 14px 30px rgba(255,214,10,0.3)">${naira(DEMO_AMOUNT + DEMO_FEE)} locked</div>

<div class="float hide-sm" style="position: absolute; z-index: 3; left: 4%; top: 120px; width: 230px; background: rgba(29,29,31,0.88); backdrop-filter: blur(16px); border: 1px solid rgba(255,255,255,0.1); border-radius: 22px; padding: 18px; text-align: left; box-shadow: 0 30px 70px rgba(0,0,0,0.5)">
<div style="display: flex; align-items: center; gap: 10px"><div style="width: 40px; height: 40px; border-radius: 50%; background: #ffd60a; color: #000; font-weight: 700; display: flex; align-items: center; justify-content: center">CO</div><div><div style="font-size: 15px; font-weight: 600">Chidi O.</div><div style="font-size: 12px; color: #ffd60a">✓ ID verified seller</div></div></div>
</div>
<div class="float2 hide-sm" style="position: absolute; z-index: 3; left: 9%; top: 380px; width: 220px; background: rgba(29,29,31,0.88); backdrop-filter: blur(16px); border: 1px solid rgba(255,255,255,0.1); border-radius: 22px; padding: 18px; text-align: left; box-shadow: 0 30px 70px rgba(0,0,0,0.5)">
<div style="font-size: 12px; color: #a1a1a6">Delivery</div>
<div style="margin-top: 10px; height: 44px; position: relative; border-bottom: 2px dashed rgba(255,255,255,0.2)"><svg class="drive" aria-hidden="true" width="56" height="36" viewBox="0 0 56 36" fill="none" stroke="#ffd60a" stroke-width="2" stroke-linejoin="round" style="position: absolute; left: 60px; bottom: 2px"><path d="M2 8h30v18H2zM32 14h12l8 8v4H32z"></path><circle cx="12" cy="28" r="4" fill="#1d1d1f"></circle><circle cx="42" cy="28" r="4" fill="#1d1d1f"></circle></svg></div>
<div style="font-size: 14px; font-weight: 600; margin-top: 10px">Out for delivery · Uyo</div>
</div>
<div class="float3 hide-sm" style="position: absolute; z-index: 3; right: 4%; top: 150px; width: 230px; background: rgba(29,29,31,0.88); backdrop-filter: blur(16px); border: 1px solid rgba(255,255,255,0.1); border-radius: 22px; padding: 18px; text-align: left; box-shadow: 0 30px 70px rgba(0,0,0,0.5)">
<div style="display: flex; align-items: center; gap: 8px; font-size: 12px; color: #a1a1a6"><svg class="shackle" aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#ffd60a" stroke-width="2.2" stroke-linecap="round"><path d="M8 11V7a4 4 0 0 1 8 0v4"></path></svg>Funds locked</div>
<div style="font-size: 26px; font-weight: 700; letter-spacing: -0.03em; margin-top: 4px">${naira(DEMO_AMOUNT + DEMO_FEE)}</div>
<div style="font-size: 12px; color: #ffd60a; margin-top: 6px">Released only on your OK</div>
</div>
<div class="float hide-sm" style="position: absolute; z-index: 3; right: 8%; top: 400px; width: 210px; background: #ffd60a; color: #000; border-radius: 22px; padding: 18px; text-align: left; box-shadow: 0 30px 70px rgba(255,214,10,0.25)">
<div style="font-size: 12px; font-weight: 600; opacity: .7">Payment released</div>
<div style="font-size: 20px; font-weight: 700; margin-top: 4px">Deal complete ✓</div>
</div>
<div aria-hidden="true" style="position: absolute; left: 0; right: 0; bottom: 0; height: 140px; background: linear-gradient(180deg, rgba(0,0,0,0) 0%, #000 100%); z-index: 4"></div>
</div>

<div class="in d4" style="position: relative; z-index: 5; max-width: 640px; margin: 0 auto; padding: 0 12px">
<div style="display: flex; align-items: center; gap: 10px">
<div style="flex: none; width: 52px; height: 52px; border-radius: 50%; background: #1d1d1f; border: 1px solid rgba(255,255,255,0.14); display: flex; align-items: center; justify-content: center"><svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"></circle><path d="M4 21a8 8 0 0 1 16 0"></path></svg></div>
<div style="flex: 1; position: relative; height: 2px; background-image: linear-gradient(90deg, rgba(255,255,255,0.25) 50%, transparent 50%); background-size: 10px 2px"><span class="coinrun" style="position: absolute; top: -7px; width: 16px; height: 16px; border-radius: 50%; background: #ffd60a; box-shadow: 0 0 16px 3px rgba(255,214,10,0.6)"></span></div>
<div class="glow" style="flex: none; width: 68px; height: 68px; border-radius: 50%; background: radial-gradient(circle at 50% 30%, #2a2a2c, #111 70%); border: 2px solid #ffd60a; display: flex; align-items: center; justify-content: center"><svg aria-hidden="true" width="30" height="30" viewBox="0 0 64 64" fill="none" stroke="#ffd60a" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><g class="shackle"><path d="M20 30V20a12 12 0 0 1 24 0v10"></path></g><rect x="12" y="30" width="40" height="26" rx="6"></rect></svg></div>
<div style="flex: 1; position: relative; height: 2px; background-image: linear-gradient(90deg, rgba(255,255,255,0.25) 50%, transparent 50%); background-size: 10px 2px"><span class="coinrun c2" style="position: absolute; top: -7px; width: 16px; height: 16px; border-radius: 50%; background: #ffd60a; box-shadow: 0 0 16px 3px rgba(255,214,10,0.6)"></span></div>
<div style="flex: none; width: 52px; height: 52px; border-radius: 50%; background: #ffd60a; display: flex; align-items: center; justify-content: center"><svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9l1-5h16l1 5M4 9v11h16V9M9 20v-6h6v6"></path></svg></div>
</div>
<div style="margin-top: 12px; display: flex; justify-content: space-between; font-size: 13px; color: #a1a1a6"><span style="width: 76px; text-align: left">You pay</span><span style="color: #ffd60a; font-weight: 600">Escrow holds it</span><span style="width: 76px; text-align: right">Seller paid</span></div>
</div>

<div style="position: relative; z-index: 5; max-width: 1200px; margin: 0 auto; padding: 40px 0 80px">
<p style="margin: 0 0 22px; font-size: 14px; color: #6e6e73">Pay and get paid the way you already do</p>
<div style="overflow: hidden; -webkit-mask-image: linear-gradient(90deg, transparent, #000 15%, #000 85%, transparent); mask-image: linear-gradient(90deg, transparent, #000 15%, #000 85%, transparent)">
<div class="marquee" style="display: flex; gap: 14px; width: max-content">${marquee}</div>
</div>
</div>
</section>

<section style="background: #fff; color: #1d1d1f; padding: 160px 24px">
<div style="max-width: 1120px; margin: 0 auto">
<div class="reveal" style="text-align: center; max-width: 800px; margin: 0 auto">
<p style="margin: 0 0 14px; font-weight: 600; font-size: 17px; color: #6e6e73">Why escrow</p>
<h2 style="margin: 0; font-size: clamp(36px, 5vw, 64px); line-height: 1.05; letter-spacing: -0.04em; font-weight: 700">"Send the money first" shouldn't be a gamble.</h2>
<p style="margin: 24px auto 0; max-width: 640px; font-size: 21px; line-height: 1.5; color: #6e6e73">Online deals between strangers go wrong when one side has to trust the other. Escrow removes that leap of faith.</p>
</div>
<div style="margin-top: 72px; display: grid; grid-template-columns: repeat(auto-fit, minmax(min(320px, 100%), 1fr)); gap: 24px">
<div class="card reveal" style="background: #f5f5f7; border-radius: 32px; padding: 44px">
<div style="display: flex; align-items: center; gap: 14px"><div style="width: 52px; height: 52px; border-radius: 16px; background: #e8e8ed; display: flex; align-items: center; justify-content: center"><svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#6e6e73" stroke-width="1.8" stroke-linecap="round"><path d="M5 12h14M13 6l6 6-6 6"></path></svg></div><h3 style="margin: 0; font-size: 26px; letter-spacing: -0.02em">Paying directly</h3></div>
<div style="margin-top: 30px; display: flex; flex-direction: column; gap: 18px; font-size: 17px; line-height: 1.45">
<div style="display: flex; gap: 14px"><span style="flex: none; width: 26px; height: 26px; border-radius: 50%; background: #e8e8ed; color: #6e6e73; display: flex; align-items: center; justify-content: center; font-size: 13px">✕</span><span>Seller disappears after the transfer</span></div>
<div style="display: flex; gap: 14px"><span style="flex: none; width: 26px; height: 26px; border-radius: 50%; background: #e8e8ed; color: #6e6e73; display: flex; align-items: center; justify-content: center; font-size: 13px">✕</span><span>Item arrives fake, used or broken</span></div>
<div style="display: flex; gap: 14px"><span style="flex: none; width: 26px; height: 26px; border-radius: 50%; background: #e8e8ed; color: #6e6e73; display: flex; align-items: center; justify-content: center; font-size: 13px">✕</span><span>No one to step in when things go wrong</span></div>
<div style="display: flex; gap: 14px"><span style="flex: none; width: 26px; height: 26px; border-radius: 50%; background: #e8e8ed; color: #6e6e73; display: flex; align-items: center; justify-content: center; font-size: 13px">✕</span><span>Sellers fear buyers who never pay</span></div>
</div>
</div>
<div class="card reveal" style="background: #000; color: #fff; border-radius: 32px; padding: 44px; box-shadow: 0 40px 90px rgba(0,0,0,0.2)">
<div style="display: flex; align-items: center; gap: 14px"><div style="width: 52px; height: 52px; border-radius: 16px; background: #ffd60a; display: flex; align-items: center; justify-content: center"><svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="11" width="16" height="10" rx="2"></rect><path d="M8 11V7a4 4 0 0 1 8 0v4"></path></svg></div><h3 style="margin: 0; font-size: 26px; letter-spacing: -0.02em">Paying with Escrow</h3></div>
<div style="margin-top: 30px; display: flex; flex-direction: column; gap: 18px; font-size: 17px; line-height: 1.45">
<div style="display: flex; gap: 14px"><span style="flex: none; width: 26px; height: 26px; border-radius: 50%; background: #ffd60a; color: #000; display: flex; align-items: center; justify-content: center; font-size: 13px; font-weight: 700">✓</span><span>Money is held safely until delivery</span></div>
<div style="display: flex; gap: 14px"><span style="flex: none; width: 26px; height: 26px; border-radius: 50%; background: #ffd60a; color: #000; display: flex; align-items: center; justify-content: center; font-size: 13px; font-weight: 700">✓</span><span>You inspect the item before anyone is paid</span></div>
<div style="display: flex; gap: 14px"><span style="flex: none; width: 26px; height: 26px; border-radius: 50%; background: #ffd60a; color: #000; display: flex; align-items: center; justify-content: center; font-size: 13px; font-weight: 700">✓</span><span>A neutral team settles any dispute</span></div>
<div style="display: flex; gap: 14px"><span style="flex: none; width: 26px; height: 26px; border-radius: 50%; background: #ffd60a; color: #000; display: flex; align-items: center; justify-content: center; font-size: 13px; font-weight: 700">✓</span><span>Sellers know the money is already there</span></div>
</div>
</div>
</div>
</div>
</section>

<section id="how" style="background: #f5f5f7; color: #1d1d1f; padding: 160px 24px">
<div style="max-width: 1120px; margin: 0 auto">
<div class="reveal" style="text-align: center; max-width: 760px; margin: 0 auto">
<p style="margin: 0 0 14px; font-weight: 600; font-size: 17px; color: #6e6e73">How it works</p>
<h2 style="margin: 0; font-size: clamp(36px, 5vw, 64px); line-height: 1.05; letter-spacing: -0.04em; font-weight: 700">Five steps. Zero guesswork.</h2>
</div>
<div class="reveal" style="margin-top: 72px; display: grid; grid-template-columns: repeat(auto-fit, minmax(min(320px, 100%), 1fr)); gap: 24px; align-items: stretch">
<div style="background: #000; color: #fff; border-radius: 32px; padding: 40px; display: flex; flex-direction: column; gap: 28px; min-height: 560px; box-shadow: 0 30px 80px rgba(0,0,0,0.18); position: relative; overflow: hidden">
<div aria-hidden="true" style="position: absolute; left: 50%; top: 40%; width: 420px; height: 420px; margin: -210px 0 0 -210px; border-radius: 50%; background: radial-gradient(circle, rgba(255,214,10,0.16), rgba(255,214,10,0) 65%)"></div>
<div style="position: relative; height: 260px; display: flex; align-items: center; justify-content: center">
<div data-scene="0" style="display: flex; align-items: center; justify-content: center"><svg class="scene" role="img" aria-label="Phone sending payment" width="260" height="240" viewBox="0 0 260 240" fill="none" stroke-linecap="round" stroke-linejoin="round">
<rect x="70" y="20" width="120" height="210" rx="22" fill="#1d1d1f" stroke="#3a3a3c" stroke-width="2"></rect>
<rect x="82" y="34" width="96" height="182" rx="14" fill="#f5f5f7"></rect>
<text x="130" y="88" fill="#6e6e73" font-family="Inter" font-size="11" text-anchor="middle">You pay</text>
<text x="130" y="116" fill="#1d1d1f" font-family="Inter" font-size="24" font-weight="700" text-anchor="middle">${naira(DEMO_AMOUNT + DEMO_FEE)}</text>
<rect x="94" y="170" width="72" height="30" rx="15" fill="#ffd60a"></rect>
<text x="130" y="190" fill="#000" font-family="Inter" font-size="11" font-weight="600" text-anchor="middle">Pay now</text>
<circle class="coin" cx="220" cy="40" r="12" fill="#ffd60a"></circle>
<circle class="coin coin2" cx="230" cy="60" r="9" fill="#ffd60a"></circle>
<circle class="coin coin3" cx="214" cy="70" r="7" fill="#ffd60a"></circle>
</svg></div>
<div data-scene="1" style="display: none; align-items: center; justify-content: center"><svg class="scene" role="img" aria-label="Vault locking the funds" width="260" height="240" viewBox="0 0 260 240" fill="none" stroke-linecap="round" stroke-linejoin="round">
<rect x="40" y="30" width="180" height="180" rx="28" fill="#1d1d1f" stroke="#3a3a3c" stroke-width="2"></rect>
<circle cx="130" cy="120" r="58" stroke="#ffd60a" stroke-width="4"></circle>
<g class="ring" style="transform-origin: 130px 120px"><path d="M130 62v22M130 156v22M72 120h22M166 120h22" stroke="#ffd60a" stroke-width="4"></path></g>
<circle cx="130" cy="120" r="18" fill="#ffd60a"></circle>
<rect x="216" y="80" width="12" height="28" rx="4" fill="#3a3a3c"></rect><rect x="216" y="132" width="12" height="28" rx="4" fill="#3a3a3c"></rect>
</svg></div>
<div data-scene="2" style="display: none; align-items: center; justify-content: center"><svg class="scene" role="img" aria-label="Delivery van carrying the parcel" width="280" height="240" viewBox="0 0 280 240" fill="none" stroke-linecap="round" stroke-linejoin="round">
<path d="M10 196h260" stroke="#3a3a3c" stroke-width="2" stroke-dasharray="10 10"></path>
<g class="drive"><rect x="50" y="90" width="120" height="90" rx="10" fill="#1d1d1f" stroke="#ffd60a" stroke-width="3"></rect>
<path d="M170 116h40l26 30v34h-66z" fill="#1d1d1f" stroke="#ffd60a" stroke-width="3"></path>
<path d="M182 126h24l16 20h-40z" fill="#2c2c2e"></path>
<rect x="84" y="114" width="52" height="42" rx="4" fill="#ffd60a"></rect><path d="M84 128h52M110 114v14" stroke="#000" stroke-width="2"></path>
<circle cx="88" cy="184" r="15" fill="#000" stroke="#a1a1a6" stroke-width="3"></circle><circle cx="206" cy="184" r="15" fill="#000" stroke="#a1a1a6" stroke-width="3"></circle></g>
</svg></div>
<div data-scene="3" style="display: none; align-items: center; justify-content: center"><svg class="scene" role="img" aria-label="Opened parcel with a check mark" width="260" height="240" viewBox="0 0 260 240" fill="none" stroke-linecap="round" stroke-linejoin="round">
<path d="M60 100l70-30 70 30v90l-70 30-70-30z" fill="#1d1d1f" stroke="#3a3a3c" stroke-width="2"></path>
<path d="M60 100l70 30 70-30M130 130v90" stroke="#3a3a3c" stroke-width="2"></path>
<path d="M60 100l-24-26 70-30 24 26M200 100l24-26-70-30-24 26" fill="#2c2c2e" stroke="#3a3a3c" stroke-width="2"></path>
<circle cx="190" cy="60" r="34" fill="#ffd60a"></circle><path d="M176 60l10 10 20-20" stroke="#000" stroke-width="5"></path>
</svg></div>
<div data-scene="4" style="display: none; align-items: center; justify-content: center"><svg class="scene" role="img" aria-label="Money released to the seller's wallet" width="260" height="240" viewBox="0 0 260 240" fill="none" stroke-linecap="round" stroke-linejoin="round">
<rect x="50" y="110" width="160" height="100" rx="20" fill="#ffd60a"></rect>
<path d="M50 140h160" stroke="#000" stroke-width="3" opacity=".25"></path>
<rect x="160" y="150" width="36" height="24" rx="8" fill="#000"></rect>
<circle class="coin" cx="110" cy="30" r="14" fill="#fff"></circle><circle class="coin coin2" cx="140" cy="20" r="12" fill="#fff"></circle><circle class="coin coin3" cx="160" cy="40" r="10" fill="#fff"></circle>
<text x="130" y="200" fill="#000" font-family="Inter" font-size="14" font-weight="700" text-anchor="middle">Seller paid</text>
</svg></div>
</div>
<div style="position: relative">
<div id="lp-step-no" style="font-size: 14px; color: #a1a1a6">Step 1 of 5</div>
<div id="lp-step-title" style="margin-top: 10px; font-size: clamp(30px, 3.2vw, 44px); font-weight: 700; letter-spacing: -0.035em; line-height: 1.05; color: #ffffff">Buyer pays</div>
<p id="lp-step-body" style="margin: 14px 0 0; font-size: 18px; line-height: 1.5; color: #a1a1a6; max-width: 400px">Money goes into escrow, not straight to the seller.</p>
</div>
<div style="position: relative; margin-top: auto">
<div style="height: 6px; background: rgba(255,255,255,0.12); border-radius: 999px; overflow: hidden"><div id="lp-progress" style="height: 100%; width: 20%; background: #ffd60a; border-radius: 999px; transition: width .9s cubic-bezier(.22,1,.36,1); box-shadow: 0 0 16px rgba(255,214,10,0.6)"></div></div>
</div>
</div>
<div style="display: flex; flex-direction: column; gap: 10px; justify-content: center">${stepButtons}</div>
</div>
</div>
</section>

<section style="background: #000; padding: 160px 24px 120px; overflow: hidden">
<div style="max-width: 1200px; margin: 0 auto">
<div class="reveal" style="text-align: center; max-width: 780px; margin: 0 auto">
<p style="margin: 0 0 14px; font-weight: 600; font-size: 17px; color: #ffd60a">The app</p>
<h2 style="margin: 0; font-size: clamp(36px, 5vw, 64px); line-height: 1.05; letter-spacing: -0.04em; font-weight: 700">Every deal, right in your pocket.</h2>
<p style="margin: 24px auto 0; max-width: 600px; font-size: 21px; line-height: 1.5; color: #a1a1a6">Start a deal in under a minute, chat with the other side and follow every step live.</p>
</div>
<div class="reveal" style="margin-top: 90px; display: flex; justify-content: center; align-items: flex-end; gap: 28px; flex-wrap: wrap">
<div class="hide-sm" style="width: 250px; height: 520px; border-radius: 46px; background: #1d1d1f; padding: 10px; border: 1px solid rgba(255,255,255,0.12); transform: rotate(-6deg) translateY(30px); box-shadow: 0 40px 90px rgba(0,0,0,0.6)">
<div style="height: 100%; border-radius: 37px; background: #fff; overflow: hidden; color: #1d1d1f; padding: 44px 16px 0">
<div style="font-size: 20px; font-weight: 700; letter-spacing: -0.03em">New deal</div>
<div style="margin-top: 12px; display: flex; background: #f5f5f7; border-radius: 99px; padding: 4px"><div style="flex: 1; height: 30px; border-radius: 99px; background: #000; color: #fff; font-size: 11px; font-weight: 600; display: flex; align-items: center; justify-content: center">I'm buying</div><div style="flex: 1; height: 30px; font-size: 11px; color: #6e6e73; display: flex; align-items: center; justify-content: center">I'm selling</div></div>
<div style="margin-top: 14px; font-size: 10px; color: #6e6e73">What's it for?</div><div style="margin-top: 4px; height: 36px; border: 1px solid #d2d2d7; border-radius: 10px; padding: 0 10px; display: flex; align-items: center; font-size: 12px">iPhone 15 Pro, 256GB</div>
<div style="margin-top: 10px; font-size: 10px; color: #6e6e73">Amount</div><div style="margin-top: 4px; height: 44px; border: 1px solid #000; border-radius: 10px; padding: 0 10px; display: flex; align-items: center; font-size: 20px; font-weight: 700; box-shadow: 0 0 0 3px rgba(255,214,10,.45)">₦250,000</div>
<div style="margin-top: 10px; display: flex; gap: 5px"><div style="flex: 1; height: 30px; border-radius: 8px; border: 1px solid #d2d2d7; font-size: 10px; display: flex; align-items: center; justify-content: center">1d</div><div style="flex: 1; height: 30px; border-radius: 8px; background: #ffd60a; font-size: 10px; font-weight: 600; display: flex; align-items: center; justify-content: center">3d</div><div style="flex: 1; height: 30px; border-radius: 8px; border: 1px solid #d2d2d7; font-size: 10px; display: flex; align-items: center; justify-content: center">7d</div></div>
<div style="margin-top: 70px; height: 44px; border-radius: 99px; background: #000; color: #fff; font-size: 12px; font-weight: 600; display: flex; align-items: center; justify-content: center">Pay into escrow</div>
</div>
</div>
<div class="float" style="width: 280px; height: 580px; border-radius: 50px; background: #1d1d1f; padding: 11px; border: 1px solid rgba(255,255,255,0.14); box-shadow: 0 0 120px rgba(255,214,10,0.2), 0 40px 90px rgba(0,0,0,0.6); position: relative; z-index: 2">
<div style="height: 100%; border-radius: 40px; background: #000; overflow: hidden; display: flex; flex-direction: column; align-items: center; padding-top: 90px">
<div style="width: 130px; height: 130px; border-radius: 50%; border: 3px solid #ffd60a; display: flex; align-items: center; justify-content: center; box-shadow: 0 0 60px rgba(255,214,10,0.35)"><svg aria-hidden="true" width="54" height="54" viewBox="0 0 64 64" fill="none" stroke="#ffd60a" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><g class="shackle"><path d="M20 30V20a12 12 0 0 1 24 0v10"></path></g><rect x="12" y="30" width="40" height="26" rx="6"></rect><path d="M25 43l5 5 9-10"></path></svg></div>
<div style="margin-top: 30px; font-size: 11px; letter-spacing: .14em; color: #ffd60a; font-weight: 600">FUNDS SECURED</div>
<div style="margin-top: 8px; font-size: 32px; font-weight: 700; letter-spacing: -0.04em">${naira(DEMO_AMOUNT + DEMO_FEE)}</div>
<div style="margin: 10px 24px 0; text-align: center; font-size: 12px; line-height: 1.5; color: #a1a1a6">Locked until you confirm the iPhone has arrived.</div>
<div style="margin-top: auto; margin-bottom: 30px; width: 220px; height: 46px; border-radius: 99px; background: #ffd60a; color: #000; font-size: 13px; font-weight: 600; display: flex; align-items: center; justify-content: center">Track this deal</div>
</div>
</div>
<div class="hide-sm" style="width: 250px; height: 520px; border-radius: 46px; background: #1d1d1f; padding: 10px; border: 1px solid rgba(255,255,255,0.12); transform: rotate(6deg) translateY(30px); box-shadow: 0 40px 90px rgba(0,0,0,0.6)">
<div style="height: 100%; border-radius: 37px; background: #fff; overflow: hidden; color: #1d1d1f; padding: 44px 16px 0">
<div style="font-size: 11px; color: #6e6e73">iPhone 15 Pro · Chidi O.</div>
<div style="font-size: 20px; font-weight: 700; letter-spacing: -0.03em; margin-top: 2px">Progress</div>
<div style="margin-top: 18px; display: flex; flex-direction: column; gap: 16px; font-size: 12px">
<div style="display: flex; gap: 10px; align-items: center"><span style="width: 22px; height: 22px; border-radius: 50%; background: #000; color: #ffd60a; font-size: 10px; display: flex; align-items: center; justify-content: center">✓</span>Paid into escrow</div>
<div style="display: flex; gap: 10px; align-items: center"><span style="width: 22px; height: 22px; border-radius: 50%; background: #000; color: #ffd60a; font-size: 10px; display: flex; align-items: center; justify-content: center">✓</span>Funds locked</div>
<div style="display: flex; gap: 10px; align-items: center"><span style="width: 22px; height: 22px; border-radius: 50%; background: #000; color: #ffd60a; font-size: 10px; display: flex; align-items: center; justify-content: center">✓</span>Seller shipped</div>
<div style="display: flex; gap: 10px; align-items: center; font-weight: 600"><span class="blink" style="width: 22px; height: 22px; border-radius: 50%; background: #ffd60a; font-size: 10px; display: flex; align-items: center; justify-content: center">4</span>Confirm delivery</div>
<div style="display: flex; gap: 10px; align-items: center; color: #6e6e73"><span style="width: 22px; height: 22px; border-radius: 50%; background: #f5f5f7; font-size: 10px; display: flex; align-items: center; justify-content: center">5</span>Payment released</div>
</div>
<div style="margin-top: 60px; height: 44px; border-radius: 99px; background: #ffd60a; font-size: 11px; font-weight: 600; display: flex; align-items: center; justify-content: center">I received it, release</div>
</div>
</div>
</div>
<div style="margin-top: 100px; display: grid; grid-template-columns: repeat(auto-fit, minmax(min(220px, 100%), 1fr)); gap: 32px; text-align: left">
<div class="reveal"><svg aria-hidden="true" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#ffd60a" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12h4l3 8 4-16 3 8h4"></path></svg><h3 style="margin: 14px 0 6px; font-size: 19px">Live tracking</h3><p style="margin: 0; font-size: 16px; line-height: 1.5; color: #a1a1a6">See where every deal stands, from payment to payout.</p></div>
<div class="reveal"><svg aria-hidden="true" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#ffd60a" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a8 8 0 0 1-11.8 7L3 21l2-5.2A8 8 0 1 1 21 12z"></path></svg><h3 style="margin: 14px 0 6px; font-size: 19px">Built-in chat</h3><p style="margin: 0; font-size: 16px; line-height: 1.5; color: #a1a1a6">Agree on details in one place. Messages double as evidence.</p></div>
<div class="reveal"><svg aria-hidden="true" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#ffd60a" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"></path><path d="M10 21a2 2 0 0 0 4 0"></path></svg><h3 style="margin: 14px 0 6px; font-size: 19px">Instant alerts</h3><p style="margin: 0; font-size: 16px; line-height: 1.5; color: #a1a1a6">SMS, email and push the moment anything changes.</p></div>
<div class="reveal"><svg aria-hidden="true" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#ffd60a" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1"></path><path d="M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1"></path></svg><h3 style="margin: 14px 0 6px; font-size: 19px">Share a pay link</h3><p style="margin: 0; font-size: 16px; line-height: 1.5; color: #a1a1a6">Sellers drop one link in WhatsApp or Instagram DMs.</p></div>
</div>
</div>
</section>

<section id="usecases" style="background: #fff; color: #1d1d1f; padding: 160px 24px">
<div style="max-width: 1200px; margin: 0 auto">
<div class="reveal" style="display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-end; gap: 24px">
<div style="max-width: 680px"><p style="margin: 0 0 14px; font-weight: 600; font-size: 17px; color: #6e6e73">Use cases</p><h2 style="margin: 0; font-size: clamp(36px, 5vw, 64px); line-height: 1.05; letter-spacing: -0.04em; font-weight: 700">If money changes hands, we've got it.</h2></div>
<a href="/register" style="font-size: 17px; color: #1d1d1f; text-decoration: none; font-weight: 500">Start any deal ›</a>
</div>
<div style="margin-top: 64px; display: grid; grid-template-columns: repeat(auto-fit, minmax(min(330px, 100%), 1fr)); gap: 20px">
<div class="card reveal" style="border-radius: 28px; overflow: hidden; background: #f5f5f7">
<div style="height: 240px; background: linear-gradient(160deg, #1d1d1f 0%, #000 100%); display: flex; align-items: center; justify-content: center; overflow: hidden">
<svg class="zoom" role="img" aria-label="Illustration of a smartphone and earbuds" width="240" height="200" viewBox="0 0 240 200" fill="none">
<rect x="70" y="14" width="96" height="180" rx="18" fill="#2c2c2e" stroke="#48484a" stroke-width="2"></rect>
<rect x="78" y="22" width="80" height="164" rx="12" fill="url(#gph)"></rect>
<rect x="100" y="28" width="36" height="10" rx="5" fill="#000"></rect>
<rect x="86" y="30" width="22" height="22" rx="6" fill="#3a3a3c" transform="translate(64 -6)"></rect>
<defs><linearGradient id="gph" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffd60a"></stop><stop offset="1" stop-color="#f59e0b"></stop></linearGradient></defs>
<rect x="176" y="120" width="44" height="60" rx="18" fill="#f5f5f7"></rect><circle cx="190" cy="140" r="7" fill="#d2d2d7"></circle><circle cx="206" cy="140" r="7" fill="#d2d2d7"></circle>
</svg>
</div>
<div style="padding: 28px"><h3 style="margin: 0; font-size: 22px; letter-spacing: -0.02em">Gadgets and phones</h3><p style="margin: 8px 0 0; font-size: 16px; line-height: 1.5; color: #6e6e73">Buy from Instagram and WhatsApp sellers. Test the device before they're paid.</p></div>
</div>
<div class="card reveal" style="border-radius: 28px; overflow: hidden; background: #f5f5f7">
<div style="height: 240px; background: #ffd60a; display: flex; align-items: center; justify-content: center; overflow: hidden">
<svg class="zoom" role="img" aria-label="Illustration of a code editor window" width="260" height="190" viewBox="0 0 260 190" fill="none">
<rect x="20" y="16" width="220" height="158" rx="14" fill="#000"></rect>
<circle cx="40" cy="34" r="5" fill="#48484a"></circle><circle cx="56" cy="34" r="5" fill="#48484a"></circle><circle cx="72" cy="34" r="5" fill="#48484a"></circle>
<rect x="40" y="62" width="70" height="8" rx="4" fill="#ffd60a"></rect><rect x="118" y="62" width="60" height="8" rx="4" fill="#48484a"></rect>
<rect x="56" y="82" width="110" height="8" rx="4" fill="#6e6e73"></rect><rect x="56" y="102" width="80" height="8" rx="4" fill="#48484a"></rect><rect x="144" y="102" width="50" height="8" rx="4" fill="#ffd60a"></rect>
<rect x="40" y="122" width="56" height="8" rx="4" fill="#6e6e73"></rect>
<rect x="150" y="132" width="76" height="28" rx="14" fill="#ffd60a"></rect><text x="188" y="150" fill="#000" font-family="Inter" font-size="11" font-weight="700" text-anchor="middle">2 of 3 ✓</text>
</svg>
</div>
<div style="padding: 28px"><h3 style="margin: 0; font-size: 22px; letter-spacing: -0.02em">Freelance and agency work</h3><p style="margin: 8px 0 0; font-size: 16px; line-height: 1.5; color: #6e6e73">Pay per milestone. Developers and designers start knowing the budget is real.</p></div>
</div>
<div class="card reveal" style="border-radius: 28px; overflow: hidden; background: #f5f5f7">
<div style="height: 240px; background: linear-gradient(160deg, #e8e8ed 0%, #f5f5f7 100%); display: flex; align-items: center; justify-content: center; overflow: hidden">
<svg class="zoom" role="img" aria-label="Illustration of a car" width="280" height="160" viewBox="0 0 280 160" fill="none">
<ellipse cx="140" cy="136" rx="120" ry="8" fill="#d2d2d7"></ellipse>
<path d="M30 112c0-14 8-22 22-24l34-6 30-28c6-5 12-8 20-8h46c10 0 18 4 24 12l22 26 22 4c12 2 20 10 20 22v14H30z" fill="#000"></path>
<path d="M120 60h26v26h-56zM154 60h22c6 0 10 2 14 6l18 20h-54z" fill="#3a3a3c"></path>
<rect x="232" y="100" width="18" height="8" rx="3" fill="#ffd60a"></rect>
<circle cx="80" cy="126" r="20" fill="#1d1d1f" stroke="#f5f5f7" stroke-width="4"></circle><circle cx="80" cy="126" r="8" fill="#6e6e73"></circle>
<circle cx="208" cy="126" r="20" fill="#1d1d1f" stroke="#f5f5f7" stroke-width="4"></circle><circle cx="208" cy="126" r="8" fill="#6e6e73"></circle>
</svg>
</div>
<div style="padding: 28px"><h3 style="margin: 0; font-size: 22px; letter-spacing: -0.02em">Cars and big purchases</h3><p style="margin: 8px 0 0; font-size: 16px; line-height: 1.5; color: #6e6e73">Hold the full amount while papers are checked and the car is handed over.</p></div>
</div>
<div class="card reveal" style="border-radius: 28px; overflow: hidden; background: #f5f5f7">
<div style="height: 240px; background: #000; display: flex; align-items: center; justify-content: center; overflow: hidden">
<svg class="zoom" role="img" aria-label="Illustration of stacked crypto coins" width="240" height="190" viewBox="0 0 240 190" fill="none">
<ellipse cx="96" cy="150" rx="56" ry="16" fill="#b38f00"></ellipse><rect x="40" y="120" width="112" height="30" fill="#b38f00"></rect><ellipse cx="96" cy="120" rx="56" ry="16" fill="#ffd60a"></ellipse>
<ellipse cx="96" cy="108" rx="56" ry="16" fill="#b38f00"></ellipse><rect x="40" y="88" width="112" height="20" fill="#b38f00"></rect><ellipse cx="96" cy="88" rx="56" ry="16" fill="#ffd60a"></ellipse>
<circle cx="170" cy="70" r="44" fill="#ffd60a" stroke="#000" stroke-width="3"></circle><circle cx="170" cy="70" r="32" stroke="#000" stroke-width="2" opacity=".3"></circle>
<path d="M156 56h28M170 56v32M158 68c0 4 6 6 12 6s12-2 12-6" stroke="#000" stroke-width="4" stroke-linecap="round"></path>
</svg>
</div>
<div style="padding: 28px"><h3 style="margin: 0; font-size: 22px; letter-spacing: -0.02em">P2P crypto trades</h3><p style="margin: 8px 0 0; font-size: 16px; line-height: 1.5; color: #6e6e73">Lock the naira or the USDT until both sides confirm. No more chargeback fear.</p></div>
</div>
<div class="card reveal" style="border-radius: 28px; overflow: hidden; background: #f5f5f7">
<div style="height: 240px; background: linear-gradient(160deg, #1d1d1f 0%, #000 100%); display: flex; align-items: center; justify-content: center; overflow: hidden">
<svg class="zoom" role="img" aria-label="Illustration of a shopping bag" width="220" height="200" viewBox="0 0 220 200" fill="none" stroke-linecap="round">
<path d="M50 70h120l12 116H38z" fill="#ffd60a"></path>
<path d="M80 86V60a30 30 0 0 1 60 0v26" stroke="#f5f5f7" stroke-width="6"></path>
<circle cx="80" cy="90" r="5" fill="#000"></circle><circle cx="140" cy="90" r="5" fill="#000"></circle>
<rect x="84" y="130" width="52" height="24" rx="12" fill="#000"></rect><text x="110" y="146" fill="#ffd60a" font-family="Inter" font-size="11" font-weight="700" text-anchor="middle">SAFE</text>
</svg>
</div>
<div style="padding: 28px"><h3 style="margin: 0; font-size: 22px; letter-spacing: -0.02em">Online shopping</h3><p style="margin: 8px 0 0; font-size: 16px; line-height: 1.5; color: #6e6e73">Shop from small vendors with the same confidence as a big store.</p></div>
</div>
<div class="card reveal" style="border-radius: 28px; overflow: hidden; background: #f5f5f7">
<div style="height: 240px; background: #ffd60a; display: flex; align-items: center; justify-content: center; overflow: hidden">
<svg class="zoom" role="img" aria-label="Illustration of a house and key" width="240" height="190" viewBox="0 0 240 190" fill="none" stroke-linecap="round" stroke-linejoin="round">
<path d="M30 92l70-56 70 56v80H30z" fill="#000"></path>
<rect x="84" y="118" width="32" height="54" rx="4" fill="#ffd60a"></rect>
<rect x="44" y="104" width="26" height="24" rx="3" fill="#3a3a3c"></rect><rect x="130" y="104" width="26" height="24" rx="3" fill="#3a3a3c"></rect>
<circle cx="186" cy="132" r="20" stroke="#000" stroke-width="7" fill="none"></circle><path d="M200 146l26 26M214 160l-8 8M222 168l-6 6" stroke="#000" stroke-width="7"></path>
</svg>
</div>
<div style="padding: 28px"><h3 style="margin: 0; font-size: 22px; letter-spacing: -0.02em">Rent and property deposits</h3><p style="margin: 8px 0 0; font-size: 16px; line-height: 1.5; color: #6e6e73">Pay the deposit, inspect the apartment, then release. No ghost agents.</p></div>
</div>
</div>
</div>
</section>

<section id="security" style="background: #0a0a0a; padding: 160px 24px">
<div style="max-width: 1200px; margin: 0 auto">
<div style="display: flex; flex-wrap: wrap; gap: 64px; align-items: center">
<div class="reveal" style="flex: 1 1 420px">
<p style="margin: 0 0 14px; font-weight: 600; font-size: 17px; color: #ffd60a">Security</p>
<h2 style="margin: 0; font-size: clamp(36px, 5vw, 64px); line-height: 1.05; letter-spacing: -0.04em; font-weight: 700">Your money never sits with a stranger.</h2>
<p style="margin: 24px 0 0; font-size: 21px; line-height: 1.5; color: #a1a1a6">Every payment is held in a separate account until both sides are satisfied. Here is exactly how we protect it.</p>
</div>
<div class="reveal" style="flex: 1 1 420px; min-width: 0; display: flex; justify-content: center">
<div style="position: relative; width: min(380px, 100%); aspect-ratio: 1 / 1; max-width: 100%; overflow: hidden">
<div class="ring" aria-hidden="true" style="position: absolute; inset: 0; border-radius: 50%; border: 1px dashed rgba(255,214,10,0.35)"></div>
<div class="ring2" aria-hidden="true" style="position: absolute; inset: 40px; border-radius: 50%; border: 2px solid rgba(255,255,255,0.06); border-top-color: #ffd60a"></div>
<div class="glow" style="position: absolute; inset: 80px; border-radius: 50%; background: radial-gradient(circle at 50% 30%, #2a2a2c, #111 70%); border: 1px solid rgba(255,255,255,0.1); display: flex; align-items: center; justify-content: center">
<svg role="img" aria-label="Locked padlock" width="96" height="96" viewBox="0 0 64 64" fill="none" stroke="#ffd60a" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><g class="shackle"><path d="M20 30V20a12 12 0 0 1 24 0v10"></path></g><rect x="12" y="30" width="40" height="26" rx="6" fill="rgba(255,214,10,0.08)"></rect><circle cx="32" cy="41" r="3"></circle><path d="M32 44v5"></path></svg>
</div>
</div>
</div>
</div>
<div style="margin-top: 80px; display: grid; grid-template-columns: repeat(auto-fit, minmax(min(260px, 100%), 1fr)); gap: 20px">
<div class="card reveal" style="background: linear-gradient(180deg, #242426 0%, #1d1d1f 100%); border: 1px solid rgba(255,255,255,0.08); border-radius: 28px; padding: 36px; display: flex; flex-direction: column; gap: 16px">
<svg aria-hidden="true" width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="#ffd60a" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10h18M5 10v8M19 10v8M9 10v8M15 10v8M3 20h18M12 3l9 5H3z"></path></svg>
<h3 style="margin: 0; font-size: 22px; letter-spacing: -0.02em">Funds held separately</h3>
<p style="margin: 0; font-size: 16px; line-height: 1.5; color: #a1a1a6">Payments sit in a dedicated escrow account, apart from our own money.</p>
</div>
<div class="card reveal" style="background: linear-gradient(180deg, #242426 0%, #1d1d1f 100%); border: 1px solid rgba(255,255,255,0.08); border-radius: 28px; padding: 36px; display: flex; flex-direction: column; gap: 16px">
<svg aria-hidden="true" width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="#ffd60a" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"></circle><path d="M4 21a8 8 0 0 1 16 0"></path></svg>
<h3 style="margin: 0; font-size: 22px; letter-spacing: -0.02em">Everyone is verified</h3>
<p style="margin: 0; font-size: 16px; line-height: 1.5; color: #a1a1a6">Buyers and sellers confirm their identity before any money moves.</p>
</div>
<div class="card reveal" style="background: linear-gradient(180deg, #242426 0%, #1d1d1f 100%); border: 1px solid rgba(255,255,255,0.08); border-radius: 28px; padding: 36px; display: flex; flex-direction: column; gap: 16px">
<svg aria-hidden="true" width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="#ffd60a" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"></path><path d="M9 12l2 2 4-4"></path></svg>
<h3 style="margin: 0; font-size: 22px; letter-spacing: -0.02em">Release on your word</h3>
<p style="margin: 0; font-size: 16px; line-height: 1.5; color: #a1a1a6">Nothing is paid out until the buyer confirms, or a dispute is settled.</p>
</div>
<div class="card reveal" style="background: linear-gradient(180deg, #242426 0%, #1d1d1f 100%); border: 1px solid rgba(255,255,255,0.08); border-radius: 28px; padding: 36px; display: flex; flex-direction: column; gap: 16px">
<svg aria-hidden="true" width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="#ffd60a" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="10" rx="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path><path d="M12 15v2"></path></svg>
<h3 style="margin: 0; font-size: 22px; letter-spacing: -0.02em">Protected sign-in</h3>
<p style="margin: 0; font-size: 16px; line-height: 1.5; color: #a1a1a6">Verified email, and sign-in locks after repeated failed attempts. Only the buyer can release a payment.</p>
</div>
</div>
</div>
</section>

<section style="background: #fff; color: #1d1d1f; padding: 160px 24px">
<div style="max-width: 1200px; margin: 0 auto">
<div class="reveal" style="text-align: center; max-width: 760px; margin: 0 auto">
<p style="margin: 0 0 14px; font-weight: 600; font-size: 17px; color: #6e6e73">Features</p>
<h2 style="margin: 0; font-size: clamp(36px, 5vw, 64px); line-height: 1.05; letter-spacing: -0.04em; font-weight: 700">Built for every kind of deal.</h2>
</div>
<div style="margin-top: 72px; display: grid; grid-template-columns: repeat(auto-fit, minmax(min(260px, 100%), 1fr)); gap: 20px">
<div class="card reveal" style="grid-column: 1 / -1; background: #000; color: #fff; border-radius: 32px; padding: 48px; display: flex; flex-wrap: wrap; gap: 40px; align-items: center; justify-content: space-between">
<div style="flex: 1 1 320px"><h3 style="margin: 0; font-size: clamp(28px, 3vw, 40px); letter-spacing: -0.03em">Milestone payments</h3><p style="margin: 14px 0 0; font-size: 19px; line-height: 1.5; color: #a1a1a6; max-width: 420px">Split big projects into stages. Each stage is paid out when the client approves it.</p></div>
<div style="flex: 1 1 360px; display: flex; flex-direction: column; gap: 14px">
<div style="display: flex; justify-content: space-between; font-size: 14px; color: #a1a1a6"><span>Design</span><span>Build</span><span>Launch</span></div>
<div style="height: 10px; background: rgba(255,255,255,0.1); border-radius: 999px; overflow: hidden"><div class="mile" style="height: 100%; background: #ffd60a; border-radius: 999px"></div></div>
<div style="display: flex; justify-content: space-between; font-size: 14px"><span style="color: #ffd60a">Released</span><span style="color: #ffd60a">In progress</span><span style="color: #a1a1a6">Locked</span></div>
</div>
</div>
<div class="card reveal" style="background: #f5f5f7; border-radius: 28px; padding: 36px; min-height: 230px; display: flex; flex-direction: column; gap: 14px"><svg aria-hidden="true" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#1d1d1f" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v18M5 8l-3 6h6zM19 8l-3 6h6zM5 8h14"></path></svg><h3 style="margin: 0; font-size: 22px; letter-spacing: -0.02em">Fair disputes</h3><p style="margin: 0; font-size: 16px; line-height: 1.5; color: #6e6e73">A neutral team reviews evidence from both sides.</p></div>
<div class="card reveal" style="background: #f5f5f7; border-radius: 28px; padding: 36px; min-height: 230px; display: flex; flex-direction: column; gap: 14px"><svg aria-hidden="true" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#1d1d1f" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="12" r="6"></circle><circle cx="15" cy="12" r="6"></circle></svg><h3 style="margin: 0; font-size: 22px; letter-spacing: -0.02em">Naira and crypto</h3><p style="margin: 0; font-size: 16px; line-height: 1.5; color: #6e6e73">Bank transfer, card or stablecoin.</p></div>
<div class="card reveal" style="background: #f5f5f7; border-radius: 28px; padding: 36px; min-height: 230px; display: flex; flex-direction: column; gap: 14px"><svg aria-hidden="true" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#1d1d1f" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4h16v12H8l-4 4z"></path></svg><h3 style="margin: 0; font-size: 22px; letter-spacing: -0.02em">Deal chat</h3><p style="margin: 0; font-size: 16px; line-height: 1.5; color: #6e6e73">Every agreement in writing, saved with the deal.</p></div>
<div class="card reveal" style="background: #f5f5f7; border-radius: 28px; padding: 36px; min-height: 230px; display: flex; flex-direction: column; gap: 14px"><svg aria-hidden="true" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#1d1d1f" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M16 3h5v5M21 3l-7 7M8 21H3v-5M3 21l7-7"></path></svg><h3 style="margin: 0; font-size: 22px; letter-spacing: -0.02em">Business API</h3><p style="margin: 0; font-size: 16px; line-height: 1.5; color: #6e6e73">Add escrow checkout to your own store or marketplace.</p></div>
</div>
</div>
</section>

<section id="fees" style="background: #000; padding: 160px 24px">
<div style="max-width: 1120px; margin: 0 auto; display: flex; flex-wrap: wrap; gap: 64px; align-items: center">
<div class="reveal" style="flex: 1 1 380px">
<p style="margin: 0 0 14px; font-weight: 600; font-size: 17px; color: #ffd60a">Fees</p>
<h2 style="margin: 0; font-size: clamp(36px, 5vw, 64px); line-height: 1.05; letter-spacing: -0.04em; font-weight: 700">One simple fee. Shown upfront.</h2>
<p style="margin: 24px 0 0; font-size: 21px; line-height: 1.5; color: #a1a1a6">${FEE_PCT}% of the deal amount. No signup cost, no monthly charge, no hidden fees. Agree who pays before you start.</p>
<div style="margin-top: 32px; display: flex; flex-direction: column; gap: 12px; font-size: 16px; color: #d2d2d7">
<div style="display: flex; gap: 12px; align-items: center"><span style="color: #ffd60a">✓</span>Free to sign up and create deals</div>
<div style="display: flex; gap: 12px; align-items: center"><span style="color: #ffd60a">✓</span>Full refund of the deal amount if a dispute is upheld</div>
<div style="display: flex; gap: 12px; align-items: center"><span style="color: #ffd60a">✓</span>Lower rates for businesses</div>
</div>
</div>
<div class="reveal" style="flex: 1 1 420px; background: linear-gradient(180deg, #242426 0%, #1d1d1f 100%); border: 1px solid rgba(255,255,255,0.08); border-radius: 32px; padding: 40px; box-shadow: 0 40px 100px rgba(255,214,10,0.07)">
<label for="lp-amt" style="display: block; font-size: 14px; color: #a1a1a6">Deal amount (₦)</label>
<input id="lp-amt" type="number" min="0" value="250000" style="margin-top: 10px; width: 100%; background: #000; color: #fff; border: 1px solid rgba(255,255,255,0.16); border-radius: 16px; padding: 18px 20px; font-weight: 600; font-size: 28px; font-family: var(--font-sans); letter-spacing: -0.02em">
<div style="margin-top: 24px; font-size: 14px; color: #a1a1a6">Who pays the fee?</div>
<div role="group" aria-label="Who pays the fee" style="margin-top: 10px; display: flex; gap: 8px; background: #000; padding: 6px; border-radius: 999px">${payerButtons}</div>
<div style="margin-top: 28px; display: flex; flex-direction: column; gap: 14px; font-size: 17px">
<div style="display: flex; justify-content: space-between"><span style="color: #a1a1a6">Escrow fee</span><span id="lp-fee">${naira(DEMO_FEE)}</span></div>
<div style="display: flex; justify-content: space-between"><span style="color: #a1a1a6">Buyer pays</span><span id="lp-buyer">${naira(DEMO_AMOUNT + DEMO_FEE)}</span></div>
<div style="height: 1px; background: rgba(255,255,255,0.1)"></div>
<div style="display: flex; justify-content: space-between; font-size: 22px; font-weight: 700"><span>Seller receives</span><span id="lp-seller" style="color: #ffd60a">₦250,000</span></div>
</div>
</div>
</div>
</section>

<section id="disputes" style="background: #f5f5f7; color: #1d1d1f; padding: 160px 24px">
<div style="max-width: 1120px; margin: 0 auto">
<div class="reveal" style="max-width: 760px"><p style="margin: 0 0 14px; font-weight: 600; font-size: 17px; color: #6e6e73">If something goes wrong</p><h2 style="margin: 0; font-size: clamp(36px, 5vw, 64px); line-height: 1.05; letter-spacing: -0.04em; font-weight: 700">Disputes, handled calmly.</h2></div>
<div style="margin-top: 64px; display: grid; grid-template-columns: repeat(auto-fit, minmax(min(230px, 100%), 1fr)); gap: 20px">
<div class="card reveal" style="background: #fff; border-radius: 24px; padding: 32px; box-shadow: 0 1px 2px rgba(0,0,0,0.04), 0 8px 24px rgba(0,0,0,0.05)"><div style="width: 40px; height: 40px; border-radius: 50%; background: #000; color: #ffd60a; display: flex; align-items: center; justify-content: center; font-weight: 700">1</div><h3 style="margin: 20px 0 8px; font-size: 20px">Raise a dispute</h3><p style="margin: 0; font-size: 16px; line-height: 1.5; color: #6e6e73">Either side can open one before funds are released.</p></div>
<div class="card reveal" style="background: #fff; border-radius: 24px; padding: 32px; box-shadow: 0 1px 2px rgba(0,0,0,0.04), 0 8px 24px rgba(0,0,0,0.05)"><div style="width: 40px; height: 40px; border-radius: 50%; background: #000; color: #ffd60a; display: flex; align-items: center; justify-content: center; font-weight: 700">2</div><h3 style="margin: 20px 0 8px; font-size: 20px">Funds stay frozen</h3><p style="margin: 0; font-size: 16px; line-height: 1.5; color: #6e6e73">No one can move the money while it's under review.</p></div>
<div class="card reveal" style="background: #fff; border-radius: 24px; padding: 32px; box-shadow: 0 1px 2px rgba(0,0,0,0.04), 0 8px 24px rgba(0,0,0,0.05)"><div style="width: 40px; height: 40px; border-radius: 50%; background: #000; color: #ffd60a; display: flex; align-items: center; justify-content: center; font-weight: 700">3</div><h3 style="margin: 20px 0 8px; font-size: 20px">Share your evidence</h3><p style="margin: 0; font-size: 16px; line-height: 1.5; color: #6e6e73">Photos, chats, receipts. Both sides are heard.</p></div>
<div class="card reveal" style="background: #fff; border-radius: 24px; padding: 32px; box-shadow: 0 1px 2px rgba(0,0,0,0.04), 0 8px 24px rgba(0,0,0,0.05)"><div style="width: 40px; height: 40px; border-radius: 50%; background: #ffd60a; color: #000; display: flex; align-items: center; justify-content: center; font-weight: 700">4</div><h3 style="margin: 20px 0 8px; font-size: 20px">A fair decision</h3><p style="margin: 0; font-size: 16px; line-height: 1.5; color: #6e6e73">Resolved within 2 business days. Funds go where they belong.</p></div>
</div>
</div>
</section>

<section style="background: #000; padding: 160px 24px">
<div style="max-width: 1200px; margin: 0 auto">
<div class="reveal" style="text-align: center; max-width: 760px; margin: 0 auto"><p style="margin: 0 0 14px; font-weight: 600; font-size: 17px; color: #ffd60a">Stories</p><h2 style="margin: 0; font-size: clamp(36px, 5vw, 64px); line-height: 1.05; letter-spacing: -0.04em; font-weight: 700">Deals that just worked.</h2></div>
<div style="margin-top: 72px; display: grid; grid-template-columns: repeat(auto-fit, minmax(min(300px, 100%), 1fr)); gap: 20px">${storyCards}</div>
</div>
</section>

<section style="background: #f5f5f7; color: #1d1d1f; padding: 160px 24px">
<div style="max-width: 820px; margin: 0 auto">
<h2 class="reveal" style="margin: 0 0 48px; font-size: clamp(36px, 5vw, 56px); line-height: 1.05; letter-spacing: -0.04em; font-weight: 700; text-align: center">Questions, answered.</h2>
${faqItems}
</div>
</section>

<section id="start" style="background: #000; padding: 160px 24px 0; overflow: hidden">
<div style="max-width: 1200px; margin: 0 auto; display: flex; flex-wrap: wrap; gap: 64px; align-items: flex-end">
<div class="reveal" style="flex: 1 1 460px; padding-bottom: 140px">
<h2 style="margin: 0; font-size: clamp(40px, 6vw, 80px); line-height: 1.03; letter-spacing: -0.045em; font-weight: 700">Your next deal deserves <span style="color: #ffd60a">peace of mind.</span></h2>
<p style="margin: 24px 0 0; font-size: 21px; line-height: 1.5; color: #a1a1a6; max-width: 480px">Create a free account and start your first protected deal in minutes.</p>
<div style="margin-top: 40px; display: flex; flex-wrap: wrap; gap: 14px">
<a class="btn" href="/register" style="background: #ffd60a; color: #000; text-decoration: none; font-weight: 600; font-size: 18px; padding: 0 32px; min-height: 58px; border-radius: 999px; display: inline-flex; align-items: center; box-shadow: 0 0 60px rgba(255,214,10,0.3)">Start a transaction</a>
<a href="#top" style="min-height: 58px; padding: 0 22px; border-radius: 999px; border: 1px solid rgba(255,255,255,0.2); color: #fff; text-decoration: none; display: inline-flex; align-items: center; gap: 10px; font-size: 15px; font-weight: 500"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="2" width="12" height="20" rx="3"></rect><path d="M11 18h2"></path></svg>Get the iOS app</a>
<a href="#top" style="min-height: 58px; padding: 0 22px; border-radius: 999px; border: 1px solid rgba(255,255,255,0.2); color: #fff; text-decoration: none; display: inline-flex; align-items: center; gap: 10px; font-size: 15px; font-weight: 500"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M7 10l5 5 5-5M5 21h14"></path></svg>Get the Android app</a>
</div>
</div>
<div class="reveal hide-sm" style="flex: 0 1 340px; display: flex; justify-content: center">
<div style="width: 300px; height: 480px; border-radius: 52px 52px 0 0; background: #1d1d1f; padding: 12px 12px 0; border: 1px solid rgba(255,255,255,0.14); border-bottom: 0; box-shadow: 0 0 140px rgba(255,214,10,0.2)">
<div style="height: 100%; border-radius: 42px 42px 0 0; background: #ffd60a; color: #000; padding: 70px 26px 0; display: flex; flex-direction: column; align-items: center; text-align: center">
<svg aria-hidden="true" width="70" height="70" viewBox="0 0 64 64" fill="none" stroke="#000" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="32" cy="32" r="26"></circle><path d="M20 33l8 8 16-17"></path></svg>
<div style="margin-top: 22px; font-size: 28px; font-weight: 700; letter-spacing: -0.03em">Deal complete</div>
<div style="margin-top: 8px; font-size: 14px; line-height: 1.5; opacity: .75">₦250,000 released to Chidi O. Thanks for trading safely.</div>
<div style="margin-top: 30px; width: 100%; height: 48px; border-radius: 99px; background: #000; color: #fff; font-size: 14px; font-weight: 600; display: flex; align-items: center; justify-content: center">Rate this seller</div>
</div>
</div>
</div>
</div>
</section>

<footer style="background: #0a0a0a; border-top: 1px solid rgba(255,255,255,0.08); padding: 72px 24px 40px; font-size: 14px; color: #a1a1a6">
<div style="max-width: 1200px; margin: 0 auto">
<div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(min(180px, 100%), 1fr)); gap: 40px">
<div style="display: flex; flex-direction: column; gap: 14px"><img src="/logo.png" alt="Pay When You See" style="height: 40px; width: auto; align-self: flex-start" /><span style="line-height: 1.6">Safe payments for deals between people who've never met.</span>
<div style="display: flex; gap: 10px; margin-top: 4px">
<a class="social-ic" href="https://instagram.com/paywhenyousee" target="_blank" rel="noopener noreferrer" aria-label="Pay When You See on Instagram"><svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2.16c3.2 0 3.58.01 4.85.07 3.25.15 4.77 1.69 4.92 4.92.06 1.27.07 1.65.07 4.85s-.01 3.58-.07 4.85c-.15 3.23-1.66 4.77-4.92 4.92-1.27.06-1.64.07-4.85.07s-3.58-.01-4.85-.07c-3.26-.15-4.77-1.7-4.92-4.92-.06-1.27-.07-1.64-.07-4.85s.01-3.58.07-4.85C2.38 3.93 3.9 2.38 7.15 2.23 8.42 2.17 8.8 2.16 12 2.16zM12 0C8.74 0 8.33.01 7.05.07 2.7.27.27 2.69.07 7.05.01 8.33 0 8.74 0 12s.01 3.67.07 4.95c.2 4.36 2.62 6.78 6.98 6.98C8.33 23.99 8.74 24 12 24s3.67-.01 4.95-.07c4.35-.2 6.78-2.62 6.98-6.98.06-1.28.07-1.69.07-4.95s-.01-3.67-.07-4.95c-.2-4.35-2.62-6.78-6.98-6.98C15.67.01 15.26 0 12 0zm0 5.84a6.16 6.16 0 100 12.32 6.16 6.16 0 000-12.32zM12 16a4 4 0 110-8 4 4 0 010 8zm6.41-11.85a1.44 1.44 0 100 2.88 1.44 1.44 0 000-2.88z"></path></svg></a>
<a class="social-ic" href="https://wa.me/234XXXXXXXXXX" target="_blank" rel="noopener noreferrer" aria-label="Pay When You See on WhatsApp"><svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M17.47 14.38c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.16-.17.2-.35.22-.64.08-.3-.15-1.26-.47-2.39-1.48-.88-.79-1.48-1.76-1.65-2.06-.17-.3-.02-.46.13-.6.13-.14.3-.35.44-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.61-.92-2.21-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.8.37-.27.3-1.04 1.02-1.04 2.48 0 1.46 1.07 2.88 1.21 3.07.15.2 2.1 3.2 5.08 4.49.71.3 1.26.49 1.69.63.71.22 1.36.19 1.87.12.57-.09 1.76-.72 2-1.41.25-.7.25-1.29.18-1.41-.08-.13-.27-.2-.57-.35M12.05 21.78h-.01a9.87 9.87 0 01-5.03-1.38l-.36-.21-3.74.98 1-3.65-.24-.37a9.86 9.86 0 01-1.51-5.26c0-5.45 4.44-9.88 9.89-9.88 2.64 0 5.12 1.03 6.99 2.9a9.82 9.82 0 012.89 6.99c0 5.45-4.44 9.88-9.89 9.88m8.41-18.3A11.82 11.82 0 0012.05 0C5.5 0 .16 5.34.16 11.89c0 2.1.55 4.14 1.59 5.95L.06 24l6.3-1.65a11.88 11.88 0 005.69 1.45h.01c6.55 0 11.89-5.34 11.89-11.89 0-3.18-1.24-6.17-3.48-8.42"></path></svg></a>
<a class="social-ic" href="https://x.com/paywhenyousee" target="_blank" rel="noopener noreferrer" aria-label="Pay When You See on X"><svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M18.24 2.25h3.31l-7.23 8.26 8.5 11.24h-6.66l-5.21-6.82-5.97 6.82H1.68l7.73-8.84L1.25 2.25h6.83l4.71 6.23 5.45-6.23zm-1.16 17.52h1.83L7.08 4.13H5.12l11.96 15.64z"></path></svg></a>
<a class="social-ic" href="https://www.tiktok.com/@paywhenyousee" target="_blank" rel="noopener noreferrer" aria-label="Pay When You See on TikTok"><svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12.53.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z"></path></svg></a>
</div>
</div>
<div style="display: flex; flex-direction: column; gap: 12px"><span style="color: #fff; font-weight: 600">Product</span><a href="#how" style="color: #a1a1a6; text-decoration: none">How it works</a><a href="#fees" style="color: #a1a1a6; text-decoration: none">Fees</a><a href="#top" style="color: #a1a1a6; text-decoration: none">Business API</a><a href="#top" style="color: #a1a1a6; text-decoration: none">Mobile app</a></div>
<div style="display: flex; flex-direction: column; gap: 12px"><span style="color: #fff; font-weight: 600">Support</span><a href="/contact" style="color: #a1a1a6; text-decoration: none">Help centre</a><a href="#disputes" style="color: #a1a1a6; text-decoration: none">Disputes</a><a href="/contact" style="color: #a1a1a6; text-decoration: none">Contact us</a><span>mail@paywhenyousee.com</span></div>
<div style="display: flex; flex-direction: column; gap: 12px"><span style="color: #fff; font-weight: 600">Legal</span><a href="/terms" style="color: #a1a1a6; text-decoration: none">Terms of service</a><a href="/privacy" style="color: #a1a1a6; text-decoration: none">Privacy policy</a><a href="/escrow-agreement" style="color: #a1a1a6; text-decoration: none">Escrow agreement</a><a href="/pwys-certificate-of-incorporation.pdf" target="_blank" rel="noopener noreferrer" style="color: #a1a1a6; text-decoration: none">Certificate of incorporation</a></div>
</div>
<div style="margin-top: 56px; padding-top: 24px; border-top: 1px solid rgba(255,255,255,0.08); display: flex; flex-wrap: wrap; gap: 16px; justify-content: space-between; font-size: 13px">
<span>© 2026 PWYS Technologies Limited · <a href="/pwys-certificate-of-incorporation.pdf" target="_blank" rel="noopener noreferrer" style="color: #a1a1a6; text-decoration: underline">RC 10030202</a></span>
</div>
</div>
<!--Start of Tawk.to Script-->
<script type="text/javascript">
var Tawk_API=Tawk_API||{}, Tawk_LoadStart=new Date();
(function(){
var s1=document.createElement("script"),s0=document.getElementsByTagName("script")[0];
s1.async=true;
s1.src='https://embed.tawk.to/6b17910aad0d1141be7372b2/1k9a0t578';
s1.charset='UTF-8';
s1.setAttribute('crossorigin','*');
s0.parentNode.insertBefore(s1,s0);
})();
</script>
<!--End of Tawk.to Script-->
</footer>
<button id="lp-top" type="button" aria-label="Back to top" title="Back to top"><svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M5 12l7-7 7 7"></path></svg></button>
`;
