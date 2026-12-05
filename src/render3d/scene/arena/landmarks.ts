/**
 * One landmark per Golden Age arena look (S06): a small island in the middle
 * of the canal, between the two bridges, where every screen shows it (on a
 * phone the far set sits under the scoreboard and the far King, and the
 * sides are off screen). Each comes from souk, garden, craft, trade and
 * water life: a fountain, a well, a trader's scale, spice cones, copper
 * pots, an orange tree, dyers' vats, roses, a weaver's loom, a fruit cart
 * and a lantern stall. No building of worship, no tower, no crescent, star,
 * writing or sign of any faith.
 *
 * Rules every landmark keeps (landmarks.test.ts checks each):
 *  - it sits in the canal, clear of both bridges and their lanes: nowhere a
 *    troop can be dropped, nowhere a troop walks;
 *  - it is low: never over LANDMARK_MAX_Y (the lowest flyer hovers above
 *    it), and lower toward the banks, so a troop standing on the far bank
 *    is never hidden behind it, from either end of the board;
 *  - it never moves (nothing animates), and it costs one draw, or two with
 *    lamps (one lit sculpted mesh, one glow mesh), within its triangle budget.
 *
 * Built in the host's view; build.ts puts it in the surround, which turns
 * for the online guest, so the guest sees its front too.
 */
import * as THREE from "three";
import type { ArenaLook } from "../../arenaLooks";
import { Sculpt, sculptMaterial, tone } from "../views/towerCraft";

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

