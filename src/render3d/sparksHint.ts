/**
 * "Sparks full! Play a card!": a gentle hint for new players whose Sparks
 * sit at a full bar, so the ones that keep arriving are not wasted. The
 * full bar already pulses and drips a soft sound; this names what to do.
 *
 * Kept small on purpose, so it never nags or rushes:
 * - only in a player's first SPARKS_HINT_BATTLES battles (main.ts decides,
 *   with the Settings switch);
 * - only after the bar has sat full for SPARKS_HINT_AFTER seconds of play;
 * - at most SPARKS_HINT_PER_BATTLE times a battle, and the second time only
 *   after the bar dropped and filled up again;
 * - never in Double Sparks (or any faster mode) or overtime, when the bar
 *   fills too fast for a hint to help.
 *
 * Pure: no DOM. The Hud draws the words and pulses the cheapest card.
 */
import type { Side } from "../game/arena";
import { seatState, type BattleState, type Seat } from "../game/battle";
import { ELIXIR_MAX } from "../game/elixir";
import { effectiveElixirMultiplier } from "../game/sim";
import { tr } from "../ui/i18n";
import type { HandSlotModel } from "./hudModel";

/** Seconds of play at a full bar before the hint. */
export const SPARKS_HINT_AFTER = 3;
/** Hints a battle at most. */
export const SPARKS_HINT_PER_BATTLE = 2;
/** A player sees the hint in this many first battles. */
export const SPARKS_HINT_BATTLES = 10;
/** How long the words stay up (ms). */
export const SPARKS_HINT_MS = 3500;

export function sparksHintText(): string {
  return tr("Sparks full! Play a card!", "الشرارات ممتلئة! العب بطاقة!");
}

/**
 * The hint's two parts: why ("Sparks full!") and what to do ("Play a
 * card!"). At the hand's end (a phone, where the middle is taken) only what
 * to do shows, beside the full bar that says why; both are read out.
 */
export function sparksHintParts(): [why: string, what: string] {
  return [tr("Sparks full!", "الشرارات ممتلئة!"), tr("Play a card!", "العب بطاقة!")];
}

/**
 * Where the words sit over the board, in the order tried: centred over the
 * hand, or (in two short lines) at its left or right end. On a phone the
 * centre spot can lie over your own King tower's health number; the Hud
 * takes the first spot that covers no tower number.
 */
export type HintSpot = "center" | "start" | "end";
export const HINT_SPOTS: readonly HintSpot[] = ["center", "start", "end"];

/** A box in page px. */
export interface HintBox {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** Whether two boxes overlap (touching edges do not). */
export const meets = (a: HintBox, b: HintBox): boolean => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

/**
 * The first spot whose box (`boxAt(spot)`) meets none of the tower
 * numbers `plates`; null when every spot meets one (a 320 px phone with
 * the largest text, where no spot is free): the words then wait out of
 * sight and the cheapest card's pulse and the full bar say it alone. It
 * used to fall back to the middle, over your King's number.
 */
export function pickHintSpot(boxAt: (spot: HintSpot) => HintBox, plates: readonly HintBox[]): HintSpot | null {
  for (const spot of HINT_SPOTS) {
    const box = boxAt(spot);
    if (!plates.some((p) => meets(box, p))) return spot;
  }
  return null;
}

/** A hint at the hand's end is never narrower than this (its two short lines still fit). */
export const HINT_SIDE_MIN_W = 80;
/** Kept between a hint at the hand's end and a tower number beside it (px). */
export const HINT_PLATE_GAP = 4;

/**
 * How wide a hint at the hand's end may be so it stops short of the tower
 * numbers it would reach across (its outer edge, `anchor`, stays put): the
 * room up to the nearest one in its row, or null when none is in its way
 * or the room left is under HINT_SIDE_MIN_W. Narrower, its words take
 * another line; the Hud measures it again and checks it once more.
 */
export function sideRoom(box: HintBox, anchor: "left" | "right", plates: readonly HintBox[], gap = HINT_PLATE_GAP): number | null {
  const inWay = plates.filter((p) => meets(box, p));
  if (inWay.length === 0) return null;
  const room = anchor === "left" ? Math.min(...inWay.map((p) => p.x0)) - gap - box.x0 : box.x1 - (Math.max(...inWay.map((p) => p.x1)) + gap);
  return room >= HINT_SIDE_MIN_W ? room : null;
}

/** Counts the time at a full bar and says when to show the hint. */
export class SparksHintClock {
  private battle: BattleState | null = null;
  private shown = 0;
  private fullSince: number | null = null;
  /** The bar has dropped below full since the last hint (or none was shown yet). */
  private armed = true;

  /** Hints shown in the current battle. */
  get count(): number {
    return this.shown;
  }

  /**
   * Feed one frame of `battle` for the local `side`. `allowed` is the
   * player's switch and the early-battles rule. True on the one frame the
   * hint should appear.
   */
  step(battle: BattleState, side: Side, allowed: boolean, seat: Seat = 0): boolean {
    if (battle !== this.battle) {
      this.battle = battle;
      this.shown = 0;
      this.fullSince = null;
      this.armed = true;
    }
    // A team game's friend (S44): their own bar.
    const me = seatState(battle, side, seat) ?? (side === "player" ? battle.player : battle.enemy);
    const full = me.elixir.amount >= ELIXIR_MAX && !battle.result;
    if (!full) {
      this.fullSince = null;
      this.armed = true;
      return false;
    }
    if (this.fullSince === null) this.fullSince = battle.time;
    if (!allowed || !this.armed || this.shown >= SPARKS_HINT_PER_BATTLE) return false;
    // Double Sparks and overtime fill the bar too fast for a hint to help.
    if (battle.overtime || effectiveElixirMultiplier(battle) >= 2) return false;
    if (battle.time - this.fullSince < SPARKS_HINT_AFTER) return false;
    this.shown++;
    this.armed = false;
    return true;
  }
}

/** The hand slot to pulse: the cheapest card that can be played now (the first of a tie), or -1. */
export function cheapestPlayable(hand: readonly HandSlotModel[]): number {
  let best = -1;
  for (let i = 0; i < hand.length; i++) {
    const s = hand[i];
    if (!s.affordable || s.cost === null) continue;
    if (best < 0 || s.cost < (hand[best].cost as number)) best = i;
  }
  return best;
}
