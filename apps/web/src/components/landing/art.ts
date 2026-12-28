/**
 * Artwork for the landing page, taken from the "Escrow Platform Screens" design
 * canvas (Main.dc.html). Inline SVG strings, injected by sections.ts.
 */
export const stepArt = (total: string) => [
  `<svg class="scene" role="img" aria-label="Phone sending payment" width="260" height="240" viewBox="0 0 260 240" fill="none" stroke-linecap="round" stroke-linejoin="round">
<rect x="70" y="20" width="120" height="210" rx="22" fill="#1d1d1f" stroke="#3a3a3c" stroke-width="2"></rect>
<rect x="82" y="34" width="96" height="182" rx="14" fill="#f5f5f7"></rect>
<text x="130" y="88" fill="#6e6e73" font-family="Inter" font-size="11" text-anchor="middle">You pay</text>
<text x="130" y="116" fill="#1d1d1f" font-family="Inter" font-size="17" font-weight="700" text-anchor="middle">${total}</text>
<rect x="94" y="170" width="72" height="30" rx="15" fill="#ffd60a"></rect>
<text x="130" y="190" fill="#000" font-family="Inter" font-size="11" font-weight="600" text-anchor="middle">Pay now</text>
<circle class="coin" cx="220" cy="40" r="12" fill="#ffd60a"></circle>
<circle class="coin coin2" cx="230" cy="60" r="9" fill="#ffd60a"></circle>
<circle class="coin coin3" cx="214" cy="70" r="7" fill="#ffd60a"></circle>
</svg>`,
  `<svg class="scene" role="img" aria-label="Vault locking the funds" width="260" height="240" viewBox="0 0 260 240" fill="none" stroke-linecap="round" stroke-linejoin="round">
<rect x="40" y="30" width="180" height="180" rx="28" fill="#1d1d1f" stroke="#3a3a3c" stroke-width="2"></rect>
<circle cx="130" cy="120" r="58" stroke="#ffd60a" stroke-width="4"></circle>
<g class="ring" style="transform-origin: 130px 120px"><path d="M130 62v22M130 156v22M72 120h22M166 120h22" stroke="#ffd60a" stroke-width="4"></path></g>
<circle cx="130" cy="120" r="18" fill="#ffd60a"></circle>
<rect x="216" y="80" width="12" height="28" rx="4" fill="#3a3a3c"></rect><rect x="216" y="132" width="12" height="28" rx="4" fill="#3a3a3c"></rect>
</svg>`,
  `<svg class="scene" role="img" aria-label="Delivery van carrying the parcel" width="280" height="240" viewBox="0 0 280 240" fill="none" stroke-linecap="round" stroke-linejoin="round">
<path d="M10 196h260" stroke="#3a3a3c" stroke-width="2" stroke-dasharray="10 10"></path>
<g class="drive"><rect x="50" y="90" width="120" height="90" rx="10" fill="#1d1d1f" stroke="#ffd60a" stroke-width="3"></rect>
<path d="M170 116h40l26 30v34h-66z" fill="#1d1d1f" stroke="#ffd60a" stroke-width="3"></path>
<path d="M182 126h24l16 20h-40z" fill="#2c2c2e"></path>
<rect x="84" y="114" width="52" height="42" rx="4" fill="#ffd60a"></rect><path d="M84 128h52M110 114v14" stroke="#000" stroke-width="2"></path>
<circle cx="88" cy="184" r="15" fill="#000" stroke="#a1a1a6" stroke-width="3"></circle><circle cx="206" cy="184" r="15" fill="#000" stroke="#a1a1a6" stroke-width="3"></circle></g>
</svg>`,
  `<svg class="scene" role="img" aria-label="Opened parcel with a check mark" width="260" height="240" viewBox="0 0 260 240" fill="none" stroke-linecap="round" stroke-linejoin="round">
<path d="M60 100l70-30 70 30v90l-70 30-70-30z" fill="#1d1d1f" stroke="#3a3a3c" stroke-width="2"></path>
<path d="M60 100l70 30 70-30M130 130v90" stroke="#3a3a3c" stroke-width="2"></path>
<path d="M60 100l-24-26 70-30 24 26M200 100l24-26-70-30-24 26" fill="#2c2c2e" stroke="#3a3a3c" stroke-width="2"></path>
<circle cx="190" cy="60" r="34" fill="#ffd60a"></circle><path d="M176 60l10 10 20-20" stroke="#000" stroke-width="5"></path>
</svg>`,
  `<svg class="scene" role="img" aria-label="Money released to the seller's wallet" width="260" height="240" viewBox="0 0 260 240" fill="none" stroke-linecap="round" stroke-linejoin="round">
<rect x="50" y="110" width="160" height="100" rx="20" fill="#ffd60a"></rect>
<path d="M50 140h160" stroke="#000" stroke-width="3" opacity=".25"></path>
<rect x="160" y="150" width="36" height="24" rx="8" fill="#000"></rect>
<circle class="coin" cx="110" cy="30" r="14" fill="#fff"></circle><circle class="coin coin2" cx="140" cy="20" r="12" fill="#fff"></circle><circle class="coin coin3" cx="160" cy="40" r="10" fill="#fff"></circle>
<text x="130" y="200" fill="#000" font-family="Inter" font-size="14" font-weight="700" text-anchor="middle">Seller paid</text>
</svg>`,
];

