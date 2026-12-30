/**
 * Procedural texture atlases for the VFX pools, painted once at start-up
 * (original art, no image files):
 *
 * - the particle atlas: 512x512, an 8x8 grid of 64px cells (soft disc,
 *   cartoon smoke, round glint, shockwave ring, streak, snowflake, heart,
 *   ember, petal, bolt segment, chip, flare, confetti, bone, inked spark
 *   bead...);
 * - the decal atlas: 1024x512, a 4x2 grid of 256px ground marks (scorch,
 *   crack, crater, ring, falling shadow; the spells' living marks are drawn
 *   in a shader, spellStage.ts).
 *
 * Shapes are painted white/grey on transparent so instance colours tint
 * them; cartoon smoke keeps a darker rim so puffs read as volumes.
 *
 * Owner rule, both editions: no star of any number of points (four-point
 * sparkles too), no crescent and no cross. Glints, sparks and the flare are
 * round, and healing floats up as hearts (a plus sign is a cross).
 * ornaments.test.ts reads every path painted here.
 */
import * as THREE from "three";
import { makeRng } from "../../particles";
import { HIT_CELL, paintHitCells } from "./atlasHits";

export const ATLAS_SIZE = 512;
export const ATLAS_GRID = 8;
const CELL_PX = ATLAS_SIZE / ATLAS_GRID;

/** Particle atlas cells (index = row * 8 + column, row 0 at the top). */
export const CELL = {
  SOFT: 0,
  SMOKE_A: 1,
  SMOKE_B: 2,
  SMOKE_C: 3,
  /** A round glint: a soft glow, a bright core and a thin ring of light. */
  GLINT: 5,
  RING: 6,
  STREAK: 7,
  SNOW: 8,
  /** A heart (healing floats up as hearts). */
  HEART: 9,
  EMBER: 10,
  PETAL: 11,
  BOLT: 12,
  CHIP: 13,
  FLARE: 15,
  CONFETTI: 16,
  BONE: 17,
  /** A chunky round spark bead with an ink rim and a shaded side (hit sparks). */
  SPARK: 18,
  /** A toon flame painted in its own three tones (tint white): red rim, orange body, yellow core. */
  FLAME3: 19,
  /** A fletched arrow, head at +x, in its own colours (tint white; velocity-aligned). */
  ARROW: 21,
  /** One toon flame petal from the cell centre to its top, three tones (fireball pinwheel). */
  FPETAL: 22,
  /**
   * A torn scrap of tent canvas with a thick ink rim and a row of stitches
   * (a camp folding up): the rim reads on a pale floor, the cloth on a dark one.
   */
  SCRAP: 23,
  // --- blows, shots and landings: 24 to 30 (atlasHits.ts) ---
  ...HIT_CELL,
  // --- the spells' cells (round 12): 32 to 47 ---
  /** A solid bar with round ends and nothing round it (a bolt's crisp strokes, tinted). */
  WIRE: 32,
  /** A speed line: a slim sliver with a fine tail behind it and a dark edge, head at +x. */
  DART: 33,
  /** A barrel's stave: a curved plank in its own browns, inked, with two dark bands. */
  STAVE: 34,
  /** An ice splinter: a long lozenge in three facets with a dark blue edge (tinted). */
  SPLINTER: 35,
  /** A small round drop or mote with a crisp darker rim (tinted). */
  DROP: 36,
  /** One tongue of flame in greys, inked, its foot at the bottom (tinted: an enraged troop's). */
  TONGUE: 37,
  // --- the crown towers' cells (round 12): 52 to 57 ---
  /** A chunky block of masonry with an ink rim, a lit top and a shaded side. */
  BRICK: 52,
  /** A broken roof tile: a broad curved shingle with an ink rim (tint it the team's colour). */
  TILE: 53,
  /** A thin curl of smoke: three round puffs, each smaller, leaning over. */
  WISP: 55,
  /** The crown a fallen tower gives, in its own golds, inked (tint white). */
  CROWN: 56,
} as const;
/** Every cell of the sheet may be used (20, 31, 38 to 51, 54 and 57 on are free). */
export const CELL_COUNT = ATLAS_GRID * ATLAS_GRID;
/** Ink grey the outlined cells paint their rims in (tinted cells darken to an ink line). */
export const CELL_INK = 0.2;
export const SMOKE_CELLS: readonly number[] = [CELL.SMOKE_A, CELL.SMOKE_B, CELL.SMOKE_C];

export interface CellRect {
  u0: number;
  v0: number;
  u1: number;
  v1: number;
}

/**
 * UV rectangle of cell `i` in a `grid`x`grid` atlas uploaded with flipY
 * (canvas row 0 at the top ends up at v = 1). The vertex shaders compute
 * the same thing from the cell index.
 */
export function cellRect(i: number, grid = ATLAS_GRID): CellRect {
  const col = i % grid;
  const row = Math.floor(i / grid);
  return { u0: col / grid, v0: (grid - 1 - row) / grid, u1: (col + 1) / grid, v1: (grid - row) / grid };
}

/** Decal atlas cells (4 columns x 2 rows of 256px). */
export const DECAL_CELL = {
  scorch: 0,
  crack: 2,
  crater: 4,
  ring: 5,
  shadow: 6,
} as const;
export type DecalKind = keyof typeof DECAL_CELL;
export const DECAL_COLS = 4;
export const DECAL_ROWS = 2;
const DECAL_PX = 256;

/** UV rectangle of decal cell `i` (flipY, row 0 at the top). */
export function decalRect(i: number): CellRect {
  const col = i % DECAL_COLS;
  const row = Math.floor(i / DECAL_COLS);
  return {
    u0: col / DECAL_COLS,
    v0: (DECAL_ROWS - 1 - row) / DECAL_ROWS,
    u1: (col + 1) / DECAL_COLS,
    v1: (DECAL_ROWS - row) / DECAL_ROWS,
  };
}

type Ctx = CanvasRenderingContext2D;

function radial(ctx: Ctx, cx: number, cy: number, r: number, stops: Array<[number, string]>): CanvasGradient {
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
  for (const [o, c] of stops) g.addColorStop(o, c);
  return g;
}

