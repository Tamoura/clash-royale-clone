/**
 * WHEN your own troops show their faces (round 14; cast/greet.ts says how):
 *
 * - THE HELLO: a troop you sent drops in looking at you, and in the rest of
 *   its deploy second it greets you in its own way, then turns and marches
 *   the moment the battle lets it.
 * - THE STROLL: on the way it walks turned a little to the middle of the
 *   board, and now and then it looks back over its shoulder at you.
 * - THE JOY: when it beats the one it fought, or a tower falls near it, one
 *   happy hop on the way; never with another enemy near, and only one or two
 *   of a crowd.
 *
 * "Yours" is the side at the bottom of the screen (viewSide), so in a friend
 * game each child is greeted by their own troops. Reads the battle, never
 * writes it: only the drawn body turns, never the disc, the shadow or an aim.
 */
import { distance, type BattleEvent, type Entity } from "../../../game/battle";
import type { CardId } from "../../../game/cards";
import { reducedMotion } from "../../../ui/prefs";
import { archetypeFor } from "../../anim/archetypes";
import { hash01 } from "../../anim/hash";
import { SIM_DT, clampAlpha } from "../../anim/interp";
import { GLANCE_LEN, JOY_LEN, glancePose, helloPose, joyPose, newActPose, restAct, smooth, type ActPose, type Hello } from "../../cast/greet";
import { VIEW_DIR } from "../../cast/index";
import type { Battle3D } from "../../scene3d";
import { ARABIC } from "../../theme";
import { SPAWN_POP_TIME, targetOf, viewSide, type EntityView } from "../common";

/** Each kind's own hello. A card without one greets by its weight, a flyer with a loop. */
const HELLO: Partial<Record<CardId, Hello>> = {
  knight: "proud", "mini-pekka": "proud", digger: "proud",
  archers: "wave", musketeer: "wave", princess: "wave", "magic-archer": "wave", "kite-flyer": "wave",
  witch: "shy", "ice-wizard": "shy", "lamp-keeper": "shy",
  skeletons: "cheer", "skeleton-army": "cheer", wizard: "cheer", "electro-wizard": "cheer", firecracker: "cheer", toymaker: "cheer", "pebble-golem": "cheer",
  giant: "stomp", "royal-giant": "stomp", pekka: "stomp", "mega-knight": "stomp", executioner: "stomp", "stone-golem": "stomp", balloon: "shy",
  "hog-rider": "toss", prince: "toss",
  valkyrie: "twirl", "wind-up-beetle": "twirl",
  "baby-dragon": "loop", bats: "loop", minions: "loop", gargoyles: "loop",
};
/** The Golden Age's own bodies: its giant is an elephant and its armoured rider sits a horse. */
const GOLDEN_HELLO: Partial<Record<CardId, Hello>> = { pekka: "toss", giant: "toss" };

export function helloOf(cardId: CardId, golden = ARABIC): Hello {
  return (golden ? GOLDEN_HELLO[cardId] : undefined) ?? HELLO[cardId] ?? (archetypeFor(cardId).weight === "heavy" ? "stomp" : "wave");
}

/** Seconds before the march in which a troop turns from you to its way. */
export const TURN_TIME = 0.24;
/** Longest hello, and the shortest worth starting (a swarm's last ones land late). */
const HELLO_LONG = 0.62;
const HELLO_SHORT = 0.2;
/** How far the body walks turned to the middle of the board, and the head beyond it (radians). */
export const STROLL = 0.42;
const STROLL_HEAD = 0.35;
/** The body's turn at a glance back. */
const GLANCE_BODY = 0.95;
/** Seconds between two glances back, least and most. */
const GLANCE_GAP = [3.2, 6.5] as const;
/** One troop's joys are this far apart, and any two troops' this far (seconds). */
export const JOY_GAP = 5;
const JOY_RIPPLE = 0.28;
/** No joy with an enemy troop this near (tiles past its own reach). */
const JOY_CLEAR = 2.2;
/** A tower's fall gladdens this many troops within this many tiles. */
const TOWER_JOYS = 3;
const TOWER_NEAR = 7;

