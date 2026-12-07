/**
 * How a battle can start differently (S44, round 11's rules update): the
 * setup options the attack puzzles, the Adventure Trail and a chosen head
 * start build on. Everything is optional; an empty setup is an ordinary
 * battle, bit for bit. Pure and deterministic: the same setup gives the same
 * battle on every device.
 *
 * For each side:
 *
 * - `sparks`: Sparks in the bar at the start (5 otherwise).
 * - `sparksRate`: how fast this side's Sparks fill, times the battle's own
 *   pace (1 = the same as the other side). The clock's double and triple
 *   still apply on top. This is the base for a head start a grown-up gives
 *   a child: always chosen, and always shown (never hidden help).
 * - `towerHp`: a tower's health at the start. A side tower ("left" or
 *   "right", as the board reads from the bottom) starts damaged: its bar
 *   shows what is missing. The King ("king") starts smaller, as a puzzle's
 *   weakened King does (`Challenge.enemyKingHp`): his bar reads full and he
 *   stays asleep until hit.
 * - `buildings`: building cards standing at the start (a Cannon or a Bone
 *   Camp guarding a tower), at that side's card level, ready at once. They
 *   wear down like a played card unless `wears: false` (a fort that stands
 *   until it is broken).
 * - `guards`: troops standing at the start that hold their spot instead of
 *   marching: each fights enemies that come within its sight of its post,
 *   and walks back to the post when none are left (src/game/sim.ts). A
 *   spawner guard's summons march as usual.
 *
 * For the whole battle (`rules`, round 11's party twists):
 *
 * - `finalMinuteRate`: how fast Sparks come in the last regular minute (3
 *   in the Big Finish party twist; 2 otherwise, the usual double).
 * - `laneShields`: each side has one lane shield (src/game/shield.ts), the
 *   twist of Rookie battles.
 *
 * Where it is used: {@link applySetup} right after createBattle (before the
 * first step); a challenge's `setup` (src/game/challenges.ts) is applied by
 * prepareTutorialBattle (src/game/tutorial.ts), as its weakened King is; a
 * tape's `setup.start` (src/match/tape.ts) rebuilds it for Watch again. A
 * challenge wave can hold its spot too (`ChallengeWave.hold`).
 *
 * A piece that cannot stand where it is asked (the wrong kind of card, in
 * the river, off the field, on a tower) is left out, and numbers are kept
 * in range, so a slip in content never breaks a battle: content tests call
 * {@link setupProblems}, which names each one.
 */
import { ARENA_HEIGHT, ARENA_WIDTH, inArena, inRiver, RIVER_Y, type Side } from "./arena";
import {
  distance,
  isCrownTower,
  sideState,
  spawnBuildingCard,
  spawnUnits,
  towerFullHp,
  type BattleState,
  type Entity,
} from "./battle";
import { CARDS, type CardId } from "./cards";
import { ELIXIR_MAX } from "./elixir";
import { freshShields } from "./shield";

/** A card's unit(s) placed at a spot when the battle starts. */
export interface SetupPiece {
  cardId: CardId;
  x: number;
  y: number;
}

/** A building standing at the start. */
export interface SetupBuilding extends SetupPiece {
  /** false: it never wears down (it stands until broken). Default: it wears down like a played card. */
  wears?: boolean;
}

export interface SideSetup {
  /** Sparks in the bar at the start, 0 to 10. */
  sparks?: number;
  /** This side's Sparks pace, times the battle's (more than 0, at most {@link MAX_SPARKS_RATE}). */
  sparksRate?: number;
  /** Health at the start: a side tower starts damaged; the King starts smaller (and asleep). */
  towerHp?: { left?: number; right?: number; king?: number };
  /** Buildings standing at the start. */
  buildings?: readonly SetupBuilding[];
  /** Troops standing at the start that hold their spot. */
  guards?: readonly SetupPiece[];
}

/** Rules for the whole battle (round 11's party twists). */
export interface BattleRules {
  /** Sparks pace in the last regular minute: 3 in the Big Finish twist (2 otherwise). */
  finalMinuteRate?: 2 | 3;
  /** Each side has one lane shield (src/game/shield.ts). */
  laneShields?: boolean;
}

