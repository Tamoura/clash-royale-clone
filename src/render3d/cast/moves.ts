/**
 * Our own attack moves for the modelled cast, made in code over the shared
 * rig: every kind of blow has a wind-up, a blow and a follow-through of its
 * own that read from behind and above on an upright phone (a troop is about
 * 45 px tall there and shows the back of its head).
 *
 * What reads at that size is the OUTLINE, so a move is written as where the
 * weapon points on the ground plan, not as joint angles: out to the side,
 * hanging down the back, straight ahead. A hand held over the head hides
 * behind it, so nothing important is ever held there. A weapon (or a bare
 * fist, or a caster's light) grows a little through the blow.
 *
 * Each move becomes one AnimationClip, posed from the battle's attack timer
 * like the pack's clips (animate.ts): t = 0 below is the very frame the blow
 * lands. Made once per move, body kind and grip, and shared by every unit.
 *
 * The arms of the moods a spell leaves (anim/moods.ts) are made here too.
 */
import * as THREE from "three";
import type { MoodKind } from "../anim/moods";
import { BONES, BONE_INDEX, LOWER_BODY } from "./loader";
import type { Variant } from "./types";

/** The kinds of blow. */
export type MoveId = "slice" | "chop" | "cleave" | "smash" | "thrust" | "whirl" | "bow" | "gun" | "cast" | "hurl" | "dual" | "jab";

/** A direction in the character's frame: x to its LEFT hand, y up, z ahead. */
type Dir = readonly [number, number, number];
/** A turn in degrees: nod (+ forward), turn (+ to its left), tilt. */
type Turn = readonly [number, number, number];

/** One moment of a move. What a beat leaves out stays as the beat before had it. */
interface Beat {
  /** Seconds from the blow (0: it lands). */
  t: number;
  /** The whole body, then what the chest and the head add to it. */
  body?: Turn;
  chest?: Turn;
  head?: Turn;
  /** The hips' height over the stance (rig units). */
  up?: number;
  /** Where the right and the left arm point: shoulder to elbow, elbow to wrist. */
  r?: readonly [Dir, Dir];
  l?: readonly [Dir, Dir];
  /** Where the right hand's weapon points, and which way its flat (a bow's belly) faces. */
  tip?: Dir;
  flat?: Dir;
  /** The same for a weapon in the left hand. */
  tipL?: Dir;
  /** Size of what the hands hold (1 as built). */
  grow?: number;
}

export interface Move {
  beats: readonly Beat[];
  /** When it is back in its first beat, ready for the next. */
  end: number;
  /** Directions turn with the body (a spinner's), instead of staying on the ground plan. */
  turns?: boolean;
  /** Bare fists grow, not a weapon. */
  fists?: boolean;
}

const UP: Dir = [0, 1, 0];
const NONE: Turn = [0, 0, 0];
const mirror = (d: Dir): Dir => [-d[0], d[1], d[2]];
/** Both arms alike (given for the left one). */
const arms = (a: Dir, b: Dir): Pick<Beat, "l" | "r"> => ({ l: [a, b], r: [mirror(a), mirror(b)] });
const LOOSE: Beat["l"] = [[0.45, -0.85, 0], [0.3, -0.8, 0.5]];

/** A spinner's turns: from `a` degrees to `b` between two moments, a key every 90 degrees or so. */
function turns(t0: number, t1: number, a: number, b: number, more: Partial<Beat>): Beat[] {
  const n = Math.ceil(Math.abs(b - a) / 80);
  return Array.from({ length: n + 1 }, (_, i) => {
    // Off like a top, slower toward the end.
    const u = i / n;
    return { ...more, t: t0 + (t1 - t0) * (0.75 * u + 0.25 * u * u), body: [6, a + (b - a) * u, 0] as const };
  });
}

/*
 * The moves. Read them as pictures: the wind-up holds a moment before the
 * blow, the blow takes two or three frames, the follow-through hangs.
 */
