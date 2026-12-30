/**
 * Tower health a child can read. The HP plates drawn on the board shrink
 * with it (a 6 px number on a phone), so the numbers live in their own
 * layer over the canvas, at a fixed size whatever the board's (they grow
 * only with the Settings text size, like the rest of the game's text):
 *
 * - both kings and your own side towers: a bold number, its digits 13 to
 *   14 CSS px tall, on a dark plate just above the bar, in the edition's
 *   digits (4008 / ٤٠٠٨);
 * - the two far side towers, where there is less room: no number, but a
 *   thicker bar cut into HP_SEGMENTS segments (towers.ts).
 *
 * The board keeps its size: a plate goes above its bar when that is clear
 * of the scoreboard and the screen's top, else beside the bar (left of its
 * level shield, else right of its end), on the bar's own row (a tablet's or
 * a landscape phone's far king, whose bar sits at the screen's top). The scene
 * finds the bars on screen every frame (towers.ts towerHpSpots); this layer
 * places the plates and rewrites a number only when it changes. No THREE.
 */
import { arabicDigits, formatInt } from "../ui/i18n";
import { ARABIC } from "./theme";

/** What a tower's plate shows: a number over the bar, or a segmented bar alone. */
export type PlateKind = "number" | "segments";

/** Kings and your own side towers carry a number; the far side towers a segmented bar. */
export function towerPlateKind(king: boolean, far: boolean): PlateKind {
  return king || !far ? "number" : "segments";
}

/**
 * The number's font size (CSS px): Lilita One's digits stand 13 to 14 px at
 * it, and so do the Golden Age's Arabic-Indic digits (Baloo Bhaijaan 2,
 * extra bold; the zero is a dot). Measured in the browser.
 */
export const HP_NUMBER_FONT_PX = 18;
/**
 * A plate's height (CSS px): the number and a sliver of plate round it. It
 * was 24 and hid the heads of troops behind your side towers (round 14).
 */
export const HP_PLATE_PX = 20;
/** CSS px between a plate and its bar (above it, or beside it). */
export const HP_PLATE_GAP_PX = 1;
/** CSS px a plate keeps from the scoreboard and the screen's top. */
export const HP_PLATE_CLEAR_PX = 2;
/** Segments in a far side tower's bar (a fifth of its health each). */
export const HP_SEGMENTS = 5;

/**
 * The number on a plate: whole (rounded up, like the bar, so a tower left
 * with a sliver never reads 0), ungrouped, in the edition's digits (the
 * Golden Age's under its Numbers choice).
 */
export function hpPlateLabel(value: number, arabic: boolean = ARABIC): string {
  return formatInt(Math.max(0, Math.ceil(value)), arabic);
}

/**
 * A plate's width (CSS px) for a label of `chars` digits: the digits at
 * their widest and the plate's padding (Arabic-Indic digits run narrower:
 * `arabic` is the Golden Age, whose digits follow its Numbers choice).
 * The plate is set to it, so where it goes is where it shows. `scale` is
 * the Settings text size (--text-scale): the number and its plate grow
 * with it like the rest of the game's text.
 */
export function hpPlateWidthPx(chars: number, arabic: boolean = ARABIC, scale = 1): number {
  return ((arabicDigits(arabic) ? 9 : 12) * chars + 12) * scale;
}

/** A plate's height (CSS px) at the Settings text size `scale`. */
export function hpPlateHeightPx(scale = 1): number {
  return HP_PLATE_PX * scale;
}

/** A tower's bar on screen, in CSS px from the canvas's top left. */
export interface HpNumberSpot {
  id: number;
  /** The bar's centre line, its top edge and its middle. */
  x: number;
  top: number;
  mid: number;
  /** Its left end, level shield included, and its right end. */
  left: number;
  right: number;
  /** The health the number shows. */
  value: number;
}

