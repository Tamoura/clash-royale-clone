/**
 * Backdrop kits: the set piece standing behind the enemy king, one per
 * BackdropKind. Each kit is procedural low-poly (at most KIT_TRIANGLE_BUDGET
 * triangles) baked into two vertex-coloured geometries, a lit "solid" one
 * and an unlit "glow" one (windows, lanterns, embers, neon), so a whole kit
 * costs two draw calls however many props it has.
 *
 * Coordinates are world units for the host view: the enemy king stands at
 * z = -13.5, the field ends at z = -16 and the kit band runs z -17..-22.5.
 * backdrop.ts turns the whole set around for the online guest.
 */
import * as THREE from "three";
import type { ArenaLook, BackdropKind } from "../../arenaLooks";
import { layPiece, sceneSurf } from "../../look/surface";

export const KIT_TRIANGLE_BUDGET = 2700;
/** Kits are laid out against this back wall line (before KIT_SHIFT)... */
export const KIT_BACK_Z = -21;
/** ...then the whole set moves this much toward the field, so the sky shows above it. */
export const KIT_SHIFT = 0.6;
/** Where the ground ends and the sky begins. */
export const GROUND_EDGE_Z = KIT_BACK_Z + KIT_SHIFT;

export interface KitProp {
  name: string;
  x: number;
  z: number;
  /** River-side decoration allowed inside the field box. */
  tag?: "decor";
}

export interface KitLight {
  x: number;
  y: number;
  z: number;
  color: number;
  /** Ground pool radius (world units). */
  radius: number;
}

export interface KitSeat {
  x: number;
  z: number;
  /** Height of the seat surface the spectator stands on. */
  y: number;
}

export interface Xform {
  x?: number;
  y?: number;
  z?: number;
  rx?: number;
  ry?: number;
  rz?: number;
  /** Uniform scale, or per-axis below. */
  s?: number;
  sx?: number;
  sy?: number;
  sz?: number;
}

const M = new THREE.Matrix4();
const Q = new THREE.Quaternion();
const E = new THREE.Euler();
const P = new THREE.Vector3();
const S = new THREE.Vector3();
const C = new THREE.Color();
const HSL = { h: 0, s: 0, l: 0 };

/** Punch saturation like toon() does, so baked colours match the toon props. */
function vivid(hex: number): THREE.Color {
  C.set(hex).getHSL(HSL);
  return C.setHSL(HSL.h, Math.min(1, HSL.s * 1.2), HSL.l);
}

/** Accumulates transformed, coloured triangles into one geometry. */
export class GeoBuilder {
  private readonly pos: number[] = [];
  private readonly nor: number[] = [];
  private readonly col: number[] = [];
  /** What each piece is made of (look/surface.ts layPiece). */
  private readonly surf: number[] = [];
  private pieces = 0;

  constructor(private readonly groundShade: boolean) {}

  get vertexCount(): number {
    return this.pos.length / 3;
  }

  get triangles(): number {
    return this.pos.length / 9;
  }

  /** Bake `geo` (consumed) at transform `t` in colour `color`; returns its vertex range. */
  add(geo: THREE.BufferGeometry, color: number, t: Xform): [number, number] {
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (g !== geo) geo.dispose();
    E.set(t.rx ?? 0, t.ry ?? 0, t.rz ?? 0);
    Q.setFromEuler(E);
    P.set(t.x ?? 0, t.y ?? 0, t.z ?? 0);
    S.set(t.sx ?? t.s ?? 1, t.sy ?? t.s ?? 1, t.sz ?? t.s ?? 1);
    M.compose(P, Q, S);
    g.applyMatrix4(M);
    if (M.determinant() < 0) {
      // Mirrored: swap two corners of every triangle to keep the winding.
      const swap = (a: THREE.BufferAttribute): void => {
        for (let i = 0; i + 2 < a.count; i += 3) {
          for (let k = 0; k < a.itemSize; k++) {
            const v = a.array[(i + 1) * a.itemSize + k];
            a.array[(i + 1) * a.itemSize + k] = a.array[(i + 2) * a.itemSize + k];
            a.array[(i + 2) * a.itemSize + k] = v;
          }
        }
      };
      swap(g.getAttribute("position") as THREE.BufferAttribute);
      swap(g.getAttribute("normal") as THREE.BufferAttribute);
    }
    const p = g.getAttribute("position");
    const n = g.getAttribute("normal");
    if (this.groundShade) {
      const size = S.toArray();
      const made = layPiece(geo, g, sceneSurf(geo, color, size), this.pieces++ % 12, size).array;
      for (let i = 0; i < made.length; i++) this.surf.push(made[i]);
    }
    const c = vivid(color);
    const start = this.vertexCount;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i);
      this.pos.push(p.getX(i), y, p.getZ(i));
      this.nor.push(n.getX(i), n.getY(i), n.getZ(i));
      // Baked contact occlusion: everything darkens toward the ground.
      const k = this.groundShade ? 0.7 + 0.3 * Math.min(1, Math.max(0, y / 1.3)) : 1;
      this.col.push(c.r * k, c.g * k, c.b * k);
    }
    g.dispose();
    return [start, p.count];
  }

  build(): THREE.BufferGeometry | null {
    if (this.pos.length === 0) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    if (this.surf.length) g.setAttribute("aSurf", new THREE.Float32BufferAttribute(this.surf, 3));
    g.computeBoundingSphere();
    return g;
  }
}

/** A kit under construction, plus everything the arena needs from it. */
export class Kit {
  readonly solid = new GeoBuilder(true);
  readonly glow = new GeoBuilder(false);
  readonly props: KitProp[] = [];
  readonly lights: KitLight[] = [];
  readonly seats: KitSeat[] = [];
  /** Vertex ranges in `solid` painted in the backdrop owner's team colour. */
  readonly team: Array<[number, number]> = [];
  /** An animated waterfall sheet: centre and size (Treehouse Woods). */
  waterfall: { x: number; y: number; z: number; w: number; h: number } | null = null;

  /** Added to every z while the kit builds (see KIT_SHIFT). */
  zShift = 0;

  constructor(readonly look: ArenaLook) {}

  part(name: string, geo: THREE.BufferGeometry, color: number, t: Xform, opts: { glow?: boolean; team?: boolean; tag?: "decor" } = {}): void {
    const z = (t.z ?? 0) + this.zShift;
    const range = (opts.glow ? this.glow : this.solid).add(geo, color, { ...t, z });
    if (opts.team && !opts.glow) this.team.push(range);
    this.props.push({ name, x: t.x ?? 0, z, tag: opts.tag });
  }

  light(x: number, y: number, z: number, color: number, radius = 2.2): void {
    this.lights.push({ x, y, z: z + this.zShift, color, radius });
  }

  seat(x: number, z: number, y: number): void {
    this.seats.push({ x, z: z + this.zShift, y });
  }

  get triangles(): number {
    return this.solid.triangles + this.glow.triangles;
  }
}

// --- Primitive shorthands (low segment counts on purpose) -----------------

const box = (w: number, h: number, d: number): THREE.BufferGeometry => new THREE.BoxGeometry(w, h, d);
const cyl = (rt: number, rb: number, h: number, seg = 8): THREE.BufferGeometry =>
  new THREE.CylinderGeometry(rt, rb, h, seg, 1);
const cone = (r: number, h: number, seg = 8): THREE.BufferGeometry => new THREE.ConeGeometry(r, h, seg, 1);
const ball = (r: number, w = 8, h = 6): THREE.BufferGeometry => new THREE.SphereGeometry(r, w, h);
const dome = (r: number, w = 10, h = 5): THREE.BufferGeometry =>
  new THREE.SphereGeometry(r, w, h, 0, Math.PI * 2, 0, Math.PI / 2);
const rock = (r: number): THREE.BufferGeometry => new THREE.IcosahedronGeometry(r, 0);
const gem = (r: number): THREE.BufferGeometry => new THREE.OctahedronGeometry(r, 0);
/** An upright half-disc (an arch head) facing ±z. */
const archHead = (r: number, depth: number, seg = 8): THREE.BufferGeometry =>
  new THREE.CylinderGeometry(r, r, depth, seg, 1, false, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2);
/** A half-ring arch in the x-y plane, feet on y = 0. */
const arc = (r: number, tube: number, radial = 3, tubular = 8): THREE.BufferGeometry =>
  new THREE.TorusGeometry(r, tube, radial, tubular, Math.PI);

function shade(hex: number, f: number): number {
  const c = new THREE.Color(hex).multiplyScalar(f);
  return c.getHex();
}

const GOLD = 0xd9a93f;
const DARK = 0x231a1c;

/** Team red until backdrop.ts recolours the team ranges for the viewpoint. */
const TEAM = 0xef4444;

/**
 * A sagging string of pennants from (x0, y0, z0) to (x1, y1, z1), the flags
 * alternating `a` and `b` ("team" paints that flag in the far king's team).
 */
function kitBunting(k: Kit, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, a: number | "team", b: number | "team", sag = 0.4): void {
  const len = Math.hypot(x1 - x0, z1 - z0);
  const n = Math.max(3, Math.round(len / 0.5));
  const at = (t: number): [number, number, number] => [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t - sag * 4 * t * (1 - t), z0 + (z1 - z0) * t];
  for (let i = 0; i < n; i++) {
    const p0 = at(i / n);
    const p1 = at((i + 1) / n);
    const dx = p1[0] - p0[0];
    const dy = p1[1] - p0[1];
    k.part("bunting rope", cyl(0.015, 0.015, Math.hypot(dx, dy), 3), 0x4a3a2a, {
      x: (p0[0] + p1[0]) / 2, y: (p0[1] + p1[1]) / 2, z: (p0[2] + p1[2]) / 2, rz: -Math.atan2(dx, dy),
    });
    const m = at((i + 0.5) / n);
    const c = i % 2 ? b : a;
    // A flat downward triangle: a 3-sided cone squashed thin, point down.
    k.part("pennant", cone(0.2, 0.34, 3), c === "team" ? TEAM : c, { x: m[0], y: m[1] - 0.17, z: m[2], rx: Math.PI, sz: 0.25 }, { team: c === "team" });
  }
}

// --- The kits ---------------------------------------------------------------

// --- The Classic places (S06): our own kites-and-pebbles world -------------
//
// One set per Classic look, each its own place: nothing here is a castle,
// a bone yard, a crystal valley, a jungle or a neon city. Hero pieces stand
// a little off the centre line (the far king's column hides the middle on a
// phone) and rise above the far terraces' awnings, so a tablet and the home
// diorama see them.

