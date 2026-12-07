/**
 * Running an attack puzzle (S39), the same way in the game (main.ts) and in
 * the tests' scripted player: the battle is set up only with what a
 * challenge can already set up (both decks the puzzle's fixed deck, the
 * plain tower defenders, no King's ability, the enemy King's health), the
 * enemy troop waves come at their times, and after every step the goal
 * checker (meta/goals.ts) reads the battle. A verdict ends the battle the
 * way a survive challenge already ends: main.ts writes the result.
 *
 * No battle rule changes: the sim's own step, deploy and wave code run
 * unchanged, and nothing the battle code would refuse is let through.
 */
import { createBattle, deployCard, type BattleState } from "../game/battle";
import type { CardId } from "../game/cards";
import { applyWaves, type Challenge } from "../game/challenges";
import { BATTLE_DURATION } from "../game/sim";
import { prepareTutorialBattle } from "../game/tutorial";
import type { Puzzle } from "../content/puzzles";
import { GoalTracker, type GoalStatus } from "../meta/goals";

/**
 * A puzzle ends a second before the battle's own clock would end the match
 * (its 3:00), so the puzzle, not the match rules, says how it went. A
 * puzzle with no clock on screen never shows this time.
 */
export const PUZZLE_END_AT = BATTLE_DURATION - 1;

/** Seconds of battle time per step: main.ts's fixed step. */
export const PUZZLE_DT = 1 / 30;

/**
 * The challenge a puzzle runs as: its deck, waves and weakened King. Its
 * survive time never ends it (the goal checker does), so the screen keeps
 * the battle clock.
 */
export function puzzleChallenge(p: Puzzle): Challenge {
  return {
    id: p.id,
    name: p.name[0],
    nameAr: p.name[1],
    blurb: p.blurb[0],
    blurbAr: p.blurb[1],
    deck: [...p.deck],
    surviveFor: 1e9,
    waves: [...(p.waves ?? [])],
    goldReward: p.goldReward,
    stars: p.stars,
    enemyKingHp: p.enemyKingHp,
    ...(p.setup ? { setup: p.setup } : {}),
  };
}

/** A fresh battle for the puzzle: both towers' plain defenders, no King's ability, the weakened King. */
export function createPuzzleBattle(p: Puzzle): BattleState {
  const b = createBattle(
    [...p.deck],
    [...p.deck],
    {},
    1,
    { player: "princess", enemy: "princess" },
    { player: null, enemy: null },
  );
  // The challenge format's own setup step (the guided battle's weakened King).
  prepareTutorialBattle(b, puzzleChallenge(p));
  return b;
}

/** One go at a puzzle: its battle, its waves and its goal. */
export class PuzzleRun {
  readonly puzzle: Puzzle;
  readonly battle: BattleState;
  readonly challenge: Challenge;
  readonly tracker: GoalTracker;
  private readonly cursor = { next: 0 };

  constructor(puzzle: Puzzle, battle: BattleState = createPuzzleBattle(puzzle)) {
    this.puzzle = puzzle;
    this.battle = battle;
    this.challenge = puzzleChallenge(puzzle);
    const rules = puzzle.goal.rules ?? {};
    const within = Math.min(rules.withinSeconds ?? PUZZLE_END_AT, PUZZLE_END_AT);
    this.tracker = new GoalTracker({ aim: puzzle.goal.aim, rules: { ...rules, withinSeconds: within } });
  }

  /** May this card be played now (an allowed card, with plays left)? */
  allows(cardId: CardId): boolean {
    return this.tracker.allows(cardId);
  }

  /** A card the game put down itself (main.ts deploys, then tells the run). */
  notePlay(cardId: CardId): void {
    this.tracker.notePlay(cardId);
  }

  /** Play a card the way the game does: refused when the puzzle or the battle says no. */
  play(cardId: CardId, x: number, y: number): boolean {
    if (!this.allows(cardId)) return false;
    if (!deployCard(this.battle, "player", cardId, x, y)) return false;
    this.notePlay(cardId);
    return true;
  }

  /**
   * After each battle step: the waves that are due, then the goal. A
   * verdict ends the battle (won: the player; missed: the other side), with
   * the crowns as they stand.
   */
  afterStep(): GoalStatus {
    const b = this.battle;
    if (!b.result) applyWaves(b, this.challenge, this.cursor);
    const v = this.tracker.check(b);
    if (v.state !== "playing" && !b.result) {
      const winner = v.state === "won" ? "player" : "enemy";
      b.result = { winner, playerCrowns: b.player.crowns, enemyCrowns: b.enemy.crowns };
      b.events.push({ type: "finish", winner });
    }
    return v;
  }

  /** The verdict so far. */
  get status(): GoalStatus {
    return this.tracker.settled ?? { state: "playing" };
  }
}

/** The puzzle being played on this screen (one at a time), or null. */
let current: PuzzleRun | null = null;

/** main.ts: a puzzle starts (or null: another battle does). */
export function setCurrentPuzzle(run: PuzzleRun | null): void {
  current = run;
}

/** The puzzle `battle` is, or null when it is any other battle. */
export function puzzleFor(battle: BattleState | null | undefined): PuzzleRun | null {
  return current && battle && current.battle === battle ? current : null;
}
