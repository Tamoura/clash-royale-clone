/**
 * Battle goals (S39): what a child is asked to do in a battle, and a checker
 * that says whether they have done it, read from the battle state alone.
 *
 * The battle rules (src/game) are locked, so nothing here changes a battle:
 * the checker only looks. A caller that runs the battle (main.ts for the
 * attack puzzles, the tests' scripted player, later the Adventure Trail's
 * extra goals) asks `check()` after each step and decides what to do with
 * the answer. For the puzzles, main.ts ends the battle on "won" or "lost",
 * the same way it already ends a survive challenge.
 *
 * A goal is an aim and some rules on the way:
 * - aims: knock down a side tower (left, right or either), reach a number
 *   of crowns (three crowns is the King falling), or keep every tower
 *   standing for a while (the survive challenges' goal, for reuse);
 * - rules: play only these cards, play at most this many cards, keep every
 *   tower of your own standing, and reach the aim by a battle time. No rule
 *   shows a countdown: the time rule is for callers that want one, and the
 *   puzzles do not use it.
 *
 * "Left" and "right" are as the goal's side sees the board: the player at
 * the bottom sees the tower at the lower x on their left; a friend game's
 * guest sees the board turned round.
 */
import { ARENA_WIDTH, opposite, type Side } from "../game/arena";
import type { BattleState, Entity } from "../game/battle";
import type { CardId } from "../game/cards";

export type Lane = "left" | "right";

/** What must happen. */
export type GoalAim =
  /** Knock down a side tower: that lane's, or either one. */
  | { kind: "tower"; lane: Lane | "any" }
  /** Reach this many crowns (3: the King falls). */
  | { kind: "crowns"; count: 1 | 2 | 3 }
  /** Keep all three of your towers standing until this battle time (seconds). */
  | { kind: "survive"; seconds: number };

/** Rules on the way to the aim. Every one is optional. */
export interface GoalRules {
  /** Only these cards may be played. */
  onlyCards?: readonly CardId[];
  /** At most this many cards in all. */
  maxPlays?: number;
  /** Every one of your own three towers must stay standing. */
  keepTowers?: boolean;
  /** The aim must be reached by this battle time, in seconds. Nothing shows it counting down. */
  withinSeconds?: number;
}

export interface Goal {
  aim: GoalAim;
  rules?: GoalRules;
}

/** Why a goal was missed, for a kind line on the results screen. */
export type GoalMiss =
  /** One of your towers fell (keepTowers, or a survive aim). */
  | "tower-fell"
  /** Every allowed card was played and nothing of yours is still working. */
  | "out-of-cards"
  /** A card outside the allowed ones was played. */
  | "wrong-card"
  /** The battle time ran past the time rule. */
  | "time"
  /** The battle ended by its own rules before the aim was reached. */
  | "battle-over";

export type GoalStatus = { state: "playing" } | { state: "won" } | { state: "lost"; why: GoalMiss };

const PLAYING: GoalStatus = Object.freeze({ state: "playing" }) as GoalStatus;
const WON: GoalStatus = Object.freeze({ state: "won" }) as GoalStatus;

/**
 * Seconds of battle time with nothing of yours left working (no troop,
 * building, shot or falling spell) before an out-of-cards goal is called:
 * a last arrow still lands, and a tower's fall is counted first.
 */
export const QUIET_SECONDS = 1.2;

/** The lane a side tower stands in, as `side` sees the board. */
export function laneOf(x: number, side: Side): Lane {
  const lowX = x < ARENA_WIDTH / 2;
  return side === "player" ? (lowX ? "left" : "right") : lowX ? "right" : "left";
}

/** Is `owner`'s side tower in `lane` (as `viewer` sees it) still standing? */
export function sideTowerStanding(state: BattleState, owner: Side, lane: Lane, viewer: Side): boolean {
  return state.entities.some(
    (e) => e.side === owner && e.kind === "princess-tower" && e.hp > 0 && laneOf(e.x, viewer) === lane,
  );
}

/** How many of `side`'s three towers still stand. */
export function towersStanding(state: BattleState, side: Side): number {
  let n = 0;
  for (const e of state.entities) {
    if (e.side === side && (e.kind === "princess-tower" || e.kind === "king-tower") && e.hp > 0) n++;
  }
  return n;
}

/** Crowns `side` holds now. */
export function crownsOf(state: BattleState, side: Side): number {
  return side === "player" ? state.player.crowns : state.enemy.crowns;
}