/** A flat diamond `w` wide and `h` tall in the x-y plane (a kite's face). */
function diamondGeo(w: number, h: number, depth = 0.04): THREE.BufferGeometry {
  const g = box(1, 1, depth);
  g.rotateZ(Math.PI / 4);
  g.scale(w / Math.SQRT2, h / Math.SQRT2, 1);
  return g;
}

/**
 * A diamond kite tipped back toward the camera: its face, a smaller diamond
 * of the tail colour on it (no crossed spars drawn) and a tail of bows.
 */
function diamondKite(k: Kit, x: number, y: number, z: number, s: number, sail: number, tail: number, tilt = 0): void {
  k.part("kite", diamondGeo(0.8 * s, 1.1 * s), sail, { x, y, z, rx: -0.55, rz: tilt });
  k.part("kite middle", diamondGeo(0.38 * s, 0.52 * s, 0.05), tail, { x, y, z: z + 0.02, rx: -0.55, rz: tilt });
  for (let i = 0; i < 3; i++) {
    k.part("kite bow", box(0.18 * s, 0.07 * s, 0.04), i % 2 ? tail : sail, { x: x + Math.sin(tilt + i * 0.5) * 0.12 * s, y: y - (0.68 + i * 0.26) * s, z: z + 0.12, rz: 0.6 });
  }
}

/** A box kite: two open cells on four sticks. */
function boxKite(k: Kit, x: number, y: number, z: number, s: number, cloth: number, ry = 0.5): void {
  for (const dy of [0.32, -0.32]) k.part("box kite cell", box(0.5 * s, 0.26 * s, 0.5 * s), cloth, { x, y: y + dy * s, z, ry });
  k.part("box kite sticks", box(0.52 * s, 1.0 * s, 0.52 * s), 0x6b4a2a, { x, y, z, ry, sx: 0.12, sz: 0.12 });
}

/** A kite string from the ground up to a kite (one thin rod). */
function kiteString(k: Kit, x0: number, z0: number, x1: number, y1: number, z1: number): void {
  const dx = x1 - x0;
  const dy = y1;
  const dz = z1 - z0;
  const len = Math.hypot(dx, dy, dz);
  const geo = cyl(0.012, 0.012, len, 3);
  geo.translate(0, len / 2, 0);
  // Tip the rod from +y to the direction of the kite.
  const dir = new THREE.Vector3(dx, dy, dz).normalize();
  geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir));
  k.part("kite string", geo, 0xf4ecd8, { x: x0, y: 0, z: z0 });
}

/** A gabled cottage roof: a three-sided prism along x. */
function gable(k: Kit, name: string, w: number, d: number, h: number, color: number, x: number, y: number, z: number): void {
  const g = cyl(d * 0.62, d * 0.62, w, 3);
  g.rotateZ(Math.PI / 2);
  g.rotateX(Math.PI / 2);
  k.part(name, g, color, { x, y: y + h * 0.2, z, sy: h / (d * 0.62 * 1.5) });
}

/** A round broadleaf tree: a trunk under a cluster of three canopy balls. */
function roundTree(k: Kit, x: number, z: number, s: number, trunk: number, leafA: number, leafB: number): void {
  k.part("tree trunk", cyl(0.14, 0.2, 1.4, 6), trunk, { x, y: 0.62 * s, z, s });
  k.part("tree canopy", rock(1), leafA, { x, y: 1.75 * s, z, sx: 1.0 * s, sy: 0.85 * s, sz: 0.9 * s, ry: x });
  k.part("tree canopy", rock(1), leafB, { x: x + 0.45 * s, y: 1.45 * s, z: z + 0.3 * s, sx: 0.65 * s, sy: 0.6 * s, sz: 0.6 * s, ry: z });
}

/** A snowy pine: a trunk and three tiers, snow on top. */
function snowPine(k: Kit, x: number, z: number, s: number, trunk: number, leafA: number, leafB: number): void {
  k.part("pine trunk", cyl(0.14, 0.18, 0.6, 5), trunk, { x, y: 0.25 * s, z, s });
  for (let i = 0; i < 3; i++) k.part("pine", cone(0.75 - i * 0.17, 0.85, 6), i % 2 ? leafA : leafB, { x, y: (0.75 + i * 0.5) * s, z, s });
  k.part("pine snow", cone(0.3, 0.4, 6), 0xf8fcff, { x, y: 2.0 * s, z, s });
}

/** Kite Workshop: a timber workshop with its doors open, kites hung to dry, a test kite up on its line. */
function kiteworks(k: Kit): void {
  const L = k.look;
  const wood = 0xa8763e;
  const woodDk = 0x7a5228;
  const Z = KIT_BACK_Z - 0.2;
  // Two timber workshops, their gables to the court, trees and sky between
  // them (one long roof read as a flat red stripe on a phone).
  for (const sx of [-1, 1]) {
    const x = sx * 3.5;
    const wall = sx < 0 ? wood : 0xb88a4e;
    k.part("workshop wall", box(3.4, 1.9, 1.6), wall, { x, y: 0.9, z: Z });
    const front = cyl(1.96, 1.96, 1.5, 3).rotateX(-Math.PI / 2);
    k.part("workshop gable", front, shade(wall, 1.06), { x, y: 2.2, z: Z + 0.02, sy: 0.55 });
    for (let i = -3; i <= 3; i++) if (i) k.part("plank seam", box(0.05, 1.8, 0.04), woodDk, { x: x + i * 0.47, y: 0.9, z: Z + 0.81 });
    k.part("workshop beam", box(3.6, 0.16, 0.12), woodDk, { x, y: 1.86, z: Z + 0.84 });
    // The roof: three courses of shingles down each side, a ridge on top.
    for (const side of [-1, 1]) {
      for (let c = 0; c < 3; c++) {
        const t = 0.32 + c * 0.66;
        k.part("shingles", box(0.76, 0.12, 2.1), [0xb8502e, 0xa24226, 0xc4603a][(c + (sx > 0 ? 1 : 0)) % 3], { x: x + side * t, y: 3.26 - t * 0.68 - c * 0.02, z: Z + 0.1, rz: -side * 0.6 });
      }
    }
    k.part("roof ridge", box(0.26, 0.16, 2.2), woodDk, { x, y: 3.42, z: Z + 0.1 });
    k.part("workshop door", box(1.3, 1.45, 0.08), 0x3a2414, { x, y: 0.7, z: Z + 0.84 });
    k.part("door frame", box(1.54, 0.14, 0.12), 0xd8b070, { x, y: 1.48, z: Z + 0.88 });
    k.part("door lamp", box(0.7, 0.26, 0.04), 0xffc46b, { x, y: 1.15, z: Z + 0.9 }, { glow: true });
    k.light(x, 1.2, Z + 1.4, 0xffc46b, 2.2);
    // A kite on each gable, and more hung on the wall to dry.
    diamondKite(k, x, 2.42, Z + 0.92, 0.72, sx < 0 ? 0x3b6fe0 : 0xf2c14e, 0xffffff, 0);
    diamondKite(k, x + 1.24, 1.2, Z + 0.95, 0.6, sx < 0 ? 0xe0455a : 0x59b85a, 0xffffff, 0.15);
    diamondKite(k, x - 1.24, 1.16, Z + 0.95, 0.56, sx < 0 ? 0xf28c28 : 0xb070e0, 0xfff176, -0.1);
  }
  for (const [x, z, s] of [[-0.9, -21.4, 1.15], [1.0, -21.8, 1.3], [-6.2, -21.2, 1.3], [6.4, -21.4, 1.4], [-9.2, -20.6, 1.2], [9.0, -20.8, 1.1]] as const) roundTree(k, x, z, s, L.tree.trunk, L.tree.leafA, L.tree.leafB);
  // A box kite on a trestle at each end, and the drying line between two poles.
  boxKite(k, -9.6, 1.0, -18.6, 1.0, 0xe0455a);
  boxKite(k, 9.6, 1.0, -18.4, 1.0, 0x3b6fe0, -0.4);
  // The test kite: a tall pole beside the yard, its kite high on its line.
  k.part("test pole", cyl(0.06, 0.08, 4.2, 5), woodDk, { x: 4.6, y: 2.1, z: -19.4 });
  diamondKite(k, 2.6, 6.4, -20.2, 1.4, 0xe0455a, 0xf2c14e, -0.2);
  kiteString(k, 4.6, -19.4, 2.6, 6.0, -20.2);
  diamondKite(k, -4.2, 5.6, -20.6, 1.1, 0x3b6fe0, 0xffffff, 0.25);
  kiteString(k, -4.6, -19.0, -4.2, 5.2, -20.6);
  // Spools of string and stacked sticks in the yard.
  for (const [x, z, c] of [[-2.6, -17.9, 0xe0455a], [-2.1, -18.2, 0x3b6fe0], [2.4, -18.0, 0x59b85a]] as const) {
    k.part("spool", cyl(0.22, 0.22, 0.3, 8), c, { x, y: 0.15, z, rx: Math.PI / 2 });
    k.part("spool rim", cyl(0.28, 0.28, 0.05, 8), woodDk, { x, y: 0.15, z: z + 0.16, rx: Math.PI / 2 });
  }
  for (let i = 0; i < 4; i++) k.part("kite sticks", box(1.4, 0.07, 0.07), 0xd8b070, { x: 3.4, y: 0.04 + i * 0.07, z: -17.8 + (i % 2) * 0.04 });
  k.part("bench", box(1.6, 0.12, 0.6), woodDk, { x: -3.4, y: 0.55, z: -18.4 });
  for (const dx of [-0.65, 0.65]) k.part("bench leg", box(0.1, 0.5, 0.5), woodDk, { x: -3.4 + dx, y: 0.25, z: -18.4 });
  k.part("cloth roll", cyl(0.1, 0.1, 0.9, 6), L.standRoofEnemy, { x: -3.5, y: 0.7, z: -18.4, rz: Math.PI / 2 });
}