function disc(ctx: Ctx, cx: number, cy: number, r: number, fill: string | CanvasGradient): void {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
}

function softGlow(ctx: Ctx, cx: number, cy: number, r: number, a = 0.45): void {
  disc(ctx, cx, cy, r, radial(ctx, cx, cy, r, [[0, `rgba(255,255,255,${a})`], [1, "rgba(255,255,255,0)"]]));
}

// --- particle cells -------------------------------------------------------

function paintSoft(ctx: Ctx, cx: number, cy: number, s: number): void {
  disc(ctx, cx, cy, s * 0.48, radial(ctx, cx, cy, s * 0.48, [
    [0, "rgba(255,255,255,1)"],
    [0.22, "rgba(255,255,255,0.85)"],
    [0.5, "rgba(255,255,255,0.38)"],
    [0.75, "rgba(255,255,255,0.1)"],
    [1, "rgba(255,255,255,0)"],
  ]));
}

/**
 * A toon puff, for all dust and all smoke: uneven round lobes in two steps of
 * light, lit from the top left, with no ink rim. (With one, a puff the size of
 * a boot read as a boulder. Things that burst have ink, things that drift do
 * not.) Painted grey so the instance colour tints it; the spells' big rolling
 * balls (spellStage.ts) are lit the same way.
 */
function paintSmoke(ctx: Ctx, cx: number, cy: number, s: number, seed: number): void {
  const rnd = makeRng(seed);
  const n = 6 + Math.floor(rnd() * 2);
  const lobes: Array<[number, number, number]> = [[0, 0, 0.26]];
  for (let i = 0; i < n; i++) {
    const a = ((i + rnd() * 0.5) / n) * Math.PI * 2;
    const r = 0.11 + rnd() * 0.09;
    const d = 0.44 - r - rnd() * 0.05;
    lobes.push([Math.cos(a) * d, Math.sin(a) * d, r]);
  }
  for (const [k, off, fill] of [[1, 0, 0.7], [0.9, 0.022, 0.88], [0.62, 0.065, 1]] as const) {
    for (const [x, y, r] of lobes) disc(ctx, cx + (x - off) * s, cy + (y - off) * s, r * k * s, grey(fill));
  }
}

/** Grey `k` (0..1) as a fill, with alpha `a`. */
const grey = (k: number, a = 1): string => `rgba(${Math.round(k * 255)},${Math.round(k * 255)},${Math.round(k * 255)},${a})`;

/** A closed path through `pts` (cell units from its centre), filled. */
function blob(ctx: Ctx, cx: number, cy: number, s: number, fill: string, pts: readonly (readonly [number, number])[]): void {
  ctx.fillStyle = fill;
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(cx + x * s, cy + y * s) : ctx.moveTo(cx + x * s, cy + y * s)));
  ctx.closePath();
  ctx.fill();
}

/** A chunky block: an ink rim, a bright top face, a mid front and a shaded end. */
function paintBrick(ctx: Ctx, cx: number, cy: number, s: number): void {
  blob(ctx, cx, cy, s, grey(CELL_INK), [[-0.42, -0.14], [-0.2, -0.34], [0.4, -0.3], [0.44, 0.12], [0.24, 0.34], [-0.38, 0.3]]);
  blob(ctx, cx, cy, s, grey(1), [[-0.35, -0.13], [-0.17, -0.27], [0.34, -0.24], [0.2, -0.08]]);
  blob(ctx, cx, cy, s, grey(0.84), [[-0.36, -0.08], [0.18, -0.03], [0.2, 0.27], [-0.32, 0.24]]);
  blob(ctx, cx, cy, s, grey(0.62), [[0.23, -0.04], [0.37, -0.18], [0.38, 0.1], [0.25, 0.26]]);
}

/** A broken roof tile: a broad curved shingle, its snapped edge pale clay, two ribs down it, an ink rim. */
function paintTile(ctx: Ctx, cx: number, cy: number, s: number): void {
  blob(ctx, cx, cy, s, grey(CELL_INK), [[-0.42, -0.22], [-0.12, -0.34], [0.1, -0.24], [0.42, -0.32], [0.4, 0.2], [0.2, 0.33], [-0.2, 0.33], [-0.4, 0.2]]);
  blob(ctx, cx, cy, s, grey(1), [[-0.35, -0.17], [-0.12, -0.27], [0.1, -0.17], [0.35, -0.24], [0.34, -0.08], [-0.34, -0.03]]);
  blob(ctx, cx, cy, s, grey(0.8), [[-0.34, -0.03], [0.34, -0.08], [0.33, 0.16], [0.17, 0.26], [-0.17, 0.26], [-0.33, 0.16]]);
  blob(ctx, cx, cy, s, grey(0.6), [[-0.13, -0.03], [-0.07, -0.03], [-0.07, 0.25], [-0.13, 0.25]]);
  blob(ctx, cx, cy, s, grey(0.6), [[0.09, -0.05], [0.15, -0.05], [0.15, 0.25], [0.09, 0.25]]);
}

/** The won crown: three round-topped points on a broad band, ink round it and a shaded side. */
function paintCrown(ctx: Ctx, cx: number, cy: number, s: number): void {
  const tips = [[-0.36, -0.2], [0, -0.32], [0.36, -0.2]] as const;
  const body = [[-0.3, 0.3], [-0.36, -0.14], [-0.17, 0.02], [0, -0.26], [0.17, 0.02], [0.36, -0.14], [0.3, 0.3]] as const;
  ctx.lineJoin = "round";
  ctx.strokeStyle = grey(CELL_INK);
  ctx.lineWidth = s * 0.12;
  blob(ctx, cx, cy, s, "#ffc53a", body);
  ctx.stroke();
  for (const [x, y] of tips) disc(ctx, cx + x * s, cy + y * s, s * 0.13, grey(CELL_INK));
  blob(ctx, cx, cy, s, "#ffc53a", body);
  blob(ctx, cx, cy, s, "#f0a020", [[0.3, 0.3], [0.36, -0.14], [0.2, 0], [0.16, 0.3]]);
  blob(ctx, cx, cy, s, "#ffe48a", [[-0.3, 0.3], [-0.32, 0.12], [0.32, 0.12], [0.3, 0.3]]);
  for (const [x, y] of tips) disc(ctx, cx + x * s, cy + y * s, s * 0.075, "#ffe48a");
  disc(ctx, cx, cy + s * 0.21, s * 0.055, "#e8503a");
}

