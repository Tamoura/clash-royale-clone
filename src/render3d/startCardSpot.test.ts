/**
 * The card at a battle's start (a Gatekeeper's, a puzzle's) keeps clear of
 * every tower's bar and number (round 10). The scenes below are the boxes
 * measured in the browser on ddbfdfe (page px), where
 * the card covered the far side towers' bars for its first five seconds.
 */
import { describe, expect, it } from "vitest";
// Vitest blanks stylesheet imports, so the files are read from disk (no Node typings here).
// @ts-expect-error -- "node:fs" has no type declarations here; Vitest runs in Node.
import { readFileSync } from "node:fs";
import { START_CARD_GAP, countdownBox, startCardTop, type SpotBox, type StartCardScene } from "./startCardSpot";

const box = (x0: number, y0: number, x1: number, y1: number): SpotBox => ({ x0, y0, x1, y1 });
const covers = (top: number, card: SpotBox, list: readonly SpotBox[]): SpotBox[] => {
  const h = card.y1 - card.y0;
  return list.filter((b) => b.x0 < card.x1 && b.x1 > card.x0 && b.y0 < top + h + START_CARD_GAP && b.y1 > top - START_CARD_GAP);
};

/** A 390 x 844 phone, Classic, a Gatekeeper's card (72 px tall). */
const PHONE_GATE: StartCardScene = {
  card: box(50, 177, 340, 249),
  hard: [
    // The bars: your side towers and King, then the far side towers and King.
    box(41, 619, 106, 627),
    box(273, 619, 338, 627),
    box(152, 691, 227, 699),
    box(41, 193, 106, 205),
    box(273, 193, 338, 205),
    box(152, 104, 227, 112),
    // The numbers, and the top band's chips.
    box(47, 593, 111, 617),
    box(279, 593, 343, 617),
    box(163, 665, 227, 689),
    box(163, 78, 227, 102),
    box(6, 8, 150, 44),
    box(6, 48, 112, 86),
    box(233, 12, 326, 74),
    box(332, 22, 380, 70),
  ],
  soft: [box(0, 247, 390, 325)],
  top: 3,
  bottom: 725,
  middle: (104 + 699) / 2,
};

/** A 320 x 640 phone with the biggest text, the Golden Age, a Gatekeeper's card (100 px tall). */
const SMALL_GATE: StartCardScene = {
  card: box(16, 134, 304, 234),
  hard: [
    box(46, 467, 93, 473),
    box(218, 467, 266, 473),
    box(128, 521, 184, 527),
    box(46, 147, 93, 156),
    box(218, 147, 266, 156),
    box(128, 76, 184, 83),
    box(40, 434, 108, 465),
    box(213, 434, 281, 465),
    box(126, 487, 194, 518),
    box(58, 64, 126, 95),
    box(6, 6, 100, 50),
    box(104, 6, 150, 50),
    box(192, 6, 266, 70),
    box(270, 22, 314, 66),
  ],
  soft: [countdownBox({ viewW: 320, bannerTop: 178, bannerLeft: 0, bannerWidth: 320, textScale: 1.3 })],
  top: 3,
  bottom: 532,
  middle: (76 + 527) / 2,
};