export const MOVES: Readonly<Record<MoveId, Move>> = {
  // Sword far out to the right, body coiled after it; a flat sweep across the front; arm and sword hang far left.
  slice: {
    end: 0.5,
    beats: [
      { t: -0.44, body: [0, -15, 0], r: [[-0.7, -0.6, 0.1], [-0.6, 0, 0.7]], l: LOOSE, tip: [-0.75, 0.55, 0.4], flat: UP },
      { t: -0.17, body: [-8, -68, 0], chest: [0, -18, 8], head: [0, 40, 0], up: -0.05, r: [[-0.95, 0.25, -0.2], [-1, 0.3, -0.1]], tip: [-1, 0.2, -0.3], grow: 1.25 },
      { t: -0.06, body: [-10, -74, 0], tip: [-0.95, 0.25, -0.42] },
      { t: 0, body: [8, 0, 0], chest: [6, 0, 0], head: [0, 0, 0], r: [[-0.5, 0, 0.85], [-0.2, 0, 1]], tip: [-0.1, 0, 1], grow: 1.5 },
      { t: 0.05, body: [12, 52, 0], chest: [0, 18, -8], head: [0, -30, 0], r: [[0.6, 0, 0.8], [0.95, 0, 0.3]], tip: [1, 0.05, 0.25] },
      { t: 0.09, body: [12, 66, 0], tip: [1, 0.12, -0.25] },
      { t: 0.27, body: [10, 60, 0], tip: [1, 0.05, -0.2], grow: 1.35 },
    ],
  },
  // Up on its toes, the tool hanging down behind the right shoulder; over the top; bent down over it.
  chop: {
    end: 0.46,
    beats: [
      { t: -0.4, r: [[-0.7, -0.6, 0.2], [-0.5, 0.2, 0.7]], l: LOOSE, tip: [-0.5, 0.85, 0.2], flat: [0, 0, 1] },
      { t: -0.17, body: [-24, -22, 0], up: 0.12, r: [[-0.75, 0.65, -0.2], [-0.6, 0.75, -0.3]], l: [[0.8, 0.1, 0.5], [0.7, 0.3, 0.6]], tip: [-0.6, 0.05, -0.9], flat: [0, 1, 0], grow: 1.25 },
      { t: -0.06, body: [-28, -24, 0], up: 0.2, tip: [-0.6, -0.1, -0.9] },
      { t: -0.025, body: [0, -8, 0], tip: [-0.35, 1, 0.1], grow: 1.5 },
      { t: 0, body: [22, 4, 0], up: 0, r: [[-0.4, 0.1, 0.9], [-0.15, -0.1, 1]], l: [[0.7, -0.3, -0.6], [0.8, -0.1, -0.6]], tip: [-0.12, 0.05, 1], grow: 1.6 },
      { t: 0.05, body: [28, 24, 0], up: -0.08, r: [[-0.1, -0.3, 0.95], [0.6, -0.3, 0.8]], tip: [0.65, -0.45, 0.6] },
      { t: 0.25, body: [26, 26, 0], tip: [0.68, -0.5, 0.5], grow: 1.4 },
    ],
  },
  // The great sword: both hands high, the blade down the whole back; a hop; over the top and into the ground.
  cleave: {
    end: 0.64,
    beats: [
      { t: -0.52, r: [[-0.5, -0.7, 0.5], [0.1, 0.1, 1]], l: [[0.3, -0.7, 0.6], [-0.5, 0.1, 0.8]], tip: [-0.7, 0.75, 0.2], flat: [0, 0, 1] },
      { t: -0.22, body: [-22, -26, 0], up: 0.05, r: [[-0.75, 0.7, 0], [-0.2, 0.9, -0.4]], l: [[0.3, 0.9, 0.3], [-0.5, 0.8, -0.2]], tip: [-0.72, 0.1, -0.8], flat: UP, grow: 1.12 },
      { t: -0.08, body: [-27, -30, 0], up: 0.34, tip: [-0.75, -0.15, -0.8] },
      { t: -0.035, body: [0, -10, 0], up: 0.3, tip: [-0.4, 1, 0.1], grow: 1.25 },
      { t: 0, body: [26, 0, 0], up: 0, r: [[-0.4, 0, 0.9], [0.2, -0.2, 1]], l: [[0.4, 0, 0.9], [-0.2, -0.2, 1]], tip: [-0.05, -0.05, 1], grow: 1.32 },
      { t: 0.05, body: [30, 24, 0], up: -0.1, r: [[-0.1, -0.3, 0.95], [0.7, -0.5, 0.6]], l: [[0.8, -0.4, 0.4], [0.5, -0.5, 0.7]], tip: [0.75, -0.55, 0.4] },
      { t: 0.36, body: [27, 28, 0], tip: [0.75, -0.62, 0.32], grow: 1.25 },
    ],
  },
  // Two fists thrown wide and high beside the head, big; both down in front with the whole body.
  smash: {
    end: 0.62,
    fists: true,
    beats: [
      { t: -0.5, ...arms([0.75, -0.65, 0.1], [0.6, -0.4, 0.7]) },
      { t: -0.2, body: [-20, 0, 0], up: 0.08, ...arms([0.85, 0.5, -0.2], [0.75, 0.7, -0.2]), grow: 1.7 },
      { t: -0.07, body: [-25, 0, 0], up: 0.22, ...arms([0.8, 0.6, -0.3], [0.7, 0.75, -0.35]), grow: 1.85 },
      { t: 0, body: [30, 0, 0], up: -0.04, ...arms([0.45, 0, 0.9], [0.2, -0.2, 1]), grow: 2 },
      { t: 0.05, body: [34, 0, 0], up: -0.14, ...arms([0.6, -0.5, 0.7], [0.35, -0.7, 0.6]) },
      { t: 0.3, body: [31, 0, 0], grow: 1.7 },
    ],
  },
  // Side on, the shaft swung out to the right; then the whole length of arm and shaft straight ahead.
  thrust: {
    end: 0.46,
    beats: [
      { t: -0.42, body: [0, -20, 0], r: [[-0.7, -0.6, 0.2], [-0.4, -0.1, 0.9]], l: LOOSE, tip: [-0.6, 0.5, 0.7], flat: UP },
      { t: -0.18, body: [-14, -64, 0], head: [0, 40, 0], r: [[-0.8, 0.1, -0.7], [-0.8, 0.3, -0.2]], l: [[0.5, -0.1, 0.9], [0, 0.2, 1]], tip: [-0.95, 0.45, 0.1], grow: 1.1 },
      { t: -0.07, body: [-17, -72, 0], tip: [-1, 0.4, -0.05] },
      { t: 0, body: [18, 34, 0], head: [0, -20, 0], up: -0.06, r: [[-0.35, 0.05, 1], [-0.1, 0.05, 1]], l: [[0.7, -0.2, -0.7], [0.8, 0, -0.6]], tip: [-0.12, 0.1, 1], grow: 1.5 },
      { t: 0.24, body: [20, 38, 0], tip: [-0.1, 0.05, 1], grow: 1.42 },
    ],
  },
  // Coiled far round to the right, both arms and the axe straight out; a turn and a half, the head going by; a wide stop.
  whirl: {
    end: 0.66,
    turns: true,
    beats: [
      { t: -0.5, body: [0, -20, 0], r: [[-0.7, -0.5, 0.4], [-0.3, 0, 0.9]], l: [[0.3, -0.6, 0.7], [-0.6, 0.2, 0.7]], tip: [-0.75, 0.6, 0.2], flat: UP },
      { t: -0.24, body: [4, -120, 0], up: -0.1, r: [[-1, 0, 0.1], [-1, 0.05, 0]], l: [[-0.3, 0, 0.95], [-0.9, 0.05, 0.4]], tip: [-1, 0.05, 0], grow: 1.3 },
      ...turns(-0.13, 0.32, -128, 432, { up: 0.06, grow: 1.45 }),
      { t: 0.44, body: [4, 440, 0], up: -0.06, grow: 1.3 },
    ],
  },
  // The bow raised level like an arch over the head and drawn; let go, both arms fly open and it stands out to the right.
  bow: {
    end: 0.4,
    beats: [
      { t: -0.42, body: [0, 10, 0], r: [[-0.7, -0.7, 0.1], [-0.6, -0.5, 0.6]], l: LOOSE, tip: [-0.5, 0.8, 0.3], flat: [-0.7, 0, 0.7] },
      { t: -0.2, body: [-10, 50, 0], head: [0, -40, 0], r: [[-0.1, 0.5, 0.85], [0, 0.65, 0.75]], l: [[0.8, 0.3, -0.5], [-0.3, 0.6, 0.7]], tip: [-1, 0.12, 0], flat: [0, 0.2, 1], grow: 1.6 },
      { t: -0.03, body: [-18, 56, 0], l: [[0.8, 0.3, -0.7], [0.1, 0.5, 0.6]], grow: 1.75 },
      { t: 0.035, body: [-14, 6, 0], head: [0, 0, 0], up: 0.08, r: [[-0.9, 0.4, 0.3], [-0.95, 0.45, 0.1]], l: [[0.9, 0.4, -0.2], [0.9, 0.5, -0.3]], tip: [-0.35, 0.9, 0.2], flat: [-0.8, 0, 0.6], grow: 1.55 },
      { t: 0.18, body: [-10, 4, 0], up: 0, grow: 1.4 },
    ],
  },
  // The long barrel stands upright by the right shoulder, comes down to point at the one it aims at, and the shot
  // kicks it up again and the body back. It never swings to the side: there it pointed at a friend's head.
  gun: {
    end: 0.44,
    beats: [
      { t: -0.46, body: [0, -14, 0], r: [[-0.85, -0.5, 0.15], [-0.35, 0.15, 0.9]], l: [[0.2, -0.5, 0.85], [-0.65, 0.1, 0.75]], tip: [-0.3, 0.9, 0.35], flat: UP },
      { t: -0.2, body: [2, -28, 0], head: [0, 20, 0], up: -0.08, r: [[-1, 0.05, 0.2], [-0.25, 0.25, 0.95]], l: [[-0.05, 0.05, 1], [-0.8, 0.15, 0.6]], tip: [-0.12, 0.2, 1], grow: 1.35 },
      { t: -0.01, body: [6, -28, 0], grow: 1.4 },
      { t: 0.035, body: [-28, -22, 0], up: 0.14, r: [[-1, 0.3, 0], [-0.45, 0.85, 0.1]], l: [[0.9, 0.1, 0.4], [0.9, 0.3, 0.3]], tip: [-0.35, 1, 0.15], grow: 1.5 },
      { t: 0.2, body: [-18, -18, 0], up: 0, tip: [-0.35, 1, 0.3], grow: 1.35 },
    ],
  },
  // On its toes, the staff (or the open hand) high out to the right with its light growing; flung forward from there.
  cast: {
    end: 0.44,
    fists: true,
    beats: [
      { t: -0.5, r: [[-0.6, -0.7, 0.2], [-0.5, 0, 0.8]], l: LOOSE, tip: [-0.35, 0.95, 0.1], flat: [0, 0, 1] },
      { t: -0.22, body: [-12, -34, 0], up: 0.1, r: [[-0.9, 0.45, 0], [-0.8, 0.65, 0.1]], l: [[0.85, -0.1, 0.4], [0.9, 0.1, 0.5]], tip: [-0.6, 0.85, 0], grow: 1.6 },
      { t: -0.07, body: [-17, -42, 0], up: 0.16, tip: [-0.72, 0.75, -0.15], grow: 1.8 },
      { t: 0, body: [16, 16, 0], up: 0, r: [[-0.4, 0.2, 0.9], [-0.2, 0.1, 1]], l: [[0.7, -0.2, -0.6], [0.8, 0, -0.6]], tip: [-0.05, 0.3, 1], grow: 1.9 },
      { t: 0.06, body: [18, 30, 0], r: [[0, 0.1, 1], [0.5, 0.15, 0.9]], tip: [0.6, 0.35, 0.75] },
      { t: 0.22, body: [18, 34, 0], tip: [0.7, 0.3, 0.7], grow: 1.6 },
    ],
  },
  // Wound right round with the axe trailing; it leaves the hand on the blow, the empty arm stays out after it.
  hurl: {
    end: 0.74,
    beats: [
      { t: -0.55, body: [0, -20, 0], r: [[-0.7, -0.6, 0.2], [-0.5, 0, 0.8]], l: LOOSE, tip: [-0.75, 0.6, 0.3], flat: UP },
      { t: -0.2, body: [-14, -88, 0], head: [0, 50, 0], up: -0.05, r: [[-0.8, 0.3, -0.5], [-0.8, 0.3, -0.5]], l: [[0.4, 0.1, 0.9], [0.2, 0.3, 0.9]], tip: [-0.85, 0.2, -0.5], grow: 1.3 },
      { t: -0.06, body: [-16, -96, 0], tip: [-0.75, 0.2, -0.65], grow: 1.4 },
      { t: 0, body: [16, 20, 0], head: [0, 0, 0], r: [[-0.4, 0.2, 0.9], [-0.1, 0.15, 1]], l: [[0.7, -0.3, -0.6], [0.8, 0, -0.6]], tip: [0, 0.1, 1], grow: 1.3 },
      { t: 0.03, body: [22, 40, 0], grow: 0.02 },
      { t: 0.5, body: [16, 32, 0] },
    ],
  },
  // One of a swarm: a hop up with its small weapon close beside its head, and a poke. Nothing grows and nothing swings
  // wide: fifteen blades side by side were one striped fan that hid their owners. The face stays up.
  jab: {
    end: 0.34,
    beats: [
      { t: -0.36, r: [[-0.7, -0.65, 0.2], [-0.35, 0.1, 0.9]], l: LOOSE, tip: [-0.3, 0.9, 0.25], flat: [1, 0, 0] },
      { t: -0.15, body: [-12, -16, 0], up: 0.1, r: [[-0.85, 0.1, -0.1], [-0.35, 0.9, 0]], l: [[0.85, -0.1, 0.3], [0.7, 0.4, 0.4]], tip: [-0.3, 1, -0.15] },
      { t: -0.06, body: [-16, -18, 0], up: 0.26, tip: [-0.32, 1, -0.2] },
      { t: 0, body: [8, 6, 0], up: 0.04, r: [[-0.4, 0, 0.9], [-0.1, -0.05, 1]], tip: [-0.1, 0.05, 1] },
      { t: 0.05, body: [10, 10, 0], up: 0 },
      { t: 0.14, body: [8, 8, 0], tip: [-0.12, 0.2, 1] },
    ],
  },
  // A blade in each hand: both high like a V, both down in front and through (they never cross, nor lie level).
  dual: {
    end: 0.46,
    beats: [
      { t: -0.42, ...arms([0.6, -0.7, 0.15], [0.35, -0.45, 0.8]), tip: [-0.35, -0.25, 1], tipL: [0.35, -0.25, 1], flat: UP },
      { t: -0.17, body: [-16, 0, 0], up: 0.1, ...arms([0.95, 0.3, -0.2], [1, 0.3, -0.2]), tip: [-0.8, 0.95, 0.1], tipL: [0.8, 0.95, 0.1], grow: 1.3 },
      { t: -0.06, body: [-20, 0, 0], up: 0.16, tip: [-0.85, 1, 0], tipL: [0.85, 1, 0] },
      { t: 0, body: [20, 0, 0], up: 0, ...arms([0.4, 0, 0.9], [0.1, 0, 1]), tip: [-0.08, 0, 1], tipL: [0.08, 0, 1], grow: 1.5 },
      { t: 0.06, body: [26, 0, 0], ...arms([0.45, -0.5, 0.75], [0.3, -0.7, 0.6]), tip: [-0.2, -0.85, 0.5], tipL: [0.2, -0.85, 0.5], grow: 1.25 },
      { t: 0.22, body: [22, 0, 0], tip: [-0.22, -0.9, 0.35], tipL: [0.22, -0.9, 0.35], grow: 1.1 },
    ],
  },
};

