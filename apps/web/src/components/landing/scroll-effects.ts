/**
 * Scroll behaviour for the landing sections in sections.ts:
 *   - #fall: the headline's letters drop onto the ribbon as you scroll,
 *   - #usecases: scrolling opens one panel after another,
 *   - #features: scrolling deals through the card deck.
 *
 * landing.css decides when a section is pinned (it needs enough room, and
 * reduced motion turns it off). When it isn't, the panels and dots still work
 * by tap or keyboard. Returns a cleanup function.
 */
const clamp = (v: number) => Math.max(0, Math.min(1, v));

/** Repeatable pseudo-random number in [0, 1), so letters land in the same spots. */
const rnd = (k: number) => {
  const x = Math.sin(k * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

/** Standard ease-out-bounce. */
function bounce(t: number) {
  const n = 7.5625;
  const d = 2.75;
  if (t < 1 / d) return n * t * t;
  if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75;
  if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375;
  return n * (t -= 2.625 / d) * t + 0.984375;
}

export function startScrollEffects(root: HTMLElement): () => void {
  const all = (sel: string) => Array.from(root.querySelectorAll<HTMLElement>(sel));
  const fall = root.querySelector<HTMLElement>("#fall");
  const useCases = root.querySelector<HTMLElement>("#usecases");
  const features = root.querySelector<HTMLElement>("#features");
  const letters = all("[data-fall-letter]");
  const words = all("[data-fall-word]");
  const tile = root.querySelector<HTMLElement>("[data-fall-tile]");
  const panels = all("[data-uc]");
  const cards = all("[data-card]");
  const dots = all("[data-dot]");
  const listeners = new AbortController();
  const { signal } = listeners;

  /** How far a pinned section can scroll; 0 when it isn't pinned. */
  const travel = (el: HTMLElement) => {
    const panel = el.firstElementChild as HTMLElement;
    return getComputedStyle(panel).position === "sticky" ? Math.max(0, el.offsetHeight - panel.offsetHeight) : 0;
  };
  const progress = (el: HTMLElement, distance: number) => clamp(-el.getBoundingClientRect().top / distance);

  function drawFall(p: number) {
    const h = window.innerHeight;
    const spread = Math.min(1, window.innerWidth / 1100);
    letters.forEach((el, i) => {
      const t = clamp((p - i * 0.012) * 1.7);
      const e = bounce(t);
      const dx = (rnd(i) * 2 - 0.7) * 230 * spread * e;
      const dy = (h * 0.52 + rnd(i + 40) * 70) * e;
      const r = (rnd(i + 90) * 2 - 1) * 200 * clamp(t * 1.3);
      el.style.transform = t ? `translate(${dx.toFixed(1)}px,${dy.toFixed(1)}px) rotate(${r.toFixed(1)}deg)` : "";
      el.style.color = t > 0.35 && i % 3 === 0 ? "#ffd60a" : "";
    });
    words.forEach((el, j) => {
      const t = clamp((p - 0.32 - j * 0.008) * 2);
      const e = bounce(t);
      const dx = (rnd(j + 300) * 2 - 1) * 140 * spread * e;
      const dy = (h * 0.3 + rnd(j + 340) * 80) * e;
      const r = (rnd(j + 380) * 2 - 1) * 90 * t;
      el.style.transform = t ? `translate(${dx.toFixed(1)}px,${dy.toFixed(1)}px) rotate(${r.toFixed(1)}deg)` : "";
    });
    if (tile) tile.style.transform = `rotate(${(-9 + 15 * p).toFixed(2)}deg) translateY(${((1 - p) * 40).toFixed(1)}px)`;
  }

  let openPanel = 0;
  function showPanel(i: number) {
    if (i === openPanel) return;
    openPanel = i;
    panels.forEach((el, k) => el.classList.toggle("on", k === i));
  }

  let frontCard = -1;
  function showCard(i: number) {
    if (i === frontCard) return;
    frontCard = i;
    cards.forEach((el, k) => {
      const depth = (k - i + cards.length) % cards.length;
      el.style.setProperty("--k", String(depth));
      el.setAttribute("aria-hidden", String(depth !== 0));
    });
    dots.forEach((el, k) => el.setAttribute("aria-pressed", String(k === i)));
  }

  /** Choose item i: scroll to its place if the section is pinned, else show it now. */
  function choose(section: HTMLElement, i: number, count: number, show: (i: number) => void) {
    show(i);
    const distance = travel(section);
    if (!distance) return;
    const top = section.getBoundingClientRect().top + window.scrollY;
    window.scrollTo({ top: top + ((i + 0.5) / count) * distance, behavior: "instant" });
  }

  panels.forEach((el, i) => {
    el.querySelector("button")?.addEventListener(
      "click",
      () => {
        if (!useCases) return;
        choose(useCases, i, panels.length, showPanel);
        // The button is hidden once its panel opens, so keep keyboard focus here.
        el.querySelector("h3")?.focus({ preventScroll: true });
      },
      { signal },
    );
  });
  dots.forEach((el, i) => {
    el.addEventListener("click", () => features && choose(features, i, cards.length, showCard), { signal });
  });

  let frame = 0;
  function update() {
    frame = 0;
    const near = (el: HTMLElement) => {
      const r = el.getBoundingClientRect();
      return r.bottom > -200 && r.top < window.innerHeight + 200;
    };
    if (fall && near(fall)) {
      const distance = travel(fall);
      if (distance) drawFall(progress(fall, distance));
      else {
        [...letters, ...words].forEach((el) => { el.style.transform = ""; el.style.color = ""; });
        if (tile) tile.style.transform = "rotate(-4deg)";
      }
    }
    const pick = (el: HTMLElement | null, count: number, show: (i: number) => void) => {
      if (!el || !near(el)) return;
      const distance = travel(el);
      if (distance) show(Math.min(count - 1, Math.floor(progress(el, distance) * count)));
    };
    pick(useCases, panels.length, showPanel);
    pick(features, cards.length, showCard);
  }
  const schedule = () => { if (!frame) frame = requestAnimationFrame(update); };

  window.addEventListener("scroll", schedule, { passive: true, signal });
  window.addEventListener("resize", schedule, { signal });
  showCard(0);
  update();

  return () => {
    listeners.abort();
    cancelAnimationFrame(frame);
  };
}