function smooth(e0: number, e1: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

/**
 * How high a ground troop that jumps the river (the Hog Rider's kind) rides
 * at (x, z) on its way over the canal: over a landmark it leaps clear of
 * the island instead of walking through it (views/animate.ts), so the
 * landmark never hides it. 0 away from the island, and on every look
 * without a landmark (all of Classic's).
 */
export function landmarkLeap(x: number, z: number, look: ArenaLook): number {
  if (!look.islamic || !GOLDEN_LANDMARKS[look.id]) return 0;
  const along = smooth(LANDMARK_HALF_X + LEAP_REACH + 0.7, LANDMARK_HALF_X + LEAP_REACH, Math.abs(x));
  if (along === 0) return 0;
  return LEAP_HEIGHT * along * smooth(LEAP_START_Z, LEAP_FULL_Z, Math.abs(z));
}

/** A built landmark: the lit mesh, the glow mesh (lamps, coals) and where its lamps hang. */
export interface BuiltLandmark {
  id: LandmarkId;
  solid: THREE.Mesh;
  glow: THREE.Mesh | null;
  /** Lamp centres (host view), for their halos at dusk. */
  lamps: Array<{ x: number; y: number; z: number; color: number }>;
}

export type LandmarkId =
  | "fountain" | "well" | "scale" | "spices" | "copper" | "orange-tree"
  | "dye-vats" | "roses" | "loom" | "fruit-cart" | "lanterns";

const lit = (_x: number, _y: number, _z: number, ny: number): number => (ny > 0.7 ? 1.06 : ny < -0.4 ? 0.7 : 1);

/** "#rrggbb" or "r,g,b" (the IslamicTiles formats) as a hex number. */
function hexOf(c: string): number {
  if (c.startsWith("#")) return parseInt(c.slice(1), 16);
  const [r, g, b] = c.split(",").map((v) => Math.round(+v) & 255);
  return (r << 16) | (g << 8) | b;
}

/** What a landmark builder draws into. */
interface Kit {
  s: Sculpt;
  g: Sculpt;
  look: ArenaLook;
  lamps: BuiltLandmark["lamps"];
}

// --- Primitive helpers (low segment counts on purpose) ---------------------

/** A cylinder standing on `y0`. */
function cyl(s: Sculpt, rt: number, rb: number, h: number, color: number, x: number, y0: number, z: number, seg = 10): void {
  s.add(new THREE.CylinderGeometry(rt, rb, h, seg), color, x, y0 + h / 2, z);
}
/** A cone standing on `y0`, point up. */
function cone(s: Sculpt, r: number, h: number, color: number, x: number, y0: number, z: number, seg = 8): void {
  s.add(new THREE.ConeGeometry(r, h, seg), color, x, y0 + h / 2, z);
}
/** A ball centred at y, squashed or stretched per axis. */
function ball(s: Sculpt, r: number, color: number, x: number, y: number, z: number, sy = 1, w = 8, h = 6): void {
  const g = new THREE.SphereGeometry(r, w, h);
  if (sy !== 1) g.scale(1, sy, 1);
  s.add(g, color, x, y, z);
}
/** A box standing on `y0`. */
function block(s: Sculpt, w: number, h: number, d: number, color: number, x: number, y0: number, z: number, ry = 0): void {
  s.box(w, h, d, color, x, y0 + h / 2, z, ry, lit);
}
/** A low bush: a faceted ball. */
function bush(s: Sculpt, r: number, color: number, x: number, y: number, z: number, sy = 0.85): void {
  const g = new THREE.IcosahedronGeometry(r, 1);
  g.scale(1, sy, 1);
  s.add(g, color, x, y, z);
}

/** Island top: every landmark stands on this. */
const TOP = 0.13;

/**
 * The island: a rounded stone slab (a box between two half-rounds) on a
 * darker kerb, so it reads off the water from any height of screen.
 */
function island(k: Kit, stone: number, halfX = LANDMARK_HALF_X - 0.07, halfZ = 0.66): void {
  const { s } = k;
  const kerb = tone(stone, 0.72, 0.9);
  const len = 2 * (halfX - halfZ);
  // Kerb: a little wider, a little lower.
  s.box(len, TOP + 0.04, 2 * (halfZ + 0.04), kerb, 0, (TOP - 0.04) / 2 - 0.04, 0, 0, lit);
  for (const sx of [-1, 1]) s.add(new THREE.CylinderGeometry(halfZ + 0.04, halfZ + 0.06, TOP + 0.04, 12), kerb, sx * (halfX - halfZ), (TOP - 0.04) / 2 - 0.04, 0, 0, lit);
  // The paved top.
  s.box(len, 0.06, 2 * halfZ, stone, 0, TOP - 0.03, 0, 0, lit);
  for (const sx of [-1, 1]) s.add(new THREE.CylinderGeometry(halfZ, halfZ, 0.06, 12), stone, sx * (halfX - halfZ), TOP - 0.03, 0, 0, lit);
}

/** A clay jar: a round body and a short neck. */
function jar(k: Kit, x: number, z: number, color = 0xb5623a): void {
  ball(k.s, 0.15, color, x, TOP + 0.17, z, 1.2);
  cyl(k.s, 0.06, 0.07, 0.08, tone(color, 0.85), x, TOP + 0.33, z, 8);
}

/** A lamp: a glowing body in the glow mesh under a brass cap. */
function lamp(k: Kit, x: number, y: number, z: number, color: number, r = 0.07): void {
  k.g.add(new THREE.CylinderGeometry(r, r * 0.85, r * 1.9, 8), color, x, y, z);
  cone(k.s, r * 1.3, r * 1.2, 0xcaa23f, x, y + r * 0.95, z, 8);
  ball(k.s, r * 0.35, 0xcaa23f, x, y - r * 1.05, z, 1, 5, 3);
  k.lamps.push({ x, y, z, color });
}

/** The island stone for a look: its town's limewash, a mid tone (never brighter than the bridges). */
function stoneOf(look: ArenaLook, k = 0.86): number {
  const t = look.islamic?.town;
  return tone(t ? hexOf(t.plaster) : 0xb7a17c, k, 0.9);
}

// --- The landmarks -----------------------------------------------------------

/** Training Ground: a tiled fountain between clipped hedges and potted lemon trees. */
function fountain(k: Kit): void {
  const { s, look } = k;
  island(k, stoneOf(look));
  const tile = 0x1a8a84;
  const water = 0x7fd8e0;
  cyl(s, 0.56, 0.58, 0.2, tile, 0, TOP, 0, 16);
  s.add(new THREE.TorusGeometry(0.55, 0.045, 5, 16).rotateX(Math.PI / 2), 0xe8dcc0, 0, TOP + 0.22, 0, 0, lit);
  cyl(s, 0.52, 0.52, 0.02, water, 0, TOP + 0.2, 0, 16);
  cyl(s, 0.07, 0.09, 0.26, 0xe8dcc0, 0, TOP + 0.2, 0, 8);
  cyl(s, 0.26, 0.12, 0.08, tile, 0, TOP + 0.44, 0, 12);
  cyl(s, 0.22, 0.22, 0.01, water, 0, TOP + 0.52, 0, 12);
  cone(s, 0.06, 0.13, 0xbfeef2, 0, TOP + 0.52, 0, 8);
  for (const sx of [-1, 1]) {
    block(s, 0.66, 0.26, 0.86, 0x3f7f3a, sx * 1.5, TOP, 0);
    block(s, 0.7, 0.05, 0.9, tone(0x3f7f3a, 1.15), sx * 1.5, TOP + 0.26, 0);
    cyl(s, 0.16, 0.12, 0.2, 0xb5623a, sx * 2.2, TOP, 0, 10);
    bush(s, 0.23, 0x4a8f3c, sx * 2.2, TOP + 0.4, 0);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      ball(s, 0.045, 0xf2d23a, sx * 2.2 + Math.cos(a) * 0.2, TOP + 0.4 + Math.sin(i * 2.1) * 0.08, Math.sin(a) * 0.2, 1, 5, 3);
    }
  }
}