/** Each side's setup ("player" is the bottom side, the child's), and the battle's own rules. */
export interface BattleSetup {
  player?: SideSetup;
  enemy?: SideSetup;
  rules?: BattleRules;
}

/** The fastest a side's own Sparks pace may be, times the battle's. */
export const MAX_SPARKS_RATE = 3;

const SIDES: readonly Side[] = ["player", "enemy"];

/** Is there anything in this setup at all? */
export function isEmptySetup(setup: BattleSetup | null | undefined): boolean {
  if (!setup) return true;
  const r = setup.rules;
  if (r && (r.finalMinuteRate !== undefined || r.laneShields !== undefined)) return false;
  return SIDES.every((side) => {
    const s = setup[side];
    if (!s) return true;
    const hp = s.towerHp;
    return (
      s.sparks === undefined &&
      s.sparksRate === undefined &&
      (!hp || (hp.left === undefined && hp.right === undefined && hp.king === undefined)) &&
      !s.buildings?.length &&
      !s.guards?.length
    );
  });
}

/** Is (x, y) dry ground on the field, clear of every crown tower's body? */
function freeGround(state: BattleState, x: number, y: number, radius: number): boolean {
  if (!Number.isFinite(x) || !Number.isFinite(y) || !inArena(x, y) || inRiver(y)) return false;
  return !state.entities.some((e) => isCrownTower(e) && distance(e, { x, y }) < e.radius + radius);
}

/** Is (x, y) on `side`'s own half of the field? */
function ownHalf(side: Side, y: number): boolean {
  return side === "player" ? y > RIVER_Y : y < RIVER_Y;
}

/** A side tower is "left" when it stands on the board's left half (as the board reads from the bottom). */
function towerAt(state: BattleState, side: Side, which: "left" | "right" | "king"): Entity | undefined {
  return state.entities.find(
    (e) =>
      e.side === side &&
      (which === "king" ? e.kind === "king-tower" : e.kind === "princess-tower" && e.x < ARENA_WIDTH / 2 === (which === "left")),
  );
}

/**
 * What is wrong with a setup, one line each (empty when nothing is): the
 * pieces {@link applySetup} would leave out and the numbers it would keep
 * in range. `state` is the battle it would be applied to (a fresh one by
 * default, for content tests).
 */
