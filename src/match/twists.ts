/**
 * Round 11's party twists and the head start (S44), as the battle setups
 * they start (src/game/setup.ts). Pure: main.ts, the friend-game session
 * and Family turns build their battles from these, and the tests check
 * them.
 *
 * - The Big Finish (a Party mode): Sparks come three times as fast in the
 *   last regular minute instead of twice. Overtime is triple already.
 * - The lane shield of Rookie battles: in a trophy or party battle against
 *   the two gentlest computer levels (Warm-up and Friendly, the "Rookie"
 *   tiers), each side has one lane shield (src/game/shield.ts). Never in
 *   friend games, Family turns, the trail, puzzles, challenges, Four
 *   Banners, drafts, the daily battle or the Sandbox: those keep their own
 *   tuned rules.
 * - The head start: chosen by a grown-up (or by the friend who made a
 *   friend game), never given by the game on its own, and always shown on
 *   screen for both sides. Its side starts with more Sparks and its Sparks
 *   fill a little faster, the whole battle.
 */
import type { BattleSetup, SideSetup } from "../game/setup";
import type { Tier } from "./difficulty";
import type { GameMode } from "./modes";

/** The computer levels whose battles are Rookie battles (each side gets a lane shield). */
export const ROOKIE_TIERS: readonly Tier[] = ["practice", "rookie"];

/** A head start's size: 0 none, 1 a head start, 2 a big head start. */
export type HeadStart = 0 | 1 | 2;

/**
 * What each size gives its side: Sparks at the start (5 otherwise) and the
 * pace its bar fills at, times the battle's own (the clock's double and
 * triple still apply on top).
 */
export const HEAD_STARTS: Readonly<Record<1 | 2, Readonly<Required<Pick<SideSetup, "sparks" | "sparksRate">>>>> = Object.freeze({
  1: Object.freeze({ sparks: 7, sparksRate: 1.25 }),
  2: Object.freeze({ sparks: 10, sparksRate: 1.5 }),
});

/** Is `v` a head start size? */
export function isHeadStart(v: unknown): v is HeadStart {
  return v === 0 || v === 1 || v === 2;
}

/** One side's setup for a head start (undefined for none). */
export function headStartSide(size: HeadStart): SideSetup | undefined {
  return size === 0 ? undefined : { ...HEAD_STARTS[size] };
}

/** The head start a side's setup gives, by its Sparks (0 when it gives none of ours). */
export function headStartOf(side: SideSetup | undefined): HeadStart {
  if (!side) return 0;
  for (const size of [1, 2] as const) {
    const h = HEAD_STARTS[size];
    if (side.sparks === h.sparks && side.sparksRate === h.sparksRate) return size;
  }
  return 0;
}

/** Is this a Rookie battle (a battle against a Warm-up or Friendly computer)? */
export function isRookieTier(tier: Tier): boolean {
  return ROOKIE_TIERS.includes(tier);
}

/**
 * The setup a trophy or party battle starts with: the Big Finish's last
 * minute and a Rookie battle's lane shields. Undefined when it has neither
 * (an ordinary battle, bit for bit).
 */
export function ladderStart(mode: Pick<GameMode, "id" | "finale">, tier: Tier): BattleSetup | undefined {
  const finale = mode.finale === true;
  const shields = isRookieTier(tier) && mode.id !== "sandbox";
  if (!finale && !shields) return undefined;
  return {
    rules: {
      ...(finale ? { finalMinuteRate: 3 as const } : {}),
      ...(shields ? { laneShields: true } : {}),
    },
  };
}

/**
 * A friend game's setup (S44): the host may give the guest a head start.
 * The host is always the bottom side ("player"), the guest the top.
 */
export function friendStart(guestHeadStart: HeadStart): BattleSetup | undefined {
  const enemy = headStartSide(guestHeadStart);
  return enemy ? { enemy } : undefined;
}

/** A Family turn's setup: this member's head start, if one was chosen for them. */
export function familyStart(headStart: HeadStart): BattleSetup | undefined {
  const player = headStartSide(headStart);
  return player ? { player } : undefined;
}
