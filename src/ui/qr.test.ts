/**
 * The game's own QR codes (S21), checked against the QR code standard by a
 * small reader written separately here: it finds the finder, timing and
 * alignment patterns from the standard's own tables, reads and checks the
 * BCH-coded format and version bits, takes the mask off, walks the zig-zag
 * path, splits the blocks by the standard's block table, checks every
 * block's Reed-Solomon syndromes are zero (its own log tables, not the
 * maker's arithmetic) and reads the byte-mode text back. Known values from
 * the standard and its worked examples pin the pieces too.
 */
import { describe, expect, it } from "vitest";
import {
  QR_MAX_VERSION,
  QR_QUIET,
  alignmentCentres,
  dataCodewords,
  formatBits,
  makeQr,
  penalty,
  qrSvg,
  reedSolomon,
  versionBits,
  versionFor,
  type QrLevel,
} from "./qr";

// ---- The reader (test only) -----------------------------------------------------------

/** Alignment pattern centres per version, as printed in the standard (Annex E). */
const ALIGN: Record<number, number[]> = {
  1: [],
  2: [6, 18],
  3: [6, 22],
  4: [6, 26],
  5: [6, 30],
  6: [6, 34],
  7: [6, 22, 38],
  8: [6, 24, 42],
  9: [6, 26, 46],
  10: [6, 28, 50],
};

/** The standard's block table (Table 9): [blocks, codewords per block, data codewords per block] groups. */
const BLOCKS: Record<QrLevel, Record<number, [number, number, number][]>> = {
  L: {
    1: [[1, 26, 19]],
    2: [[1, 44, 34]],
    3: [[1, 70, 55]],
    4: [[1, 100, 80]],
    5: [[1, 134, 108]],
    6: [[2, 86, 68]],
    7: [[2, 98, 78]],
    8: [[2, 121, 97]],
    9: [[2, 146, 116]],
    10: [
      [2, 86, 68],
      [2, 87, 69],
    ],
  },
  M: {
    1: [[1, 26, 16]],
    2: [[1, 44, 28]],
    3: [[1, 70, 44]],
    4: [[2, 50, 32]],
    5: [[2, 67, 43]],
    6: [[4, 43, 27]],
    7: [[4, 49, 31]],
    8: [
      [2, 60, 38],
      [2, 61, 39],
    ],
    9: [
      [3, 58, 36],
      [2, 59, 37],
    ],
    10: [
      [4, 69, 43],
      [1, 70, 44],
    ],
  },
  Q: {
    1: [[1, 26, 13]],
    2: [[1, 44, 22]],
    3: [[2, 35, 17]],
    4: [[2, 50, 24]],
    5: [
      [2, 33, 15],
      [2, 34, 16],
    ],
    6: [[4, 43, 19]],
    7: [
      [2, 32, 14],
      [4, 33, 15],
    ],
    8: [
      [4, 40, 18],
      [2, 41, 19],
    ],
    9: [
      [4, 36, 16],
      [4, 37, 17],
    ],
    10: [
      [6, 43, 19],
      [2, 44, 20],
    ],
  },
  H: {
    1: [[1, 26, 9]],
    2: [[1, 44, 16]],
    3: [[2, 35, 13]],
    4: [[4, 25, 9]],
    5: [
      [2, 33, 11],
      [2, 34, 12],
    ],
    6: [[4, 43, 15]],
    7: [
      [4, 39, 13],
      [1, 40, 14],
    ],
    8: [
      [4, 40, 14],
      [2, 41, 15],
    ],
    9: [
      [4, 36, 12],
      [4, 37, 13],
    ],
    10: [
      [6, 43, 15],
      [2, 44, 16],
    ],
  },
};