/** Where in a move's clip (0..1) its blow lands. */
export function moveContact(id: MoveId): number {
  const { beats, end } = MOVES[id];
  return -beats[0].t / (end - beats[0].t);
}

/** The move that takes the place of each of the packs' attack clips (a variant may name another: types.ts `move`). */
const FOR_CLIP: Readonly<Record<string, MoveId>> = {
  "1H_Melee_Attack_Slice_Diagonal": "slice",
  "1H_Melee_Attack_Chop": "chop",
  "1H_Melee_Attack_Stab": "thrust",
  "2H_Melee_Attack_Chop": "cleave",
  "2H_Melee_Attack_Spin": "whirl",
  "Dualwield_Melee_Attack_Chop": "dual",
  Unarmed_Melee_Attack_Punch_A: "smash",
  Throw: "hurl",
  "1H_Ranged_Shoot": "bow",
  "2H_Ranged_Shoot": "gun",
  Spellcast_Shoot: "cast",
  Spellcast_Raise: "cast",
};
/**
 * How a figure on the field fights (a tower's crew keeps the pack's own clip: it stands among battlements).
 * `calm` (less motion): the spinner sweeps instead of going round.
 */
export function moveOf(v: Pick<Variant, "attack" | "move">, calm = false): MoveId | undefined {
  const id = v.move ?? FOR_CLIP[v.attack];
  return calm && id === "whirl" ? "slice" : id;
}