export function setupProblems(setup: BattleSetup, state?: BattleState): string[] {
  const out: string[] = [];
  const r = setup.rules;
  if (r?.finalMinuteRate !== undefined && r.finalMinuteRate !== 2 && r.finalMinuteRate !== 3) {
    out.push(`rules: finalMinuteRate ${r.finalMinuteRate} is not 2 or 3`);
  }
  if (r?.laneShields !== undefined && typeof r.laneShields !== "boolean") out.push(`rules: laneShields ${String(r.laneShields)} is not true or false`);
  for (const side of SIDES) {
    const s = setup[side];
    if (!s) continue;
    if (s.sparks !== undefined && !(Number.isFinite(s.sparks) && s.sparks >= 0 && s.sparks <= ELIXIR_MAX)) {
      out.push(`${side}: sparks ${s.sparks} is not 0 to ${ELIXIR_MAX}`);
    }
    if (s.sparksRate !== undefined && !(Number.isFinite(s.sparksRate) && s.sparksRate > 0 && s.sparksRate <= MAX_SPARKS_RATE)) {
      out.push(`${side}: sparksRate ${s.sparksRate} is not above 0 and at most ${MAX_SPARKS_RATE}`);
    }
    for (const which of ["left", "right", "king"] as const) {
      const hp = s.towerHp?.[which];
      if (hp === undefined) continue;
      const full = towerFullHp(which === "king" ? "king" : "princess");
      if (!(Number.isFinite(hp) && hp > 0 && hp <= full)) out.push(`${side}: ${which} tower health ${hp} is not above 0 and at most ${full}`);
    }
    for (const b of s.buildings ?? []) {
      const card = CARDS[b.cardId];
      if (card?.kind !== "building") out.push(`${side}: ${b.cardId} is not a building card`);
      else if (!ownHalf(side, b.y)) out.push(`${side}: the ${b.cardId} at ${b.x},${b.y} is not on its own half`);
      else if (state && !freeGround(state, b.x, b.y, card.unit.radius)) out.push(`${side}: the ${b.cardId} at ${b.x},${b.y} has no room`);
      else if (!state && (!inArena(b.x, b.y) || inRiver(b.y))) out.push(`${side}: the ${b.cardId} at ${b.x},${b.y} is not on dry ground`);
    }
    for (const g of s.guards ?? []) {
      const card = CARDS[g.cardId];
      if (card?.kind !== "troop") out.push(`${side}: ${g.cardId} is not a troop card`);
      else if (!Number.isFinite(g.x) || !Number.isFinite(g.y) || !inArena(g.x, g.y) || inRiver(g.y)) {
        out.push(`${side}: the ${g.cardId} guard at ${g.x},${g.y} is not on dry ground`);
      }
    }
  }
  return out;
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/**
 * Make units guards: each holds the spot it stands on now. Also used by a
 * challenge wave that holds its spot (src/game/challenges.ts).
 */
export function holdSpot(units: readonly Entity[]): void {
  for (const u of units) {
    // A unit of a group placed at the edge keeps its whole body on the field.
    u.x = clamp(u.x, u.radius, ARENA_WIDTH - u.radius);
    u.y = clamp(u.y, u.radius, ARENA_HEIGHT - u.radius);
    u.holdAt = { x: u.x, y: u.y };
  }
}

/**
 * Apply `setup` to a battle that has not started (time 0). Sparks, paces
 * and tower health first, then buildings, then guards, the player's side
 * before the enemy's, each list in its order: the same setup always gives
 * the same battle.
 */
export function applySetup(state: BattleState, setup: BattleSetup | null | undefined): void {
  if (!setup || isEmptySetup(setup)) return;
  const r = setup.rules;
  if (r?.finalMinuteRate === 3) state.finalMinuteRate = 3;
  if (r?.laneShields === true) state.shields = freshShields();
  for (const side of SIDES) {
    const s = setup[side];
    if (!s) continue;
    const me = sideState(state, side);
    if (s.sparks !== undefined && Number.isFinite(s.sparks)) me.elixir = { amount: clamp(s.sparks, 0, ELIXIR_MAX) };
    if (s.sparksRate !== undefined && Number.isFinite(s.sparksRate) && s.sparksRate > 0) {
      me.sparksRate = Math.min(MAX_SPARKS_RATE, s.sparksRate);
    }
    for (const which of ["left", "right", "king"] as const) {
      const hp = s.towerHp?.[which];
      const tower = hp === undefined || !Number.isFinite(hp) ? undefined : towerAt(state, side, which);
      if (!tower || hp === undefined) continue;
      const v = clamp(hp, 1, tower.maxHp);
      tower.hp = v;
      // The King's whole bar is smaller, so he reads full and stays asleep.
      if (which === "king") tower.maxHp = v;
    }
  }
  for (const side of SIDES) {
    for (const b of setup[side]?.buildings ?? []) {
      const card = CARDS[b.cardId];
      if (card?.kind !== "building" || !ownHalf(side, b.y) || !freeGround(state, b.x, b.y, card.unit.radius)) continue;
      const e = spawnBuildingCard(state, side, b.cardId, b.x, b.y);
      e.deployTimer = 0; // standing at the start, not just played
      if (b.wears === false) e.decayPerSec = 0;
    }
  }
  for (const side of SIDES) {
    for (const g of setup[side]?.guards ?? []) {
      if (CARDS[g.cardId]?.kind !== "troop" || !Number.isFinite(g.x) || !Number.isFinite(g.y) || !inArena(g.x, g.y) || inRiver(g.y)) continue;
      const units = spawnUnits(state, side, g.cardId, g.x, g.y);
      for (const u of units) u.deployTimer = 0;
      holdSpot(units);
    }
  }
}