// GF(256) by log and antilog tables, primitive 0x11D (independent of the maker's bitwise product).
const EXP = new Array<number>(512);
const LOG = new Array<number>(256);
{
  let x = 1;
  for (let i = 0; i < 255; i++) {
    EXP[i] = x;
    LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
}
const gmul = (a: number, b: number): number => (a === 0 || b === 0 ? 0 : EXP[LOG[a] + LOG[b]]);

/** A codeword block's syndromes: all zero for a valid Reed-Solomon codeword. */
function syndromes(block: number[], ecc: number): number[] {
  const out: number[] = [];
  for (let j = 0; j < ecc; j++) {
    const a = EXP[j % 255];
    let s = 0;
    for (const c of block) s = gmul(s, a) ^ c;
    out.push(s);
  }
  return out;
}

/** Polynomial remainder over GF(2): is `value` (a BCH word) a multiple of `gen`? */
function gf2Rem(value: number, gen: number): number {
  const genDeg = 31 - Math.clz32(gen);
  let v = value;
  for (let d = 31 - Math.clz32(v); d >= genDeg && v; d = 31 - Math.clz32(v)) v ^= gen << (d - genDeg);
  return v;
}

const LEVEL_OF: Record<number, QrLevel> = { 1: "L", 0: "M", 3: "Q", 2: "H" };

/** The standard's mask conditions, with i the row and j the column. */
function maskAt(m: number, i: number, j: number): boolean {
  return [
    (i + j) % 2 === 0,
    i % 2 === 0,
    j % 3 === 0,
    (i + j) % 3 === 0,
    (Math.floor(i / 2) + Math.floor(j / 3)) % 2 === 0,
    ((i * j) % 2) + ((i * j) % 3) === 0,
    (((i * j) % 2) + ((i * j) % 3)) % 2 === 0,
    (((i + j) % 2) + ((i * j) % 3)) % 2 === 0,
  ][m];
}

/** Read a QR code matrix (rows of dark modules) back to its text; throws on anything wrong. */
function readQr(dark: readonly (readonly boolean[])[]): { text: string; version: number; level: QrLevel; mask: number } {
  const n = dark.length;
  const version = (n - 17) / 4;
  if (!Number.isInteger(version) || version < 1 || version > 10) throw new Error(`size ${n}`);
  if (dark.some((r) => r.length !== n)) throw new Error("not square");
  const at = (row: number, col: number): boolean => dark[row][col];
  const reserved = Array.from({ length: n }, () => new Array<boolean>(n).fill(false));
  const reserve = (r0: number, r1: number, c0: number, c1: number): void => {
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) reserved[r][c] = true;
  };
  // Finders: a 7x7 ring, ring, 3x3 core; a light separator around.
  for (const [r0, c0] of [
    [0, 0],
    [0, n - 7],
    [n - 7, 0],
  ]) {
    for (let r = -1; r <= 7; r++) {
      for (let c = -1; c <= 7; c++) {
        const rr = r0 + r;
        const cc = c0 + c;
        if (rr < 0 || cc < 0 || rr >= n || cc >= n) continue;
        const ring = Math.max(Math.abs(r - 3), Math.abs(c - 3));
        const want = ring === 4 ? false : ring !== 2;
        if (at(rr, cc) !== want) throw new Error(`finder at ${rr},${cc}`);
      }
    }
  }
  reserve(0, 8, 0, 8);
  reserve(0, 8, n - 8, n - 1);
  reserve(n - 8, n - 1, 0, 8);
  // Timing patterns.
  for (let k = 8; k < n - 8; k++) {
    if (at(6, k) !== (k % 2 === 0) || at(k, 6) !== (k % 2 === 0)) throw new Error(`timing ${k}`);
  }
  reserve(6, 6, 0, n - 1);
  reserve(0, n - 1, 6, 6);
  // Alignment patterns (not where a finder is).
  const al = ALIGN[version];
  for (const r of al) {
    for (const c of al) {
      if ((r === 6 && c === 6) || (r === 6 && c === al[al.length - 1]) || (r === al[al.length - 1] && c === 6)) continue;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          if (at(r + dr, c + dc) !== (Math.max(Math.abs(dr), Math.abs(dc)) !== 1)) throw new Error(`alignment ${r},${c}`);
        }
      }
      reserve(r - 2, r + 2, c - 2, c + 2);
    }
  }
  // Format: two copies, the same, a valid BCH word.
  let fa = 0;
  let fb = 0;
  const fBitsA: [number, number][] = [
    [0, 8],
    [1, 8],
    [2, 8],
    [3, 8],
    [4, 8],
    [5, 8],
    [7, 8],
    [8, 8],
    [8, 7],
    [8, 5],
    [8, 4],
    [8, 3],
    [8, 2],
    [8, 1],
    [8, 0],
  ];
  fBitsA.forEach(([r, c], i) => {
    if (at(r, c)) fa |= 1 << i;
  });
  for (let i = 0; i < 8; i++) if (at(8, n - 1 - i)) fb |= 1 << i;
  for (let i = 8; i < 15; i++) if (at(n - 15 + i, 8)) fb |= 1 << i;
  if (fa !== fb) throw new Error("format copies differ");
  if (!at(n - 8, 8)) throw new Error("dark module");
  const fmt = fa ^ 0x5412;
  if (gf2Rem(fmt, 0x537) !== 0) throw new Error("format BCH");
  const level = LEVEL_OF[fmt >>> 13];
  const mask = (fmt >>> 10) & 7;
  // Version (7 and up): two copies, a valid BCH word, this version.
  if (version >= 7) {
    let va = 0;
    let vb = 0;
    for (let i = 0; i < 18; i++) {
      const r = Math.floor(i / 3);
      const c = n - 11 + (i % 3);
      if (at(r, c)) va |= 1 << i;
      if (at(c, r)) vb |= 1 << i;
    }
    if (va !== vb || gf2Rem(va, 0x1f25) !== 0 || va >>> 12 !== version) throw new Error("version bits");
    reserve(0, 5, n - 11, n - 9);
    reserve(n - 11, n - 9, 0, 5);
  }
  // The data path.
  const bits: number[] = [];
  let up = true;
  for (let col = n - 1; col > 0; col -= 2) {
    if (col === 6) col--;
    for (let k = 0; k < n; k++) {
      const row = up ? n - 1 - k : k;
      for (const c of [col, col - 1]) {
        if (!reserved[row][c]) bits.push(at(row, c) !== maskAt(mask, row, c) ? 1 : 0);
      }
    }
    up = !up;
  }
  const groups = BLOCKS[level][version];
  const total = groups.reduce((s, [b, c]) => s + b * c, 0);
  const words: number[] = [];
  for (let i = 0; i < total; i++) words.push(bits.slice(i * 8, i * 8 + 8).reduce((a, b) => (a << 1) | b, 0));
  // Split by the block table: data interleaved first, then error correction.
  const blocks = groups.flatMap(([count, c, k]) => Array.from({ length: count }, () => ({ k, ecc: c - k, data: [] as number[], ec: [] as number[] })));
  let w = 0;
  const longest = Math.max(...blocks.map((b) => b.k));
  for (let i = 0; i < longest; i++) for (const b of blocks) if (i < b.k) b.data.push(words[w++]);
  for (let i = 0; i < blocks[0].ecc; i++) for (const b of blocks) b.ec.push(words[w++]);
  for (const b of blocks) {
    if (syndromes([...b.data, ...b.ec], b.ecc).some((s) => s !== 0)) throw new Error("Reed-Solomon syndromes");
  }
  // Byte mode: 0100, the length, the bytes, then a terminator and EC/11 padding.
  const data = blocks.flatMap((b) => b.data);
  const stream = data.flatMap((byte) => Array.from({ length: 8 }, (_, i) => (byte >>> (7 - i)) & 1));
  let p = 0;
  const take = (len: number): number => {
    let v = 0;
    for (let i = 0; i < len; i++) v = (v << 1) | stream[p++];
    return v;
  };
  if (take(4) !== 0b0100) throw new Error("not byte mode");
  const len = take(version <= 9 ? 8 : 16);
  const bytes = Array.from({ length: len }, () => take(8));
  const left = stream.length - p;
  if (take(Math.min(4, left)) !== 0) throw new Error("terminator");
  p = Math.ceil(p / 8) * 8;
  for (let i = 0; p < stream.length; i++) if (take(8) !== (i % 2 === 0 ? 0xec : 0x11)) throw new Error("padding");
  return { text: new TextDecoder("utf-8", { fatal: true }).decode(new Uint8Array(bytes)), version, level, mask };
}

