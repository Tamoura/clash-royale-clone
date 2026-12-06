/**
 * A real level-up moment (round 4, S35): when a card is upgraded in its
 * card info sheet, the card hops and a ring of round gold beads bursts
 * around it (owner rule: no star of any number of points; it was a ring of
 * five-point stars), the
 * new level and the numbers that grew swell for a moment in green, and the
 * upgrade's own rising chime plays (SoundEngine.levelUp; rewards keep the
 * coin chime). With reduced motion there is no hop, burst or swell: a still
 * "Level 2!" stamp sits over the card instead, with the same chime.
 *
 * The whole moment is over in LEVEL_UP_MS, and a tap anywhere on the sheet
 * ends it at once. That tap only ends the moment: it never also presses a
 * button underneath, so a quick double tap can't buy a second upgrade.
 *
 * The stamp is shown by a class and taken away by a timer, never by a CSS
 * animation: the tablet's reduced-motion setting cuts every animation to
 * almost nothing (tokens.css), which would hide it.
 */
import type { CardLevelStats } from "../render/cardinfo";
import { fmtNum } from "./i18n";
import "./styles/levelUp.css";

/** The moment is over by this many ms (the card says under about 1.2 s). */
export const LEVEL_UP_MS = 1100;
/** How many gold beads burst around the card. */
export const BEAD_COUNT = 10;

/** One bead of the ring: where it ends up from the card's centre (px), its delay (ms) and size (px). */
export interface Bead {
  x: number;
  y: number;
  delay: number;
  size: number;
}

/**
 * The ring of beads, evenly round the card with a little fixed variety,
 * ending just outside it (the card is 104 px square). Each flies out from
 * about halfway there.
 */
export function beadRing(count = BEAD_COUNT): Bead[] {
  const out: Bead[] = [];
  for (let i = 0; i < count; i++) {
    const a = ((Math.PI * 2) / count) * i + (i % 2 ? 0.1 : -0.1);
    const r = 78 + ((i * 7) % 3) * 8;
    out.push({
      x: Math.round(Math.cos(a) * r),
      y: Math.round(Math.sin(a) * r * 0.9),
      delay: (i % 3) * 30,
      size: 14 + ((i * 5) % 3) * 3,
    });
  }
  return out;
}

/** The stat numbers card info shows that grew from one level to the next. */
export function grownStats(before: CardLevelStats, after: CardLevelStats): ("hp" | "damage")[] {
  const grew = (a: number | null, b: number | null): boolean => a !== null && b !== null && Math.round(b) > Math.round(a);
  const out: ("hp" | "damage")[] = [];
  if (grew(before.hp, after.hp)) out.push("hp");
  if (grew(before.damage, after.damage)) out.push("damage");
  return out;
}

/** The still stamp's words: "Level 2!". */
export function levelStampText(level: number, tr: (en: string, ar: string) => string): string {
  return tr(`Level ${fmtNum(level)}!`, `المستوى ${fmtNum(level)}!`);
}

/**
 * Swell a line from where its text starts. Card info's numbers are
 * dir="auto" (a line of Arabic digits reads left to right, one with Arabic
 * words right to left), so the start is found from the text itself, not
 * from the sheet's direction: a number swelling from the wrong edge spills
 * into the next stat.
 */
function originAtText(el: HTMLElement): void {
  if (typeof document.createRange !== "function") return;
  const range = document.createRange();
  range.selectNodeContents(el);
  const t = range.getBoundingClientRect();
  const b = el.getBoundingClientRect();
  if (!(t.width > 0 && b.width > 0)) return;
  const fromLeft = t.left - b.left <= b.right - t.right;
  el.style.transformOrigin = `${Math.round(fromLeft ? t.left - b.left : t.right - b.left)}px 50%`;
}

export interface LevelUpMoment {
  readonly playing: boolean;
  /** End the moment now (a tap, or the sheet changing). */
  stop(): void;
}

export interface LevelUpOpts {
  /** The card's new level. */
  level: number;
  /** The stats whose numbers grew (grownStats). */
  grown: readonly ("hp" | "damage")[];
  /** Reduced motion: the still stamp instead of the hop, burst and swell. */
  calm: boolean;
  tr: (en: string, ar: string) => string;
}