describe("the start card keeps clear of the towers' bars and numbers", () => {
  it("where it was, it covered both far side towers' bars", () => {
    for (const s of [PHONE_GATE, SMALL_GATE]) expect(covers(s.card.y0, s.card, s.hard).length).toBeGreaterThanOrEqual(2);
  });

  it("on a 390 phone it moves up between the far King's bar and the side towers' bars, clear of the countdown", () => {
    const top = startCardTop(PHONE_GATE);
    expect(covers(top, PHONE_GATE.card, PHONE_GATE.hard)).toEqual([]);
    expect(covers(top, PHONE_GATE.card, PHONE_GATE.soft)).toEqual([]);
    // Just above the side towers' bars (the nearest clear spot), under the far King's.
    expect(top).toBe(193 - START_CARD_GAP - 72);
    expect(top).toBeGreaterThanOrEqual(112 + START_CARD_GAP);
  });

  it("a shorter card (a puzzle's goal) moves the least it can", () => {
    const s: StartCardScene = { ...PHONE_GATE, card: box(73, 177, 317, 219) };
    const top = startCardTop(s);
    expect(covers(top, s.card, s.hard)).toEqual([]);
    expect(top).toBe(193 - START_CARD_GAP - 42);
  });

  it("on a 320 phone with the biggest text there is no room above the bars: it goes under the countdown, above your towers", () => {
    const top = startCardTop(SMALL_GATE);
    expect(covers(top, SMALL_GATE.card, SMALL_GATE.hard)).toEqual([]);
    expect(covers(top, SMALL_GATE.card, SMALL_GATE.soft)).toEqual([]);
    expect(top + 100).toBeLessThanOrEqual(434 - START_CARD_GAP);
  });

  it("a tablet's card, already clear, stays where it is", () => {
    const s: StartCardScene = {
      card: box(367, 161, 657, 233),
      hard: [box(321, 129, 401, 144), box(609, 129, 689, 144), box(458, 18, 552, 29), box(392, 12, 456, 36)],
      soft: [box(0, 261, 1024, 359)],
      top: 3,
      bottom: 765,
      middle: 400,
    };
    expect(startCardTop(s)).toBe(161);
  });

  it("covers the fewest bars when none is free, and keeps its spot when nothing fits between top and bottom", () => {
    const s: StartCardScene = { card: box(0, 100, 300, 200), hard: [box(0, 0, 300, 120), box(0, 180, 300, 400)], soft: [], top: 0, bottom: 400, middle: 200 };
    expect(covers(startCardTop(s), s.card, s.hard)).toHaveLength(1);
    expect(startCardTop({ ...s, top: 350 })).toBe(100);
  });
});

describe("the countdown's box", () => {
  it("follows style.css: clamp(60px, 16vw, 86px) times the display text scale", () => {
    const style: string = readFileSync(new URL("../ui/style.css", import.meta.url), "utf8");
    expect(style).toMatch(/#banner\.countdown \{\s*font-size: calc\(clamp\(60px, 16vw, 86px\) \* var\(--text-scale-display\)\);/);
    expect(style).toMatch(/#banner \{\s*position: absolute;\s*top: 34%;/);
    const tokens: string = readFileSync(new URL("../ui/tokens.css", import.meta.url), "utf8");
    expect(tokens).toContain("--text-scale-display: calc(1 + (var(--text-scale-menu) - 1) / 2);");
    // 320 px at the biggest text: 60 px times 1.15, a line and a quarter.
    const b = countdownBox({ viewW: 320, bannerTop: 178, bannerLeft: 0, bannerWidth: 320, textScale: 1.3 });
    expect(b.y1 - b.y0).toBeCloseTo(60 * 1.15 * 1.25, 5);
    expect(countdownBox({ viewW: 1024, bannerTop: 0, bannerLeft: 0, bannerWidth: 1, textScale: 1 }).y1).toBeCloseTo(86 * 1.25, 5);
  });
});

describe("the HUD places the card", () => {
  it("as it shows (a puzzle's or Gatekeeper's card, a challenge's goal), then keeps it clear while it shows", () => {
    const hud: string = readFileSync(new URL("./hud.ts", import.meta.url), "utf8");
    // Both cards are placed as they appear.
    expect(hud.match(/this\.goalCard\.hidden = false;\n\s*this\.placeGoalCard\(true\);/g)).toHaveLength(2);
    // Every frame checks (at most every 250 ms), and a resize too.
    expect(hud).toMatch(/this\.placeReplayPill\(\);\n\s*this\.placeGoalCard\(\);/);
    expect(hud).toContain("this.placeGoalCard(false, false);");
  });
});