/** Pebble Lighthouse: sea cliffs and a red-and-white lighthouse, a keeper's cottage, boats and pebble heaps. */
function lighthouse(k: Kit): void {
  const cliff = 0x8a8270;
  for (let i = 0; i < 7; i++) {
    k.part("cliff", rock(1), i % 2 ? cliff : shade(cliff, 0.85), { x: -12 + i * 4, y: 0.6, z: KIT_BACK_Z - 0.6, sx: 2.5, sy: 1.4 + (i % 3) * 0.4, sz: 1.4, ry: i * 1.7 });
  }
  // The lighthouse on its rock, left of the centre line.
  const x = -3.6;
  const z = -20.0;
  k.part("light rock", rock(1), shade(cliff, 0.9), { x, y: 0.3, z, sx: 1.5, sy: 0.8, sz: 1.3 });
  k.part("light tower", cyl(0.62, 0.95, 4.6, 12), 0xf6f1e6, { x, y: 2.9, z });
  for (const [y, r] of [[1.4, 0.88], [2.9, 0.79], [4.4, 0.7]] as const) k.part("light band", cyl(r, r + 0.04, 0.55, 12), 0xc8323a, { x, y, z });
  k.part("light gallery", cyl(0.95, 0.95, 0.14, 12), 0x3a3a44, { x, y: 5.25, z });
  k.part("light rail", new THREE.TorusGeometry(0.92, 0.03, 3, 14), 0x3a3a44, { x, y: 5.55, z, rx: Math.PI / 2 });
  k.part("light lamp", cyl(0.48, 0.48, 0.7, 10), 0xfff2b0, { x, y: 5.7, z }, { glow: true });
  k.part("light cap", cone(0.66, 0.6, 10), 0xc8323a, { x, y: 6.35, z });
  k.part("light vane", ball(0.1, 6, 4), 0x3a3a44, { x, y: 6.72, z });
  k.light(x, 5.6, z + 1.0, 0xfff2b0, 2.6);
  // The keeper's cottage beside it, a lit window.
  k.part("cottage", box(1.8, 1.1, 1.3), 0xf0e8d8, { x: x + 2.1, y: 0.52, z: z + 0.3 });
  gable(k, "cottage roof", 2.0, 1.4, 0.8, 0x2c4a7a, x + 2.1, 1.05, z + 0.3);
  k.part("cottage window", box(0.32, 0.32, 0.04), 0xffd27a, { x: x + 2.4, y: 0.62, z: z + 0.97 }, { glow: true });
  // Sailing boats out at sea, right of the centre line.
  for (const [bx, bz, s, sail] of [[4.4, -21.6, 1.0, 0xffffff], [7.2, -22.2, 0.8, 0xf2c14e]] as const) {
    k.part("boat hull", box(1.4 * s, 0.3 * s, 0.5 * s), 0x8a4a2a, { x: bx, y: 0.1, z: bz });
    k.part("boat mast", cyl(0.03, 0.03, 1.6 * s, 4), 0x5a3a20, { x: bx, y: 0.9 * s, z: bz });
    k.part("boat sail", cone(0.45 * s, 1.3 * s, 3), sail, { x: bx + 0.22 * s, y: 0.95 * s, z: bz, sz: 0.1 });
  }
  // A rowing boat drawn up on the shingle, and heaps of round pebbles.
  k.part("rowing boat", box(1.3, 0.28, 0.55), 0x3b6fa0, { x: 3.2, y: 0.12, z: -18.0, ry: 0.4 });
  k.part("boat seat", box(0.5, 0.06, 0.56), 0xd8b070, { x: 3.2, y: 0.28, z: -18.0, ry: 0.4 });
  const pebbles = [0xb8b0a0, 0x9a968e, 0xd0c8b4, 0x8a8e96];
  for (const [px, pz] of [[-1.6, -17.8], [1.4, -18.3], [-6.2, -18.1]] as const) {
    for (let i = 0; i < 6; i++) {
      const a = i * 1.1;
      k.part("pebble", rock(0.18 + (i % 3) * 0.05), pebbles[i % pebbles.length], { x: px + Math.cos(a) * 0.3 * (i % 3), y: 0.08 + (i === 5 ? 0.18 : 0), z: pz + Math.sin(a) * 0.25 * (i % 3), sy: 0.6, ry: i });
    }
  }
  k.part("jetty", box(0.9, 0.12, 2.4), 0x8a6a42, { x: 6.0, y: 0.2, z: -19.6 });
  for (const dz of [-1, 0, 1]) k.part("jetty post", cyl(0.06, 0.06, 0.6, 4), 0x5a4028, { x: 6.4, y: 0.2, z: -19.6 + dz });
}

/** One windmill: a white tower, a dark cap and four sails crossed on a slant (a pinwheel, not an upright cross). */
function windmill(k: Kit, x: number, z: number, s: number): void {
  k.part("mill tower", cyl(0.62 * s, 0.95 * s, 3.4 * s, 10), 0xf2ece0, { x, y: 1.7 * s, z });
  k.part("mill door", box(0.42 * s, 0.7 * s, 0.05), 0x5a3a20, { x, y: 0.35 * s, z: z + 0.9 * s });
  k.part("mill window", box(0.26 * s, 0.3 * s, 0.05), 0xffd27a, { x, y: 1.9 * s, z: z + 0.75 * s }, { glow: true });
  k.part("mill cap", cone(0.8 * s, 0.9 * s, 10), 0x5a3a28, { x, y: 3.85 * s, z });
  const hubY = 3.5 * s;
  const hubZ = z + 0.85 * s;
  k.part("mill hub", cyl(0.14 * s, 0.14 * s, 0.3 * s, 8), 0x3a2a1a, { x, y: hubY, z: hubZ, rx: Math.PI / 2 });
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    const len = 1.9 * s;
    // Each sail sits on one side of its stock, so the four read as sails turning.
    const cx = x + Math.sin(a) * len * 0.55;
    const cy = hubY + Math.cos(a) * len * 0.55;
    k.part("mill stock", box(0.08 * s, len, 0.05), 0x5a3a28, { x: cx, y: cy, z: hubZ + 0.06, rz: -a });
    const off = 0.2 * s;
    k.part("mill sail", box(0.34 * s, len * 0.8, 0.03), i % 2 ? 0xf4ead8 : 0xe8dcc4, {
      x: cx + Math.cos(a) * off, y: cy - Math.sin(a) * off, z: hubZ + 0.08, rz: -a,
    });
  }
}

/** Windmill Gate: a farm gate between two windmills, a hedge and wheat fields, hay bales and a cart. */
function windmills(k: Kit): void {
  const L = k.look;
  const hedge = L.tree.leafA;
  // Wheat and pasture on low rounded hills across the back, a hedge in front of them.
  for (let i = 0; i < 9; i++) {
    const x = -12 + i * 3 + (i % 2) * 0.6;
    k.part("wheat", dome(1, 10, 3), [0xe4c060, 0x8fbf4a, 0xd8b04a, 0xb8c850][i % 4], { x, y: -0.1, z: KIT_BACK_Z - 0.5 - (i % 2) * 0.9, sx: 2.9, sy: 0.75 + (i % 3) * 0.3, sz: 1.0 });
  }
  for (let i = -6; i <= 6; i++) k.part("hedge", rock(1), i % 2 ? hedge : shade(hedge, 0.85), { x: i * 2, y: 0.35, z: KIT_BACK_Z + 0.2, sx: 1.2, sy: 0.55, sz: 0.5, ry: i });
  // The gate: two stone pillars with ball tops, a timber beam and two open gate leaves.
  for (const sx of [-1, 1]) {
    k.part("gate pillar", box(0.6, 2.0, 0.6), 0xb8ad98, { x: sx * 1.5, y: 0.98, z: -19.6 });
    k.part("pillar ball", ball(0.26, 8, 6), 0xd0c6b0, { x: sx * 1.5, y: 2.2, z: -19.6 });
    k.part("gate leaf", box(1.1, 0.9, 0.06), 0x8a5a2a, { x: sx * 1.75, y: 0.55, z: -19.0, ry: sx * 1.0 });
  }
  k.part("gate beam", box(3.6, 0.22, 0.3), 0x6a4426, { y: 1.95, z: -19.6 });
  windmill(k, -4.4, -20.2, 1.15);
  windmill(k, 4.6, -20.6, 1.0);
  // Hay bales and a farm cart.
  for (const [x, z] of [[-7.0, -18.2], [-6.4, -18.6], [7.2, -18.3]] as const) k.part("hay bale", cyl(0.45, 0.45, 0.7, 10), 0xe0be5a, { x, y: 0.4, z, rz: Math.PI / 2 });
  k.part("cart bed", box(1.3, 0.2, 0.8), 0x8a5a2a, { x: 2.8, y: 0.5, z: -18.0 });
  for (const sz of [-0.42, 0.42]) k.part("cart wheel", new THREE.TorusGeometry(0.3, 0.06, 4, 10), 0x5a3a20, { x: 2.8, y: 0.32, z: -18.0 + sz });
  k.part("cart sacks", ball(0.28, 6, 4), 0xe8dcc0, { x: 2.7, y: 0.75, z: -18.0, sx: 1.4, sy: 0.8 });
}

/** Lavender Fields: rows of lavender, a farmhouse, beehives and olive trees. */
function lavender(k: Kit): void {
  const L = k.look;
  // Rows of lavender running across the back, purple domes in lines.
  for (let row = 0; row < 3; row++) {
    const z = KIT_BACK_Z - 0.4 - row * 0.8;
    for (let i = 0; i < 6; i++) {
      k.part("lavender", dome(0.5, 6, 3), (i + row) % 2 ? 0x8a6ad0 : 0x7a5ac0, { x: -11.0 + i * 4.4 + (row % 2) * 1.4, y: 0.0, z, sx: 4.0, sy: 1.1, sz: 0.8 });
    }
  }
  // The farmhouse: limewash walls, a terracotta roof, a lit window.
  const fx = -4.6;
  const fz = -19.6;
  k.part("farmhouse", box(2.6, 1.5, 1.6), 0xf2ead8, { x: fx, y: 0.72, z: fz });
  gable(k, "farmhouse roof", 2.8, 1.8, 1.0, 0xb8603a, fx, 1.45, fz);
  k.part("farmhouse door", box(0.42, 0.8, 0.04), 0x6a4a8a, { x: fx - 0.5, y: 0.4, z: fz + 0.82 });
  k.part("farmhouse window", box(0.34, 0.34, 0.04), 0xffd27a, { x: fx + 0.6, y: 0.85, z: fz + 0.82 }, { glow: true });
  k.part("chimney", box(0.3, 0.7, 0.3), 0xd8c8b0, { x: fx + 0.8, y: 2.3, z: fz - 0.2 });
  // Beehives on a bench, right of the centre line.
  for (let i = 0; i < 3; i++) {
    const x = 3.0 + i * 0.9;
    for (let t = 0; t < 3; t++) k.part("hive box", box(0.62, 0.3, 0.55), t % 2 ? 0xf2d26a : 0xf6f0e0, { x, y: 0.15 + t * 0.3, z: -18.6 });
    k.part("hive roof", box(0.72, 0.08, 0.65), 0x8a6a4a, { x, y: 0.94, z: -18.6 });
  }
  // Olive trees and a cart of lavender bundles.
  for (const [x, z, s] of [[-8.4, -19.4, 1.1], [7.8, -20.0, 1.2], [1.8, -21.2, 0.9]] as const) roundTree(k, x, z, s, 0x6a5a48, L.tree.leafA, L.tree.leafB);
  k.part("cart bed", box(1.2, 0.18, 0.7), 0x8a5a2a, { x: -1.8, y: 0.45, z: -18.0 });
  for (const sz of [-0.38, 0.38]) k.part("cart wheel", new THREE.TorusGeometry(0.26, 0.05, 3, 8), 0x5a3a20, { x: -1.8, y: 0.28, z: -18.0 + sz });
  for (let i = 0; i < 4; i++) k.part("lavender bundle", cone(0.12, 0.6, 5), 0x8a6ad0, { x: -2.2 + i * 0.25, y: 0.75, z: -18.0, rz: Math.PI / 2 - 0.2 });
}

