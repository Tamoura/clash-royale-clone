/**
 * Card names under tiles, fitted by their real width. The stylesheet's first
 * guess (styles/home.css .v2-tile-name) counts letters, but real letters
 * differ ("Musketeer" is wider than its nine letters suggest), so once a
 * name is on screen it is measured: it starts at the ribbon's biggest size
 * (--fs-sm, which follows the text-size setting) and steps down until it
 * fits on at most two lines with no word cut, never under 12 px. Fitted
 * again when the screen's size, the text size or the fonts change.
 *
 * All names are fitted together, a step at a time: each round writes every
 * size, then reads every box, so a grid of 40 tiles costs a few layouts.
 */
import { onPrefs } from "../prefs";

/** The smallest size a name goes down to (px): the game's text floor. */
export const NAME_FLOOR_PX = 12;
/** How much smaller each step is (px). */
export const NAME_STEP_PX = 1;
/** Frames a name created off screen is waited for before it is left to the stylesheet. */
const WAIT_FRAMES = 30;

/** The sizes a name tries, biggest first: from `startPx` down in whole steps, then the floor. */
export function nameSizes(startPx: number, floor = NAME_FLOOR_PX, step = NAME_STEP_PX): number[] {
  const out: number[] = [];
  for (let px = startPx; px >= floor + step - 1e-6; px -= step) out.push(Math.round(px * 100) / 100);
  out.push(floor);
  return out;
}

/** What fitting needs from a name on the page (tests pass their own). */
export interface NameIO<T> {
  /** Set the name's size (px), or null for the ribbon's biggest (--fs-sm). */
  setPx(n: T, px: number | null): void;
  /** Its size now (px). */
  readPx(n: T): number;
  /** Whether it fits: no word cut at the sides, at most two lines. */
  fits(n: T): boolean;
}

/** Fit every name, a step at a time; returns each one's size (px), floor included. */
export function fitNames<T>(names: readonly T[], io: NameIO<T>): number[] {
  for (const n of names) io.setPx(n, null);
  const plans = names.map((n) => ({ n, sizes: nameSizes(io.readPx(n)), at: 0 }));
  let open = plans;
  while (open.length > 0) {
    const next: typeof plans = [];
    for (const p of open) if (!io.fits(p.n) && p.at < p.sizes.length - 1) next.push(p);
    for (const p of next) io.setPx(p.n, p.sizes[++p.at]);
    open = next;
  }
  return plans.map((p) => p.sizes[p.at]);
}

/** How many lines a name's text takes on the page. */
function lineCount(el: HTMLElement): number {
  const r = document.createRange();
  r.selectNodeContents(el);
  const tops = new Set<number>();
  for (const rect of Array.from(r.getClientRects())) if (rect.width > 0) tops.add(Math.round(rect.top));
  return tops.size;
}

const DOM_IO: NameIO<HTMLElement> = {
  setPx: (n, px) => n.style.setProperty("font-size", px === null ? "var(--fs-sm)" : `${px}px`),
  readPx: (n) => parseFloat(getComputedStyle(n).fontSize) || NAME_FLOOR_PX,
  fits: (n) => n.scrollWidth <= n.clientWidth + 1 && n.scrollHeight <= n.clientHeight + 1 && lineCount(n) <= 2,
};

const pending = new Map<HTMLElement, number>();
let frame = 0;
let wired = false;

function visible(n: HTMLElement): boolean {
  return n.isConnected && n.clientWidth > 0;
}

function runPending(): void {
  frame = 0;
  const ready: HTMLElement[] = [];
  for (const [n, waited] of pending) {
    if (visible(n)) {
      ready.push(n);
      pending.delete(n);
    } else if (waited >= WAIT_FRAMES) pending.delete(n);
    else pending.set(n, waited + 1);
  }
  if (ready.length > 0) fitNames(ready, DOM_IO);
  // (The page may be gone between frames: a test's fake one is torn down.)
  if (pending.size > 0 && typeof requestAnimationFrame === "function") frame = requestAnimationFrame(runPending);
  else pending.clear();
}

/** Fit every name on screen again (a resize, a text size, the fonts arriving). */
export function refitNames(): void {
  if (typeof document === "undefined") return;
  const names = Array.from(document.querySelectorAll<HTMLElement>(".v2-tile-name")).filter(visible);
  if (names.length > 0) fitNames(names, DOM_IO);
}

function wire(): void {
  if (wired || typeof window === "undefined" || typeof window.addEventListener !== "function") return;
  wired = true;
  let t = 0;
  const later = (): void => {
    window.clearTimeout(t);
    t = window.setTimeout(refitNames, 150);
  };
  window.addEventListener("resize", later);
  onPrefs(later);
  document.fonts?.addEventListener?.("loadingdone", later);
}

/** Fit `name` once it is on screen (screens/common.ts tileName). */
export function queueNameFit(name: HTMLElement): void {
  if (typeof requestAnimationFrame !== "function") return;
  wire();
  pending.set(name, 0);
  if (!frame) frame = requestAnimationFrame(runPending);
}