const DEG = Math.PI / 180;
const E = new THREE.Euler();
const V = new THREE.Vector3();
const W = new THREE.Vector3();
const N = new THREE.Vector3();
const M4 = new THREE.Matrix4();
const M5 = new THREE.Matrix4();

const turnQ = (t: Turn | undefined): THREE.Quaternion => (t ? new THREE.Quaternion().setFromEuler(E.set(t[0] * DEG, t[1] * DEG, t[2] * DEG, "YXZ")) : new THREE.Quaternion());

/** The rotation that lays axis `a` along `to` and turns flat `f` as near `face` as it goes. */
function frame(a: THREE.Vector3, f: THREE.Vector3, to: THREE.Vector3, face: THREE.Vector3): THREE.Quaternion {
  const basis = (m: THREE.Matrix4, u: THREE.Vector3, w: THREE.Vector3): THREE.Matrix4 => {
    const y = u.clone().normalize();
    const x = y.clone().cross(w);
    if (x.lengthSq() < 1e-4) x.set(1, 0, 0).addScaledVector(y, -y.x);
    x.normalize();
    return m.makeBasis(x, y, x.clone().cross(y));
  };
  return new THREE.Quaternion().setFromRotationMatrix(basis(M4, to, face).multiply(basis(M5, a, f).transpose()));
}

