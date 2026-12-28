import type { Side } from "../game/arena";
import type { CardId } from "../game/cards";

export interface SpawnRecipe {
  kind: "rise" | "drop" | "slam";
  color: number;
  burst: number;
}

/**
 * How a troop enters the field: necromantic summons rise out of
 * the ground, the Mega Knight slams down from the sky, and
 * everyone else drops in from just above and lands with a squash.
 */
export function spawnStyle(cardId: CardId | null): "rise" | "drop" | "slam" {
  return spawnRecipe(cardId).kind;
}

/** Data-only deploy flourish; never feeds back into simulation state. */
export function spawnRecipe(cardId: CardId | null): SpawnRecipe {
  if (cardId === "skeletons" || cardId === "skeleton-army") {
    return { kind: "rise", color: 0x76ff03, burst: 0.75 };
  }
  if (cardId === "mega-knight") {
    return { kind: "slam", color: 0xf6c14e, burst: 1.8 };
  }
  if (cardId === "electro-wizard") {
    return { kind: "drop", color: 0x76e6ff, burst: 0.85 };
  }
  if (cardId === "witch") {
    return { kind: "drop", color: 0xb98bff, burst: 0.75 };
  }
  // The Digger climbs out of the hole it dug (after its tunnel, see burrow.ts).
  if (cardId === "digger") {
    return { kind: "rise", color: 0xa88a64, burst: 0.7 };
  }
  if (cardId === "stone-golem") {
    return { kind: "drop", color: 0xc8beac, burst: 1.1 };
  }
  // Round 11: the Toymaker's (the engineer's) beetle is set down at her feet,
  // never dropped from the sky.
  if (cardId === "wind-up-beetle") {
    return { kind: "rise", color: 0xd9a441, burst: 0.4 };
  }
  return { kind: "drop", color: 0xd9cdb8, burst: 0.45 };
}

/**
 * The card whose building is a camp in both editions (the Classic Bone
 * Camp, the Golden Age المعسكر): the units it sends out march out of its
 * door, never up through the ground.
 */
export const CAMP_CARD: CardId = "tombstone";

/** Whether a card's building is a camp. */
export function isCamp(cardId: CardId | null | undefined): boolean {
  return cardId === CAMP_CARD;
}

/** Whether a unit was sent out by a camp (its `sourceCardId`, from the sim). */
export function fromCamp(sourceCardId: CardId | null | undefined): boolean {
  return isCamp(sourceCardId);
}

/**
 * The entrance of a unit of `cardId` that `sourceCardId` brought onto the
 * field (its own card when played from the hand). A camp's units hop out of
 * its door (a drop entrance from the camp's door, see campDoorTile); every
 * other unit enters as spawnRecipe says, so a Skeletons card played from
 * the hand still rises.
 */
export function spawnRecipeFor(cardId: CardId | null, sourceCardId: CardId | null | undefined): SpawnRecipe {
  if (fromCamp(sourceCardId)) return { kind: "drop", color: 0xd9cdb8, burst: 0.45 };
  return spawnRecipe(cardId);
}

/** How far (tiles) a camp's doors are from its middle, along the field's length: the tent's two ends. */
export const CAMP_DOOR = 0.5;
/** How far (tiles) from a camp a unit can be and still count as one it sent out. */
export const CAMP_REACH = 2.6;

/** Seconds after a camp folds that the units it releases still count as coming out of it. */
export const CAMP_FALL_WINDOW = 0.5;

/**
 * The door (arena tiles) a camp at (cx, cy) sends a unit at (ux, uy) out of:
 * the end of the tent on the unit's side of it along the field's length
 * (the end facing the enemy, where the sim puts its units).
 */
export function campDoorTile(cx: number, cy: number, _ux: number, uy: number): { x: number; y: number } {
  return { x: cx, y: cy + (uy >= cy ? CAMP_DOOR : -CAMP_DOOR) };
}

/** Where a camp stands or just fell, as campDoorFor reads it. */
export interface CampSpot {
  x: number;
  y: number;
  side: Side;
}

/** A camp that fell at sim time `at`. */
export interface CampFall extends CampSpot {
  at: number;
}

/**
 * The door (arena tiles) the camp that sent `unit` out stands at: the
 * nearest standing camp of its side within CAMP_REACH, else one that fell
 * within CAMP_FALL_WINDOW of `now` (a camp releases its last units as it
 * folds up). Null when there is none: the unit then drops in like any other.
 */
export function campDoorFor(
  unit: { x: number; y: number; side: Side },
  entities: readonly { kind: string; cardId: CardId | null; x: number; y: number; side: Side }[],
  falls: readonly CampFall[],
  now: number,
): { x: number; y: number } | null {
  let best = CAMP_REACH;
  let at: CampSpot | null = null;
  for (const o of entities) {
    if (o.kind !== "building" || !isCamp(o.cardId) || o.side !== unit.side) continue;
    const d = Math.hypot(o.x - unit.x, o.y - unit.y);
    if (d <= best) {
      best = d;
      at = o;
    }
  }
  if (!at) {
    for (const f of falls) {
      if (f.side !== unit.side || now - f.at > CAMP_FALL_WINDOW || now < f.at) continue;
      const d = Math.hypot(f.x - unit.x, f.y - unit.y);
      if (d <= best) {
        best = d;
        at = f;
      }
    }
  }
  return at ? campDoorTile(at.x, at.y, unit.x, unit.y) : null;
}

