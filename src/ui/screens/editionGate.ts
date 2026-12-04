/**
 * Edition gate (first visit): two painted cards — Classic and Golden Age —
 * each with a crest, a skyline and a bilingual title and tagline, and one
 * Continue button. Arabic-language browsers start on the Islamic card.
 * The Golden Age card shows a palace gate under the floor's ten-fold
 * rosette: no crescent, star or minaret (src/ui/ornaments.test.ts).
 *
 * Picking reloads the page into the chosen edition; a session flag keeps
 * the #boot splash up until the new page has drawn its first frame, so the
 * switch never flashes an unstyled page.
 */
import { onlineAllowed } from "../../app/grownUps";
import type { AppCtx } from "../../app/ctx";
import { on } from "../../app/hooks";
import { saveMode, type GameMode as GameVariant } from "../../launcher/mode";
import { cleanCode } from "../../match/online";
import { button } from "../components";
import { isArabicLanguage, tabletLanguage } from "../i18n";
import { icon } from "../icons";
import { roomCodeText } from "../roomCode";
import { applyMotion } from "./frame";

const SPLASH_HOLD_KEY = "cr-clone-splash-hold";

/** Keep the boot splash over the coming reload. */
export function holdSplashForReload(): void {
  try {
    sessionStorage.setItem(SPLASH_HOLD_KEY, "1");
  } catch {
    // no session storage: the reload just shows the page sooner
  }
}

/** Switch edition: persist it, cover the reload with the splash, reload. */
export function switchEdition(v: GameVariant): void {
  try {
    saveMode(localStorage, v);
  } catch {
    return; // storage blocked: the choice cannot survive a reload
  }
  holdSplashForReload();
  location.reload();
}

// A held splash (set before the reload) stays until the first frame, then fades.
(function releaseHeldSplash(): void {
  if (typeof document === "undefined") return;
  let held = false;
  try {
    held = sessionStorage.getItem(SPLASH_HOLD_KEY) === "1";
    sessionStorage.removeItem(SPLASH_HOLD_KEY);
  } catch {
    held = false;
  }
  if (!held) return;
  document.body.classList.add("v2-splash-hold");
  const off = on("frame", () => {
    off();
    requestAnimationFrame(() => {
      document.body.classList.add("v2-splash-out");
      window.setTimeout(() => document.body.classList.remove("v2-splash-hold", "v2-splash-out"), 420);
    });
  });
})();

// ---- Art --------------------------------------------------------------------------

/** Points of an n-pointed star, as an SVG path. */
function starPath(cx: number, cy: number, outer: number, inner: number, points: number, rot = -Math.PI / 2): string {
  let d = "";
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = rot + (i * Math.PI) / points;
    d += `${i === 0 ? "M" : "L"}${(cx + Math.cos(a) * r).toFixed(2)} ${(cy + Math.sin(a) * r).toFixed(2)}`;
  }
  return `${d}Z`;
}

/**
 * Ten kite petals round (cx, cy), one between each pair of star points:
 * the floor rosette's petal ring (arena/build.ts rosetteShapes), as one path.
 */
function petalRing(cx: number, cy: number, r0: number, r1: number, shoulder: number): string {
  let d = "";
  const at = (r: number, a: number): string => `${(cx + Math.cos(a) * r).toFixed(2)} ${(cy + Math.sin(a) * r).toFixed(2)}`;
  const rm = (r0 + r1) / 2;
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + Math.PI / 10 + (i * Math.PI) / 5;
    d += `M${at(r0, a)}L${at(rm, a - shoulder)}L${at(r1, a)}L${at(rm, a + shoulder)}Z`;
  }
  return d;
}

/**
 * A wall top with merlons from x0 to x1 at height y (merlons w wide, gap
 * apart, h tall), closed down to the ground of a 90-high view box.
 */
function crenellated(x0: number, x1: number, y: number, w: number, gap: number, h: number): string {
  let d = `M${x0} 90V${y}`;
  const n = Math.max(1, Math.floor((x1 - x0 + gap) / (w + gap)));
  const pad = (x1 - x0 - (n * w + (n - 1) * gap)) / 2;
  let x = x0 + pad;
  d += `H${x}`;
  for (let i = 0; i < n; i++) {
    d += `V${y - h}H${x + w}V${y}`;
    x += w + gap;
    if (i < n - 1) d += `H${x}`;
  }
  return `${d}H${x1}V90Z`;
}