/** A box in CSS px from the canvas's top left. */
export interface PxBox {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

/** Where a plate went: above its bar, or beside it. */
export type PlateSide = "above" | "left" | "right";

function clearOf(b: PxBox, obstacles: readonly PxBox[], minTop: number, p: number = HP_PLATE_CLEAR_PX): boolean {
  if (b.y0 < minTop + p) return false;
  for (const o of obstacles) if (b.x0 < o.x1 + p && b.x1 > o.x0 - p && b.y0 < o.y1 + p && b.y1 > o.y0 - p) return false;
  return true;
}

/**
 * Where a plate goes over a bar (pure): above it, centred, when that is
 * clear of the `obstacles` (the scoreboard's chips) and of the screen's
 * top (`minTop`); else on the bar's row (nudged down off the screen's top
 * edge if it must), left of its shield, else right of its end. When none
 * is clear: the fallback (fallbackPlate).
 */
export function placeHpPlate(
  s: HpNumberSpot,
  obstacles: readonly PxBox[],
  minTop = 0,
  arabic: boolean = ARABIC,
  scale = 1,
): { box: PxBox; side: PlateSide } {
  const w = hpPlateWidthPx(hpPlateLabel(s.value, arabic).length, arabic, scale);
  const h = hpPlateHeightPx(scale);
  const g = HP_PLATE_GAP_PX;
  const above: PxBox = { x0: s.x - w / 2, x1: s.x + w / 2, y0: s.top - g - h, y1: s.top - g };
  if (clearOf(above, obstacles, minTop)) return { box: above, side: "above" };
  const y0 = Math.max(s.mid - h / 2, minTop + HP_PLATE_CLEAR_PX);
  const left: PxBox = { x0: s.left - g - w, x1: s.left - g, y0, y1: y0 + h };
  if (clearOf(left, obstacles, minTop)) return { box: left, side: "left" };
  const right: PxBox = { x0: s.right + g, x1: s.right + g + w, y0, y1: y0 + h };
  if (clearOf(right, obstacles, minTop)) return { box: right, side: "right" };
  return fallbackPlate(s, obstacles, minTop, arabic, scale);
}

/**
 * The plate's spot when no side of its bar is clear (a 320 px phone with
 * the largest text: the far King's bar sits under the opponent's name chip
 * and beside the clock). Left of the shield, moved down just off the chips
 * it meets there, by at most one plate's height, when that clears them;
 * else the same on the right; else left of the shield on the bar's row, as
 * before. It used to stand on the row at once, touching the chip above.
 */
export function fallbackPlate(
  s: HpNumberSpot,
  obstacles: readonly PxBox[],
  minTop = 0,
  arabic: boolean = ARABIC,
  scale = 1,
): { box: PxBox; side: PlateSide } {
  const w = hpPlateWidthPx(hpPlateLabel(s.value, arabic).length, arabic, scale);
  const h = hpPlateHeightPx(scale);
  const g = HP_PLATE_GAP_PX;
  const y0 = Math.max(s.mid - h / 2, minTop + HP_PLATE_CLEAR_PX);
  const left: PxBox = { x0: s.left - g - w, x1: s.left - g, y0, y1: y0 + h };
  const right: PxBox = { x0: s.right + g, x1: s.right + g + w, y0, y1: y0 + h };
  for (const [box, side] of [
    [left, "left"],
    [right, "right"],
  ] as const) {
    const p = HP_PLATE_CLEAR_PX;
    const met = obstacles.filter((o) => box.x0 < o.x1 + p && box.x1 > o.x0 - p && box.y0 < o.y1 + p && box.y1 > o.y0 - p);
    if (met.length === 0) continue;
    const down = Math.max(...met.map((o) => o.y1 + p)) - box.y0;
    if (down <= 0 || down > h) continue;
    const moved: PxBox = { ...box, y0: box.y0 + down, y1: box.y1 + down };
    if (clearOf(moved, obstacles, minTop)) return { box: moved, side };
  }
  return { box: left, side: "left" };
}

/**
 * Where a plate would stand on one given side of its bar, and whether that
 * spot is clear (the same boxes and rules as placeHpPlate). `slack` px of
 * the clearance may be given up (a plate keeping its side through a shake).
 */
export function plateOnSide(
  s: HpNumberSpot,
  side: PlateSide,
  obstacles: readonly PxBox[],
  minTop = 0,
  arabic: boolean = ARABIC,
  scale = 1,
  slack = 0,
): { box: PxBox; clear: boolean } {
  const w = hpPlateWidthPx(hpPlateLabel(s.value, arabic).length, arabic, scale);
  const h = hpPlateHeightPx(scale);
  const g = HP_PLATE_GAP_PX;
  let box: PxBox;
  if (side === "above") box = { x0: s.x - w / 2, x1: s.x + w / 2, y0: s.top - g - h, y1: s.top - g };
  else {
    const y0 = Math.max(s.mid - h / 2, minTop + HP_PLATE_CLEAR_PX);
    box = side === "left" ? { x0: s.left - g - w, x1: s.left - g, y0, y1: y0 + h } : { x0: s.right + g, x1: s.right + g + w, y0, y1: y0 + h };
  }
  return { box, clear: clearOf(box, obstacles, minTop, HP_PLATE_CLEAR_PX - slack) };
}

/**
 * A plate whose side is still clear keeps it until another side has been
 * the better one for this long (ms): a camera shake moves every bar a few
 * px for a frame or two, and a plate that hopped above its bar and back for
 * one frame read as a jump. A side that stops being clear is left at once.
 */
export const PLATE_SIDE_SETTLE_MS = 300;
/**
 * How far (px) a plate keeping its side may come within its clearance, or
 * overlap a chip, before it moves: a shake moves every bar up to about 5 px.
 */
export const PLATE_KEEP_SLACK_PX = 6;

/** A plate that has gone glassy over a troop stays so until the troop is this far (CSS px) clear of it. */
export const PLATE_GLASS_SLACK_PX = 5;

/** The segment boundaries along a bar, as fractions of its fill. */
export function segmentStops(n: number = HP_SEGMENTS): number[] {
  return Array.from({ length: Math.max(0, n - 1) }, (_, i) => (i + 1) / n);
}

interface Plate {
  el: HTMLElement;
  value: number;
  chars: number;
  /** The text size it was last sized and placed at. */
  scale: number;
  x: number;
  y: number;
  box: PxBox;
  side: PlateSide;
  /** What it was last placed from: a still board places nothing again. */
  from: HpNumberSpot;
  obstacles: readonly PxBox[] | null;
  /** Placed at least once (a new plate takes the best side at once). */
  placedOnce: boolean;
  /** The better side it is waiting to move to, and since when (ms). */
  wantSide: PlateSide | null;
  wantSince: number;
  /** A troop stands behind it: its plate has thinned to glass (thin). */
  glass: boolean;
  /** Its side was clear when it went there (else it stands on the fallback, left of the shield, with nothing clear). */
  sideClear: boolean;
}

/** Moved less than this (CSS px) since a plate was placed: it stays put. */
const STILL_PX = 0.25;

function sameSpot(a: HpNumberSpot, b: HpNumberSpot): boolean {
  return (
    a.value === b.value &&
    Math.abs(a.x - b.x) < STILL_PX &&
    Math.abs(a.top - b.top) < STILL_PX &&
    Math.abs(a.mid - b.mid) < STILL_PX &&
    Math.abs(a.left - b.left) < STILL_PX &&
    Math.abs(a.right - b.right) < STILL_PX
  );
}

/**
 * The plates' layer: one absolutely placed element over the canvas, a
 * child per number. It never takes a pointer and is hidden from screen
 * readers (the numbers repeat what the bars show).
 */
export class TowerHpLayer {
  readonly root: HTMLElement;
  private readonly doc: Document;
  private readonly plates = new Map<number, Plate>();
  private readonly seen = new Set<number>();
  /** The digits the numbers were written in (the Golden Age's Numbers choice can change between battles). */
  private digits = arabicDigits();