/** Palm Oasis: a stone well with its crossbar and bucket, water jars and young date palms. */
function well(k: Kit): void {
  const { s, look } = k;
  island(k, stoneOf(look));
  const wood = 0x7a5232;
  cyl(s, 0.34, 0.36, 0.36, 0xb89a72, 0, TOP, 0, 14);
  s.add(new THREE.TorusGeometry(0.33, 0.045, 5, 16).rotateX(Math.PI / 2), 0xd2bc94, 0, TOP + 0.37, 0, 0, lit);
  cyl(s, 0.27, 0.27, 0.01, 0x1f4f5a, 0, TOP + 0.36, 0, 14);
  for (const sx of [-1, 1]) block(s, 0.07, 0.64, 0.07, wood, sx * 0.42, TOP, 0);
  block(s, 0.98, 0.06, 0.07, wood, 0, TOP + 0.6, 0);
  block(s, 0.015, 0.16, 0.015, 0xd8c08a, 0, TOP + 0.45, 0);
  cyl(s, 0.08, 0.065, 0.1, wood, 0, TOP + 0.36, 0, 8);
  for (const sx of [-1, 1]) {
    jar(k, sx * 1.0, 0.22);
    jar(k, sx * 1.3, -0.2, 0xc27a4a);
    // A basket of dates.
    cyl(s, 0.14, 0.11, 0.1, 0xa8783a, sx * 0.85, TOP, -0.32, 10);
    for (let i = 0; i < 4; i++) ball(s, 0.04, 0x8a4a1e, sx * 0.85 + (i - 1.5) * 0.05, TOP + 0.12, -0.32 + ((i % 2) - 0.5) * 0.06, 1.2, 6, 4);
    // A young date palm: a ringed trunk and drooping fronds.
    const px = sx * 2.0;
    cyl(s, 0.06, 0.09, 0.36, look.tree.trunk, px, TOP, 0, 7);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const g = new THREE.ConeGeometry(0.07, 0.5, 4);
      g.scale(1, 1, 0.35);
      g.translate(0, 0.25, 0);
      g.rotateX(Math.PI / 2 + 0.2);
      g.rotateY(-a + Math.PI / 2);
      s.add(g, i % 2 ? look.tree.leafA : look.tree.leafB, px, TOP + 0.36, 0);
    }
    for (let i = 0; i < 3; i++) ball(s, 0.035, 0xb8641e, px + (i - 1) * 0.06, TOP + 0.3, 0.07, 1, 5, 3);
  }
}

/** Valley of Sands: a trader's brass scale among striped cloth bales, grain sacks and jars. */
function scale(k: Kit): void {
  const { s, look } = k;
  island(k, stoneOf(look));
  const brass = 0xc9a04a;
  block(s, 0.42, 0.08, 0.32, tone(brass, 0.7), 0, TOP, 0);
  cyl(s, 0.035, 0.04, 0.5, brass, 0, TOP + 0.08, 0, 8);
  ball(s, 0.045, brass, 0, TOP + 0.6, 0, 1, 8, 6);
  block(s, 1.02, 0.035, 0.035, brass, 0, TOP + 0.54, 0);
  for (const sx of [-1, 1]) {
    block(s, 0.012, 0.27, 0.012, tone(brass, 0.8), sx * 0.46, TOP + 0.28, 0);
    cyl(s, 0.17, 0.12, 0.035, brass, sx * 0.46, TOP + 0.25, 0, 12);
  }
  // Weights on one pan, saffron on the other.
  for (let i = 0; i < 3; i++) cyl(s, 0.04 - i * 0.008, 0.04 - i * 0.008, 0.035, 0x8a7a6a, -0.46, TOP + 0.285 + i * 0.035, 0, 8);
  cone(s, 0.11, 0.09, 0xe0a020, 0.46, TOP + 0.285, 0, 8);
  // Bales: indigo with cream bands, saffron with red bands, one on another.
  const bale = (x: number, y0: number, z: number, w: number, cloth: number, band: number): void => {
    block(s, w, 0.26, 0.36, cloth, x, y0, z);
    for (const dy of [0.07, 0.17]) block(s, w + 0.01, 0.04, 0.37, band, x, y0 + dy, z);
  };
  for (const sx of [-1, 1]) {
    bale(sx * 1.25, TOP, 0.12, 0.5, sx < 0 ? 0x2b3f8c : 0xd89a2a, sx < 0 ? 0xe8dcc0 : 0xb3332b);
    bale(sx * 1.25, TOP + 0.26, 0.06, 0.42, sx < 0 ? 0xb3332b : 0x3d8b3d, 0xe8dcc0);
    // Grain sacks, tied at the neck.
    for (const dz of [-0.24, 0.22]) {
      ball(s, 0.17, 0xc8a878, sx * 1.9, TOP + 0.16, dz, 1.05);
      cone(s, 0.06, 0.1, tone(0xc8a878, 0.85), sx * 1.9, TOP + 0.3, dz, 6);
    }
    jar(k, sx * 2.35, 0);
  }
}