/** Firefly Marsh: reeds and cattails, fishing huts on stilts joined by a boardwalk, a willow and fireflies. */
function marsh(k: Kit): void {
  const L = k.look;
  const reed = 0x6a8a3a;
  // Reed beds across the back.
  for (let i = -12; i <= 12; i += 0.8) {
    const h = 0.9 + ((i * 7.3) % 0.6);
    k.part("reed", cone(0.08, h, 3), (i * 10) % 2 ? reed : shade(reed, 0.85), { x: i, y: h / 2, z: KIT_BACK_Z - 0.4 - ((i * 3.1) % 0.8) });
  }
  // Two fishing huts on stilts, a lamp in each window.
  for (const [x, z] of [[-4.2, -20.0], [4.6, -20.4]] as const) {
    for (const [dx, dz] of [[-0.7, -0.5], [0.7, -0.5], [-0.7, 0.5], [0.7, 0.5]] as const) k.part("stilt", cyl(0.07, 0.08, 1.2, 4), 0x4a3418, { x: x + dx, y: 0.6, z: z + dz });
    k.part("hut deck", box(2.0, 0.12, 1.6), 0x7a5a32, { x, y: 1.2, z });
    k.part("hut", box(1.5, 1.0, 1.1), 0x8a6a3e, { x, y: 1.76, z });
    gable(k, "hut roof", 1.7, 1.4, 0.8, 0x5a4a2a, x, 2.26, z);
    k.part("hut window", box(0.36, 0.3, 0.04), 0xffe08a, { x, y: 1.8, z: z + 0.57 }, { glow: true });
    k.light(x, 1.8, z + 1.0, 0xffe08a, 2.0);
    k.part("ladder", box(0.4, 1.2, 0.05), 0x5a4020, { x: x + 0.5, y: 0.6, z: z + 0.85, rx: -0.25 });
  }
  // The boardwalk zigzag between them, low over the water.
  for (let i = 0; i < 6; i++) k.part("boardwalk", box(1.5, 0.08, 0.6), 0x8a6a3e, { x: -2.6 + i * 1.05, y: 0.25, z: -18.6 - (i % 2) * 0.5, ry: (i % 2 ? 0.25 : -0.25) });
  // A willow at each side, cattails and lily pads at the front.
  for (const [x, z] of [[-8.6, -19.4], [8.8, -19.0]] as const) {
    k.part("willow trunk", cyl(0.2, 0.3, 2.2, 6), 0x5a4a2a, { x, y: 1.1, z });
    k.part("willow crown", dome(1.4, 8, 4), L.tree.leafB, { x, y: 2.0, z, sy: 0.8 });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      k.part("willow fronds", cone(0.35, 1.4, 4), L.tree.leafA, { x: x + Math.cos(a) * 1.0, y: 1.6, z: z + Math.sin(a) * 0.8, rx: Math.PI });
    }
  }
  for (const [x, z] of [[-1.8, -17.7], [-1.4, -17.9], [2.0, -17.8], [2.3, -18.0], [6.5, -17.6]] as const) {
    k.part("cattail stem", cyl(0.02, 0.02, 1.0, 3), 0x5a7a2a, { x, y: 0.5, z });
    k.part("cattail", cyl(0.06, 0.06, 0.26, 5), 0x6a4022, { x, y: 0.9, z });
  }
  for (const [x, z] of [[-3.6, -17.6], [0.4, -18.2], [3.8, -17.7]] as const) k.part("lily pad", cyl(0.3, 0.3, 0.03, 8), 0x3f8a3a, { x, y: 0.02, z });
  // Fireflies hanging over the reeds.
  for (const [x, y, z] of [[-6.2, 1.6, -18.6], [-2.2, 2.2, -19.4], [1.2, 1.4, -18.8], [3.0, 2.6, -19.6], [6.8, 1.8, -18.4], [-0.6, 2.9, -20.2]] as const) {
    k.part("firefly", ball(0.07, 5, 4), L.lanterns?.[1] ?? 0xfff176, { x, y, z }, { glow: true });
  }
}

/** Treehouse Woods: two great trees with treehouses, a rope bridge over a little waterfall, a tyre swing. */
function treehouses(k: Kit): void {
  const L = k.look;
  const bark = 0x6a4a2a;
  // The wood behind: a line of round crowns.
  for (let i = -6; i <= 6; i++) k.part("wood crown", rock(1), i % 2 ? L.tree.leafA : shade(L.tree.leafA, 0.82), { x: i * 2, y: 1.6, z: KIT_BACK_Z - 0.8, sx: 1.6, sy: 1.3, sz: 1.0, ry: i });
  // A little waterfall between mossy rocks, under the rope bridge.
  k.waterfall = { x: 0, y: 1.4, z: KIT_BACK_Z - 0.05 + k.zShift, w: 1.4, h: 2.8 };
  for (const sx of [-1, 1]) k.part("falls rock", rock(1), 0x5a6a4a, { x: sx * 1.2, y: 1.2, z: KIT_BACK_Z - 0.2, sx: 0.7, sy: 1.5, sz: 0.8, ry: sx });
  k.part("pool", cyl(1.3, 1.3, 0.06, 12), L.band.glint, { y: 0.0, z: -19.8, sz: 0.5 });
  // The two great trees, each with a treehouse on a deck.
  for (const sx of [-1, 1]) {
    const x = sx * 4.0;
    const z = -20.2;
    k.part("great trunk", cyl(0.4, 0.6, 5.2, 8), bark, { x, y: 2.5, z });
    k.part("great crown", rock(1), L.tree.leafB, { x, y: 5.6, z, sx: 2.2, sy: 1.4, sz: 1.6, ry: sx });
    k.part("great crown", rock(1), L.tree.leafA, { x: x - sx * 1.1, y: 5.0, z: z + 0.4, sx: 1.3, sy: 1.0, sz: 1.1, ry: 2 });
    k.part("deck", box(2.2, 0.14, 1.8), 0x9a6a3a, { x, y: 3.0, z: z + 0.2 });
    k.part("treehouse", box(1.5, 1.1, 1.2), sx < 0 ? 0xd8603a : 0x4a8ac8, { x, y: 3.62, z: z + 0.2 });
    gable(k, "treehouse roof", 1.7, 1.5, 0.8, 0x6a4426, x, 4.2, z + 0.2);
    k.part("treehouse window", box(0.36, 0.34, 0.04), 0xffe08a, { x, y: 3.66, z: z + 0.82 }, { glow: true });
    k.part("rope ladder", box(0.36, 3.0, 0.04), 0xc8a060, { x: x + sx * 0.6, y: 1.5, z: z + 1.1 });
    for (let r = 0; r < 6; r++) k.part("ladder rung", box(0.42, 0.05, 0.06), 0x8a5a2a, { x: x + sx * 0.6, y: 0.3 + r * 0.5, z: z + 1.12 });
  }
  // The rope bridge between the decks: planks in a gentle sag.
  const n = 9;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const x = -2.9 + t * 5.8;
    const y = 3.02 - 0.5 * 4 * t * (1 - t);
    k.part("bridge plank", box(0.56, 0.06, 0.8), 0xb08048, { x, y, z: -20.0 });
  }
  for (const dz of [-0.42, 0.42]) {
    for (let i = 0; i < 6; i++) {
      const t0 = i / 6;
      const t1 = (i + 1) / 6;
      const x0 = -2.9 + t0 * 5.8;
      const x1 = -2.9 + t1 * 5.8;
      const y0 = 3.6 - 0.45 * 4 * t0 * (1 - t0);
      const y1 = 3.6 - 0.45 * 4 * t1 * (1 - t1);
      k.part("bridge rope", cyl(0.02, 0.02, Math.hypot(x1 - x0, y1 - y0), 3), 0xd8b880, { x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: -20.0 + dz, rz: -Math.atan2(x1 - x0, y1 - y0) });
    }
  }
  // A tyre swing from a low bough, and mushrooms at the front.
  k.part("swing bough", box(2.0, 0.18, 0.18), bark, { x: 7.6, y: 2.6, z: -18.8 });
  for (const dx of [-0.2, 0.2]) k.part("swing rope", cyl(0.015, 0.015, 1.6, 3), 0xd8b880, { x: 7.8 + dx, y: 1.8, z: -18.8 });
  k.part("tyre", new THREE.TorusGeometry(0.34, 0.12, 5, 12), 0x2a2a2a, { x: 7.8, y: 0.9, z: -18.8 });
  for (const [x, z] of [[-2.6, -17.6], [-6.6, -17.9], [2.8, -17.8]] as const) {
    k.part("mushroom stem", cyl(0.06, 0.08, 0.22, 5), 0xf0e8d8, { x, y: 0.11, z });
    k.part("mushroom cap", dome(0.18, 6, 3), 0xd83a3a, { x, y: 0.2, z });
  }
}