/** A curl of smoke: three soft round puffs, each smaller, leaning to one side as they rise. */
function paintWisp(ctx: Ctx, cx: number, cy: number, s: number): void {
  for (const [x, y, r] of [[-0.08, 0.18, 0.2], [0.06, -0.06, 0.15], [-0.04, -0.25, 0.1]] as const) {
    disc(ctx, cx + x * s, cy + y * s, (r + 0.04) * s, grey(0.8, 0.4));
    disc(ctx, cx + x * s, cy + y * s, r * s, grey(0.86, 0.9));
    disc(ctx, cx + (x - 0.03) * s, cy + (y - 0.03) * s, r * 0.6 * s, grey(1, 0.95));
  }
}

/** A fletched arrow pointing at +x: steel head, brown shaft, cream feathers, inked. */
function paintArrow(ctx: Ctx, cx: number, cy: number, s: number): void {
  const L = s * 0.46;
  const ink = `rgb(${Math.round(CELL_INK * 255)},${Math.round(CELL_INK * 255)},${Math.round(CELL_INK * 255)})`;
  ctx.save();
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  const shape = (pass: "ink" | "fill"): void => {
    const grow = pass === "ink" ? s * 0.035 : 0;
    // Feathers.
    ctx.beginPath();
    ctx.moveTo(cx - L, cy - s * 0.1 - grow);
    ctx.lineTo(cx - L + s * 0.2 + grow, cy - grow * 0.5);
    ctx.lineTo(cx - L, cy + s * 0.1 + grow);
    ctx.lineTo(cx - L + s * 0.08, cy);
    ctx.closePath();
    ctx.fillStyle = pass === "ink" ? ink : "#e8dcc0";
    ctx.fill();
    if (pass === "ink") {
      ctx.lineWidth = grow * 2;
      ctx.strokeStyle = ink;
      ctx.stroke();
    }
    // Shaft.
    ctx.lineWidth = s * 0.05 + grow * 2;
    ctx.strokeStyle = pass === "ink" ? ink : "#6b4528";
    ctx.beginPath();
    ctx.moveTo(cx - L + s * 0.04, cy);
    ctx.lineTo(cx + L - s * 0.14, cy);
    ctx.stroke();
    // Head.
    ctx.beginPath();
    ctx.moveTo(cx + L + grow, cy);
    ctx.lineTo(cx + L - s * 0.17, cy - s * 0.085 - grow);
    ctx.lineTo(cx + L - s * 0.14, cy);
    ctx.lineTo(cx + L - s * 0.17, cy + s * 0.085 + grow);
    ctx.closePath();
    ctx.fillStyle = pass === "ink" ? ink : "#9aa6b2";
    ctx.fill();
    if (pass === "ink") ctx.stroke();
  };
  shape("ink");
  shape("fill");
  ctx.restore();
}

/** The canvas scrap's outline (cell units, about the centre): a patch torn along its top edge. */
export const SCRAP_SHAPE: ReadonlyArray<readonly [number, number]> = [
  [-0.36, -0.16], [-0.25, -0.27], [-0.15, -0.17], [-0.04, -0.3], [0.07, -0.19], [0.18, -0.31], [0.28, -0.2], [0.37, -0.25],
  [0.34, 0.26], [-0.33, 0.3],
];
/** Its ink rim, as a share of the cell (about 1.5 px on a 12 px scrap on a phone). */
export const SCRAP_RIM = 0.11;

/** A torn scrap of tent canvas: pale cloth, a thick ink rim, a row of stitches. */
function paintScrap(ctx: Ctx, cx: number, cy: number, s: number): void {
  const ink = `rgb(${Math.round(CELL_INK * 255)},${Math.round(CELL_INK * 255)},${Math.round(CELL_INK * 255)})`;
  const outline = (): void => {
    ctx.beginPath();
    SCRAP_SHAPE.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(cx + x * s, cy + y * s) : ctx.lineTo(cx + x * s, cy + y * s)));
    ctx.closePath();
  };
  ctx.save();
  outline();
  ctx.fillStyle = "rgb(240,240,240)";
  ctx.fill();
  ctx.save();
  outline();
  ctx.clip();
  // A shaded fold across the lower part (the cloth's other side showing).
  ctx.fillStyle = "rgb(184,184,184)";
  ctx.fillRect(cx - 0.4 * s, cy + 0.12 * s, 0.8 * s, 0.3 * s);
  // A row of stitches along the seam.
  ctx.strokeStyle = ink;
  ctx.lineWidth = Math.max(1, s * 0.04);
  ctx.lineCap = "round";
  for (let i = 0; i < 5; i++) {
    const x = cx + (-0.24 + i * 0.12) * s;
    ctx.beginPath();
    ctx.moveTo(x, cy - 0.02 * s);
    ctx.lineTo(x + 0.06 * s, cy - 0.02 * s);
    ctx.stroke();
  }
  ctx.restore();
  // The ink rim last, over everything at the edge.
  outline();
  ctx.lineJoin = "round";
  ctx.lineWidth = SCRAP_RIM * s;
  ctx.strokeStyle = ink;
  ctx.stroke();
  ctx.restore();
}

