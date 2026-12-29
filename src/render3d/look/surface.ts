/**
 * Surfaces you can almost feel: stone blocks with worn edges, planks with
 * grain and nails, hammered and scratched metal, glazed tiles, limewashed
 * plaster. All painted in code, once, into one small texture that every toon
 * material shares; no pictures, no new shapes, no extra draw.
 *
 * One texture, eight square sheets (a texture array, 128 px each, tileable):
 *   red, green  the slope of the surface (its bumps, as a normal map)
 *   blue        wear: over 0.5 a worn, lighter edge; under 0.5 a joint, a corner, dirt
 *   alpha       on shiny sheets, how well this spot shines (a joint or rust does not);
 *               on stone, how much damage it takes before this spot chips
 *
 * A piece says what it is made of by one number per vertex (SURF), and its UV
 * says where on the sheet it lies (boxUv lays it out in world units, so
 * courses and boards keep one size everywhere). The shader (installSurface)
 *   - tilts the normal, so the toon light bands bend round a brick or a board;
 *   - paints its lit and shaded edges with one fixed drawn light, upper left;
 *   - reflects a small drawn sky on metal and glaze: an evening skyline, one
 *     long cloud, a soft window of light. It drifts very slowly.
 * Everything stays under the bloom line (litClampGlsl).
 *
 * It holds still: the sheets have mip maps, which fade every slope to flat
 * and every tone to plain as a surface gets small, so nothing can crawl.
 *
 * Who gets it (quality.ts `surfaces`): 2 (everything) at L0 and L1; 1 at L2:
 * the castles' stones and tiles without the bent normal and the chips, and
 * the shine of metal; the scenery stays plain. 0 below: the shaders are then
 * the old ones, to the letter. See surfaceTier for a step down in a battle.
 */
import * as THREE from "three";
import { currentQuality } from "../quality";
import { reducedMotion } from "../../ui/prefs";
import { litClampGlsl } from "./material";

/** What a piece is made of (one number per vertex). `mark` is flat paint and stays flat. */
export const SURF = {
  none: 0,
  /** Big dressed blocks: castle walls. */
  stone: 1,
  mark: 2,
  /** Round roof tiles, glazed in the team's colour. */
  roof: 3,
  /** The Golden Age's glazed tile band. */
  band: 4,
  wood: 5,
  gold: 6,
  iron: 7,
  /** Worn paving, plinths and trims: no joints, soft chips. */
  worn: 8,
  plaster: 9,
  cloth: 10,
  /** Domes laid in small glazed tiles. */
  dome: 11,
  /** Small bricks: chimneys, corners, a wall whose plaster has gone. */
  brick: 12,
  /** One cut stone, or a row of them (blockUv): merlons, steps, kerbs. */
  cut: 13,
} as const;
export type Surf = (typeof SURF)[keyof typeof SURF];

/** Side of a sheet in texels, and how many there are. */
export const SHEET = 128;
const SHEETS = 8;
const BLOCKS = 0;
const PLANKS = 1;
const METAL = 2;
const WORN = 3;
const PLASTER = 4;
const TILES = 5;
const MOSAIC = 6;
const WEAVE = 7;

/**
 * Per SURF: the sheet, how strongly it bends the light, how strongly its
 * wear shows, and its shine (over 0 a glaze: a pale light lies on top; under
 * 0 a metal: it takes the metal's own colour).
 */
const KIT: readonly (readonly [number, number, number, number])[] = [
  [WORN, 0, 0, 0],
  [BLOCKS, 1.1, 0.34, 0],
  [WORN, 0, 0, 0],
  [TILES, 0.9, 0.3, 0.55],
  [MOSAIC, 0, 0, 0.3],
  [PLANKS, 1, 0.42, 0],
  [METAL, 0.4, 0.2, -1],
  [METAL, 0.7, 0.45, -0.7],
  [WORN, 0.9, 0.3, 0],
  [PLASTER, 0.8, 0.5, 0],
  [WEAVE, 0.3, 0.14, 0],
  [MOSAIC, 0.6, 0.2, 0.75],
  [BLOCKS, 1.1, 0.4, 0],
  [BLOCKS, 0.9, 0.3, 0],
];

/** World units one sheet covers, per SURF (boxUv). A course of stone is a sixth of a sheet, a board a fifth. */
const SPAN: readonly number[] = [1, 2, 1, 1, 1, 0.85, 0.9, 0.9, 1.5, 2.2, 0.6, 0.9, 0.9, 1];

/** Uniforms every surface shares: one texture, one strength, one slow clock. */
export const SURFACE_UNIFORMS = {
  uSurfTex: { value: null as THREE.DataArrayTexture | null },
  uSurfKit: { value: KIT.map((k) => new THREE.Vector4(...k)) },
  /** 1 on, 0 off (a battle that stepped down to L3 or L4 keeps its shaders and pays for one test). */
  uSurfOn: { value: 1 },
  /** The drawn sky's clock (radians); it stands still under reduced motion. */
  uSurfT: { value: 0 },
};

// ---- Painting -------------------------------------------------------------------

// Everything below is measured on a sheet D wide; it is painted S texels wide.

type Field = Float32Array;
const D = 256;
const S = SHEET;
/** Drawing units in a texel. */
const K = D / S;
const wrap = (v: number, n = D): number => ((v % n) + n) % n;
const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const step = (a: number, b: number, x: number): number => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