/** The night souk: cones of spice on a brass tray, open sacks and two lamps. */
function spices(k: Kit): void {
  const { s, look } = k;
  island(k, stoneOf(look, 0.8));
  const brass = 0xc9a04a;
  const wood = 0x8a5a2a;
  cyl(s, 0.5, 0.46, 0.06, brass, 0, TOP, 0, 16);
  cyl(s, 0.16, 0.12, 0.08, wood, 0, TOP + 0.06, 0, 10);
  cone(s, 0.16, 0.48, 0xe8b020, 0, TOP + 0.14, 0, 10);
  const ring: Array<[number, number, number]> = [[0.3, 0.24, 0xc0392b], [-0.3, 0.24, 0xe08a1e], [0.3, -0.24, 0x7a1f2b], [-0.3, -0.24, 0x5a7a2a]];
  for (const [x, z, c] of ring) {
    cyl(s, 0.14, 0.1, 0.07, wood, x, TOP + 0.06, z, 10);
    cone(s, 0.13, 0.32, c, x, TOP + 0.13, z, 10);
  }
  // Open sacks of spice in rows toward each end.
  const sacks = [0xd9702a, 0xb3332b, 0xe6a823, 0x6a3a2a, 0x8a9a3a, 0xc8507a];
  for (const sx of [-1, 1]) {
    [[1.25, 0.2], [1.6, -0.2], [1.95, 0.2], [2.3, -0.15]].forEach(([x, z], i) => {
      cyl(s, 0.16, 0.19, 0.24, 0xc8a878, sx * x, TOP, z, 10);
      cyl(s, 0.15, 0.15, 0.02, sacks[(i + (sx > 0 ? 2 : 0)) % sacks.length], sx * x, TOP + 0.23, z, 10);
    });
    // A lamp on a post at each end of the tray.
    block(s, 0.04, 0.4, 0.04, 0x3a2a1c, sx * 0.78, TOP, 0);
    lamp(k, sx * 0.78, TOP + 0.48, 0, look.lanterns?.[sx < 0 ? 0 : 1] ?? 0xffc46b);
  }
}

