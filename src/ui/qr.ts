/**
 * QR codes, made and drawn by the game itself (S21): no outside service and
 * nothing fetched. A friend's tablet reads one with its own camera app,
 * which opens the link inside; the game never asks for the camera.
 *
 * What it makes: byte mode (the text as UTF-8), versions 1 to 10 (21 to 57
 * modules a side, up to 213 bytes at level M), the standard eight masks
 * with the usual penalty rules, and the quiet zone of four light modules
 * around the code when drawn. The error correction level is M by default:
 * about 15% of the code can be smudged or glared and it still reads, while
 * the modules stay big enough for a phone held over a tablet (an invite
 * link fits version 4 or 5, 33 or 37 modules a side).
 *
 * The method is the one in the QR code standard (ISO/IEC 18004): data
 * codewords, Reed-Solomon error correction over GF(256) with the 0x11D
 * field polynomial, blocks interleaved, function patterns, the zig-zag
 * data path, a mask, and the BCH-coded format and version bits.
 */

/** Error correction level: L about 7%, M 15%, Q 25%, H 30% of the code may be damaged. */
export type QrLevel = "L" | "M" | "Q" | "H";

const LEVEL_INDEX: Record<QrLevel, number> = { L: 0, M: 1, Q: 2, H: 3 };
/** The two format bits for each level (the standard's own order: M is 00). */
const LEVEL_BITS: Record<QrLevel, number> = { L: 1, M: 0, Q: 3, H: 2 };

export const QR_MAX_VERSION = 10;
/** Light modules on every side of the code when drawn (the standard asks for four). */
export const QR_QUIET = 4;

/** Error correction codewords in each block, by level then version (index 0 unused). */
const ECC_PER_BLOCK: readonly (readonly number[])[] = [
  [-1, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18],
  [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26],
  [-1, 13, 22, 18, 26, 18, 24, 18, 22, 20, 24],
  [-1, 17, 28, 22, 16, 22, 28, 26, 26, 24, 28],
];
/** Error correction blocks, by level then version (index 0 unused). */
const BLOCK_COUNT: readonly (readonly number[])[] = [
  [-1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4],
  [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5],
  [-1, 1, 1, 2, 2, 4, 4, 6, 6, 8, 8],
  [-1, 1, 1, 2, 4, 4, 4, 5, 6, 8, 8],
];

/** A made code: `size` modules a side, dark[y][x] true for a dark module. */
export interface QrCode {
  version: number;
  size: number;
  level: QrLevel;
  mask: number;
  dark: boolean[][];
}

// ---- Reed-Solomon over GF(256) -------------------------------------------------------

/** x times y in GF(2^8) modulo x^8 + x^4 + x^3 + x^2 + 1 (0x11D). */
function gfMul(x: number, y: number): number {
  let z = 0;
  for (let i = 7; i >= 0; i--) {
    z = (z << 1) ^ ((z >>> 7) * 0x11d);
    z ^= ((y >>> i) & 1) * x;
  }
  return z & 0xff;
}

/** The generator polynomial of `degree` (roots 2^0 .. 2^(degree-1)), highest term dropped. */
function rsDivisor(degree: number): number[] {
  const out = new Array<number>(degree).fill(0);
  out[degree - 1] = 1;
  let root = 1;
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < degree; j++) {
      out[j] = gfMul(out[j], root);
      if (j + 1 < degree) out[j] ^= out[j + 1];
    }
    root = gfMul(root, 0x02);
  }
  return out;
}

/** The `degree` error correction codewords for `data` (exported for the tests' known example). */
export function reedSolomon(data: readonly number[], degree: number): number[] {
  const divisor = rsDivisor(degree);
  const out = new Array<number>(degree).fill(0);
  for (const b of data) {
    const factor = b ^ (out.shift() as number);
    out.push(0);
    for (let i = 0; i < degree; i++) out[i] ^= gfMul(divisor[i], factor);
  }
  return out;
}

// ---- Sizes ---------------------------------------------------------------------------