export const USE_CASE_ART = [
  `<svg class="zoom" role="img" aria-label="Illustration of a smartphone and earbuds" width="240" height="200" viewBox="0 0 240 200" fill="none">
<rect x="70" y="14" width="96" height="180" rx="18" fill="#2c2c2e" stroke="#48484a" stroke-width="2"></rect>
<rect x="78" y="22" width="80" height="164" rx="12" fill="url(#gph)"></rect>
<rect x="100" y="28" width="36" height="10" rx="5" fill="#000"></rect>
<rect x="86" y="30" width="22" height="22" rx="6" fill="#3a3a3c" transform="translate(64 -6)"></rect>
<defs><linearGradient id="gph" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffd60a"></stop><stop offset="1" stop-color="#f59e0b"></stop></linearGradient></defs>
<rect x="176" y="120" width="44" height="60" rx="18" fill="#f5f5f7"></rect><circle cx="190" cy="140" r="7" fill="#d2d2d7"></circle><circle cx="206" cy="140" r="7" fill="#d2d2d7"></circle>
</svg>`,
  `<svg class="zoom" role="img" aria-label="Illustration of a code editor window" width="260" height="190" viewBox="0 0 260 190" fill="none">
<rect x="20" y="16" width="220" height="158" rx="14" fill="#000"></rect>
<circle cx="40" cy="34" r="5" fill="#48484a"></circle><circle cx="56" cy="34" r="5" fill="#48484a"></circle><circle cx="72" cy="34" r="5" fill="#48484a"></circle>
<rect x="40" y="62" width="70" height="8" rx="4" fill="#ffd60a"></rect><rect x="118" y="62" width="60" height="8" rx="4" fill="#48484a"></rect>
<rect x="56" y="82" width="110" height="8" rx="4" fill="#6e6e73"></rect><rect x="56" y="102" width="80" height="8" rx="4" fill="#48484a"></rect><rect x="144" y="102" width="50" height="8" rx="4" fill="#ffd60a"></rect>
<rect x="40" y="122" width="56" height="8" rx="4" fill="#6e6e73"></rect>
<rect x="150" y="132" width="76" height="28" rx="14" fill="#ffd60a"></rect><text x="188" y="150" fill="#000" font-family="Inter" font-size="11" font-weight="700" text-anchor="middle">2 of 3 ✓</text>
</svg>`,
  `<svg class="zoom" role="img" aria-label="Illustration of a car" width="280" height="160" viewBox="0 0 280 160" fill="none">
<ellipse cx="140" cy="136" rx="120" ry="8" fill="#2c2c2e"></ellipse>
<path d="M30 112c0-14 8-22 22-24l34-6 30-28c6-5 12-8 20-8h46c10 0 18 4 24 12l22 26 22 4c12 2 20 10 20 22v14H30z" fill="#ffd60a"></path>
<path d="M120 60h26v26h-56zM154 60h22c6 0 10 2 14 6l18 20h-54z" fill="#3a3a3c"></path>
<rect x="232" y="100" width="18" height="8" rx="3" fill="#fff"></rect>
<circle cx="80" cy="126" r="20" fill="#1d1d1f" stroke="#f5f5f7" stroke-width="4"></circle><circle cx="80" cy="126" r="8" fill="#6e6e73"></circle>
<circle cx="208" cy="126" r="20" fill="#1d1d1f" stroke="#f5f5f7" stroke-width="4"></circle><circle cx="208" cy="126" r="8" fill="#6e6e73"></circle>
</svg>`,
  `<svg class="zoom" role="img" aria-label="Illustration of stacked crypto coins" width="240" height="190" viewBox="0 0 240 190" fill="none">
<ellipse cx="96" cy="150" rx="56" ry="16" fill="#b38f00"></ellipse><rect x="40" y="120" width="112" height="30" fill="#b38f00"></rect><ellipse cx="96" cy="120" rx="56" ry="16" fill="#ffd60a"></ellipse>
<ellipse cx="96" cy="108" rx="56" ry="16" fill="#b38f00"></ellipse><rect x="40" y="88" width="112" height="20" fill="#b38f00"></rect><ellipse cx="96" cy="88" rx="56" ry="16" fill="#ffd60a"></ellipse>
<circle cx="170" cy="70" r="44" fill="#ffd60a" stroke="#000" stroke-width="3"></circle><circle cx="170" cy="70" r="32" stroke="#000" stroke-width="2" opacity=".3"></circle>
<path d="M156 56h28M170 56v32M158 68c0 4 6 6 12 6s12-2 12-6" stroke="#000" stroke-width="4" stroke-linecap="round"></path>
</svg>`,
  `<svg class="zoom" role="img" aria-label="Illustration of a shopping bag" width="220" height="200" viewBox="0 0 220 200" fill="none" stroke-linecap="round">
<path d="M50 70h120l12 116H38z" fill="#ffd60a"></path>
<path d="M80 86V60a30 30 0 0 1 60 0v26" stroke="#f5f5f7" stroke-width="6"></path>
<circle cx="80" cy="90" r="5" fill="#000"></circle><circle cx="140" cy="90" r="5" fill="#000"></circle>
<rect x="84" y="130" width="52" height="24" rx="12" fill="#000"></rect><text x="110" y="146" fill="#ffd60a" font-family="Inter" font-size="11" font-weight="700" text-anchor="middle">SAFE</text>
</svg>`,
  `<svg class="zoom" role="img" aria-label="Illustration of a house and key" width="240" height="190" viewBox="0 0 240 190" fill="none" stroke-linecap="round" stroke-linejoin="round">
<path d="M30 92l70-56 70 56v80H30z" fill="#f5f5f7"></path>
<rect x="84" y="118" width="32" height="54" rx="4" fill="#ffd60a"></rect>
<rect x="44" y="104" width="26" height="24" rx="3" fill="#3a3a3c"></rect><rect x="130" y="104" width="26" height="24" rx="3" fill="#3a3a3c"></rect>
<circle cx="186" cy="132" r="20" stroke="#ffd60a" stroke-width="7" fill="none"></circle><path d="M200 146l26 26M214 160l-8 8M222 168l-6 6" stroke="#ffd60a" stroke-width="7"></path>
</svg>`,
];