/** A squat round tower (left edge x, w wide, body top y) under an onion dome with a brass ball. */
function domedTower(x: number, w: number, y: number): { body: string; ball: string } {
  const c = x + w / 2;
  const top = y - w * 1.05;
  const body =
    `M${x} 90V${y}h${w}V90Z` +
    `M${x - 1.5} ${y + 0.5}h${w + 3}v-2.5h${-(w + 3)}z` +
    `M${x + 1} ${y - 2}C${x - 1} ${y - w * 0.55} ${c - w * 0.18} ${y - w * 0.8} ${c} ${top}` +
    `C${c + w * 0.18} ${y - w * 0.8} ${x + w + 1} ${y - w * 0.55} ${x + w - 1} ${y - 2}Z`;
  return { body, ball: `<circle cx="${c}" cy="${(top - 1.8).toFixed(2)}" r="1.8"/>` };
}

const INK = 'stroke="#1a1030" stroke-width="2.4" stroke-linejoin="round"';

/** The Golden Age palace gate: battlements, two domed towers, a horseshoe-arch gate, brass tops. */
function palaceGate(): string {
  const left = domedTower(13, 20, 50);
  const right = domedTower(87, 20, 50);
  const silhouette =
    crenellated(0, 16, 68, 3.5, 2.5, 3) +
    crenellated(104, 120, 68, 3.5, 2.5, 3) +
    crenellated(30, 90, 62, 4, 3, 3.5) +
    crenellated(42, 78, 50, 4.5, 3, 4) +
    left.body +
    right.body;
  return (
    `<svg class="v2-skyline" viewBox="0 0 120 90" preserveAspectRatio="xMidYMax slice" aria-hidden="true">` +
    `<path fill="#05303a" d="${silhouette}"/>` +
    // The gate's alfiz frame, a gold band under the battlements, and the brass balls.
    `<path fill="none" stroke="#e8c060" stroke-width="1.3" d="M49.5 90V65.5h21V90M42 53h36"/>` +
    `<g fill="#e8c060">${left.ball}${right.ball}</g>` +
    // Openings: the horseshoe gate, horseshoe windows on the towers, slits on the gatehouse.
    `<path fill="#021c24" d="M54 90V79A7 7 0 1 1 66 79V90z` +
    `M20.5 68v-4a2.5 2.5 0 1 1 5 0v4zM94.5 68v-4a2.5 2.5 0 1 1 5 0v4zM44.5 56h2v5h-2zM73.5 56h2v5h-2z"/>` +
    `</svg>`
  );
}

const CREST: Record<GameVariant, string> = {
  clash:
    `<svg class="v2-crest" viewBox="0 0 64 72" aria-hidden="true">` +
    `<path ${INK} fill="#f2b632" d="M32 3 58 11v20c0 17-11 30-26 38C17 61 6 48 6 31V11z"/>` +
    `<path fill="#2a72d4" d="M32 9.5 52.5 16v15.5c0 13.5-8.5 24-20.5 30.5C20 55.5 11.5 45 11.5 31.5V16z"/>` +
    `<path fill="#4f8cff" d="M32 9.5 52.5 16v15.5c0 2-.2 4-.6 5.9L32 22z" opacity=".55"/>` +
    `<path ${INK} fill="#ffd23f" d="M18 44 20 25.5l7.5 6.5L32 20l4.5 12 7.5-6.5L46 44z"/>` +
    `<rect ${INK} fill="#f2a31b" x="18" y="44" width="28" height="6" rx="2"/>` +
    `<circle fill="#e8413b" cx="32" cy="47" r="2"/><circle fill="#fff6c9" cx="20" cy="25" r="2"/>` +
    `<circle fill="#fff6c9" cx="32" cy="19.5" r="2"/><circle fill="#fff6c9" cx="44" cy="25" r="2"/>` +
    `</svg>`,
  // The floor's ten-fold rosette (geometry, not a sign): a gold ten-point
  // star round a teal disc, a ring of petals, and a small star at the heart.
  islamic:
    `<svg class="v2-crest" viewBox="0 0 64 72" aria-hidden="true">` +
    `<path ${INK} fill="#e0b54a" d="${starPath(32, 36, 30, 24.5, 10)}"/>` +
    `<circle fill="#0e7c84" cx="32" cy="36" r="20"/>` +
    `<circle fill="none" stroke="#e8c060" stroke-width="1.4" stroke-dasharray="2 2.6" cx="32" cy="36" r="18"/>` +
    `<path fill="#ffe08a" stroke="#1a1030" stroke-width="1" stroke-linejoin="round" d="${petalRing(32, 36, 9.5, 16, 0.2)}"/>` +
    `<path ${INK} fill="#ffe08a" d="${starPath(32, 36, 9.5, 5.6, 10)}"/>` +
    `<circle fill="#0e7c84" cx="32" cy="36" r="2.6"/>` +
    `</svg>`,
};