function random(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Add tileable soft noise to `out`: `cu` x `cv` cells over the sheet, -amp..amp. */
function noise(out: Field, cu: number, cv: number, amp: number, rand: () => number): void {
  const g = new Float32Array(cu * cv);
  for (let i = 0; i < g.length; i++) g[i] = (rand() * 2 - 1) * amp;
  for (let y = 0; y < S; y++) {
    const fy = (y / S) * cv;
    const y0 = Math.floor(fy);
    const ty = step(0, 1, fy - y0);
    const a = y0 * cu;
    const b = ((y0 + 1) % cv) * cu;
    let last = -1;
    let p = 0;
    let q = 0;
    for (let x = 0; x < S; x++) {
      const fx = (x / S) * cu;
      const x0 = Math.floor(fx);
      if (x0 !== last) {
        last = x0;
        const x1 = (x0 + 1) % cu;
        p = g[a + x0] + (g[b + x0] - g[a + x0]) * ty;
        q = g[a + x1] + (g[b + x1] - g[a + x1]) * ty;
      }
      const tx = fx - x0;
      out[y * S + x] += p + (q - p) * tx * tx * (3 - 2 * tx);
    }
  }
}

/** Run `put(i, x, y)` over every texel. */
function each(put: (i: number, x: number, y: number) => void): void {
  for (let j = 0; j < S; j++) for (let k = 0; k < S; k++) put(j * S + k, (k + 0.5) * K, (j + 0.5) * K);
}

/** Run `put(i, distance, along)` over the texels within `reach` of the segment a-b (tileable). */
function segment(ax: number, ay: number, bx: number, by: number, reach: number, put: (i: number, d: number, t: number) => void): void {
  const dx = bx - ax;
  const dy = by - ay;
  const l2 = dx * dx + dy * dy || 1;
  const j1 = Math.ceil((Math.max(ay, by) + reach) / K);
  const i1 = Math.ceil((Math.max(ax, bx) + reach) / K);
  for (let j = Math.floor((Math.min(ay, by) - reach) / K); j <= j1; j++) {
    const y = (j + 0.5) * K - ay;
    const row = wrap(j, S) * S;
    for (let i = Math.floor((Math.min(ax, bx) - reach) / K); i <= i1; i++) {
      const x = (i + 0.5) * K - ax;
      const t = clamp01((x * dx + y * dy) / l2);
      const ex = x - dx * t;
      const ey = y - dy * t;
      const d2 = ex * ex + ey * ey;
      if (d2 < reach * reach) put(row + wrap(i, S), Math.sqrt(d2), t);
    }
  }
}

/** A nearly straight split with small kinks (never a zigzag, which reads as a letter), and one short splinter. */
function crack(rand: () => number, x: number, y: number, angle: number, len: number, width: number, put: (i: number, d: number, w: number) => void): void {
  const steps = 4;
  for (let k = 0; k < steps; k++) {
    const a = angle + (rand() - 0.5) * 0.7;
    const nx = x + (Math.cos(a) * len) / steps;
    const ny = y + (Math.sin(a) * len) / steps;
    const w = width * (1 - (k / steps) * 0.6);
    segment(x, y, nx, ny, w * 2.4, (i, d) => put(i, d, w));
    if (k === 1) {
      const s = a + (rand() < 0.5 ? 0.8 : -0.8);
      segment(nx, ny, nx + Math.cos(s) * len * 0.24, ny + Math.sin(s) * len * 0.24, w * 1.5, (i, d) => put(i, d, w * 0.6));
    }
    x = nx;
    y = ny;
  }
}

/** One sheet while it is painted: height (any scale), wear (0.5 plain) and the alpha channel's mask. */
interface Sheet {
  h: Field;
  wear: Field;
  a: Field;
}

/** Blocks in a course and courses in a sheet (towerCraft.ts paints the same walls in colour). */
export const BLOCK_COURSES = 6;
export const BLOCK_ROW = 4;

/** Damage chips: how much damage (0..1) breaks them, kept in the alpha of stone. */
function chips(s: Sheet, rand: () => number, spots: [number, number, number][], cracks: [number, number, number, number][]): void {
  s.a.fill(1);
  for (const [x, y, r] of spots) {
    const at = 0.22 + rand() * 0.5;
    segment(x, y, x + (rand() - 0.5) * r, y + (rand() - 0.5) * r * 0.5, r * 1.6, (i, d) => {
      s.a[i] = Math.min(s.a[i], at + (0.42 * d) / r);
    });
  }
  for (const [x, y, angle, len] of cracks) {
    const at = 0.2 + rand() * 0.45;
    crack(rand, x, y, angle, len, 5, (i, d, w) => {
      s.a[i] = Math.min(s.a[i], at + (0.3 * d) / w);
    });
  }
}

const PAINT: ((s: Sheet, rand: () => number) => void)[] = [];

PAINT[BLOCKS] = ({ h, wear, a }, rand) => {
  // Round-shouldered blocks, each a little higher, darker or tilted than the next.
  const ch = D / BLOCK_COURSES;
  const bw = D / BLOCK_ROW;
  const rough = new Float32Array(S * S);
  noise(rough, 16, 16, 1, rand);
  const own: number[][] = [];
  for (let i = 0; i < BLOCK_COURSES * BLOCK_ROW; i++) own.push([rand() - 0.5, rand() - 0.5, rand() - 0.5]);
  each((i, x, y) => {
    const r = Math.floor(y / ch);
    const fy = y - r * ch;
    // The colour sheet is painted from the top down: its odd courses are the even ones here.
    const shift = r % 2 ? 0 : bw / 2;
    const px = wrap(x - shift);
    const k = Math.floor(px / bw);
    const fx = px - k * bw;
    const n = rough[i];
    // Distance in from the block's edge, its corners rounded and its edge nibbled.
    const ex = Math.min(fx, bw - fx);
    const ey = Math.min(fy, ch - fy);
    const c = 11;
    const d = (ex < c && ey < c ? c - Math.hypot(c - ex, c - ey) : Math.min(ex, ey)) + n * 2.6;
    const o = own[r * BLOCK_ROW + k];
    h[i] = step(0.5, 9, d) * (9 + o[0] * 3) + n * 0.9 + (o[1] * fx) / 26;
    const edge = step(3, 6, d) * (1 - step(7, 14, d));
    wear[i] = 0.5 + (step(0.5, 5, d) - 1) * 0.5 + edge * 0.26 + o[2] * 0.34 + n * 0.08;
  });
  chips({ h, wear, a }, rand, [[0, 60, 15], [64, 0, 13], [160, 128, 16], [130, 213, 14], [215, 85, 12], [40, 130, 13]], [[60, 120, 1.3, 120], [200, 250, -1.8, 100]]);
};

PAINT[PLANKS] = ({ h, wear }, rand) => {
  // Five boards side by side, grain running up them, two nails at each end.
  const boards = 5;
  const bw = D / boards;
  const wave = new Float32Array(S * S);
  noise(wave, 10, 3, 1, rand);
  const own: number[][] = [];
  for (let i = 0; i < boards; i++) own.push([rand() - 0.5, rand() * 6.28, Math.floor(rand() * D)]);
  each((i, x, y) => {
    const k = Math.floor(x / bw);
    const fx = x - k * bw;
    const o = own[k];
    const end = Math.abs(wrap(y - o[2] + D / 2) - D / 2);
    const d = Math.min(fx, bw - fx, end);
    const grain = Math.sin(fx * 0.72 + wave[i] * 3.4 + o[1]);
    const line = step(0.55, 1, grain);
    h[i] = step(0.5, 7, d) * 9 - line * 1.6;
    wear[i] = 0.5 + (step(0.5, 5, d) - 1) * 0.5 + step(3, 7, d) * (1 - step(7, 14, d)) * 0.24 - line * 0.2 + o[0] * 0.3;
  });
  own.forEach((o, k) => {
    for (const [dx, dy] of [[0.3, 16], [0.7, 16], [0.3, -16], [0.7, -16]]) {
      const x = (k + dx) * bw;
      const y = o[2] + dy;
      segment(x, y, x, y, 7, (i, d) => {
        h[i] += (1 - step(2, 6, d)) * 5;
        wear[i] = 0.5 - (1 - step(3.5, 6.5, d)) * 0.42;
      });
    }
  });
};

/** How scratches lean (radians): all much the same way, so no two of them ever make a cross. */
export const SCRATCH_LEAN = [0.35, 0.95] as const;

PAINT[METAL] = ({ h, wear, a }, rand) => {
  // Hammered dents, long bright scratches, and warm rust gathered in a few spots.
  a.fill(1);
  const soft = new Float32Array(S * S);
  noise(soft, 6, 6, 1, rand);
  noise(h, 9, 9, 3.2, rand);
  for (let i = 0; i < S * S; i++) {
    const rust = step(0.42, 0.8, soft[i]);
    wear[i] = 0.5 - rust * 0.5;
    a[i] = 1 - rust;
  }
  for (let k = 0; k < 13; k++) {
    const x = rand() * D;
    const y = rand() * D;
    const t = SCRATCH_LEAN[0] + rand() * (SCRATCH_LEAN[1] - SCRATCH_LEAN[0]);
    const l = 40 + rand() * 90;
    const w = 1.6 + rand() * 1.8;
    segment(x, y, x + Math.cos(t) * l, y + Math.sin(t) * l, w * 2, (i, d, at) => {
      const m = (1 - step(w * 0.4, w * 1.6, d)) * Math.sin(Math.PI * clamp01(at * 0.9 + 0.05));
      h[i] -= m * 3;
      wear[i] = Math.max(wear[i], 0.5 + m * 0.5);
    });
  }
};

PAINT[WORN] = (s, rand) => {
  // Stone a thousand hands have touched: broad soft hollows, a few pale scuffs.
  const { h, wear } = s;
  noise(h, 4, 4, 9, rand);
  noise(h, 9, 9, 3, rand);
  noise(wear, 5, 5, 0.2, rand);
  for (let k = 0; k < 12; k++) {
    const x = rand() * D;
    const y = rand() * D;
    const r = 5 + rand() * 6;
    segment(x, y, x + r * 2.4, y + r * (rand() - 0.5), r, (i, d) => {
      const m = 1 - step(r * 0.2, r, d);
      h[i] -= m * 3;
      wear[i] += m * 0.2;
    });
  }
  chips(s, rand, [[40, 60, 16], [180, 90, 14], [120, 210, 18], [230, 180, 13]], [[80, 20, 1.2, 130], [170, 150, 0.4, 100], [20, 200, -0.7, 90]]);
};

PAINT[PLASTER] = ({ h, wear }, rand) => {
  // Limewash laid on with a trowel: long low sweeps, two hairline cracks,
  // and here and there it has come away from the bricks under it.
  noise(h, 4, 9, 4, rand);
  noise(h, 9, 22, 1.4, rand);
  noise(wear, 5, 4, 0.09, rand);
  noise(wear, 3, 14, 0.05, rand);
  for (const [x, y, t, l] of [[60, 30, 1.25, 130], [190, 150, 1.8, 110]]) {
    crack(rand, x, y, t, l, 1.7, (i, d, w) => {
      const m = 1 - step(w * 0.5, w * 1.6, d);
      h[i] -= m * 4;
      wear[i] = Math.min(wear[i], 0.5 - m * 0.3);
    });
  }
  const bare = new Float32Array(S * S).fill(1);
  for (const [x, y, r] of [[30, 40, 30], [70, 52, 24], [150, 205, 32], [186, 214, 22], [232, 112, 20]]) {
    segment(x, y, x + r * 0.5, y, r * 1.5, (i, d) => (bare[i] = Math.min(bare[i], d / r)));
  }
  const edge = new Float32Array(S * S);
  noise(edge, 18, 18, 0.2, rand);
  each((i, x, y) => {
    const r = Math.floor(y / 16);
    const d = bare[i] + edge[i];
    const gone = 1 - step(0.72, 0.8, d);
    if (gone > 0) {
      const fx = (x + (r % 2 ? 16 : 0)) % 32;
      const fy = y - r * 16;
      const brick = step(0.5, 4, Math.min(fx, 32 - fx, fy, 16 - fy));
      h[i] += gone * (brick * 6 - 9 - h[i]);
      wear[i] += gone * (0.06 + brick * 0.17 + ((r * 7 + Math.floor(((x + (r % 2 ? 16 : 0)) % D) / 32) * 5) % 4) * 0.03 - wear[i]);
    }
    // A pale broken lip round the hole.
    wear[i] += step(0.78, 0.82, d) * (1 - step(0.84, 0.95, d)) * 0.2;
  });
};

PAINT[TILES] = ({ h, wear, a }, rand) => {
  // Four round tiles across, four courses up: a barrel with a rounded lip, its shine broken at the joints.
  const t = D / 4;
  const own = Array.from({ length: 16 }, () => rand() - 0.5);
  each((i, x, y) => {
    const r = Math.floor(y / t);
    const v = (y - r * t) / t;
    const k = Math.floor(x / t);
    const u = ((x - k * t) / t) * 2 - 1;
    const round = Math.sqrt(Math.max(0, 1 - u * u * 0.94));
    // The lip hangs lower in the middle of a tile than at its sides.
    const lip = step(0, 0.16, v - (1 - round) * 0.2);
    const o = own[r * 4 + k];
    h[i] = round * 26 * (0.75 + 0.25 * lip) + (1 - v) * 6 * lip;
    wear[i] = 0.5 + (step(0, 0.3, 1 - Math.abs(u)) - 1) * 0.5 + (lip - 1) * 0.3 + o * 0.3 + step(0.12, 0.2, v) * (1 - step(0.2, 0.36, v)) * 0.12;
    a[i] = step(0.04, 0.3, 1 - Math.abs(u)) * lip;
  });
};

PAINT[MOSAIC] = ({ h, wear, a }, rand) => {
  // Small square glazed tiles, no two laid quite level, so a light breaks up over them.
  const n = 8;
  const t = D / n;
  const own = Array.from({ length: n * n }, () => [rand() - 0.5, rand() - 0.5, rand() - 0.5]);
  each((i, x, y) => {
    const r = Math.floor(y / t);
    const k = Math.floor(x / t);
    const u = x - k * t;
    const v = y - r * t;
    const d = Math.min(u, t - u, v, t - v);
    const o = own[r * n + k];
    const in_ = step(0.5, 4, d);
    h[i] = in_ * 4 + (o[0] * u + o[1] * v) * 0.3;
    wear[i] = 0.5 + (in_ - 1) * 0.4 + o[2] * 0.34;
    a[i] = in_ * (0.75 + o[2] * 0.5);
  });
};

PAINT[WEAVE] = ({ h, wear }) => {
  // Over and under, and two broad folds.
  const t = D / 10;
  each((i, x, y) => {
    const over = (Math.floor(x / t) + Math.floor(y / t)) % 2 ? 1 : 0;
    const w = Math.sin(((over ? x : y) / t) * Math.PI) ** 2;
    h[i] = w * 3 + Math.sin((x / D) * Math.PI * 4) * 6;
    wear[i] = 0.42 + w * 0.16;
  });
};

/** Every sheet, packed (R, G slope; B wear; A mask). Pure arithmetic: the same bytes on every device. */
export function paintSheets(): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(S * S * 4 * SHEETS);
  for (let l = 0; l < SHEETS; l++) {
    const s: Sheet = { h: new Float32Array(S * S), wear: new Float32Array(S * S).fill(0.5), a: new Float32Array(S * S) };
    PAINT[l](s, random(977 + l * 131));
    // Wear averages to plain, so a small surface keeps today's colour.
    let mean = 0;
    for (let i = 0; i < S * S; i++) mean += s.wear[i] = clamp01(s.wear[i]);
    const lift = 0.5 - mean / (S * S);
    // A slope, half as steep as it is drawn (a rise of 2 in 1 fills the range).
    const slope = (d: number): number => 128 + Math.round(127 * Math.max(-1, Math.min(1, d / (4 * K))));
    for (let j = 0; j < S; j++) {
      const up = ((j + 1) % S) * S;
      const dn = ((j + S - 1) % S) * S;
      for (let k = 0; k < S; k++) {
        const i = j * S + k;
        const o = (l * S * S + i) * 4;
        out[o] = slope(s.h[j * S + ((k + 1) % S)] - s.h[j * S + ((k + S - 1) % S)]);
        out[o + 1] = slope(s.h[up + k] - s.h[dn + k]);
        out[o + 2] = Math.round(255 * clamp01(s.wear[i] + lift));
        out[o + 3] = Math.round(255 * clamp01(s.a[i]));
      }
    }
  }
  return out;
}