/** Glass Kilns: two round brick kilns glowing at the mouth, chimneys, shelves of coloured glass. */
function kilns(k: Kit): void {
  const brick = 0x8a5a44;
  const glowC = 0xff8a3a;
  const Z = KIT_BACK_Z - 0.4;
  k.part("yard wall", box(26, 1.4, 0.8), 0x6a4a40, { y: 0.64, z: Z - 0.4 });
  for (const sx of [-1, 1]) {
    const x = sx * 3.6;
    // A round kiln: a drum under a dome, a glowing round mouth, a chimney behind.
    k.part("kiln drum", cyl(1.4, 1.5, 0.9, 10), brick, { x, y: 0.41, z: Z + 0.4 });
    k.part("kiln band", cyl(1.46, 1.46, 0.12, 10), 0x4a3a34, { x, y: 0.86, z: Z + 0.4 });
    k.part("kiln dome", dome(1.4, 10, 4), shade(brick, 0.9), { x, y: 0.86, z: Z + 0.4, sy: 0.7 });
    k.part("kiln mouth", cyl(0.4, 0.4, 0.06, 10), glowC, { x, y: 0.5, z: Z + 1.86, rx: Math.PI / 2 }, { glow: true });
    k.part("kiln arch", new THREE.TorusGeometry(0.46, 0.08, 3, 10), 0x4a2a1a, { x, y: 0.5, z: Z + 1.88 });
    k.light(x, 0.6, Z + 2.4, glowC, 2.6);
    k.part("chimney", cyl(0.35, 0.45, 3.6, 8), shade(brick, 0.75), { x: x + sx * 1.6, y: 1.8, z: Z - 0.2 });
    k.part("chimney glow", cyl(0.3, 0.3, 0.06, 8), glowC, { x: x + sx * 1.6, y: 3.63, z: Z - 0.2 }, { glow: true });
  }
  // Shelves of glass: bottles, jars and bowls in clear bright colours.
  const glass = [0x3b8fe0, 0x3fc07a, 0xf2a83a, 0xe055a0, 0x59d6c8, 0xb070e0];
  for (const sx of [-1, 1]) {
    const x0 = sx * 7.0;
    for (let shelf = 0; shelf < 2; shelf++) {
      const y = 0.5 + shelf * 0.6;
      k.part("shelf", box(2.4, 0.08, 0.5), 0x6a4426, { x: x0, y, z: -19.0 });
      for (let i = 0; i < 4; i++) {
        const c = glass[(i + shelf * 2 + (sx > 0 ? 1 : 0)) % glass.length];
        const bx = x0 - 0.9 + i * 0.6;
        if ((i + shelf) % 2) k.part("glass bottle", cyl(0.1, 0.14, 0.34, 6), c, { x: bx, y: y + 0.21, z: -19.0 });
        else k.part("glass bowl", cyl(0.17, 0.1, 0.16, 6), c, { x: bx, y: y + 0.12, z: -19.0 });
      }
    }
    for (const dx of [-1.15, 1.15]) k.part("shelf post", box(0.08, 1.3, 0.08), 0x5a3a20, { x: x0 + dx, y: 0.65, z: -19.0 });
  }
  // A great glass marble on a stand, sacks of sand, a rack of blowpipes.
  k.part("marble stand", cyl(0.3, 0.4, 0.5, 8), 0x4a3a34, { x: -1.2, y: 0.25, z: -18.0 });
  k.part("great marble", ball(0.42, 8, 6), 0x59d6c8, { x: -1.2, y: 0.9, z: -18.0 });
  for (const [x, z] of [[1.4, -17.8], [1.9, -18.1], [1.6, -18.5]] as const) k.part("sand sack", ball(0.3, 6, 4), 0xd8c8a0, { x, y: 0.22, z, sy: 0.8 });
  for (let i = 0; i < 4; i++) k.part("blowpipe", cyl(0.02, 0.02, 1.4, 3), 0x8a8a90, { x: 0.2 + i * 0.12, y: 0.7, z: -19.4, rz: 0.3 });
}

/** One penguin: a black body, a white front and an orange beak. */
function penguin(k: Kit, x: number, z: number, s: number, turn = 0): void {
  k.part("penguin", ball(0.3 * s, 6, 4), 0x1e2430, { x, y: 0.36 * s, z, sy: 1.35 });
  k.part("penguin front", ball(0.24 * s, 6, 4), 0xf8fbff, { x: x + Math.sin(turn) * 0.1 * s, y: 0.32 * s, z: z + Math.cos(turn) * 0.1 * s, sy: 1.3, sz: 0.7 });
  k.part("penguin head", ball(0.2 * s, 6, 4), 0x1e2430, { x, y: 0.82 * s, z });
  k.part("penguin beak", cone(0.06 * s, 0.16 * s, 4), 0xf2a020, { x: x + Math.sin(turn) * 0.22 * s, y: 0.8 * s, z: z + Math.cos(turn) * 0.22 * s, rx: Math.PI / 2, ry: turn });
}

/** Penguin Bay: icebergs, two igloos, penguins on the floes and a fishing hole. */
function penguins(k: Kit): void {
  const iceA = 0xeef8ff;
  const iceB = 0xb8dcf2;
  for (let i = 0; i < 7; i++) {
    const x = -12 + i * 4;
    k.part("iceberg", rock(1), i % 2 ? iceA : iceB, { x, y: 0.5, z: KIT_BACK_Z - 0.8 - (i % 2) * 0.5, sx: 2.3, sy: 1.2 + ((i * 5) % 4) * 0.35, sz: 1.4, ry: i * 1.3 });
  }
  // Two igloos: a dome of snow blocks and a round doorway tunnel.
  for (const [x, z, s] of [[-3.8, -20.0, 1.2], [5.2, -20.4, 1.0]] as const) {
    k.part("igloo", dome(1.2 * s, 10, 4), 0xf4faff, { x, y: 0, z });
    k.part("igloo tunnel", cyl(0.45 * s, 0.45 * s, 0.9 * s, 10), 0xf4faff, { x, y: 0.2 * s, z: z + 1.2 * s, rx: Math.PI / 2 });
    k.part("igloo door", cyl(0.32 * s, 0.32 * s, 0.04, 10), 0x2a4a6a, { x, y: 0.25 * s, z: z + 1.66 * s, rx: Math.PI / 2 });
  }
  // Floes with penguins: a family by each igloo, a few watching the court.
  k.part("floe", cyl(1.6, 1.7, 0.16, 10), 0xe8f4fc, { x: 1.2, y: 0.02, z: -18.6, sz: 0.6 });
  k.part("floe", cyl(1.3, 1.4, 0.16, 10), 0xe8f4fc, { x: -7.2, y: 0.02, z: -18.4, sz: 0.6 });
  for (const [x, z, s, t] of [[0.6, -18.5, 1.0, 0.2], [1.3, -18.8, 0.85, -0.3], [1.9, -18.4, 0.6, 0.1], [-7.4, -18.3, 1.0, 0.4], [-6.8, -18.6, 0.7, -0.2], [-2.0, -18.9, 0.9, 0.3]] as const) {
    penguin(k, x, z, s, t);
  }
  // A fishing hole with a fish beside it.
  k.part("fishing hole", cyl(0.42, 0.42, 0.03, 10), 0x1a3a5a, { x: 3.6, y: 0.02, z: -17.8 });
  k.part("fish", ball(0.12, 6, 4), 0x8aa0b8, { x: 4.2, y: 0.08, z: -17.7, sx: 2.0, sy: 0.6 });
  k.part("fish tail", cone(0.1, 0.16, 3), 0x8aa0b8, { x: 4.5, y: 0.08, z: -17.7, rz: Math.PI / 2, sz: 0.3 });
}

/** Marble Run: two tall toy marble runs, zigzag ramps on posts, glass marbles, stacked blocks. */
function marbles(k: Kit): void {
  const L = k.look;
  const toys = [0xe0455a, 0x3b6fe0, 0xf2c14e, 0x59c8a0, 0xb070e0];
  const pink = L.neon?.enemy ?? 0xff4fd8;
  const cyan = 0x59d6ff;
  // A low toy shelf along the back, building blocks stacked on it.
  k.part("toy shelf", box(26, 1.0, 1.0), 0x3a3560, { y: 0.44, z: KIT_BACK_Z - 0.6 });
  for (let i = -4; i <= 4; i++) {
    const h = 0.6 + ((i * 7 + 13) % 5) * 0.2;
    k.part("block", box(1.1, h, 0.9), toys[(i + 7) % toys.length], { x: i * 2.8, y: 0.94 + h / 2, z: KIT_BACK_Z - 0.6, ry: i * 0.3 });
  }
  // The two runs: a post, ramps zigzagging down it, a funnel on top.
  for (const sx of [-1, 1]) {
    const x = sx * 4.2;
    const z = -20.0;
    k.part("run post", box(0.3, 5.2, 0.3), 0xf2ece0, { x, y: 2.56, z });
    for (let r = 0; r < 5; r++) {
      const y = 0.7 + r * 0.95;
      const dir = r % 2 ? 1 : -1;
      k.part("run ramp", box(2.2, 0.08, 0.36), toys[(r + (sx > 0 ? 2 : 0)) % toys.length], { x: x + dir * 0.9, y, z: z + 0.3, rz: dir * 0.22 });
      k.part("ramp rail", box(2.2, 0.05, 0.05), r % 2 ? pink : cyan, { x: x + dir * 0.9, y: y + 0.1, z: z + 0.5, rz: dir * 0.22 }, { glow: true });
      k.part("run marble", ball(0.14, 6, 4), toys[(r + 3) % toys.length], { x: x + dir * (0.3 + r * 0.25), y: y + 0.2, z: z + 0.3 });
    }
    k.part("run funnel", cone(0.7, 0.8, 10), sx < 0 ? 0xf2c14e : 0x59c8a0, { x, y: 5.6, z, rx: Math.PI });
    k.part("funnel rim", new THREE.TorusGeometry(0.7, 0.05, 3, 10), sx < 0 ? pink : cyan, { x, y: 6.0, z, rx: Math.PI / 2 }, { glow: true });
    k.light(x, 3, z + 0.8, sx < 0 ? pink : cyan, 2.0);
  }
  // A heap of big glass marbles and a spinning top resting on its side, at the front.
  for (const [x, z, c] of [[-1.8, -17.8, 0], [-1.3, -18.1, 1], [-1.6, -18.4, 2], [1.8, -17.9, 3], [2.2, -18.3, 4]] as const) {
    k.part("marble", ball(0.24, 8, 6), toys[c], { x, y: 0.24, z });
  }
  k.part("top", cone(0.4, 0.6, 10), 0xe0455a, { x: 6.2, y: 0.3, z: -18.0, rz: 1.2 });
  k.part("top stem", cyl(0.05, 0.05, 0.4, 5), 0xf2ece0, { x: 5.9, y: 0.4, z: -18.0, rz: 1.2 });
}