const SKYLINE: Record<GameVariant, string> = {
  clash:
    `<svg class="v2-skyline" viewBox="0 0 120 90" preserveAspectRatio="xMidYMax slice" aria-hidden="true">` +
    `<path fill="#16244a" d="M0 90V62h4V40h3v-5h4v5h3v-5h4v5h3v22h19V34l20-18 20 18v28h19V40h3v-5h4v5h3v-5h4v5h3v22h4v28z"/>` +
    `<path fill="#0b142e" d="M52 90V78a8 8 0 0 1 16 0v12zM10 48h4v6h-4zM106 48h4v6h-4zM58 38h4v7h-4z"/>` +
    `<path fill="none" stroke="#16244a" stroke-width="1.6" d="M60 17V4"/><path fill="#e8413b" d="M61 4l10 3.5-10 3.5z"/>` +
    `</svg>`,
  islamic: palaceGate(),
};

export interface EditionCopy {
  en: string;
  ar: string;
  tagEn: string;
  tagAr: string;
}

export const EDITION_COPY: Record<GameVariant, EditionCopy> = {
  clash: {
    en: "Classic",
    ar: "كلاسيك",
    tagEn: "Knights, dragons and castle towers",
    // Not سحرة ("sorcerers"): families choose an edition by this line.
    tagAr: "فرسان وتنانين وأبراج القلاع",
  },
  islamic: {
    en: "Golden Age",
    ar: "العصر الذهبي",
    // The towers' domes carry brass tops (nothing sacred is smashed in
    // play), so the line names the domes.
    tagEn: "Faris riders, camels and domed towers",
    tagAr: "فرسان وجِمال وأبراج القباب",
  },
};

/** The art panel's SVG markup (skyline, then crest) for an edition. */
export function editionArtMarkup(v: GameVariant): string {
  return SKYLINE[v] + CREST[v];
}

/** The painted art panel (sky, skyline, crest) for an edition. */
export function editionArt(v: GameVariant): HTMLElement {
  const art = document.createElement("div");
  art.className = `v2-edition-art v2-edition-art--${v}`;
  art.innerHTML = editionArtMarkup(v);
  return art;
}

/** One tall, bilingual edition card (a radio in the gate's group). */
function editionCard(v: GameVariant, selected: boolean, onPick: () => void): HTMLButtonElement {
  const c = EDITION_COPY[v];
  const b = document.createElement("button");
  b.type = "button";
  b.className = `v2-edition-card v2-edition-card--${v}`;
  b.dataset.edition = v;
  b.setAttribute("role", "radio");
  b.setAttribute("aria-checked", String(selected));
  b.setAttribute("aria-label", `${c.en} · ${c.ar}`);
  b.appendChild(editionArt(v));
  const text = document.createElement("div");
  text.className = "v2-edition-text";
  text.innerHTML =
    `<span class="v2-edition-title" lang="en"></span>` +
    `<span class="v2-edition-title v2-ar" lang="ar" dir="rtl"></span>` +
    `<span class="v2-edition-tag" lang="en"></span>` +
    `<span class="v2-edition-tag v2-ar" lang="ar" dir="rtl"></span>`;
  const [t1, t2, g1, g2] = Array.from(text.children) as HTMLElement[];
  t1.textContent = c.en;
  t2.textContent = c.ar;
  g1.textContent = c.tagEn;
  g2.textContent = c.tagAr;
  b.appendChild(text);
  const tick = document.createElement("span");
  tick.className = "v2-edition-tick";
  tick.setAttribute("aria-hidden", "true");
  b.appendChild(tick);
  b.addEventListener("click", onPick);
  return b;
}