export const GUIDE_ART = [
  `<svg class="zoom" role="img" aria-label="Magnifier over a phone" width="200" height="170" viewBox="0 0 200 170" fill="none"><rect x="50" y="10" width="76" height="150" rx="14" fill="#2c2c2e"></rect><rect x="57" y="18" width="62" height="134" rx="9" fill="#3a3a3c"></rect><circle cx="128" cy="92" r="36" stroke="#ffd60a" stroke-width="8" fill="rgba(255,214,10,0.12)"></circle><path d="M154 118l26 26" stroke="#ffd60a" stroke-width="10" stroke-linecap="round"></path></svg>`,
  `<svg class="zoom" role="img" aria-label="Warning sign over a chat bubble" width="200" height="170" viewBox="0 0 200 170" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M30 30h120a14 14 0 0 1 14 14v60a14 14 0 0 1-14 14H76l-30 24v-24H30a14 14 0 0 1-14-14V44a14 14 0 0 1 14-14z" fill="#000"></path><path d="M90 50l32 56H58z" fill="#ffd60a"></path><path d="M90 70v16M90 94v2" stroke="#000" stroke-width="5"></path></svg>`,
  `<svg class="zoom" role="img" aria-label="Milestone flags on a path" width="220" height="170" viewBox="0 0 220 170" fill="none" stroke-linecap="round"><path d="M20 140c40 0 40-40 80-40s40-50 100-50" stroke="#d2d2d7" stroke-width="6"></path><path d="M30 140V96" stroke="#000" stroke-width="4"></path><path d="M30 96h26l-6 10 6 10H30z" fill="#000"></path><path d="M100 100V56" stroke="#000" stroke-width="4"></path><path d="M100 56h26l-6 10 6 10h-26z" fill="#000"></path><path d="M196 50V8" stroke="#000" stroke-width="4"></path><path d="M196 8h-26l6 10-6 10h26z" fill="#ffd60a" stroke="#000" stroke-width="2"></path></svg>`,
];