/** One snowman: three snowballs, coal eyes, a carrot nose, a scarf and twig arms. */
function snowman(k: Kit, x: number, z: number, s: number, scarf: number): void {
  k.part("snowball", ball(0.45 * s, 8, 5), 0xf8fcff, { x, y: 0.42 * s, z });
  k.part("snowball", ball(0.33 * s, 8, 5), 0xf8fcff, { x, y: 1.05 * s, z });
  k.part("snowball", ball(0.24 * s, 8, 5), 0xf8fcff, { x, y: 1.52 * s, z });
  k.part("carrot", cone(0.05 * s, 0.26 * s, 5), 0xf28c28, { x, y: 1.52 * s, z: z + 0.32 * s, rx: Math.PI / 2 });
  for (const e of [-1, 1]) k.part("coal eye", ball(0.035 * s, 4, 3), 0x1a1a1a, { x: x + e * 0.08 * s, y: 1.6 * s, z: z + 0.21 * s });
  k.part("scarf", cyl(0.27 * s, 0.27 * s, 0.1 * s, 10), scarf, { x, y: 1.3 * s, z });
  k.part("scarf end", box(0.1 * s, 0.32 * s, 0.04), scarf, { x: x + 0.14 * s, y: 1.15 * s, z: z + 0.25 * s });
  for (const e of [-1, 1]) k.part("twig arm", cyl(0.02, 0.02, 0.6 * s, 3), 0x5a3a20, { x: x + e * 0.5 * s, y: 1.15 * s, z, rz: -e * 1.0 });
}

/** Sledge Hill: a snowy hill with a sledge run, log cabins with lit windows, snowy pines, snowmen and sledges. */
function sledging(k: Kit): void {
  const L = k.look;
  // The hill: two big snowy mounds, a sledge run down the left one.
  k.part("snow hill", dome(1, 12, 4), 0xf4f8fc, { x: -5.0, y: -0.1, z: KIT_BACK_Z - 1.0, sx: 6.0, sy: 3.2, sz: 2.6 });
  k.part("snow hill", dome(1, 12, 4), 0xe8f0f8, { x: 6.0, y: -0.1, z: KIT_BACK_Z - 1.4, sx: 5.0, sy: 2.6, sz: 2.4 });
  k.part("sledge run", box(0.8, 0.04, 5.2), 0xc8dcee, { x: -3.6, y: 1.5, z: KIT_BACK_Z - 0.4, rx: 0.62, ry: 0.35 });
  // Log cabins, snow on the roofs and lamps in the windows.
  for (const [x, z, s] of [[-7.2, -19.2, 1.0], [3.6, -19.8, 1.1]] as const) {
    k.part("cabin", box(1.9 * s, 1.2 * s, 1.4 * s), 0x8a5a32, { x, y: 0.58 * s, z });
    gable(k, "cabin roof", 2.2 * s, 1.7 * s, 1.0 * s, 0xf8fcff, x, 1.2 * s, z);
    k.part("cabin window", box(0.4 * s, 0.34 * s, 0.04), 0xffd27a, { x: x - 0.4 * s, y: 0.7 * s, z: z + 0.73 * s }, { glow: true });
    k.part("cabin door", box(0.4 * s, 0.7 * s, 0.04), 0x4a2a14, { x: x + 0.45 * s, y: 0.35 * s, z: z + 0.73 * s });
    k.light(x, 0.8, z + 1.2, 0xffd27a, 2.0);
  }
  for (const [x, z, s] of [[-9.8, -18.8, 1.1], [-1.2, -21.2, 1.2], [1.4, -20.8, 0.9], [7.6, -18.9, 1.15], [9.8, -20.0, 1.3]] as const) {
    snowPine(k, x, z, s, L.tree.trunk, L.tree.leafA, L.tree.leafB);
  }
  snowman(k, -2.8, -18.2, 1.0, 0xd83a3a);
  snowman(k, 6.0, -18.0, 0.8, 0x3b6fe0);
  // Sledges at the foot of the run.
  for (const [x, z, ry] of [[-1.2, -17.8, 0.3], [1.6, -18.2, -0.5]] as const) {
    for (const e of [-0.22, 0.22]) k.part("sledge runner", box(1.1, 0.06, 0.06), 0x8a2a2a, { x: x + Math.sin(ry) * e, y: 0.05, z: z + Math.cos(ry) * e, ry });
    k.part("sledge seat", box(0.9, 0.06, 0.5), 0xb8844a, { x, y: 0.2, z, ry });
  }
}

/** Kite Festival: striped festival tents, a stage with flags, and kites of every kind flying high on their lines. */
function festival(k: Kit): void {
  const colors = [0xe0455a, 0x3b6fe0, 0xf2c14e, 0x59b85a, 0xb070e0, 0xf28c28];
  // A row of festival tents across the back, each its own stripe.
  for (let i = 0; i < 7; i++) {
    const x = -11 + i * 3.6;
    const c = colors[i % colors.length];
    k.part("tent wall", cyl(1.0, 1.1, 1.1, 8), 0xf6f0e2, { x, y: 0.5, z: KIT_BACK_Z - 0.5 });
    k.part("tent roof", cone(1.35, 1.2, 8), c, { x, y: 1.65, z: KIT_BACK_Z - 0.5 });
    k.part("tent flag", box(0.36, 0.22, 0.03), colors[(i + 2) % colors.length], { x: x + 0.2, y: 2.5, z: KIT_BACK_Z - 0.5 });
    k.part("tent pole", cyl(0.02, 0.02, 0.5, 3), 0x5a3a20, { x, y: 2.45, z: KIT_BACK_Z - 0.5 });
  }
  // The judges' stage, left of the centre line: steps, a canopy and the prize kite.
  k.part("stage", box(3.0, 0.5, 1.6), 0x8a5a2a, { x: -3.8, y: 0.24, z: -19.4 });
  k.part("stage step", box(1.4, 0.24, 0.5), 0x9a6a3a, { x: -3.8, y: 0.12, z: -18.4 });
  for (const sx of [-1, 1]) k.part("canopy pole", cyl(0.05, 0.05, 2.2, 4), 0xf2ece0, { x: -3.8 + sx * 1.3, y: 1.6, z: -19.4 });
  for (let i = 0; i < 6; i++) k.part("canopy stripe", box(0.46, 0.08, 1.7), i % 2 ? 0xf6f0e2 : 0xe0455a, { x: -5.0 + i * 0.47, y: 2.72, z: -19.4, rx: 0.2 });
  diamondKite(k, -3.8, 1.6, -19.6, 1.0, 0xf2c14e, 0xe0455a);
  // Kites flying high over the festival, on lines down to the meadow.
  const fliers: Array<[number, number, number, number, number, number]> = [
    // [anchor x, anchor z, kite x, kite y, kite z, colour index]
    [1.8, -18.4, 3.2, 7.4, -21.6, 0],
    [-1.6, -18.2, -1.4, 8.6, -22.0, 1],
    [6.2, -18.6, 7.6, 6.6, -21.4, 2],
    [-7.4, -18.4, -8.2, 7.0, -21.6, 3],
    [9.4, -18.8, 10.8, 8.0, -22.2, 4],
  ];
  fliers.forEach(([ax, az, x, y, z, c], i) => {
    if (i % 2) boxKite(k, x, y, z, 1.2, colors[c], 0.3 * (i - 2));
    else diamondKite(k, x, y, z, 1.3, colors[c], colors[(c + 2) % colors.length], 0.2 * (i - 2));
    kiteString(k, ax, az, x, y - 0.6, z);
  });
  // Tall flag poles at the meadow's corners, in the far king's colours.
  for (const x of [-10.6, 10.6]) {
    k.part("flag pole", cyl(0.06, 0.07, 3.6, 5), 0xf2ece0, { x, y: 1.8, z: -18.2 });
    k.part("flag", box(0.8, 0.5, 0.04), TEAM, { x: x - Math.sign(x) * 0.42, y: 3.3, z: -18.2 }, { team: true });
  }
}

function ice(k: Kit): void {
  const L = k.look;
  const iceA = 0xe6f4ff;
  const iceB = 0x9fd0f0;
  for (let i = 0; i < 9; i++) {
    const x = -12 + i * 3;
    k.part("ice cliff", rock(1), i % 2 ? iceA : iceB, { x, y: 0.6, z: KIT_BACK_Z - 0.6 - (i % 2) * 0.5, sx: 2.0, sy: 1.6 + ((i * 5) % 4) * 0.4, sz: 1.6, ry: i * 1.3 });
  }
  for (const sx of [-1, 1]) {
    k.part("ice spire", gem(1), iceA, { x: sx * 2.2, y: 2.2, z: -20.5, sx: 0.9, sy: 3.4, sz: 0.9 });
    k.part("ice glint", gem(0.32), 0xbfe8ff, { x: sx * 2.2, y: 2.4, z: -19.7 }, { glow: true });
  }
  for (const [x, z, r] of [[-3.5, -17.6, 0.3], [4.4, -17.9, -0.4], [-6.8, -18.4, 1.0], [7.6, -18.2, 0.6], [0.4, -18.6, 0.2]] as const) {
    k.part("ice shard", gem(1), iceB, { x, y: 0.6, z, sx: 0.45, sy: 1.5, sz: 0.45, rz: r * 0.3, ry: r });
  }
  // Snowy pines.
  const pines: Array<[number, number, number]> = [
    [-9.6, -18.6, 1.15], [-7.6, -19.6, 1.0], [-5.0, -18.9, 0.9], [-10.6, -20.2, 1.3],
    [5.2, -19.0, 0.95], [7.9, -18.5, 1.1], [9.9, -19.8, 1.25], [10.8, -18.0, 0.85],
  ];
  for (const [x, z, s] of pines) {
    k.part("pine trunk", cyl(0.14, 0.18, 0.6, 5), L.tree.trunk, { x, y: 0.25 * s, z, s });
    for (let i = 0; i < 3; i++) {
      k.part("pine", cone(0.75 - i * 0.17, 0.85, 5), i % 2 ? L.tree.leafA : L.tree.leafB, { x, y: (0.75 + i * 0.5) * s, z, s });
    }
    k.part("pine snow", cone(0.3, 0.4, 5), 0xf8fcff, { x, y: 2.0 * s, z, s });
  }
}

