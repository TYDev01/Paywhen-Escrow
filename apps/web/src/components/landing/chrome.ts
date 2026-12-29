/**
 * Header, footer and back-to-top button shared by the landing page and every
 * page in its style (see landing-shell.tsx). Links to landing sections start
 * with "/" so they work from any page.
 */
export const HEADER = `<header id="lp-header" class="lp-header">
<nav aria-label="Main" class="lp-nav">
<a href="/" aria-label="Pay When You See — home" style="display: flex; align-items: center; text-decoration: none">
<img src="/logo.png" alt="Pay When You See" style="height: 34px; width: auto; display: block" />
</a>
<div class="navlinks" style="display: flex; gap: 32px; font-size: 14px">
<a href="/#how" style="color: #d2d2d7; text-decoration: none">How it works</a>
<a href="/#usecases" style="color: #d2d2d7; text-decoration: none">Use cases</a>
<a href="/#fees" style="color: #d2d2d7; text-decoration: none">Fees</a>
<a href="/#security" style="color: #d2d2d7; text-decoration: none">Security</a>
<a href="/#disputes" style="color: #d2d2d7; text-decoration: none">Disputes</a>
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
<a href="/#how">How it works</a>
<a href="/#usecases">Use cases</a>
<a href="/#fees">Fees</a>
<a href="/#security">Security</a>
<a href="/#disputes">Disputes</a>
<a href="/login" class="lp-menu-signin">Sign in</a>
</div>
</header>`;

export const FOOTER = `<footer style="background: #0a0a0a; border-top: 1px solid rgba(255,255,255,0.08); padding: 72px 24px 40px; font-size: 14px; color: #a1a1a6">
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
<div style="display: flex; flex-direction: column; gap: 12px"><span style="color: #fff; font-weight: 600">Product</span><a href="/#how" style="color: #a1a1a6; text-decoration: none">How it works</a><a href="/buyers" style="color: #a1a1a6; text-decoration: none">For buyers</a><a href="/sellers" style="color: #a1a1a6; text-decoration: none">For sellers</a><a href="/#fees" style="color: #a1a1a6; text-decoration: none">Fees</a><a href="/pricing" style="color: #a1a1a6; text-decoration: none">Pricing</a><a href="/security" style="color: #a1a1a6; text-decoration: none">Security</a><a href="/guides" style="color: #a1a1a6; text-decoration: none">Guides</a><a href="/#top" style="color: #a1a1a6; text-decoration: none">Business API</a><a href="/#top" style="color: #a1a1a6; text-decoration: none">Mobile app</a></div>
<div style="display: flex; flex-direction: column; gap: 12px"><span style="color: #fff; font-weight: 600">Support</span><a href="/contact" style="color: #a1a1a6; text-decoration: none">Help centre</a><a href="/#disputes" style="color: #a1a1a6; text-decoration: none">Disputes</a><a href="/faq" style="color: #a1a1a6; text-decoration: none">FAQ</a><a href="/contact" style="color: #a1a1a6; text-decoration: none">Contact us</a><span>mail@paywhenyousee.com</span></div>
<div style="display: flex; flex-direction: column; gap: 12px"><span style="color: #fff; font-weight: 600">Legal</span><a href="/terms" style="color: #a1a1a6; text-decoration: none">Terms of service</a><a href="/privacy" style="color: #a1a1a6; text-decoration: none">Privacy policy</a><a href="/escrow-agreement" style="color: #a1a1a6; text-decoration: none">Escrow agreement</a><a href="/dispute-policy" style="color: #a1a1a6; text-decoration: none">Dispute policy</a><a href="/refund-policy" style="color: #a1a1a6; text-decoration: none">Refund policy</a><a href="/pwys-certificate-of-incorporation.pdf" target="_blank" rel="noopener noreferrer" style="color: #a1a1a6; text-decoration: none">Certificate of incorporation</a></div>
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
<button id="lp-top" type="button" aria-label="Back to top" title="Back to top"><svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M5 12l7-7 7 7"></path></svg></button>`;

/** Wires the mobile menu, floating header and back-to-top button. Returns a cleanup function. */
export function startChrome(root: HTMLElement): () => void {
  const $ = (sel: string) => root.querySelector<HTMLElement>(sel);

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

  return () => {
    window.removeEventListener("scroll", onScroll);
    window.removeEventListener("keydown", onKey);
  };
}