/** One toon flame petal: a round base at the cell centre, a tip at the top; three tones. */
function paintFlamePetal(ctx: Ctx, cx: number, cy: number, s: number): void {
  const petal = (h: number, w: number, fill: string): void => {
    ctx.beginPath();
    ctx.moveTo(cx, cy - h);
    ctx.bezierCurveTo(cx + w * 0.7, cy - h * 0.55, cx + w * 1.05, cy - h * 0.05, cx + w * 0.7, cy + w * 0.35);
    ctx.arc(cx, cy, w * 0.78, 0.45, Math.PI - 0.45);
    ctx.bezierCurveTo(cx - w * 1.05, cy - h * 0.05, cx - w * 0.7, cy - h * 0.55, cx, cy - h);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  };
  petal(s * 0.47, s * 0.2, "#d8431c");
  petal(s * 0.36, s * 0.14, "#ff9a2e");
  petal(s * 0.22, s * 0.08, "#ffe46b");
}

/** A toon flame in three tones (red-orange rim, orange body, yellow core), tinted white. */
function paintFlame3(ctx: Ctx, cx: number, cy: number, s: number): void {
  const tongue = (h: number, w: number, fill: string, dy = 0): void => {
    ctx.beginPath();
    ctx.moveTo(cx, cy - h + dy);
    ctx.bezierCurveTo(cx + w * 0.55, cy - h * 0.35 + dy, cx + w * 1.05, cy + h * 0.15 + dy, cx + w * 0.72, cy + h * 0.52 + dy);
    ctx.arc(cx, cy + h * 0.38 + dy, w * 0.75, 0.2, Math.PI - 0.2);
    ctx.bezierCurveTo(cx - w * 1.05, cy + h * 0.15 + dy, cx - w * 0.55, cy - h * 0.35 + dy, cx, cy - h + dy);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  };
  tongue(s * 0.46, s * 0.3, "#d8431c");
  tongue(s * 0.34, s * 0.22, "#ff9a2e", s * 0.06);
  tongue(s * 0.2, s * 0.13, "#ffe46b", s * 0.12);
}

/** A heart, its point down, centred near (cx, cy), `w` across (one path). */
function heartPath(ctx: Ctx, cx: number, cy: number, w: number): void {
  const h = w * 0.92;
  const top = cy - h * 0.38;
  ctx.beginPath();
  ctx.moveTo(cx, cy + h * 0.5);
  ctx.bezierCurveTo(cx - w * 0.18, cy + h * 0.32, cx - w * 0.5, cy + h * 0.1, cx - w * 0.5, cy - h * 0.12);
  ctx.bezierCurveTo(cx - w * 0.5, top - h * 0.16, cx - w * 0.06, top - h * 0.2, cx, top + h * 0.06);
  ctx.bezierCurveTo(cx + w * 0.06, top - h * 0.2, cx + w * 0.5, top - h * 0.16, cx + w * 0.5, cy - h * 0.12);
  ctx.bezierCurveTo(cx + w * 0.5, cy + h * 0.1, cx + w * 0.18, cy + h * 0.32, cx, cy + h * 0.5);
  ctx.closePath();
}

/** A ring of light (a stroked circle). */
function ringOf(ctx: Ctx, cx: number, cy: number, r: number, width: number, style: string): void {
  ctx.save();
  ctx.strokeStyle = style;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

/** A round glint: a soft glow, a bright round core and a thin ring of light (no points). */
function paintGlint(ctx: Ctx, cx: number, cy: number, s: number): void {
  softGlow(ctx, cx, cy, s * 0.42, 0.55);
  ringOf(ctx, cx, cy, s * 0.27, s * 0.05, "rgba(255,255,255,0.8)");
  disc(ctx, cx, cy, s * 0.14, "#ffffff");
}

function paintRing(ctx: Ctx, cx: number, cy: number, s: number): void {
  disc(ctx, cx, cy, s * 0.48, radial(ctx, cx, cy, s * 0.48, [
    [0, "rgba(255,255,255,0)"],
    [0.55, "rgba(255,255,255,0.06)"],
    [0.76, "rgba(255,255,255,0.35)"],
    [0.87, "rgba(255,255,255,1)"],
    [0.94, "rgba(255,255,255,0.45)"],
    [1, "rgba(255,255,255,0)"],
  ]));
}

/** Horizontal glow streak with its hot head at +x (velocity-aligned sparks). */
function paintStreak(ctx: Ctx, cx: number, cy: number, s: number): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(1, 0.2);
  disc(ctx, 0, 0, s * 0.47, radial(ctx, 0, 0, s * 0.47, [
    [0, "rgba(255,255,255,1)"],
    [0.6, "rgba(255,255,255,0.75)"],
    [1, "rgba(255,255,255,0)"],
  ]));
  ctx.restore();
  // Fade the tail: keep the head (+x) bright.
  ctx.save();
  ctx.globalCompositeOperation = "destination-in";
  const g = ctx.createLinearGradient(cx - s / 2, 0, cx + s / 2, 0);
  g.addColorStop(0, "rgba(255,255,255,0)");
  g.addColorStop(0.75, "rgba(255,255,255,1)");
  g.addColorStop(1, "rgba(255,255,255,1)");
  ctx.fillStyle = g;
  ctx.fillRect(cx - s / 2, cy - s / 2, s, s);
  ctx.restore();
}

function paintSnow(ctx: Ctx, cx: number, cy: number, s: number): void {
  softGlow(ctx, cx, cy, s * 0.3, 0.35);
  ctx.save();
  ctx.strokeStyle = "#ffffff";
  ctx.lineCap = "round";
  const r = s * 0.4;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const dx = Math.cos(a);
    const dy = Math.sin(a);
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + dx * r, cy + dy * r);
    ctx.stroke();
    ctx.lineWidth = 2.2;
    for (const f of [0.5, 0.75]) {
      const bx = cx + dx * r * f;
      const by = cy + dy * r * f;
      for (const side of [-1, 1]) {
        const ba = a + side * 0.75;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(bx + Math.cos(ba) * r * 0.25, by + Math.sin(ba) * r * 0.25);
        ctx.stroke();
      }
    }
  }
  ctx.restore();
}

function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** A heart with a grey rim on a soft glow (healing; tinted green). */
function paintHeartCell(ctx: Ctx, cx: number, cy: number, s: number): void {
  softGlow(ctx, cx, cy, s * 0.46, 0.4);
  ctx.save();
  ctx.fillStyle = "#a8a8a8"; // rim
  heartPath(ctx, cx, cy + s * 0.02, s * 0.74);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  heartPath(ctx, cx, cy + s * 0.01, s * 0.56);
  ctx.fill();
  ctx.restore();
}