/** What a troop is up to, kept on its view's animation state. */
export interface Lively {
  pose: ActPose;
  hello: Hello;
  /** Seconds into its hello (-1: still in the air), how long it is, and whether it is over or was cut short. */
  t: number;
  len: number;
  done: boolean;
  cut: number;
  /** Turned to the middle, 0..1, and which way that is. */
  stroll: number;
  side: number;
  act: "joy" | "glance" | null;
  actT: number;
  /** Seconds until its next glance back, and how many it has had. */
  nextGlance: number;
  glances: number;
  /** The one it is fighting (entity id). */
  foe: number;
  joyAt: number;
}

/** Drawing time at which a side's last happy hop began (per battle view). */
const LAST_JOY = new WeakMap<Battle3D, number>();

const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
/** The turn (radians) from a heading to the player, going round by `side` when it is nearly half a turn. */
function toPlayer(yaw: number, side: number): number {
  const d = wrap(Math.atan2(-VIEW_DIR.x, -VIEW_DIR.z) - yaw);
  return Math.abs(d) > 2.4 && Math.sign(d) !== side ? d + side * Math.PI * 2 : d;
}
/** Which way a troop at world x turns to face the middle of the board: +1 to its left. */
const inward = (x: number, yaw: number, id: number): number => (Math.abs(x) < 1.2 ? (id % 2 ? 1 : -1) : x * Math.cos(yaw) > 0 ? -1 : 1);

function begin(e: Entity, yaw: number, x: number): Lively {
  // Only a troop its own card brought greets; one a camp, a drum or a fallen golem sent out just goes.
  const sent = e.deployTimer > HELLO_SHORT && (e.sourceCardId === null || e.sourceCardId === e.cardId);
  return {
    pose: newActPose(), hello: helloOf(e.cardId!), t: -1, len: 0, done: !sent, cut: 1,
    stroll: 0, side: inward(x, yaw || Math.PI, e.id), act: null, actT: 0,
    nextGlance: 1.2 + 2.5 * hash01(e.id, 77), glances: 0, foe: 0, joyAt: -Infinity,
  };
}

/**
 * This frame's act of a troop (null: none, it is only itself). `hurt`: a
 * blow landed on it this frame; `clock`: the drawing clock.
 */
