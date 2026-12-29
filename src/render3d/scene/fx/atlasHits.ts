/**
 * The particle atlas's cells for blows, shots and landings (indexes 24 to
 * 31), painted in greys like the other cells so the instance
 * colour tints them: an ink rim, one shaded band and a light heart.
 *
 * Owner rule (atlas.ts): no star of any number of points, no crescent, no
 * cross. A blow's pop is a cloud of round lobes, a cut is one thin stroke,
 * claws are three strokes side by side, and nothing sprays rays out of a
 * point. ornaments.test.ts reads every path painted here.
 */

/** Cell indexes (atlas.ts merges them into CELL). */
export const HIT_CELL = {
  /** One long thin cut, along x, fattest near its head (+x). */
  SLASH: 24,
  /** A cloud of uneven round lobes round a light heart (a crushing blow, a burst). */
  POW: 25,
  /** Three claw strokes side by side, along x. */
  CLAW: 26,
  /** Two rows of small blunt teeth closing (a nip). */
  CHOMP: 27,
  /** A chunky splinter with a lit face and a shaded one (the Golden Age: a chip of glazed tile). */
  SHARD: 28,
  /** A crisp hoop with an ink line on both sides (landings, twangs; the Golden Age's is a double hoop, like the rim of a brass tray). */
  HOOP: 29,
  /** A short zigzag of lightning, along x. */
  ZAG: 30,
  /** A small pennant on its stick (a beaten troop leaves one behind; tint it the team's colour). */
  FLAG: 31,
} as const;

type Ctx = CanvasRenderingContext2D;
type P = readonly [x: number, y: number];
/** A brush on one cell: its centre, its size, and its shapes in cell units about the centre. */
interface Brush {
  ctx: Ctx;
  cx: number;
  cy: number;
  s: number;
}

/** Greys: the outlined cells' ink (atlas.ts CELL_INK), a shaded band, a bright one, the light heart. */
const [INK, SHADE, BRIGHT, LIGHT] = ["#333", "#aeaeae", "#d8d8d8", "#fff"];

function dot({ ctx, cx, cy, s }: Brush, x: number, y: number, r: number, fill: string): void {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(cx + x * s, cy + y * s, r * s, 0, Math.PI * 2);
  ctx.fill();
}