function paintEmber(ctx: Ctx, cx: number, cy: number, s: number): void {
  disc(ctx, cx, cy, s * 0.45, radial(ctx, cx, cy, s * 0.45, [
    [0, "rgba(255,255,255,1)"],
    [0.18, "rgba(255,255,255,1)"],
    [0.38, "rgba(255,255,255,0.4)"],
    [1, "rgba(255,255,255,0)"],
  ]));
}

function paintPetal(ctx: Ctx, cx: number, cy: number, s: number): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-0.6);
  ctx.beginPath();
  ctx.moveTo(0, -s * 0.4);
  ctx.bezierCurveTo(s * 0.3, -s * 0.2, s * 0.22, s * 0.3, 0, s * 0.4);
  ctx.bezierCurveTo(-s * 0.22, s * 0.3, -s * 0.3, -s * 0.2, 0, -s * 0.4);
  ctx.fillStyle = radial(ctx, -s * 0.06, -s * 0.1, s * 0.45, [[0, "#ffffff"], [1, "#b9b9b9"]]);
  ctx.fill();
  ctx.restore();
}

/** A bolt segment: tileable along x, hot core band with a wide glow. */
function paintBolt(ctx: Ctx, x0: number, y0: number, s: number): void {
  const img = ctx.getImageData(x0, y0, s, s);
  const d = img.data;
  for (let y = 0; y < s; y++) {
    const v = Math.abs((y + 0.5) / s - 0.5) * 2; // 0 centre → 1 edge
    const core = v < 0.2 ? 1 : v < 0.32 ? 1 - (v - 0.2) / 0.12 : 0;
    const glow = Math.max(0, 1 - v) ** 2 * 0.55;
    const a = Math.min(1, core + glow);
    for (let x = 0; x < s; x++) {
      const u = (x + 0.5) / s;
      const end = Math.min(1, Math.min(u, 1 - u) / 0.08); // soft caps blend joints
      const i = (y * s + x) * 4;
      d[i] = d[i + 1] = d[i + 2] = 255;
      d[i + 3] = Math.round(255 * a * end);
    }
  }
  ctx.putImageData(img, x0, y0);
}

/** A chunky rock chip in the toon ramp: lit top face, mid side, shaded side, ink rim. */
function paintChip(ctx: Ctx, cx: number, cy: number, s: number): void {
  const pts: Array<[number, number]> = [
    [-0.3, -0.18], [0.02, -0.36], [0.33, -0.12], [0.26, 0.26], [-0.08, 0.34], [-0.36, 0.1],
  ];
  const path = (): void => {
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(cx + x * s, cy + y * s) : ctx.lineTo(cx + x * s, cy + y * s)));
    ctx.closePath();
  };
  ctx.save();
  path();
  ctx.fillStyle = "rgb(219,219,219)"; // 0.86: the mid band
  ctx.fill();
  ctx.lineJoin = "round";
  ctx.lineWidth = 4;
  ctx.strokeStyle = `rgb(${Math.round(CELL_INK * 255)},${Math.round(CELL_INK * 255)},${Math.round(CELL_INK * 255)})`;
  ctx.stroke();
  // Shaded lower-right face (0.62).
  ctx.beginPath();
  ctx.moveTo(cx + 0.02 * s, cy + 0.02 * s);
  ctx.lineTo(cx + 0.33 * s, cy - 0.12 * s);
  ctx.lineTo(cx + 0.26 * s, cy + 0.26 * s);
  ctx.lineTo(cx - 0.08 * s, cy + 0.34 * s);
  ctx.closePath();
  ctx.fillStyle = "rgb(158,158,158)";
  ctx.fill();
  // Lit top face (1.0).
  ctx.beginPath();
  ctx.moveTo(cx - 0.27 * s, cy - 0.17 * s);
  ctx.lineTo(cx + 0.02 * s, cy - 0.33 * s);
  ctx.lineTo(cx + 0.3 * s, cy - 0.12 * s);
  ctx.lineTo(cx + 0.02 * s, cy + 0.0 * s);
  ctx.closePath();
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.restore();
}

/** A chunky round spark bead: ink rim, white body, a shaded lower-right side and a glint. */
function paintSpark(ctx: Ctx, cx: number, cy: number, s: number): void {
  const ink = Math.round(CELL_INK * 255);
  const r = s * 0.3;
  disc(ctx, cx, cy, r + s * 0.07, `rgb(${ink},${ink},${ink})`);
  disc(ctx, cx, cy, r, "rgb(214,214,214)");
  disc(ctx, cx - r * 0.14, cy - r * 0.16, r * 0.82, "#ffffff");
  disc(ctx, cx - r * 0.38, cy - r * 0.4, r * 0.24, "rgb(250,250,250)");
}

/** A muzzle flash: a hot soft disc inside a bright ring (round: a burst of rays reads as a star). */
function paintFlare(ctx: Ctx, cx: number, cy: number, s: number): void {
  paintSoft(ctx, cx, cy, s);
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  disc(ctx, cx, cy, s * 0.46, radial(ctx, cx, cy, s * 0.46, [
    [0, "rgba(255,255,255,0)"],
    [0.55, "rgba(255,255,255,0.1)"],
    [0.75, "rgba(255,255,255,0.65)"],
    [0.86, "rgba(255,255,255,0.2)"],
    [1, "rgba(255,255,255,0)"],
  ]));
  ctx.restore();
}

function paintConfetti(ctx: Ctx, cx: number, cy: number, s: number): void {
  ctx.fillStyle = "#ffffff";
  roundRect(ctx, cx - s * 0.3, cy - s * 0.14, s * 0.6, s * 0.28, 3);
  ctx.fill();
  ctx.fillStyle = "rgba(0,0,0,0.18)";
  ctx.fillRect(cx - s * 0.3, cy + s * 0.04, s * 0.6, s * 0.1);
}

