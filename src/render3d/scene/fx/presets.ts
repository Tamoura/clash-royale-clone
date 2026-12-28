/**
 * Named particle presets: each is a list of emitter layers (pure data)
 * that emitPreset() turns into particle records for the additive (hot,
 * blooming) or alpha (smoke, chips) pool.
 *
 * Contract names used outside this package — keep them stable: 'dust',
 * 'smoke', 'smoke-column', 'chips' and 'ring'.
 *
 * Options: `radius` scales a layer's spawn area, speed and size (a ring's
 * final diameter is 2 x radius), `color` re-tints tintable layers, `count`
 * rescales every layer relative to the first, `side` is unused here.
 */
import * as THREE from "three";
import { MODE_BILLBOARD, MODE_GROUND, clearSpec, type ParticleSpec } from "../../particles";
import { CELL, SMOKE_CELLS } from "./atlas";

export type PoolKind = "add" | "alpha";

/** A fixed value or a [min, max] range picked uniformly. */
export type Range = number | readonly [number, number];

export interface Layer {
  pool: PoolKind;
  /** Atlas cell, or a list to pick from per particle. */
  cell: number | readonly number[];
  count: number;
  /**
   * Fewest particles the layer keeps after quality scaling (scaled by the
   * caller's count), for a beat that must read on every phone. Default 1.
   */
  min?: number;
  life: Range;
  delay?: Range;
  /** Launch direction: an upward cone, any direction, flat outward, straight down, or still. */
  dir: "up" | "sphere" | "out" | "down" | "none";
  /** Cone half-angle for 'up' (radians). */
  spread?: number;
  speed: Range;
  /** Extra vertical speed added after the direction. */
  vy?: Range;
  /** Horizontal spawn jitter radius. */
  area?: number;
  /** Spawn on the edge of the area circle instead of inside it. */
  edge?: boolean;
  /** Spawn height above the emit point. */
  height?: Range;
  gravity?: number;
  drag?: number;
  size0: Range;
  size1: Range;
  spin?: Range;
  color0: number;
  color1?: number;
  /** Colour multipliers: above 1 is HDR and feeds the bloom. */
  hdr0?: number;
  hdr1?: number;
  alpha0?: number;
  alpha1?: number;
  /** Random colour per particle (overrides color0/color1). */
  palette?: readonly number[];
  /** Streak length added per unit of screen speed (in sizes). */
  stretch?: number;
  /** Lie flat on the ground instead of facing the camera. */
  ground?: boolean;
  /** Depth nudge toward the camera, in sizes. */
  push?: number;
  /** Whether opts.color re-tints this layer (default true). */
  tint?: boolean;
  /** Whether opts.radius scales this layer (default true). */
  scales?: boolean;
  /** Upper bound on size0/size1 after radius scaling (impact puffs stay small, tiles). */
  maxSize?: number;
  /**
   * Dust kicked off the floor: without opts.color the layer takes the arena
   * floor's dust colour (Spawner.floorColor), fading to a deeper shade.
   */
  floor?: boolean;
}

export interface Spawner {
  spawn(kind: PoolKind, s: ParticleSpec): void;
  /** Uniform [0, 1) render randomness. */
  rand(): number;
  /** Particle count multiplier for the current quality. */
  scale(): number;
  /** The arena floor's dust colour (presets with `floor` layers use it). */
  floorColor?(): number;
}

export interface EmitOpts {
  z?: number;
  color?: number;
  radius?: number;
  count?: number;
  /** Seconds to wait before the effect starts. */
  delay?: number;
  /**
   * World units every particle is nudged toward the camera (in place of the
   * layers' own push): a burst over a tower's roof stays in front of it.
   */
  push?: number;
  /** Colours in place of a layer's own palette (the celebration's team-coloured confetti, S16). */
  palette?: readonly number[];
}

const SMOKE = SMOKE_CELLS;

/** A ribbon puff's birth size per unit of radius (the "ribbon-puff" preset's smallest size0). */
export const RIBBON_PUFF0 = 0.24;
/** Most ribbon puffs one frame sheds: a very slow frame leaves a gap rather than a flood. */
export const RIBBON_MAX_STEPS = 8;
/** How far apart ribbon puffs are shed, as a share of their birth size (at most half: a ribbon, not beads). */
export const RIBBON_SPACING = 0.5;
/** Seconds a fireball's ribbon outlives the impact. */
export const RIBBON_LINGER = 0.16;

/**
 * Bloom contract (art bible 5): the bloom threshold is a linear luminance
 * of 0.9, so only emissive CORES and SPARKS may carry hdr above 1 (fireball
 * and comet cores, sparks, embers, muzzle flashes). Rings, puffs, flames and
 * flashes over the field stay at or under 1 and mostly draw in the alpha
 * pool, where they can never brighten what is under them past their colour.
 * Puffs are outlined toon clouds tinted with the floor or the effect colour,
 * never opaque white; single-target impact puffs stay at or under
 * IMPACT_PUFF_MAX tiles.
 */
export const IMPACT_PUFF_MAX = 1.2;
/** The hdr ceiling for layers that are not cores or sparks (fx.test.ts checks it). */
export const PLAIN_HDR_MAX = 1;
/** Presets whose additive layers are cores or sparks (allowed above PLAIN_HDR_MAX). */
export const HOT_PRESETS: ReadonlySet<string> = new Set([
  "hitSpark", "crit", "muzzle", "embers", "smoke-column", "sparks", "zap-sparks", "rage-ember", "portal", "spark-burst", "fire-core", "dust-kick",
]);
/** The cream every impact star and ring falls back to (warm, never pure white). */
const CREAM = 0xfff1c4;

