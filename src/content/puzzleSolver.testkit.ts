/**
 * The tests' scripted player for the attack puzzles: it plays a list of
 * moves through the same run the game uses (match/puzzleRun.ts), each move
 * as soon as its time has come and the card is in hand with the Sparks for
 * it, as a child would wait for the bar. Deterministic: the same moves give
 * the same battle every time.
 */
import { getCard, type CardId } from "../game/cards";
import { tick as tickSim } from "../game/sim";
import { stateChecksum } from "../net/checksum";
import type { GoalStatus } from "../meta/goals";
import { PUZZLE_DT, PuzzleRun } from "../match/puzzleRun";
import type { Puzzle } from "./puzzles";

export interface Move {
  /** Not before this battle time (seconds). */
  at: number;
  card: CardId;
  x: number;
  y: number;
}

export interface Outcome {
  status: GoalStatus;
  /** Battle time when it ended. */
  time: number;
  /** Moves that went down. */
  played: number;
  crowns: number;
  /** The battle's checksum at the end (the same moves give the same number). */
  sum: number;
}

/** A player: called before every battle step, it may play cards through the run. */
export type Player = (run: PuzzleRun) => void;

/** Run the puzzle with `player` until the verdict (or `maxSeconds`). */
export function runPuzzle(p: Puzzle, player: Player, maxSeconds = 200): Outcome & { run: PuzzleRun } {
  const run = new PuzzleRun(p);
  const b = run.battle;
  while (run.status.state === "playing" && b.time < maxSeconds) {
    // Cards go down between steps, as the game's input does.
    player(run);
    tickSim(b, PUZZLE_DT);
    run.afterStep();
  }
  return { status: run.status, time: b.time, played: run.tracker.plays.length, crowns: b.player.crowns, sum: stateChecksum(b), run };
}

/** A scripted player: `moves` in order, each once its time has come and the card can go down. */
export function scripted(moves: readonly Move[]): Player {
  let next = 0;
  return (run) => {
    while (next < moves.length && run.battle.time >= moves[next].at) {
      const m = moves[next];
      if (!run.play(m.card, m.x, m.y)) return; // not yet: wait for the Sparks (or the card)
      next++;
    }
  };
}

/**
 * A child who follows a plan (round 11): the moves in order, but starting
 * after a look at the start card (0.5 to 3.5 s), waiting 0.6 to 3.1 s after
 * each card, and dropping each one up to 0.6 tiles off the spot. Seeded.
 */
export function childLike(moves: readonly Move[], seed: number): Player {
  let a = (seed * 2654435761 + 99) >>> 0;
  const rnd = (): number => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const plan = moves.map((m) => ({ ...m, x: m.x + (rnd() - 0.5) * 1.2, y: m.y + (rnd() - 0.5) * 1.2, gap: 0.6 + rnd() * 2.5 }));
  let next = 0;
  let ready = 0.5 + rnd() * 3;
  return (run) => {
    const t = run.battle.time;
    if (next >= plan.length || t < Math.max(ready, plan[next].at)) return;
    const m = plan[next];
    if (run.play(m.card, m.x, m.y)) {
      next++;
      ready = t + m.gap;
    }
  };
}

/**
 * A slower child who follows a plan (round 11): like childLike, but each
 * card also waits up to `reactMax` seconds after it could go down (in hand,
 * Sparks enough), as a child who watches the field before the next card.
 * The look at the start card is longer too (0.5 to 8.5 s). Seeded.
 */
export function slowChild(moves: readonly Move[], seed: number, reactMax = 5): Player {
  let a = (seed * 2654435761 + 7) >>> 0;
  const rnd = (): number => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const plan = moves.map((m) => ({ ...m, x: m.x + (rnd() - 0.5) * 1.2, y: m.y + (rnd() - 0.5) * 1.2, gap: 0.6 + rnd() * 2.5, react: rnd() * reactMax }));
  let next = 0;
  let ready = 0.5 + rnd() * 8;
  let playAt = -1;
  return (run) => {
    const b = run.battle;
    if (next >= plan.length || b.time < Math.max(ready, plan[next].at)) return;
    const m = plan[next];
    if (!b.player.hand.cards.includes(m.card) || b.player.elixir.amount < getCard(m.card).cost) {
      playAt = -1;
      return;
    }
    if (playAt < 0) playAt = b.time + m.react;
    if (b.time < playAt) return;
    if (run.play(m.card, m.x, m.y)) {
      next++;
      ready = b.time + m.gap;
      playAt = -1;
    }
  };
}

/** Play `moves` in order; stop at the verdict (or after `maxSeconds`). */
export function playPuzzle(p: Puzzle, moves: readonly Move[], maxSeconds = 200): Outcome {
  const { run: _run, ...out } = runPuzzle(p, scripted(moves), maxSeconds);
  return out;
}

/** Which card a naive player reaches for first. */
export type NaiveStyle = "hand" | "cheap" | "big";

/**
 * A child who has not worked the puzzle out: every half second, the first
 * allowed card that can go down (in hand order, cheapest first, or the
 * biggest they can pay for, waiting for it), troops just behind the bridge
 * of `lane`, spells on that lane's enemy tower.
 */
export function naive(style: NaiveStyle, lane: "left" | "right"): Player {
  const x = lane === "left" ? 3.5 : 14.5;
  let wait = 0;
  return (run) => {
    if (run.battle.time < wait) return;
    wait = run.battle.time + 0.5;
    const b = run.battle;
    const hand = b.player.hand.cards.filter((c) => run.allows(c));
    const cost = (c: CardId): number => getCard(c).cost;
    const order =
      style === "cheap" ? [...hand].sort((a, c) => cost(a) - cost(c)) : style === "big" ? [...hand].sort((a, c) => cost(c) - cost(a)) : hand;
    if (style === "big" && order.length && cost(order[0]) > b.player.elixir.amount) return;
    for (const c of order) {
      const spell = getCard(c).kind === "spell";
      if (run.play(c, x, spell ? 6.5 : 18.5)) return;
    }
  };
}

/**
 * A near-random child who keeps to the card rule (the review's "gated
 * random child"): now and then (every 0.6 to 2 seconds, seeded) the first
 * allowed card in hand it can pay for, at a random bridge, troops just
 * behind it, spells on that lane's enemy tower. Deterministic per seed.
 */
export function randomChild(seed: number): Player {
  let a = (seed * 2654435761 + 12345) >>> 0;
  const rnd = (): number => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  let wait = 0.5 + rnd() * 1.5;
  return (run) => {
    const b = run.battle;
    if (b.time < wait) return;
    wait = b.time + 0.6 + rnd() * 1.4;
    const hand = b.player.hand.cards.filter((c) => run.allows(c) && getCard(c).cost <= b.player.elixir.amount);
    if (hand.length === 0) return;
    const c = hand[Math.floor(rnd() * hand.length)];
    const x = rnd() < 0.5 ? 3.5 : 14.5;
    const spell = getCard(c).kind === "spell";
    run.play(c, x + (rnd() - 0.5), spell ? 6.5 : 18 + rnd() * 4);
  };
}
