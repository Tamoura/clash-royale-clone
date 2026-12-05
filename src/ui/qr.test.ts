/**
 * The game's own QR codes (S21), checked against the QR code standard by a
 * small reader written separately (qrReader.testkit.ts: the standard's own
 * tables, BCH-coded format and version bits, Reed-Solomon syndromes with its
 * own log tables, the byte-mode text). Known values from the standard and
 * its worked examples pin the pieces too. The browser check also decoded
 * the codes on screen with an independent open-source reader.
 */
import { describe, expect, it } from "vitest";
import {
  QR_MAX_VERSION,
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
import { ALIGN, BLOCKS, readQr, svgMatrix } from "./qrReader.testkit";

// ---- The tests ------------------------------------------------------------------------

const INVITES = [
  "http://192.168.1.20:5173/?join=LION498",
  "https://example.github.io/banner-lanes-games/?join=DEER827",
  "https://banner-lanes-relay.example.net/?join=CRAB123",
  "https://example.github.io/banner-lanes-games/?deck=K7Q2-M9XA-3FB1",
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

  it("the penalty rules give the standard's scores on small matrices worked out by hand", () => {
    const grid = (n: number, dark: (x: number, y: number) => boolean): boolean[][] =>
      Array.from({ length: n }, (_, y) => Array.from({ length: n }, (_, x) => dark(x, y)));
    // 7x7 all dark. Runs (N1): each row and column is one run of 7, 3 + (7 - 5) = 5, 14 of them: 70.
    // Blocks (N2): 6 x 6 two-by-two blocks, 3 each: 108. Balance (N4): 100% dark, 9 steps of 5%: 90.
    expect(penalty(grid(7, () => true))).toBe(70 + 108 + 90);
    // A 7x7 checkerboard: no run of 5, no block, 25 of 49 dark (within 5% of half): 0.
    expect(penalty(grid(7, (x, y) => (x + y) % 2 === 0))).toBe(0);
    // 11x11: the top row looks like a finder (1011101 0000), the rest a checkerboard.
    // Finder look-alike (N3): one, 40. No run of 5 (the longest is the four light at the row's end),
    // no block (the checkerboard row under it alternates), 60 of 121 dark: 0.
    const FINDER = [1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0];
    expect(penalty(grid(11, (x, y) => (y === 0 ? FINDER[x] === 1 : (x + y) % 2 === 0)))).toBe(40);
    // A 7x7 checkerboard whose middle row starts with six dark: one run of 6, 3 + 1 = 4 (the columns
    // reach runs of 3 at most, and no block forms); 28 of 49 dark is 57%, one step of 5%: 10.
    expect(penalty(grid(7, (x, y) => (y === 3 && x < 6) || (x + y) % 2 === 0))).toBe(4 + 10);
  });

  it("an invite link's mask is pinned (the one the penalty picks today)", () => {
    // The same encoder's matrices were checked bit for bit against an independent encoder for every mask.
    expect(INVITES.map((t) => makeQr(t)!.mask)).toEqual([4, 2, 2, 4]);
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
