/**
 * How a crown tower comes down, in about a second and a half: the walls
 * buckle for a beat, sink into their own dust, and the four roofs and a few
 * blocks tumble off, bounce twice and come to rest exactly where the ruin
 * keeps them (towerCraft.ts craftRuin), with a torn scrap of the team's banner
 * on a snapped pole.
 *
 * Pure and render-only: the ruin's little variety is seeded from the
 * tower's place with its own small RNG (never the sim's), and every pose is
 * a closed-form function of time, so any frame rate (or a hitch) gives the
 * same motion and always the same tidy heap.
 */

/** Downward acceleration of a tumbling piece, units/s². */
export const FALL_GRAVITY = 20;
/** Share of its speed a piece keeps at each bounce. */
export const FALL_BOUNCE = 0.32;
/** The walls shake and crumple for this long before the roofs leave them, seconds. */
export const FALL_BUCKLE = 0.24;
/** Then they sink into the stump over this long. */
export const FALL_SINK = 0.4;
/** Every piece lies still by now (a side tower; a king's higher roofs take a little longer). */
export const FALL_TIME = 1.5;
export const FALL_TIME_KING = 1.75;
/** When what is left of the team's banner shows on its broken corner, inside the dust. */
export const FLAG_RISE = 0.5;
export const FLAG_RISE_KING = 0.55;
/** How long it takes to spring up there. */
export const FLAG_RISE_TIME = 0.4;

/** One piece's flight: from its place on the tower to its rest in the heap (tower-local units). */
export interface FallPiece {
  x0: number;
  y0: number;
  z0: number;
  x1: number;
  y1: number;
  z1: number;
  /** The way it tips over (a unit vector on the ground). */
  dx: number;
  dz: number;
  /** Its tilt when it leaves the tower (a damaged roof already leans), and the full turn it ends with, radians. */
  tilt0: number;
  turn: number;
  /** Its turn about the upright by the time it rests. */
  yaw: number;
  /** Upward speed at launch. */
  up: number;
  /** Seconds into the fall that it leaves. */
  launch: number;
  /** Hidden until its launch (blocks and the banner; the roofs take over from the tower's own). */
  pops: boolean;
  /** Does not fly: stands up in place with a little spring (the banner). */
  rises?: boolean;
}

export interface FallPose {
  x: number;
  y: number;
  z: number;
  /** Turn toward (dx, dz), and about the upright. */
  turn: number;
  yaw: number;
  scale: number;
  /** Bounces so far (0 in the first flight). */
  bounces: number;
  resting: boolean;
}

export function newFallPose(): FallPose {
  return { x: 0, y: 0, z: 0, turn: 0, yaw: 0, scale: 1, bounces: 0, resting: false };
}

/** mulberry32: a tiny seeded PRNG in [0, 1) for render-only variety. */
export function seededRandom(seed: number): () => number {
  let a = (seed * 2654435761) >>> 0 || 0x9e3779b9;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Shares of the way across (and of the turn) a piece covers in its flight and its two bounces. */
const ARC_SHARE = [0.76, 0.18, 0.06] as const;

/** Speed at a piece's first landing. */
function landingSpeed(p: FallPiece): number {
  return Math.sqrt(Math.max(0.01, p.up * p.up + 2 * FALL_GRAVITY * (p.y0 - p.y1)));
}

/** Seconds into the fall when a piece lies still. */
export function settleAt(p: FallPiece): number {
  if (p.rises) return p.launch + FLAG_RISE_TIME;
  const v = landingSpeed(p);
  return p.launch + (p.up + v + 2 * v * (FALL_BOUNCE + FALL_BOUNCE * FALL_BOUNCE)) / FALL_GRAVITY;
}

/** Piece `p`'s pose `t` seconds into the fall, written into `out`. */
export function fallPose(p: FallPiece, t: number, out: FallPose): FallPose {
  let tau = t - p.launch;
  out.bounces = 0;
  out.resting = false;
  out.scale = p.pops && tau < 0.07 ? Math.max(0, tau) / 0.07 : 1;
  if (p.rises) {
    const k = Math.min(1, Math.max(0, tau / FLAG_RISE_TIME)) - 1;
    out.x = p.x1;
    out.y = p.y1;
    out.z = p.z1;
    out.turn = p.turn;
    out.yaw = p.yaw;
    out.scale = tau <= 0 ? 0 : 1 + 2.7 * k * k * k + 1.7 * k * k; // up, a little past, and back
    out.resting = tau >= FLAG_RISE_TIME;
    return out;
  }
  let u = 0;
  let y = p.y0;
  if (tau > 0) {
    const g = FALL_GRAVITY;
    let vy = p.up;
    let impact = landingSpeed(p);
    let time = (vy + impact) / g;
    let done = 0;
    let arc = 0;
    for (; arc < 3; arc++) {
      if (tau < time) {
        u = done + ARC_SHARE[arc] * (tau / time);
        y = (arc === 0 ? p.y0 : p.y1) + vy * tau - 0.5 * g * tau * tau;
        break;
      }
      tau -= time;
      done += ARC_SHARE[arc];
      out.bounces++;
      vy = impact = impact * FALL_BOUNCE;
      time = (2 * vy) / g;
    }
    if (arc === 3) {
      u = 1;
      y = p.y1;
      out.resting = true;
    }
  }
  out.x = out.resting ? p.x1 : p.x0 + (p.x1 - p.x0) * u;
  out.z = out.resting ? p.z1 : p.z0 + (p.z1 - p.z0) * u;
  out.y = y;
  out.turn = p.tilt0 + (p.turn - p.tilt0) * u;
  out.yaw = p.yaw * u;
  return out;
}

export interface WallPose {
  /** Lean toward x and z (radians), the height left (1 whole, 0 gone) and how far the walls bulge. */
  leanX: number;
  leanZ: number;
  tall: number;
  wide: number;
}

/**
 * The walls `t` seconds into the fall: a quick crumple (two shudders and a
 * squash) through FALL_BUCKLE, then straight down into the stump, faster and
 * faster, leaning a little to one side.
 */
export function wallPose(t: number, side: number, out: WallPose): WallPose {
  const b = Math.min(1, Math.max(0, t / FALL_BUCKLE));
  const k = Math.min(1, Math.max(0, (t - FALL_BUCKLE) / FALL_SINK));
  const shudder = Math.sin(b * Math.PI * 4) * 0.035 * b * (1 - k);
  out.leanX = shudder + side * 0.12 * k;
  out.leanZ = shudder * 0.5 + 0.05 * k;
  out.tall = (1 - 0.1 * b * b) * (1 - k * k);
  out.wide = 1 + 0.05 * b + 0.06 * k;
  return out;
}
