/**
 * WHEN your own troops show their faces (round 14; cast/greet.ts says how):
 *
 * - THE HELLO: a troop you sent drops in looking at you, and in the rest of
 *   its deploy second it greets you in its own way, then turns and marches
 *   the moment the battle lets it.
 *   Theirs greet you across the river: turned to their own player they
 *   showed us only their backs, and hid who had come, for most of a second.
 * - THE STROLL: on the way it walks turned a little to the middle of the
 *   board, and now and then it looks back over its shoulder at you.
 * - LOOK AT ME: sooty from a Fireball, dizzy from a Tornado or glad of a
 *   Heal (moods.ts), a troop on its way looks round at you with it.
 * - THE JOY: when it beats the one it fought, or a tower falls near it, one
 *   happy hop on the way; never with another enemy near, and only one or two
 *   of a crowd.
 *
 * A spell or a fight comes first: whatever a troop was at, it is over in a
 * moment. The stroll and the joy are only your own troops': nobody cheers at a
 * child who has just lost one. "Yours" is the side at the bottom of the screen (viewSide), so in a friend
 * game each child is greeted by their own troops. Reads the battle, never
 * writes it: only the drawn body turns, never the disc, the shadow or an aim.
 */
import { distance, type BattleEvent, type Entity } from "../../../game/battle";
import type { CardId } from "../../../game/cards";
import { archetypeFor } from "../../anim/archetypes";
import { hash01 } from "../../anim/hash";
import { SIM_DT, clampAlpha } from "../../anim/interp";
import { GLANCE_LEN, JOY_LEN, NECK, RIDER_NECK, fadeAct, glancePose, helloPose, joyPose, newActPose, restAct, smooth, type ActPose, type Hello } from "../../cast/greet";
import { VIEW_DIR } from "../../cast/index";
import { FACE } from "../../cast/smile";
import type { Battle3D } from "../../scene3d";
import { ARABIC } from "../../theme";
import type { MoodKind } from "../../anim/moods";
import { SPAWN_POP_TIME, targetOf, viewSide, type EntityView } from "../common";
import { moodNow, moodShows, moodSpeaks } from "./moods";