  constructor(parent: HTMLElement) {
    const doc = (this.doc = parent.ownerDocument ?? document);
    this.root = doc.createElement("div");
    this.root.id = "tower-hp";
    this.root.setAttribute("aria-hidden", "true");
    parent.appendChild(this.root);
  }

  /**
   * Show a plate over each spot (and only those): its number, placed clear
   * of `obstacles` (CSS px from the canvas's top left), sized for the
   * Settings text size `scale` (the CSS grows the number with it).
   */
  update(spots: readonly HpNumberSpot[], obstacles: readonly PxBox[] = [], scale = 1, now: number = performance.now()): void {
    const seen = this.seen;
    seen.clear();
    const digits = arabicDigits();
    if (digits !== this.digits) {
      // The Numbers choice changed: every number is written (and its plate sized and placed) again.
      this.digits = digits;
      for (const p of this.plates.values()) {
        p.value = NaN;
        p.chars = 0;
        p.from.value = NaN;
      }
    }
    for (const s of spots) {
      seen.add(s.id);
      let p = this.plates.get(s.id);
      if (!p) {
        const el = this.doc.createElement("div");
        el.className = "tower-hp";
        this.root.appendChild(el);
        p = {
          el,
          value: NaN,
          chars: 0,
          scale,
          x: NaN,
          y: NaN,
          box: { x0: 0, x1: 0, y0: 0, y1: 0 },
          side: "above",
          from: { ...s, value: NaN },
          obstacles: null,
          placedOnce: false,
          wantSide: null,
          wantSince: 0,
          glass: false,
          sideClear: true,
        };
        this.plates.set(s.id, p);
      }
      const value = Math.max(0, Math.ceil(s.value));
      // A new text size: the plate is sized and placed again.
      const rescaled = scale !== p.scale;
      if (rescaled) p.scale = scale;
      if (value !== p.value || rescaled) {
        const label = hpPlateLabel(value);
        if (value !== p.value) {
          p.value = value;
          p.el.textContent = label;
        }
        if (label.length !== p.chars || rescaled) {
          p.chars = label.length;
          p.el.style.width = `${hpPlateWidthPx(label.length, ARABIC, scale)}px`;
        }
      }
      if (!rescaled && p.obstacles === obstacles && sameSpot(p.from, s)) continue;
      p.obstacles = obstacles;
      Object.assign(p.from, s);
      const best = placeHpPlate(s, obstacles, 0, ARABIC, scale);
      let box = best.box;
      let side = best.side;
      if (!p.placedOnce || best.side === p.side) {
        p.wantSide = null; // a new plate, or its side is still the best: nothing to wait for
      } else {
        // Hysteresis: a side that is still clear (within the slack), or the
        // fallback a plate stood on with nothing clear, is kept until the
        // better one has been better for PLATE_SIDE_SETTLE_MS; a side that
        // was clear and is no longer is left at once.
        // A plate on the fallback keeps the fallback's own spot (moved off the chips) while it waits.
        const keep = p.sideClear
          ? plateOnSide(s, p.side, obstacles, 0, ARABIC, scale, PLATE_KEEP_SLACK_PX)
          : { ...fallbackPlate(s, obstacles, 0, ARABIC, scale), clear: false };
        if (keep.clear || !p.sideClear) {
          if (p.wantSide !== best.side) {
            p.wantSide = best.side;
            p.wantSince = now;
          }
          if (now - p.wantSince < PLATE_SIDE_SETTLE_MS) {
            box = keep.box;
            side = p.side;
          } else p.wantSide = null;
        } else p.wantSide = null;
      }
      if (!p.placedOnce || side !== p.side) p.sideClear = plateOnSide(s, side, obstacles, 0, ARABIC, scale).clear;
      p.placedOnce = true;
      p.box = box;
      if (side !== p.side) {
        p.side = side;
        p.el.dataset.side = side;
      }
      // Whole pixels keep the digits crisp; a still board writes nothing.
      const x = Math.round(box.x0);
      const y = Math.round(box.y0);
      if (x !== p.x || y !== p.y) {
        p.x = x;
        p.y = y;
        p.el.style.transform = `translate(${x}px, ${y}px)`;
      }
    }
    for (const [id, p] of this.plates) {
      if (seen.has(id)) continue;
      p.el.remove();
      this.plates.delete(id);
    }
  }