/** How a hand slot holds a weapon: the way it points and its flat's normal, in the slot's own space. */
type Grip = "kit" | "held" | "side";
const GRIPS: Readonly<Record<Grip, readonly [Dir, Dir]>> = {
  // The packs' swords, axes and staffs stand along the slot's y.
  kit: [[0, 1, 0], [0, 0, 1]],
  // Our own hand-held props are tipped by props.ts `held`.
  held: [[0, -0.5817, -0.8134], [0, 0.8134, -0.5817]],
  // The crossbow lies along the slot's x.
  side: [[1, 0, 0], [0, 1, 0]],
};

/** What a figure's hand holds, as its bake has it: the far end of it in the hand slot's space (0 for nothing), and whether it rides a mount. */
export interface Fighter {
  tip: THREE.Vector3;
  rider: boolean;
  /** Less motion: its feet stay on the ground, no hop goes with the blow. */
  calm?: boolean;
}

/** The grip a weapon is held in: the axis its far end lies nearest to. */
function gripOf(tip: THREE.Vector3): Grip {
  const along = (g: Grip): number => tip.dot(V.set(...GRIPS[g][0]));
  const all = Object.keys(GRIPS) as Grip[];
  return tip.lengthSq() < 0.01 ? "held" : all.reduce((a, b) => (along(b) > along(a) + 1e-3 ? b : a));
}

