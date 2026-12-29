/**
 * The tower crews' celebration poses (S16), for the moment on the field
 * before the results card: the cheer (both arms up in a V, pumping), a kind
 * shrug after a loss, and a friendly wave after a draw.
 *
 * Each is made here as a clip over the crew's own idle:
 * every bone keeps its idle's first pose, and a few (arms, chest, head) turn
 * by the amounts below, keyed in time, about their own axes. A pose fades in
 * over the idle and out again, on the unit's own mixer. Reads nothing of
 * the battle; writes nothing but the unit's bones.
 */
import * as THREE from "three";
import { BONES } from "./loader";
import type { KitUnit } from "./unit";

export type CrewPose = "cheer" | "shrug" | "wave";

/** A direction in the CHARACTER's frame: x its left hand's side, y up, z its front. */
export type Dir = readonly [number, number, number];
/** A turn in the character's frame, radians about x, then y, then z (the head's nod, turn and tilt). */
type Turn = readonly [number, number, number];
/** The limbs a pose aims: each points its bone (shoulder to elbow, elbow to wrist) along a direction. */
type Limb = "upperarml" | "lowerarml" | "upperarmr" | "lowerarmr";
export interface Key {
  t: number;
  /** Where each limb points at this moment (the others keep the idle). */
  aim?: Readonly<Partial<Record<Limb, Dir>>>;
  /** The head's turn at this moment. */
  head?: Turn;
}

/** The bone at the far end of each aimed limb. */
const LIMB_END: Readonly<Record<Limb, (typeof BONES)[number]>> = {
  upperarml: "lowerarml",
  lowerarml: "wristl",
  upperarmr: "lowerarmr",
  lowerarmr: "wristr",
};

const DEG = Math.PI / 180;
/** Mirror a left-side direction for the right arm. */
export const mirror = (d: Dir): Dir => [-d[0], d[1], d[2]];
/** Both arms pointing as `upper` and `lower` (given for the left arm), and a head turn. */
const both = (upper: Dir, lower: Dir, head?: Turn): Omit<Key, "t"> => ({
  aim: { upperarml: upper, lowerarml: lower, upperarmr: mirror(upper), lowerarmr: mirror(lower) },
  head,
});

/*
 * The battle camera looks steeply down from in front, and the crews' heads
 * are big: a hand held straight up hides behind the head, and a hand held
 * forward drops on the screen. So the poses hold the hands WIDE and a
 * little back, where the camera sees them beside the head.
 */
/** The cheer: elbows out, forearms up beside the head, reaching higher on every other key. */
const armsUp = (high: boolean): Omit<Key, "t"> =>
  high ? both([0.7, 0.55, -0.3], [0.35, 0.9, -0.25], [-0.12, 0, 0]) : both([0.85, 0.35, -0.3], [0.55, 0.78, -0.2], [-0.06, 0, 0]);
/** The shrug: elbows by the sides, forearms out wide and a little up, palms open; the head on one side. */
const shrugUp = (tilt: number): Omit<Key, "t"> => both([0.42, -0.85, -0.2], [0.95, 0.25, -0.05], [-0.05, 0, tilt * DEG]);
/**
 * The wave: the free (left) arm held up and swung side to side from the
 * shoulder (the forearms are short: a wave from the elbow alone does not
 * show), the head tilted toward it; the right arm keeps its idle.
 */
const waveArm = (out: number): Omit<Key, "t"> => {
  const a = out * DEG;
  const dir: Dir = [Math.sin(a), Math.cos(a), -0.25];
  return { aim: { upperarml: dir, lowerarml: [Math.sin(a * 0.7), Math.cos(a * 0.7), -0.2] }, head: [0, 0, -10 * DEG] };
};

/** The pose's keys: at `times`, the moment `at(i)`; the first and last keys are the idle. */
const keyed = (times: readonly number[], at: (i: number) => Omit<Key, "t">): Key[] =>
  times.map((t, i) => (i === 0 || i === times.length - 1 ? { t } : { t, ...at(i) }));

