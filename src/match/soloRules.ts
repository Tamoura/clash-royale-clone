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
  return modeId !== "sandbox" && kind !== "challenge";
}
