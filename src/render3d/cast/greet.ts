/**
 * YOUR OWN TROOPS HAVE FACES (round 14). They walk away from the child who
 * sent them, so a child saw only the backs of their hats. Here are the small
 * acts that show the face: the hello in the second a troop waits after it
 * lands, the glance back over the shoulder on the way, and the happy hop
 * after a win. scene/views/hello.ts says when; this file says how: numbers
 * for the whole body (it stands on the lean node, about its feet) and a few
 * bones laid over whatever the troop's clips are doing.
 *
 * Drawing only. The disc, the shadow, the bar and every aim stay put.
 */
import * as THREE from "three";
import { BONE_INDEX, HEAD_BONE } from "./loader";
import { mirror, parentsOf, poseValues, type Dir, type Key } from "./poses";
import { FACE } from "./smile";
import type { KitUnit } from "./unit";

/** How a troop says hello. One handful, shared by character. */
export type Hello = "wave" | "cheer" | "bounce" | "proud" | "shy" | "stomp" | "twirl" | "loop" | "toss";
/** What a troop is up to ("joyLow": the same joy with the weapon kept down, armsFor). */
export type Act = Hello | "joy" | "joyLow" | "glance";

/** One frame of an act. Turns are radians, heights tiles; everything at rest is 0 (scales 1). */
export interface ActPose {
  /** The body's turn off its true heading (+ to its left), its hop, its sway and its nod (+ forward). */
  yaw: number;
  up: number;
  roll: number;
  nod: number;
  sxz: number;
  sy: number;
  /** The head's turn, how far it looks up, and its tilt. */
  headYaw: number;
  headUp: number;
  headTilt: number;
  /** The arms: whose keys, where in them (0..1) and how much of them shows. */
  arms: Act | null;
  armAt: number;
  armK: number;
  /** A mount's head, thrown up (radians). */
  toss: number;
  /** Which face it wears (smile.ts FACE). */
  face: number;
}

export function newActPose(): ActPose {
  return { yaw: 0, up: 0, roll: 0, nod: 0, sxz: 1, sy: 1, headYaw: 0, headUp: 0, headTilt: 0, arms: null, armAt: 0, armK: 0, toss: 0, face: FACE.own };
}

export function restAct(o: ActPose): ActPose {
  o.yaw = o.up = o.roll = o.nod = o.headYaw = o.headUp = o.headTilt = o.armAt = o.armK = o.toss = 0;
  o.sxz = o.sy = 1;
  o.arms = null;
  o.face = FACE.own;
  return o;
}

/** Bring an act home early: `k` of it is left, over a body turned `yaw` and a head turned `head`. */
export function fadeAct(o: ActPose, k: number, yaw = 0, head = 0): void {
  o.up *= k;
  o.roll *= k;
  o.nod *= k;
  o.headUp *= k;
  o.headTilt *= k;
  o.armK *= k;
  o.toss *= k;
  o.sxz = 1 + (o.sxz - 1) * k;
  o.sy = 1 + (o.sy - 1) * k;
  o.yaw = yaw + (o.yaw - yaw) * k;
  o.headYaw = head + (o.headYaw - head) * k;
}

export const smooth = (t: number): number => {
  const c = t <= 0 ? 0 : t >= 1 ? 1 : t;
  return c * c * (3 - 2 * c);
};

const DEG = Math.PI / 180;
const both = (upper: Dir, lower: Dir): Omit<Key, "t"> => ({
  aim: { upperarml: upper, lowerarml: lower, upperarmr: mirror(upper), lowerarmr: mirror(lower) },
});
/** The free (left) arm held `out` degrees off straight up. */
const oneArm = (out: number): Omit<Key, "t"> => {
  const a = out * DEG;
  return { aim: { upperarml: [Math.sin(a), Math.cos(a), -0.15], lowerarml: [Math.sin(a * 0.85), Math.cos(a * 0.85), -0.1] } };
};
const keys = (...k: Omit<Key, "t">[]): Key[] => k.map((x, t) => ({ t, ...x }));