/** The shared texture, painted on first use (about a hundredth of a second). */
export function surfaceTexture(): THREE.DataArrayTexture {
  let tex = SURFACE_UNIFORMS.uSurfTex.value;
  if (tex) return tex;
  tex = new THREE.DataArrayTexture(paintSheets(), S, S, SHEETS);
  tex.format = THREE.RGBAFormat;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.userData.shared = true;
  tex.needsUpdate = true;
  SURFACE_UNIFORMS.uSurfTex.value = tex;
  return tex;
}

// ---- Laying it out ----------------------------------------------------------------

/**
 * World-unit UVs for a (non-indexed) shape made of `surf`, by the way each
 * triangle faces: walls run along and up, tops along and back. Boards run
 * along the longer side of the piece. `spin` puts neighbouring pieces on
 * different parts of the sheet.
 */
export function boxUv(pos: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, surf: number, spin = 0): Float32Array {
  const n = pos.count;
  const uv = new Float32Array(n * 2);
  const k = 1 / SPAN[surf];
  // (Only boards need the piece's size, to run along its longer side.)
  const size = surf === SURF.wood ? new THREE.Box3().setFromBufferAttribute(pos as THREE.BufferAttribute).getSize(new THREE.Vector3()) : null;
  for (let t = 0; t + 2 < n; t += 3) {
    const [ax, ay, az] = [pos.getX(t), pos.getY(t), pos.getZ(t)];
    const [ux, uy, uz] = [pos.getX(t + 1) - ax, pos.getY(t + 1) - ay, pos.getZ(t + 1) - az];
    const [vx, vy, vz] = [pos.getX(t + 2) - ax, pos.getY(t + 2) - ay, pos.getZ(t + 2) - az];
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    const top = Math.abs(ny) > 1.4 * Math.max(Math.abs(nx), Math.abs(nz));
    // Along a wall whichever way it stands (T = up x normal, as the shader has it).
    const l = Math.hypot(nx, nz) || 1;
    const tx = top ? 1 : nz / l;
    const tz = top ? 0 : -nx / l;
    const turn = size !== null && Math.abs(tx) * size.x + Math.abs(tz) * size.z > (top ? size.z : size.y) * 1.15;
    for (let j = t; j < t + 3; j++) {
      const a = (pos.getX(j) * tx + pos.getZ(j) * tz) * k + spin * 0.37;
      const b = (top ? -pos.getZ(j) : pos.getY(j)) * k + spin * 0.61;
      uv[j * 2] = turn ? b : a;
      uv[j * 2 + 1] = turn ? a : b;
    }
  }
  return uv;
}

