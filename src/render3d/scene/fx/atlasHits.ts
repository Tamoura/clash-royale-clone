/**
 * The particle atlas's cells for blows, shots and landings (indexes 24 to
 * 31), painted in greys like the other cells so the instance colour tints
 * them: an ink rim, one shaded band and a light heart.
 *
 * Owner rule (atlas.ts): no star of any number of points, no crescent, no
 * cross. A blow's pop is a cloud of round lobes, a cut is one leaf-shaped
 * stroke, claws are three strokes side by side, and nothing sprays rays out
 * of a point. ornaments.test.ts reads every path painted here.
 */

/** Cell indexes (atlas.ts merges them into CELL). */
export const HIT_CELL = {
  /** One leaf-shaped cut, along x, fattest near its head (+x). */
  SLASH: 24,
  /** A pop of round lobes round a light heart (a crushing blow, a burst). */
  POW: 25,
  /** Three claw strokes side by side, along x. */
  CLAW: 26,
  /** Two rows of small round teeth closing (a nip). */
  CHOMP: 27,
  /** A chunky splinter with a lit face and a shaded one. */
  SHARD: 28,
  /** A round-backed flash drawn to a point at +x (a barrel's fire, a thrust's tip). */
  DART: 29,
  /** A crisp hoop with an ink line on both sides (landings, magic). */
  HOOP: 30,
  /** A short zigzag of lightning, along x. */
  ZAG: 31,
} as const;

type Ctx = CanvasRenderingContext2D;
type P = readonly [number, number];

const grey = (v: number): string => {
  const c = Math.round(v * 255);
  return `rgb(${c},${c},${c})`;
};
/** The outlined cells' ink (atlas.ts CELL_INK). */
const INK = grey(0.2);
const SHADE = grey(0.74);
const LIGHT = "#ffffff";

function dot(ctx: Ctx, x: number, y: number, r: number, fill: string): void {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

/** A leaf-shaped stroke from (x0, y) to (x1, y), `half` thick at 62% of its length, bowed by `bow`. */
function leaf(ctx: Ctx, x0: number, x1: number, y: number, half: number, bow: number): void {
  const at = x0 + (x1 - x0) * 0.62;
  ctx.beginPath();
  ctx.moveTo(x0, y + bow);
  ctx.quadraticCurveTo(at - (at - x0) * 0.4, y - half * 0.9, at, y - half);
  ctx.quadraticCurveTo(at + (x1 - at) * 0.7, y - half * 0.7, x1, y + bow * 0.4);
  ctx.quadraticCurveTo(at + (x1 - at) * 0.5, y + half * 0.8, at, y + half);
  ctx.quadraticCurveTo(at - (at - x0) * 0.4, y + half * 0.9, x0, y + bow);
  ctx.closePath();
}

function paintSlash(ctx: Ctx, cx: number, cy: number, s: number): void {
  // Long and thin: a clean cut, not a leaf (the ink is a hair, the heart is most of it).
  ctx.fillStyle = INK;
  leaf(ctx, cx - s * 0.495, cx + s * 0.495, cy, s * 0.1, 0);
  ctx.fill();
  ctx.fillStyle = grey(0.86);
  leaf(ctx, cx - s * 0.44, cx + s * 0.47, cy, s * 0.068, 0);
  ctx.fill();
  ctx.fillStyle = LIGHT;
  leaf(ctx, cx - s * 0.36, cx + s * 0.45, cy, s * 0.045, 0);
  ctx.fill();
}

/**
 * The pop's lobes: angle (turns), distance and radius (cell units). Uneven
 * on purpose: a cloud that burst, never a flower or a cog.
 */
const LOBES: ReadonlyArray<readonly [number, number, number]> = [
  [0.02, 0.27, 0.15], [0.13, 0.3, 0.1], [0.24, 0.26, 0.16], [0.37, 0.31, 0.11], [0.48, 0.25, 0.17],
  [0.61, 0.3, 0.12], [0.72, 0.28, 0.14], [0.83, 0.32, 0.09], [0.92, 0.27, 0.13],
];

/** The lobed cloud, `k` times its size, turned by `turn` (turns), its rim grown by `grow` (cell units). */
function cloud(ctx: Ctx, cx: number, cy: number, s: number, k: number, turn: number, grow: number, fill: string): void {
  dot(ctx, cx, cy, s * (0.27 * k + grow), fill);
  for (const [a, d, r] of LOBES) {
    const t = (a + turn) * Math.PI * 2;
    dot(ctx, cx + Math.cos(t) * d * k * s, cy + Math.sin(t) * d * k * s, s * (r * k + grow), fill);
  }
}

function paintPow(ctx: Ctx, cx: number, cy: number, s: number): void {
  cloud(ctx, cx, cy, s, 1, 0, 0.035, INK);
  cloud(ctx, cx, cy, s, 1, 0, 0, SHADE);
  cloud(ctx, cx - s * 0.015, cy - s * 0.03, s, 0.8, 0.02, 0, grey(0.92));
  cloud(ctx, cx - s * 0.03, cy - s * 0.05, s, 0.5, 0.3, 0, LIGHT);
}

function paintClaw(ctx: Ctx, cx: number, cy: number, s: number): void {
  const row = (dy: number, x0: number, x1: number): void => {
    ctx.fillStyle = INK;
    leaf(ctx, cx + x0 * s, cx + x1 * s, cy + dy * s, s * 0.09, s * 0.04);
    ctx.fill();
    ctx.fillStyle = LIGHT;
    leaf(ctx, cx + (x0 + 0.07) * s, cx + (x1 - 0.05) * s, cy + dy * s, s * 0.048, s * 0.035);
    ctx.fill();
  };
  row(-0.25, -0.36, 0.4);
  row(0, -0.46, 0.46);
  row(0.25, -0.4, 0.34);
}

function paintChomp(ctx: Ctx, cx: number, cy: number, s: number): void {
  const tooth = (x: number, y: number, h: number, grow: number, fill: string): void => {
    const w = 0.085 + grow;
    ctx.beginPath();
    ctx.moveTo(cx + (x - w) * s, cy + (y - h * 0.16) * s);
    ctx.lineTo(cx + (x + w) * s, cy + (y - h * 0.16) * s);
    ctx.lineTo(cx + (x + w * 0.42) * s, cy + (y + h) * s);
    ctx.lineTo(cx + (x - w * 0.42) * s, cy + (y + h) * s);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  };
  for (const [grow, fill] of [[0.05, INK], [0, LIGHT]] as const) {
    for (const x of [-0.3, -0.1, 0.1, 0.3]) tooth(x, -0.3, 0.24 + grow, grow, fill);
    for (const x of [-0.2, 0, 0.2]) tooth(x, 0.32, -(0.24 + grow), grow, fill);
  }
}

/** The splinter's outline (cell units about the centre). */
export const SHARD_SHAPE: ReadonlyArray<P> = [[-0.36, 0.12], [-0.06, -0.34], [0.3, -0.2], [0.36, 0.16], [0.04, 0.32]];

function paintShard(ctx: Ctx, cx: number, cy: number, s: number): void {
  const poly = (pts: ReadonlyArray<P>): void => {
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(cx + x * s, cy + y * s) : ctx.lineTo(cx + x * s, cy + y * s)));
    ctx.closePath();
  };
  poly(SHARD_SHAPE);
  ctx.lineJoin = "round";
  ctx.lineWidth = s * 0.15;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.fillStyle = grey(0.68);
  ctx.fill();
  poly([[-0.36, 0.12], [-0.06, -0.34], [0.3, -0.2], [0.02, 0.05]]);
  ctx.fillStyle = LIGHT;
  ctx.fill();
}

