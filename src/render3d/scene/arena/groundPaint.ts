/**
 * The painted playfield. A DOM-free pixel painter (pure JS, so it is
 * deterministic, byte-identical run to run and testable in node) that
 * lays down, per arena look (art bible section 3: a calm floor, loud actors):
 *
 *  - Classic: a recipe per look (FLOOR_RECIPES): no checker, ragged 2-tile
 *    mown bands on grass, and the look's texture and scatter (blades, tufts and
 *    flowers, puddles, sand ripples, snow drifts and sledge tracks, basalt
 *    with ember seams, lavender rows, glow-seamed tiles...) kept off the
 *    lanes; packed-dirt lanes (a boardwalk in the workshop) worn a little
 *    into the ground, with stones along them; banks per band
 *    kind; flagstone aprons under the towers;
 *  - Golden Age: a paving per look (GOLDEN_FLOORS), zellige border bands
 *    round the court and the canal, ochre sand lanes between dressed kerbs,
 *    aprons;
 *  - both: big soft sun and cool shade over everything (LightField), stones
 *    and paths lit from the upper left, where the sun stands;
 *  - baked ambient occlusion under all six tower footprints, at the bridge
 *    ends, along the river lips and where the court meets its kerb.
 *
 * Images are cached per look id (a small LRU), so the home diorama and
 * the battle that follows share one paint.
 */
import * as THREE from "three";
import {
  ARENA_HEIGHT,
  ARENA_WIDTH,
  BRIDGE_XS,
  RIVER_HALF_WIDTH,
  RIVER_Y,
  towerSpots,
} from "../../../game/arena";
import { stagePalette, type ArenaLook } from "../../arenaLooks";
import { GARLAND, puddleAt, wetness } from "./puddles";

/** Pixels per arena tile, both editions. */
export const GROUND_PX = 48;

/** Tower platform half-extents on the floor (tiles), matching views/towers.ts at its 1.1 scale. */
export const TOWER_FOOTPRINT = { princess: 1.52, king: 2.04 } as const;

/** Bridge decks reach this far (tiles) either side of the river centre. */
export const BRIDGE_REACH = 1.3;

/** An RGBA image; row 0 is arena y = 0 (the enemy back line). */
export interface GroundImage {
  width: number;
  height: number;
  pxPerUnit: number;
  data: Uint8Array;
}

type RGB = [number, number, number];
type RGBA = [number, number, number, number];

/** Parse "#rrggbb", "rgb(...)", "rgba(...)" or a bare "r,g,b" into 0..1 RGBA. */
export function parseColor(s: string): RGBA {
  const t = s.trim();
  if (t.startsWith("#")) {
    return [...hexRGB(parseInt(t.slice(1, 7), 16)), 1];
  }
  const inner = t.includes("(") ? t.slice(t.indexOf("(") + 1, t.lastIndexOf(")")) : t;
  const p = inner.split(",").map((v) => Number(v.trim()));
  return [(p[0] ?? 0) / 255, (p[1] ?? 0) / 255, (p[2] ?? 0) / 255, p.length > 3 ? p[3] : 1];
}