/** Modules left for data and error correction once the function patterns are drawn. */
function rawDataModules(version: number): number {
  let r = (16 * version + 128) * version + 64;
  if (version >= 2) {
    const align = Math.floor(version / 7) + 2;
    r -= (25 * align - 10) * align - 55;
    if (version >= 7) r -= 36;
  }
  return r;
}

/** How many data codewords a version holds at a level. */
export function dataCodewords(version: number, level: QrLevel): number {
  const l = LEVEL_INDEX[level];
  return Math.floor(rawDataModules(version) / 8) - ECC_PER_BLOCK[l][version] * BLOCK_COUNT[l][version];
}

/** Centres of the alignment patterns along each axis (none for version 1). */
export function alignmentCentres(version: number): number[] {
  if (version === 1) return [];
  const count = Math.floor(version / 7) + 2;
  const size = version * 4 + 17;
  const step = Math.ceil((version * 4 + 4) / (count * 2 - 2)) * 2;
  const out = [6];
  for (let pos = size - 7; out.length < count; pos -= step) out.splice(1, 0, pos);
  return out;
}

/** The text as UTF-8 bytes. */
function utf8(text: string): number[] {
  return Array.from(new TextEncoder().encode(text));
}

// ---- Data ----------------------------------------------------------------------------

/** The data codewords: byte mode, the length, the bytes, a terminator and the pad pattern. */
function dataBytes(bytes: readonly number[], version: number, level: QrLevel): number[] {
  const bits: number[] = [];
  const put = (value: number, len: number): void => {
    for (let i = len - 1; i >= 0; i--) bits.push((value >>> i) & 1);
  };
  put(0b0100, 4);
  put(bytes.length, version <= 9 ? 8 : 16);
  for (const b of bytes) put(b, 8);
  const capacity = dataCodewords(version, level) * 8;
  put(0, Math.min(4, capacity - bits.length));
  put(0, (8 - (bits.length % 8)) % 8);
  const out: number[] = [];
  for (let i = 0; i < bits.length; i += 8) out.push(bits.slice(i, i + 8).reduce((a, b) => (a << 1) | b, 0));
  for (let pad = 0xec; out.length < capacity / 8; pad ^= 0xec ^ 0x11) out.push(pad);
  return out;
}

/** Split into blocks, add each block's error correction, and interleave. */
function withErrorCorrection(data: readonly number[], version: number, level: QrLevel): number[] {
  const l = LEVEL_INDEX[level];
  const blocks = BLOCK_COUNT[l][version];
  const eccLen = ECC_PER_BLOCK[l][version];
  const raw = Math.floor(rawDataModules(version) / 8);
  const short = blocks - (raw % blocks);
  const shortLen = Math.floor(raw / blocks);
  const dat: number[][] = [];
  const ecc: number[][] = [];
  let k = 0;
  for (let i = 0; i < blocks; i++) {
    const len = shortLen - eccLen + (i < short ? 0 : 1);
    const d = data.slice(k, k + len);
    k += len;
    dat.push(d);
    ecc.push(reedSolomon(d, eccLen));
  }
  const out: number[] = [];
  const longest = Math.max(...dat.map((d) => d.length));
  for (let i = 0; i < longest; i++) for (const d of dat) if (i < d.length) out.push(d[i]);
  for (let i = 0; i < eccLen; i++) for (const e of ecc) out.push(e[i]);
  return out;
}

// ---- The matrix ----------------------------------------------------------------------

/** The format bits (level and mask) with their BCH error correction and the standard's XOR. */
export function formatBits(level: QrLevel, mask: number): number {
  const data = (LEVEL_BITS[level] << 3) | mask;
  let rem = data;
  for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
  return ((data << 10) | rem) ^ 0x5412;
}

/** The version bits (version 7 and up) with their BCH error correction. */
export function versionBits(version: number): number {
  let rem = version;
  for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
  return (version << 12) | rem;
}

const bit = (x: number, i: number): boolean => ((x >>> i) & 1) !== 0;

