/**
 * How a body reacts to giving and taking a blow, on top of its clip or rig
 * pose: it leans back and gathers before a strike, lunges through it, kicks
 * back from a shot; and when struck it squashes, springs back, reels away
 * from the blow and, if it is light, hops.
 *
 * Pure numbers from the attack timer and the time since a hit. The scene
 * adds them to the BODY only (scene/views/animate.ts): the team disc, the
 * shadow and the health bar stay on the spot the battle says, so a child
 * always sees where a troop really stands.
 */
import type { AttackStyle, Weight } from "./archetypes";

/** Offsets on a body: tiles along its facing and up, a nod (radians, + forward) and its scale. */
export interface StrikePose {
  fwd: number;
  up: number;
  nod: number;
  sxz: number;
  sy: number;
}

export function newStrikePose(): StrikePose {
  return { fwd: 0, up: 0, nod: 0, sxz: 1, sy: 1 };
}

/** Seconds from the blow to the end of the lunge, and back to the stance. */
export const LUNGE_OUT = 0.07;
export const LUNGE_BACK = 0.26;
/** Farthest any body leans out of its spot (tiles). */
export const LUNGE_MAX = 0.42;

const LUNGE: Record<Weight, number> = { light: 0.3, medium: 0.38, heavy: 0.34 };

const smooth = (t: number): number => {
  const c = t <= 0 ? 0 : t >= 1 ? 1 : t;
  return c * c * (3 - 2 * c);
};

/**
 * The body's own part of an attack. `windup` 0..1 is the anticipation,
 * `since` the seconds since the blow landed (Infinity when there was none).
 * `amount` scales it all (0 under a stun; less under reduced motion).
 */
export function strikePose(windup: number, since: number, style: AttackStyle, weight: Weight, amount: number, out: StrikePose): StrikePose {
  out.fwd = out.up = out.nod = 0;
  out.sxz = out.sy = 1;
  if (amount <= 0) return out;
  if (style === "shoot" || style === "cast") {
    // A shot kicks the body back; a spell rocks it forward a little.
    const draw = smooth(windup);
    const kick = since < 0.24 ? 1 - smooth(since / 0.24) : 0;
    const back = style === "shoot" ? (weight === "heavy" ? 0.24 : 0.15) : -0.12;
    out.fwd = amount * (-0.05 * draw - back * kick);
    out.nod = amount * (-0.06 * draw - (style === "shoot" ? 0.14 : -0.12) * kick);
    out.sy = 1 - amount * 0.07 * kick;
    out.sxz = 1 + amount * 0.05 * kick;
    return out;
  }
  const big = LUNGE[weight];
  // Gather: lean back, sink a little, a heavy arm goes up on its toes.
  const g = windup * windup;
  let k = 0;
  if (since < LUNGE_OUT) k = 0.45 + 0.55 * smooth(since / LUNGE_OUT);
  else if (since < LUNGE_OUT + LUNGE_BACK) k = 1 - smooth((since - LUNGE_OUT) / LUNGE_BACK);
  if (k > 0) {
    out.fwd = amount * big * k;
    out.nod = amount * (weight === "heavy" ? 0.2 : 0.24) * k;
    // Stretched into the blow, squashed as it bites.
    const bite = since < LUNGE_OUT ? 0 : k;
    out.sy = 1 - amount * (style === "slam" ? 0.16 : 0.09) * bite;
    out.sxz = 1 + amount * (style === "slam" ? 0.1 : 0.06) * bite;
    if (style === "spin") {
      out.fwd *= 0.35;
      out.nod *= 0.3;
    }
    return out;
  }
  out.fwd = -amount * 0.16 * g;
  out.nod = -amount * (style === "slam" ? 0.2 : 0.16) * g;
  out.up = amount * (style === "slam" ? 0.14 : 0.03) * g;
  out.sy = 1 + amount * (style === "slam" ? 0.07 : -0.05) * g;
  out.sxz = 1 - amount * (style === "slam" ? 0.04 : -0.03) * g;
  return out;
}

/** Seconds a struck body takes to settle. */
export const REEL_TIME = 0.3;
/** Peak lean away from a blow (radians) and how far the body is knocked (tiles), per weight. */
export const REEL_LEAN: Record<Weight, number> = { light: 0.42, medium: 0.3, heavy: 0.15 };
export const REEL_PUSH: Record<Weight, number> = { light: 0.2, medium: 0.14, heavy: 0.06 };
/** Peak height of a light troop's hop when it is struck (tiles). */
export const REEL_HOP: Record<Weight, number> = { light: 0.26, medium: 0.1, heavy: 0 };

/** Offsets on a struck body: along the blow and up (tiles), the lean along it, and its scale. */
export interface ReelPose {
  push: number;
  up: number;
  lean: number;
  sxz: number;
  sy: number;
}

export function newReelPose(): ReelPose {
  return { push: 0, up: 0, lean: 0, sxz: 1, sy: 1 };
}

/**
 * How hard a hit of `lost` health throws a body of `maxHp`, 0.3 (a scratch)
 * to 1 (a third of its health or 500 points).
 */
export function reelPower(lost: number, maxHp: number): number {
  const share = Math.max(lost / Math.max(1, maxHp) / 0.33, lost / 500);
  return Math.min(1, 0.3 + 0.7 * Math.max(0, share));
}

/** A struck body `t` seconds after the hit, thrown with `power` 0..1. */
export function reelPose(t: number, power: number, weight: Weight, out: ReelPose): ReelPose {
  out.push = out.up = out.lean = 0;
  out.sxz = out.sy = 1;
  if (t < 0 || t >= REEL_TIME || power <= 0) return out;
  const u = t / REEL_TIME;
  // The blow bites in a frame or two, then the body springs home past its rest once.
  const bite = u < 0.14 ? smooth(u / 0.14) : (1 - (u - 0.14) / 0.86) ** 2;
  const spring = u < 0.14 ? smooth(u / 0.14) : Math.cos(((u - 0.14) / 0.86) * Math.PI * 1.6) * (1 - (u - 0.14) / 0.86) ** 1.5;
  out.push = REEL_PUSH[weight] * power * bite;
  out.lean = REEL_LEAN[weight] * power * bite;
  out.up = REEL_HOP[weight] * power * Math.sin(Math.PI * Math.min(1, u * 1.35));
  out.sy = 1 - 0.24 * power * spring;
  out.sxz = 1 + 0.15 * power * spring;
  return out;
}
