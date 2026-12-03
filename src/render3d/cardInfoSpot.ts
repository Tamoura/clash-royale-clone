/**
 * Where a hand card's info goes: the tip a mouse gets after resting on a
 * card, and the bubble a finger gets after holding a card still. Both are
 * one small box (name, Sparks cost, one line) that never covers the board:
 *
 * - Tall layout (the tray under the board): inside the tray, beside the
 *   card, on the side with more room. The finger or pointer stays on the
 *   card; the box covers the other cards, Next or KING while it is up, its
 *   foot at the card row's foot (over the cost droplets). When its words
 *   need more height there than the tray has (a 320 px phone, Golden Age,
 *   large text), the name first runs into the words on one flow (no line
 *   of its own), still beside the card. Only if that is still too tall
 *   does it go across the tray from the tray's top edge, over the Sparks
 *   rail and the hand: wider, so fewer lines, and still off the board
 *   (stacked, or run in when stacked is too tall); only when even that is
 *   too tall does it rise past the tray, by what it lacks.
 * - Wide layout (the hand panel beside the board): above the panel, over
 *   the scenery, when it fits there; else inside the panel, over the other
 *   row of cards.
 *
 * Pure math on page rectangles; render3d/hud.ts measures and applies it.
 */

export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export type InfoWhere = "beside" | "across" | "above" | "over";

/** "stack": the name and cost on their own line over the words; "run": the name runs into the words. */
export type InfoFlow = "stack" | "run";

export interface InfoSpot {
  /** Page px. */
  left: number;
  top: number;
  width: number;
  where: InfoWhere;
  flow: InfoFlow;
}

/** Between the box and the card (or the panel) it belongs to. */
export const INFO_GAP = 6;
/** Kept clear of the tray's and the screen's edges. */
export const INFO_EDGE = 6;
/** Never wider than this (a tablet's tray has room for a long line, which reads worse). */
export const INFO_MAX_W = 340;
/** Never narrower than this: beside a card on the smallest phone there are still two cards and KING. */
export const INFO_MIN_W = 120;
/** Narrower than this, the cost shows as the spark and its number (the words still read out). */
export const INFO_NARROW_W = 190;
/** A box beside the card may reach this far past the tray's top edge (the board's rim) before it goes across instead. */
export const INFO_RISE_SLIM = 8;
/** The cost droplets hang this far under a card; the box's foot may cover them. */
const DROPLET_HANG = 9;

/**
 * The box's spot. `heightFor(width, flow)` is the box's height at that
 * width and flow (it is measured: the words wrap). `rtl` breaks a tie
 * toward the reading end. `mirror` is the left-handed tray (S66): the tray
 * itself is mirrored, so the side with more room already follows it; the
 * tie flips too, so the mirrored tray's box is the exact mirror image.
 */
export function cardInfoSpot(
  mode: "tall" | "wide",
  tray: Box,
  card: Box,
  view: { w: number; h: number },
  heightFor: (width: number, flow: InfoFlow) => number,
  rtl = false,
  mirror = false,
): InfoSpot {
  if (mode === "wide") return wideSpot(tray, card, view, heightFor);
  const lo = Math.max(tray.left, 0) + INFO_EDGE;
  const hi = Math.min(tray.right, view.w) - INFO_EDGE;
  const leftRoom = card.left - INFO_GAP - lo;
  const rightRoom = hi - (card.right + INFO_GAP);
  const onRight = rightRoom === leftRoom ? rtl === mirror : rightRoom > leftRoom;
  const room = onRight ? rightRoom : leftRoom;
  if (room < INFO_MIN_W) {
    // No room beside the card (a hand that is not a row): the whole tray width, its foot on the tray's top.
    const width = Math.min(INFO_MAX_W, hi - lo);
    const h = heightFor(width, "stack");
    return { left: lo + (hi - lo - width) / 2, top: Math.max(INFO_EDGE, tray.top - INFO_GAP - h), width, where: "above", flow: "stack" };
  }
  const width = Math.min(INFO_MAX_W, room);
  const left = onRight ? card.right + INFO_GAP : card.left - INFO_GAP - width;
  const foot = Math.min(card.bottom + DROPLET_HANG, tray.bottom - 3);
  const besideAt = (flow: InfoFlow): InfoSpot => ({ left, top: Math.max(INFO_EDGE, foot - heightFor(width, flow)), width, where: "beside", flow });
  let beside = besideAt("stack");
  if (tray.top - beside.top <= INFO_RISE_SLIM) return beside;
  // Beside, with the name running into the words: one line shorter, and the
  // other cards, Next and the Sparks rail stay in view (across hides them all).
  const besideRun = besideAt("run");
  if (besideRun.top > beside.top) beside = besideRun;
  const besideRise = tray.top - beside.top;
  if (besideRise <= INFO_RISE_SLIM) return beside;
  // Across the tray, from its top edge down over the Sparks rail and the hand.
  const wide = Math.min(INFO_MAX_W, hi - lo);
  const acrossAt = (flow: InfoFlow): InfoSpot => ({
    left: lo + (hi - lo - wide) / 2,
    top: Math.max(INFO_EDGE, Math.min(tray.top + 1, foot - heightFor(wide, flow))),
    width: wide,
    where: "across",
    flow,
  });
  let across = acrossAt("stack");
  if (across.top < tray.top) {
    const run = acrossAt("run");
    if (run.top > across.top) across = run;
  }
  return tray.top - across.top < besideRise ? across : beside;
}

/**
 * Whether the box at `spot`, `height` px tall, overlaps `r` (page px). An
 * element that is not laid out (an empty rectangle) is never covered. The
 * tray's side column uses it (hud.ts): what the box covers there, the Next
 * card or the chat bubble, steps out of sight while the box is up, so
 * neither peeks out cut in half at the box's edge.
 */
export function infoCovers(spot: InfoSpot, height: number, r: Box): boolean {
  if (r.right <= r.left || r.bottom <= r.top) return false;
  return spot.left < r.right && spot.left + spot.width > r.left && spot.top < r.bottom && spot.top + height > r.top;
}

function wideSpot(
  panel: Box,
  card: Box,
  view: { w: number; h: number },
  heightFor: (width: number, flow: InfoFlow) => number,
): InfoSpot {
  const panelW = panel.right - panel.left;
  // Over the scenery above the panel: the panel's own width, its foot on the panel's top.
  const above = heightFor(panelW, "stack");
  if (panel.top - INFO_GAP - above >= INFO_EDGE) {
    return { left: panel.left, top: panel.top - INFO_GAP - above, width: panelW, where: "above", flow: "stack" };
  }
  // Inside the panel, over the cards on the other side of the held one.
  const width = Math.max(0, panelW - 2 * INFO_EDGE);
  const h = heightFor(width, "stack");
  const cardMid = (card.top + card.bottom) / 2;
  const panelMid = (panel.top + panel.bottom) / 2;
  const top =
    cardMid < panelMid
      ? Math.min(card.bottom + INFO_GAP, view.h - INFO_EDGE - h)
      : Math.max(INFO_EDGE, card.top - INFO_GAP - h);
  return { left: panel.left + INFO_EDGE, top, width, where: "over", flow: "stack" };
}
