/**
 * The lane shield (S44, round 11's rules update): a twist of Rookie
 * battles, the battles against the two gentlest computer levels. Each side
 * has ONE, and may raise it once, in one lane of its own half:
 *
 * - It is a wall across that lane, on the owner's side just past the
 *   bridge (WALL_GAP tiles from the river), from the field's edge to its
 *   middle. While it stands, nothing of the other side can walk or fly past
 *   it into that lane: a troop that reaches it waits there (it can still
 *   shoot whatever is in its reach). Spells, tower shots and a Digger
 *   already underground are not stopped, and the owner's own troops pass
 *   through freely.
 * - It stands for SHIELD_SECONDS, then it is gone for good.
 *
 * Shown, never a surprise: the battle tells both sides at its start that
 * each has one, the wall is drawn while it stands (render3d), and a banner
 * says when the computer raises its own (main.ts).
 *
 * Pure and deterministic, like the rest of src/game: the same raises at the
 * same steps give the same battle on every device. A battle without
 * `state.shields` has no shields at all, bit for bit as before.
 */
import { ARENA_WIDTH, RIVER_HALF_WIDTH, RIVER_Y, type Side } from "./arena";
import type { BattleState, Entity, LaneShield } from "./battle";

/** Seconds a raised shield stands. */
export const SHIELD_SECONDS = 10;
/** Tiles from the river's edge to the wall, on the owner's half (the bridge's end, and a step more). */
export const WALL_GAP = 1;

export type Lane = "left" | "right";

/** A fresh pair: each side has one shield, not yet raised. */
export function freshShields(): { player: LaneShield; enemy: LaneShield } {
  return { player: { lane: null, left: 0 }, enemy: { lane: null, left: 0 } };
}

/** The wall's line for `side`'s shield: on its own half, WALL_GAP tiles past the river. */
export function wallY(side: Side): number {
  const edge = RIVER_HALF_WIDTH + WALL_GAP;
  return side === "player" ? RIVER_Y + edge : RIVER_Y - edge;
}

/** The lane's span across the field (the board as it reads from the bottom). */
export function laneSpan(lane: Lane): { x0: number; x1: number } {
  return lane === "left" ? { x0: 0, x1: ARENA_WIDTH / 2 } : { x0: ARENA_WIDTH / 2, x1: ARENA_WIDTH };
}

/** Which lane a spot on the field is in. */
export function laneAt(x: number): Lane {
  return x < ARENA_WIDTH / 2 ? "left" : "right";
}

/** `side`'s shield, or null when this battle has none. */
export function shieldOf(state: BattleState, side: Side): LaneShield | null {
  return state.shields ? state.shields[side] : null;
}

/** May `side` raise its shield now? (This battle has them, it is still unused, the battle is on.) */
export function canRaiseShield(state: BattleState, side: Side): boolean {
  const s = shieldOf(state, side);
  return s !== null && s.lane === null && !state.result;
}

/** Is `side`'s shield standing right now? */
export function shieldUp(state: BattleState, side: Side): boolean {
  const s = shieldOf(state, side);
  return s !== null && s.lane !== null && s.left > 0;
}

/**
 * Raise `side`'s one shield in `lane`. False (and nothing changes) when
 * this battle has no shields, it was already raised, or the battle is over.
 */
export function raiseShield(state: BattleState, side: Side, lane: Lane): boolean {
  if (!canRaiseShield(state, side) || (lane !== "left" && lane !== "right")) return false;
  const s = state.shields![side];
  s.lane = lane;
  s.left = SHIELD_SECONDS;
  const span = laneSpan(lane);
  state.events.push({ type: "shield", side, lane, x: (span.x0 + span.x1) / 2, y: wallY(side) });
  return true;
}

/** One troop a standing wall holds back this step: where it may not go past. */
interface Held {
  e: Entity;
  /** Its y before the step. */
  y0: number;
  /** The furthest y it may reach (toward the wall's owner). */
  limit: number;
  /** The wall's owner: the troop moves toward +y against the player's wall, -y against the enemy's. */
  owner: Side;
}

/**
 * Before a step: the other side's troops each standing wall must hold, as
 * they stand now (in front of the wall, in its lane). Null when no wall
 * stands, so a battle without shields does no work at all.
 */
export function wallHolds(state: BattleState): Held[] | null {
  const sh = state.shields;
  if (!sh) return null;
  let out: Held[] | null = null;
  for (const owner of ["player", "enemy"] as const) {
    const s = sh[owner];
    if (s.lane === null || s.left <= 0) continue;
    const { x0, x1 } = laneSpan(s.lane);
    const line = wallY(owner);
    for (const e of state.entities) {
      if (e.kind !== "troop" || e.side === owner || e.hp <= 0) continue;
      if (e.x < x0 || e.x > x1) continue;
      // In front of the wall: the other side's troops come from beyond it.
      const before = owner === "player" ? e.y < line : e.y > line;
      if (!before) continue;
      const limit = owner === "player" ? line - e.radius : line + e.radius;
      (out ??= []).push({ e, y0: e.y, limit, owner });
    }
  }
  return out;
}

/**
 * After a step's moves: no held troop ends past its wall (one already
 * touching it never goes further than it stood), and each standing shield
 * runs down by `dt`.
 */
export function endShieldStep(state: BattleState, held: Held[] | null, dt: number): void {
  const sh = state.shields;
  if (!sh) return;
  if (held) {
    for (const h of held) {
      if (h.e.hp <= 0) continue;
      if (h.owner === "player") h.e.y = Math.min(h.e.y, Math.max(h.y0, h.limit));
      else h.e.y = Math.max(h.e.y, Math.min(h.y0, h.limit));
    }
  }
  for (const owner of ["player", "enemy"] as const) {
    const s = sh[owner];
    if (s.lane !== null && s.left > 0) s.left = Math.max(0, s.left - dt);
  }
}