/** A closed shape through `pts` (filled), or an open line `width` wide. */
function shape({ ctx, cx, cy, s }: Brush, pts: readonly P[], fill: string, width = 0): void {
  ctx.lineJoin = ctx.lineCap = "round";
  ctx.beginPath();
  for (const [x, y] of pts) ctx.lineTo(cx + x * s, cy + y * s);
  if (width) {
    ctx.lineWidth = width * s;
    ctx.strokeStyle = fill;
    ctx.stroke();
    return;
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

/** A thin stroke along x from `x0` to `x1` at height `y`, `half` thick at 62% of its length: ink, then light. */
function stroke({ ctx, cx, cy, s }: Brush, x0: number, x1: number, y: number, half: number): void {
  for (const [g, fill] of [[0, INK], [0.028, LIGHT]] as const) {
    const [a, b, h] = [cx + (x0 + g * 2) * s, cx + (x1 - g) * s, (half - g) * s];
    const at = a + (b - a) * 0.62;
    const c = cy + y * s;
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(a, c + s * 0.03);
    ctx.quadraticCurveTo(at - (at - a) * 0.3, c - h, at, c - h);
    ctx.quadraticCurveTo(at + (b - at) * 0.6, c - h * 0.8, b, c);
    ctx.quadraticCurveTo(at + (b - at) * 0.5, c + h, at, c + h);
    ctx.quadraticCurveTo(at - (at - a) * 0.3, c + h, a, c + s * 0.03);
    ctx.fill();
  }
}

/**
 * The pop's lobes: angle (turns), distance and radius (cell units). Uneven
 * on purpose: a cloud that burst, never a flower or a cog.
 */
const LOBES: ReadonlyArray<readonly [number, number, number]> = [
  [0.03, 0.27, 0.19], [0.17, 0.38, 0.075], [0.29, 0.21, 0.21], [0.45, 0.36, 0.1], [0.59, 0.22, 0.18], [0.71, 0.38, 0.06], [0.84, 0.27, 0.16],
];

/** Ink, then the cloud, then it again smaller, lifted toward the light. */
function pow(b: Brush): void {
  for (const [k, lift, grow, fill] of [[1, 0, 0.042, "#1d1d1d"], [1, 0, 0, BRIGHT], [0.82, 0.035, 0, LIGHT]] as const) {
    dot(b, 0, -lift, 0.27 * k + grow, fill);
    for (const [a, d, r] of LOBES) dot(b, Math.cos(a * 6.283) * d * k, Math.sin(a * 6.283) * d * k - lift, r * k + grow, fill);
  }
}

function chomp(b: Brush): void {
  for (const [g, fill] of [[0.05, INK], [0, LIGHT]] as const) {
    for (let i = 0; i < 7; i++) {
      // Four teeth above, three below, closing on each other.
      const [x, y, h] = i < 4 ? [i * 0.2 - 0.3, -0.34, 0.28 + g] : [i * 0.2 - 1, 0.36, -0.28 - g];
      const w = 0.085 + g;
      shape(b, [[x - w, y], [x + w, y], [x + w * 0.45, y + h], [x - w * 0.45, y + h]], fill);
    }
  }
}

const SPLINTER: readonly P[] = [[-0.36, 0.12], [-0.06, -0.34], [0.3, -0.2], [0.36, 0.16], [0.04, 0.32]];
const TILE: readonly P[] = [[-0.31, -0.27], [0.33, -0.31], [0.31, 0.28], [-0.28, 0.31]];

/** A splinter knocked loose, or the Golden Age's square glazed tile with a shine across one corner. */
function shard(b: Brush, golden: boolean): void {
  const pts = golden ? TILE : SPLINTER;
  shape(b, [...pts, pts[0]], INK, 0.14);
  shape(b, pts, golden ? LIGHT : SHADE);
  if (golden) {
    shape(b, TILE.map(([x, y]) => [x * 0.66, y * 0.66]), SHADE);
    shape(b, [[-0.12, 0.03], [0.03, -0.12]], LIGHT, 0.075);
  } else shape(b, [SPLINTER[0], SPLINTER[1], SPLINTER[2], [0.02, 0.05]], LIGHT);
}

/** A hoop; the Golden Age's has a line engraved round its middle, like the rim of a brass tray. */
function hoop(b: Brush, golden: boolean): void {
  const turn = Array.from({ length: 49 }, (_, i): P => [Math.cos((i * Math.PI) / 24) * 0.41, Math.sin((i * Math.PI) / 24) * 0.41]);
  shape(b, turn, INK, 0.15);
  shape(b, turn, LIGHT, 0.1);
  if (golden) shape(b, turn, INK, 0.026);
}

/** A pennant with one point, flying off its stick. */
function flag(b: Brush): void {
  const cloth: readonly P[] = [[-0.2, -0.4], [0.4, -0.2], [-0.2, 0.04]];
  shape(b, [...cloth, cloth[0]], INK, 0.13);
  shape(b, [[-0.24, -0.42], [-0.24, 0.42]], INK, 0.16);
  shape(b, cloth, LIGHT);
  shape(b, [[-0.2, -0.17], [0.4, -0.2], [-0.2, 0.04]], BRIGHT);
  shape(b, [[-0.24, -0.41], [-0.24, 0.41]], SHADE, 0.075);
}

/** Paint this module's cells for an edition; `cell` clips to a cell and hands its centre (atlas.ts). */
export function paintHitCells(ctx: Ctx, s: number, cell: (i: number, paint: (cx: number, cy: number) => void) => void, golden: boolean): void {
  const on = (i: number, paint: (b: Brush, golden: boolean) => void): void => cell(i, (cx, cy) => paint({ ctx, cx, cy, s }, golden));
  on(HIT_CELL.SLASH, (b) => stroke(b, -0.495, 0.495, 0, 0.07));
  on(HIT_CELL.POW, (b) => pow(b));
  on(HIT_CELL.CLAW, (b) => [-0.25, 0, 0.25].forEach((y) => stroke(b, Math.abs(y) - 0.48, 0.46 - y * y, y, 0.085)));
  on(HIT_CELL.CHOMP, chomp);
  on(HIT_CELL.SHARD, shard);
  on(HIT_CELL.HOOP, hoop);
  on(HIT_CELL.FLAG, flag);
  on(HIT_CELL.ZAG, (b) => {
    for (const [w, fill] of [[0.17, INK], [0.09, LIGHT]] as const) shape(b, [[-0.42, 0.1], [-0.16, -0.17], [-0.04, 0.12], [0.18, -0.14], [0.42, 0.06]], fill, w);
  });
}
