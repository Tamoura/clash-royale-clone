/**
 * Card names under tiles fit by their real width (nameFit.ts). The browser
 * check is tools/tile-names.mjs (320 x 640, both editions, normal and
 * largest text): at 320 px with four tiles a row, "Musketeer",
 * "Firecracker", "Tombstone" and "Gargoyles" were cut and "Little Steel
 * Guard" ran onto a third line.
 */
import { describe, expect, it } from "vitest";
// Vitest blanks stylesheet imports, so the file is read from disk (no Node typings here).
// @ts-expect-error -- "node:fs" has no type declarations here; Vitest runs in Node.
import { readFileSync } from "node:fs";
import { NAME_FLOOR_PX, fitNames, nameSizes, type NameIO } from "./nameFit";

describe("the sizes a name tries", () => {
  it("go down a step at a time from the biggest to the 12 px floor", () => {
    expect(nameSizes(14)).toEqual([14, 13, 12]);
    expect(nameSizes(16)).toEqual([16, 15, 14, 13, 12]);
    expect(nameSizes(18.2)).toEqual([18.2, 17.2, 16.2, 15.2, 14.2, 13.2, 12]);
    expect(nameSizes(12)).toEqual([12]);
  });

  it("never go under the floor, even from a smaller start", () => {
    expect(NAME_FLOOR_PX).toBe(12);
    expect(nameSizes(11)).toEqual([12]);
    for (const start of [12.5, 14, 20.8]) expect(Math.min(...nameSizes(start))).toBe(NAME_FLOOR_PX);
  });
});

/** A name whose text is `width` px wide at 1 px, in a box `room` px wide, as measured on a page. */
interface FakeName {
  text: string;
  /** Its widest word at 1 px (a word is never broken). */
  word: number;
  /** Its two-line split's widest line at 1 px. */
  line: number;
  room: number;
  px: number | null;
  writes: number;
}

const BIGGEST = 14;
const io: NameIO<FakeName> = {
  setPx: (n, px) => {
    n.px = px;
    n.writes++;
  },
  readPx: (n) => n.px ?? BIGGEST,
  fits: (n) => {
    const px = n.px ?? BIGGEST;
    return n.word * px <= n.room && n.line * px <= n.room;
  },
};

const name = (text: string, word: number, line: number, room: number): FakeName => ({ text, word, line, room, px: null, writes: 0 });

describe("fitting names on a page", () => {
  it("keeps a short name at the biggest size", () => {
    const knight = name("Knight", 3.1, 3.1, 78);
    expect(fitNames([knight], io)).toEqual([BIGGEST]);
    expect(knight.px).toBeNull();
  });

  it("steps a long word down until it fits, never breaking it", () => {
    // "Musketeer": 4.67 em wide; 62 px at 13.3 px in a 55 px box before.
    const musketeer = name("Musketeer", 4.67, 4.67, 59);
    expect(fitNames([musketeer], io)).toEqual([12]);
    expect(4.67 * 12).toBeLessThanOrEqual(59);
  });

  it("measures each name for itself, all in the same rounds", () => {
    const names = [name("Knight", 3.1, 3.1, 70), name("Firecracker", 4.75, 4.75, 70), name("Little Steel Guard", 2.9, 5.1, 70)];
    expect(fitNames(names, io)).toEqual([14, 14, 13]);
  });

  it("leaves a name that cannot fit at the floor (the grid gives it more room instead)", () => {
    const firecracker = name("Firecracker", 4.75, 4.75, 49);
    expect(fitNames([firecracker], io)).toEqual([12]);
    expect(firecracker.px).toBe(12);
  });

  it("starts again from the biggest size each time (a wider screen, a bigger text size)", () => {
    const musketeer = name("Musketeer", 4.67, 4.67, 59);
    fitNames([musketeer], io);
    musketeer.room = 90;
    expect(fitNames([musketeer], io)).toEqual([BIGGEST]);
  });
});

describe("the grid on the narrowest phones", () => {
  const css: string = readFileSync(new URL("../styles/home.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

  it("takes three tiles a row under 350 px at every text size, so every name has room", () => {
    const block = /@media \(max-width: 350px\) \{([\s\S]*?)\n\}/.exec(css)?.[1] ?? "";
    expect(block).toMatch(/(^|\n)\s*\.v2-grid \{ grid-template-columns: repeat\(3, minmax\(0, 1fr\)\); \}/);
    // Not only at a bigger text size.
    expect(block).not.toMatch(/data-text-scale/);
  });
});
