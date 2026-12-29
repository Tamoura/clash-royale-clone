/**
 * What every landmark is built from (S06), in both editions: the rules a
 * landmark keeps (where, how high, how many triangles), the island it
 * stands on, and the low-segment primitives it is sculpted with. The Golden
 * Age's landmarks are in landmarks.ts, Classic's in classicLandmarks.ts.
 */
import * as THREE from "three";
import type { ArenaLook } from "../../arenaLooks";
import { SURF } from "../../look/surface";
import { Sculpt, tone } from "../views/towerCraft";

/** Half-length along the canal (world units): the bridges' decks start at 4.5. */
export const LANDMARK_HALF_X = 2.75;
/** Half-depth across the canal: the canal runs 1 each side of its middle. */
export const LANDMARK_HALF_Z = 0.72;
/** Nothing of a landmark rises above this (the lowest flyer hovers at 0.85). */
export const LANDMARK_MAX_Y = 0.8;
/** The battle camera's sight lines rise this much per unit toward it (30 up for 26 back). */
export const SIGHT_SLOPE = 30 / 26;
/** Triangles one landmark may use (its lit mesh and its glow together). */
export const LANDMARK_TRIANGLE_BUDGET = 1800;

/**
 * The most a landmark may rise at depth `z`: under LANDMARK_MAX_Y, and under
 * the sight line from the camera to the feet of a troop on either bank
 * (|z| = 1), less a small margin, so no troop is ever hidden.
 */
export function landmarkHeightLimit(z: number): number {
  return Math.min(LANDMARK_MAX_Y, SIGHT_SLOPE * (1 - Math.abs(z)) - 0.05);
}

/** A river jumper's leap over a landmark: its height, and how far out from the island it reaches full height. */
export const LEAP_HEIGHT = 0.9;
/** The widest troop's half-width (the Hog Rider's 0.6): full height while any of it is over the island. */
export const LEAP_REACH = 0.6;
/** Across the canal: the leap starts this far from the canal's middle... */
export const LEAP_START_Z = 2.2;
/** ...and is at full height from here in (the island's half-depth plus LEAP_REACH, and a little). */
export const LEAP_FULL_Z = LANDMARK_HALF_Z + LEAP_REACH + 0.03;

/**
 * A built landmark: the lit mesh, the glow mesh (lamps, coals) and where its
 * lamps hang; Classic's also has its floor emblem, one flat mesh for both
 * halves of the court (classicLandmarks.ts).
 */
export interface BuiltLandmark {
  id: LandmarkId;
  solid: THREE.Mesh;
  glow: THREE.Mesh | null;
  /** Lamp centres (host view), for their halos at dusk. */
  lamps: Array<{ x: number; y: number; z: number; color: number }>;
  emblem?: THREE.Mesh | null;
}

/** The Golden Age's eleven (landmarks.ts) and Classic's eleven (classicLandmarks.ts). */
export type LandmarkId =
  | "fountain" | "well" | "scale" | "spices" | "copper" | "orange-tree"
  | "dye-vats" | "roses" | "loom" | "fruit-cart" | "lanterns"
  | "kite-bench" | "lighthouse" | "windmill" | "beehives" | "duck-pond" | "treehouse"
  | "glass-kiln" | "igloo" | "marble-run" | "snowman" | "prize-kite";

export const lit = (_x: number, _y: number, _z: number, ny: number): number => (ny > 0.7 ? 1.06 : ny < -0.4 ? 0.7 : 1);

/** "#rrggbb" or "r,g,b" (the IslamicTiles formats) as a hex number. */
export function hexOf(c: string): number {
  if (c.startsWith("#")) return parseInt(c.slice(1), 16);
  const [r, g, b] = c.split(",").map((v) => Math.round(+v) & 255);
  return (r << 16) | (g << 8) | b;
}

/** What a landmark builder draws into. */
export interface Kit {
  s: Sculpt;
  g: Sculpt;
  look: ArenaLook;
  lamps: BuiltLandmark["lamps"];
}

// --- Primitive helpers (low segment counts on purpose) ---------------------