/** A cut stone's size (world units): a longer or taller box is laid from several. */
const CUT = [0.66, 0.42] as const;

/**
 * UVs for a box of dressed stone (a plain BoxGeometry `w` x `h` x `d`, its
 * own 0..1 `uv` per face): every face shows whole blocks of the block sheet,
 * so its real edges are the rounded, worn edges of the stones, and a long
 * kerb is a row of them.
 */
export function blockUv(uv: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, w: number, h: number, d: number, spin = 0): Float32Array {
  const out = new Float32Array(uv.count * 2);
  const faces = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let i = 0; i < uv.count; i++) {
    const [fw, fh] = faces[Math.min(5, Math.floor((i * 6) / uv.count))];
    // Odd rows of the sheet start with a whole block, the next one with half of one.
    const along = Math.max(1, Math.round(fw / CUT[0]));
    const up = Math.max(1, Math.round(fh / CUT[1]));
    out[i * 2] = (uv.getX(i) * along + (spin % BLOCK_ROW)) / BLOCK_ROW;
    out[i * 2 + 1] = (uv.getY(i) * up + 1 + 2 * (spin % 3)) / BLOCK_COURSES;
  }
  return out;
}

const HSL = { h: 0, s: 0, l: 0 };
const C = new THREE.Color();

/**
 * What a scenery piece of colour `hex` is most likely made of: brown is
 * wood, bright yellow gold, pale or grey stone. Greens, blues, reds and
 * snow stay plain. Houses, stands and landmarks get their surfaces from it
 * without saying so; a piece that knows better sets it (Sculpt.surf).
 */