/**
 * Play the moment on a card info sheet's content (`root`, freshly drawn
 * at the new level).
 */
export function playLevelUp(root: HTMLElement, o: LevelUpOpts): LevelUpMoment {
  const head = root.querySelector<HTMLElement>(".v2-ci-head");
  const art = root.querySelector<HTMLElement>(".v2-ci-art");
  const level = root.querySelector<HTMLElement>(".v2-ci-level");
  const nums = o.grown
    .map((k) => root.querySelector<HTMLElement>(`.v2-ci-stat[data-stat="${k}"] .v2-ci-stat__num`))
    .filter((el): el is HTMLElement => el !== null);
  const layer = document.createElement("div");
  layer.className = "v2-lvl-layer";
  layer.setAttribute("aria-hidden", "true");
  if (!o.calm) {
    art?.classList.add("is-levelup");
    for (const s of beadRing()) {
      const bead = document.createElement("i");
      bead.className = "v2-lvl-bead";
      bead.style.setProperty("--x", `${s.x}px`);
      bead.style.setProperty("--y", `${s.y}px`);
      bead.style.setProperty("--s", `${s.size}px`);
      bead.style.setProperty("--delay", `${s.delay}ms`);
      layer.appendChild(bead);
    }
  }
  // The stamp is always there; CSS shows it only with reduced motion (the
  // in-game setting, the calm sheet, or the tablet's own setting).
  const stamp = document.createElement("span");
  stamp.className = "v2-lvl-stamp" + (o.calm ? " is-on" : "");
  stamp.textContent = levelStampText(o.level, o.tr);
  layer.appendChild(stamp);
  for (const el of [level, ...nums]) {
    if (!el) continue;
    originAtText(el);
    el.classList.add("is-grow");
  }
  // The Upgrade button sits at the bottom of the sheet and the card at its
  // top, often scrolled out of sight: bring the card into view at once, so
  // the moment is seen (and the next Upgrade button moves from under the finger).
  if (typeof head?.scrollIntoView === "function") head.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "auto" });
  // The beads and the stamp sit on the sheet's panel, over the card, so the
  // scrolling body never cuts the burst off at its edges. Without a laid-out
  // panel they sit in the card's row instead.
  const panel = root.closest<HTMLElement>(".ui-sheet__panel");
  const a = art?.getBoundingClientRect();
  if (panel && a && a.width > 0) {
    const p = panel.getBoundingClientRect();
    layer.classList.add("is-placed");
    layer.style.left = `${Math.round(a.left - p.left)}px`;
    layer.style.top = `${Math.round(a.top - p.top)}px`;
    layer.style.width = `${Math.round(a.width)}px`;
    layer.style.height = `${Math.round(a.height)}px`;
    panel.appendChild(layer);
  } else {
    head?.appendChild(layer);
  }

  let playing = true;
  /** A tap ended the moment: the click it makes is swallowed, not passed to a button. */
  let swallow = false;
  let endTimer: ReturnType<typeof setTimeout> | null = null;
  let letGo: ReturnType<typeof setTimeout> | null = null;
  const unlisten = (): void => {
    if (letGo !== null) clearTimeout(letGo);
    root.removeEventListener("pointerdown", onDown, true);
    root.removeEventListener("click", onClick, true);
  };
  const stop = (): void => {
    if (!playing) return;
    playing = false;
    if (endTimer !== null) clearTimeout(endTimer);
    art?.classList.remove("is-levelup");
    for (const el of [level, ...nums]) {
      el?.classList.remove("is-grow");
      if (el) el.style.transformOrigin = "";
    }
    layer.remove();
    // Keep listening a moment for the click a skipping tap makes, then let go.
    letGo = setTimeout(unlisten, swallow ? 600 : 0);
  };
  function onDown(): void {
    if (!playing) return;
    swallow = true;
    stop();
  }
  function onClick(e: Event): void {
    if (!playing && !swallow) return;
    swallow = false;
    e.preventDefault();
    e.stopPropagation();
    stop();
    unlisten();
  }
  root.addEventListener("pointerdown", onDown, true);
  root.addEventListener("click", onClick, true);
  endTimer = setTimeout(stop, LEVEL_UP_MS);

  return {
    get playing() {
      return playing;
    },
    stop,
  };
}