const ARM = { upperarml: ["l", 0, "lowerarml"], lowerarml: ["l", 1, "wristl"], upperarmr: ["r", 0, "lowerarmr"], lowerarmr: ["r", 1, "wristr"] } as const;
/** A stance: the first pose of the clip a figure stands in, as each bone's own rotation (BONES order). */
interface Stance {
  parent: number[];
  local: THREE.Quaternion[];
  bones: readonly THREE.Bone[];
}

const trackOf = (clip: THREE.AnimationClip, bone: string, what: string): THREE.KeyframeTrack | undefined => clip.tracks.find((k) => k.name === `${bone}.${what}`);

function stanceOf(clip: THREE.AnimationClip, bones: readonly THREE.Bone[]): Stance {
  return {
    bones,
    parent: bones.map((b) => (b.parent && (b.parent as THREE.Bone).isBone ? (BONE_INDEX.get(b.parent.name) ?? -1) : -1)),
    local: BONES.map((b, i) => {
      const q = trackOf(clip, b, "quaternion")?.values;
      return q ? new THREE.Quaternion(q[0], q[1], q[2], q[3]) : bones[i].quaternion.clone();
    }),
  };
}

/** Each bone's own rotation at a beat, parents first (BONES lists them so). `rider`: the legs belong to the mount, the chest does all the turning. */
function solve({ parent, local, bones }: Stance, beat: Beat, slot: readonly THREE.Vector3[], rider: boolean, spun = false): THREE.Quaternion[] {
  const body = turnQ(beat.body);
  const aim = (d: Dir, out: THREE.Vector3): THREE.Vector3 => {
    out.set(d[0], d[1], d[2]).normalize();
    return spun ? out.applyQuaternion(body) : out;
  };
  // In the character's frame first.
  const pose: THREE.Quaternion[] = [];
  return BONES.map((bone, i) => {
    const p = parent[i];
    const q = (p >= 0 ? pose[p].clone() : new THREE.Quaternion()).multiply(local[i]);
    const arm = ARM[bone as keyof typeof ARM] as readonly ["l" | "r", 0 | 1, string] | undefined;
    if (bone === (rider ? "spine" : "hips")) q.premultiply(body);
    if (bone === "spine") q.premultiply(body.clone().multiply(turnQ(beat.chest)).multiply(body.clone().invert()));
    else if (bone === "head") q.premultiply(turnQ(beat.head));
    else if (arm && beat[arm[0]]) {
      // Point the limb where the beat wants it, by the shortest turn from where the body carries it.
      V.copy(bones[BONE_INDEX.get(arm[2])!].position).applyQuaternion(q).normalize();
      q.premultiply(new THREE.Quaternion().setFromUnitVectors(V, aim(beat[arm[0]]![arm[1]], W)));
    } else {
      const tip = bone === "handslotr" ? beat.tip : bone === "handslotl" ? beat.tipL : undefined;
      if (tip) q.copy(frame(slot[0], slot[1], aim(tip, W), aim(beat.flat ?? UP, N)));
    }
    pose[i] = q;
    return (p >= 0 ? pose[p].clone().invert() : new THREE.Quaternion()).multiply(q);
  });
}

