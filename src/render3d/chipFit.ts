/**
 * The phase chip under the clock must never cover a tower's health bar
 * (in overtime the next tower to fall wins, so the far bars matter most).
 * On a small phone, or with big text, the whole chip does not fit above
 * the far side towers' bars, so it sheds what matters least, one step at
 * a time, until it fits:
 *
 *   0. everything: the picture and the Sparks rate, the rule that wins,
 *      and how a tie is broken;
 *   1. the tie line goes (screen readers still read it);
 *   2. in overtime the Sparks rate goes too (the Sparks bar's own tag says
 *      x3), so the picture sits beside the rule that wins;
 *   3. the words a step smaller (never under the 12 px floor).
 *
 * Pure: the HUD measures the chip at each step and asks the scene where
 * the bars are (render3d/hud.ts fitChip).
 */

/** How many steps the chip has (data-fit 0..CHIP_FIT_LEVELS-1 in styles/hud.css). */
export const CHIP_FIT_LEVELS = 4;
/** Room the chip keeps above a bar (CSS px). */
export const CHIP_FIT_GAP_PX = 3;
/** How often the HUD checks the fit again while a chip shows (ms). */
export const CHIP_FIT_MS = 2000;

/** A box in page px. */
export interface FitBox {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

/**
 * The lowest bar top under a chip `box` (page px): the top of every bar
 * that shares some of the chip's columns and sits below the chip's top.
 * Null when no bar is under it.
 */
export function chipFloor(box: FitBox, bars: readonly FitBox[]): number | null {
  let floor: number | null = null;
  for (const b of bars) {
    if (b.x1 <= box.x0 || b.x0 >= box.x1) continue;
    if (b.y0 < box.y0) continue;
    floor = floor === null ? b.y0 : Math.min(floor, b.y0);
  }
  return floor;
}

/**
 * The first step at which the chip ends at least CHIP_FIT_GAP_PX above the
 * bars under it. `measure(level)` draws the chip at that step and returns
 * its box; `floorFor(box)` is the top of the bars under that box (null:
 * none). When no step fits, the last (the smallest chip).
 */
export function chipFitLevel(
  measure: (level: number) => FitBox,
  floorFor: (box: FitBox) => number | null,
  levels: number = CHIP_FIT_LEVELS,
): number {
  for (let level = 0; level < levels; level++) {
    const box = measure(level);
    const floor = floorFor(box);
    if (floor === null || box.y1 <= floor - CHIP_FIT_GAP_PX) return level;
  }
  return levels - 1;
}