function paintDart(ctx: Ctx, cx: number, cy: number, s: number): void {
  const drop = (g: number, fill: string): void => {
    ctx.beginPath();
    ctx.moveTo(cx + (0.48 + g * 0.2) * s, cy);
    ctx.quadraticCurveTo(cx + 0.12 * s, cy - (0.2 + g) * s, cx - 0.12 * s, cy - (0.17 + g) * s);
    ctx.quadraticCurveTo(cx - (0.32 + g) * s, cy - 0.1 * s, cx - (0.32 + g) * s, cy);
    ctx.quadraticCurveTo(cx - (0.32 + g) * s, cy + 0.1 * s, cx - 0.12 * s, cy + (0.17 + g) * s);
    ctx.quadraticCurveTo(cx + 0.12 * s, cy + (0.2 + g) * s, cx + (0.48 + g * 0.2) * s, cy);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  };
  drop(0.06, INK);
  drop(0, SHADE);
  drop(-0.06, LIGHT);
}

function paintHoop(ctx: Ctx, cx: number, cy: number, s: number): void {
  for (const [w, c] of [[0.14, INK], [0.092, LIGHT]] as const) {
    ctx.lineWidth = s * w;
    ctx.strokeStyle = c;
    ctx.beginPath();
    ctx.arc(cx, cy, s * 0.415, 0, Math.PI * 2);
    ctx.stroke();
  }
}

/** The zigzag's corners (cell units about the centre). */
const ZAG: ReadonlyArray<P> = [[-0.42, 0.1], [-0.16, -0.17], [-0.04, 0.12], [0.18, -0.14], [0.42, 0.06]];

function paintZag(ctx: Ctx, cx: number, cy: number, s: number): void {
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  for (const [w, c] of [[0.17, INK], [0.095, SHADE], [0.05, LIGHT]] as const) {
    ctx.lineWidth = s * w;
    ctx.strokeStyle = c;
    ctx.beginPath();
    ZAG.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(cx + x * s, cy + y * s) : ctx.lineTo(cx + x * s, cy + y * s)));
    ctx.stroke();
  }
}

/** Paint cells 24 to 31; `cell` clips to a cell and hands its centre (atlas.ts). */
export function paintHitCells(ctx: Ctx, s: number, cell: (i: number, paint: (cx: number, cy: number) => void) => void): void {
  cell(HIT_CELL.SLASH, (cx, cy) => paintSlash(ctx, cx, cy, s));
  cell(HIT_CELL.POW, (cx, cy) => paintPow(ctx, cx, cy, s));
  cell(HIT_CELL.CLAW, (cx, cy) => paintClaw(ctx, cx, cy, s));
  cell(HIT_CELL.CHOMP, (cx, cy) => paintChomp(ctx, cx, cy, s));
  cell(HIT_CELL.SHARD, (cx, cy) => paintShard(ctx, cx, cy, s));
  cell(HIT_CELL.DART, (cx, cy) => paintDart(ctx, cx, cy, s));
  cell(HIT_CELL.HOOP, (cx, cy) => paintHoop(ctx, cx, cy, s));
  cell(HIT_CELL.ZAG, (cx, cy) => paintZag(ctx, cx, cy, s));
}
