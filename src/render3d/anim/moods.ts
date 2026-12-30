/**
 * MOODS: what a spell leaves on whoever lives through it, for a second or
 * two, each spell its own and all of them gentle:
 *
 * - soot (Fireball, Comet): bowled back on its heels, ash on the hat and the
 *   hair, smudges on the cheeks, wide eyes blinking and a thread of smoke, then a good shake;
 * - jolt (Zap, and any stun): stiff as a board, hair and hat standing on end;
 * - ice (Freeze): inside a block of ice, only the eyes move; a shiver when it thaws;
 * - duck (Arrows): down small with both arms over the head, then a peek;
 * - glee (Heal): pink cheeks, closed happy eyes and a hop;
 * - dizzy (Tornado): whirled round, then swaying with swirling eyes;
 * - keen (Rage): leaning into every step under determined brows.
 *
 * Pure numbers from the time since the spell reached the troop. The scene
 * (scene/views/moods.ts) puts them on the BODY only: the disc, the shadow and
 * the health bar never move, and the battle knows nothing of any of it.
 * With less motion nothing hops, shakes, spins or shivers: the soot, the
 * eyes, the ice and a still pose stay.
 */

export type MoodKind = "soot" | "jolt" | "ice" | "duck" | "glee" | "dizzy" | "keen";
/** The eyes drawn over a face (scene/fx/faces.ts paints them). */
export type EyeKind = "wide" | "tight" | "happy" | "swirl" | "left" | "right" | "keen" | "soot" | "sootShut" | "wideOdd" | "sootOdd";

/** Seconds each mood lasts. The jolt and the ice hold for as long as the battle says; this is what follows. */
export const MOOD_TIME: Readonly<Record<MoodKind, number>> = { soot: 2.1, jolt: 0.45, ice: 0.9, duck: 1.05, glee: 1.4, dizzy: 2.1, keen: 0 };
/** Seconds into the soot at which the shake begins. */
export const SHAKE_AT = 1.4;
/** From when to when (seconds) a troop on its way looks round at its own player in a mood: see what happened to me! (scene/views/hello.ts) */
export const SHOWS: Readonly<Partial<Record<MoodKind, readonly [number, number]>>> = { soot: [0.12, 1.3], glee: [0.05, 1.05], dizzy: [0.75, 1.75] };
/** Seconds a tornado whirls a body before it sways. */
export const WHIRL_TIME = 0.8;

/** What a mood does to a body this moment. */
export interface MoodPose {
  /** Tiles to the side and up. */
  x: number;
  up: number;
  /** Radians: nod (+ forward), tilt, turn. */
  nod: number;
  tilt: number;
  turn: number;
  sxz: number;
  sy: number;
  /** The head's own turn and how far it looks up (radians), and how far it stands on end (1 as built). */
  headTurn: number;
  headUp: number;
  headTall: number;
  /** 0..1: how sooty the hat and the hair are, how far the arms are in the mood's own pose. */
  soot: number;
  arms: number;
  eyes: EyeKind | null;
}

export function newMoodPose(): MoodPose {
  return { x: 0, up: 0, nod: 0, tilt: 0, turn: 0, sxz: 1, sy: 1, headTurn: 0, headUp: 0, headTall: 1, soot: 0, arms: 0, eyes: null };
}

const smooth = (t: number): number => {
  const c = t <= 0 ? 0 : t >= 1 ? 1 : t;
  return c * c * (3 - 2 * c);
};
/** Up over `a` seconds from 0, down over `b` seconds to `end`. */
const hold = (t: number, a: number, b: number, end: number): number => smooth(t / a) * smooth((end - t) / b);
const TAU = Math.PI * 2;

/**
 * The mood `kind`, `t` seconds after it began. `held` while the battle still
 * holds the troop (a stun, a freeze); then `t` counts from its release.
 * `move` false keeps everything still (less motion).
 */
