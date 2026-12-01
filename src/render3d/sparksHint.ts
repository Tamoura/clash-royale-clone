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
import type { BattleState } from "../game/battle";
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
  step(battle: BattleState, side: Side, allowed: boolean): boolean {
    if (battle !== this.battle) {
      this.battle = battle;
      this.shown = 0;
      this.fullSince = null;
      this.armed = true;
    }
    const me = side === "player" ? battle.player : battle.enemy;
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
