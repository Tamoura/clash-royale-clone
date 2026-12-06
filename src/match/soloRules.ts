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

/** The solo battle being played, as main.ts holds it (one place for its two questions below). */
export interface SoloNow {
  kind: BattleKind;
  /** The battle's ruleset: a party's (a Family turn's own) or the saved Battle setup's. */
  modeId: string;
  /** A battle that counts for nobody (S42: a Family turn, Teach a grown-up's guided battle). */
  guest: boolean;
  /** The Family turn being played: its own plan says who moves, whatever the saved Battle setup. */
  family: { kind: BattleKind; modeId: string } | null;
  /** An Adventure Trail battle: true when it is a puzzle (no computer); null for any other battle. */
  trailPuzzle: boolean | null;
  /**
   * The older Last battle tape being watched: its computer re-runs from the
   * tape, and that tape was only ever kept for a trophy battle it played
   * in, so it moves whatever the saved Battle setup says now.
   */
  legacyReplay?: boolean;
}

/** Does the computer opponent move this step (main.ts's frame loop asks every step)? */
export function computerMoves(s: SoloNow): boolean {
  if (s.legacyReplay) return true;
  if (s.family) return botPlays(s.family.kind, s.family.modeId);
  if (s.trailPuzzle !== null) return !s.trailPuzzle;
  return botPlays(s.kind, s.modeId);
}

/**
 * Settled like Sandbox: no trophies, gold, gifts, quests, Crown Pass,
 * achievements, first-steps count, coach tips or automatic level. A Family
 * turn and Teach a grown-up always; Sandbox where it applies.
 */
export function countsForNobody(s: Pick<SoloNow, "kind" | "modeId" | "guest">): boolean {
  return s.guest || sandboxApplies(s.kind, s.modeId);
}