/** Whether mask `m` flips the module at column x, row y. */
function masked(m: number, x: number, y: number): boolean {
  switch (m) {
    case 0:
      return (x + y) % 2 === 0;
    case 1:
      return y % 2 === 0;
    case 2:
      return x % 3 === 0;
    case 3:
      return (x + y) % 3 === 0;
    case 4:
      return (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0;
    case 5:
      return ((x * y) % 2) + ((x * y) % 3) === 0;
    case 6:
      return (((x * y) % 2) + ((x * y) % 3)) % 2 === 0;
    default:
      return (((x + y) % 2) + ((x * y) % 3)) % 2 === 0;
  }
}

class Grid {
  readonly dark: boolean[][];
  readonly fixed: boolean[][];
  constructor(readonly size: number) {
    this.dark = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));
    this.fixed = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));
  }
  set(x: number, y: number, dark: boolean): void {
    this.dark[y][x] = dark;
    this.fixed[y][x] = true;
  }
}

function drawFunctionPatterns(g: Grid, version: number): void {
  const n = g.size;
  for (let i = 0; i < n; i++) {
    g.set(6, i, i % 2 === 0);
    g.set(i, 6, i % 2 === 0);
  }
  // Finders with their light separators.
  for (const [cx, cy] of [
    [3, 3],
    [n - 4, 3],
    [3, n - 4],
  ]) {
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const x = cx + dx;
        const y = cy + dy;
        if (x < 0 || y < 0 || x >= n || y >= n) continue;
        const d = Math.max(Math.abs(dx), Math.abs(dy));
        g.set(x, y, d !== 2 && d !== 4);
      }
    }
  }
  const centres = alignmentCentres(version);
  const last = centres.length - 1;
  centres.forEach((cx, i) =>
    centres.forEach((cy, j) => {
      // Not over the three finders.
      if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) return;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) g.set(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }),
  );
  drawFormat(g, "M", 0); // reserved now, written for real once the mask is chosen
  if (version >= 7) {
    const v = versionBits(version);
    for (let i = 0; i < 18; i++) {
      const a = n - 11 + (i % 3);
      const b = Math.floor(i / 3);
      g.set(a, b, bit(v, i));
      g.set(b, a, bit(v, i));
    }
  }
}

function drawFormat(g: Grid, level: QrLevel, mask: number): void {
  const f = formatBits(level, mask);
  const n = g.size;
  for (let i = 0; i <= 5; i++) g.set(8, i, bit(f, i));
  g.set(8, 7, bit(f, 6));
  g.set(8, 8, bit(f, 7));
  g.set(7, 8, bit(f, 8));
  for (let i = 9; i < 15; i++) g.set(14 - i, 8, bit(f, i));
  for (let i = 0; i < 8; i++) g.set(n - 1 - i, 8, bit(f, i));
  for (let i = 8; i < 15; i++) g.set(8, n - 15 + i, bit(f, i));
  g.set(8, n - 8, true); // the dark module
}

/** Lay the codewords along the zig-zag path, two columns at a time from the bottom right. */
function drawCodewords(g: Grid, words: readonly number[]): void {
  const n = g.size;
  let i = 0;
  for (let right = n - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < n; vert++) {
      for (let j = 0; j < 2; j++) {
        const x = right - j;
        const up = ((right + 1) & 2) === 0;
        const y = up ? n - 1 - vert : vert;
        if (g.fixed[y][x]) continue;
        if (i < words.length * 8) g.dark[y][x] = bit(words[i >>> 3], 7 - (i & 7));
        i++;
      }
    }
  }
}

function applyMask(g: Grid, m: number): void {
  for (let y = 0; y < g.size; y++) for (let x = 0; x < g.size; x++) if (!g.fixed[y][x] && masked(m, x, y)) g.dark[y][x] = !g.dark[y][x];
}