/** Is the aim reached now, for `side`? */
export function aimReached(state: BattleState, aim: GoalAim, side: Side = "player"): boolean {
  const foe = opposite(side);
  switch (aim.kind) {
    case "tower":
      if (aim.lane === "any") return crownsOf(state, side) >= 1;
      // The King falling takes every tower with it (three crowns).
      return crownsOf(state, side) >= 3 || !sideTowerStanding(state, foe, aim.lane, side);
    case "crowns":
      return crownsOf(state, side) >= aim.count;
    case "survive":
      return state.time >= aim.seconds && towersStanding(state, side) === 3;
  }
}

/** Something `side` put down is still at work: a troop or building, a shot in flight, a spell still falling. */
export function stillWorking(state: BattleState, side: Side): boolean {
  const mine = (e: Entity): boolean => e.side === side && e.cardId !== null && e.hp > 0;
  if (state.entities.some(mine)) return true;
  if (state.projectiles.some((p) => p.side === side && p.cardId !== null)) return true;
  return state.pendingSpells.some((s) => s.side === side);
}

/**
 * One battle's goal check. Feed it every card the goal's side plays
 * (`notePlay`, after the play went down), and ask `check(state)` after each
 * step of the battle. Once it says "won" or "lost" it keeps saying so.
 */
export class GoalTracker {
  readonly goal: Goal;
  readonly side: Side;
  private readonly played: CardId[] = [];
  private quietFrom: number | null = null;
  private done: GoalStatus | null = null;

  constructor(goal: Goal, side: Side = "player") {
    this.goal = goal;
    this.side = side;
  }

  /** The cards played so far, in order. */
  get plays(): readonly CardId[] {
    return this.played;
  }

  /** Cards still allowed under maxPlays, or null with no limit. */
  playsLeft(): number | null {
    const max = this.goal.rules?.maxPlays;
    return max === undefined ? null : Math.max(0, max - this.played.length);
  }

  /** May this card be played now? (An allowed card, and plays left.) */
  allows(cardId: CardId): boolean {
    if (this.done) return false;
    const only = this.goal.rules?.onlyCards;
    if (only && !only.includes(cardId)) return false;
    const left = this.playsLeft();
    return left === null || left > 0;
  }

  /** A card of the goal's side went down. */
  notePlay(cardId: CardId): void {
    this.played.push(cardId);
  }

  /** The verdict now. */
  check(state: BattleState): GoalStatus {
    if (this.done) return this.done;
    const verdict = this.judge(state);
    if (verdict.state !== "playing") this.done = verdict;
    return verdict;
  }

  /** The verdict already given, or null while the goal is open. */
  get settled(): GoalStatus | null {
    return this.done;
  }

  private judge(state: BattleState): GoalStatus {
    const { aim } = this.goal;
    const rules = this.goal.rules ?? {};
    const side = this.side;
    // A card outside the allowed ones (the screens never let one through).
    const only = rules.onlyCards;
    if (only && this.played.some((c) => !only.includes(c))) return lost("wrong-card");
    if (rules.maxPlays !== undefined && this.played.length > rules.maxPlays) return lost("wrong-card");
    // Reaching the aim wins, even on the step a tower of yours fell.
    if (aimReached(state, aim, side)) return WON;
    if ((rules.keepTowers || aim.kind === "survive") && towersStanding(state, side) < 3) return lost("tower-fell");
    if (rules.withinSeconds !== undefined && state.time >= rules.withinSeconds) return lost("time");
    if (state.result) {
      return lost(state.result.winner === opposite(side) && towersStanding(state, side) < 3 ? "tower-fell" : "battle-over");
    }
    // Every card played and nothing left working: give the last shot time to land.
    if (this.playsLeft() === 0) {
      if (stillWorking(state, side)) {
        this.quietFrom = null;
      } else {
        this.quietFrom ??= state.time;
        if (state.time - this.quietFrom >= QUIET_SECONDS) return lost("out-of-cards");
      }
    }
    return PLAYING;
  }
}

function lost(why: GoalMiss): GoalStatus {
  return { state: "lost", why };
}

/** The crowns `side` needs for the aim (for a goal chip's crown row), or null when crowns do not tell it. */
export function crownsNeeded(aim: GoalAim): number | null {
  if (aim.kind === "crowns") return aim.count;
  if (aim.kind === "tower") return 1;
  return null;
}
