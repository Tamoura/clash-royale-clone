/**
 * Where the Helper and Slower pace (S55) may be used, and how Slower pace
 * runs a battle, in one place: main.ts asks these at each battle start
 * and each frame, and the tests ask the same questions.
 *
 * Both are for solo battles only, and only for a player a grown-up allowed
 * them for (meta/helperSettings.ts). Where each one works:
 *
 * - Both: battles against the computer: trophy battles (party modes and
 *   Sandbox too), the daily battle, drafts, the warm-up, the Adventure
 *   Trail's battles (a Gatekeeper's too) and Four Banners. The computer
 *   plays as it always does; the Helper only defends for a child who has
 *   stopped, so a run is still the child's own.
 * - Slower pace only: attack puzzles, defense puzzles and card trials
 *   (Challenges), and the trail's puzzles. The Helper defends, and
 *   defending is what those puzzles ask the child to do (and an attack
 *   puzzle counts the cards played), so it would solve them; a slower
 *   clock solves nothing, it only gives time to think.
 * - Neither: friend games, Team up included (both players must meet the
 *   same game; a team game is never offered either one), Family
 *   turns (every turn must be fair to the others), Teach a grown-up (the
 *   child is the teacher), the guided first battle (the coach holds and
 *   frees the battle step by step), and anything being watched (a replay
 *   or a show-me clip plays at its own speed, and its moves are already
 *   on its tape).
 *
 * Slower pace changes only how fast the battle's steps are run on the
 * clock (SLOWER_PACE of normal speed): every step is the same step, with
 * the same moves at the same step numbers, so a slower battle ends exactly
 * as it would have at normal speed, and its replay (played at normal
 * speed) is the same battle.
 */
import type { SoloNow } from "./soloRules";

/** Slower pace: the battle runs at three quarters of its normal speed. */
export const SLOWER_PACE = 0.75;

/** The battle being started or played, as main.ts holds it. */
export interface AssistBattle extends Pick<SoloNow, "kind" | "guest" | "trailPuzzle"> {
  /** A friend game. */
  online: boolean;
  /** The guided first battle. */
  tutorial: boolean;
  /** A replay, a kept battle or a show-me clip is being watched. */
  watching: boolean;
}

/** Is this a battle either may be used in at all (solo, played, fair to nobody else)? */
function soloOwnBattle(b: AssistBattle): boolean {
  return !b.online && !b.guest && !b.tutorial && !b.watching;
}

/** May the Helper play in this battle (once a grown-up allowed it and the child left it on)? */
export function helperFits(b: AssistBattle): boolean {
  if (!soloOwnBattle(b)) return false;
  if (b.kind === "challenge") return false;
  if (b.trailPuzzle === true) return false;
  return true;
}

/** May Slower pace run this battle (once allowed and left on)? */
export function slowerFits(b: AssistBattle): boolean {
  return soloOwnBattle(b);
}

/**
 * How fast a solo battle's clock runs: a replay or clip at the speed its
 * pill shows, a Slower pace battle at SLOWER_PACE until it ends (the moment
 * on the field and the results come at their own speed), anything else at 1.
 */
export function clockRate(o: { watching: boolean; watchSpeed: number; slower: boolean; ended: boolean }): number {
  if (o.watching) return o.watchSpeed;
  return o.slower && !o.ended ? SLOWER_PACE : 1;
}