export function surfaceOf(hex: number): number {
  C.set(hex).getHSL(HSL, THREE.SRGBColorSpace);
  const deg = HSL.h * 360;
  if (HSL.l > 0.93 || HSL.l < 0.2) return SURF.none; // (snow; and the dark inside a doorway or an arch, which shows no stones)
  if (HSL.s > 0.6 && deg > 36 && deg < 52 && HSL.l > 0.4 && HSL.l < 0.75) return SURF.gold;
  if (deg > 12 && deg < 44 && HSL.s > 0.24 && HSL.l > 0.12 && HSL.l < 0.5) return SURF.wood;
  if (HSL.l > 0.6 && deg > 18 && deg < 62 && HSL.s < 0.75) return SURF.worn;
  if (HSL.s < 0.5 && HSL.l > 0.2 && !(deg > 60 && deg < 170 && HSL.s > 0.2)) return SURF.worn;
  return SURF.none;
}

/** The thinnest a stone piece may be (world units) to show as cut blocks: a painted strip or a ledger line is none. */
const CUT_MIN = 0.06;
type Box = { width: number; height: number; depth: number };

/** `geo`'s own box size when it is a plain box (a turned or moved one too), times `k`. */
function boxOf(geo: THREE.BufferGeometry, k: readonly number[] = [1, 1, 1]): Box | null {
  if (geo.type !== "BoxGeometry") return null;
  const p = (geo as THREE.BoxGeometry).parameters;
  return { width: p.width * k[0], height: p.height * k[1], depth: p.depth * k[2] };
}