/** Chest out, one fist on the hip, the weapon arm as given. */
const proud = (upperarmr: Dir, lowerarmr: Dir): Omit<Key, "t"> => ({ aim: { upperarmr, lowerarmr, upperarml: [0.85, -0.5, -0.25], lowerarml: [-0.35, -0.75, 0.45] } });

/*
 * The hands stay WIDE of the big head, where the battle camera sees them
 * (poses.ts says why). No hand is ever held flat to the brow or the chest,
 * no straight arm is held out, no two palms meet: nothing here can be read
 * as a salute or a prayer.
 */
const UP = both([0.75, 0.6, -0.15], [0.55, 0.85, -0.1]);
const OUT = both([0.95, 0.05, -0.1], [0.75, 0.65, 0]);
/** The weapon arm kept low at its side, clear of every face. */
const LOW = { upperarmr: [-0.55, -0.85, 0.05], lowerarmr: [-0.35, -0.9, 0.25] } as const satisfies Key["aim"];
const low = (k: Omit<Key, "t">): Omit<Key, "t"> => ({ aim: { ...k.aim, ...LOW } });
export const ARMS: Partial<Record<Act, Key[]>> = {
  wave: keys(oneArm(80), oneArm(30), oneArm(80), oneArm(30)),
  shy: keys(oneArm(98), oneArm(70), oneArm(98), oneArm(70)),
  toss: keys(oneArm(72), oneArm(40), oneArm(72), oneArm(40)),
  cheer: keys(OUT, UP, OUT, UP, OUT),
  // One of a swarm: the free hand up, the weapon low at its side, clear of the faces round it.
  bounce: keys(...[70, 25, 70, 25].map((out) => low(oneArm(out)))),
  joy: keys(OUT, UP, UP, OUT),
  joyLow: keys(...[OUT, UP, UP, OUT].map(low)),
  stomp: keys(OUT, both([0.9, -0.3, 0], [0.85, 0.35, 0.2]), OUT, both([0.9, -0.3, 0], [0.85, 0.35, 0.2])),
  twirl: keys(both([1, 0.1, 0], [1, 0.25, 0]), both([1, 0.25, 0], [1, 0.45, 0])),
  // The weapon swings up from the side and stays there, the elbow bent.
  proud: keys(proud([-0.95, 0.1, -0.1], [-0.95, 0.35, -0.3]), proud([-0.9, 0.5, 0], [-0.6, 0.8, -0.5]), proud([-0.9, 0.5, 0], [-0.6, 0.8, -0.5])),
};

/** How much a troop puffs itself up for its hello: a face is only some 24 px wide on a phone. */
const PUFF = 0.12;
/** Seconds a hop of the cheer takes. */
const HOP = 0.29;

/**
 * The hello's body, `t` seconds after the troop is on its feet, `len` long.
 * It faces the player all the while (hello.ts turns it there and back).
 * `still` (reduced motion): it only turns, smiles and holds its arm up.
 * `beat` (0..1) is how far into its hop one of a swarm begins: heads pop up
 * one after another, so they can be counted.
 */