/** The standard's four penalty rules: long runs, 2x2 blocks, finder look-alikes, dark balance. */
export function penalty(dark: readonly (readonly boolean[])[]): number {
  const n = dark.length;
  let score = 0;
  const at = (x: number, y: number, rows: boolean): boolean => (rows ? dark[y][x] : dark[x][y]);
  const FINDER_A = [true, false, true, true, true, false, true, false, false, false, false];
  const FINDER_B = [...FINDER_A].reverse();
  for (const rows of [true, false]) {
    for (let y = 0; y < n; y++) {
      let run = 1;
      for (let x = 1; x <= n; x++) {
        if (x < n && at(x, y, rows) === at(x - 1, y, rows)) {
          run++;
          continue;
        }
        if (run >= 5) score += 3 + (run - 5);
        run = 1;
      }
      for (let x = 0; x + 11 <= n; x++) {
        for (const pat of [FINDER_A, FINDER_B]) {
          if (pat.every((d, k) => at(x + k, y, rows) === d)) score += 40;
        }
      }
    }
  }
  for (let y = 0; y + 1 < n; y++) {
    for (let x = 0; x + 1 < n; x++) {
      const c = dark[y][x];
      if (dark[y][x + 1] === c && dark[y + 1][x] === c && dark[y + 1][x + 1] === c) score += 3;
    }
  }
  let count = 0;
  for (const row of dark) for (const d of row) if (d) count++;
  const total = n * n;
  score += (Math.ceil(Math.abs(count * 20 - total * 10) / total) - 1) * 10;
  return score;
}

/** The smallest version (1 to 10) that holds this many bytes at this level, or null. */
export function versionFor(byteCount: number, level: QrLevel): number | null {
  for (let v = 1; v <= QR_MAX_VERSION; v++) {
    const bits = 4 + (v <= 9 ? 8 : 16) + byteCount * 8;
    if (bits <= dataCodewords(v, level) * 8) return v;
  }
  return null;
}

/**
 * Make the QR code for `text`. Null when it is too long for version 10
 * (an invite link is far shorter). `mask` fixes the mask (tests); by
 * default the one with the lowest penalty is used.
 */
export function makeQr(text: string, level: QrLevel = "M", mask?: number): QrCode | null {
  const bytes = utf8(text);
  const version = versionFor(bytes.length, level);
  if (version === null) return null;
  const words = withErrorCorrection(dataBytes(bytes, version, level), version, level);
  const build = (m: number): Grid => {
    const g = new Grid(version * 4 + 17);
    drawFunctionPatterns(g, version);
    drawCodewords(g, words);
    applyMask(g, m);
    drawFormat(g, level, m);
    return g;
  };
  let best = mask ?? 0;
  if (mask === undefined) {
    let lowest = Infinity;
    for (let m = 0; m < 8; m++) {
      const p = penalty(build(m).dark);
      if (p < lowest) {
        lowest = p;
        best = m;
      }
    }
  }
  const g = build(best);
  return { version, size: g.size, level, mask: best, dark: g.dark };
}

/**
 * The code as an SVG: one dark path on a white square that includes the
 * quiet zone, sharp edges, dark on white in both editions (cameras read
 * that best). `label` is what a screen reader says. Sized by CSS.
 */
export function qrSvg(text: string, opts: { label: string; className?: string; level?: QrLevel }): string | null {
  const qr = makeQr(text, opts.level ?? "M");
  if (!qr) return null;
  const side = qr.size + QR_QUIET * 2;
  let d = "";
  qr.dark.forEach((row, y) => {
    for (let x = 0; x < qr.size; x++) {
      if (!row[x]) continue;
      let w = 1;
      while (x + w < qr.size && row[x + w]) w++;
      d += `M${x + QR_QUIET} ${y + QR_QUIET}h${w}v1h-${w}z`;
      x += w - 1;
    }
  });
  const label = opts.label.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
  const cls = opts.className ? ` class="${opts.className}"` : "";
  return (
    `<svg${cls} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${side} ${side}" role="img" aria-label="${label}" shape-rendering="crispEdges">` +
    `<rect width="${side}" height="${side}" fill="#fff"/><path fill="#000" d="${d}"/></svg>`
  );
}