/** Stone boxes are cut blocks; round stone is only worn; strips too thin for either stay plain. */
export function cutSurf(geo: THREE.BufferGeometry, surf: number, scale?: readonly number[]): number {
  const b = boxOf(geo, scale);
  if (!b || surf === SURF.gold || surf === SURF.none) return surf;
  if (Math.min(b.width, b.height, b.depth) < CUT_MIN) return surf === SURF.wood && b.height >= 0.03 ? surf : SURF.none;
  return surf === SURF.worn ? SURF.cut : surf;
}

/**
 * The surface a scenery piece gets by itself: only solid boxes and posts,
 * and brass; never foliage, cloth strips or painted shadows. A pale box the
 * size of a house is a plastered wall.
 */
export function sceneSurf(geo: THREE.BufferGeometry, color: number, scale?: readonly number[]): number {
  const surf = surfaceOf(color);
  if (surf === SURF.gold) return surf;
  if (geo.type !== "BoxGeometry" && geo.type !== "CylinderGeometry") return SURF.none;
  const b = boxOf(geo, scale);
  if (b && surf === SURF.worn && b.height > 0.55 && Math.min(b.width, b.depth) > 0.6 && Math.max(b.width, b.depth) < 4) return SURF.plaster;
  return cutSurf(geo, surf, scale);
}

/** A piece's UVs on its sheet: whole cut stones on a box, else world units (`g` is `geo` in place, unindexed). */
export function layUv(geo: THREE.BufferGeometry, g: THREE.BufferGeometry, surf: number, spin: number, scale?: readonly number[]): Float32Array {
  const b = surf === SURF.cut ? boxOf(geo, scale) : null;
  const uv = b && g.getAttribute("uv");
  return b && uv ? blockUv(uv, b.width, b.height, b.depth, spin) : boxUv(g.getAttribute("position"), surf, spin);
}

/** Backdrop pieces whose name says what their colour does not: cloth, straw, sand and the like stay plain, boats and frames are boards. */
const NAMED: readonly (readonly [RegExp, number])[] = [
  [/awning|canopy|pennant|sail|flag|kite|tent|rope|string|wheat|hay|dune|beak|stem|hive|dado/, SURF.none],
  [/boat|sledge|door frame/, SURF.wood],
];
export function namedSurf(name: string): number | undefined {
  return NAMED.find(([re]) => re.test(name))?.[1];
}

/** The vertex attribute `aSurf` of one piece (its place on the sheet, and its SURF), for a mesh drawn withSurfaces. */
export function layPiece(geo: THREE.BufferGeometry, g: THREE.BufferGeometry, surf: number, spin: number, scale?: readonly number[]): THREE.BufferAttribute {
  const n = g.getAttribute("position").count;
  const out = new Float32Array(n * 3);
  const uv = surf ? layUv(geo, g, surf, spin, scale) : null;
  for (let i = 0; uv && i < n; i++) out.set([uv[i * 2], uv[i * 2 + 1], surf], i * 3);
  return new THREE.BufferAttribute(out, 3);
}

/** Whether a colour is a troop's steel or brass, which shine; cloth, skin, hair, bone and leather do not. */
export function isMetal(hex: number): boolean {
  C.set(hex).getHSL(HSL, THREE.SRGBColorSpace);
  const deg = HSL.h * 360;
  if (deg >= 190 && deg <= 250) return HSL.s >= 0.04 && HSL.s <= 0.36 && HSL.l >= 0.34 && HSL.l <= 0.88;
  return deg >= 36 && deg <= 48 && HSL.s > 0.45 && HSL.l >= 0.38 && HSL.l <= 0.645;
}

// ---- The shader -------------------------------------------------------------------

/** The highest tier drawn since the page opened (see surfaceTier). */
let highest = 0;

/**
 * Which shader a material compiles: 0 the old one, 1 or 2 with surfaces.
 * It never goes down while the page is open: a battle that steps down in
 * the middle switches the detail off by a uniform (syncSurfaces), so no
 * shader is built in the fight. A device that starts at L3 or L4 never
 * builds, paints or loads any of it.
 */