/** A cylinder standing on `y0`. */
export function cyl(s: Sculpt, rt: number, rb: number, h: number, color: number, x: number, y0: number, z: number, seg = 10): void {
  s.add(new THREE.CylinderGeometry(rt, rb, h, seg), color, x, y0 + h / 2, z);
}
/** A cone standing on `y0`, point up. */
export function cone(s: Sculpt, r: number, h: number, color: number, x: number, y0: number, z: number, seg = 8): void {
  s.add(new THREE.ConeGeometry(r, h, seg), color, x, y0 + h / 2, z);
}
/** A ball centred at y, squashed or stretched per axis. */
export function ball(s: Sculpt, r: number, color: number, x: number, y: number, z: number, sy = 1, w = 8, h = 6): void {
  const g = new THREE.SphereGeometry(r, w, h);
  if (sy !== 1) g.scale(1, sy, 1);
  s.add(g, color, x, y, z);
}
/** A box standing on `y0`. */
export function block(s: Sculpt, w: number, h: number, d: number, color: number, x: number, y0: number, z: number, ry = 0): void {
  s.box(w, h, d, color, x, y0 + h / 2, z, ry, lit);
}
/** A low bush: a faceted ball. */
export function bush(s: Sculpt, r: number, color: number, x: number, y: number, z: number, sy = 0.85): void {
  const g = new THREE.IcosahedronGeometry(r, 1);
  g.scale(1, sy, 1);
  s.add(g, color, x, y, z);
}

/** Island top: every landmark stands on this. */
export const TOP = 0.13;

/**
 * The island: a rounded stone slab (a box between two half-rounds) on a
 * darker kerb, so it reads off the water from any height of screen.
 */
export function island(k: Kit, stone: number, halfX = LANDMARK_HALF_X - 0.07, halfZ = 0.66): void {
  const { s } = k;
  const kerb = tone(stone, 0.72, 0.9);
  const len = 2 * (halfX - halfZ);
  s.surf = SURF.none; // plain: it lies in the middle of the fight, and what stands on it is the thing to see
  // Kerb: a little wider, a little lower.
  s.box(len, TOP + 0.04, 2 * (halfZ + 0.04), kerb, 0, (TOP - 0.04) / 2 - 0.04, 0, 0, lit);
  for (const sx of [-1, 1]) s.add(new THREE.CylinderGeometry(halfZ + 0.04, halfZ + 0.06, TOP + 0.04, 12), kerb, sx * (halfX - halfZ), (TOP - 0.04) / 2 - 0.04, 0, 0, lit);
  // The paved top.
  s.box(len, 0.06, 2 * halfZ, stone, 0, TOP - 0.03, 0, 0, lit);
  for (const sx of [-1, 1]) s.add(new THREE.CylinderGeometry(halfZ, halfZ, 0.06, 12), stone, sx * (halfX - halfZ), TOP - 0.03, 0, 0, lit);
  s.surf = "auto";
}

/** A clay jar: a round body and a short neck. */
export function jar(k: Kit, x: number, z: number, color = 0xb5623a): void {
  ball(k.s, 0.15, color, x, TOP + 0.17, z, 1.2);
  cyl(k.s, 0.06, 0.07, 0.08, tone(color, 0.85), x, TOP + 0.33, z, 8);
}

/** A lamp: a glowing body in the glow mesh under a brass cap. */
export function lamp(k: Kit, x: number, y: number, z: number, color: number, r = 0.07): void {
  k.g.add(new THREE.CylinderGeometry(r, r * 0.85, r * 1.9, 8), color, x, y, z);
  cone(k.s, r * 1.3, r * 1.2, 0xcaa23f, x, y + r * 0.95, z, 8);
  ball(k.s, r * 0.35, 0xcaa23f, x, y - r * 1.05, z, 1, 5, 3);
  k.lamps.push({ x, y, z, color });
}

/** The Golden island stone for a look: its town's limewash, a mid tone (never brighter than the bridges). */
export function stoneOf(look: ArenaLook, k = 0.86): number {
  const t = look.islamic?.town;
  return tone(t ? hexOf(t.plaster) : 0xb7a17c, k, 0.9);
}