/** Each kind's own hello. A card without one greets by its weight, a flyer with a loop. */
const HELLO: Partial<Record<CardId, Hello>> = {
  knight: "proud", "mini-pekka": "proud", digger: "proud", pekka: "proud",
  archers: "wave", musketeer: "wave", princess: "wave", "magic-archer": "wave", "kite-flyer": "wave",
  // (Arms out in a stomp, the cannon's mouth lay on its owner's eye and the axe across his face.)
  "royal-giant": "wave", executioner: "wave",
  witch: "shy", "ice-wizard": "shy", "lamp-keeper": "shy",
  skeletons: "bounce", "skeleton-army": "bounce", wizard: "cheer", "electro-wizard": "cheer", firecracker: "cheer", toymaker: "cheer", "pebble-golem": "cheer",
  giant: "stomp", "mega-knight": "stomp", "stone-golem": "stomp", balloon: "shy",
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
export const TURN_TIME = 0.3;
/** Longest hello, and the shortest worth starting (a swarm's last ones land late). */
const HELLO_LONG = 0.62;
const HELLO_SHORT = 0.2;
/** How far the body walks turned to the middle of the board, and the head beyond it (radians). */
export const STROLL = 0.42;
const STROLL_HEAD = 0.35;
/** The body's turn at a glance back. */
const GLANCE_BODY = 1.1;
/** Looking round in a mood it goes on for longer: more with the body and less with the neck. */
const SHOW_BODY = 1.35;
const SHOW_HEAD = 1.1;
/** The mouth that goes with the eyes a mood draws. */
const MOUTH: Readonly<Partial<Record<MoodKind, number>>> = { soot: FACE.gasp, jolt: FACE.gasp, ice: FACE.gasp, dizzy: FACE.gasp, glee: FACE.smile };
/** A beast or a mount keeps this share of both: a long body going sideways looks lost, and fills the bridge. */
const LONG_SHARE = 0.4;
/** Seconds between two glances back, least and most. */
const GLANCE_GAP = [1.7, 3.6] as const;
/** One troop's joys are this far apart, and any two troops' this far (seconds). */
export const JOY_GAP = 5;
const JOY_RIPPLE = 0.28;
/** The winning blow swings out first (seconds), then the hop. */
export const JOY_AFTER = 0.26;
/** No joy with an enemy troop this near (tiles past its own reach). */
const JOY_CLEAR = 2.2;
/** A tower's fall gladdens this many troops within this many tiles. */
const TOWER_JOYS = 3;
const TOWER_NEAR = 7;

/** Seconds a hard hit's "oh!" stays on a face, and how hard it must be (react.ts reelPower). */
const OH_TIME = 0.45;
const OH_POWER = 0.6;
/** Faster than this a replay is in a rush. */
const RUSH = 1.5;
/** Seconds a cut-short act takes to come home. */
const CUT_TIME = 0.14;

/** What a troop is up to, kept on its view's animation state. */
export interface Lively {
  pose: ActPose;
  hello: Hello;
  /** Where in its hop one of a swarm starts (greet.ts helloPose). */
  beat: number;
  /** Seconds into its hello (-1: still in the air), how long it is, and whether it is over. */
  t: number;
  len: number;
  done: boolean;
  /** How much is left of an act a blow or a fight cut short (1: all of it). */
  cut: number;
  /** Turned to the middle, 0..1, which way that is, and how freely this body turns (LONG_SHARE). */
  stroll: number;
  /** How far it has turned to you to show you its mood, 0..1. */
  show: number;
  side: number;
  ease: number;
  act: "joy" | "glance" | null;
  actT: number;
  /** Seconds until its next glance back, and how many it has had. */
  nextGlance: number;
  glances: number;
  /** The one it is fighting (entity id). */
  foe: number;
  joyAt: number;
}

/** Drawing time at which the last happy hop leaves the ground (per battle view): a moment ahead of the win it is for. */
const LAST_JOY = new WeakMap<Battle3D, number>();

const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
/** The turn (radians) from a heading to the player, going round by `side` when it is nearly half a turn. */
function toPlayer(yaw: number, side: number): number {
  const d = wrap(Math.atan2(-VIEW_DIR.x, -VIEW_DIR.z) - yaw);
  return Math.abs(d) > 2.4 && Math.sign(d) !== side ? d + side * Math.PI * 2 : d;
}
/** Which way a troop at world x turns to face the middle of the board: +1 to its left. */
const inward = (x: number, yaw: number, id: number): number => (Math.abs(x) < 1.2 ? (id % 2 ? 1 : -1) : x * Math.cos(yaw) > 0 ? -1 : 1);

function begin(e: Entity, yaw: number, x: number, long: boolean): Lively {
  // Only a troop its own card brought greets; one a camp, a drum or a fallen golem sent out just goes.
  const sent = e.deployTimer > HELLO_SHORT && (e.sourceCardId === null || e.sourceCardId === e.cardId);
  return {
    pose: newActPose(), hello: twin(e) ? "cheer" : helloOf(e.cardId!), beat: crowd(e) ? (e.id % 3) / 3 : 0, t: -1, len: 0, done: !sent, cut: 1,
    stroll: 0, show: 0, side: inward(x, yaw || Math.PI, e.id), ease: long ? LONG_SHARE : 1, act: null, actT: 0,
    nextGlance: 0.45 + 1.6 * hash01(e.id, 77), glances: 0, foe: 0, joyAt: -Infinity,
  };
}

/**
 * This frame's act of a troop, theirs or yours. `hurt`: a blow landed on it
 * this frame; `clock`: the drawing clock; `battle`: the battle's own, which
 * its moods run on; `rush`: how much faster than the clock a replay plays
 * (Watch again at 2x and 4x). In a rush nothing hops or looks round: at four
 * times the speed that is only a twitch.
 */
export function liven(b: Battle3D, view: EntityView, e: Entity, dt: number, alpha: number, hurt: boolean, clock: number, battle = clock, rush = 1): ActPose | null {
  const anim = view.anim;
  if (!anim) return null;
  const own = e.side === viewSide;
  const yaw = view.root.rotation.y;
  const L = (anim.live ??= begin(e, yaw, view.root.position.x, !!anim.arch?.quad));
  const o = restAct(L.pose);
  const still = b.still || rush > RUSH; // reduced motion is asked once a frame for the whole scene
  const stunned = e.stunTimer > 0;
  const mood = moodNow(view, battle);
  if (!L.done) {
    greeting(L, view, anim.landed, e.deployTimer - clampAlpha(alpha) * SIM_DT, own ? toPlayer(yaw, L.side) : 0, dt * Math.max(1, rush), hurt || stunned || mood !== null, still, o);
    if (!L.done) return under(o, mood);
  }
  if (own) {
    // Nobody looks round with a smile while blows are landing on them.
    if (hurt) {
      L.nextGlance = Math.max(L.nextGlance, GLANCE_GAP[0]);
      if (L.act === "glance" && L.cut === 1) L.cut = 0.99;
    }
    onTheWay(b, L, e, yaw, stunned, dt, still, clock, o, mood !== null, moodShows(view, battle));
  }
  // A heavy blow or a stun: "oh!", big eyes and a round mouth, on both sides (a surprise, never a hurt).
  // In a mood its eyes are drawn (moods.ts), so only its mouth joins in.
  if (mood && MOUTH[mood] && moodSpeaks(view, battle)) o.face = MOUTH[mood];
  else if (stunned || (anim.reelT < OH_TIME && anim.reelP > OH_POWER)) o.face = FACE.oh;
  return under(o, mood);
}
/** Under a mood's own eyes a troop only smiles with its mouth. */
function under(o: ActPose, mood: MoodKind | null): ActPose {
  if (mood && o.face === FACE.happy) o.face = FACE.smile;
  return o;
}

/** The hello: `left` seconds until it may march, `round` the turn to the one it greets. */
function greeting(L: Lively, view: EntityView, dropped: boolean, left: number, round: number, dt: number, hurt: boolean, still: boolean, o: ActPose): void {
  const landed = view.spawnStyle === "drop" || view.spawnStyle === "pop" ? dropped : view.spawnT >= SPAWN_POP_TIME;
  if (landed) {
    if (L.t < 0) L.len = Math.min(HELLO_LONG, left - TURN_TIME * 0.6);
    L.t = Math.max(0, L.t) + dt;
  }
  // Hit in the middle of it: enough of that, it turns to the fight at once.
  if (hurt || L.cut < 1) L.cut = Math.max(0, L.cut - dt / CUT_TIME);
  if (left <= 0 || L.cut <= 0) {
    L.done = true;
    L.cut = 1;
    return;
  }
  if (L.t >= 0 && L.len >= HELLO_SHORT) helloPose(L.hello, L.t, L.len, still, o, L.beat);
  const facing = smooth(left / TURN_TIME);
  o.yaw += round * facing;
  o.face = facing > 0.5 && L.cut === 1 ? FACE.happy : FACE.own;
  if (L.cut < 1) fadeAct(o, smooth(L.cut));
}

/**
 * Your own troop on its way: the stroll, the glance back, the joy, and the look round in a mood (`moody`, and `shows`
 * while it does). A stun holds all of it still, but an act it was in comes home first: no one hangs in the air in a block of ice.
 */
function onTheWay(b: Battle3D, L: Lively, e: Entity, yaw: number, stunned: boolean, dt: number, still: boolean, clock: number, o: ActPose, moody: boolean, shows: boolean): void {
  const target = targetOf(b, e);
  const gap = target ? distance(e, target) - e.radius - target.radius - e.attackRange : Infinity;
  const fighting = gap <= 0.05;
  // Straight ahead for a fight, and a moment before it.
  const free = !fighting && gap > 1.2;
  const run = stunned ? 0 : dt;
  L.stroll += ((free ? 1 : 0) - L.stroll) * Math.min(1, run * 7);
  o.yaw = L.side * STROLL * L.ease * L.stroll;
  o.headYaw = L.side * STROLL_HEAD * L.stroll;
  if (still) return;
  L.show += ((free && shows ? 1 : 0) - L.show) * Math.min(1, run * 9);
  if (L.show > 0.01) {
    o.yaw += (L.side * SHOW_BODY * L.ease - o.yaw) * L.show;
    o.headYaw += (L.side * SHOW_HEAD - o.headYaw) * L.show;
    o.headUp = 0.22 * L.show;
  }
  if (moody) {
    // The spell's own act is the one to look at: no glance or hop beside it.
    L.nextGlance = Math.max(L.nextGlance, GLANCE_GAP[0]);
    if (L.act && L.cut === 1) L.cut = 0.99;
  }
  if (fighting) L.foe = target!.id;
  else if (L.foe && !b.byId.has(L.foe)) {
    L.foe = 0;
    const wait = nextHop(b, clock);
    if (!moody && wait >= 0 && glad(b, L, e, clock)) start(b, L, "joy", clock, wait);
  }
  if (L.act) {
    // The fight comes first: whatever it was at, it is over in a moment.
    if (stunned || fighting || (L.act === "glance" && !free) || L.cut < 1) L.cut = Math.max(0, L.cut - dt / CUT_TIME);
    else L.actT += dt;
    const y = o.yaw;
    const h = o.headYaw;
    if (L.act === "glance") glancePose(L.actT, L.side * GLANCE_BODY * L.ease, L.side, o, L.ease < 1 ? RIDER_NECK : NECK);
    else if (L.actT >= 0) joyPose(L.actT, toPlayer(yaw, L.side) * 0.86, o);
    if (L.cut < 1) fadeAct(o, smooth(L.cut), y, h);
    if (L.cut <= 0 || L.actT >= (L.act === "joy" ? JOY_LEN : GLANCE_LEN)) L.act = null;
  } else if (free && gap > 3) {
    L.nextGlance -= run;
    if (L.nextGlance <= 0) {
      L.nextGlance = GLANCE_GAP[0] + (GLANCE_GAP[1] - GLANCE_GAP[0]) * hash01(e.id, ++L.glances);
      if (!crowd(e) || e.id % 4 === 0) start(b, L, "glance", clock);
    }
  }
}

const crowd = (e: Entity): boolean => e.radius <= 0.32;
/** Of a card's two archers one waves and the other jumps for joy: twins, not one picture twice. */
const twin = (e: Entity): boolean => e.cardId === "archers" && e.id % 2 === 1;

function start(b: Battle3D, L: Lively, act: "joy" | "glance", clock: number, wait = 0): void {
  L.act = act;
  L.cut = 1;
  L.actT = -wait;
  if (act === "joy") {
    L.joyAt = clock;
    LAST_JOY.set(b, clock + wait);
  }
}

/** Seconds until the next hop of a win now: friends who beat one enemy together hop one after another, three at most (then -1). */
function nextHop(b: Battle3D, clock: number): number {
  const wait = Math.max(JOY_AFTER, (LAST_JOY.get(b) ?? -Infinity) + JOY_RIPPLE - clock);
  if (wait > 2) return JOY_AFTER; // that hop was in a battle before this one, whose clock ran further
  return wait > JOY_AFTER + JOY_RIPPLE * 2.01 ? -1 : wait;
}

/** Whether a troop may jump for joy now: not twice in a while, not in a crowd's chorus, and no enemy troop near. */
function glad(b: Battle3D, L: Lively, e: Entity, clock: number): boolean {
  if (clock - L.joyAt < JOY_GAP || (crowd(e) && e.id % 4 !== 0)) return false;
  for (const f of b.byId.values()) {
    if (f.side !== e.side && f.kind === "troop" && distance(e, f) - e.radius - f.radius < e.attackRange + JOY_CLEAR) return false;
  }
  return true;
}

/** A tower of theirs fell: the nearest few of your troops hop for joy, one after another. */
export function livenOnEvent(b: Battle3D, ev: BattleEvent, clock: number, liveOf: (e: Entity) => Lively | undefined): void {
  if (ev.type !== "death" || (ev.kind !== "princess-tower" && ev.kind !== "king-tower") || ev.side === viewSide || b.still) return;
  const near = [...b.byId.values()]
    .filter((e) => e.kind === "troop" && e.side === viewSide && Math.hypot(e.x - ev.x, e.y - ev.y) <= TOWER_NEAR)
    .sort((p, q) => Math.hypot(p.x - ev.x, p.y - ev.y) - Math.hypot(q.x - ev.x, q.y - ev.y));
  let n = 0;
  for (const e of near) {
    const L = liveOf(e);
    if (n >= TOWER_JOYS || !L?.done || clock - L.joyAt < JOY_GAP) continue;
    L.foe = 0;
    start(b, L, "joy", clock, JOY_AFTER + n++ * JOY_RIPPLE);
  }
}