/** Copper Citadel: a coppersmith's yard on basalt: a great pot over glowing coals, trays, a coffee pot, an anvil. */
function copper(k: Kit): void {
  const { s, g } = k;
  island(k, 0x5a4a44);
  const cu = 0xc8743a;
  const cuDk = tone(cu, 0.75);
  // Coals under the pot, and its three legs.
  g.add(new THREE.CylinderGeometry(0.24, 0.26, 0.05, 12), 0xff8a3a, 0, TOP + 0.03, 0);
  k.lamps.push({ x: 0, y: TOP + 0.1, z: 0, color: 0xff8a3a });
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    block(s, 0.04, 0.24, 0.04, 0x2e2622, Math.cos(a) * 0.28, TOP, Math.sin(a) * 0.28);
  }
  // The pot: a deep bowl with a rolled rim and a lid knob.
  s.add(new THREE.SphereGeometry(0.36, 14, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), cu, 0, TOP + 0.46, 0, 0, lit);
  s.add(new THREE.TorusGeometry(0.36, 0.035, 5, 16).rotateX(Math.PI / 2), tone(cu, 1.15), 0, TOP + 0.46, 0, 0, lit);
  cyl(s, 0.33, 0.33, 0.01, cuDk, 0, TOP + 0.45, 0, 14);
  for (const sx of [-1, 1]) {
    // Stacked trays.
    for (let i = 0; i < 3; i++) cyl(s, 0.3 - i * 0.03, 0.3 - i * 0.03, 0.035, i % 2 ? cuDk : cu, sx * 1.25 + i * 0.02, TOP + i * 0.035, 0.05 * sx, 14);
    // Jugs.
    ball(s, 0.15, cu, sx * 1.85, TOP + 0.16, -0.25 * sx, 1.1);
    cyl(s, 0.05, 0.07, 0.12, cuDk, sx * 1.85, TOP + 0.3, -0.25 * sx, 8);
  }
  // A coffee pot with its beak spout (dallah), and an anvil.
  cyl(s, 0.1, 0.17, 0.26, cu, 0.72, TOP, 0.25, 12);
  cyl(s, 0.06, 0.1, 0.1, cuDk, 0.72, TOP + 0.26, 0.25, 10);
  cone(s, 0.09, 0.12, cu, 0.72, TOP + 0.36, 0.25, 10);
  ball(s, 0.03, 0xe8c45f, 0.72, TOP + 0.5, 0.25, 1, 5, 3);
  const spout = new THREE.ConeGeometry(0.035, 0.26, 6);
  spout.rotateZ(-0.9);
  s.add(spout, cu, 0.88, TOP + 0.32, 0.25, 0, lit);
  block(s, 0.36, 0.14, 0.16, 0x3a3a40, -2.25, TOP + 0.12, 0);
  block(s, 0.14, 0.12, 0.12, 0x2a2a30, -2.25, TOP, 0);
  const horn = new THREE.ConeGeometry(0.06, 0.22, 6);
  horn.rotateZ(Math.PI / 2);
  s.add(horn, 0x3a3a40, -2.0, TOP + 0.19, 0, 0, lit);
  block(s, 0.3, 0.2, 0.3, 0x4a3a30, 2.3, TOP, 0);
}

/** Gardens of Andalus: an orange tree in a tiled planter between myrtle beds. */
function orangeTree(k: Kit): void {
  const { s, look } = k;
  island(k, stoneOf(look, 0.92));
  const tile = 0x2a6aa0;
  const leaf = 0x2f7a3a;
  const orange = 0xf08a1a;
  cyl(s, 0.42, 0.4, 0.18, tile, 0, TOP, 0, 14);
  cyl(s, 0.44, 0.44, 0.03, 0xf0ead8, 0, TOP + 0.18, 0, 14);
  cyl(s, 0.38, 0.38, 0.01, 0x5a3a22, 0, TOP + 0.2, 0, 14);
  cyl(s, 0.045, 0.06, 0.2, 0x6a4a2a, 0, TOP + 0.2, 0, 6);
  bush(s, 0.27, leaf, 0, TOP + 0.4, 0, 0.92);
  const fruit = (cx: number, cy: number, r: number, n: number): void => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + 0.4;
      ball(s, 0.045, orange, cx + Math.cos(a) * r, cy + Math.sin(i * 1.7) * r * 0.35, Math.sin(a) * r, 1, 5, 3);
    }
  };
  fruit(0, TOP + 0.42, 0.25, 8);
  for (const sx of [-1, 1]) {
    block(s, 0.92, 0.16, 0.52, tile, sx * 1.4, TOP, 0);
    block(s, 0.84, 0.2, 0.44, 0x3f7f3a, sx * 1.4, TOP + 0.16, 0);
    for (let i = 0; i < 4; i++) ball(s, 0.04, i % 2 ? 0xfff6e0 : 0xf4a0b8, sx * 1.4 + (i - 1.5) * 0.2, TOP + 0.37, ((i % 2) - 0.5) * 0.22, 1, 5, 3);
    cyl(s, 0.14, 0.11, 0.18, 0xb5623a, sx * 2.25, TOP, 0, 10);
    bush(s, 0.18, leaf, sx * 2.25, TOP + 0.34, 0);
    fruit(sx * 2.25, TOP + 0.36, 0.16, 4);
  }
}