export function liven(b: Battle3D, view: EntityView, e: Entity, dt: number, alpha: number, hurt: boolean, clock: number): ActPose | null {
  const anim = view.anim;
  if (!anim || e.side !== viewSide) return null;
  const yaw = view.root.rotation.y;
  const L = (anim.live ??= begin(e, yaw, view.root.position.x));
  const o = restAct(L.pose);
  const still = reducedMotion();
  if (!L.done) {
    const left = e.deployTimer - clampAlpha(alpha) * SIM_DT;
    const landed = view.spawnStyle === "drop" || view.spawnStyle === "pop" ? anim.landed : view.spawnT >= SPAWN_POP_TIME;
    if (landed) {
      if (L.t < 0) L.len = Math.min(HELLO_LONG, left - TURN_TIME * 0.6);
      L.t = Math.max(0, L.t) + dt;
    }
    // Hit in the middle of it: enough of that, it turns to the fight at once.
    if (hurt || L.cut < 1) L.cut = Math.max(0, L.cut - dt / 0.12);
    const facing = smooth(left / TURN_TIME) * smooth(L.cut);
    if (left <= 0 || L.cut <= 0) L.done = true;
    else {
      if (L.t >= 0 && L.len >= HELLO_SHORT) helloPose(L.hello, L.t, L.len, still, o);
      else o.face = 1;
      o.yaw += toPlayer(yaw, L.side) * facing;
      if (facing < 0.5) o.face = 0;
      return o;
    }
  }
  const target = targetOf(b, e);
  const gap = target ? distance(e, target) - e.radius - target.radius - e.attackRange : Infinity;
  const fighting = gap <= 0.05;
  const stunned = e.stunTimer > 0;
  if (stunned) return o.yaw === 0 && !L.stroll ? null : strolled(L, o);
  // Straight ahead for a fight, and a moment before it.
  const free = !fighting && gap > 1.2;
  L.stroll += ((free ? 1 : 0) - L.stroll) * Math.min(1, dt * 7);
  if (still) return strolled(L, o);
  if (fighting) {
    L.foe = target!.id;
    L.act = null;
  } else if (L.foe && !b.byId.has(L.foe)) {
    L.foe = 0;
    if (glad(b, L, e, clock)) start(b, L, "joy", clock);
  }
  strolled(L, o);
  if (L.act) {
    L.actT += dt;
    if (L.act === "joy") {
      if (L.actT >= 0) joyPose(L.actT, toPlayer(yaw, L.side) * 0.86, o);
      if (L.actT >= JOY_LEN) L.act = null;
    } else {
      glancePose(L.actT, L.side * GLANCE_BODY, L.side, o);
      if (L.actT >= GLANCE_LEN) L.act = null;
    }
  } else if (free && gap > 3) {
    L.nextGlance -= dt;
    if (L.nextGlance <= 0) {
      L.nextGlance = GLANCE_GAP[0] + (GLANCE_GAP[1] - GLANCE_GAP[0]) * hash01(e.id, ++L.glances);
      if (!crowd(e) || e.id % 4 === 0) start(b, L, "glance", clock);
    }
  }
  return o;
}

const crowd = (e: Entity): boolean => e.radius <= 0.32;

function strolled(L: Lively, o: ActPose): ActPose {
  o.yaw = L.side * STROLL * L.stroll;
  o.headYaw = L.side * STROLL_HEAD * L.stroll;
  return o;
}

function start(b: Battle3D, L: Lively, act: "joy" | "glance", clock: number, wait = 0): void {
  L.act = act;
  L.actT = -wait;
  if (act === "joy") {
    L.joyAt = clock;
    LAST_JOY.set(b, clock + wait);
  }
}

/** Whether a troop may jump for joy now: not twice in a while, not in a crowd's chorus, and no enemy troop near. */
function glad(b: Battle3D, L: Lively, e: Entity, clock: number): boolean {
  const last = LAST_JOY.get(b) ?? -Infinity;
  if (clock - L.joyAt < JOY_GAP || (clock >= last && clock - last < JOY_RIPPLE) || (crowd(e) && e.id % 4 !== 0)) return false;
  for (const f of b.byId.values()) {
    if (f.side !== e.side && f.kind === "troop" && distance(e, f) - e.radius - f.radius < e.attackRange + JOY_CLEAR) return false;
  }
  return true;
}

/** A tower of theirs fell: the nearest few of your troops hop for joy, one after another. */
export function livenOnEvent(b: Battle3D, ev: BattleEvent, clock: number, liveOf: (e: Entity) => Lively | undefined): void {
  if (ev.type !== "death" || (ev.kind !== "princess-tower" && ev.kind !== "king-tower") || ev.side === viewSide || reducedMotion()) return;
  const near = [...b.byId.values()]
    .filter((e) => e.kind === "troop" && e.side === viewSide && Math.hypot(e.x - ev.x, e.y - ev.y) <= TOWER_NEAR)
    .sort((p, q) => Math.hypot(p.x - ev.x, p.y - ev.y) - Math.hypot(q.x - ev.x, q.y - ev.y));
  let n = 0;
  for (const e of near) {
    const L = liveOf(e);
    if (n >= TOWER_JOYS || !L?.done || clock - L.joyAt < JOY_GAP) continue;
    L.foe = 0;
    start(b, L, "joy", clock, 0.15 + n++ * JOY_RIPPLE);
  }
}