/** FNV-1a over a string: the look's paint seed. */
export function hashString(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** FNV-1a over the pixels, as 8 hex digits (for tests and debugging). */
export function imageHash(img: GroundImage): string {
  let h = 0x811c9dc5;
  const d = img.data;
  for (let i = 0; i < d.length; i++) {
    h ^= d[i];
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

/** Relative luminance (0..1) of the pixel under arena point (ax, ay). */
export function luminanceAt(img: GroundImage, ax: number, ay: number): number {
  const x = Math.min(img.width - 1, Math.max(0, Math.floor(ax * img.pxPerUnit)));
  const y = Math.min(img.height - 1, Math.max(0, Math.floor(ay * img.pxPerUnit)));
  const i = (y * img.width + x) * 4;
  return (0.2126 * img.data[i] + 0.7152 * img.data[i + 1] + 0.0722 * img.data[i + 2]) / 255;
}

/** Seeded uniform PRNG (mulberry32). */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2(ix: number, iy: number, seed: number): number {
  let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 0x9e3779b1)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** A quick sine from a table (veins, grain, ripples: a pixel's worth of error does not show). */
const SINES = Float32Array.from({ length: 2049 }, (_, i) => Math.sin((i / 2048) * Math.PI * 2));
function wave(x: number): number {
  const t = x * (2048 / (Math.PI * 2));
  return SINES[Math.floor(t) & 2047];
}

/** Smooth value noise in 0..1. */
function vnoise(x: number, y: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy, seed);
  const b = hash2(ix + 1, iy, seed);
  const c = hash2(ix, iy + 1, seed);
  const d = hash2(ix + 1, iy + 1, seed);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

/**
 * A smooth function of the pixel, sampled every `step` pixels and read back
 * bilinearly: the per-pixel loops then cost a few multiplies however much the
 * function itself does.
 */
class Field {
  private readonly gw: number;
  private readonly v: Float32Array;
  constructor(w: number, h: number, private readonly step: number, f: (x: number, y: number) => number) {
    this.gw = Math.ceil(w / step) + 2;
    const gh = Math.ceil(h / step) + 2;
    this.v = new Float32Array(this.gw * gh);
    for (let gy = 0; gy < gh; gy++) for (let gx = 0; gx < this.gw; gx++) this.v[gy * this.gw + gx] = f(gx * step, gy * step);
  }

  /** The whole of row `y` into `out`. */
  row(y: number, out: Float32Array): void {
    const { v, gw, step } = this;
    const iy = Math.floor(y / step);
    const ty = y / step - iy;
    let i = iy * gw;
    let b = v[i] + (v[i + gw] - v[i]) * ty;
    for (let x = 0; x < out.length; ) {
      i++;
      const a = b;
      b = v[i] + (v[i + gw] - v[i]) * ty;
      const d = (b - a) / step;
      for (let k = 0; k < step && x < out.length; k++) out[x++] = a + d * k;
    }
  }

  at(x: number, y: number): number {
    const fx = x / this.step;
    const fy = y / this.step;
    const ix = fx | 0;
    const iy = fy | 0;
    const tx = fx - ix;
    const ty = fy - iy;
    const i = iy * this.gw + ix;
    const v = this.v;
    const a = v[i] + (v[i + 1] - v[i]) * tx;
    const b = v[i + this.gw] + (v[i + this.gw + 1] - v[i + this.gw]) * tx;
    return a + (b - a) * ty;
  }
}

/** Reads a field a whole row at a time: `at[x]` after `go(y)` is the field at (x, y), for an add a pixel. */
class RowOf {
  readonly at: Float32Array;
  constructor(private readonly f: Field, w: number) {
    this.at = new Float32Array(w);
  }

  go(y: number): void {
    this.f.row(y, this.at);
  }
}

/** Value noise on such a grid. */
class NoiseField extends Field {
  constructor(w: number, h: number, step: number, P: number, scale: number, seed: number) {
    super(w, h, step, (x, y) => vnoise(x / P / scale, y / P / scale, seed));
  }
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

/**
 * A float RGB canvas with the handful of anti-aliased primitives the floor
 * needs. Coordinates are pixels; every shape is drawn through a signed
 * distance function over its bounding box.
 */
class Paint {
  readonly buf: Float32Array;
  constructor(readonly w: number, readonly h: number) {
    this.buf = new Float32Array(w * h * 3);
  }

  blend(i: number, c: RGB | RGBA, a: number): void {
    const k = i * 3;
    const b = this.buf;
    b[k] += (c[0] - b[k]) * a;
    b[k + 1] += (c[1] - b[k + 1]) * a;
    b[k + 2] += (c[2] - b[k + 2]) * a;
  }

  scale(i: number, f: number): void {
    const k = i * 3;
    this.buf[k] *= f;
    this.buf[k + 1] *= f;
    this.buf[k + 2] *= f;
  }

  /** Shade a pixel by `f`: the blue falls least, so shade reads cool, never grey. */
  shade(i: number, f: number): void {
    const k = i * 3;
    this.buf[k] *= f - (1 - f) * 0.12;
    this.buf[k + 1] *= f;
    this.buf[k + 2] *= f + (1 - f) * 0.22;
  }

  /** Fill where `sdf(x, y) < 0` (px), 1 px anti-aliased, at `alpha`. */
  shape(
    x0: number, y0: number, x1: number, y1: number,
    sdf: (x: number, y: number) => number,
    c: RGB | RGBA, alpha: number, soft = 1,
  ): void {
    const xa = Math.max(0, Math.floor(x0));
    const ya = Math.max(0, Math.floor(y0));
    const xb = Math.min(this.w - 1, Math.ceil(x1));
    const yb = Math.min(this.h - 1, Math.ceil(y1));
    for (let y = ya; y <= yb; y++) {
      for (let x = xa; x <= xb; x++) {
        const d = sdf(x + 0.5, y + 0.5);
        if (d >= soft * 0.5) continue;
        const cov = Math.min(1, 0.5 - d / soft);
        this.blend(y * this.w + x, c, cov * alpha);
      }
    }
  }

  disc(cx: number, cy: number, r: number, c: RGB | RGBA, alpha: number, squash = 1, rot = 0, soft = 1): void {
    const cs = Math.cos(rot);
    const sn = Math.sin(rot);
    const pad = r + soft;
    this.shape(cx - pad, cy - pad, cx + pad, cy + pad, (x, y) => {
      const dx = x - cx;
      const dy = y - cy;
      const u = dx * cs + dy * sn;
      const v = (-dx * sn + dy * cs) / squash;
      return Math.sqrt(u * u + v * v) - r;
    }, c, alpha, soft);
  }

  /** An upright rectangle of half-size hw x hh. */
  rect(cx: number, cy: number, hw: number, hh: number, c: RGB | RGBA, alpha: number): void {
    this.shape(cx - hw - 1, cy - hh - 1, cx + hw + 1, cy + hh + 1, (x, y) => Math.max(Math.abs(x - cx) - hw, Math.abs(y - cy) - hh), c, alpha);
  }

  /** A round-capped stroke from (ax, ay) to (bx, by). */
  line(ax: number, ay: number, bx: number, by: number, hw: number, c: RGB | RGBA, alpha: number): void {
    const dx = bx - ax;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy || 1;
    this.shape(
      Math.min(ax, bx) - hw - 1, Math.min(ay, by) - hw - 1,
      Math.max(ax, bx) + hw + 1, Math.max(ay, by) + hw + 1,
      (x, y) => {
        const t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / len2));
        const ex = x - ax - dx * t;
        const ey = y - ay - dy * t;
        return Math.sqrt(ex * ex + ey * ey) - hw;
      },
      c, alpha,
    );
  }

  toImage(pxPerUnit: number): GroundImage {
    const n = this.w * this.h;
    // A clamped view rounds and clamps on store; hand out a plain byte view.
    const out = new Uint8ClampedArray(n * 4);
    const b = this.buf;
    for (let i = 0, k = 0, j = 0; i < n; i++, k += 3, j += 4) {
      out[j] = b[k] * 255;
      out[j + 1] = b[k + 1] * 255;
      out[j + 2] = b[k + 2] * 255;
      out[j + 3] = 255;
    }
    return { width: this.w, height: this.h, pxPerUnit, data: new Uint8Array(out.buffer) };
  }
}

const mix3 = (a: RGB | RGBA, b: RGB | RGBA, t: number): RGB => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
const mul3 = (a: RGB | RGBA, f: number): RGB => [a[0] * f, a[1] * f, a[2] * f];
/** A 0xRRGGBB colour as 0..1 RGB. */
const hexRGB = (n: number): RGB => [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
const lum3 = (r: number, g: number, b: number): number => 0.2126 * r + 0.7152 * g + 0.0722 * b;

/**
 * Painted light (round 12): every floor lies half in warm sun and half in
 * cool, clear shade, as large soft shapes, so the court has depth before a
 * troop steps on it. The tints are multipliers; calmFloor then puts the
 * court's mean back on the look's own floor value, so no arena gets darker
 * and troops stand off it as before.
 */
export const SUNLIT = [1.1, 1.065, 0.95] as const;
export const SHADED = [0.86, 0.89, 0.99] as const;

/**
 * Big soft shapes over the court, 0 .. 1: value noise bent by two others, so
 * its grid never shows. They are smooth by design, so they are worked out once
 * every few pixels only (the floor is painted while a child waits).
 */
function bentField(w: number, h: number, P: number, seed: number, scale: number): Field {
  const big = new NoiseField(w, h, 8, P, scale, seed + 201);
  const u = new NoiseField(w, h, 6, P, scale * 0.36, seed + 203);
  const v = new NoiseField(w, h, 6, P, scale * 0.36, seed + 205);
  const bend = P * 2.6;
  return new Field(w, h, 4, (x, y) => {
    const cx = Math.min(w, x);
    const cy = Math.min(h, y);
    return big.at(Math.min(w - 1, Math.max(0, x + (u.at(cx, cy) - 0.5) * bend)), Math.min(h - 1, Math.max(0, y + (v.at(cx, cy) - 0.5) * bend)));
  });
}

/** Big soft light over the court: 0 in cool shade, 1 in full sun, with edges that never run straight. */
function lightField(w: number, h: number, P: number, seed: number): Field {
  const raw = bentField(w, h, P, seed, 5);
  return new Field(w, h, 4, (x, y) => smoothstep(0.28, 0.68, raw.at(Math.min(w, x), Math.min(h, y))));
}

/** How a smooth height falls toward the upper left at each pixel (positive: that side catches the sun). */
function slopeField(w: number, h: number, height: (x: number, y: number) => number): Field {
  return new Field(w, h, 3, (x, y) => height(x, y) - height(Math.max(0, x - 7), Math.max(0, y - 7)));
}

/**
 * Tint pixel `k` (buffer offset) from cool shade (l = 0) to warm sun (l = 1).
 * `chroma` keeps pale floors from turning beige in the sun, and blue ones
 * from meeting your team's blue in the shade; those also take less shade.
 */
function sunTint(buf: Float32Array, k: number, l: number, chroma = 1): void {
  l = 1 - (1 - l) * (0.6 + 0.4 * chroma);
  const g = SHADED[1] + (SUNLIT[1] - SHADED[1]) * l;
  buf[k] *= g + (SHADED[0] + (SUNLIT[0] - SHADED[0]) * l - g) * chroma;
  buf[k + 1] *= g;
  buf[k + 2] *= g + (SHADED[2] + (SUNLIT[2] - SHADED[2]) * l - g) * chroma;
}

/** Scale the whole paint so the open court's mean luma sits on `target` again. */
function calmFloor(p: Paint, P: number, target: number): void {
  let sum = 0;
  let n = 0;
  // Odd steps, so the samples never fall in line with the joints of a paving.
  for (let y = 7; y < p.h; y += 11) {
    for (let x = 5; x < p.w; x += 13) {
      if (!openTurf(x / P, y / P, 0.3) || Math.abs(y / P - RIVER_Y) < RIVER_HALF_WIDTH + 1) continue;
      const k = (y * p.w + x) * 3;
      sum += lum3(p.buf[k], p.buf[k + 1], p.buf[k + 2]);
      n++;
    }
  }
  const f = (target * n) / Math.max(1e-3, sum);
  for (let i = 0; i < p.buf.length; i++) p.buf[i] *= f;
}

/** Two 0xRRGGBB colours mixed `t` of the way from `a` to `b`. */
function mixHex(a: number, b: number, t: number): number {
  const ch = (s: number): number => Math.round(((a >> s) & 255) + ((((b >> s) & 255) - ((a >> s) & 255)) * t));
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}

/** Classic lanes: centre segments in tiles (bridge columns plus the tower rows). */
const ROW_Y = [6.5, ARENA_HEIGHT - 6.5] as const;
const LANE_SEGMENTS: ReadonlyArray<readonly [number, number, number, number]> = [
  [BRIDGE_XS[0], ROW_Y[0], BRIDGE_XS[0], ROW_Y[1]],
  [BRIDGE_XS[1], ROW_Y[0], BRIDGE_XS[1], ROW_Y[1]],
  [BRIDGE_XS[0], ROW_Y[0], BRIDGE_XS[1], ROW_Y[0]],
  [BRIDGE_XS[0], ROW_Y[1], BRIDGE_XS[1], ROW_Y[1]],
];
/** Lane half-width (tiles). */
const LANE_HW = 0.85;

function segDist(px: number, py: number, s: readonly [number, number, number, number]): number {
  const dx = s[2] - s[0];
  const dy = s[3] - s[1];
  const len2 = dx * dx + dy * dy || 1;
  const t = Math.min(1, Math.max(0, ((px - s[0]) * dx + (py - s[1]) * dy) / len2));
  const ex = px - s[0] - dx * t;
  const ey = py - s[1] - dy * t;
  return Math.sqrt(ex * ex + ey * ey);
}

/** Distance (tiles) from arena point (ax, ay) to the nearest classic lane centre line. */
function laneDist(ax: number, ay: number): number {
  let d = Infinity;
  for (const s of LANE_SEGMENTS) d = Math.min(d, segDist(ax, ay, s));
  return d;
}

/** True where scatter (flowers, clover, puddles, planks, tufts) may go: clear of lanes, towers, river and kerb. */
export function openTurf(ax: number, ay: number, margin = 0.6): boolean {
  if (ax < 0.7 || ay < 0.7 || ax > ARENA_WIDTH - 0.7 || ay > ARENA_HEIGHT - 0.7) return false;
  if (Math.abs(ay - RIVER_Y) < RIVER_HALF_WIDTH + 0.9) return false;
  if (laneDist(ax, ay) < LANE_HW + margin) return false;
  return !insideApron(ax, ay, 0.25);
}

/**
 * Per-look floor recipes (art bible section 3). Every recipe is a calm base
 * (no checker, low-contrast value noise) plus its own texture and scatter;
 * the lanes, aprons, banks and occlusion are shared.
 */
export type FloorRecipe =
  | "lawn" | "moss" | "sand" | "snow" | "basalt" | "violet" | "earth" | "royal" | "icesheet" | "jungle" | "tiles";

export const FLOOR_RECIPES: Readonly<Record<string, FloorRecipe>> = {
  meadow: "lawn",
  swamp: "moss",
  bone: "sand",
  snow: "snow",
  forge: "basalt",
  mystic: "violet",
  workshop: "earth",
  royal: "royal",
  ice: "icesheet",
  jungle: "jungle",
  neon: "tiles",
};

/** The look's classic floor recipe. */
export const floorRecipe = (look: ArenaLook): FloorRecipe => FLOOR_RECIPES[look.id] ?? "earth";

/** Recipes painted as mown grass (stripes, blades); these also grow 3D tufts. */
export const GRASSY: ReadonlySet<FloorRecipe> = new Set<FloorRecipe>(["lawn", "royal", "jungle", "moss", "violet"]);

/** Flagstone aprons reach this far (tiles) past each tower platform (0.62 read as heavy concrete pads). */
export const APRON = 0.5;
/** How far a Classic apron's stone leans toward the lane dirt (warm, not a cold grey slab). */
export const APRON_TO_LANE = 0.4;

// Voronoi scratch (no per-pixel allocation): nearest distance, edge gap, cell hash.
let vorD1 = 0;
let vorEdge = 0;
let vorId = 0;
/** How much this side of the cell faces the sun (upper left): -1 .. 1. */
let vorSun = 0;

/** The nine cells round the one last asked about: their points, kept until the walk leaves that cell. */
const vorX = new Float64Array(9);
const vorY = new Float64Array(9);
let vorCX = NaN;
let vorCY = NaN;
let vorSeed = NaN;

/** Jittered-grid Voronoi at (x, y) in cell units: fills vorD1, vorEdge (0 on a seam) and vorId. */
function voronoi(x: number, y: number, seed: number): void {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  if (ix !== vorCX || iy !== vorCY || seed !== vorSeed) {
    vorCX = ix;
    vorCY = iy;
    vorSeed = seed;
    for (let k = 0; k < 9; k++) {
      const cx = ix + (k % 3) - 1;
      const cy = iy + Math.floor(k / 3) - 1;
      vorX[k] = cx + 0.15 + 0.7 * hash2(cx, cy, seed);
      vorY[k] = cy + 0.15 + 0.7 * hash2(cx, cy, seed + 1);
    }
  }
  let d1 = 9;
  let d2 = 9;
  let at = 4;
  for (let k = 0; k < 9; k++) {
    const dx = vorX[k] - x;
    const dy = vorY[k] - y;
    const d = dx * dx + dy * dy;
    if (d < d1) {
      d2 = d1;
      d1 = d;
      at = k;
    } else if (d < d2) d2 = d;
  }
  vorD1 = Math.sqrt(d1);
  vorEdge = Math.sqrt(d2) - vorD1;
  vorId = hash2(ix + (at % 3) - 1, iy + Math.floor(at / 3) - 1, seed + 2);
  vorSun = ((vorX[at] - x + vorY[at] - y) * 0.707) / Math.max(1e-3, vorD1);
}

/** A lit lip on a stone's sunny side and a shaded one opposite, `w` wide (cell units). */
const bevel = (amount: number, w: number): number => 1 + vorSun * amount * (1 - smoothstep(w * 0.4, w, vorEdge));

function paintClassic(look: ArenaLook, p: Paint, P: number, seed: number, rand: () => number): void {
  const F = look.floor;
  const A = parseColor(F.a);
  const B = parseColor(F.b);
  const mid = mix3(A, B, 0.5);
  const recipe = floorRecipe(look);
  const grassy = GRASSY.has(recipe);
  const { w, h } = p;
  const buf = p.buf;

  // 1) The base: the look's floor in big soft sun and cool shade (LightField),
  // a softer 2-tile patchiness, a fine grain and the material's own relief.
  // Mown looks carry 2-tile bands, their edges ragged by the blades. No
  // checker: the eye should land on the units.
  const lightF = lightField(w, h, P, seed);
  const midF = new NoiseField(w, h, 4, P, 2.2, seed + 5);
  const grainF = new NoiseField(w, h, 3, P, 0.3, seed + 7);
  const hueF = new NoiseField(w, h, 8, P, 5.5, seed + 3);
  const wobF = new NoiseField(w, h, 3, P, 0.4, seed + 9);
  const mown = recipe === "lawn" || recipe === "royal" ? 0.05 : recipe === "jungle" ? 0.025 : 0;
  // Wind-carved height: drifts with a ridge along their crest.
  const reliefF = recipe === "snow" || recipe === "sand" ? bentField(w, h, P, seed + 67, 3.4) : null;
  const slopeF = reliefF && slopeField(w, h, (x, y) => {
    const n = reliefF.at(Math.min(w, x), Math.min(h, y));
    return n * 0.6 + (1 - Math.abs(2 * n - 1)) * 0.6 + midF.at(Math.min(w, x), Math.min(h, y)) * 0.2;
  });
  /** White, icy and violet-white floors keep to their own cool hue. */
  const pale = recipe === "snow" || recipe === "icesheet" || recipe === "tiles";
  const hueAmt = pale ? 0.03 : 0.1;
  const plateCell = recipe === "basalt" ? 1.55 : recipe === "icesheet" ? 2.3 : 0;
  // Neutral seam light (never a team colour on the floor).
  const glowSeam: RGB = [0.72, 0.86, 1];
  const ember: RGB = [1, 0.48, 0.2];
  const lits = new RowOf(lightF, w);
  const mids = new RowOf(midF, w);
  const grains = new RowOf(grainF, w);
  const hues = new RowOf(hueF, w);
  const wobs = new RowOf(wobF, w);
  const reliefs = reliefF && new RowOf(reliefF, w);
  const slopes = slopeF && new RowOf(slopeF, w);
  for (let y = 0; y < h; y++) {
    const ay = (y + 0.5) / P;
    lits.go(y);
    mids.go(y);
    grains.go(y);
    hues.go(y);
    wobs.go(y);
    reliefs?.go(y);
    slopes?.go(y);
    for (let x = 0; x < w; x++) {
      const ax = (x + 0.5) / P;
      const lit = lits.at[x];
      let f = (1 + (mids.at[x] - 0.5) * 0.08) * (1 + (grains.at[x] - 0.5) * 0.05);
      if (mown > 0) {
        const sy = ay / 2 + (wobs.at[x] - 0.5) * 0.07;
        const sf = sy - Math.floor(sy);
        f *= 1 + (Math.floor(sy) % 2 === 0 ? mown : -mown) * smoothstep(0, 0.05, Math.min(sf, 1 - sf));
      }
      const hueN = hues.at[x] - 0.5;
      let r = mid[0] * (1 + hueN * hueAmt);
      let g = mid[1];
      let b = mid[2] * (1 - hueN * hueAmt);
      if (reliefs && slopes) {
        // Lit-from-the-upper-left relief: drifts (snow) or wind ripples (sand).
        const slope = slopes.at[x];
        if (recipe === "snow") {
          const k = Math.max(-0.12, Math.min(0.17, slope * 1.7));
          f *= 1 + k;
          r *= 1 + k * 0.55; // drift shade leans blue
          g *= 1 + k * 0.2;
          b *= 1 - k * 0.35;
        } else {
          // Ripples lie in sheets, with smooth firm sand between them.
          const sheet = smoothstep(0.42, 0.62, mids.at[x]);
          const rip = sheet > 0 ? wave(ay * 15 + ax * 2.5 + reliefs.at[x] * 14 + wobs.at[x] * 1.6) : 0;
          f *= 1 + sheet * (rip > 0 ? rip * 0.05 : rip * 0.075) + slope * 0.35;
        }
      }
      if (plateCell > 0) {
        voronoi(ax / plateCell, ay / plateCell, seed + 71);
        const seam = 1 - smoothstep(0.03, 0.09, vorEdge);
        if (recipe === "basalt") {
          f *= (0.94 + vorId * 0.12) * bevel(0.16, 0.2) * (1 - 0.3 * seam);
          // Some plates' seams smoulder and warm the stone beside them (colour only: the floor never blooms).
          if (hash2(Math.floor(vorId * 997), 3, seed) < 0.4) {
            const k = 0.7 * (1 - smoothstep(0, 0.05, vorEdge)) + 0.2 * (1 - smoothstep(0, 0.3, vorEdge));
            r += (ember[0] - r) * k;
            g += (ember[1] - g) * k;
            b += (ember[2] - b) * k;
          }
        } else {
          // Ice: pale cracks with a dark lower lip, each floe a little deeper or frostier.
          const crack = 1 - smoothstep(0.0, 0.035, vorEdge);
          f *= (1 + 0.16 * crack - 0.07 * (1 - smoothstep(0.035, 0.1, vorEdge)) * (1 - crack)) * bevel(0.05, 0.3) * (0.96 + vorId * 0.08);
          const deep = (1 - lit) * 0.12;
          r *= 1 - deep;
          b *= 1 + deep * 0.4;
        }
      }
      if (recipe === "tiles") {
        // Large toy tiles (2x2 board tiles): a lit lip, a shaded one, fine glowing seams.
        const tx = ax / 2;
        const ty = ay / 2;
        const ux = tx - Math.floor(tx);
        const uy = ty - Math.floor(ty);
        const gd = Math.min(ux, 1 - ux, uy, 1 - uy) * 2;
        f *= 0.965 + hash2(Math.floor(tx), Math.floor(ty), seed + 13) * 0.07;
        if (gd < 0.05) {
          const k = (1 - gd / 0.05) * 0.4;
          r += (glowSeam[0] - r) * k;
          g += (glowSeam[1] - g) * k;
          b += (glowSeam[2] - b) * k;
        } else if (gd < 0.13) f *= Math.min(ux, uy) * 2 <= gd ? 1.07 : 0.92;
      }
      const k = (y * w + x) * 3;
      buf[k] = r * f;
      buf[k + 1] = g * f;
      buf[k + 2] = b * f;
      sunTint(buf, k, lit, pale ? 0.2 : recipe === "violet" ? 0.45 : 1);
    }
  }
  // (The kiln yard's basalt is painted a step lighter than its swatch: a dark floor under a night sky tired the eye.)
  calmFloor(p, P, lum3(mid[0], mid[1], mid[2]) * (recipe === "basalt" ? 1.14 : 1));

  // 2) Recipe texture: blades, each a shade off the turf under it, and tufts on their own shade.
  const s = P / 48;
  /** One leaning blade from (x, y); `c` multiplies the ground it grows from. */
  const blade = (x: number, y: number, len: number, lean: number, c: RGB, alpha: number, hw = 0.6): void => {
    const i = (Math.min(h - 1, Math.max(0, y | 0)) * w + Math.min(w - 1, Math.max(0, x | 0))) * 3;
    p.line(x, y, x + Math.sin(lean) * len, y - Math.cos(lean) * len, hw * s, [buf[i] * c[0], buf[i + 1] * c[1], buf[i + 2] * c[2]], alpha);
  };
  const LIT_BLADE: RGB = [1.26, 1.2, 1.1];
  const DARK_BLADE: RGB = [0.7, 0.8, 0.82];
  if (grassy) {
    const n = Math.round((w * h) / (recipe === "violet" ? 420 : 210));
    for (let i = 0; i < n; i++) {
      blade(rand() * w, rand() * h, (3 + rand() * 4) * s, (rand() - 0.4) * 0.9, rand() < 0.5 ? DARK_BLADE : LIT_BLADE, 0.3 + rand() * 0.3);
    }
  }
  if (recipe === "moss" || recipe === "violet") {
    // Moss cushions: soft irregular patches of a second green (on the lavender field, a deeper violet: blossom in the shade, never a grey-green blot).
    const moss = recipe === "moss" ? mix3(mul3(mid, 0.85), [0.45, 0.5, 0.15], 0.3) : mul3(mid, 0.78);
    for (let i = 0; i < 70; i++) {
      const cx = rand() * w;
      const cy = rand() * h;
      for (let k = 0; k < 4; k++) {
        p.disc(cx + (rand() - 0.5) * P, cy + (rand() - 0.5) * P * 0.7, (0.3 + rand() * 0.35) * P, moss, recipe === "violet" ? 0.2 : 0.13, 0.7, rand() * 3, 8 * s);
      }
    }
  }

  // 3) Look scatter on the open turf (never on lanes, aprons or banks).
  const spots = (n: number, margin: number, each: (x: number, y: number) => void): void => {
    let placed = 0;
    for (let tries = 0; placed < n && tries < n * 8; tries++) {
      const ax = rand() * ARENA_WIDTH;
      const ay = rand() * ARENA_HEIGHT;
      if (!openTurf(ax, ay, margin)) continue;
      each(ax * P, ay * P);
      placed++;
    }
  };
  /** A fan of long blades on its own little shade. */
  const tufts = (n: number): void =>
    spots(n, 0.15, (cx, cy) => {
      p.disc(cx + 2 * s, cy, 6 * s, mul3(mid, 0.45), 0.2, 0.45);
      for (let k = 0; k < 7; k++) blade(cx + (k - 3) * 1.1 * s, cy, (6 + rand() * 5) * s, (k - 3) * 0.2 + 0.12, k % 2 ? LIT_BLADE : DARK_BLADE, 0.85, 0.75);
    });
  /** Flowers in drifts of one colour, each over its own small shade. */
  const flowerBed = (count: number, petals: RGB[]): void => {
    spots(count, 0.7, (cx, cy) => {
      const c = petals[Math.floor(rand() * petals.length)];
      const n = 3 + Math.floor(rand() * 5);
      for (let k = 0; k < n; k++) {
        const x = cx + (rand() - 0.5) * 34 * s;
        const y = cy + (rand() - 0.5) * 22 * s;
        blade(x, y + 3 * s, 4 * s, 0.7, DARK_BLADE, 0.8, 1.1);
        p.disc(x + 1.2 * s, y + 1.6 * s, 2.6 * s, [0.08, 0.2, 0.1], 0.35);
        p.disc(x, y, 2.4 * s, c, 0.95);
        p.disc(x, y, 0.9 * s, [0.98, 0.72, 0.22], 0.95);
      }
    });
  };
  const clover = (count: number): void => {
    const leaf = mix3(mul3(mid, 0.76), [0.12, 0.42, 0.2], 0.3);
    spots(count, 0.5, (cx, cy) => {
      for (let j = 0; j < 4; j++) {
        const x = cx + (rand() - 0.5) * 22 * s;
        const y = cy + (rand() - 0.5) * 14 * s;
        for (let k = 0; k < 3; k++) {
          const a = (k / 3) * Math.PI * 2 + rand();
          p.disc(x + Math.cos(a) * 2.2 * s, y + Math.sin(a) * 2.2 * s, 2.2 * s, leaf, 0.6);
        }
      }
    });
  };
  /** Rounded stones, lit from the upper left, each over its own shade. */
  const stones = (n: number, size: number, cols: RGB[]): void =>
    spots(n, 0.35, (x, y) => {
      const r = size * (0.7 + rand() * 0.8) * s;
      const rot = (rand() - 0.5) * 1.2;
      const c = cols[Math.floor(rand() * cols.length)];
      p.disc(x + r * 0.4, y + r * 0.42, r * 1.1, mul3(mid, 0.4), 0.4, 0.7, rot);
      p.disc(x, y, r, c, 0.95, 0.72, rot);
      p.disc(x - r * 0.25, y - r * 0.24, r * 0.5, [1, 0.99, 0.94], 0.35, 0.7, rot);
    });
  /** Loose bits (leaves, petals, shavings): long, turned any way, over a hair of shade. */
  const litter = (n: number, len: number, cols: RGB[], alpha: number, squash = 0.42): void =>
    spots(n, 0.2, (x, y) => {
      const r = len * (0.7 + rand() * 0.6) * s;
      const rot = rand() * Math.PI;
      p.disc(x + 0.9 * s, y + 1.2 * s, r, [0.08, 0.1, 0.1], alpha * 0.3, squash, rot);
      p.disc(x, y, r, cols[Math.floor(rand() * cols.length)], alpha, squash, rot);
    });
  /** Long curved marks: sledge runners, skates (`gap` px between the two). */
  const tracks = (n: number, gap: number, c: RGB, alpha: number, hw: number): void =>
    spots(n, 0.4, (cx, cy) => {
      let x = cx;
      let y = cy;
      let a = rand() * 6.28;
      const turn = (rand() - 0.5) * 0.22;
      for (let k = 0; k < 14; k++) {
        const nx = x + Math.cos(a) * 9 * s;
        const ny = y + Math.sin(a) * 9 * s;
        if (!openTurf(nx / P, ny / P, 0.1)) break;
        const fade = Math.min(1, k / 3, (14 - k) / 4) * alpha;
        for (const e of gap > 0 ? [-gap, gap] : [0]) {
          const ox = -Math.sin(a) * e * s;
          const oy = Math.cos(a) * e * s;
          p.line(x + ox, y + oy, nx + ox, ny + oy, hw * s, c, fade);
        }
        x = nx;
        y = ny;
        a += turn;
      }
    });
  switch (recipe) {
    case "lawn":
      tufts(150);
      clover(30);
      flowerBed(26, [[1, 1, 1], [1, 0.93, 0.45], [1, 0.74, 0.84], [0.82, 0.86, 1]]);
      stones(16, 3.4, [[0.72, 0.72, 0.7], [0.62, 0.64, 0.66]]);
      break;
    case "royal":
      tufts(120);
      clover(16);
      flowerBed(22, [[1, 1, 1], [1, 0.88, 0.4], [1, 0.7, 0.75]]);
      litter(70, 2.6, [[1, 0.55, 0.5], [1, 0.85, 0.35], [0.45, 0.65, 0.95], [1, 0.98, 0.92]], 0.8, 0.6); // paper scraps from the kites
      break;
    case "jungle":
      // Sun through the leaves: loose clusters of warm round spots.
      spots(46, 0.1, (cx, cy) => {
        for (let k = 0; k < 6; k++) p.disc(cx + (rand() - 0.5) * 1.5 * P, cy + (rand() - 0.5) * 1.1 * P, (0.1 + rand() * 0.2) * P, [0.88, 0.96, 0.42], 0.3, 0.8, rand() * 3, 9 * s);
      });
      tufts(150);
      litter(300, 3, [[0.62, 0.5, 0.2], [0.44, 0.52, 0.16], [0.72, 0.56, 0.24], [0.3, 0.42, 0.14]], 0.75);
      flowerBed(10, [[1, 0.5, 0.35], [1, 0.85, 0.3]]);
      break;
    case "moss": {
      // Puddles: dark still water, a damp rim, the sky in them.
      const water = mix3(mul3(mid, 0.5), [0.16, 0.36, 0.38], 0.6);
      spots(10, 1.0, (x, y) => {
        const r = (0.36 + rand() * 0.3) * P;
        const rot = (rand() - 0.5) * 0.6;
        p.disc(x, y, r * 1.2, mul3(mid, 0.6), 0.6, 0.55, rot);
        p.disc(x + r * 0.03, y + r * 0.05, r, [0.7, 0.8, 0.55], 0.5, 0.55, rot);
        p.disc(x, y, r * 0.97, water, 0.95, 0.55, rot);
        p.disc(x - r * 0.2, y + r * 0.12, r * 0.6, [0.42, 0.62, 0.6], 0.4, 0.4, rot);
        p.disc(x - r * 0.35, y - r * 0.14, r * 0.26, [0.88, 0.97, 0.88], 0.6, 0.28, rot);
      });
      tufts(130);
      stones(60, 2.6, [hexRGB(0xa29c78), hexRGB(0x87805f)]);
      break;
    }
    case "violet":
      // Lavender in loose rows: sprigs with florets up their tips, over a violet haze of blossom.
      for (let i = 0; i < 520; i++) {
        const ax = rand() * ARENA_WIDTH;
        const ay = (Math.floor(rand() * 32) + 0.5 + (rand() - 0.5) * 0.36);
        if (!openTurf(ax, ay, 0.15)) continue;
        const cx = ax * P;
        const cy = ay * P;
        const lean = (rand() - 0.35) * 0.7;
        const len = (6 + rand() * 5) * s;
        const dx = Math.sin(lean) * len;
        const dy = -Math.cos(lean) * len;
        p.disc(cx + 2 * s, cy, 4 * s, [0.16, 0.12, 0.3], 0.22, 0.5);
        p.line(cx, cy, cx + dx, cy + dy, 0.8 * s, [0.4, 0.54, 0.38], 0.8);
        const c: RGB = rand() < 0.5 ? [0.8, 0.68, 1] : [0.64, 0.48, 0.92];
        for (let k = 0; k < 4; k++) {
          const t = 0.45 + k * 0.2;
          p.disc(cx + dx * t, cy + dy * t, (1.9 - k * 0.25) * s, c, 0.9);
        }
      }
      break;
    case "sand":
      // A shingle shore: smooth round pebbles in greys and buffs.
      stones(90, 3.2, [[0.76, 0.74, 0.7], [0.62, 0.62, 0.63], [0.84, 0.77, 0.63], [0.56, 0.6, 0.66]]);
      stones(110, 1.4, [[0.62, 0.55, 0.42], [0.8, 0.74, 0.6]]);
      break;
    case "snow":
      tracks(16, 3.2, mul3(mid, 0.78), 0.55, 1.1); // sledges ran here
      // Sparkle: tiny bright flecks on the sunny drifts.
      for (let i = 0; i < 420; i++) {
        const x = rand() * w;
        const y = rand() * h;
        p.disc(x, y, (0.7 + rand() * 0.9) * s, [1, 1, 1], 0.35 + 0.6 * lightF.at(x, y));
      }
      break;
    case "basalt":
      for (let i = 0; i < 180; i++) p.disc(rand() * w, rand() * h, (0.8 + rand() * 1.4) * s, rand() < 0.5 ? [1, 0.6, 0.25] : [1, 0.78, 0.4], 0.55, 0.8, rand() * 3);
      stones(46, 3, [[0.46, 0.42, 0.46], [0.36, 0.33, 0.38]]);
      break;
    case "earth":
      // A swept yard: drifts of pale sawdust, curls of shavings, small stones.
      spots(26, 0.5, (cx, cy) => {
        for (let k = 0; k < 60; k++) {
          const a = rand() * 6.28;
          const d = rand() * rand() * 0.8 * P;
          p.disc(cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.7, (0.7 + rand() * 0.9) * s, [0.95, 0.82, 0.56], 0.5);
        }
      });
      litter(90, 3.2, [[0.93, 0.76, 0.48], [0.82, 0.6, 0.34]], 0.85, 0.4);
      stones(60, 2.2, [[0.62, 0.54, 0.42], [0.78, 0.68, 0.5]]);
      break;
    case "icesheet":
      tracks(26, 0, [0.95, 0.99, 1], 0.4, 0.55); // skates and sliding penguins
      for (let i = 0; i < 260; i++) p.disc(rand() * w, rand() * h, (0.7 + rand() * 1.0) * s, [1, 1, 1], 0.5 + rand() * 0.3);
      break;
    case "tiles":
      litter(46, 1.8, [[0.95, 0.86, 0.6], [0.56, 0.82, 0.77], [0.79, 0.63, 0.91]], 0.7, 1);
      break;
  }

  paintLanes(look, p, P, seed, rand);
}

/**
 * Where feet wear the turf thin (tiles): the bridge heads and the ground in
 * front of each side tower. 0 .. 1.
 */
function wearAt(ax: number, ay: number): number {
  const v = Math.abs(ay - RIVER_Y);
  const dx = Math.min(Math.abs(ax - BRIDGE_XS[0]), Math.abs(ax - BRIDGE_XS[1])) / 1.9;
  const head = (v - 2.1) / 0.95;
  const front = v - 6.6;
  return Math.max(0, 1 - Math.sqrt(dx * dx + Math.min(head * head, front * front)));
}
/** wearAt on a grid, by the pixel. */
const wearField = (w: number, h: number, P: number): Field => new Field(w, h, 6, (x, y) => wearAt(x / P, y / P));

/**
 * Packed warm dirt lanes, worn a little into the ground: the sunny side's
 * edge throws a cool shade in, the far one catches light; two faint wheel
 * ruts, bare patches where feet spill out, grass leaning over the edge and
 * stones lying along it (a gold edge on the royal lawn). The workshop's
 * cross lanes are boardwalks: planks laid across the way, side by side.
 */
function paintLanes(look: ArenaLook, p: Paint, P: number, seed: number, rand: () => number): void {
  const F = look.floor;
  const recipe = floorRecipe(look);
  const { w, h } = p;
  const lane = parseColor(F.lane);
  const hw = LANE_HW;
  const spill = 0.75;
  const wobbleF = new NoiseField(w, h, 4, P, 1 / 2.2, seed + 31);
  const dirtF = new NoiseField(w, h, 3, P, 0.45, seed + 41);
  const patchF = new NoiseField(w, h, 4, P, 0.62, seed + 43);
  const wearF = wearField(w, h, P);
  const reach = hw + spill;
  const rutPhase = (seed % 628) / 100;
  const royal = recipe === "royal";
  const boards = recipe === "earth";
  const gold: RGB = [0.86, 0.68, 0.26];
  const wood: RGB = [0.74, 0.52, 0.29];
  const lanePixel = (x: number, y: number, ax: number, ay: number): void => {
    let d = Infinity;
    let along = 0;
    let across = 0;
    let vertical = true;
    for (const s of LANE_SEGMENTS) {
      const sd = segDist(ax, ay, s);
      if (sd < d) {
        d = sd;
        vertical = s[0] === s[2];
        across = vertical ? ax - s[0] : ay - s[1];
        along = vertical ? ay : ax;
      }
    }
    const i = y * w + x;
    if (boards && !vertical) {
      // Planks across the way, each its own tone, a dark gap and a lit edge between them.
      const u = along / 0.42;
      const id = Math.floor(u);
      const e = hw - 0.02 + (hash2(id, 5, seed) - 0.5) * 0.14 - Math.abs(across);
      const v = (u - id) * 0.42;
      if (e < -0.14) return;
      if (e < 0) {
        if (across > 0) p.shade(i, 1 - 0.5 * (1 + e / 0.14)); // their shade on the ground
        return;
      }
      const grain = Math.sin(across * 3 + v * 60 + hash2(id, 9, seed) * 20 + dirtF.at(x, y) * 5) * 0.035;
      const f = 0.82 + hash2(id, 7, seed) * 0.3 + grain - (v < 0.045 ? 0.5 : v < 0.09 ? -0.14 : v > 0.38 ? 0.12 : 0);
      p.blend(i, mul3(wood, f), 0.96);
      if (e > 0.1 && e < 0.17 && Math.abs(v - 0.21) < 0.035) p.blend(i, [0.25, 0.2, 0.18], 0.8);
      return;
    }
    const edge = hw + (wobbleF.at(x, y) - 0.5) * (royal ? 0.06 : 0.26);
    const dIn = edge - d;
    // Bare patches: they thin out away from the path and gather where feet do.
    const bare = royal ? 0 : smoothstep(0, 0.2, patchF.at(x, y) - 0.62 - Math.max(0, -dIn) * 0.55 + wearF.at(x, y) * 0.34) * 0.72;
    const cover = Math.max(1 - smoothstep(-0.05, 0.05, -dIn), bare);
    if (cover <= 0.01) return;
    const f = 0.9 + dirtF.at(x, y) * 0.18 + (patchF.at(x, y) - 0.5) * 0.1;
    // Lighter, packed crown; darker shoulders.
    const c = mul3(lane, f * (1.02 - smoothstep(0.1, hw, d) * 0.1));
    p.blend(i, c, cover * lane[3]);
    if (dIn < 0) return;
    // Two faint wheel ruts, each with a lit far lip.
    const rutD = Math.abs(across) - 0.38 + Math.sin(along * 1.7 + rutPhase) * 0.05;
    if (Math.abs(rutD) < 0.075) p.shade(i, 1 - 0.13 * (1 - Math.abs(rutD) / 0.075));
    else if (rutD > 0 && rutD < 0.14) p.scale(i, 1.04);
    if (royal) {
      if (dIn < 0.1) p.blend(i, mul3(gold, 0.85 + 0.35 * smoothstep(0, 0.1, dIn)), 0.9);
      else if (dIn < 0.16) p.shade(i, 0.86);
    } else if (across < 0) {
      if (dIn < 0.2) p.shade(i, 1 - (vertical ? 0.34 : 0.42) * (1 - dIn / 0.2));
    } else if (dIn < 0.08) p.scale(i, 1.1);
  };
  const x0 = BRIDGE_XS[0] - reach;
  const x1 = BRIDGE_XS[1] + reach;
  for (let y = Math.floor((ROW_Y[0] - reach) * P); y < Math.ceil((ROW_Y[1] + reach) * P); y++) {
    const ay = (y + 0.5) / P;
    const nearRow = Math.abs(ay - ROW_Y[0]) < reach || Math.abs(ay - ROW_Y[1]) < reach;
    for (const bx of nearRow ? [0] : BRIDGE_XS) {
      const xa = Math.floor((nearRow ? x0 : bx - reach) * P);
      const xb = Math.ceil((nearRow ? x1 : bx + reach) * P);
      for (let x = Math.max(0, xa); x < Math.min(w, xb); x++) lanePixel(x, y, (x + 0.5) / P, ay);
    }
  }
  if (royal) return; // the gold edge is the royal kerb
  // Along the edges: stones in loose runs, in tones pulled toward the look's
  // rock, and (on grass) blades leaning in over the path.
  const rock = hexRGB(look.rock);
  const kerbA = mix3([0.74, 0.71, 0.65], rock, 0.45);
  const kerbB = mix3([0.6, 0.58, 0.55], rock, 0.55);
  const under = mix3(mul3(parseColor(F.a), 0.5), [0.1, 0.1, 0.1], 0.4);
  const turf = parseColor(F.a);
  const grassy = GRASSY.has(recipe);
  for (const s of LANE_SEGMENTS) {
    const vertical = s[0] === s[2];
    if (boards && !vertical) continue;
    const len = vertical ? s[3] - s[1] : s[2] - s[0];
    for (const side of [-1, 1]) {
      let run = 0; // stones left in this run
      for (let t = 0.12; t < len; t += run-- > 0 ? 0.2 + rand() * 0.14 : 0.5 + rand() * 0.9) {
        if (run < 0) run = Math.floor(rand() * 5);
        const off = side * (hw + 0.04 + (rand() - 0.5) * 0.2);
        const ax = vertical ? s[0] + off : s[0] + t;
        const ay = vertical ? s[1] + t : s[1] + off;
        if (Math.abs(ay - RIVER_Y) < RIVER_HALF_WIDTH + 0.45) continue;
        // Leave the crossings between lanes open.
        if (vertical && (Math.abs(ay - ROW_Y[0]) < hw + 0.1 || Math.abs(ay - ROW_Y[1]) < hw + 0.1)) continue;
        if (!vertical && (Math.abs(ax - BRIDGE_XS[0]) < hw + 0.1 || Math.abs(ax - BRIDGE_XS[1]) < hw + 0.1) && side * (ay - RIVER_Y) < 0) continue;
        if (insideApron(ax, ay)) continue;
        const r = (0.06 + rand() * rand() * 0.12) * P;
        const rot = (rand() - 0.5) * 1.2;
        const c = rand() < 0.5 ? kerbA : kerbB;
        p.disc(ax * P + r * 0.4, ay * P + r * 0.45, r * 1.12, under, 0.5, 0.75, rot);
        p.disc(ax * P, ay * P, r, mul3(c, 0.86 + rand() * 0.16), 0.97, 0.76, rot);
        p.disc(ax * P - r * 0.22, ay * P - r * 0.26, r * 0.55, [1, 0.99, 0.93], 0.3, 0.7, rot);
      }
      for (let t = 0; grassy && t < len; t += 0.045) {
        const off = side * (hw + 0.1 + (rand() - 0.5) * 0.24);
        const ax = vertical ? s[0] + off : s[0] + t;
        const ay = vertical ? s[1] + t : s[1] + off;
        if (Math.abs(ay - RIVER_Y) < RIVER_HALF_WIDTH + 0.3 || insideApron(ax, ay)) continue;
        const l = (4 + rand() * 5) * (P / 48);
        const lean = vertical ? -side * (0.4 + rand() * 0.7) : (rand() - 0.5) * 0.8;
        p.line(ax * P, ay * P, ax * P + Math.sin(lean) * l, ay * P - Math.cos(lean) * l * (vertical || side > 0 ? 1 : -0.7), 0.7 * (P / 48), mul3(turf, rand() < 0.5 ? 0.72 : 1.16), 0.85);
      }
    }
  }
}

/** True inside any tower's platform-plus-apron square, or `pad` tiles from it. */
function insideApron(ax: number, ay: number, pad = 0): boolean {
  for (const side of ["player", "enemy"] as const) {
    for (const t of towerSpots(side)) {
      const half = TOWER_FOOTPRINT[t.kind] + APRON + pad;
      if (Math.abs(ax - t.x) < half && Math.abs(ay - t.y) < half) return true;
    }
  }
  return false;
}

/**
 * Flagstone aprons around every tower platform (the towers draw their own
 * plinth on top): irregular stones in the look's platform tone with dark
 * grout, a lit upper-left lip on each stone, and a soft shadow ring.
 */
function paintAprons(p: Paint, P: number, seed: number, stoneHex: number): void {
  const { w } = p;
  const stone = hexRGB(stoneHex);
  const grout = mul3(stone, 0.74);
  for (const side of ["player", "enemy"] as const) {
    for (const t of towerSpots(side)) {
      const inner = TOWER_FOOTPRINT[t.kind] - 0.15;
      const outer = TOWER_FOOTPRINT[t.kind] + APRON;
      const x0 = Math.max(0, Math.floor((t.x - outer - 0.2) * P));
      const x1 = Math.min(w, Math.ceil((t.x + outer + 0.2) * P));
      const y0 = Math.max(0, Math.floor((t.y - outer - 0.2) * P));
      const y1 = Math.min(p.h, Math.ceil((t.y + outer + 0.2) * P));
      for (let y = y0; y < y1; y++) {
        const ay = (y + 0.5) / P;
        for (let x = x0; x < x1; x++) {
          const ax = (x + 0.5) / P;
          // Rounded-square distance from the tower centre.
          const qx = Math.abs(ax - t.x);
          const qy = Math.abs(ay - t.y);
          const rr = 0.35;
          const ex = Math.max(qx - (outer - rr), 0);
          const ey = Math.max(qy - (outer - rr), 0);
          const dOut = Math.sqrt(ex * ex + ey * ey) - rr; // < 0 inside the apron's outer edge
          if (dOut > 0.05) continue;
          if (Math.max(qx, qy) < inner) continue;
          const i = y * w + x;
          const cover = Math.min(1, (0.05 - dOut) / 0.05);
          voronoi(ax / 0.42, ay / 0.42, seed + 97 + (side === "player" ? 1 : 0));
          const seamK = 1 - smoothstep(0.03, 0.085, vorEdge);
          // Each stone its own shade, a lit lip toward its upper left.
          const c = mul3(stone, (0.92 + vorId * 0.14) * bevel(0.13, 0.26));
          p.blend(i, mix3(c, grout, seamK), 0.96 * cover);
          // Outer rim: a darker worn edge where the stones meet the turf.
          if (dOut > -0.06) p.shade(i, 1 - 0.2 * (1 + dOut / 0.06) * cover);
        }
      }
    }
  }
}

/**
 * The band's banks on the floor paint: sand for water, basalt for lava,
 * snow for ice and a chrome kerb for neon.
 */
function paintBanks(look: ArenaLook, p: Paint, P: number, seed: number, rand: () => number): void {
  const { w, h } = p;
  const recipe = floorRecipe(look);
  const wintry = recipe === "snow" || recipe === "icesheet";
  // Water banks are sand, except in winter, where they are snow.
  const kind = look.band.kind === "water" && wintry ? "ice" : look.band.kind;
  const reeds = look.band.kind === "water" && GRASSY.has(recipe);
  const bankF = new NoiseField(w, h, 4, P, 0.7, seed + 53);
  const floorMid = mix3(parseColor(look.floor.a), parseColor(look.floor.b), 0.5);
  let near: RGB | RGBA;
  let far: RGB;
  let reachBase = 0.42;
  switch (kind) {
    case "lava":
      near = [0.16, 0.12, 0.13];
      far = [0.3, 0.26, 0.28];
      reachBase = 0.5;
      break;
    case "ice":
      near = [0.86, 0.92, 0.98];
      far = [0.97, 0.99, 1];
      reachBase = 0.5;
      break;
    case "neon":
      near = [0.55, 0.58, 0.68];
      far = [0.82, 0.85, 0.92];
      reachBase = 0.3;
      break;
    default: {
      const pal = stagePalette(look);
      near = parseColor(pal.bankNear);
      far = mix3(parseColor(pal.bankFar), floorMid, 0.15);
    }
  }
  for (const sgn of [-1, 1]) {
    const lip = RIVER_Y + sgn * RIVER_HALF_WIDTH;
    const ya = Math.floor((sgn < 0 ? lip - 1.1 : lip) * P);
    const yb = Math.ceil((sgn < 0 ? lip : lip + 1.1) * P);
    for (let y = Math.max(0, ya); y < Math.min(h, yb); y++) {
      const d = Math.abs((y + 0.5) / P - lip);
      for (let x = 0; x < w; x++) {
        const reach = kind === "neon" ? reachBase : reachBase + (bankF.at(x, y) - 0.5) * 0.45;
        if (d > reach + 0.12) continue;
        const cover = 1 - smoothstep(reach - (kind === "neon" ? 0.02 : 0.14), reach + (kind === "neon" ? 0.02 : 0.1), d);
        if (cover <= 0) continue;
        const i = y * w + x;
        p.blend(i, mix3(near, far, smoothstep(0.04, 0.32, d)), cover * 0.94);
        const rim = Math.abs(d - reach);
        if (kind === "neon") {
          if (rim < 0.03) p.blend(i, [1, 1, 1], 0.5 * (1 - rim / 0.03));
        } else if (rim < 0.05) p.scale(i, 1 - 0.12 * (1 - rim / 0.05));
      }
    }
    if (kind === "neon") continue;
    // Shingle, then (water) reeds and lily-side tufts by the lip.
    const pebA: RGB = kind === "ice" ? [0.78, 0.86, 0.94] : kind === "lava" ? [0.2, 0.17, 0.18] : [0.72, 0.7, 0.66];
    const pebB: RGB = kind === "ice" ? [0.9, 0.95, 1] : kind === "lava" ? [0.34, 0.3, 0.32] : [0.56, 0.55, 0.54];
    for (let i = 0; i < 70; i++) {
      const ax = rand() * ARENA_WIDTH;
      const ay = lip + sgn * (0.08 + rand() * 0.34);
      const r = (0.04 + rand() * 0.07) * P;
      p.disc(ax * P + r * 0.2, ay * P + r * 0.3, r * 1.1, [0.2, 0.16, 0.1], 0.25, 0.7);
      p.disc(ax * P, ay * P, r, rand() < 0.5 ? pebA : pebB, 0.9, 0.7, rand() * 3);
    }
    if (kind === "lava") {
      // A thin glowing seam right at the lip (colour only).
      for (let x = 0; x < w; x++) {
        const y = Math.round((lip + sgn * 0.04) * P);
        for (let dy = -1; dy <= 1; dy++) {
          const yy = y + dy;
          if (yy >= 0 && yy < h) p.blend(yy * w + x, [1, 0.5, 0.18], dy === 0 ? 0.55 : 0.25);
        }
      }
    }
    if (reeds) {
      for (let i = 0; i < 16; i++) {
        const ax = rand() * ARENA_WIDTH;
        const ay = lip + sgn * (0.3 + rand() * 0.25);
        if (Math.abs(ax - BRIDGE_XS[0]) < 1.5 || Math.abs(ax - BRIDGE_XS[1]) < 1.5) continue;
        for (let k = 0; k < 5; k++) {
          const dx = (k - 2) * 0.05 * P;
          p.line(ax * P + dx * 0.4, ay * P, ax * P + dx, ay * P - (0.22 + rand() * 0.16) * P, 0.03 * P, k % 2 ? [0.2, 0.46, 0.2] : [0.3, 0.58, 0.24], 0.9);
        }
      }
    }
  }
}

/** Zellige border bands (tiles): along the court edge and the canal. */
export const ZELLIGE_BAND = 0.9;

/** The band's round medallion, as a share of a tile cell (radius). */
export const BAND_MEDALLION = 0.34;
/** Its heart, a smaller disc in the lozenge colour (radius, share of a cell). */
export const BAND_HEART = 0.13;
/** The lozenge at each cell corner, between four medallions (half its diagonal, share of a cell). */
export const BAND_LOZENGE = 0.18;

/**
 * The border band's tile motif (owner rule: no star of any number of
 * points): round medallions with a gold strap ring and a heart of the
 * lozenge colour, and a lone lozenge where four cells meet. Signed
 * distances in pixels (negative inside) from a pixel at (px, py), with
 * `cell` pixels to a tile cell: `medallion` to the medallion's edge (the
 * strap runs along it), `heart` to its heart, `lozenge` to the corner
 * lozenge. Every shape is a circle or one convex lozenge.
 */
export function bandMotif(px: number, py: number, cell: number): { medallion: number; heart: number; lozenge: number } {
  const sx = px - (Math.floor(px / cell) + 0.5) * cell;
  const sy = py - (Math.floor(py / cell) + 0.5) * cell;
  const r = Math.sqrt(sx * sx + sy * sy);
  const lx = px - Math.round(px / cell) * cell;
  const ly = py - Math.round(py / cell) * cell;
  return {
    medallion: r - cell * BAND_MEDALLION,
    heart: r - cell * BAND_HEART,
    lozenge: (Math.abs(lx) + Math.abs(ly) - cell * BAND_LOZENGE) / Math.SQRT2,
  };
}

/** How a Golden Age court is laid. */
type Lay = "flags" | "slabs" | "bricks" | "boards" | "crazy" | "tiles";
interface GoldenFloor {
  lay: Lay;
  /** Tone spread from stone to stone, and the strength of the lit and shaded lips. */
  vary: number;
  lip: number;
  /** Sand or snow blown over the stones. */
  heap?: string;
  /** Loose bits lying about (or grass in the joints) and how many tries to place them. */
  litter: number;
  grass?: boolean;
  bits: string[];
}
const SNOW_HEAP = "#9ba4b1";
const PETALS = ["#f7c6d2", "#fbe9e4", "#ea8fa8"];
/** Each Golden Age court has its own floor, so the eleven differ in more than colour. */
export const GOLDEN_FLOORS: Readonly<Record<string, GoldenFloor>> = {
  courtyard: { lay: "flags", vary: 0.14, lip: 0.12, heap: "#c6aa70", litter: 60, bits: PETALS },
  oasis: { lay: "flags", vary: 0.14, lip: 0.12, litter: 700, grass: true, bits: PETALS },
  dunes: { lay: "slabs", vary: 0.12, lip: 0.12, heap: "#cba277", litter: 60, bits: ["#d8b890", "#9a7050"] },
  souk: { lay: "bricks", vary: 0.18, lip: 0.1, litter: 90, bits: ["#d8a040", "#b8503a", "#caa8c8"] },
  copper: { lay: "slabs", vary: 0.12, lip: 0.16, litter: 90, bits: ["#ffb060", "#5a3a28"] },
  andalus: { lay: "bricks", vary: 0.14, lip: 0.1, litter: 420, grass: true, bits: PETALS },
  artisans: { lay: "boards", vary: 0.2, lip: 0.12, litter: 60, bits: ["#d8c080", "#b09050"] },
  alhambra: { lay: "slabs", vary: 0.08, lip: 0.12, litter: 130, bits: ["#d8485a", "#f0a0a8", "#fbe0dc"] },
  atlas: { lay: "crazy", vary: 0.16, lip: 0.12, heap: SNOW_HEAP, litter: 40, bits: ["#e8f0f8"] },
  ghouta: { lay: "flags", vary: 0.12, lip: 0.12, litter: 190, bits: PETALS },
  medina: { lay: "tiles", vary: 0.2, lip: 0.14, litter: 50, bits: ["#d8b850", "#a8a0d8"] },
};

/**
 * The paving under arena point (ax, ay), into `out`: the stone's hash, the
 * distance to its joint (tiles), which way its nearest edge faces the sun
 * (1 the lit upper-left lips, -1 the shaded ones) and its own grain.
 */
function pavingAt(lay: Lay, ax: number, ay: number, seed: number, out: Stone): void {
  if (lay === "crazy") {
    voronoi(ax / 1.15, ay / 1.0, seed + 71);
    out.id = vorId;
    out.gap = vorEdge * 0.55;
    out.sun = vorSun;
    out.grain = 0;
    return;
  }
  const size = LAYS[lay]; // (read by index: this runs for every pixel)
  const sw = size[0];
  const sh = size[1];
  const v = ay / sh;
  const row = Math.floor(v);
  const off = row * size[2];
  const u = ax / sw + off - Math.floor(off) + 1;
  const col = Math.floor(u);
  const l = (u - col) * sw;
  const r = sw - l;
  const t = (v - row) * sh;
  const b = sh - t;
  // (The same stone as the last pixel, most of the time.)
  if (col !== out.col || row !== out.row) {
    out.col = col;
    out.row = row;
    out.id = hash2(col, row, seed + 5);
  }
  out.gap = Math.min(l, r, t, b);
  out.sun = Math.min(l, t) < Math.min(r, b) ? 1 : -1;
  // Boards carry their grain; slabs (marble, copper sheet) a faint slanting vein.
  out.grain = 0;
  if (lay === "boards") out.grain = wave(t * 46 + wave(ax * 1.7 + out.id * 40) * 2.2) * 0.03;
  else if (lay === "slabs") {
    const q = wave(ax * 1.4 + ay * 2.1 + wave(ax * 2.6 + out.id * 9) * 1.5);
    const q2 = q * q;
    const q4 = q2 * q2;
    out.grain = q4 * q4 * q4 * q4 * q4 * q4 * 0.05;
  }
}

/** A stone as pavingAt finds it: its hash, its joint, its sunny side, its grain (and which one it was, to know it again). */
interface Stone {
  id: number;
  gap: number;
  sun: number;
  grain: number;
  col: number;
  row: number;
}
/** Width, height and shift from row to row of each laying's stones (tiles). */
const LAYS = { flags: [1.5, 1, 0.5], slabs: [2, 2, 0], bricks: [0.9, 0.5, 0.5], tiles: [1, 1, 0], boards: [2.4, 0.4, 0.37] } as const;

/**
 * Golden Age courtyard (art bible section 3): the look's own paving
 * (GOLDEN_FLOORS), zellige border bands round the court and along the canal
 * (round medallions ringed in gold strapwork, with lozenges between them, in
 * the look's tile colours: bandMotif), packed ochre sand lanes between
 * dressed kerbs. The round floor emblems are 3D inlays
 * (build.ts) at a quarter of their old contrast.
 */
function paintIslamic(look: ArenaLook, p: Paint, P: number, seed: number, rand: () => number): void {
  const Z = look.islamic!;
  const { w, h } = p;
  const buf = p.buf;
  const plaster = parseColor(Z.plaster);
  const medallionC = parseColor(Z.medallion);
  const diamondC = parseColor(Z.diamond);
  const strap = parseColor(Z.strap);
  const turq: RGB = [0.1, 0.64, 0.63];
  // Tile colours at full glaze for the borders (the floor field is calm).
  const medTile = mix3(plaster, medallionC, 0.85);
  const diaTile = mix3(plaster, diamondC, 0.8);
  const grout = mul3(plaster, 0.86);

  // 1) The court's own paving (GOLDEN_FLOORS) in big soft sun and cool
  // shade: every stone has its own tone, a lip lit from the upper left, a
  // shaded one opposite and a joint between them.
  const floor = GOLDEN_FLOORS[look.id] ?? GOLDEN_FLOORS.courtyard;
  const lightF = lightField(w, h, P, seed);
  const bigF = new NoiseField(w, h, 8, P, 2.6, seed);
  const smallF = new NoiseField(w, h, 3, P, 0.35, seed + 7);
  const wobF = new NoiseField(w, h, 3, P, 0.5, seed + 9);
  // Blown sand and snow gather along the walls, the towers' corners and the canal; the open middle, where troops walk, stays swept.
  const blown = floor.heap ? bentField(w, h, P, seed + 61, 3) : null;
  const heapF = blown && new Field(w, h, 4, (x, y) => {
    const ax = x / P;
    const ay = y / P;
    const swept = smoothstep(1.4, 3.6, Math.min(ax, ARENA_WIDTH - ax)) * smoothstep(1.2, 3.2, Math.min(ay, ARENA_HEIGHT - ay, Math.abs(ay - RIVER_Y)));
    return blown.at(Math.min(w, x), Math.min(h, y)) - 0.46 * swept + 0.03;
  });
  const heapSlope = heapF && slopeField(w, h, (x, y) => heapF.at(Math.min(w, x), Math.min(h, y)) + (wobF.at(Math.min(w, x), Math.min(h, y)) - 0.5) * 0.08);
  const heapC = floor.heap ? parseColor(floor.heap) : grout;
  const stone: Stone = { id: 0, gap: 0, sun: 0, grain: 0, col: NaN, row: NaN };
  let warmOf = NaN;
  let warm = 0;
  const lits = new RowOf(lightF, w);
  const bigs = new RowOf(bigF, w);
  const smalls = new RowOf(smallF, w);
  const wobs = new RowOf(wobF, w);
  const heaps = heapF && new RowOf(heapF, w);
  const slopes = heapSlope && new RowOf(heapSlope, w);
  for (let y = 0; y < h; y++) {
    const ay = (y + 0.5) / P;
    lits.go(y);
    bigs.go(y);
    smalls.go(y);
    wobs.go(y);
    heaps?.go(y);
    slopes?.go(y);
    for (let x = 0; x < w; x++) {
      const ax = (x + 0.5) / P;
      pavingAt(floor.lay, ax, ay, seed, stone);
      const lit = lits.at[x];
      let f = (1 + (stone.id - 0.5) * floor.vary) * (1 + (bigs.at[x] - 0.5) * 0.07) * (1 + (smalls.at[x] - 0.5) * 0.05) * (1 + stone.grain);
      if (stone.id !== warmOf) {
        warmOf = stone.id;
        warm = (hash2(Math.floor(stone.id * 9973), 3, seed) - 0.5) * 0.05;
      }
      let r = plaster[0] * (1 + warm);
      let g = plaster[1];
      let b = plaster[2] * (1 - warm);
      let joint = 0;
      if (stone.gap < 0.085) {
        // The lit or shaded lip, then the joint itself.
        f *= 1 + stone.sun * (1 - smoothstep(0.035, 0.085, stone.gap)) * floor.lip;
        joint = 1 - smoothstep(0.012, 0.035, stone.gap);
        r += (grout[0] * 0.82 - r) * joint * 0.85;
        g += (grout[1] * 0.82 - g) * joint * 0.85;
        b += (grout[2] * 0.86 - b) * joint * 0.85;
      }
      if (heaps && slopes) {
        // Blown sand or snow: it fills the joints first, then lies over the stones in low drifts.
        const n = heaps.at[x] + (wobs.at[x] - 0.5) * 0.08;
        const k = Math.min(1, smoothstep(0.53, 0.6, n) + joint * smoothstep(0.34, 0.5, n)) * 0.86;
        if (k > 0) {
          const slope = slopes.at[x];
          const hf = 1 + Math.max(-0.1, Math.min(0.14, slope * 1.3)) + wave(ay * 14 + ax * 3 + n * 26) * 0.035;
          f += (hf - f) * k;
          r += (heapC[0] - r) * k;
          g += (heapC[1] - g) * k;
          b += (heapC[2] - b) * k;
        }
      }
      const k = (y * w + x) * 3;
      buf[k] = r * f;
      buf[k + 1] = g * f;
      buf[k + 2] = b * f;
      sunTint(buf, k, lit, floor.heap === SNOW_HEAP ? 0.4 : floor.heap ? 0.55 : 0.8); // (full cool shade on honey stone and sand turned olive)
    }
  }
  calmFloor(p, P, 0.978 * lum3(plaster[0], plaster[1], plaster[2]));
  // Small life on the stones: petals, grass in the joints, chips.
  const s = P / 48;
  for (let i = 0; i < floor.litter * 3; i++) {
    const ax = rand() * ARENA_WIDTH;
    const ay = rand() * ARENA_HEIGHT;
    if (!openTurf(ax, ay, 0.1)) continue;
    const x = ax * P;
    const y = ay * P;
    if (floor.grass) {
      pavingAt(floor.lay, ax, ay, seed, stone);
      if (stone.gap > 0.05) continue;
      p.disc(x + 1.5 * s, y, 4.5 * s, mul3(plaster, 0.5), 0.3, 0.5);
      for (let k = 0; k < 5; k++) {
        const lean = (k - 2) * 0.28 + 0.1;
        const len = (4 + rand() * 4) * s;
        p.line(x + (k - 2) * s, y, x + (k - 2) * s + Math.sin(lean) * len, y - Math.cos(lean) * len, 0.8 * s, k % 2 ? [0.5, 0.68, 0.3] : [0.3, 0.5, 0.24], 0.9);
      }
    } else {
      const rot = rand() * Math.PI;
      const r = (2 + rand() * 1.4) * s;
      p.disc(x + 1 * s, y + 1.3 * s, r, mul3(plaster, 0.4), 0.4, 0.55, rot);
      p.disc(x, y, r, parseColor(floor.bits[Math.floor(rand() * floor.bits.length)]), 0.9, 0.55, rot);
    }
  }

  // 2) Zellige border bands: the court's edge and both canal banks.
  const band = ZELLIGE_BAND;
  const cell = band * P; // one medallion per band height
  const strapW = P * 0.03;
  const ivory = mix3(plaster, [1, 0.98, 0.92], 0.35);
  const inner = Math.ceil(band * P);
  for (let y = 0; y < h; y++) {
    const ay = (y + 0.5) / P;
    // Distance into the band: along the canal's banks the whole row lies in it, elsewhere only its two ends do.
    const dc = Math.abs(ay - RIVER_Y) - RIVER_HALF_WIDTH;
    const canal = dc >= 0 && dc < band * 0.75;
    const row = canal || ay < band || ay > ARENA_HEIGHT - band;
    for (let x = 0; x < w; x++) {
      if (!row && x === inner) x = w - inner;
      const ax = (x + 0.5) / P;
      const dEdge = Math.min(ax, ARENA_WIDTH - ax, ay, ARENA_HEIGHT - ay);
      const d = dEdge < band ? dEdge : canal ? dc : -1;
      if (d < 0) continue;
      const i = y * w + x;
      // Band ground: a glazed ivory tile.
      p.blend(i, ivory, 0.92);
      // Round medallions with a heart, and lozenges between them, on a grid aligned to the band.
      const m = bandMotif(x + 0.5, y + 0.5, cell);
      if (m.medallion < 0.5) p.blend(i, medTile, Math.min(1, 0.5 - m.medallion) * 0.95);
      if (m.heart < 0.5) p.blend(i, diaTile, Math.min(1, 0.5 - m.heart) * 0.9);
      if (m.lozenge < 0.5) p.blend(i, diaTile, Math.min(1, 0.5 - m.lozenge) * 0.9);
      // The gold strap rings each medallion; a thin plaster ring sets its heart off.
      const se = Math.abs(m.medallion) - strapW;
      if (se < 0.5) p.blend(i, strap, Math.min(1, 0.5 - se) * 0.75);
      const ring = Math.abs(m.heart - strapW * 2.2) - strapW * 0.8;
      if (ring < 0.5 && m.medallion < 0) p.blend(i, plaster, Math.min(1, 0.5 - ring) * 0.55);
      // Gold fillets frame the band; a turquoise rule runs inside them.
      const edgeIn = Math.abs(d - (d < band * 0.5 ? 0.04 : band - 0.04));
      if (edgeIn < 0.03) p.blend(i, strap, 0.9 * (1 - edgeIn / 0.03));
      const rule = Math.abs(d - band * 0.12);
      if (rule < 0.025 && d < band) p.blend(i, turq, 0.55 * (1 - rule / 0.025));
    }
  }

  // 3) Lanes of packed ochre sand from each bridge to its side tower, laid
  // a finger below the stones: the sunny edge shades in, the far one catches
  // light, and the sand spills over it in soft tongues.
  const laneC = parseColor(Z.lane);
  const wear = parseColor(Z.laneWear);
  const dirtF = new NoiseField(w, h, 3, P, 0.5, seed + 41);
  const patchF = new NoiseField(w, h, 4, P, 0.62, seed + 43);
  const wearF = wearField(w, h, P);
  const hw = 0.95;
  const top = ROW_Y[0];
  const bottom = ROW_Y[1];
  for (const bx of BRIDGE_XS) {
    for (let y = Math.floor(top * P); y < Math.ceil(bottom * P); y++) {
      const ay = (y + 0.5) / P;
      if (Math.abs(ay - RIVER_Y) < RIVER_HALF_WIDTH + band * 0.75) continue;
      for (let x = Math.floor((bx - hw - 0.7) * P); x < Math.ceil((bx + hw + 0.7) * P); x++) {
        const ax = (x + 0.5) / P;
        const d = Math.abs(ax - bx);
        const dIn = hw + (wobF.at(x, y) - 0.5) * 0.1 - d;
        const bare = smoothstep(0, 0.2, patchF.at(x, y) - 0.6 - Math.max(0, -dIn) * 0.5 + wearF.at(x, y) * 0.3) * 0.7;
        const cover = Math.max(1 - smoothstep(-0.04, 0.04, -dIn), bare);
        if (cover <= 0.01) continue;
        const i = y * w + x;
        p.blend(i, mul3(laneC, (0.9 + dirtF.at(x, y) * 0.16 + (patchF.at(x, y) - 0.5) * 0.1) * (1.03 - smoothstep(0.1, hw, d) * 0.1)), cover * 0.96);
        if (dIn < 0) continue;
        const rut = Math.abs(d - 0.38 + Math.sin(ay * 1.7) * 0.05);
        if (rut < 0.08) p.blend(i, wear, 0.24 * (1 - rut / 0.08));
        if (ax < bx && dIn < 0.17) p.shade(i, 1 - 0.36 * (1 - dIn / 0.17));
        else if (ax > bx && dIn < 0.07) p.scale(i, 1.14);
      }
    }
    // Pebbles in the sand, and a dressed kerb of short stones down both sides.
    for (let i = 0; i < 60; i++) {
      const ax = bx + (rand() - 0.5) * hw * 1.6;
      const ay = top + rand() * (bottom - top);
      if (Math.abs(ay - RIVER_Y) < RIVER_HALF_WIDTH + band) continue;
      const r = (1 + rand() * 1.3) * s;
      p.disc(ax * P + r * 0.4, ay * P + r * 0.5, r, mul3(wear, 0.6), 0.5, 0.75);
      p.disc(ax * P, ay * P, r, mix3(laneC, [1, 0.96, 0.86], 0.4), 0.8, 0.75);
    }
    const kerbA = mix3(plaster, [0.7, 0.63, 0.52], 0.55);
    const kerbB = mix3(plaster, [0.86, 0.8, 0.68], 0.5);
    for (const side of [-1, 1]) {
      for (let ay = top; ay < bottom; ) {
        const len = 0.2 + rand() * 0.2;
        const at = ay + len / 2;
        ay += len + 0.035;
        if (Math.abs(at - RIVER_Y) < RIVER_HALF_WIDTH + band || insideApron(bx, at)) continue;
        if (rand() < 0.1) continue; // one has worn away
        const x = (bx + side * (hw + 0.09 + (rand() - 0.5) * 0.03)) * P;
        const hh = (len / 2) * P;
        const hx = 0.07 * P;
        const c = mul3(rand() < 0.5 ? kerbA : kerbB, 0.92 + rand() * 0.14);
        p.rect(x + 1.8 * s, at * P + 1.4 * s, hx, hh, mul3(plaster, 0.4), 0.55);
        p.rect(x, at * P, hx, hh, c, 0.97);
        p.rect(x - hx * 0.55, at * P - hh * 0.1, hx * 0.3, hh * 0.8, [1, 0.98, 0.9], 0.3);
      }
    }
  }
}

/** Ambient occlusion: towers, bridge ends, river lips and the court's walls. */
function paintOcclusion(p: Paint, P: number): void {
  const { w, h } = p;
  // Where the court meets its edging.
  const edge = 1.1;
  const band = Math.ceil(edge * P);
  for (let y = 0; y < h; y++) {
    const ay = (y + 0.5) / P;
    const inner = y >= band && y < h - band;
    for (let x = 0; x < w; x++) {
      if (inner && x === band) x = w - band; // skip the middle of the court
      const ax = (x + 0.5) / P;
      const d = Math.min(ax, ARENA_WIDTH - ax, ay, ARENA_HEIGHT - ay);
      if (d < edge) {
        const t = 1 - d / edge;
        p.shade(y * w + x, 1 - 0.18 * t * t);
      }
    }
  }
  // Contact shade round all six towers: dark where the stone meets the
  // ground and gone within half a tile (the sun's own cast shadow does the
  // rest; a wide soft ring read as a smudge).
  for (const side of ["player", "enemy"] as const) {
    for (const t of towerSpots(side)) {
      const half = TOWER_FOOTPRINT[t.kind];
      const reach = 0.52;
      const x0 = Math.floor((t.x - half - reach) * P);
      const x1 = Math.ceil((t.x + half + reach) * P);
      const y0 = Math.floor((t.y - half - reach) * P);
      const y1 = Math.ceil((t.y + half + reach) * P);
      for (let y = Math.max(0, y0); y < Math.min(h, y1); y++) {
        const ay = (y + 0.5) / P;
        for (let x = Math.max(0, x0); x < Math.min(w, x1); x++) {
          const ax = (x + 0.5) / P;
          // Rounded-square distance outside the platform (corner radius 0.6).
          const qx = Math.abs(ax - t.x) - half + 0.6;
          const qy = Math.abs(ay - t.y) - half + 0.6;
          const mx = qx > 0 ? qx : 0;
          const my = qy > 0 ? qy : 0;
          const out = Math.sqrt(mx * mx + my * my) + Math.min(Math.max(qx, qy), 0) - 0.6;
          const fall = 1 - smoothstep(0, reach, out);
          const ao = out <= 0 ? 0.48 : 0.42 * fall * fall;
          if (ao > 0.001) p.shade(y * w + x, 1 - ao);
        }
      }
    }
  }
  // River lips and the bridge ends.
  const lipTop = RIVER_Y - RIVER_HALF_WIDTH;
  const lipBottom = RIVER_Y + RIVER_HALF_WIDTH;
  for (let y = Math.floor((lipTop - 0.7) * P); y < Math.ceil((lipBottom + 0.7) * P); y++) {
    const ay = (y + 0.5) / P;
    const d = Math.max(lipTop - ay, ay - lipBottom);
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (d < 0) p.scale(i, 0.5); // the river bed under the water
      else if (d < 0.7) {
        const t = 1 - d / 0.7;
        p.shade(i, 1 - 0.24 * t * t);
      }
    }
  }
  for (const bx of BRIDGE_XS) {
    for (const ey of [RIVER_Y - BRIDGE_REACH, RIVER_Y + BRIDGE_REACH]) {
      const rx = 1.5;
      const ry = 0.55;
      for (let y = Math.floor((ey - ry) * P); y < Math.ceil((ey + ry) * P); y++) {
        const ay = (y + 0.5) / P;
        for (let x = Math.floor((bx - rx) * P); x < Math.ceil((bx + rx) * P); x++) {
          const ax = (x + 0.5) / P;
          const q = Math.sqrt(((ax - bx) / rx) ** 2 + ((ay - ey) / ry) ** 2);
          if (q < 1) p.shade(y * w + x, 1 - 0.2 * (1 - q) * (1 - q * 0.5));
        }
      }
    }
  }
}

/**
 * After rain (round 13): the street arenas' puddles, painted, for the levels
 * that draw no reflections (mirror.ts puts the live ones over them, on the
 * same shores). A dark evening sky with soft clouds in it, the garlands'
 * lights with their long streaks, a bright rim on the far side.
 */
function paintPuddles(look: ArenaLook, p: Paint, P: number, seed: number): void {
  const wet = wetness(look);
  if (!wet.street) return;
  const { w, h } = p;
  const depth = new Field(w, h, 6, (x, y) => puddleAt(look, x / P - ARENA_WIDTH / 2, y / P - ARENA_HEIGHT / 2));
  // Noise is slow to make, and only the water and its edge need any.
  const noise = (step: number, sx: number, sy: number, s: number): Field =>
    new Field(w, h, step, (x, y) => (depth.at(Math.min(x, w - 1), Math.min(y, h - 1)) > 0.15 ? vnoise((x / P) * sx, (y / P) * sy, seed + s) : 0.5));
  const cloud = noise(8, 1 / 1.6, 1 / 1.6, 91);
  const fine = noise(4, 2.5, 2.5, 93);
  const glints = noise(4, 1 / 1.3, 5.2, 95);
  const [low, high] = wet.sky.map((c) => mix3(hexRGB(c), [0.6, 0.6, 0.66], 0.12));
  // The King's castle in the big puddle before him: pale walls between two roofs, much blurred.
  const wall = mix3(hexRGB(look.tower.platformEnemy), [0.9, 0.75, 0.6], 0.4);
  const lamps = (look.lanterns ?? [look.torch]).map(hexRGB);
  const mean = lum3(...(parseColor(look.islamic?.plaster ?? look.floor.a).slice(0, 3) as RGB));
  const ds = new RowOf(depth, w);
  const cover = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    ds.go(y);
    const kz = Math.abs((y + 0.5) / P - ARENA_HEIGHT / 2);
    const row = smoothstep(6.6, 7.4, kz) * (1 - smoothstep(10.2, 11.2, kz)) * 0.42;
    for (let x = 0; x < w; x++) {
      const at = ds.at[x];
      if (at < 0.36) continue;
      const i = y * w + x;
      const k = i * 3;
      const rough = fine.at(x, y);
      const rel = lum3(p.buf[k], p.buf[k + 1], p.buf[k + 2]) / mean - 1;
      const d = at + (rough - 0.5) * 0.12 - Math.max(-1, Math.min(1, rel)) * 0.12;
      if (d < 0.47) p.shade(i, 1 - 0.24 * smoothstep(0.36, 0.47, d));
      if (d <= 0.475) continue;
      const water = smoothstep(0.475, 0.525, d);
      const deep = smoothstep(0.5, 0.75, d);
      const castle = row > 0 ? row * (1 - smoothstep(1.2, 1.9, Math.abs((x + 0.5) / P - ARENA_WIDTH / 2) + (rough - 0.5) * 0.7)) : 0;
      const a = water * (0.72 + 0.24 * deep);
      cover[i] = a * 255;
      const sky = mix3(low, high, 0.1 + smoothstep(0.35, 0.7, cloud.at(x, y)) * 0.65);
      p.blend(i, castle > 0 ? mix3(sky, wall, castle) : sky, a);
      if (d < 0.565 && y + 14 < h && depth.at(x, y + 14) > at) p.blend(i, [0.86, 0.9, 1], (1 - smoothstep(0, 0.035, Math.abs(d - 0.53))) * 0.55);
      else if (d > 0.56) {
        const glint = glints.at(x, y);
        if (glint > 0.74) p.blend(i, [0.86, 0.9, 1], smoothstep(0.74, 0.79, glint) * smoothstep(0.56, 0.7, d) * 0.5);
      }
    }
  }
  // The garlands' lamps, each over its own few tiles.
  GARLAND.forEach(([gx, gz], n) => {
    const lamp = lamps[n % lamps.length];
    const [cx, cy] = [(gx + ARENA_WIDTH / 2) * P, (gz + ARENA_HEIGHT / 2) * P];
    for (let y = Math.max(0, Math.floor(cy - 0.9 * P)); y < Math.min(h, cy + 1.8 * P); y++) {
      const dy = (y + 0.5 - cy) / P;
      const down = 0.52 * Math.exp(-Math.abs(dy) * (dy > 0 ? 1.7 : 3.4));
      for (let x = Math.max(0, Math.floor(cx - 0.45 * P)); x < Math.min(w, cx + 0.45 * P); x++) {
        const i = y * w + x;
        if (cover[i] === 0) continue;
        const dx = (x + 0.5 - cx) / P;
        const a = ((down * Math.exp(-dx * dx * 22) + (dx * dx + dy * dy < 0.018 ? 0.7 : 0)) * cover[i]) / 255;
        for (let q = 0; q < 3; q++) p.buf[i * 3 + q] += lamp[q] * a;
      }
    }
  });
}

/**
 * The painter, as an object so tests can spy on it. `paint` always paints;
 * `groundImage` below goes through the cache.
 */
export const groundPainter = {
  paint(look: ArenaLook, islamic: boolean): GroundImage {
    const P = GROUND_PX;
    const p = new Paint(ARENA_WIDTH * P, ARENA_HEIGHT * P);
    const seed = hashString(`${islamic ? "islamic" : "classic"}:${look.id}`);
    const rand = rng(seed);
    if (islamic && look.islamic) {
      paintIslamic(look, p, P, seed, rand);
      // The towers' aprons: the town's pale limewashed stone, so the keeps stand on a clean plinth, not a dark pad.
      const c = mix3(parseColor(look.islamic.plaster), parseColor(look.islamic.town.plaster), 0.7).map((v) => Math.round(v * 255));
      const stone = (c[0] << 16) | (c[1] << 8) | c[2];
      paintAprons(p, P, seed, stone);
    } else {
      paintClassic(look, p, P, seed, rand);
      paintBanks(look, p, P, seed, rand);
      const lane = parseColor(look.floor.lane);
      const laneHex = (Math.round(lane[0] * 255) << 16) | (Math.round(lane[1] * 255) << 8) | Math.round(lane[2] * 255);
      paintAprons(p, P, seed, mixHex(mixHex(look.tower.platformPlayer, look.tower.plinth, 0.45), laneHex, APRON_TO_LANE));
    }
    paintPuddles(look, p, P, seed);
    paintOcclusion(p, P);
    return p.toImage(P);
  },
};

const CACHE_MAX = 4;
const cache = new Map<string, GroundImage>();

/** The look's floor image, painted once and then served from a small LRU. */
export function groundImage(look: ArenaLook, islamic: boolean): GroundImage {
  const key = `${islamic ? "i" : "c"}:${look.id}`;
  const hit = cache.get(key);
  if (hit) {
    cache.delete(key);
    cache.set(key, hit);
    return hit;
  }
  const img = groundPainter.paint(look, islamic);
  cache.set(key, img);
  while (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value!);
  return img;
}

/** Forget every cached floor (tests). */
export function clearGroundCache(): void {
  cache.clear();
}

/**
 * The floor as a mipmapped, anisotropic texture. Row 0 of the image is
 * arena y = 0, which sits at v = 0, so the mesh's UVs must run v = 0 at
 * the enemy back line (see build.ts).
 */
export function groundTexture(look: ArenaLook, islamic: boolean, anisotropy: number): THREE.DataTexture {
  const img = groundImage(look, islamic);
  const tex = new THREE.DataTexture(img.data, img.width, img.height, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}