/**
 * The poses: keys in seconds; between keys the bones blend smoothly. The
 * first and last keys are the idle, so a pose rises out of it and settles
 * back. The cheer's arm pumps match the crew's hops (CHEER_HOP_SEC).
 */
export const CREW_POSES: Readonly<Record<CrewPose, { length: number; keys: readonly Key[] }>> = {
  cheer: {
    length: 2.4,
    keys: keyed([0, 0.18, 0.42, 0.66, 0.9, 1.14, 1.38, 1.62, 1.86, 2.4], (i) => armsUp(i % 2 === 0)),
  },
  shrug: {
    length: 2.0,
    keys: keyed([0, 0.3, 0.85, 1.4, 2.0], (i) => shrugUp(i === 2 ? 8 : 15)),
  },
  wave: {
    length: 2.0,
    keys: keyed([0, 0.3, 0.6, 0.9, 1.2, 1.5, 2.0], (i) => waveArm(i % 2 ? 15 : 55)),
  },
};

/** Seconds between the crew's hops while it cheers (one hop per arm pump, two keys). */
export const CHEER_HOP_SEC = 0.48;

/** Seconds a pose takes to fade in over the idle, and out again. */
export const POSE_BLEND_SEC = 0.18;

/** What a crew is doing for the celebration (kept on the crew, stepped by poseCrew). */
export interface PoseState {
  pose: CrewPose | null;
  /** Seconds since the pose began. */
  t: number;
  /** 0..1: how much of the pose shows over the idle. */
  blend: number;
  action?: THREE.AnimationAction;
}

const made = new Map<string, THREE.AnimationClip>();
const E = new THREE.Euler();

/** The quaternion a clip's track for `bone` starts at, or null. */
function firstQuat(clip: THREE.AnimationClip, bone: string): THREE.Quaternion | null {
  const tr = clip.tracks.find((k) => k.name === `${bone}.quaternion`);
  if (!tr) return null;
  const v = tr.values;
  return new THREE.Quaternion(v[0], v[1], v[2], v[3]);
}

const V = new THREE.Vector3();
const W = new THREE.Vector3();

/**
 * A pose's clip over an idle clip: every bone held at the idle's first
 * pose, the aimed limbs pointing where the keys say and the head turning.
 * `parents` gives each bone's parent (BONES index, -1 for none) and `rest`
 * and `offsets` each bone's rest rotation and its offset from its parent.
 */
export function poseClip(
  pose: CrewPose,
  idle: THREE.AnimationClip,
  parents: readonly number[],
  rest: readonly THREE.Quaternion[],
  offsets: readonly THREE.Vector3[],
): THREE.AnimationClip {
  const key = `${pose}:${idle.name}`;
  const hit = made.get(key);
  if (hit) return hit;
  const def = CREW_POSES[pose];
  const values = poseValues(def.keys, idle, parents, rest, offsets);
  const times = def.keys.map((k) => k.t);
  const tracks: THREE.KeyframeTrack[] = [];
  BONES.forEach((bone, i) => {
    tracks.push(new THREE.QuaternionKeyframeTrack(`${bone}.quaternion`, times, values[i]));
    // Positions (the hips' height) stay at the idle's first frame.
    const pos = idle.tracks.find((t) => t.name === `${bone}.position`);
    if (pos) {
      const v = pos.values;
      tracks.push(new THREE.VectorKeyframeTrack(`${bone}.position`, [0, def.length], [v[0], v[1], v[2], v[0], v[1], v[2]]));
    }
  });
  const clip = new THREE.AnimationClip(`crew-${key}`, def.length, tracks);
  made.set(key, clip);
  return clip;
}