/** House of Artisans: a honeycomb of dyers' vats, each its own colour, and cloth drying on poles. */
function dyeVats(k: Kit): void {
  const { s, look } = k;
  island(k, stoneOf(look));
  const clay = 0xd8c8a8;
  const dyes = [0x2b3f8c, 0xe6a823, 0xb3332b, 0x3d8b3d, 0x74398a, 0x3b8fc9, 0xd9702a, 0xc8507a, 0x7a4a2a];
  const vats: Array<[number, number]> = [
    [-1.6, -0.27], [-0.8, -0.27], [0, -0.27], [0.8, -0.27], [1.6, -0.27],
    [-1.2, 0.27], [-0.4, 0.27], [0.4, 0.27], [1.2, 0.27],
  ];
  vats.forEach(([x, z], i) => {
    cyl(s, 0.29, 0.3, 0.12, clay, x, TOP, z, 12);
    cyl(s, 0.23, 0.23, 0.01, dyes[i], x, TOP + 0.115, z, 12);
  });
  // Drying poles at each end, cloths hanging toward the board's ends.
  for (const sx of [-1, 1]) {
    for (const dx of [-0.28, 0.28]) block(s, 0.05, 0.5, 0.05, 0x6a4a2a, sx * 2.25 + dx, TOP, 0);
    block(s, 0.66, 0.04, 0.04, 0x6a4a2a, sx * 2.25, TOP + 0.48, 0);
    [-0.16, 0.0, 0.16].forEach((dx, i) => block(s, 0.14, 0.3, 0.02, dyes[(i * 3 + (sx > 0 ? 1 : 0)) % dyes.length], sx * 2.25 + dx, TOP + 0.18, 0.03));
  }
}

/** The palace: roses in a round bed and two long beds, between clipped cypress cones. */
function roses(k: Kit): void {
  const { s, look } = k;
  island(k, stoneOf(look, 0.9));
  const bed = 0xc89a8a;
  const leaf = 0x2f6a34;
  const blooms = [0xd8324a, 0xf2a0b8, 0xfff2e6, 0xe85a7a];
  const bushRose = (x: number, y: number, z: number, r: number, n: number, seed: number): void => {
    bush(s, r, leaf, x, y, z);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + seed;
      ball(s, 0.045, blooms[(i + seed) % blooms.length], x + Math.cos(a) * r * 0.85, y + r * 0.35, z + Math.sin(a) * r * 0.85, 1, 5, 3);
    }
    ball(s, 0.05, blooms[seed % blooms.length], x, y + r * 0.8, z, 1, 5, 3);
  };
  cyl(s, 0.44, 0.42, 0.16, bed, 0, TOP, 0, 12);
  cyl(s, 0.4, 0.4, 0.01, 0x5a3a22, 0, TOP + 0.16, 0, 12);
  bushRose(-0.14, TOP + 0.33, 0.06, 0.17, 5, 0);
  bushRose(0.15, TOP + 0.33, -0.06, 0.17, 5, 1);
  bushRose(0, TOP + 0.38, 0, 0.15, 4, 2);
  for (const sx of [-1, 1]) {
    block(s, 1.0, 0.14, 0.5, bed, sx * 1.4, TOP, 0);
    for (let i = 0; i < 2; i++) bushRose(sx * 1.4 + (i - 0.5) * 0.42, TOP + 0.27, 0, 0.15, 3, i + (sx > 0 ? 3 : 0));
    cone(s, 0.15, 0.55, 0x24502c, sx * 2.25, TOP, 0, 8);
  }
}

/** Atlas Peaks: a weaver's loom with a rug half made, rolled rugs and a folded stack, snow on top. */
function loom(k: Kit): void {
  const { s, look } = k;
  // Darker than the town's limewash, so the island reads on white ice.
  island(k, stoneOf(look, 0.68));
  const wood = 0x6a4a2a;
  const snow = 0xf4f8fc;
  for (const sx of [-1, 1]) block(s, 0.07, 0.62, 0.07, wood, sx * 0.56, TOP, 0);
  block(s, 1.26, 0.06, 0.08, wood, 0, TOP + 0.56, 0);
  block(s, 1.2, 0.03, 0.09, snow, 0, TOP + 0.62, 0);
  block(s, 1.2, 0.05, 0.08, wood, 0, TOP + 0.08, 0);
  // The rug on the loom: madder red, cream bands, a row of indigo lozenges.
  block(s, 1.0, 0.4, 0.02, 0xa8322a, 0, TOP + 0.13, 0.01);
  for (const y of [0.18, 0.47]) block(s, 1.0, 0.035, 0.026, 0xe8dcc0, 0, TOP + y, 0.012);
  for (let i = 0; i < 3; i++) {
    const g = new THREE.BoxGeometry(0.11, 0.11, 0.024);
    g.rotateZ(Math.PI / 4);
    s.add(g, i === 1 ? 0xe8dcc0 : 0x2b3f8c, (i - 1) * 0.3, TOP + 0.33, 0.014, 0, lit);
  }
  // Warp threads above the rug.
  for (let i = 0; i < 6; i++) block(s, 0.008, 0.1, 0.008, 0xe8dcc0, -0.42 + i * 0.17, TOP + 0.47, 0.01);
  const rolls = [0xa8322a, 0x2b3f8c, 0xe8dcc0, 0xc8782a];
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 2; i++) {
      const g = new THREE.CylinderGeometry(0.1, 0.1, 0.7, 10);
      g.rotateX(Math.PI / 2);
      s.add(g, rolls[i + (sx > 0 ? 2 : 0)], sx * (1.2 + i * 0.22), TOP + 0.1, 0, 0, lit);
    }
    const top = new THREE.CylinderGeometry(0.1, 0.1, 0.62, 10);
    top.rotateX(Math.PI / 2);
    s.add(top, rolls[(sx > 0 ? 1 : 3)], sx * 1.31, TOP + 0.28, 0, 0, lit);
    // A folded stack, snow on top.
    for (let i = 0; i < 4; i++) block(s, 0.42, 0.06, 0.32, rolls[(i + (sx > 0 ? 1 : 0)) % rolls.length], sx * 2.2, TOP + i * 0.06, 0);
    block(s, 0.4, 0.03, 0.3, snow, sx * 2.2, TOP + 0.24, 0);
  }
}