  /**
   * Thin to glass each plate that lies over one of `troops` (CSS px, the
   * first `n` of the list), so the figure shows behind the number; the digits
   * keep their full strength and their dark edge. The style sheet fades it.
   */
  thin(troops: readonly PxBox[], n: number = troops.length): void {
    for (const p of this.plates.values()) {
      const b = p.box;
      const m = p.glass ? PLATE_GLASS_SLACK_PX : 0; // a troop at the edge never makes it blink
      let over = false;
      for (let i = 0; i < n && !over; i++) {
        const t = troops[i];
        over = t.x0 < b.x1 + m && t.x1 > b.x0 - m && t.y0 < b.y1 + m && t.y1 > b.y0 - m;
      }
      if (over === p.glass) continue;
      p.glass = over;
      if (over) p.el.dataset.glass = "";
      else delete p.el.dataset.glass;
    }
  }

  /** The number a plate shows now (tests and tools). */
  label(id: number): string | null {
    return this.plates.get(id)?.el.textContent ?? null;
  }

  /** Where a plate stands now (CSS px from the canvas's top left), and on which side of its bar. */
  placed(id: number): { box: PxBox; side: PlateSide } | null {
    const p = this.plates.get(id);
    return p ? { box: p.box, side: p.side } : null;
  }

  /** Every plate's box now: damage numbers keep off them (fx/glyphs.ts). */
  boxes(): IterableIterator<PxBox> {
    return (function* (plates: Map<number, Plate>) {
      for (const p of plates.values()) yield p.box;
    })(this.plates);
  }

  /** Take every plate down (a new battle, leaving one). */
  clear(): void {
    this.update([]);
  }

  dispose(): void {
    this.clear();
    this.root.remove();
  }
}
