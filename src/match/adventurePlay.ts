/**
 * An Adventure Trail battle being played (S38), and what its end means: the
 * win is recorded (any win opens the next battle), its banner marks are
 * kept, the first win pays its gold (and a harder version's first win a
 * little more), a Gatekeeper beaten the first time gives its look, and a
 * try that missed is counted so a gentler try is offered after two. A miss
 * costs nothing.
 *
 * main.ts starts the battle and tells this module (setCurrentTrail); the
 * match settlement (match/rewards.ts) calls settleTrail once at the end;
 * the results screen reads trailResult.
 */
import type { BattleState } from "../game/battle";
import {
  HARD_GOLD,
  gatekeeperById,
  trailBattle,
  type Gatekeeper,
  type MarkId,
  type TrailBattle,
} from "../content/adventure";
import { battleAfter, gentleOffered, loadAdventure, nextBattle, noteTrailMiss, recordTrailWin } from "../meta/adventureProgress";
import { defaultKV, type KV } from "../meta/kv";
import type { TrailRun, TrailVariant } from "./adventureRun";

/** The trail battle on screen (one at a time), or null. */
let current: TrailRun | null = null;

/** main.ts: a trail battle starts (or null: another battle does). */
export function setCurrentTrail(run: TrailRun | null): void {
  current = run;
}

/** The trail run `battle` is, or null when it is any other battle. */
export function trailFor(battle: BattleState | null | undefined): TrailRun | null {
  return current && battle && current.battle === battle ? current : null;
}

/** What a finished trail battle meant, for the results screen. */
export interface TrailResult {
  battle: TrailBattle;
  variant: TrailVariant;
  won: boolean;
  /** Every mark this battle can give, and whether this win earned it. */
  marks: { id: MarkId; earned: boolean }[];
  /** Marks earned for the first time now. */
  newMarks: MarkId[];
  /** Gold paid now (a first win, a harder version's first win). */
  gold: number;
  /** The first win of this battle (the next one opened now). */
  first: boolean;
  /** The battle after it, open now (null at the trail's end or after a miss). */
  next: TrailBattle | null;
  /** A Gatekeeper beaten for the first time (their look is given). */
  gate: Gatekeeper | null;
  /** The whole trail is won now, for the first time. */
  finished: boolean;
  /** A miss: the gentler try is offered now. */
  gentle: boolean;
}

const results = new WeakMap<BattleState, TrailResult>();

/** Every mark a battle can give: its extra goals, then the harder version. */
export function possibleMarks(b: TrailBattle): MarkId[] {
  return [...b.extras.map((g) => g.kind), "hard"];
}

/**
 * Settle the trail battle `battle` (once; later calls return the first
 * answer). `pay` adds gold to the player's purse. Null when it is not a
 * trail battle.
 */
export function settleTrail(battle: BattleState, pay: (gold: number) => void, kv: KV | null = defaultKV()): TrailResult | null {
  const done = results.get(battle);
  if (done) return done;
  const run = trailFor(battle);
  if (!run) return null;
  const b = run.trail;
  const variant = run.setup.variant;
  const won = run.won;
  const earned = run.marks();
  const marks = possibleMarks(b).map((id) => ({ id, earned: earned.includes(id) }));
  let out: TrailResult;
  if (won) {
    const before = loadAdventure(kv);
    const wasFinished = before.won.length > 0 && nextBattle(before) === null;
    const w = recordTrailWin(b.id, variant === "hard", earned, kv);
    const gold = (w.first ? b.gold : 0) + (w.firstHard ? HARD_GOLD : 0);
    if (gold > 0) pay(gold);
    const after = loadAdventure(kv);
    out = {
      battle: b,
      variant,
      won,
      marks,
      newMarks: w.newMarks,
      gold,
      first: w.first,
      next: battleAfter(b.id, after),
      gate: w.first && b.gate ? gatekeeperById(b.gate) : null,
      finished: !wasFinished && after.won.length > 0 && nextBattle(after) === null,
      gentle: false,
    };
  } else {
    noteTrailMiss(b.id, kv);
    out = {
      battle: b,
      variant,
      won,
      marks: marks.map((m) => ({ ...m, earned: false })),
      newMarks: [],
      gold: 0,
      first: false,
      next: null,
      gate: null,
      finished: false,
      gentle: gentleOffered(b.id, loadAdventure(kv)),
    };
  }
  results.set(battle, out);
  return out;
}

/** The settled result of a trail battle, or null. */
export function trailResult(battle: BattleState | null | undefined): TrailResult | null {
  return battle ? (results.get(battle) ?? null) : null;
}

/** What Play again does after this battle: the next battle after a win, else the same battle again. */
export function againTarget(r: TrailResult): { battle: TrailBattle; variant: TrailVariant } {
  if (r.won && r.next) return { battle: r.next, variant: "normal" };
  return { battle: r.battle, variant: r.variant };
}

/** A battle by id, for the screens (undefined ids are ignored). */
export function battleById(id: string): TrailBattle | null {
  return trailBattle(id) ?? null;
}