/** Ghouta Orchards: a hand cart of fruit baskets (apricots, pomegranates, figs) and crates. */
function fruitCart(k: Kit): void {
  const { s, look } = k;
  island(k, stoneOf(look));
  const wood = 0x8a5a2a;
  const fruits = [0xf0a040, 0xb8283a, 0x6a3a6a, 0x8ab83a];
  // Wheels (rings with two spokes) at both sides of the bed, under it.
  for (const sz of [-1, 1]) {
    s.add(new THREE.TorusGeometry(0.22, 0.03, 5, 16), 0x5a3a1e, 0, TOP + 0.24, sz * 0.36, 0, lit);
    for (const r of [0, Math.PI / 2]) {
      const g = new THREE.BoxGeometry(0.42, 0.03, 0.03);
      g.rotateZ(r + 0.4);
      s.add(g, 0x5a3a1e, 0, TOP + 0.24, sz * 0.36, 0, lit);
    }
  }
  const axle = new THREE.CylinderGeometry(0.03, 0.03, 0.78, 6);
  axle.rotateX(Math.PI / 2);
  s.add(axle, 0x3a2a1a, 0, TOP + 0.24, 0, 0, lit);
  block(s, 1.2, 0.08, 0.6, wood, 0, TOP + 0.3, 0);
  for (const sz of [-1, 1]) block(s, 1.2, 0.08, 0.04, tone(wood, 0.85), 0, TOP + 0.38, sz * 0.28);
  for (const sz of [-1, 1]) block(s, 0.6, 0.04, 0.04, wood, 0.86, TOP + 0.34, sz * 0.2);
  block(s, 0.05, 0.3, 0.05, wood, -0.55, TOP, 0);
  // Three baskets heaped with fruit.
  [-0.36, 0, 0.36].forEach((x, i) => {
    cyl(s, 0.15, 0.12, 0.1, 0xb8884a, x, TOP + 0.38, 0, 10);
    for (let j = 0; j < 5; j++) {
      const a = (j / 5) * Math.PI * 2 + i;
      ball(s, 0.05, fruits[i], x + Math.cos(a) * 0.08, TOP + 0.5 + (j % 2) * 0.03, Math.sin(a) * 0.08, 1, 5, 3);
    }
    ball(s, 0.05, fruits[i], x, TOP + 0.56, 0, 1, 5, 3);
  });
  // Crates of fruit toward the ends.
  for (const sx of [-1, 1]) {
    for (const [x, z, f] of [[1.6, 0.18, 0], [2.15, -0.15, 1], [1.75, -0.3, 3]] as const) {
      block(s, 0.42, 0.18, 0.3, 0xa87840, sx * x, TOP, z);
      for (let j = 0; j < 3; j++) ball(s, 0.055, fruits[(f + (sx > 0 ? 2 : 0)) % fruits.length], sx * x + (j - 1) * 0.11, TOP + 0.2, z + ((j % 2) - 0.5) * 0.08, 1, 5, 3);
    }
  }
}