export const PRESETS: Record<string, readonly Layer[]> = {
  // Footstep dust: two tiny scuffs in the floor's colour.
  dust: [
    { pool: "alpha", cell: SMOKE, count: 2, life: [0.35, 0.5], dir: "up", spread: 1.2, speed: [0.3, 0.6], area: 0.15, height: 0.1, drag: 2, size0: [0.12, 0.18], size1: [0.35, 0.45], spin: [-1, 1], color0: 0xc9b99c, alpha0: 0.75, alpha1: 0, push: 0.5, floor: true, maxSize: IMPACT_PUFF_MAX },
  ],
  // Smouldering billows (damaged towers, death puffs): tinted by the caller.
  smoke: [
    { pool: "alpha", cell: SMOKE, count: 4, life: [0.7, 1.0], dir: "up", spread: 0.9, speed: [0.5, 1.1], area: 0.3, height: 0.2, drag: 1.6, gravity: -0.4, size0: [0.32, 0.45], size1: [0.8, 1.15], spin: [-0.8, 0.8], color0: 0x8a8278, color1: 0x5a544d, alpha0: 0.9, alpha1: 0, push: 0.5 },
  ],
  // A tall rising column (tower collapse): staggered billows plus cinders.
  "smoke-column": [
    { pool: "alpha", cell: SMOKE, count: 16, life: [1.6, 2.3], delay: [0, 1.2], dir: "up", spread: 0.35, speed: [1.4, 2.4], area: 0.9, height: [0.3, 1.2], drag: 0.6, gravity: -0.3, size0: [0.7, 1.0], size1: [1.9, 2.6], spin: [-0.5, 0.5], color0: 0x6e665d, color1: 0x3b3733, alpha0: 0.9, alpha1: 0, push: 0.4 },
    { pool: "add", cell: CELL.EMBER, count: 10, life: [0.8, 1.4], delay: [0, 0.8], dir: "up", spread: 0.6, speed: [2, 4], area: 0.8, height: 0.6, drag: 1.2, gravity: 1.5, size0: [0.12, 0.18], size1: 0.04, color0: 0xffa040, color1: 0xff3d00, hdr0: 1.8, hdr1: 1.1, alpha0: 1, alpha1: 0, tint: false },
  ],
  // Masonry chips knocked off a tower, with a little floor dust.
  chips: [
    { pool: "alpha", cell: CELL.CHIP, count: 8, life: [0.55, 0.8], dir: "up", spread: 1.1, speed: [3, 5.5], area: 0.35, height: 0.4, gravity: 16, size0: [0.16, 0.26], size1: [0.14, 0.2], spin: [-12, 12], color0: 0xa89a86, color1: 0x8b7c69, alpha0: 1, alpha1: 0.6 },
    { pool: "alpha", cell: SMOKE, count: 2, life: [0.4, 0.6], dir: "up", spread: 1.2, speed: [0.5, 1], area: 0.3, height: 0.3, drag: 2, size0: 0.3, size1: 0.75, color0: 0xb8ab98, alpha0: 0.7, alpha1: 0, push: 0.5, tint: false, floor: true },
  ],
  // Troop landing: a low ring of floor dust rolling outward.
  deployPuff: [
    { pool: "alpha", cell: SMOKE, count: 7, life: [0.45, 0.65], dir: "out", speed: [1.6, 2.4], vy: [0.2, 0.5], area: 0.3, edge: true, height: 0.15, drag: 3.5, size0: [0.28, 0.36], size1: [0.6, 0.8], spin: [-1, 1], color0: 0xc9b99c, alpha0: 0.85, alpha1: 0, push: 0.5, floor: true },
  ],
  // The team-colour landing burst: a ring snapping out and a few round spark beads popping up.
  deployBurst: [
    { pool: "alpha", cell: CELL.RING, count: 1, life: 0.32, dir: "none", speed: 0, height: 0.05, size0: 0.6, size1: 2, ground: true, color0: 0x3b82f6, alpha0: 0.85, alpha1: 0 },
    { pool: "alpha", cell: CELL.SPARK, count: 5, min: 3, life: [0.42, 0.58], dir: "up", spread: 0.9, speed: [2.2, 3.4], area: 0.25, edge: true, height: 0.2, drag: 2.5, gravity: 5, size0: [0.42, 0.5], size1: 0.18, spin: [-8, 8], color0: 0x3b82f6, alpha0: 1, alpha1: 0.2, push: 0.6, scales: false },
  ],
  // Contact: 4-6 inked spark beads flying off the struck target, plus a small hot core.
  hitSpark: [
    { pool: "alpha", cell: CELL.SPARK, count: 5, min: 4, life: [0.32, 0.45], dir: "sphere", speed: [2.4, 4.2], height: 0, drag: 3.5, gravity: 6, size0: [0.66, 0.78], size1: 0.34, spin: [-11, 11], color0: CREAM, alpha0: 1, alpha1: 0.3, push: 0.8, scales: false },
    { pool: "add", cell: CELL.SOFT, count: 1, life: 0.1, dir: "none", speed: 0, size0: 0.55, size1: 0.25, color0: 0xfff1c4, hdr0: 1.3, hdr1: 0.6, alpha0: 0.9, alpha1: 0, push: 1, tint: false, scales: false },
  ],
  // A huge hit: gold spark beads, a small hot core and a gold ring.
  crit: [
    { pool: "add", cell: CELL.SOFT, count: 1, life: 0.14, dir: "none", speed: 0, size0: 1.0, size1: 0.4, color0: 0xffe7a0, hdr0: 1.6, hdr1: 0.8, alpha0: 1, alpha1: 0, push: 1 },
    { pool: "alpha", cell: CELL.SPARK, count: 1, life: 0.3, dir: "none", speed: 0, size0: 0.9, size1: 0.35, spin: [-5, 5], color0: 0xffd23f, alpha0: 1, alpha1: 0, push: 1.2, tint: false },
    { pool: "alpha", cell: CELL.SPARK, count: 8, min: 5, life: [0.34, 0.5], dir: "sphere", speed: [4.5, 7], drag: 3.5, gravity: 7, size0: [0.46, 0.56], size1: 0.2, spin: [-10, 10], color0: 0xffd23f, alpha0: 1, alpha1: 0.2, push: 0.8 },
    { pool: "alpha", cell: CELL.RING, count: 1, life: 0.3, dir: "none", speed: 0, height: 0.06, size0: 0.4, size1: 2.2, ground: true, color0: 0xffd23f, alpha0: 0.8, alpha1: 0 },
  ],
  // Ranged shot leaving the barrel: a small hot core and three embers.
  muzzle: [
    { pool: "add", cell: CELL.FLARE, count: 1, life: 0.08, dir: "none", speed: 0, size0: 0.6, size1: 0.3, color0: 0xffb300, hdr0: 2, hdr1: 1, alpha0: 1, alpha1: 0, push: 1 },
    { pool: "add", cell: CELL.EMBER, count: 3, life: [0.15, 0.25], dir: "sphere", speed: [1.5, 3], drag: 4, size0: 0.12, size1: 0.04, color0: 0xffd36b, hdr0: 1.8, alpha0: 1, alpha1: 0 },
  ],
  // A skeleton falls apart: ivory bones and a little floor dust.
  boneShards: [
    { pool: "alpha", cell: CELL.BONE, count: 6, life: [0.5, 0.65], dir: "up", spread: 1.1, speed: [2.2, 3.6], height: 0.4, gravity: 12, size0: [0.24, 0.32], size1: [0.2, 0.26], spin: [-14, 14], color0: 0xe9dfc8, color1: 0xd6cab0, alpha0: 1, alpha1: 0.2 },
    { pool: "alpha", cell: SMOKE, count: 2, life: 0.45, dir: "up", spread: 1, speed: 0.6, height: 0.2, drag: 2, size0: 0.3, size1: 0.7, color0: 0xcfc7b8, alpha0: 0.7, alpha1: 0, push: 0.5, tint: false, floor: true },
  ],
  // A swarm member lands or falls (swarmFx.ts): a small, quick puff the
  // caller tints a soft team colour (a tinted sand in the Golden Age), gone
  // within SWARM_PUFF_LIFE, never a cream cloud.
  "swarm-puff": [
    { pool: "alpha", cell: SMOKE, count: 3, min: 2, life: [0.24, 0.34], dir: "up", spread: 1.1, speed: [0.5, 0.9], area: 0.15, height: 0.15, drag: 2.5, size0: [0.2, 0.26], size1: [0.42, 0.52], spin: [-1, 1], color0: 0x7f93bb, alpha0: 0.8, alpha1: 0, push: 0.5, scales: false },
  ],
  // A Classic swarm skeleton falling apart: three ivory bones, quickly gone.
  "swarm-bones": [
    { pool: "alpha", cell: CELL.BONE, count: 3, life: [0.26, 0.34], dir: "up", spread: 1.1, speed: [2, 3.2], height: 0.35, gravity: 14, size0: [0.2, 0.26], size1: [0.16, 0.2], spin: [-14, 14], color0: 0xe9dfc8, color1: 0xd6cab0, alpha0: 1, alpha1: 0.2, tint: false, scales: false },
  ],
  // Hot embers thrown up from fire (sparks: allowed past the threshold).
  embers: [
    { pool: "add", cell: CELL.EMBER, count: 12, life: [0.6, 1.1], dir: "up", spread: 1.2, speed: [2.5, 5.5], area: 0.4, height: 0.3, drag: 1.4, gravity: 3, size0: [0.12, 0.2], size1: 0.04, color0: 0xffb347, color1: 0xff3d00, hdr0: 2.2, hdr1: 1.1, alpha0: 1, alpha1: 0 },
  ],
  // Snowflakes drifting down over the area.
  snow: [
    { pool: "alpha", cell: CELL.SNOW, count: 22, life: [1.2, 1.9], delay: [0, 0.9], dir: "down", speed: [0.9, 1.5], area: 1, height: [1.6, 3.2], drag: 0.3, size0: [0.2, 0.32], size1: [0.14, 0.22], spin: [-2, 2], color0: 0xd6efff, alpha0: 0.95, alpha1: 0 },
  ],
  // Green hearts floating up (a plus sign is a cross: the owner's rule).
  "heal-plus": [
    { pool: "alpha", cell: CELL.HEART, count: 14, life: [0.9, 1.3], delay: [0, 0.7], dir: "up", spread: 0.25, speed: [1.1, 1.8], area: 0.85, height: [0.1, 0.6], drag: 0.5, size0: [0.5, 0.62], size1: [0.34, 0.42], color0: 0x5dff8f, color1: 0x2fd46f, alpha0: 1, alpha1: 0, push: 1 },
    { pool: "add", cell: CELL.SOFT, count: 6, life: [0.7, 1], delay: [0, 0.6], dir: "up", spread: 0.3, speed: [1, 1.6], area: 0.8, height: [0.1, 0.5], size0: 0.7, size1: 0.3, color0: 0x3fdc78, hdr0: 0.5, alpha0: 0.5, alpha1: 0 },
  ],
  // Purple rage embers rising, and slivers of the same light.
  "rage-ember": [
    { pool: "add", cell: CELL.EMBER, count: 10, life: [0.8, 1.3], dir: "up", spread: 0.3, speed: [0.9, 1.7], area: 0.9, height: [0, 0.4], drag: 0.6, size0: [0.1, 0.14], size1: 0.03, color0: 0xd36bff, color1: 0xff4db8, hdr0: 1.5, hdr1: 0.9, alpha0: 1, alpha1: 0 },
    { pool: "alpha", cell: CELL.DART, count: 11, life: [0.5, 0.85], delay: [0, 0.6], dir: "up", spread: 0.05, speed: [1.6, 2.6], area: 0.92, edge: true, height: 0, drag: 0.8, size0: 0.12, size1: 0.05, stretch: 2.4, color0: 0xff8ae6, alpha0: 0.9, alpha1: 0, push: 0.6 },
  ],
  // A flat ring snapping outward to 2 x radius (cream unless tinted).
  ring: [
    { pool: "alpha", cell: CELL.RING, count: 1, life: 0.3, dir: "none", speed: 0, height: 0.06, size0: 0.5, size1: 2, ground: true, color0: CREAM, alpha0: 0.85, alpha1: 0 },
  ],
  // Melee contact: a soft, quick ring (many land per second in a brawl).
  contact: [
    { pool: "alpha", cell: CELL.RING, count: 1, life: 0.24, dir: "none", speed: 0, height: 0.06, size0: 0.6, size1: 2, ground: true, color0: CREAM, alpha0: 0.55, alpha1: 0 },
  ],
  // The moment on the field after a win (S16, scene/celebrate.ts): big
  // pieces thrown up over your towers, slow to fall, nudged toward the camera
  // so a roof never hides them. The caller passes your team's palette; at
  // the lowest graphics levels a burst keeps at least its floor of pieces.
  "team-confetti": [
    { pool: "alpha", cell: CELL.CONFETTI, count: 40, min: 24, life: [1.8, 2.5], dir: "up", spread: 0.75, speed: [5, 8.5], area: 0.7, height: 0.3, drag: 1.8, gravity: 3.6, size0: [0.46, 0.62], size1: [0.4, 0.54], spin: [-10, 10], palette: [0x3b82f6, 0x93c5fd, 0xffd23f, 0xfff1c4], color0: 0xffffff, alpha0: 1, alpha1: 0.9, tint: false, push: 0.8 },
  ],
  // Celebration confetti.
  confetti: [
    { pool: "alpha", cell: CELL.CONFETTI, count: 26, life: [1.4, 2.1], dir: "up", spread: 0.7, speed: [4.5, 7.5], area: 0.3, height: 0.5, drag: 1.4, gravity: 5, size0: [0.16, 0.22], size1: [0.14, 0.2], spin: [-14, 14], palette: [0xffd23f, 0xff5c8a, 0x4dd4ff, 0x7cff6b, 0xb98bff, 0xfff1c4], color0: 0xffffff, alpha0: 1, alpha1: 0.6, tint: false },
  ],
  // Heavy debris: chunky ramp-shaded chips and a floor-dust cloud.
  debris: [
    { pool: "alpha", cell: CELL.CHIP, count: 12, life: [0.6, 0.9], dir: "up", spread: 1.25, speed: [3.5, 6.5], area: 0.5, height: 0.3, gravity: 15, size0: [0.24, 0.36], size1: [0.2, 0.3], spin: [-10, 10], color0: 0x9d8b72, color1: 0x7a6b55, alpha0: 1, alpha1: 0.5 },
    { pool: "alpha", cell: SMOKE, count: 5, life: [0.7, 1], dir: "out", speed: [1.2, 2], vy: [0.3, 0.8], area: 0.4, height: 0.2, drag: 2.2, size0: [0.5, 0.7], size1: [1.1, 1.5], spin: [-0.6, 0.6], color0: 0xc9b99c, alpha0: 0.85, alpha1: 0, push: 0.45, tint: false, floor: true },
  ],

  // --- building blocks for the spell recipes and the legacy helpers ---

  // Point spark spray (emitSparks): hot dots under gravity.
  sparks: [
    { pool: "add", cell: CELL.EMBER, count: 6, life: [0.3, 0.5], dir: "up", spread: 1.4, speed: [2.5, 4], gravity: 7, size0: [0.18, 0.24], size1: 0.06, color0: 0xfff1c4, hdr0: 1.8, hdr1: 1, alpha0: 1, alpha1: 0 },
  ],
  // Impact glow quad (never a white-out: a soft warm bloom-free glow).
  flash: [
    { pool: "add", cell: CELL.SOFT, count: 1, life: 0.18, dir: "none", speed: 0, height: 0.6, size0: 1.8, size1: 1.0, color0: 0xffd08a, hdr0: 0.9, hdr1: 0.4, alpha0: 0.9, alpha1: 0, push: 2 },
  ],
  // Ground shockwave to 2 x radius.
  shockwave: [
    { pool: "alpha", cell: CELL.RING, count: 1, life: 0.45, dir: "none", speed: 0, height: 0.07, size0: 0.4, size1: 2, ground: true, color0: 0xffc27a, alpha0: 0.9, alpha1: 0 },
    { pool: "alpha", cell: CELL.SOFT, count: 1, life: 0.3, dir: "none", speed: 0, height: 0.05, size0: 1.2, size1: 2.2, ground: true, color0: 0xff9a40, alpha0: 0.3, alpha1: 0 },
  ],
  // Fire of the blast: three-tone toon flame tongues, then a small hot core.
  "fire-core": [
    { pool: "alpha", cell: CELL.FLAME3, count: 9, min: 5, life: [0.35, 0.55], dir: "up", spread: 0.9, speed: [1.5, 3], area: 0.45, height: 0.3, drag: 2.5, size0: [1.0, 1.3], size1: [0.35, 0.5], spin: [-1.5, 1.5], color0: 0xffffff, alpha0: 1, alpha1: 0, push: 0.6, tint: false },
    { pool: "add", cell: CELL.SOFT, count: 1, life: 0.16, dir: "none", speed: 0, height: 0.4, size0: 1.0, size1: 0.5, color0: 0xffd36b, hdr0: 1.8, hdr1: 0.9, alpha0: 1, alpha1: 0, push: 1, tint: false },
  ],
  // Small toon flames licking along a trail.
  "flame-lick": [
    { pool: "alpha", cell: CELL.FLAME3, count: 3, life: [0.22, 0.32], dir: "up", spread: 0.6, speed: [0.6, 1.2], area: 0.12, drag: 2, size0: [0.32, 0.42], size1: 0.12, spin: [-2, 2], color0: 0xffffff, alpha0: 1, alpha1: 0, push: 0.6, tint: false },
  ],
  // A shot's smoke ribbon: shed at most half a puff apart along the flight
  // (effects.ts shedRibbon), short-lived so it never hangs after the shot lands.
  // Light (alpha 0.4): the overlapping puffs build a soft ribbon, not a dark rope.
  // Older puffs shrink (to about 0.6 of their birth size, still overlapping at
  // half-size spacing), so the ribbon tapers toward its tail like a comet's.
  "ribbon-puff": [
    { pool: "alpha", cell: CELL.PUFF, count: 1, life: [0.26, 0.34], dir: "up", spread: 0.4, speed: [0.15, 0.35], drag: 1.5, size0: [0.24, 0.28], size1: [0.15, 0.17], spin: [-1, 1], color0: 0x7a6c62, alpha0: 0.4, alpha1: 0, push: 0.3 },
  ],
  // A short shock ring flat over a tower's roof when a spell reaches it
  // (spells.ts roofHit, tinted per spell): it snaps out and is gone.
  "roof-ring": [
    { pool: "alpha", cell: CELL.RING, count: 1, life: 0.3, dir: "none", speed: 0, size0: 0.5, size1: 2, ground: true, color0: 0xffa04a, alpha0: 0.95, alpha1: 0 },
  ],
  // Electric crackle sparks.
  // Round 10 review: these were 14 thin streaks thrown out of one point, which
  // read for an instant as a small white starburst; now a few round, inked
  // spark beads in the zap's pale blue (the hit sparks' own picture), with
  // the zap's crackling ground under them.
  "zap-sparks": [
    { pool: "alpha", cell: CELL.SPARK, count: 7, min: 4, life: [0.2, 0.32], dir: "sphere", speed: [3.5, 6], height: 0.3, area: 0.6, drag: 4, gravity: 6, size0: [0.36, 0.44], size1: 0.16, spin: [-10, 10], color0: 0xd8f6ff, alpha0: 1, alpha1: 0.2, push: 0.8 },
  ],
  // Arrow landing kick: a small ring snapping out, a little floor dust and two quick sparks.
  "dust-kick": [
    { pool: "alpha", cell: CELL.RING, count: 1, life: 0.2, dir: "none", speed: 0, height: 0.05, size0: 0.2, size1: 1.05, ground: true, color0: CREAM, alpha0: 0.95, alpha1: 0, tint: false, maxSize: IMPACT_PUFF_MAX },
    { pool: "alpha", cell: SMOKE, count: 1, life: [0.3, 0.42], dir: "up", spread: 1.1, speed: [0.8, 1.4], height: 0.1, drag: 3, size0: 0.24, size1: [0.55, 0.7], spin: [-1, 1], color0: 0xb9a582, alpha0: 0.8, alpha1: 0, push: 0.5, floor: true, maxSize: IMPACT_PUFF_MAX },
    { pool: "add", cell: CELL.STREAK, count: 2, life: 0.18, dir: "up", spread: 0.8, speed: [2.5, 4], gravity: 10, size0: 0.07, size1: 0.03, stretch: 0.8, color0: 0xfff1c4, hdr0: 1.4, alpha0: 1, alpha1: 0, tint: false },
  ],
  // Tornado debris whipped around (the spiral is placed by the recipe).
  "tornado-dust": [
    { pool: "alpha", cell: SMOKE, count: 6, life: [0.7, 1], dir: "out", speed: [0.6, 1], vy: [1.2, 2], area: 0.9, edge: true, height: 0.2, drag: 1, size0: [0.5, 0.7], size1: [1, 1.3], spin: [-3, -1.5], color0: 0xb7c0cc, color1: 0x8d96a3, alpha0: 0.75, alpha1: 0, push: 0.4, maxSize: 1.2 },
  ],
  // --- round 12: the spells' own pieces ---

  // Ice splinters thrown up as the Freeze bursts out of the ground.
  "ice-chips": [
    { pool: "alpha", cell: CELL.SPLINTER, count: 12, min: 7, life: [0.45, 0.7], dir: "up", spread: 1.0, speed: [2.6, 4.6], area: 0.6, height: 0.1, gravity: 13, size0: [0.3, 0.46], size1: [0.2, 0.3], spin: [-9, 9], color0: 0xc4eaff, alpha0: 1, alpha1: 0.5, push: 0.6, scales: false },
    { pool: "alpha", cell: CELL.SPLINTER, count: 10, min: 6, life: [0.45, 0.65], delay: [0.14, 0.3], dir: "up", spread: 0.8, speed: [2.2, 3.6], area: 0.9, edge: true, height: 0.2, gravity: 13, size0: [0.12, 0.17], size1: [0.08, 0.1], spin: [-9, 9], color0: 0xe2f6ff, alpha0: 1, alpha1: 0.5, push: 0.6 },
  ],
  // The Freeze thawing: small drops popping up off the melting ice.
  "thaw-drops": [
    { pool: "alpha", cell: CELL.DROP, count: 16, min: 9, life: [0.4, 0.6], delay: [0, 0.4], dir: "up", spread: 0.5, speed: [0.9, 1.5], area: 0.95, edge: true, height: [0.1, 0.5], gravity: 6, size0: [0.09, 0.13], size1: [0.05, 0.07], color0: 0x7cc8f5, alpha0: 1, alpha1: 0.3, push: 0.6 },
  ],
  // Soft motes of light drifting up out of a healing ground.
  mote: [
    { pool: "alpha", cell: CELL.DROP, count: 18, min: 9, life: [0.8, 1.3], delay: [0, 1.1], dir: "up", spread: 0.2, speed: [0.9, 1.7], area: 0.9, height: [0, 0.3], drag: 0.4, size0: [0.09, 0.13], size1: 0.03, color0: 0xc8ff8a, alpha0: 1, alpha1: 0.2, push: 1 },
  ],
  // Earth and burning rock thrown wide by the Comet: they start outside the fire and fly past it.
  "earth-burst": [
    { pool: "alpha", cell: CELL.CHIP, count: 16, min: 10, life: [0.75, 1.1], delay: [0.02, 0.07], dir: "out", speed: [3, 7], vy: [5, 9.5], area: 0.9, edge: true, height: 0.2, gravity: 17, size0: [0.34, 0.66], size1: [0.26, 0.46], spin: [-13, 13], color0: 0xc9b99c, alpha0: 1, alpha1: 0.8, floor: true },
    { pool: "alpha", cell: CELL.CHIP, count: 9, min: 5, life: [0.7, 1], delay: [0.02, 0.06], dir: "out", speed: [2.5, 6], vy: [6, 10.5], area: 0.6, edge: true, height: 0.4, gravity: 17, size0: [0.28, 0.5], size1: [0.2, 0.34], spin: [-13, 13], color0: 0x4a3b34, alpha0: 1, alpha1: 0.8, tint: false },
  ],
  // A barrel bursting: its staves and a couple of iron hoops.
  staves: [
    { pool: "alpha", cell: CELL.STAVE, count: 9, min: 6, life: [0.6, 0.85], dir: "up", spread: 0.95, speed: [4, 6.6], area: 0.25, height: 0.4, gravity: 15, size0: [0.78, 0.98], size1: [0.66, 0.8], spin: [-11, 11], color0: 0xffffff, alpha0: 1, alpha1: 0.7, push: 0.7, tint: false, scales: false },
    { pool: "alpha", cell: CELL.RING, count: 2, min: 2, life: [0.55, 0.7], dir: "up", spread: 0.8, speed: [3.4, 5], height: 0.5, gravity: 14, size0: 0.85, size1: 0.7, spin: [-7, 7], color0: 0x5b5f6b, alpha0: 1, alpha1: 0.6, push: 0.8, tint: false, scales: false },
  ],
  // Dark summoning disc for risers.
  portal: [
    { pool: "alpha", cell: CELL.SOFT, count: 1, life: 0.6, dir: "none", speed: 0, height: 0.04, size0: 0.6, size1: 1.5, ground: true, color0: 0x2e1a47, alpha0: 0.85, alpha1: 0, tint: false },
    { pool: "alpha", cell: CELL.RING, count: 1, life: 0.6, dir: "none", speed: 0, height: 0.06, size0: 0.8, size1: 1.9, ground: true, color0: 0x76ff03, alpha0: 0.9, alpha1: 0 },
    { pool: "add", cell: CELL.EMBER, count: 6, life: [0.4, 0.6], dir: "up", spread: 0.3, speed: [1.2, 2], area: 0.45, edge: true, height: 0.05, size0: 0.16, size1: 0.05, color0: 0x76ff03, hdr0: 1.6, alpha0: 1, alpha1: 0 },
  ],
  // A broken war machine: an electric burst of round, inked spark beads (round
  // 10 review: thin streaks out of one point read as a starburst), a small
  // core and a ring.
  "spark-burst": [
    { pool: "alpha", cell: CELL.SPARK, count: 7, min: 4, life: [0.3, 0.45], dir: "sphere", speed: [3, 5], height: 0.7, drag: 2.5, gravity: 6, size0: [0.42, 0.5], size1: 0.18, spin: [-10, 10], color0: 0x8c7bff, alpha0: 1, alpha1: 0.2, push: 0.8 },
    { pool: "add", cell: CELL.SOFT, count: 1, life: 0.16, dir: "none", speed: 0, height: 0.7, size0: 0.9, size1: 0.45, color0: 0x8c7bff, hdr0: 1.4, alpha0: 1, alpha1: 0, push: 1 },
    { pool: "alpha", cell: CELL.RING, count: 1, life: 0.3, dir: "none", speed: 0, height: 0.06, size0: 0.4, size1: 1.8, ground: true, color0: 0x8c7bff, alpha0: 0.8, alpha1: 0 },
  ],
  // A balloon envelope venting: torn scraps spiralling down plus a sigh of smoke.
  deflate: [
    { pool: "alpha", cell: CELL.PETAL, count: 7, life: [0.8, 1.1], dir: "out", speed: [1, 2], vy: [0.5, 1.5], height: 1.5, area: 0.3, drag: 1.5, gravity: 3, size0: [0.32, 0.42], size1: [0.24, 0.3], spin: [-9, 9], color0: 0xc62828, color1: 0x8e1c1c, alpha0: 1, alpha1: 0.3 },
    { pool: "alpha", cell: SMOKE, count: 4, life: [0.7, 0.9], dir: "up", spread: 0.8, speed: [0.5, 1], height: 1.4, area: 0.3, drag: 1.5, size0: 0.5, size1: 1.1, color0: 0xb8a990, alpha0: 0.75, alpha1: 0, push: 0.5, tint: false },
  ],
  // A camp folding up (effects.ts campFold): big scraps of its canvas, each
  // with an ink rim, tossed up and fluttering down, then a few lying on the
  // ground a moment where it stood. Tinted with the tent's cloth by the
  // caller. Sized to read on a phone (a scrap is about 14 px at 390 x 844)
  // and kept at any graphics level (min), on pale sand as on dark stone.
  "camp-scraps": [
    { pool: "alpha", cell: CELL.SCRAP, count: 8, min: 6, life: [1.1, 1.4], dir: "out", speed: [1.2, 2.2], vy: [1.6, 2.6], height: 1.1, area: 0.35, drag: 1.4, gravity: 4, size0: [0.85, 1.05], size1: [0.7, 0.85], spin: [-5, 5], color0: 0xeadcbc, alpha0: 1, alpha1: 0.85 },
    { pool: "alpha", cell: CELL.SCRAP, count: 3, min: 3, life: [1.3, 1.6], delay: [0.35, 0.55], dir: "out", speed: [0.8, 1.4], area: 0.25, height: 0.05, drag: 5, ground: true, size0: [0.95, 1.1], size1: [0.95, 1.1], color0: 0xeadcbc, alpha0: 1, alpha1: 0 },
  ],
  // A Digger breaking the surface: a fountain of big, chunky clods
  // (re-tinted per arena: loam or sand). They keep a floor of clods at low
  // quality, so the pop still reads on a phone.
  "dirt-burst": [
    { pool: "alpha", cell: CELL.CHIP, count: 16, min: 10, life: [0.85, 1.15], dir: "up", spread: 0.85, speed: [4.5, 8], area: 0.4, height: 0.3, gravity: 14, size0: [0.8, 1.1], size1: [0.6, 0.85], spin: [-12, 12], color0: 0x8a6a44, color1: 0x6f5236, alpha0: 1, alpha1: 0.75 },
  ],
  // The dust rolling out of that hole; callers tint it to stand out from the floor.
  "dirt-dust": [
    { pool: "alpha", cell: SMOKE, count: 9, min: 5, life: [0.9, 1.3], dir: "out", speed: [2, 3.4], vy: [0.5, 1.3], area: 0.45, height: 0.25, drag: 2.4, size0: [0.9, 1.2], size1: [2, 2.8], spin: [-0.8, 0.8], color0: 0x9a8264, color1: 0x7e6a52, alpha0: 0.9, alpha1: 0, push: 0.45 },
  ],
  // Angry steam venting from a waking king.
  steam: [
    { pool: "alpha", cell: SMOKE, count: 6, life: [0.6, 0.8], delay: [0, 0.3], dir: "up", spread: 0.5, speed: [1.4, 2.2], area: 0.7, edge: true, height: 2.6, drag: 1.2, size0: [0.35, 0.45], size1: [0.9, 1.2], spin: [-1, 1], color0: 0xf08a80, color1: 0xd9655a, alpha0: 0.85, alpha1: 0, push: 0.5 },
  ],

  // --- crown towers (round 12, views/towers.ts) ---

  // A breath of floor dust off a struck wall or where a roof lands: two soft puffs, quickly gone.
  "tower-dust": [
    { pool: "alpha", cell: CELL.DUST, count: 3, min: 2, life: [0.26, 0.4], dir: "up", spread: 1.3, speed: [0.5, 1.2], area: 0.25, drag: 2.5, size0: [0.32, 0.42], size1: [0.75, 1.0], spin: [-0.8, 0.8], color0: 0xc9b99c, alpha0: 0.8, alpha1: 0, push: 0.5, floor: true, maxSize: IMPACT_PUFF_MAX },
  ],
  // The soft cloud over a falling tower's sinking walls (its rolling ring is
  // views/towers.ts rollDust): gone within 0.8 s, at its own depth.
  "tower-cloud": [
    { pool: "alpha", cell: CELL.DUST, count: 9, min: 5, life: [0.45, 0.7], delay: [0, 0.14], dir: "up", spread: 0.9, speed: [0.8, 1.9], area: 0.75, height: [0.5, 1.5], drag: 1.8, size0: [0.7, 0.95], size1: [1.3, 1.6], spin: [-0.6, 0.6], color0: 0xd9cbb0, alpha0: 0.85, alpha1: 0 },
  ],
  // A thin curl of smoke off a badly hurt roof.
  "tower-wisp": [
    { pool: "alpha", cell: CELL.WISP, count: 1, life: [1.2, 1.6], dir: "up", spread: 0.25, speed: [0.55, 0.85], area: 0.08, drag: 0.5, gravity: -0.25, size0: [0.3, 0.38], size1: [0.75, 0.95], spin: [-0.5, 0.5], color0: 0x8f877e, color1: 0xb9b2aa, alpha0: 0.62, alpha1: 0, push: 0.6 },
  ],
  // Its last embers: one or two tiny warm dots drifting up (no light past the bloom threshold).
  "tower-ember": [
    { pool: "add", cell: CELL.EMBER, count: 2, life: [0.7, 1.1], dir: "up", spread: 0.5, speed: [0.7, 1.2], area: 0.1, drag: 0.8, size0: [0.13, 0.17], size1: 0.05, color0: 0xffa040, color1: 0xff5a1e, alpha0: 1, alpha1: 0, push: 1 },
  ],
  // The puff a tower's shot leaves behind (cream, small, gone in a quarter of a second).
  "tower-puff": [
    { pool: "alpha", cell: CELL.DUST, count: 2, min: 1, life: [0.18, 0.28], dir: "up", spread: 1.2, speed: [0.3, 0.8], area: 0.1, drag: 2, size0: [0.2, 0.26], size1: [0.46, 0.56], spin: [-1, 1], color0: 0xf4ead6, alpha0: 0.8, alpha1: 0, push: 0.6 },
  ],
};

