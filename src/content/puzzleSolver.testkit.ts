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