export const PORTRAIT_ART = `<svg aria-hidden="true" viewBox="0 0 440 560" preserveAspectRatio="none" style="position: absolute; inset: 0; width: 100%; height: 100%"><polygon points="70,90 210,28 300,70 392,40 420,190 400,300 436,420 380,540 220,520 60,548 30,420 52,300 14,190" fill="#000" stroke="#ffd60a" stroke-width="12" stroke-linejoin="round"></polygon></svg>
<svg class="float" role="img" aria-label="Illustration of a smiling man with a laptop, wearing a yellow cap" viewBox="0 0 440 560" style="position: absolute; inset: 0; width: 100%; height: 100%">
<path d="M90 560 C 100 430, 160 380, 220 380 S 340 430, 350 560 Z" fill="#f5f5f7"></path>
<path d="M200 330 h40 v60 h-40 z" fill="#6b4226"></path>
<ellipse cx="220" cy="250" rx="70" ry="82" fill="#6b4226"></ellipse>
<path d="M148 230 C 150 160, 196 140, 226 140 S 300 160, 296 226 L 148 226 Z" fill="#ffd60a"></path>
<path d="M140 224 h170 q14 0 14 10 h-190 q-6 -10 6 -10 z" fill="#e6c000"></path>
<path d="M212 196 v-8 a10 10 0 0 1 20 0 v8 M206 196 h32 v20 h-32 z" fill="none" stroke="#000" stroke-width="4" stroke-linejoin="round"></path>
<rect x="168" y="248" width="44" height="30" rx="8" fill="none" stroke="#ffd60a" stroke-width="5"></rect>
<rect x="228" y="248" width="44" height="30" rx="8" fill="none" stroke="#ffd60a" stroke-width="5"></rect>
<path d="M212 262 h16" stroke="#ffd60a" stroke-width="5"></path>
<path d="M192 300 C 206 318, 236 318, 250 300" stroke="#fff" stroke-width="7" stroke-linecap="round" fill="none"></path>
<circle cx="188" cy="262" r="4" fill="#000"></circle><circle cx="250" cy="262" r="4" fill="#000"></circle>
<path d="M150 470 L 120 470 L 150 380 L 320 380 L 350 470 Z" fill="#a1a1a6"></path>
<path d="M150 380 L 320 380 L 300 470 L 130 470 Z" fill="#d2d2d7"></path>
<circle cx="225" cy="425" r="12" fill="#ffd60a"></circle>
<path d="M100 470 h260 v12 h-260 z" fill="#6e6e73"></path>
<ellipse cx="120" cy="468" rx="26" ry="16" fill="#6b4226"></ellipse><ellipse cx="330" cy="468" rx="26" ry="16" fill="#6b4226"></ellipse>
</svg>`;

export const RIBBON_ART = `<svg aria-hidden="true" viewBox="0 0 1440 320" preserveAspectRatio="none" style="position: absolute; left: 0; bottom: 0; width: 100%; height: 300px">
<path d="M-40 250 C 200 120, 420 330, 700 220 S 1160 90, 1480 200" stroke="#8a6d00" stroke-width="86" fill="none" transform="translate(0 16)"></path>
<path d="M-40 250 C 200 120, 420 330, 700 220 S 1160 90, 1480 200" stroke="#ffd60a" stroke-width="86" fill="none"></path>
<path class="lp-ribbon" d="M-40 250 C 200 120, 420 330, 700 220 S 1160 90, 1480 200" stroke="#000" stroke-opacity="0.22" stroke-width="86" stroke-dasharray="3 30" fill="none"></path>
<path d="M-40 250 C 200 120, 420 330, 700 220 S 1160 90, 1480 200" stroke="#fff4b0" stroke-opacity="0.5" stroke-width="3" fill="none" transform="translate(0 -40)"></path>
</svg>`;