export function moodPose(kind: MoodKind, t: number, held: boolean, move: boolean, out: MoodPose): MoodPose {
  Object.assign(out, REST);
  if (t < 0) return out;
  const end = MOOD_TIME[kind];
  switch (kind) {
    case "soot": {
      if (t >= end) return out;
      const shake = move ? hold(t - SHAKE_AT, 0.1, 0.15, 0.6) : 0;
      out.soot = smooth(t / 0.06) * smooth((SHAKE_AT + 0.5 - t) / 0.35);
      // Bowled back on its heels, arms hanging out, the face up from under its hat: it sways there until the shake.
      const back = smooth(t / 0.09) * smooth((SHAKE_AT + 0.05 - t) / 0.25);
      out.nod = -0.2 * back;
      out.headUp = 0.34 * back;
      out.arms = back;
      // Three wags a second, the body a little after the head.
      out.headTurn = 0.85 * shake * Math.sin(TAU * 3 * (t - SHAKE_AT));
      out.tilt = 0.12 * shake * Math.sin(TAU * 3 * (t - SHAKE_AT) - 0.9) + (move ? 0.1 * back * Math.sin(TAU * 0.95 * t) : 0);
      const blink = (t > 0.42 && t < 0.54) || (t > 0.92 && t < 1.04);
      if (t < SHAKE_AT + 0.3) out.eyes = blink || (move && t > SHAKE_AT) ? "sootShut" : "soot";
      return out;
    }
    case "jolt": {
      if (!held && t >= end) return out;
      const k = held ? 1 : 1 - smooth(t / 0.12);
      // Let go, the head bobs back down past its rest and up again.
      const spring = held || !move ? 0 : Math.sin(TAU * 2.4 * t) * Math.exp(-7 * t);
      out.headTall = 1 + 0.42 * k - 0.28 * spring;
      out.sy = 1 + 0.1 * k - 0.16 * spring;
      out.sxz = 1 - 0.05 * k + 0.1 * spring;
      out.up = move ? 0.12 * k : 0;
      out.arms = k;
      out.headUp = 0.16 * k;
      if (held || t < 0.12) out.eyes = "wide";
      return out;
    }
    case "ice": {
      if (held) {
        // The eyes look round, slowly: nothing else can move.
        out.eyes = t % 1.6 < 0.8 ? "left" : "right";
        return out;
      }
      if (t >= end) return out;
      const k = hold(t, 0.08, 0.3, end);
      out.arms = k;
      out.sy = 1 - 0.08 * k;
      if (move) out.x = 0.055 * k * Math.sin(TAU * 9 * t);
      out.eyes = t < 0.65 ? "tight" : null;
      return out;
    }
    case "duck": {
      if (t >= end) return out;
      const k = hold(t, 0.09, 0.25, end);
      const peek = smooth((t - 0.55) / 0.15);
      out.arms = k * (1 - 0.6 * peek);
      out.sy = 1 - k * (0.36 - 0.14 * peek);
      out.sxz = 1 + 0.1 * k;
      out.nod = 0.2 * k * (1 - peek);
      out.eyes = peek < 0.5 ? "tight" : "wide";
      return out;
    }
    case "glee": {
      if (t >= end) return out;
      const k = hold(t, 0.15, 0.3, end);
      out.arms = move ? k : 0;
      if (move) {
        // Two hops, the second a small one.
        const hop = (t - 0.12) / 0.42;
        if (hop > 0 && hop < 2) out.up = (hop < 1 ? 0.34 : 0.18) * Math.sin(Math.PI * (hop % 1));
        out.tilt = 0.14 * k * Math.sin((TAU * t) / 0.84);
      }
      out.sy = 1 + 0.07 * k;
      out.eyes = "happy";
      return out;
    }
    case "dizzy": {
      if (t >= end) return out;
      if (move) {
        // One turn and a half and home, slowing down; then round and round on the spot like a top running out.
        const u = Math.min(1, t / WHIRL_TIME);
        out.turn = TAU * 2 * (u + u * (1 - u) * 0.5);
        out.up = 0.18 * Math.sin(Math.PI * u);
        const w = smooth((t - WHIRL_TIME * 0.7) / 0.3) * smooth((end - t) / 0.7);
        const a = TAU * 1.3 * (t - WHIRL_TIME * 0.7);
        out.tilt = 0.3 * w * Math.sin(a);
        out.nod = 0.22 * w * Math.cos(a);
        out.headTurn = 0.3 * w * Math.sin(a - 1);
      }
      out.arms = hold(t, 0.1, 0.4, end);
      if (t > WHIRL_TIME * 0.8 || !move) out.eyes = "swirl";
      return out;
    }
    default:
      out.nod = 0.13;
      out.eyes = "keen";
      return out;
  }
}
const REST: Readonly<MoodPose> = newMoodPose();