const made = new Map<string, THREE.AnimationClip>();

/** A move's clip for a figure over the stance clip it fights from, `bones` the rig's rest. */
export function moveClip(id: MoveId, { tip, rider, calm }: Fighter, stance: THREE.AnimationClip, bones: readonly THREE.Bone[]): THREE.AnimationClip {
  const grip = gripOf(tip);
  const { beats: way, end, turns: spun, fists } = MOVES[id];
  // Home again by the way it stood (a spinner on round to where it looked).
  const home: Beat = { up: 0, body: NONE, chest: NONE, head: NONE, ...way[0], grow: 1, t: end };
  const beats = [...way, home];
  // A gauntlet or an orb in the palm grows with the hand; anything longer by itself.
  const grows = fists && tip.length() < 0.5 ? "wrist" : "handslot";
  const key = `${id}:${grip}:${grows}:${rider ? "rider" : calm ? "calm" : "foot"}:${stance.name}`;
  const hit = made.get(key);
  if (hit) return hit;
  const st = stanceOf(stance, bones);
  const slot = GRIPS[grip].map((d) => new THREE.Vector3(...d));
  const hips = trackOf(stance, "hips", "position")?.values ?? bones[1].position.toArray();
  const times = beats.map((b) => b.t - beats[0].t);
  const turned: number[][] = BONES.map(() => []);
  const grown: number[] = [];
  const height: number[] = [];
  const now: Beat = { t: 0 };
  for (const beat of beats) {
    Object.assign(now, beat);
    const g = now.grow ?? 1;
    grown.push(g, g, g);
    height.push(hips[0], hips[1] + (calm ? 0 : (now.up ?? 0)), hips[2]);
    solve(st, now, slot, rider, spun).forEach((q, i) => {
      // The short way round from the key before.
      const out = turned[i];
      const n = out.length;
      const s = n && out[n - 4] * q.x + out[n - 3] * q.y + out[n - 2] * q.z + out[n - 1] * q.w < 0 ? -1 : 1;
      out.push(q.x * s, q.y * s, q.z * s, q.w * s);
    });
  }
  const tracks: THREE.KeyframeTrack[] = [];
  BONES.forEach((bone, i) => {
    if (rider && LOWER_BODY.has(bone)) return; // a rider sits
    tracks.push(new THREE.QuaternionKeyframeTrack(`${bone}.quaternion`, times, turned[i]));
    const at = trackOf(stance, bone, "position")?.values;
    if (bone === "hips") tracks.push(new THREE.VectorKeyframeTrack("hips.position", times, height));
    else if (at) tracks.push(new THREE.VectorKeyframeTrack(`${bone}.position`, [0], [at[0], at[1], at[2]]));
  });
  for (const s of ["l", "r"]) tracks.push(new THREE.VectorKeyframeTrack(`${grows}${s}.scale`, times, grown));
  const clip = new THREE.AnimationClip(key, times[times.length - 1], tracks);
  clip.optimize(); // a bone that keeps still needs no keys
  made.set(key, clip);
  return clip;
}