export function helloPose(kind: Hello, t: number, len: number, still: boolean, o: ActPose, beat = 0): ActPose {
  const env = smooth(t / 0.1) * smooth((len - t) / 0.12);
  const u = Math.min(1, Math.max(0, t / len));
  o.face = FACE.happy;
  o.headUp = 0.3;
  if (kind in ARMS) {
    o.arms = kind;
    o.armAt = still ? 0.12 : u;
    o.armK = env;
  }
  if (still) return o;
  const grow = 1 + PUFF * env;
  const hop = Math.abs(Math.sin(Math.PI * (t / HOP + beat)));
  switch (kind) {
    case "wave":
      o.roll = Math.sin(u * Math.PI * 3) * 0.14 * env;
      o.headTilt = 0.14 * env;
      o.up = hop * 0.08 * env;
      break;
    case "shy":
      o.roll = -0.1 * env;
      o.headTilt = 0.26 * env;
      o.sy = 1 - 0.05 * env;
      break;
    case "bounce":
    case "cheer":
      o.up = hop * (kind === "cheer" ? 0.42 : 0.5) * env;
      o.sy = 1 + (hop - 0.5) * 0.14 * env;
      o.sxz = 1 - (hop - 0.5) * 0.08 * env;
      break;
    case "proud":
      o.nod = -0.16 * env;
      o.sy = 1 + 0.09 * env;
      o.sxz = 1 + 0.05 * env;
      o.headTilt = -0.06 * env;
      break;
    case "stomp": {
      // Two heavy steps on the spot, side to side.
      const s = Math.sin(u * Math.PI * 2);
      const down = 1 - Math.abs(s);
      o.roll = s * 0.15 * env;
      o.up = Math.abs(s) * 0.16 * env;
      o.sy = 1 - down * down * 0.12 * env;
      o.sxz = 1 + down * down * 0.09 * env;
      break;
    }
    case "twirl": {
      // Her face first, once round on the spot, and her face again.
      const w = Math.min(1, Math.max(0, (u - 0.28) / 0.5));
      o.yaw = Math.PI * 2 * smooth(w);
      o.up = Math.sin(Math.PI * w) * 0.24;
      break;
    }
    case "loop":
      // A flyer goes once head over heels, up and round.
      o.nod = -Math.PI * 2 * smooth(u);
      o.up = Math.sin(Math.PI * u) * 0.6;
      break;
    case "toss":
      o.nod = -0.2 * Math.sin(Math.PI * Math.min(1, u * 1.2)) * env;
      o.toss = (0.35 + 0.25 * Math.sin(u * Math.PI * 3)) * env;
      break;
  }
  o.sy *= grow;
  o.sxz *= grow;
  return o;
}

/** Seconds of the happy hop after a win, and how high it goes. */
export const JOY_LEN = 0.62;
export const JOY_HOP = 0.62;
/** A happy hop on the way: up with both arms out, turned to the player at the top (`round` radians), and on. */
export function joyPose(t: number, round: number, o: ActPose): ActPose {
  const u = Math.min(1, Math.max(0, t / JOY_LEN));
  const there = smooth(u / 0.3) * smooth((1 - u) / 0.3);
  o.yaw = round * there;
  o.up = JOY_HOP * 4 * u * (1 - u);
  o.sy = 1 + 0.08 * there;
  o.sxz = 1 - 0.04 * there;
  o.headUp = 0.3 * there;
  o.arms = "joy";
  o.armAt = u;
  o.armK = smooth(u / 0.15) * smooth((1 - u) / 0.2);
  o.face = there > 0.3 ? FACE.happy : FACE.own;
  return o;
}

/** Seconds of a glance back over the shoulder. */
export const GLANCE_LEN = 1.5;
/** The most a head turns on its shoulders (radians). */
export const NECK = 1.55;
/** A rider's: its own chest already sways with the beast under it. */
export const RIDER_NECK = 1.3;
/** A glance back: the body turns `round` and the head the rest (`neck`), holds, and home. `side` is the way it turns. */
export function glancePose(t: number, round: number, side: number, o: ActPose, neck = NECK): ActPose {
  const u = Math.min(1, Math.max(0, t / GLANCE_LEN));
  const k = smooth(u / 0.17) * smooth((1 - u) / 0.17);
  o.yaw += (round - o.yaw) * k;
  o.headYaw += (side * neck - o.headYaw) * k;
  o.headUp = 0.3 * k;
  o.face = k > 0.5 ? FACE.happy : FACE.own;
  return o;
}

// ------------------------------------------------------------ on the body

const Q = new THREE.Quaternion();
const E = new THREE.Euler();
/** Lay an act on a troop's lean node (after leanQuaternion): it pivots about the feet, a flyer about its middle. */
export function layAct(node: THREE.Object3D, pivotY: number, o: ActPose): void {
  node.position.y = pivotY + o.up;
  node.scale.set(o.sxz, o.sy, o.sxz);
  if (o.yaw || o.nod || o.roll) node.quaternion.multiply(Q.setFromEuler(E.set(o.nod, o.yaw, o.roll, "YXZ")));
}

// ----------------------------------------------------------- on the bones

/** The bones an act lays over the clips, and their numbers in BONES. */
const OVER = ["upperarml", "lowerarml", "upperarmr", "lowerarmr", "head"].map((n) => BONE_INDEX.get(n)!);
const HEAD_AT = OVER.length - 1;
const lined = new Map<Act, WeakMap<THREE.AnimationClip, number[][]>>();