function forge(k: Kit): void {
  const L = k.look;
  // The phone's far band sits right under the HUD chips: no near-black
  // slab there (the forge wall was 0x342626), so a dark set lifts its stone.
  const wall = shade(L.standWall, 0.9);
  const stone = (wall >> 16) < 0x58 ? 0x6a5654 : wall;
  const metal = 0x5a5660;
  const lava = L.band.kind === "lava" ? L.torch : 0xff7a36;
  const Z = KIT_BACK_Z - 0.5;
  k.part("forge wall", box(26, 1.6, 1), stone, { y: 0.74, z: Z });
  for (let i = -3; i <= 3; i++) k.part("buttress", box(0.8, 2.1, 1.4), shade(stone, 0.8), { x: i * 3.8, y: 0.99, z: Z + 0.1 });
  // The furnace: a glowing mouth under a pyramid hood, kept low behind the clock.
  k.part("furnace", box(3.6, 2.0, 1.8), shade(stone, 0.8), { y: 0.94, z: Z + 0.7 });
  k.part("furnace mouth", box(1.6, 0.9, 0.1), lava, { y: 0.7, z: Z + 1.64 }, { glow: true });
  k.part("furnace hood", cone(2.1, 1.0, 4), metal, { y: 2.42, z: Z + 0.7, ry: Math.PI / 4 });
  k.light(0, 0.9, Z + 2.0, lava, 3.0);
  for (const sx of [-1, 1]) {
    const x = sx * 3.4;
    k.part("chimney", cyl(0.55, 0.72, 5.4), shade(stone, 0.7), { x, y: 2.64, z: Z - 0.2 });
    k.part("chimney rim", cyl(0.72, 0.72, 0.3), metal, { x, y: 5.4, z: Z - 0.2 });
    k.part("chimney fire", cyl(0.5, 0.5, 0.06), lava, { x, y: 5.57, z: Z - 0.2 }, { glow: true });
    k.part("brazier", cyl(0.26, 0.15, 0.8, 6), metal, { x: sx * 8.8, y: 0.34, z: -19.0 });
    k.part("brazier fire", cone(0.22, 0.5, 6), lava, { x: sx * 8.8, y: 0.98, z: -19.0 }, { glow: true });
    k.light(sx * 8.8, 1.0, -19.0, lava, 2.6);
  }
  // Anvils, ingots and barrels in the yard.
  for (const [x, z, r] of [[-6.4, -18.0, 0.3], [5.8, -17.9, -0.2], [8.2, -18.6, 0.5]] as const) {
    k.part("anvil foot", box(0.4, 0.5, 0.35), metal, { x, y: 0.19, z, ry: r });
    k.part("anvil", box(0.9, 0.22, 0.4), shade(metal, 0.8), { x, y: 0.55, z, ry: r });
    k.part("anvil horn", cone(0.13, 0.42, 4), shade(metal, 0.8), { x: x + Math.cos(r) * 0.62, y: 0.55, z: z - Math.sin(r) * 0.62, rz: -Math.PI / 2, ry: r });
  }
  for (let i = 0; i < 6; i++) {
    k.part("ingot", box(0.5, 0.16, 0.24), i % 2 ? 0xd88a3a : 0xc0c4cc, { x: -3.6 + (i % 3) * 0.55, y: 0.02 + Math.floor(i / 3) * 0.17, z: -17.7 });
  }
  for (const [x, z] of [[2.8, -18.2], [3.5, -18.6], [-9.0, -18.4]] as const) {
    k.part("barrel", cyl(0.32, 0.3, 0.8), 0x6a4a2a, { x, y: 0.34, z });
  }
}

/**
 * The Golden Age palace gate (the BackdropKind keeps its old id "minaret"):
 * an arcade wall with a lantern in every arch, a great gate under a gold
 * horseshoe, two domes either side of it and two wind towers.
 */
function minaret(k: Kit): void {
  const L = k.look;
  const plaster = 0xe8dcc0;
  const sand = L.tower.plinth;
  const domeC = L.islamic?.domeKing ?? 0x1aa3a0;
  const lantern = L.lanterns?.[0] ?? 0xffc46b;
  const Z = KIT_BACK_Z - 0.5;
  k.part("arcade wall", box(26, 2.3, 1), plaster, { y: 1.09, z: Z });
  for (let i = -5; i <= 5; i++) {
    if (i === 0) continue;
    k.part("merlon", box(0.55, 0.45, 1), sand, { x: i * 2.2, y: 2.46, z: Z });
  }
  // Horseshoe arcade with a lantern in every arch.
  for (const x of [-9, -6, -3, 3, 6, 9]) {
    k.part("arch recess", box(1.4, 1.4, 0.06), shade(sand, 0.45), { x, y: 0.66, z: Z + 0.52 });
    k.part("arch head", archHead(0.7, 0.06), shade(sand, 0.45), { x, y: 1.36, z: Z + 0.52 });
    k.part("keystone", box(0.22, 0.22, 0.08), GOLD, { x, y: 2.1, z: Z + 0.54 });
    k.part("lantern", gem(0.17), lantern, { x, y: 1.2, z: Z + 0.62, sy: 1.3 }, { glow: true });
    k.light(x, 1.2, Z + 0.8, lantern, 1.9);
  }
  // The great gate under a gold horseshoe.
  k.part("gate recess", box(2.6, 2.0, 0.08), shade(sand, 0.4), { y: 0.96, z: Z + 0.53 });
  k.part("gate head", archHead(1.3, 0.08, 10), shade(sand, 0.4), { y: 1.96, z: Z + 0.53 });
  k.part("gate rim", arc(1.42, 0.1, 3, 10), GOLD, { y: 1.96, z: Z + 0.6 });
  // Two domes either side of the gate (the one great dome sat centred,
  // straight behind the phone HUD's clock chip, and was cut by it).
  for (const sx of [-1, 1]) {
    k.part("drum", cyl(1.0, 1.0, 0.5, 10), plaster, { x: sx * 3.2, y: 2.45, z: Z - 0.6 });
    k.part("great dome", dome(1.05), domeC, { x: sx * 3.2, y: 2.7, z: Z - 0.6, sy: 1.15 });
    k.part("dome finial", cone(0.08, 0.36, 6), GOLD, { x: sx * 3.2, y: 4.05, z: Z - 0.6 });
  }
  // Two wind towers (the Gulf's barjeel, which catch the breeze for the
  // rooms below): a square shaft, a head with tall dark vents on every
  // face, crossed timber poles and corner posts. They stand where two
  // minarets stood; the owner's rule is no tower of worship anywhere (S06).
  for (const sx of [-1, 1]) {
    const x = sx * 5.6;
    const z = Z - 0.4;
    k.part("wind tower base", box(1.4, 1.0, 1.4), sand, { x, y: 0.44, z });
    k.part("wind tower", box(1.05, 4.2, 1.05), plaster, { x, y: 3.0, z });
    k.part("wind tower head", box(1.3, 1.4, 1.3), shade(plaster, 1.04), { x, y: 5.75, z });
    // Four vents on the face the camera sees, two on each side (the back is never seen).
    for (const [dx, dz, ry, vents] of [[0, 0.66, 0, [-0.38, -0.13, 0.13, 0.38]], [0.66, 0, Math.PI / 2, [-0.25, 0.25]], [-0.66, 0, Math.PI / 2, [-0.25, 0.25]]] as const) {
      for (const o of vents) {
        const ox = ry ? 0 : o;
        const oz = ry ? o : 0;
        k.part("wind tower vent", box(0.14, 1.05, 0.05), shade(sand, 0.4), { x: x + dx + ox, y: 5.7, z: z + dz + oz, ry });
      }
    }
    k.part("wind tower cap", box(1.42, 0.12, 1.42), sand, { x, y: 6.5, z });
    for (const cx of [-0.62, 0.62]) for (const cz of [-0.62, 0.62]) k.part("wind tower post", box(0.16, 0.32, 0.16), plaster, { x: x + cx, y: 6.7, z: z + cz });
    for (const ry of [0, Math.PI / 2]) k.part("wind tower pole", box(1.7, 0.07, 0.07), 0x6e4a28, { x, y: 4.95, z, ry });
    k.part("wind tower band", box(1.08, 0.12, 1.08), domeC, { x, y: 4.9, z });
  }
}

/** The forecourt behind the far king in the Golden Age: laid slabs from the gate to the court, a clipped tree in a pot at each side. */
function forecourt(k: Kit): void {
  const L = k.look;
  const slab = new THREE.Color(L.islamic?.town.plaster ?? "#b7a17c").getHex();
  for (let row = 0; row < 4; row++) {
    for (let i = 0; i < 6; i++) {
      const tone = 0.86 + (((i * 7 + row * 5) % 4) / 3) * 0.24;
      k.part("paving", box(1.44, 0.05, 0.86), shade(slab, tone), { x: -3.75 + i * 1.5 + (row % 2 ? 0.2 : -0.2), y: 0.0, z: -17.5 - row * 0.92 });
    }
  }
  for (const sx of [-1, 1]) {
    k.part("tree pot", cyl(0.34, 0.26, 0.5, 8), shade(slab, 0.72), { x: sx * 3.9, y: 0.24, z: -18.4 });
    k.part("pot tree", ball(0.55, 8, 6), L.tree.leafA, { x: sx * 3.9, y: 0.95, z: -18.4 });
    k.part("pot tree", ball(0.36, 7, 5), L.tree.leafB, { x: sx * 3.9 - 0.1, y: 1.4, z: -18.35 });
  }
}

function palm(k: Kit, x: number, z: number, s: number): void {
  const L = k.look;
  k.part("palm trunk", cyl(0.13, 0.2, 2.8, 5), L.tree.trunk, { x, y: 1.34 * s, z, s, rz: 0.06 });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    k.part("frond", cone(0.22, 1.4, 4), i % 2 ? L.tree.leafA : L.tree.leafB, {
      x: x + Math.cos(a) * 0.55 * s, y: 2.75 * s, z: z + Math.sin(a) * 0.55 * s, s,
      rx: Math.PI / 2 - 0.55, ry: -a + Math.PI / 2,
    });
  }
}