function paintBone(ctx: Ctx, cx: number, cy: number, s: number): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-0.5);
  const len = s * 0.3;
  const knob = s * 0.09;
  const draw = (fill: string, grow: number): void => {
    ctx.fillStyle = fill;
    ctx.fillRect(-len, -s * 0.06 - grow, len * 2, s * 0.12 + grow * 2);
    for (const x of [-len, len]) for (const y of [-knob * 0.9, knob * 0.9]) disc(ctx, x, y, knob + grow, fill);
  };
  draw("#8c8577", 2.5);
  draw("#ffffff", 0);
  ctx.restore();
}

// --- the spells' cells (32 to 47) ---

function paintWire(ctx: Ctx, cx: number, cy: number, s: number): void {
  const h = s * 0.4;
  roundRect(ctx, cx - s * 0.49, cy - h, s * 0.98, h * 2, h * 0.98);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
}

function paintDart(ctx: Ctx, cx: number, cy: number, s: number): void {
  const sliver = (h: number, a0: number, fill: string): void => {
    const g = ctx.createLinearGradient(cx - s * 0.48, 0, cx + s * 0.48, 0);
    g.addColorStop(0, fill.replace("A", "0"));
    g.addColorStop(0.7, fill.replace("A", String(a0)));
    g.addColorStop(1, fill.replace("A", String(a0)));
    ctx.beginPath();
    ctx.moveTo(cx - s * 0.48, cy);
    ctx.quadraticCurveTo(cx + s * 0.2, cy - h, cx + s * 0.4, cy - h * 0.8);
    ctx.quadraticCurveTo(cx + s * 0.49, cy, cx + s * 0.4, cy + h * 0.8);
    ctx.quadraticCurveTo(cx + s * 0.2, cy + h, cx - s * 0.48, cy);
    ctx.closePath();
    ctx.fillStyle = g;
    ctx.fill();
  };
  sliver(s * 0.36, 0.55, "rgba(70,60,80,A)");
  sliver(s * 0.24, 1, "rgba(255,255,255,A)");
}

function paintStave(ctx: Ctx, cx: number, cy: number, s: number): void {
  const plank = (g: number): void => {
    ctx.beginPath();
    ctx.moveTo(cx - s * 0.42 - g, cy - s * 0.08 - g);
    ctx.quadraticCurveTo(cx, cy - s * 0.24 - g, cx + s * 0.42 + g, cy - s * 0.08 - g);
    ctx.lineTo(cx + s * 0.42 + g, cy + s * 0.12 + g);
    ctx.quadraticCurveTo(cx, cy + s * 0.02 + g, cx - s * 0.42 - g, cy + s * 0.12 + g);
    ctx.closePath();
  };
  plank(s * 0.045);
  ctx.fillStyle = "#33241f";
  ctx.fill();
  plank(0);
  ctx.fillStyle = "#b97a42";
  ctx.fill();
  ctx.save();
  plank(0);
  ctx.clip();
  ctx.fillStyle = "#dca265";
  ctx.fillRect(cx - s * 0.5, cy - s * 0.26, s, s * 0.17);
  ctx.fillStyle = "#6a4a3c";
  for (const x of [-0.31, 0.21]) ctx.fillRect(cx + x * s, cy - s * 0.3, s * 0.1, s * 0.5);
  ctx.restore();
}

function paintSplinter(ctx: Ctx, cx: number, cy: number, s: number): void {
  const tri = (pts: ReadonlyArray<readonly [number, number]>, fill: string, w = 0): void => {
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(cx + x * s, cy + y * s) : ctx.lineTo(cx + x * s, cy + y * s)));
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (w) {
      ctx.lineWidth = w;
      ctx.lineJoin = "round";
      ctx.strokeStyle = fill;
      ctx.stroke();
    }
  };
  tri([[-0.42, 0.04], [0.06, -0.2], [0.42, -0.02], [-0.04, 0.2]], "rgb(52,92,150)", s * 0.09);
  tri([[-0.42, 0.04], [0.06, -0.2], [0.42, -0.02]], "#ffffff");
  tri([[-0.42, 0.04], [0.42, -0.02], [-0.04, 0.2]], "rgb(150,196,232)");
}

function paintDrop(ctx: Ctx, cx: number, cy: number, s: number): void {
  disc(ctx, cx, cy, s * 0.44, "rgb(150,150,165)");
  disc(ctx, cx, cy, s * 0.33, "#ffffff");
}