/** The drawn SVG back to a matrix: the white square, the quiet zone, and the dark path's runs. */
function svgMatrix(svg: string): boolean[][] {
  const side = Number(/viewBox="0 0 (\d+) \1"/.exec(svg)![1]);
  const grid = Array.from({ length: side }, () => new Array<boolean>(side).fill(false));
  const d = /<path fill="#000" d="([^"]*)"/.exec(svg)![1];
  for (const m of d.matchAll(/M(\d+) (\d+)h(\d+)v1h-\3z/g)) {
    const [x, y, w] = [Number(m[1]), Number(m[2]), Number(m[3])];
    for (let i = 0; i < w; i++) grid[y][x + i] = true;
  }
  // The quiet zone is light all round, then the code itself.
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      const inside = x >= QR_QUIET && y >= QR_QUIET && x < side - QR_QUIET && y < side - QR_QUIET;
      if (!inside && grid[y][x]) throw new Error("quiet zone");
    }
  }
  return grid.slice(QR_QUIET, side - QR_QUIET).map((r) => r.slice(QR_QUIET, side - QR_QUIET));
}

// ---- The tests ------------------------------------------------------------------------

const INVITES = [
  "http://192.168.1.20:5173/?join=LION498",
  "https://example.github.io/clash-royale-clone/?join=DEER827",
  "https://banner-lanes-relay.onrender.com/?join=CRAB123",
  "https://example.github.io/clash-royale-clone/?deck=K7Q2-M9XA-3FB1",
];

