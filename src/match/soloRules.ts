/**
 * Who plays the top side of a solo battle, in one place: main.ts's frame
 * loop asks this every step, and the tests ask the same question of each
 * battle a feature starts (Family turns must meet a real, playing
 * opponent: the review found one that never moved).
 */
import type { BattleKind } from "../app/hooks";

/**
 * Does the computer opponent take its turns? Not in Sandbox (the bot
 * sleeps; the towers still defend) and not in a challenge (its scripted
 * waves are the opponent). Every other solo battle: yes.
 */
export function botPlays(kind: BattleKind, modeId: string): boolean {
  // Round 9's own battles always meet their computer (a trail puzzle has
  // none: main.ts asks the trail first).
  if (kind === "adventure" || kind === "banners") return true;
  return modeId !== "sandbox" && kind !== "challenge";
}

/**
 * Does the saved Battle setup's Sandbox make this battle practice (the bot
 * sleeps, nothing counts, Leave is free)? Sandbox is a trophy-battle setup:
 * an Adventure Trail battle (S38) or a Four Banners battle (S41) plays and
 * counts as itself whatever the setup says, or a run could be won against
 * a sleeping computer.
 */
export function sandboxApplies(kind: BattleKind, modeId: string): boolean {
  return modeId === "sandbox" && kind !== "adventure" && kind !== "banners";
}