/** Paint every particle cell into a 512x512 context (cleared first). */
export function paintParticleAtlas(ctx: Ctx, golden = false): void {
  ctx.clearRect(0, 0, ATLAS_SIZE, ATLAS_SIZE);
  const at = (i: number): [number, number, number, number] => {
    const x0 = (i % ATLAS_GRID) * CELL_PX;
    const y0 = Math.floor(i / ATLAS_GRID) * CELL_PX;
    return [x0, y0, x0 + CELL_PX / 2, y0 + CELL_PX / 2];
  };
  const s = CELL_PX;
  const cell = (i: number, paint: (cx: number, cy: number) => void): void => {
    const [x0, y0, cx, cy] = at(i);
    ctx.save();
    ctx.beginPath();
    ctx.rect(x0, y0, s, s);
    ctx.clip();
    paint(cx, cy);
    ctx.restore();
  };
  cell(CELL.SOFT, (cx, cy) => paintSoft(ctx, cx, cy, s));
  cell(CELL.SMOKE_A, (cx, cy) => paintSmoke(ctx, cx, cy, s, 11));
  cell(CELL.SMOKE_B, (cx, cy) => paintSmoke(ctx, cx, cy, s, 23));
  cell(CELL.SMOKE_C, (cx, cy) => paintSmoke(ctx, cx, cy, s, 37));
  cell(CELL.GLINT, (cx, cy) => paintGlint(ctx, cx, cy, s));
  cell(CELL.RING, (cx, cy) => paintRing(ctx, cx, cy, s));
  cell(CELL.STREAK, (cx, cy) => paintStreak(ctx, cx, cy, s));
  cell(CELL.SNOW, (cx, cy) => paintSnow(ctx, cx, cy, s));
  cell(CELL.HEART, (cx, cy) => paintHeartCell(ctx, cx, cy, s));
  cell(CELL.EMBER, (cx, cy) => paintEmber(ctx, cx, cy, s));
  cell(CELL.PETAL, (cx, cy) => paintPetal(ctx, cx, cy, s));
  const [bx, by] = at(CELL.BOLT);
  paintBolt(ctx, bx, by, s);
  cell(CELL.CHIP, (cx, cy) => paintChip(ctx, cx, cy, s));
  cell(CELL.FLARE, (cx, cy) => paintFlare(ctx, cx, cy, s));
  cell(CELL.CONFETTI, (cx, cy) => paintConfetti(ctx, cx, cy, s));
  cell(CELL.BONE, (cx, cy) => paintBone(ctx, cx, cy, s));
  cell(CELL.SPARK, (cx, cy) => paintSpark(ctx, cx, cy, s));
  cell(CELL.FLAME3, (cx, cy) => paintFlame3(ctx, cx, cy, s));
  cell(CELL.ARROW, (cx, cy) => paintArrow(ctx, cx, cy, s));
  cell(CELL.FPETAL, (cx, cy) => paintFlamePetal(ctx, cx, cy, s));
  cell(CELL.SCRAP, (cx, cy) => paintScrap(ctx, cx, cy, s));
  paintHitCells(ctx, s, cell, golden);
  // The spells' cells (32 to 47).
  cell(CELL.WIRE, (cx, cy) => paintWire(ctx, cx, cy, s));
  cell(CELL.DART, (cx, cy) => paintDart(ctx, cx, cy, s));
  cell(CELL.STAVE, (cx, cy) => paintStave(ctx, cx, cy, s));
  cell(CELL.SPLINTER, (cx, cy) => paintSplinter(ctx, cx, cy, s));
  cell(CELL.DROP, (cx, cy) => paintDrop(ctx, cx, cy, s));
  cell(CELL.TONGUE, (cx, cy) => paintTongue(ctx, cx, cy, s));
  // The crown towers' cells (52 to 57).
  cell(CELL.BRICK, (cx, cy) => paintBrick(ctx, cx, cy, s));
  cell(CELL.TILE, (cx, cy) => paintTile(ctx, cx, cy, s));
  cell(CELL.WISP, (cx, cy) => paintWisp(ctx, cx, cy, s));
  cell(CELL.CROWN, (cx, cy) => paintCrown(ctx, cx, cy, s));
}

/** A flame's tongue: a round foot and one bent tip, ink, body and a light heart. */
function paintTongue(ctx: Ctx, cx: number, cy: number, s: number): void {
  for (const [k, fill] of [[1, "#2c2c2c"], [0.8, "#b8b8b8"], [0.46, "#ffffff"]] as const) {
    const w = s * 0.27 * k;
    const foot = cy + s * 0.44 - (1 - k) * s * 0.1;
    const tip = foot - s * 0.86 * k;
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(cx + w * 0.35, tip);
    ctx.bezierCurveTo(cx + w * 0.1, tip + (foot - tip) * 0.36, cx + w * 1.5, tip + (foot - tip) * 0.5, cx + w, foot - w * 0.75);
    ctx.bezierCurveTo(cx + w * 0.8, foot, cx - w * 0.8, foot, cx - w, foot - w * 0.75);
    ctx.bezierCurveTo(cx - w * 1.25, tip + (foot - tip) * 0.5, cx - w * 0.2, tip + (foot - tip) * 0.42, cx + w * 0.35, tip);
    ctx.fill();
  }
}

// --- decal cells -----------------------------------------------------------