const TMP = new THREE.Color();

function pick(r: Range, rand: () => number): number {
  return typeof r === "number" ? r : r[0] + (r[1] - r[0]) * rand();
}

/** Every preset name (fx tests check them all). */
export const PRESET_NAMES: readonly string[] = Object.keys(PRESETS);

const SPEC = clearSpec({} as ParticleSpec);

/**
 * Emit preset `name` at world point (wx, wy, wz). Returns false for an
 * unknown name (callers fall back to something generic).
 */
export function emitPreset(sp: Spawner, name: string, wx: number, wy: number, wz: number, opts?: EmitOpts): boolean {
  const layers = PRESETS[name];
  if (!layers) return false;
  const R = opts?.radius ?? 1;
  const countK = opts?.count !== undefined && layers[0].count > 0 ? opts.count / layers[0].count : 1;
  const q = sp.scale();
  const rand = (): number => sp.rand();
  for (const L of layers) {
    // Quality and the caller's count scale everything, but a layer that
    // exists keeps at least one particle (a lone flash or ring), or its own
    // floor (L.min, scaled by the caller's count) when it must read at any
    // quality. A layer without a floor keeps the plain minimum of one.
    const floor = L.min !== undefined ? Math.round(L.min * countK) : 1;
    const n = Math.max(1, floor, Math.round(L.count * countK * q));
    const k = L.scales === false ? 1 : R;
    const tinted = opts?.color !== undefined && L.tint !== false;
    for (let i = 0; i < n; i++) {
      const s = clearSpec(SPEC);
      // Spawn position.
      const area = (L.area ?? 0) * k;
      const pa = rand() * Math.PI * 2;
      const pr = L.edge ? area : Math.sqrt(rand()) * area;
      s.x = wx + Math.cos(pa) * pr;
      s.z = wz + Math.sin(pa) * pr;
      s.y = wy + (L.height === undefined ? 0 : pick(L.height, rand));
      // Launch velocity.
      const sp0 = pick(L.speed, rand) * (L.scales === false ? 1 : Math.sqrt(k));
      if (L.dir === "up") {
        const th = rand() * Math.PI * 2;
        const ph = rand() * (L.spread ?? 0.5);
        s.vx = Math.sin(ph) * Math.cos(th) * sp0;
        s.vz = Math.sin(ph) * Math.sin(th) * sp0;
        s.vy = Math.cos(ph) * sp0;
      } else if (L.dir === "sphere") {
        const th = rand() * Math.PI * 2;
        const u = rand() * 2 - 1;
        const h = Math.sqrt(1 - u * u);
        s.vx = h * Math.cos(th) * sp0;
        s.vz = h * Math.sin(th) * sp0;
        s.vy = Math.abs(u) * sp0 * 0.9 + 0.1 * sp0; // bias upward: sparks fly, not dig
      } else if (L.dir === "out") {
        // Outward from the emit point (or a random heading at the centre).
        const ox = s.x - wx;
        const oz = s.z - wz;
        const d = Math.hypot(ox, oz);
        const hx = d > 1e-3 ? ox / d : Math.cos(pa);
        const hz = d > 1e-3 ? oz / d : Math.sin(pa);
        s.vx = hx * sp0;
        s.vz = hz * sp0;
      } else if (L.dir === "down") {
        s.vy = -sp0;
      }
      if (L.vy !== undefined) s.vy += pick(L.vy, rand);
      s.gravity = L.gravity ?? 0;
      s.drag = L.drag ?? 0;
      s.delay = (opts?.delay ?? 0) + (L.delay === undefined ? 0 : pick(L.delay, rand));
      s.life = pick(L.life, rand);
      s.size0 = Math.min(L.maxSize ?? Infinity, pick(L.size0, rand) * k);
      s.size1 = Math.min(L.maxSize ?? Infinity, pick(L.size1, rand) * k);
      s.rot = rand() * Math.PI * 2;
      s.spin = L.spin === undefined ? 0 : pick(L.spin, rand);
      // Colours: linear, scaled into HDR by hdr0/hdr1. Floor dust takes the
      // arena's floor colour and settles a shade deeper.
      const floorC = L.floor && !tinted && sp.floorColor ? sp.floorColor() : undefined;
      const pal = L.palette ? (opts?.palette ?? L.palette) : undefined;
      const c0 = pal ? pal[Math.floor(rand() * pal.length)] : tinted ? opts!.color! : (floorC ?? L.color0);
      const c1 = pal ? c0 : tinted ? opts!.color! : (floorC ?? L.color1 ?? L.color0);
      const h0 = L.hdr0 ?? 1;
      const h1 = (L.hdr1 ?? h0) * (floorC !== undefined ? 0.86 : 1);
      TMP.setHex(c0);
      s.r0 = TMP.r * h0;
      s.g0 = TMP.g * h0;
      s.b0 = TMP.b * h0;
      TMP.setHex(c1);
      s.r1 = TMP.r * h1;
      s.g1 = TMP.g * h1;
      s.b1 = TMP.b * h1;
      s.a0 = L.alpha0 ?? 1;
      s.a1 = L.alpha1 ?? 0;
      const cells = L.cell;
      s.cell = typeof cells === "number" ? cells : cells[Math.floor(rand() * cells.length)];
      s.stretch = L.stretch ?? 0;
      s.mode = L.ground ? MODE_GROUND : MODE_BILLBOARD;
      s.push = opts?.push !== undefined && opts.push > 0 ? -opts.push : (L.push ?? 0);
      sp.spawn(L.pool, s);
    }
  }
  return true;
}