function oasis(k: Kit): void {
  const L = k.look;
  const adobe = 0xd8b888;
  const Z = KIT_BACK_Z - 0.4;
  k.part("adobe wall", box(26, 1.4, 0.9), adobe, { y: 0.64, z: Z });
  for (let i = -4; i <= 4; i++) k.part("merlon", box(0.7, 0.4, 0.9), shade(adobe, 0.9), { x: i * 2.8, y: 1.5, z: Z });
  k.part("pool", cyl(2.4, 2.4, 0.08, 14), L.band.glint, { y: 0.0, z: -18.9, sz: 0.5 });
  k.part("pool rim", new THREE.TorusGeometry(2.4, 0.13, 3, 14), 0xc9b48a, { y: 0.02, z: -18.9, rx: Math.PI / 2, sy: 0.5 });
  for (const [x, z, s] of [[-7.8, -19.6, 1.15], [-4.4, -18.4, 0.95], [-2.6, -20.2, 1.25], [3.0, -20.0, 1.1], [4.8, -18.2, 0.9], [8.4, -19.4, 1.2]] as const) {
    palm(k, x, z, s);
  }
  for (const [x, z] of [[-1.9, -18.3], [-1.4, -18.2], [1.6, -18.4], [2.1, -18.3]] as const) {
    k.part("reed", cone(0.06, 0.7, 3), 0x5a8a3a, { x, y: 0.3, z });
  }
  k.part("tent", cone(1.3, 1.3, 6), 0xc8503a, { x: 10.2, y: 1.2, z: -18.6 });
  k.part("tent wall", cyl(1.0, 1.1, 0.7, 6), 0xf0e0c0, { x: 10.2, y: 0.3, z: -18.6 });
  for (const sx of [-1, 1]) {
    k.part("lantern post", box(0.12, 1.4, 0.12), 0x6e4a28, { x: sx * 2.9, y: 0.64, z: -17.6 });
    k.part("lantern", gem(0.18), L.lanterns?.[0] ?? 0xffe08a, { x: sx * 2.9, y: 1.45, z: -17.6, sy: 1.3 }, { glow: true });
    k.light(sx * 2.9, 1.45, -17.6, L.lanterns?.[0] ?? 0xffe08a, 2.0);
  }
}

function dunes(k: Kit): void {
  const L = k.look;
  const sand = L.drift;
  for (let i = 0; i < 5; i++) {
    k.part("dune", dome(1, 12, 4), i % 2 ? sand : shade(sand, 0.92), { x: -11 + i * 5.5, y: -0.06, z: KIT_BACK_Z - 0.5 - (i % 2) * 0.6, sx: 3.6, sy: 1.8 + (i % 3) * 0.6, sz: 1.8 });
  }
  for (const x of [-3.4, 7.6]) k.part("dune", dome(1, 12, 4), shade(sand, 1.06), { x, y: -0.06, z: -19.0, sx: 2.6, sy: 0.9, sz: 1.3 });
  // A small kasbah.
  const mud = 0xc89058;
  k.part("kasbah", box(2.6, 2.2, 1.8), mud, { x: -6, y: 1.04, z: -20.4 });
  for (const [dx, dz] of [[-1.3, -0.9], [1.3, -0.9], [-1.3, 0.9], [1.3, 0.9]] as const) {
    k.part("kasbah tower", box(0.6, 2.9, 0.6), shade(mud, 0.9), { x: -6 + dx, y: 1.39, z: -20.4 + dz });
  }
  for (let i = 0; i < 5; i++) k.part("crenel", box(0.32, 0.3, 0.3), shade(mud, 0.85), { x: -6.9 + i * 0.45, y: 2.3, z: -19.5 });
  k.part("kasbah door", box(0.6, 0.9, 0.05), DARK, { x: -6, y: 0.4, z: -19.48 });
  k.part("kasbah window", box(0.3, 0.3, 0.05), L.lanterns?.[0] ?? 0xffb050, { x: -6, y: 1.5, z: -19.48 }, { glow: true });
  palm(k, -2.0, -19.8, 1.1);
  palm(k, 3.4, -20.2, 1.25);
  k.part("tent", cone(1.3, 1.4, 6), 0xb85c38, { x: 6.2, y: 1.25, z: -18.8 });
  k.part("tent wall", cyl(1.0, 1.1, 0.7, 6), 0xf0e0c0, { x: 6.2, y: 0.3, z: -18.8 });
  for (const sx of [-1, 1]) {
    k.part("brazier", cyl(0.24, 0.14, 0.8, 6), 0x5a4030, { x: sx * 9.2, y: 0.34, z: -18.0 });
    k.part("brazier fire", cone(0.2, 0.45, 6), 0xffa040, { x: sx * 9.2, y: 0.96, z: -18.0 }, { glow: true });
    k.light(sx * 9.2, 1.0, -18.0, 0xffa040, 2.4);
  }
}

function alhambra(k: Kit): void {
  const L = k.look;
  const stucco = 0xe2b896;
  const red = 0xa8323a;
  const teal = L.islamic?.dome ?? 0x1aa3a0;
  const Z = KIT_BACK_Z - 0.5;
  k.part("palace wall", box(26, 2.2, 1), stucco, { y: 1.04, z: Z });
  k.part("tile dado", box(26, 0.5, 0.06), teal, { y: 0.2, z: Z + 0.53 });
  // An arcade of slender columns under muqarnas arches.
  const cols = [-10.5, -7.5, -4.5, -1.5, 1.5, 4.5, 7.5, 10.5];
  for (const x of cols) {
    k.part("column", cyl(0.12, 0.12, 1.9, 6), 0xfaf0e4, { x, y: 0.89, z: Z + 1.3 });
    k.part("capital", box(0.34, 0.16, 0.34), GOLD, { x, y: 1.9, z: Z + 1.3 });
  }
  for (let i = 0; i + 1 < cols.length; i++) {
    const x = (cols[i] + cols[i + 1]) / 2;
    k.part("arch", arc(1.32, 0.13, 3, 8), stucco, { x, y: 1.96, z: Z + 1.3, sy: 1.15 });
    // Muqarnas: stepped honeycomb tiers hanging in the arch.
    for (let t = 0; t < 3; t++) {
      k.part("muqarnas", box(1.4 - t * 0.42, 0.14, 0.4), t % 2 ? red : GOLD, { x, y: 3.16 - t * 0.18, z: Z + 1.3 });
    }
  }
  k.part("arcade roof", box(23, 0.24, 1.2), shade(stucco, 0.9), { y: 3.4, z: Z + 0.9 });
  for (const sx of [-1, 1]) {
    k.part("palace tower", box(2.0, 4.6, 1.8), shade(stucco, 0.95), { x: sx * 12, y: 2.24, z: Z - 0.4 });
    for (const dx of [-0.66, 0, 0.66]) k.part("tower merlon", box(0.4, 0.4, 0.4), red, { x: sx * 12 + dx, y: 4.74, z: Z + 0.4 });
    k.part("lantern", gem(0.17), L.lanterns?.[0] ?? 0xffd27a, { x: sx * 3, y: 1.55, z: Z + 1.3, sy: 1.3 }, { glow: true });
    k.part("lantern", gem(0.17), L.lanterns?.[1] ?? 0xff9a8a, { x: sx * 9, y: 1.55, z: Z + 1.3, sy: 1.3 }, { glow: true });
    k.light(sx * 3, 1.55, Z + 1.6, L.lanterns?.[0] ?? 0xffd27a, 2.0);
    k.light(sx * 9, 1.55, Z + 1.6, L.lanterns?.[1] ?? 0xff9a8a, 2.0);
  }
  // Dark cypresses in front of the arcade, as in the palace gardens.
  for (const x of [-8.2, -5.2, 5.2, 8.2]) {
    k.part("cypress", cone(0.42, 2.6, 6), 0x2a5a34, { x, y: 1.24, z: -17.9 });
    k.part("cypress trunk", cyl(0.07, 0.09, 0.3, 4), 0x5a4028, { x, y: 0.1, z: -17.9 });
  }
  k.part("reflecting pool", box(5, 0.06, 1.1), L.band.glint, { y: 0.0, z: -18.4 });
  k.part("pool edge", box(5.4, 0.1, 1.5), shade(stucco, 0.85), { y: -0.04, z: -18.4 });
}

const KITS: Record<BackdropKind, (k: Kit) => void> = {
  kiteworks, lighthouse, windmills, lavender, marsh, treehouses, kilns, penguins, marbles, sledging, festival,
  ice, forge, minaret, oasis, dunes, alhambra,
};

/**
 * The far band's crowd terrace (art bible section 4) for every kit: two
 * short tiers of spectators either side of the middle, a gold rail, a
 * striped awning (team and the look's awning stripe) and a pennant string.
 * Stone and trim follow the kit's look.
 */
function farTerrace(k: Kit): void {
  const L = k.look;
  const islamic = !!L.islamic;
  const stone = islamic ? L.edging : L.standWall;
  const stoneDk = shade(stone, 0.82);
  const awningLt = L.stage?.awning ?? 0xf3ead6;
  for (const sx of [-1, 1]) {
    for (let tier = 0; tier < 2; tier++) {
      const h = 0.45 + 0.45 * tier;
      const z = -17.75 - 0.95 * tier;
      k.part("far tier", box(4.6, h, 0.95), tier % 2 ? stoneDk : stone, { x: sx * 7.2, y: h / 2 - 0.06, z });
      for (let i = 0; i < 6; i++) k.seat(sx * (5.3 + i * 0.75 + (tier % 2) * 0.3), z, h - 0.06);
    }
    k.part("far rail", box(4.6, 0.1, 0.08), GOLD, { x: sx * 7.2, y: 0.52, z: -17.24 });
    for (let i = 0; i < 6; i++) {
      k.part("far awning", box(0.78, 0.1, 1.3), i % 2 ? awningLt : TEAM, { x: sx * 7.2 - 1.95 + i * 0.78, y: 2.4, z: -19.0, rx: 0.3 }, { team: i % 2 === 0 });
    }
    for (const dx of [-2.3, 2.3]) k.part("far pole", cyl(0.05, 0.05, 2.4, 4), L.fencePost, { x: sx * 7.2 + dx, y: 1.15, z: -18.4 });
    kitBunting(k, sx * 4.9, 2.3, -18.4, sx * 9.5, 2.3, -18.4, "team", GOLD, 0.3);
  }
}

/** Build the kit for `kind`, dressed in the look's palette. */
export function buildKit(kind: BackdropKind, look: ArenaLook): Kit {
  const k = new Kit(look);
  k.zShift = KIT_SHIFT;
  KITS[kind](k);
  if (kind === "minaret" || kind === "alhambra") forecourt(k);
  farTerrace(k);
  k.zShift = 0;
  return k;
}