/**
 * A blade, an axe, a staff or a cannon that stands up out of its fist lies
 * across its owner's own face when that arm goes up beside the head (a gun's
 * mouth came to rest on an eye): in a joy it stays low, and the free hand
 * says it all. What is held tipped forward is clear of the face.
 */
export const armsFor = (u: Pick<KitUnit, "tip">, act: Act): Act => (act === "joy" && u.tip.y > 0.5 ? "joyLow" : act);

/** An act's arms over this unit's idle: for each of the four limbs, one rotation a key. */
function armsOf(u: KitUnit, act: Act): number[][] | null {
  const k = ARMS[act];
  if (!k) return null;
  const idle = u.actions.idle.getClip();
  let by = lined.get(act);
  if (!by) lined.set(act, (by = new WeakMap()));
  let v = by.get(idle);
  if (!v) {
    const all = poseValues(k, idle, parentsOf(u), u.bones.map((b) => b.quaternion), u.bones.map((b) => b.position));
    by.set(idle, (v = OVER.map((i) => all[i])));
  }
  return v;
}

/** Give the bones back to the clips: the mixer writes only what changed, so what lay over them goes first. */
export function dropAct(u: KitUnit): void {
  if (!u.over?.on) return;
  u.over.on = false;
  for (let i = 0; i < OVER.length; i++) u.bones[OVER[i]].quaternion.fromArray(u.over.was, i * 4);
}

/** Copy a swarm leader's pose without the act or the mood the leader itself is in (OVER is animate.ts MOOD_BONES, in its order). */
export function copyPose(u: KitUnit, leader: KitUnit): void {
  for (let i = 0; i < u.bones.length; i++) {
    u.bones[i].quaternion.copy(leader.bones[i].quaternion);
    u.bones[i].position.copy(leader.bones[i].position);
  }
  // Off with the leader's own mood (animate.ts dressMood: it lies on top) and then its own act: they are its business.
  if (leader.over?.on) for (let i = 0; i < OVER.length; i++) u.bones[OVER[i]].quaternion.fromArray(leader.over.was, i * 4);
  else if (leader.worn) for (let i = 0; i < OVER.length; i++) u.bones[OVER[i]].quaternion.copy(leader.kept[i]);
}

const A = new THREE.Quaternion();
const B = new THREE.Quaternion();
/** The face a unit wears (smile.ts FACE); also while it is stunned or frozen and its bones hold still. */
export function wearFace(u: KitUnit, face: number): void {
  const f = (u.mesh.material as THREE.Material).userData.face as { value: number } | undefined;
  if (f) f.value = face;
}

/** Lay an act's arms and head over the pose the clips left (dropAct takes them off again next frame). */
export function layBones(u: KitUnit, o: ActPose | undefined): void {
  if (!o || (o.armK <= 0 && !o.headYaw && !o.headUp && !o.headTilt)) return;
  const over = (u.over ??= { on: false, was: new Float32Array(OVER.length * 4) });
  over.on = true;
  for (let i = 0; i < OVER.length; i++) u.bones[OVER[i]].quaternion.toArray(over.was, i * 4);
  const arms = o.arms && o.armK > 0 ? armsOf(u, armsFor(u, o.arms)) : null;
  if (arms) {
    const n = arms[0].length / 4;
    const at = Math.min(1, Math.max(0, o.armAt)) * (n - 1);
    const k = Math.min(n - 1, Math.floor(at));
    const f = smooth(at - k);
    for (let i = 0; i < HEAD_AT; i++) {
      A.fromArray(arms[i], k * 4);
      if (f > 0) A.slerp(B.fromArray(arms[i], (k + 1) * 4), f);
      u.bones[OVER[i]].quaternion.slerp(A, o.armK);
    }
  }
  // About the head's own axes: round, up, and over to one side.
  u.bones[HEAD_BONE].quaternion.multiply(Q.setFromEuler(E.set(-o.headUp, o.headYaw, o.headTilt, "YXZ")));
}
