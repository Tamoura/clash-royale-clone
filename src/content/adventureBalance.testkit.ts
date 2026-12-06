/**
 * The tests' player for the Adventure Trail (S38): the game's own bot on
 * the child's side, at a typical child's level for that part of the trail
 * (adventure.ts TYPICAL_SKILL) with a typical deck for it (TYPICAL_DECKS),
 * against the battle's computer player, through the same run the game uses
 * (match/adventureRun.ts). Puzzle battles are played by scripted moves or
 * by the attack puzzles' naive players instead.
 *
 * Deterministic: a seed gives the same battle every time.
 */
import type { CardId } from "../game/cards";
import { createBot, tickBot } from "../game/bot";
import { BATTLE_DURATION, OVERTIME_DURATION, tick } from "../game/sim";
import { stateChecksum } from "../net/checksum";
import { levelProfile, STARTER_LOADOUT, TrailRun, trailSetup, type TrailVariant } from "../match/adventureRun";
import { PUZZLE_DT } from "../match/puzzleRun";
import type { MarkId, TrailBattle } from "./adventure";
import { naive, type Move, type NaiveStyle } from "./puzzleSolver.testkit";

const DT = 1 / 30;
const END = BATTLE_DURATION + OVERTIME_DURATION + 1;

export interface TrailOutcome {
  won: boolean;
  /** The battle's winner ("draw" for a draw, "none" if it never ended). */
  winner: string;
  crowns: number;
  marks: MarkId[];
  time: number;
  sum: number;
}

/** One bot battle: the child's bot (deck, skill) against the battle's computer, seeded. */
export function playBotBattle(
  b: TrailBattle,
  variant: TrailVariant,
  deck: readonly CardId[],
  skill: number,
  seed: number,
  gentleSteps = 1,
): TrailOutcome {
  const setup = trailSetup(b, variant, { deck, ...STARTER_LOADOUT }, gentleSteps);
  const run = new TrailRun(setup);
  const battle = run.battle;
  const kid = createBot(1000 + seed * 7, { ...levelProfile(skill), side: "player" });
  const foe = createBot(5000 + seed * 13, setup.profile!);
  while (!battle.result && battle.time < END) {
    tickBot(battle, kid, DT);
    tick(battle, DT);
    tickBot(battle, foe, DT);
    run.afterStep();
    battle.events.length = 0;
  }
  return {
    won: run.won,
    winner: battle.result?.winner ?? "none",
    crowns: battle.player.crowns,
    marks: run.marks(),
    time: battle.time,
    sum: stateChecksum(battle),
  };
}

/** The share of `seeds` seeded battles the child's bot wins. */
export function winRate(
  b: TrailBattle,
  variant: TrailVariant,
  deck: readonly CardId[],
  skill: number,
  seeds: number,
  first = 0,
  gentleSteps = 1,
): number {
  let wins = 0;
  for (let i = 0; i < seeds; i++) if (playBotBattle(b, variant, deck, skill, first + i, gentleSteps).won) wins++;
  return wins / seeds;
}

/**
 * Seeds never used to tune the trail's levels (those were 0 to 339): the
 * checks of the gentlest try and of a ground-only deck play on these, so
 * their bands are not fitted to the battles they measure.
 */
export const FRESH_SEEDS = 700;

/** A child playing about like the Friendly computer (the ladder's level 1), who has not got better along the trail. */
export const FRIENDLY_CHILD = 1;

/** A deck with no card that hits flyers (the review's ground-only deck). */
export const GROUND_DECK: readonly CardId[] = ["knight", "giant", "mini-pekka", "valkyrie", "hog-rider", "prince", "fireball", "skeletons"];

/** The gentlest try the trail offers wins at least this often, for a Friendly-level child and for a ground-only deck. */
export const GENTLEST_MIN = 0.35;

/** A puzzle player: called before every step, it may play cards through the run. */
export type TrailPlayer = (run: TrailRun) => void;

/** Run a puzzle battle with `player` until it ends. */
export function playPuzzleBattle(b: TrailBattle, variant: TrailVariant, player: TrailPlayer, maxSeconds = 200): TrailOutcome {
  const setup = trailSetup(b, variant, { deck: b.puzzle!.deck, ...STARTER_LOADOUT });
  const run = new TrailRun(setup);
  const battle = run.battle;
  while (!run.over && battle.time < maxSeconds) {
    player(run);
    tick(battle, PUZZLE_DT);
    run.afterStep();
    battle.events.length = 0;
  }
  return {
    won: run.won,
    winner: battle.result?.winner ?? "none",
    crowns: battle.player.crowns,
    marks: run.marks(),
    time: battle.time,
    sum: stateChecksum(battle),
  };
}

/** Scripted moves for a puzzle battle, each once its time has come and the card can go down. */
export function scriptedTrail(moves: readonly Move[]): TrailPlayer {
  let next = 0;
  return (run) => {
    while (next < moves.length && run.battle.time >= moves[next].at) {
      const m = moves[next];
      if (!run.puzzle!.play(m.card, m.x, m.y)) return; // not yet: wait for the Sparks (or the card)
      next++;
    }
  };
}

/** The attack puzzles' naive player, on a trail puzzle. */
export function naiveTrail(style: NaiveStyle, lane: "left" | "right"): TrailPlayer {
  const inner = naive(style, lane);
  return (run) => inner(run.puzzle!);
}

/** Seeded runs per measure: enough to tell a wall or a walkover from bad luck. */
export const SEEDS = { normal: 32, gate: 40, hard: 16, gentle: 12, starter: 12 } as const;

/** Every measure of a bot battle, for a typical child in its part of the trail. */
export interface BattleRates {
  /** The typical deck, the battle as it is. */
  normal: number;
  /** The harder version. */
  hard: number;
  /** The gentler try (offered after two misses). */
  gentle: number;
  /** Only the starter deck (a child who has found no new card yet). */
  starter: number;
}

export function battleRates(b: TrailBattle, deck: readonly CardId[], starter: readonly CardId[], skill: number): BattleRates {
  return {
    normal: winRate(b, "normal", deck, skill, b.gate ? SEEDS.gate : SEEDS.normal),
    hard: winRate(b, "hard", deck, skill, SEEDS.hard, 100),
    gentle: winRate(b, "gentle", deck, skill, SEEDS.gentle, 200),
    starter: winRate(b, "normal", starter, skill, SEEDS.starter, 300),
  };
}

/**
 * The bands every bot battle must sit in (rates for a typical child):
 * winnable and not a wall, not a walkover, a harder version that is harder
 * but still winnable, a gentler try that is gentler, and never a wall for
 * a child with only the starter deck.
 */
export const BANDS = {
  battle: [0.35, 0.92],
  gate: [0.4, 0.85],
  hard: 0.12,
  /** The harder version wins no more than this over the battle itself (seed noise). */
  hardOver: 0.05,
  gentleMin: 0.5,
  /** The gentler try wins no less than this under the battle itself (seed noise). */
  gentleUnder: 0.08,
  starter: 0.2,
  /** Each Gatekeeper is beaten no more than this much more often than the one before (seed noise). */
  gateRise: 0.06,
  /** From the first Gatekeeper to the last, the curve falls at least this much. */
  gateFall: 0.1,
  /** The last Gatekeeper is beaten at most this often: never a walkover at the end. */
  lastGate: 0.65,
} as const;

/** A rate as a whole percent, for the messages and the report. */
export const pct = (r: number): string => `${Math.round(r * 100)}%`;