function paintScorch(ctx: Ctx, cx: number, cy: number, s: number): void {
  // Painted white: the decal shader multiplies it by the mark's colour (a
  // warm dark brown leaning toward the floor's dust, decals.ts scorchColor),
  // so the alpha alone draws the shape. A drawn burn, like everything else on
  // the field: a flat uneven patch with a crisp torn edge, a darker heart, an
  // ink line round most of it, three short cracks and a few flecks thrown off.
  const rnd = makeRng(91);
  const n = 44;
  const edge = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    return 0.355 + 0.03 * Math.sin(a * 2 + 0.6) + 0.024 * Math.sin(a * 5 + 2) + 0.012 * Math.sin(a * 9 + 1) + (rnd() - 0.5) * 0.022;
  });
  const blob = (k: number, from = 0, to = n): void => {
    ctx.beginPath();
    for (let i = from; i <= to; i++) {
      const a = (i / n) * Math.PI * 2;
      const r = edge[i % n] * s * k;
      ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    }
  };
  ctx.save();
  ctx.lineCap = ctx.lineJoin = "round";
  ctx.fillStyle = "rgba(255,255,255,0.42)";
  blob(1);
  ctx.fill();
  blob(0.62);
  ctx.fill();
  // The line breaks off twice, like a brush that ran dry.
  ctx.strokeStyle = "rgba(255,255,255,0.75)";
  for (const [from, to, w] of [[2, 17, 5], [20, 36, 6.5]] as const) {
    ctx.lineWidth = w;
    blob(1, from, to);
    ctx.stroke();
  }
  ctx.strokeStyle = "rgba(255,255,255,0.95)";
  for (const [a, len] of [[0.5, 0.3], [2.5, 0.26], [4.4, 0.32]] as const) {
    ctx.beginPath();
    for (let k = 0; k <= 4; k++) {
      const d = s * (0.05 + (len * k) / 4);
      const t = a + (k % 2 ? 0.13 : -0.07);
      ctx.lineTo(cx + Math.cos(t) * d, cy + Math.sin(t) * d);
    }
    ctx.lineWidth = 6;
    ctx.stroke();
  }
  ctx.fillStyle = "rgba(255,255,255,0.7)";
  for (let i = 0; i < 9; i++) {
    const a = rnd() * Math.PI * 2;
    const d = s * (0.41 + rnd() * 0.05);
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 2.5 + rnd() * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function paintCrack(ctx: Ctx, cx: number, cy: number, s: number): void {
  const rnd = makeRng(73);
  disc(ctx, cx, cy, s * 0.16, radial(ctx, cx, cy, s * 0.16, [[0, "rgba(20,16,12,0.7)"], [1, "rgba(20,16,12,0)"]]));
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const branch = (x: number, y: number, a: number, len: number, w: number, depth: number): void => {
    let px = x;
    let py = y;
    const steps = 4;
    ctx.strokeStyle = "rgba(24,18,14,0.85)";
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(px, py);
    for (let i = 0; i < steps; i++) {
      a += (rnd() - 0.5) * 0.7;
      px += Math.cos(a) * (len / steps);
      py += Math.sin(a) * (len / steps);
      ctx.lineTo(px, py);
      if (depth > 0 && rnd() < 0.35) branch(px, py, a + (rnd() < 0.5 ? -0.8 : 0.8), len * 0.45, w * 0.6, depth - 1);
    }
    ctx.stroke();
  };
  for (let i = 0; i < 7; i++) branch(cx, cy, (i / 7) * Math.PI * 2 + rnd() * 0.4, s * (0.32 + rnd() * 0.12), 5, 2);
  ctx.restore();
}

/** Painted grey: it wears the arena's own dust colour (pool.ts decal), so a hole in the snow is blue-grey, not brown. */
function paintCrater(ctx: Ctx, cx: number, cy: number, s: number): void {
  const rnd = makeRng(29);
  disc(ctx, cx, cy, s * 0.46, radial(ctx, cx, cy, s * 0.46, [
    [0, grey(0.13, 0.85)],
    [0.55, grey(0.19, 0.75)],
    [0.75, grey(0.72, 0.75)],
    [0.88, grey(0.6, 0.45)],
    [1, grey(0.6, 0)],
  ]));
  for (let i = 0; i < 16; i++) {
    const a = rnd() * Math.PI * 2;
    const d = s * (0.33 + rnd() * 0.12);
    const r = 3 + rnd() * 6;
    disc(ctx, cx + Math.cos(a) * d, cy + Math.sin(a) * d, r, grey(0.42, 0.9));
    disc(ctx, cx + Math.cos(a) * d - 1, cy + Math.sin(a) * d - 1.5, r * 0.6, grey(0.86, 0.9));
  }
}

/**
 * The spell-area and deploy ring, two-tone (art bible 8): the decal shader
 * reads red as the tinted band (the team colour), green as the cream inner
 * rim (RING_RIM, under the bloom threshold) and blue as a faint tinted fill. The band's outer edge sits at the
 * cell's edge, so the ring is drawn at the true radius.
 */
function paintDecalRing(ctx: Ctx, cx: number, cy: number, s: number): void {
  const R = s * 0.5;
  // Faint fill toward the band (light: the units inside must stay clear).
  disc(ctx, cx, cy, R * 0.86, radial(ctx, cx, cy, R * 0.86, [
    [0, "rgba(0,0,255,0.03)"],
    [0.75, "rgba(0,0,255,0.07)"],
    [1, "rgba(0,0,255,0.15)"],
  ]));
  ctx.save();
  // Team band: the outer 12% of the radius.
  ctx.beginPath();
  ctx.arc(cx, cy, R * 0.975, 0, Math.PI * 2);
  ctx.arc(cx, cy, R * 0.86, 0, Math.PI * 2, true);
  ctx.fillStyle = "#ff0000";
  ctx.fill();
  // White inner rim along its inside edge.
  ctx.beginPath();
  ctx.arc(cx, cy, R * 0.875, 0, Math.PI * 2);
  ctx.arc(cx, cy, R * 0.82, 0, Math.PI * 2, true);
  ctx.fillStyle = "#00ff00";
  ctx.fill();
  ctx.restore();
}

function paintShadow(ctx: Ctx, cx: number, cy: number, s: number): void {
  disc(ctx, cx, cy, s * 0.48, radial(ctx, cx, cy, s * 0.48, [
    [0, "rgba(0,0,0,0.85)"],
    [0.6, "rgba(0,0,0,0.6)"],
    [1, "rgba(0,0,0,0)"],
  ]));
}

/** Paint the 1024x512 decal atlas (cleared first). */
export function paintDecalAtlas(ctx: Ctx): void {
  ctx.clearRect(0, 0, DECAL_COLS * DECAL_PX, DECAL_ROWS * DECAL_PX);
  const s = DECAL_PX;
  const cell = (i: number, paint: (cx: number, cy: number) => void): void => {
    const x0 = (i % DECAL_COLS) * s;
    const y0 = Math.floor(i / DECAL_COLS) * s;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x0, y0, s, s);
    ctx.clip();
    paint(x0 + s / 2, y0 + s / 2);
    ctx.restore();
  };
  cell(DECAL_CELL.scorch, (cx, cy) => paintScorch(ctx, cx, cy, s));
  cell(DECAL_CELL.crack, (cx, cy) => paintCrack(ctx, cx, cy, s));
  cell(DECAL_CELL.crater, (cx, cy) => paintCrater(ctx, cx, cy, s));
  cell(DECAL_CELL.ring, (cx, cy) => paintDecalRing(ctx, cx, cy, s));
  cell(DECAL_CELL.shadow, (cx, cy) => paintShadow(ctx, cx, cy, s));
}

function canvasTexture(w: number, h: number, paint: (ctx: Ctx) => void): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  if (ctx) paint(ctx);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.userData.shared = true;
  return tex;
}

/** The particle atlas texture (created once, at FX init). */
export function makeParticleAtlas(golden = false): THREE.CanvasTexture {
  return canvasTexture(ATLAS_SIZE, ATLAS_SIZE, (ctx) => paintParticleAtlas(ctx, golden));
}

/** The decal atlas texture (created once, at FX init). */
export function makeDecalAtlas(): THREE.CanvasTexture {
  return canvasTexture(DECAL_COLS * DECAL_PX, DECAL_ROWS * DECAL_PX, paintDecalAtlas);
}