export function surfaceTier(): number {
  highest = Math.max(highest, currentQuality().surfaces);
  return highest;
}

/** For tests: forget what was drawn. */
export function resetSurfaceTier(): void {
  highest = 0;
}

/** Radians a second the drawn sky drifts: once round in about 21 s. */
export const SURFACE_DRIFT = 0.3;

/** Follow the live quality level and the clock (every frame, by syncRim). */
export function syncSurfaces(tier: number): void {
  SURFACE_UNIFORMS.uSurfOn.value = tier > 0 ? 1 : 0;
  if (!reducedMotion()) SURFACE_UNIFORMS.uSurfT.value = ((performance.now() / 1000) * SURFACE_DRIFT) % (Math.PI * 2);
}

/** The drawn light that shades every edge: from the upper left, a little toward the viewer (view space). */
const PAINT_LIGHT = "vec3(-0.52, 0.68, 0.52)";

const FRAG_PARS = /* glsl */ `
precision highp sampler2DArray;
uniform sampler2DArray uSurfTex;
uniform float uSurfOn;
uniform float uSurfT;`;

/** World Y laid over the surface: along it and up it (tops run across the screen). */
const ALONG = /* glsl */ `
  vec3 along = cross(viewMatrix[1].xyz, normal);
  float al = dot(along, along);
  along = al > 0.02 ? along * inversesqrt(al) : viewMatrix[0].xyz;
  vec3 bend = -along * slope.x - cross(normal, along) * slope.y;`;

/**
 * Bend the normal (tier 2) and paint the wear, after the material has its
 * normal and its colour. Stone chips where the damage has passed what the
 * spot can take: darker, with a pale broken rim. The normal never bends
 * toward the ground: seen from above, a stone's lower edge would catch the
 * rim light, a pale line under every block.
 */
const bendGlsl = (surf: string, uv: string, damage: string, full: boolean): string => /* glsl */ `
float surfShine = 0.0;
vec4 kit = uSurfKit[int(${surf} + 0.5)];
if (uSurfOn > 0.5) {
  vec4 sd = texture(uSurfTex, vec3(${uv}, kit.x));
  vec2 slope = (sd.xy - 0.50196) * 2.0 * kit.y;${full ? ALONG : ""}
  // (On metal the dark half of the wear is rust, below.)
  float tone = 1.0 + (kit.w < 0.0 ? max(sd.z - 0.5, 0.0) : sd.z - 0.5) * 2.0 * kit.z + 0.36 * ${full ? `dot(bend, ${PAINT_LIGHT})` : "dot(slope, vec2(0.52, -0.83))"};
  ${
    !full || damage === "0.0"
      ? ""
      : `if (kit.w == 0.0 && kit.z > 0.0) {
    float hurt = ${damage};
    float gone = 1.0 - smoothstep(hurt - 0.05, hurt, sd.w);
    float rim = (1.0 - smoothstep(hurt, hurt + 0.07, sd.w)) * (1.0 - gone);
    tone *= 1.0 - 0.3 * gone * step(0.01, hurt) + 0.12 * rim * step(0.01, hurt);
  }`
  }
  diffuseColor.rgb *= tone;
  ${full ? "normal = normalize(normal + bend - viewMatrix[1].xyz * min(dot(bend, viewMatrix[1].xyz), 0.0));" : ""}
  surfShine = kit.w * sd.w;
  // Rust: where a dark metal has lost its shine it turns a warm brown.
  if (kit.w < -0.6 && kit.w > -0.75) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.32, 0.13, 0.05), 0.6 * (1.0 - sd.w));
}`;

/**
 * The drawn sky a shiny spot sees. Metal is lit by it in its own colour: a
 * dark skyline, a bright sky, one long cloud. Glaze stays itself under a soft
 * window of light. Never past the bloom line.
 */
const shineGlsl = (full: boolean, dome: string): string => /* glsl */ `
if (surfShine != 0.0) {
  vec3 sr = reflect(-geometryViewDir, normal);
  float up = dot(sr, viewMatrix[1].xyz);
  // A gleam that wanders over whatever is flat, a long way from the next one.
  vec3 lamp = normalize(vec3(-0.5 + 0.07 * sin(uSurfT), 0.62, 0.6));
  float at = dot(sr, lamp);
  float gleam = ${full ? "smoothstep(0.86, 1.0, sin(dot(vViewPosition.xy, vec2(0.62, -0.48)) + uSurfT))" : "0.0"};
  if (surfShine < 0.0) {
    // The skyline, the sky over it, and a bright bank of cloud up and to the left.
    float sky = 0.6 + 0.12 * smoothstep(-0.9, -0.5, -up) + 0.38 * smoothstep(-0.3, 0.1, up) + 0.24 * smoothstep(0.35, 0.5, at) + 0.4 * smoothstep(0.8, 0.9, at) + 0.4 * gleam;
    gl_FragColor.rgb *= mix(1.0, sky, -surfShine);
  } else {
    // (A dome's ribs break the light up, so its window is wider than a flat tile's.)
    float dome = ${dome};
    float spot = smoothstep(0.88 - 0.18 * dome, 0.94 - 0.08 * dome, at);
    float glow = smoothstep(0.2, 0.9, at);
    vec3 day = vec3(1.0);
    #if NUM_DIR_LIGHTS > 0
      day = 0.4 + 0.36 * directionalLights[0].color;
    #endif
    gl_FragColor.rgb *= 1.0 + surfShine * (0.42 * glow + 0.3 * gleam - 0.16);
    // A roof's tiles keep more of their own colour: a white spot on each would stripe it like a parasol.
    gl_FragColor.rgb += surfShine * spot * mix(0.3, 1.0, dome) * vec3(1.0, 0.97, 0.9) * day;
  }
}`;