/** Moonlit Medina: a lantern maker's stall, a great fanoos among small ones of every colour. */
function lanterns(k: Kit): void {
  const { s, look } = k;
  island(k, stoneOf(look, 0.82));
  const wood = 0x5a3a24;
  const brass = 0xcaa23f;
  const colors = look.lanterns ?? [0xffc46b, 0xffe08a, 0x9fd8ff, 0xff9ac0];
  // The great lantern on a stand, its cage bars round a glowing body.
  cyl(s, 0.16, 0.2, 0.14, wood, 0, TOP, 0, 10);
  cyl(s, 0.035, 0.045, 0.12, brass, 0, TOP + 0.14, 0, 6);
  lamp(k, 0, TOP + 0.36, 0, colors[0], 0.11);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    block(s, 0.02, 0.24, 0.02, brass, Math.cos(a) * 0.115, TOP + 0.24, Math.sin(a) * 0.115);
  }
  cone(s, 0.03, 0.06, brass, 0, TOP + 0.597, 0, 6);
  // A low shelf of small lanterns each side, and more on the paving at the ends.
  for (const sx of [-1, 1]) {
    block(s, 1.0, 0.06, 0.4, wood, sx * 0.95, TOP + 0.16, 0);
    for (const dx of [-0.3, 0.3]) block(s, 0.05, 0.16, 0.05, wood, sx * 0.95 + dx, TOP, 0);
    [0.62, 0.98, 1.32].forEach((x, i) => lamp(k, sx * x, TOP + 0.34, (i % 2 ? -1 : 1) * 0.08, colors[(i + (sx > 0 ? 1 : 2)) % colors.length], 0.075));
    [1.85, 2.3].forEach((x, i) => lamp(k, sx * x, TOP + 0.13, (i ? 0.15 : -0.15), colors[(i + (sx > 0 ? 3 : 0)) % colors.length], 0.085));
  }
}

/** Each Golden Age look's landmark, by look id (render3d/arenaLooks.ts ISLAMIC_LOOKS). */
export const GOLDEN_LANDMARKS: Readonly<Record<string, { id: LandmarkId; what: string; build: (k: Kit) => void }>> = {
  courtyard: { id: "fountain", what: "a tiled fountain between clipped hedges and potted lemon trees", build: fountain },
  oasis: { id: "well", what: "a stone well with its crossbar and bucket, water jars and young date palms", build: well },
  dunes: { id: "scale", what: "a trader's brass scale among cloth bales, grain sacks and jars", build: scale },
  souk: { id: "spices", what: "cones of spice on a brass tray, open spice sacks and two lamps", build: spices },
  copper: { id: "copper", what: "a coppersmith's great pot over glowing coals, trays, a coffee pot and an anvil", build: copper },
  andalus: { id: "orange-tree", what: "an orange tree in a tiled planter between myrtle beds", build: orangeTree },
  artisans: { id: "dye-vats", what: "a honeycomb of dyers' vats and cloth drying on poles", build: dyeVats },
  alhambra: { id: "roses", what: "rose beds between clipped cypress cones", build: roses },
  atlas: { id: "loom", what: "a weaver's loom with a rug half made, rolled rugs and a folded stack", build: loom },
  ghouta: { id: "fruit-cart", what: "a hand cart of fruit baskets and crates of fruit", build: fruitCart },
  medina: { id: "lanterns", what: "a lantern maker's stall, a great lantern among small ones", build: lanterns },
};

/**
 * Build the landmark for a Golden Age look (null for a look without one:
 * every Classic look). `glow` makes the dimmable glow material its lamps
 * draw with (Battle3D.glow); without it they are sculpted lit.
 */
export function buildGoldenLandmark(look: ArenaLook, glow?: (color: number) => THREE.Material): BuiltLandmark | null {
  const spec = look.islamic ? GOLDEN_LANDMARKS[look.id] : undefined;
  if (!spec) return null;
  const s = new Sculpt(lit);
  const g = new Sculpt(() => 1);
  const kit: Kit = { s, g, look, lamps: [] };
  spec.build(kit);
  const solid = s.mesh(sculptMaterial(), `landmark-${spec.id}`)!;
  // It never casts: its shadow would fall on water, which takes none.
  solid.castShadow = false;
  solid.receiveShadow = true;
  solid.userData.landmark = spec.id;
  let glowMesh: THREE.Mesh | null = null;
  if (g.verts === 0) {
    // No lamps: nothing to draw, and no glow material made.
  } else if (glow) {
    const mat = glow(0xffffff) as THREE.MeshBasicMaterial;
    mat.vertexColors = true;
    glowMesh = g.mesh(mat, `landmark-${spec.id}-glow`);
    if (glowMesh) glowMesh.castShadow = glowMesh.receiveShadow = false;
  } else {
    glowMesh = g.mesh(sculptMaterial(), `landmark-${spec.id}-glow`);
    if (glowMesh) glowMesh.castShadow = false;
  }
  if (glowMesh) glowMesh.userData.landmark = spec.id;
  return { id: spec.id, solid, glow: glowMesh, lamps: kit.lamps };
}