/** What the arms do in a mood (anim/moods.ts). */
const MOOD_ARMS: Readonly<Record<MoodKind, Pick<Beat, "l" | "r">>> = {
  // Hands over the ears, elbows out.
  duck: arms([0.9, 0.5, 0.1], [-0.15, 1, 0.1]),
  // Stiff, out and up: a Y, never a level T (a cross).
  jolt: arms([0.85, 0.45, 0], [0.8, 0.65, 0]),
  // Hugging itself.
  ice: arms([0.75, -0.6, 0.5], [-0.75, 0.15, 0.75]),
  // Elbows out, hands up beside the head.
  glee: arms([0.85, 0.4, -0.25], [0.55, 0.85, -0.2]),
  // Hanging out from the body, limp.
  soot: arms([0.8, -0.6, 0.05], [0.7, -0.6, 0.3]),
  // Out for balance.
  dizzy: arms([0.9, -0.5, 0], [0.95, -0.25, 0]),
};
/** The arm bones of MOOD_ARMS, by BONES index. */
export const ARM_BONES: readonly number[] = Object.keys(ARM).map((b) => BONE_INDEX.get(b)!);
const armPoses = new Map<string, readonly THREE.Quaternion[]>();

/** The arms of a mood for a figure that stands in `stance`: a rotation for each of ARM_BONES. */
export function moodArms(kind: MoodKind, stance: THREE.AnimationClip, bones: readonly THREE.Bone[]): readonly THREE.Quaternion[] {
  const key = `${kind}:${stance.name}`;
  let pose = armPoses.get(key);
  if (!pose) {
    const all = solve(stanceOf(stance, bones), { t: 0, ...MOOD_ARMS[kind] }, [], false);
    armPoses.set(key, (pose = ARM_BONES.map((i) => all[i])));
  }
  return pose;
}