/** Drop-in: height (tiles) a unit falls from. */
export const DROP_HEIGHT = 2.6;
/** Seconds of the ease-in fall. */
export const DROP_FALL = 0.22;
/** Seconds of the elastic settle after the landing squash. */
export const DROP_SETTLE = 0.3;
/** How flat a troop lands, by weight (share of its height lost): a feather, a soldier, a giant. */
export const LAND_SQUASH = { light: 0.26, medium: 0.34, heavy: 0.42 } as const;
/** Seconds between one riser of a swarm climbing out and the next. */
export const RISE_STAGGER = 0.022;
/** Swarm units land one after another, this far apart... */
export const DROP_STAGGER = 0.045;
/** ...but the last one never waits longer than this. */
export const DROP_STAGGER_CAP = 0.6;

/**
 * Seconds unit `index` of a deploy group waits before it starts falling.
 * The stagger stays inside the deploy freeze: every unit has landed by the
 * time its `deployTimer` runs out and it may act.
 */
export function dropDelay(index: number, deployTimer: number): number {
  const stagger = Math.min(Math.max(0, index) * DROP_STAGGER, DROP_STAGGER_CAP);
  return Math.max(0, Math.min(stagger, deployTimer - DROP_FALL));
}

/** Seconds riser `index` of a swarm waits underground, so the pack comes up as a ripple. */
export function riseDelay(index: number, deployTimer: number): number {
  return Math.max(0, Math.min(index * RISE_STAGGER, DROP_STAGGER_CAP, deployTimer - 0.4));
}

/** Total seconds a drop-in entrance lasts. */
export function dropDuration(delay: number): number {
  return delay + DROP_FALL + DROP_SETTLE;
}

/** The drop-in pose at one instant. */
export interface DropPose {
  /** False while the unit waits for its turn in the stagger. */
  visible: boolean;
  /** Height above its resting place. */
  y: number;
  sx: number;
  sy: number;
  sz: number;
}

/** A landed body's scale `s` (0..1) through its settle: `squash` of its height gone, then a damped spring. */
function settle(s: number, squash: number, out: DropPose): void {
  if (s >= 1) return;
  const d = (1 - s) * (1 - s) * Math.cos(s * Math.PI * 3);
  out.sx = out.sz = 1 + squash * 0.8 * d;
  out.sy = 1 - squash * d;
}

/**
 * Pose `t` seconds after the unit appeared: hidden through its stagger,
 * an ease-in fall that stretches it more the faster it goes, then a squash
 * on landing (deeper for a heavy one, LAND_SQUASH) that springs back
 * through a damped wobble. Writes into `out`.
 */
export function dropPose(t: number, delay: number, out: DropPose, weight: keyof typeof LAND_SQUASH = "medium"): DropPose {
  out.visible = t >= delay;
  out.y = 0;
  out.sx = out.sy = out.sz = 1;
  if (t < delay) {
    out.y = DROP_HEIGHT;
    return out;
  }
  const f = (t - delay) / DROP_FALL;
  if (f < 1) {
    out.y = DROP_HEIGHT * (1 - f * f);
    out.sx = out.sz = 0.94 - 0.12 * f;
    out.sy = 1.08 + 0.2 * f;
    return out;
  }
  settle((t - delay - DROP_FALL) / DROP_SETTLE, LAND_SQUASH[weight], out);
  return out;
}

/** Pop-out (a Pebble Golem bursting from its Stone Golem): a beat inside the rubble... */
export const POP_DELAY = 0.12;
/** ...then a hop of this many seconds from the parent's middle to its own spot... */
export const POP_TIME = 0.42;
/** ...peaking this high (tiles), launched from this height inside the parent. */
export const POP_HEIGHT = 1.3;
export const POP_START = 0.9;

/** The pop-out pose: a drop pose plus how far along the hop the unit is (0..1). */
export interface PopPose extends DropPose {
  f: number;
}

/** Total seconds a pop-out entrance lasts. */
export function popDuration(): number {
  return POP_DELAY + POP_TIME + DROP_SETTLE;
}

/**
 * Pose `t` seconds after the unit appeared: hidden while the parent
 * crumbles, a stretched hop out along a parabola (f runs 0 to 1 across it),
 * then the drop's landing squash and wobble. Writes into `out`.
 */
export function popPose(t: number, out: PopPose): PopPose {
  out.visible = t >= POP_DELAY;
  out.sx = out.sy = out.sz = 1;
  if (t < POP_DELAY) {
    out.f = 0;
    out.y = POP_START;
    return out;
  }
  const f = (t - POP_DELAY) / POP_TIME;
  if (f < 1) {
    out.f = f;
    out.y = POP_START * (1 - f) + POP_HEIGHT * 4 * f * (1 - f);
    out.sx = out.sz = 0.88;
    out.sy = 1.16;
    return out;
  }
  out.f = 1;
  out.y = 0;
  settle((t - POP_DELAY - POP_TIME) / DROP_SETTLE, LAND_SQUASH.medium, out);
  return out;
}