describe("QR codes: known values from the standard", () => {
  it("Reed-Solomon: the standard's worked example (HELLO WORLD, 1-M)", () => {
    const data = [32, 91, 11, 120, 209, 114, 220, 77, 67, 64, 236, 17, 236, 17, 236, 17];
    expect(reedSolomon(data, 10)).toEqual([196, 35, 39, 119, 235, 215, 231, 226, 93, 23]);
  });

  it("format bits for each level and mask match the standard's table", () => {
    const s = (l: QrLevel, m: number): string => formatBits(l, m).toString(2).padStart(15, "0");
    expect(s("L", 0)).toBe("111011111000100");
    expect(s("L", 4)).toBe("110011000101111");
    expect(s("M", 0)).toBe("101010000010010");
    expect(s("M", 5)).toBe("100000011001110");
    expect(s("Q", 0)).toBe("011010101011111");
    expect(s("H", 0)).toBe("001011010001001");
  });

  it("version bits: version 7 is 000111110010010100", () => {
    expect(versionBits(7).toString(2).padStart(18, "0")).toBe("000111110010010100");
  });

  it("alignment pattern centres and data capacities match the standard's tables", () => {
    for (let v = 1; v <= QR_MAX_VERSION; v++) expect(alignmentCentres(v)).toEqual(ALIGN[v]);
    for (const level of ["L", "M", "Q", "H"] as QrLevel[]) {
      for (let v = 1; v <= QR_MAX_VERSION; v++) {
        expect(dataCodewords(v, level)).toBe(BLOCKS[level][v].reduce((s, [b, , k]) => s + b * k, 0));
      }
    }
    // Byte-mode capacity at M: 14, 26, 42, 62, 84, 106, 122, 152, 180, 213 bytes.
    const cap = [14, 26, 42, 62, 84, 106, 122, 152, 180, 213];
    cap.forEach((bytes, i) => {
      expect(versionFor(bytes, "M")).toBe(i + 1);
      expect(versionFor(bytes + 1, "M")).toBe(i + 2 > QR_MAX_VERSION ? null : i + 2);
    });
  });
});

describe("QR codes: every code reads back", () => {
  it("invite and deck links, at every level, with the mask the penalty picks", () => {
    for (const text of INVITES) {
      for (const level of ["L", "M", "Q", "H"] as QrLevel[]) {
        const qr = makeQr(text, level)!;
        const back = readQr(qr.dark);
        expect(back).toEqual({ text, version: qr.version, level, mask: qr.mask });
      }
    }
  });

  it("every mask, versions 1 to 10, ASCII and Arabic text", () => {
    const texts = ["", "A", "https://x.io/?join=LION498", "رمز أسد ٤٩٨", "x".repeat(60), "y".repeat(100), "z".repeat(150), "w".repeat(213)];
    const versions = new Set<number>();
    for (const text of texts) {
      for (let mask = 0; mask < 8; mask++) {
        const qr = makeQr(text, "M", mask)!;
        expect(qr.mask).toBe(mask);
        expect(readQr(qr.dark).text).toBe(text);
        versions.add(qr.version);
      }
    }
    expect([...versions].sort((a, b) => a - b)).toEqual([1, 2, 4, 6, 8, 10]);
  });

  it("the chosen mask is the one with the lowest penalty", () => {
    for (const text of INVITES) {
      const chosen = makeQr(text)!;
      const scores = Array.from({ length: 8 }, (_, m) => penalty(makeQr(text, "M", m)!.dark));
      expect(chosen.mask).toBe(scores.indexOf(Math.min(...scores)));
    }
  });

  it("an invite link is a small code (version 5 or under at M), and too much text makes none", () => {
    for (const text of INVITES) expect(makeQr(text)!.version).toBeLessThanOrEqual(5);
    expect(makeQr("x".repeat(214))).toBeNull();
    expect(qrSvg("x".repeat(214), { label: "x" })).toBeNull();
  });
});

describe("QR codes: the drawing", () => {
  it("is dark on white with a four-module quiet zone, and the drawing itself reads back", () => {
    for (const text of INVITES) {
      const svg = qrSvg(text, { label: "Scan to join", className: "lobby-qr" })!;
      const qr = makeQr(text)!;
      expect(svg).toContain(`viewBox="0 0 ${qr.size + 8} ${qr.size + 8}"`);
      expect(svg).toContain('<rect width="' + (qr.size + 8) + '" height="' + (qr.size + 8) + '" fill="#fff"/>');
      expect(svg).toContain('shape-rendering="crispEdges"');
      expect(svg).toContain('class="lobby-qr"');
      expect(svg).toContain('role="img" aria-label="Scan to join"');
      expect(svg).not.toMatch(/<text|<image|href=/);
      expect(readQr(svgMatrix(svg)).text).toBe(text);
    }
  });

  it("escapes the label", () => {
    expect(qrSvg("a", { label: 'A "friend" & <you>' })).toContain('aria-label="A &#34;friend&#34; &#38; &#60;you&#62;"');
  });
});