/** Each bone's own rotation (four numbers a key, by BONES index) at a pose's `keys`, made over an idle clip. */
export function poseValues(
  keys: readonly Key[],
  idle: THREE.AnimationClip,
  parents: readonly number[],
  rest: readonly THREE.Quaternion[],
  offsets: readonly THREE.Vector3[],
): number[][] {
  // The idle's first pose, and each bone's rotation in the character's frame.
  const local = BONES.map((b, i) => firstQuat(idle, b) ?? rest[i].clone());
  const model: THREE.Quaternion[] = [];
  BONES.forEach((_, i) => {
    const p = parents[i];
    model[i] = (p >= 0 ? model[p].clone() : new THREE.Quaternion()).multiply(local[i]);
  });
  const index = (b: string): number => (BONES as readonly string[]).indexOf(b);
  const values: number[][] = BONES.map(() => []);
  for (const k of keys) {
    // Each bone's change in the character's frame, parents first (BONES lists them first).
    const delta: THREE.Quaternion[] = [];
    BONES.forEach((bone, i) => {
      const p = parents[i];
      const inherited = p >= 0 ? delta[p] : new THREE.Quaternion();
      const aim = k.aim?.[bone as Limb];
      if (aim) {
        // Point the limb: from where the idle points it to where the key wants it.
        const end = index(LIMB_END[bone as Limb]);
        V.copy(offsets[end]).applyQuaternion(model[i]).normalize();
        W.set(aim[0], aim[1], aim[2]).normalize();
        delta[i] = new THREE.Quaternion().setFromUnitVectors(V, W);
      } else if (bone === "head" && k.head) {
        delta[i] = new THREE.Quaternion().setFromEuler(E.set(k.head[0], k.head[1], k.head[2], "XYZ")).multiply(inherited);
      } else {
        delta[i] = inherited;
      }
      // Its own rotation: L' = M(parent)^-1 * D(parent)^-1 * D * M(parent) * L.
      const mp = p >= 0 ? model[p] : new THREE.Quaternion();
      const q = mp.clone().invert().multiply(inherited.clone().invert()).multiply(delta[i]).multiply(mp).multiply(local[i]);
      values[i].push(q.x, q.y, q.z, q.w);
    });
  }
  return values;
}

/** The clip a pose plays on a unit: the pose made over the unit's own idle. */
function clipFor(u: KitUnit, pose: CrewPose): THREE.AnimationClip | null {
  return poseClip(pose, u.actions.idle.getClip(), parentsOf(u), u.bones.map((b) => b.quaternion), u.bones.map((b) => b.position));
}

/** Each bone's parent by BONES index, -1 for none. */
export function parentsOf(u: Pick<KitUnit, "bones">): number[] {
  return u.bones.map((b) => (b.parent && (b.parent as THREE.Bone).isBone ? u.bones.indexOf(b.parent as THREE.Bone) : -1));
}

/**
 * Start (no `dt`), change, or step a crew's pose. `pose` null fades the
 * pose out and hands the bones back to the idle. Returns true while a pose
 * still shows (the caller then skips the usual idle / attack drive).
 */
export function poseCrew(u: KitUnit, s: PoseState, pose: CrewPose | null, dt?: number): boolean {
  if (pose !== s.pose && pose !== null) {
    s.action?.stop();
    const clip = clipFor(u, pose);
    s.pose = pose;
    s.t = 0;
    s.blend = 0;
    s.action = undefined;
    if (clip) {
      const a = u.mixer.clipAction(clip);
      a.reset();
      a.setLoop(THREE.LoopOnce, 1);
      a.clampWhenFinished = true;
      a.setEffectiveWeight(0);
      a.play();
      s.action = a;
    }
  }
  if (dt === undefined) return s.pose !== null;
  if (s.pose === null && s.blend <= 0) return false;
  s.t += dt;
  const want = pose === null ? 0 : 1;
  s.blend = want > s.blend ? Math.min(1, s.blend + dt / POSE_BLEND_SEC) : Math.max(0, s.blend - dt / POSE_BLEND_SEC);
  const k = s.blend * s.blend * (3 - 2 * s.blend);
  // Only the idle under the pose: no walk or attack while the crew celebrates.
  u.actions.idle.setEffectiveWeight(1 - k);
  u.actions.walk.setEffectiveWeight(0);
  u.actions.attack.setEffectiveWeight(0);
  u.actions.hit?.setEffectiveWeight(0);
  s.action?.setEffectiveWeight(k);
  u.weights = [1, 0, 0];
  u.mixer.update(dt);
  if (pose === null && s.blend <= 0) {
    s.action?.stop();
    s.action = undefined;
    s.pose = null;
    return false;
  }
  return true;
}