function preferredEdition(): GameVariant {
  return isArabicLanguage(tabletLanguage()) ? "islamic" : "clash";
}

/**
 * Which language leads on the first screen: Arabic, first and at least as
 * large, on an Arabic tablet or while the Golden Age card is picked;
 * English otherwise.
 */
export function gateLead(lang: string, choice: GameVariant): "ar" | "en" {
  return isArabicLanguage(lang) || choice === "islamic" ? "ar" : "en";
}

/** The Continue button's words, the leading language first. */
export function gateCtaLabel(lead: "ar" | "en"): string {
  return lead === "ar" ? "متابعة · Continue" : "Continue · متابعة";
}

/** The friend's room code a ?join= invite carries (null: none, or malformed). */
export function joinCodeIn(search: string): string | null {
  const raw = new URLSearchParams(search).get("join");
  return raw === null ? null : cleanCode(raw);
}

/**
 * "Joining CODE…" in both languages (the edition, and so the language, is
 * not picked yet): the invite is not lost, it waits for this choice.
 */
export function joiningChip(code: string): HTMLElement {
  const chip = document.createElement("p");
  chip.className = "v2-gate-join";
  chip.setAttribute("role", "status");
  chip.innerHTML = `${icon("users")}<span lang="en"></span><span class="v2-ar" lang="ar" dir="rtl"></span>`;
  const [en, ar] = Array.from(chip.querySelectorAll("span"));
  en.textContent = `Joining ${code}…`;
  // The Arabic line names the game by its animal word and number ("أسد ٤٩٨").
  ar.textContent = `جارٍ الانضمام إلى ${roomCodeText(code, true)}…`;
  return chip;
}

/** First-visit gate: nothing else is reachable until an edition is picked. */
export function buildEditionGate(ctx: AppCtx): void {
  const { pickerRoot } = ctx;
  pickerRoot.innerHTML = "";
  pickerRoot.removeAttribute("dir");
  const gate = document.createElement("div");
  gate.className = "v2-gate";
  applyMotion(gate);

  const head = document.createElement("div");
  head.className = "v2-gate-head";
  head.innerHTML =
    `<h1 class="v2-gate-title"><span lang="en">Choose your edition</span>` +
    `<span class="v2-ar" lang="ar" dir="rtl">اختر نسختك</span></h1>` +
    `<p class="v2-gate-sub"><span lang="en">You can switch any time in Settings</span>` +
    `<span class="v2-ar" lang="ar" dir="rtl">يمكنك التبديل في أي وقت من الإعدادات</span></p>`;
  // A friend's invite link: the picker reloads the page with ?join= intact.
  let code: string | null = null;
  try {
    code = joinCodeIn(location.search);
  } catch {
    code = null;
  }
  // "Joining…" only while friend games are on for this tablet (S51); off, the invite becomes a gentle note after the pick.
  if (code && onlineAllowed()) head.appendChild(joiningChip(code));
  gate.appendChild(head);

  let choice: GameVariant = preferredEdition();
  const lang = tabletLanguage();
  gate.dataset.lead = gateLead(lang, choice);
  const group = document.createElement("div");
  group.className = "v2-gate-cards";
  group.setAttribute("role", "radiogroup");
  group.setAttribute("aria-label", "Edition · النسخة");
  const cards = (["clash", "islamic"] as GameVariant[]).map((v) =>
    editionCard(v, v === choice, () => {
      choice = v;
      for (const c of cards) {
        const on = c.dataset.edition === v;
        c.setAttribute("aria-checked", String(on));
      }
      const lead = gateLead(lang, choice);
      gate.dataset.lead = lead;
      const label = cta.querySelector(".ui-btn__label");
      if (label) label.textContent = gateCtaLabel(lead);
    }),
  );
  group.append(...cards);
  group.addEventListener("keydown", (e) => {
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) return;
    e.preventDefault();
    const next = cards.find((c) => c.dataset.edition !== choice);
    next?.click();
    next?.focus();
  });
  gate.appendChild(group);

  const cta = button({
    variant: "cta",
    size: "lg",
    label: gateCtaLabel(gate.dataset.lead === "ar" ? "ar" : "en"),
    onClick: () => {
      cta.disabled = true;
      switchEdition(choice);
    },
  });
  cta.classList.add("v2-gate-cta");
  gate.appendChild(cta);

  pickerRoot.appendChild(gate);
}
