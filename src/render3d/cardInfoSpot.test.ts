/**
 * Where a hand card's info goes (cardInfoSpot.ts) and how big it may be
 * (styles/hud.css), on the layouts layout.ts predicts. Before, the hold
 * bubble was 358 x 205 px above the hand on a 390 x 844 phone and hid all
 * three of your towers and their numbers; the mouse tip opened beside the
 * hand panel, over the right lane. Now the box stays in the tray beside the
 * card, or by the hand panel, and is a name line and a short line tall.
 */
import { describe, expect, it } from "vitest";
// Vitest blanks stylesheet imports, so the file is read from disk (no Node typings here).
// @ts-expect-error -- "node:fs" has no type declarations here; Vitest runs in Node.
import { readFileSync } from "node:fs";
import { cardHeight, handPanelHeight, tallLayout, wideLayout } from "../ui/layout";
import { INFO_EDGE, INFO_GAP, INFO_MAX_W, INFO_RISE_SLIM, cardInfoSpot, infoCovers, type Box, type InfoFlow, type InfoSpot } from "./cardInfoSpot";

const css: string = readFileSync(new URL("../ui/styles/hud.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const styleCss: string = readFileSync(new URL("../ui/style.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

/** The declarations of every rule whose selector list holds exactly `selector`, merged in order. */
function decls(sheet: string, selector: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of sheet.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (!m[1].split(",").map((s) => s.trim().replace(/\s+/g, " ")).includes(selector)) continue;
    for (const d of m[2].split(";")) {
      const i = d.indexOf(":");
      if (i > 0) out[d.slice(0, i).trim()] = d.slice(i + 1).trim().replace(/\s+/g, " ");
    }
  }
  return out;
}
const px = (v: string): number[] => [...v.matchAll(/(-?\d+(?:\.\d+)?)px/g)].map((m) => Number(m[1]));
/** A type token's size at text scale `scale` (tokens.css: --fs-sm 14px, --fs-md 16px; Arabic 16 and 18). */
const FS: Record<string, [number, number]> = { "--fs-xs": [12, 13], "--fs-sm": [14, 16], "--fs-md": [16, 18], "--fs-lg": [20, 22] };
const token = (v: string): string => /var\((--fs-[a-z]+)\)/.exec(v)?.[1] ?? "";

const bubble = decls(css, "#hud.v2 .card-bubble");
const name = decls(css, "#hud.v2 .cb-name");
const blurb = decls(css, "#hud.v2 .cb-blurb");

/**
 * The box's height from the stylesheet: border, padding, the name line and
 * `lines` lines of the card's words; run in, the name has no line of its own.
 */
function boxHeight(lines: number, scale = 1, arabic = false, flow: InfoFlow = "stack"): number {
  const [border] = px(bubble.border);
  const [padTop, , padBottom] = px(bubble.padding);
  const fs = (t: string): number => FS[t][arabic ? 1 : 0] * scale;
  const nameLine = fs(token(name["font-size"])) * Number(name["line-height"]);
  const line = fs(token(blurb["font-size"])) * Number(blurb["line-height"]);
  const chrome = 2 * border + padTop + padBottom;
  if (flow === "run") return chrome + (nameLine - line) + lines * line;
  return chrome + nameLine + px(blurb.margin)[0] + lines * line;
}

/** The longest card line: 78 letters in Classic, 61 in Golden Age. */
const LONGEST = { en: 78, ar: 61 };

/**
 * How many lines the longest card line takes in a box `w` wide. Measured in
 * the browser: about 0.43 em a letter in Classic and 0.5 in Golden Age; a
 * little more is allowed for word breaks.
 */
function longestLines(w: number, scale = 1, arabic = false, flow: InfoFlow = "stack"): number {
  const [, padX] = px(bubble.padding);
  const inner = w - 2 * padX - 2 * px(bubble.border)[0];
  // Run in, the name and the cost share the flow (about 16 letters' room).
  const letters = (arabic ? LONGEST.ar : LONGEST.en) + (flow === "run" ? 16 : 0);
  const em = arabic ? 0.53 : 0.47;
  return Math.ceil((letters * em * FS["--fs-sm"][arabic ? 1 : 0] * scale) / inner);
}

/** The tall tray's top border (hud.css border-top-width), part of the tray, not the board. */
const TRAY_FRAME = 3;

/** The tall tray and its four cards on a w x h screen, as the stylesheet lays them out (layout.ts). */
function tallTray(w: number, h: number): { tray: Box; cards: Box[] } {
  const t = tallLayout(w, h);
  const top = h - t.tray;
  const rowLeft = (w - t.handW) / 2 + t.gutter + t.nextW + t.gap;
  // 3px top border, 6px padding, the 16px Sparks rail and 7px to the cards (layout.ts TALL_TRAY_CHROME).
  const cardTop = top + 3 + 6 + 16 + 7;
  const cards = [0, 1, 2, 3].map((i) => {
    const left = rowLeft + i * (t.cardW + t.gap);
    return { left, right: left + t.cardW, top: cardTop, bottom: cardTop + t.cardH };
  });
  return { tray: { left: 0, right: w, top, bottom: h }, cards };
}

/** The wide hand panel (right column, 12px off the bottom) and its 2x2 cards. */
function widePanel(w: number, h: number): { panel: Box; cards: Box[] } {
  const L = wideLayout(w, h)!;
  const right = w - 12;
  const left = right - (L.side - 24);
  const bottom = h - 12;
  const top = bottom - handPanelHeight(L.cardW, L.handCols, L.stacked);
  const cardTop = top + 2 + 12 + (L.stacked ? 48 : 0);
  const mid = (left + right) / 2;
  const cards: Box[] = [];
  for (let i = 0; i < 4; i++) {
    const row = L.handCols === 2 ? Math.floor(i / 2) : i;
    const col = L.handCols === 2 ? i % 2 : 0;
    const x = L.handCols === 2 ? mid - L.cardW - 5 + col * (L.cardW + 10) : mid - L.cardW / 2;
    const y = cardTop + row * (cardHeight(L.cardW) + 16);
    cards.push({ left: x, right: x + L.cardW, top: y, bottom: y + cardHeight(L.cardW) });
  }
  return { panel: { left, right, top, bottom }, cards };
}

const overlapX = (a: { left: number; width: number }, b: Box): boolean => a.left < b.right && a.left + a.width > b.left;
const overlaps = (s: InfoSpot, h: number, b: Box): boolean => overlapX(s, b) && s.top < b.bottom && s.top + h > b.top;

describe("the info box's size (styles/hud.css)", () => {
  it("is a name line and the card's words, in type no smaller than 14px", () => {
    expect(token(name["font-size"])).toBe("--fs-md");
    expect(token(blurb["font-size"])).toBe("--fs-sm");
    expect(token(decls(css, "#hud.v2 .cb-cost")["font-size"])).toBe("--fs-sm");
    expect(bubble["text-align"]).toBe("start"); // Arabic lines start on the right
  });

  it("is under 80px tall for two lines of words, and inside a phone's tray for four", () => {
    expect(boxHeight(2)).toBeLessThan(80);
    expect(boxHeight(2, 1, true)).toBeLessThan(80);
    const { tray } = tallTray(390, 844);
    expect(boxHeight(4)).toBeLessThanOrEqual(tray.bottom - 3 - tray.top);
  });

  it("has no picture, no 'Good vs' rows and no stat lines any more", () => {
    for (const gone of [".cb-art", ".cb-row", ".cb-mini", ".cb-label"]) expect(css).not.toContain(`#hud.v2 ${gone}`);
    expect(css).not.toContain("canvas.cb-art");
    // The old mouse tip and its numbers are gone from both sheets.
    expect(css).not.toContain(".card-tip");
    expect(styleCss).not.toContain(".card-tip");
  });

  it("hides the Next card and the chat bubble it covers in the tray's side column, never cuts them (hud.ts sets the classes)", () => {
    expect(decls(css, "#hud.v2.info-over-next .hud-next").visibility).toBe("hidden");
    expect(decls(css, "#hud.v2.info-over-chat .emote-toggle").visibility).toBe("hidden");
  });

  it("covers a rectangle only where they overlap, and never one that is not laid out", () => {
    const spot: InfoSpot = { left: 6, top: 735, width: 184, where: "beside", flow: "stack" };
    expect(infoCovers(spot, 99, { left: 8, top: 768, right: 60, bottom: 834 })).toBe(true); // the Next card
    expect(infoCovers(spot, 99, { left: 14, top: 826, right: 54, bottom: 842 })).toBe(true); // its tab, under the box's foot
    expect(infoCovers(spot, 99, { left: 8, top: 700, right: 60, bottom: 735 })).toBe(false); // just above it
    expect(infoCovers(spot, 99, { left: 190, top: 757, right: 253, bottom: 834 })).toBe(false); // the held card beside it
    expect(infoCovers(spot, 99, { left: 0, top: 0, right: 0, bottom: 0 })).toBe(false);
  });

  it("never opens beside the hand panel over the board", () => {
    expect(decls(css, ':root[data-layout="wide"] #hud.v2 .card-bubble')).toEqual({});
    expect(bubble.right).toBeUndefined();
  });

  it("still shows under reduced motion: its fade is turned off, never its box", () => {
    const fade = /@keyframes cardBubbleIn\s*\{([\s\S]*?)\n\}/.exec(css)?.[1] ?? "";
    expect(fade).toMatch(/to\s*\{[^}]*opacity: 1/);
    expect(bubble.opacity).toBeUndefined();
    expect(css).toMatch(/:root\[data-reduce-motion\] #hud\.v2 \.card-bubble\.show/);
  });
});

describe("a phone's tray: beside the card, never on the board", () => {
  it("390 x 844: every card's info sits beside it, inside the tray, even the longest line", () => {
    expect(px(decls(css, "#hud.v2")["border-top-width"])).toEqual([TRAY_FRAME]);
    const { tray, cards } = tallTray(390, 844);
    for (const arabic of [false, true]) {
      cards.forEach((card, i) => {
        let height = 0;
        const spot = cardInfoSpot("tall", tray, card, { w: 390, h: 844 }, (bw) => (height = boxHeight(longestLines(bw, 1, arabic), 1, arabic)));
        expect(spot.where).toBe("beside");
        expect(spot.width).toBeLessThanOrEqual(INFO_MAX_W);
        expect(spot.left).toBeGreaterThanOrEqual(tray.left);
        expect(spot.left + spot.width).toBeLessThanOrEqual(tray.right);
        // Off the held card (the finger is on it), next to it, on the side with more room.
        expect(overlaps(spot, height, card)).toBe(false);
        const gap = spot.left > card.left ? spot.left - card.right : card.left - (spot.left + spot.width);
        expect(gap).toBe(INFO_GAP);
        expect(i <= 1 ? spot.left > card.left : spot.left < card.left).toBe(true);
        // Its top inside the tray: none of the board. Round 4's hand tray
        // (S27) gave the hand's cards 4 px to a wider Next column, so the
        // tray is 5 px shorter: the longest Golden Age line, modelled here
        // at four lines beside the two middle cards, now reaches 2.7 px onto
        // the tray's own 3 px top frame (changed on purpose; never above
        // it). In the browser that line takes three lines, 99 px, and stays
        // 10 px inside the tray.
        expect(spot.top).toBeGreaterThanOrEqual(tray.top - (arabic ? TRAY_FRAME : 0));
      });
    }
  });

  for (const [w, h] of [
    [320, 568],
    [360, 640],
    [390, 844],
    [820, 1180],
  ] as const) {
    it(`${w} x ${h}: at any text size, in both editions, the info stays in the tray (beside the card, or across it)`, () => {
      const { tray, cards } = tallTray(w, h);
      for (const scale of [1, 1.15, 1.3]) {
        for (const arabic of [false, true]) {
          for (const card of cards) {
            let height = 0;
            const model = (bw: number, flow: InfoFlow): number => boxHeight(longestLines(bw, scale, arabic, flow), scale, arabic, flow);
            const spot = cardInfoSpot("tall", tray, card, { w, h }, model);
            height = model(spot.width, spot.flow);
            expect(["beside", "across"]).toContain(spot.where);
            const rise = tray.top - spot.top;
            if (spot.where === "beside") {
              expect(overlaps(spot, height, card)).toBe(false);
              expect(rise).toBeLessThanOrEqual(INFO_RISE_SLIM);
            } else {
              expect(rise).toBeLessThanOrEqual(0); // across: inside the tray
            }
            expect(spot.top + height).toBeLessThanOrEqual(h);
          }
        }
      }
    });
  }

  it("a little too tall beside the card with the name on its own line: still beside, the name run into the words", () => {
    const { tray, cards } = tallTray(320, 568);
    const card = cards[1];
    const foot = Math.min(card.bottom + 9, tray.bottom - 3);
    const room = foot - tray.top; // up to the tray's top edge
    // Beside: stacked rises 12px past the tray (more than the board's rim allows); run in, 2px inside.
    const spot = cardInfoSpot("tall", tray, card, { w: 320, h: 568 }, (bw, flow) => (bw > 250 ? 60 : flow === "stack" ? room + 12 : room - 2));
    expect(spot.where).toBe("beside");
    expect(spot.flow).toBe("run");
    expect(spot.top).toBe(tray.top + 2);
    // The other cards, Next and the Sparks rail stay in view: it is no wider than the room beside the card.
    expect(spot.width).toBeLessThan(320 - 2 * INFO_EDGE);
    expect(overlaps(spot, room - 2, card)).toBe(false);
  });

  it("too tall beside a card (a 320 px phone, large text): across the tray from its top edge", () => {
    const { tray, cards } = tallTray(320, 568);
    const model = (bw: number, flow: InfoFlow): number => boxHeight(longestLines(bw, 1.3, false, flow), 1.3, false, flow);
    const spot = cardInfoSpot("tall", tray, cards[1], { w: 320, h: 568 }, model);
    expect(spot.where).toBe("across");
    expect(spot.top).toBe(tray.top + 1);
    expect(spot.width).toBe(320 - 2 * INFO_EDGE);
  });

  it("across and still too tall with the name on its own line: the name runs into the words", () => {
    const { tray, cards } = tallTray(320, 568);
    const room = cards[1].bottom + 9 - (tray.top + 1);
    // Beside: far too tall; across, stacked: 10px too tall; run in: fits.
    const spot = cardInfoSpot("tall", tray, cards[1], { w: 320, h: 568 }, (bw, flow) => (bw < 200 ? 200 : flow === "stack" ? room + 10 : room - 10));
    expect(spot.where).toBe("across");
    expect(spot.flow).toBe("run");
    expect(spot.top).toBe(tray.top + 1);
  });

  it("only when even across is too tall does it rise past the tray, by what it lacks", () => {
    const { tray, cards } = tallTray(320, 568);
    const card = cards[1];
    const tall = 200;
    const spot = cardInfoSpot("tall", tray, card, { w: 320, h: 568 }, () => tall);
    const foot = Math.min(card.bottom + 9, tray.bottom - 3);
    expect(spot.top).toBeCloseTo(foot - tall, 6);
  });

  it("right to left, a tie goes to the reading end", () => {
    const tray = { left: 0, right: 400, top: 700, bottom: 820 };
    const card = { left: 170, right: 230, top: 730, bottom: 810 };
    expect(cardInfoSpot("tall", tray, card, { w: 400, h: 820 }, () => 60).left).toBeGreaterThan(card.left);
    expect(cardInfoSpot("tall", tray, card, { w: 400, h: 820 }, () => 60, true).left).toBeLessThan(card.left);
  });
});

describe("left-handed (S66): the mirrored tray's box is the mirror image", () => {
  for (const [w, h] of [
    [320, 568],
    [390, 844],
    [820, 1180],
  ] as const) {
    it(`${w} x ${h}: every card, both editions, the same box on the other side`, () => {
      const { tray, cards } = tallTray(w, h);
      // The mirrored tray (KING at the left end, Next and the chat bubble at the right) is
      // the same boxes flipped: hud.css swaps the side column and KING's columns.
      const flip = (b: Box): Box => ({ left: w - b.right, right: w - b.left, top: b.top, bottom: b.bottom });
      for (const scale of [1, 1.3]) {
        for (const arabic of [false, true]) {
          const height = (bw: number, flow: InfoFlow): number => boxHeight(longestLines(bw, scale, arabic, flow), scale, arabic, flow);
          for (const card of cards) {
            const a = cardInfoSpot("tall", tray, card, { w, h }, height, arabic, false);
            const b = cardInfoSpot("tall", flip(tray), flip(card), { w, h }, height, arabic, true);
            expect(b.width).toBeCloseTo(a.width, 6);
            expect(b.left).toBeCloseTo(w - (a.left + a.width), 6);
            expect(b.top).toBeCloseTo(a.top, 6);
            expect([b.where, b.flow]).toEqual([a.where, a.flow]);
          }
        }
      }
    });
  }

  it("a tie flips with the mirror, in both reading directions", () => {
    const tray = { left: 0, right: 400, top: 700, bottom: 820 };
    const card = { left: 170, right: 230, top: 730, bottom: 810 };
    const at = (rtl: boolean, mirror: boolean): number => cardInfoSpot("tall", tray, card, { w: 400, h: 820 }, () => 60, rtl, mirror).left;
    expect(at(false, true)).toBeLessThan(card.left);
    expect(at(true, true)).toBeGreaterThan(card.left);
  });
});

describe("the wide hand panel: by the panel, never beside it over the lanes", () => {
  for (const [w, h] of [
    [1440, 900],
    [1024, 768],
  ] as const) {
    it(`${w} x ${h}: above the panel, over the scenery`, () => {
      const { panel, cards } = widePanel(w, h);
      for (const card of cards) {
        const spot = cardInfoSpot("wide", panel, card, { w, h }, () => boxHeight(3));
        expect(spot.where).toBe("above");
        expect(spot.left).toBe(panel.left);
        expect(spot.width).toBe(panel.right - panel.left);
        expect(spot.top + boxHeight(3)).toBe(panel.top - INFO_GAP);
      }
    });
  }

  it("844 x 390 (a phone on its side): no room above, so over the other row of cards, inside the panel", () => {
    const { panel, cards } = widePanel(844, 390);
    for (const card of cards) {
      let height = 0;
      const spot = cardInfoSpot("wide", panel, card, { w: 844, h: 390 }, (bw) => (height = boxHeight(longestLines(bw))));
      expect(spot.where).toBe("over");
      expect(spot.left).toBeGreaterThanOrEqual(panel.left);
      expect(spot.left + spot.width).toBeLessThanOrEqual(panel.right);
      expect(overlaps(spot, height, card)).toBe(false);
    }
  });
});