/**
 * Give a toon material the surfaces its mesh carries in `aSurf` (layPiece).
 * A mesh without that attribute draws plain. For houses, stands, bridges:
 * `withSurfaces(paintedToon(...))`; towerCraft.ts's sculptMaterial is that.
 */
export function withSurfaces<M extends THREE.MeshToonMaterial>(mat: M): M {
  const hook = mat.onBeforeCompile.bind(mat);
  const key = mat.customProgramCacheKey.bind(mat);
  mat.onBeforeCompile = (sh, r) => {
    installSurface(sh);
    hook(sh, r);
  };
  mat.customProgramCacheKey = () => `${key()}-surf${surfaceTier()}`;
  return mat;
}

type Shader = { vertexShader: string; fragmentShader: string; uniforms: Record<string, { value: unknown }> };

/**
 * Teach a three.js toon shader (in onBeforeCompile) the surfaces. By itself
 * it reads the vertex attribute `aSurf`; a material whose fragments already
 * know theirs says where (`surf`, and its place `uv`). `damage` (fragment,
 * 0..1) chips stone away. A no-op at tier 0, and for scenery at tier 1. The
 * material's cache key must carry surfaceTier().
 */
export function installSurface(sh: Shader, own?: { surf: string; uv: string; damage: string }): void {
  const tier = surfaceTier();
  if (tier < (own ? 1 : 2)) return;
  surfaceTexture();
  Object.assign(sh.uniforms, SURFACE_UNIFORMS);
  const hand = own ? "" : "\nvarying vec3 vSurf;";
  if (!own) {
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", `#include <common>\nattribute vec3 aSurf;${hand}`)
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvSurf = aSurf;");
  }
  const { surf, uv, damage } = own ?? { surf: "vSurf.z", uv: "vSurf.xy", damage: "0.0" };
  sh.fragmentShader = sh.fragmentShader
    .replace("#include <common>", `#include <common>${FRAG_PARS}\nuniform vec4 uSurfKit[${KIT.length}];${hand}`)
    .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>${bendGlsl(surf, uv, damage, tier > 1)}`)
    // (The keep rolls its own light off, after its other layers.)
    .replace("#include <dithering_fragment>", `${shineGlsl(tier > 1, "step(0.6, kit.w)")}${own ? "" : litClampGlsl()}\n#include <dithering_fragment>`);
}

/**
 * GLSL (vertex): the metal of a baked creature or building, read off its
 * linear vertex colour `c`: bright blue-grey steel, or brass. Grey hide and
 * stone are darker, cream and bone are not blue.
 */
export const COLOR_METAL = /* glsl */ `((color.b > color.r * 1.04 && color.b < color.r * 1.7 && color.g > 0.4 && color.g < 0.85) || (color.r > 0.5 && color.g > color.r * 0.42 && color.g < color.r * 0.72 && color.b < color.r * 0.3) ? 1.0 : 0.0)`;

/** How a troop's metal lies on the sheet: by its place on the figure at rest, so scratches ride along with the limb. */
const METAL_SPAN = 1.3;

/**
 * The same for a troop: only its metal (the vertex attribute `metal`, 0..1)
 * shows scratches and the drawn sky; cloth, skin and hair stay clean.
 */
export function installMetal(sh: Shader, metal = "metal"): void {
  const full = surfaceTier() > 1;
  if (surfaceTier() === 0) return;
  if (full) surfaceTexture();
  Object.assign(sh.uniforms, SURFACE_UNIFORMS);
  // Its place on the sheet and how much of a metal it is; the lighter version has no scratches to place.
  const hand = full ? "varying vec3 vMetal;" : "varying float vMetal;";
  const [amount, at] = full ? ["vMetal.z", `vec3(vec2(position.x + 0.6 * position.z, position.y + 0.5 * position.z) / ${METAL_SPAN.toFixed(2)}, ${metal})`] : ["vMetal", metal];
  sh.vertexShader = sh.vertexShader
    .replace("#include <common>", `#include <common>\n${metal === "metal" ? "attribute float metal;" : ""}\n${hand}`)
    .replace("#include <begin_vertex>", `#include <begin_vertex>\nvMetal = ${at};`);
  const scratches = `\nif (uSurfOn > 0.5) diffuseColor.rgb *= 1.0 + 1.4 * vMetal.z * max(texture(uSurfTex, vec3(vMetal.xy, ${METAL.toFixed(1)})).z - 0.5, 0.0);`;
  sh.fragmentShader = sh.fragmentShader
    .replace("#include <common>", `#include <common>${FRAG_PARS}\n${hand}`)
    .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>\nfloat surfShine = -${amount} * uSurfOn;${full ? scratches : ""}`)
    .replace("#include <dithering_fragment>", `${shineGlsl(full, "0.0")}\n#include <dithering_fragment>`);
}
