/**
 * With Crown Pass emotes won the tray holds the five battle emotes and up to
 * six more (round 8). One row ran off the screen's edge, so from six they
 * wrapped beside the side column; on 320 and 360 px phones their third row
 * grew upward over the board and covered your King's health number (round
 * 9's look-over). From six the faces now cover the whole tray for the moment
 * one is picked, in two rows from the side column to the King's column, the
 * bubble staying in its corner over a cell kept for it (round 10). Read from
 * the stylesheet, on the sizes layout.ts predicts. The five alone keep round
 * 5's one row (chatFaces.test.ts).
 */
import { describe, expect, it } from "vitest";
// Vitest blanks stylesheet imports, so the file is read from disk (no Node typings here).
// @ts-expect-error -- "node:fs" has no type declarations here; Vitest runs in Node.
import { readFileSync } from "node:fs";
import { PASS_EMOTES } from "../meta/pass";
import { EMOTE_PICKER } from "../ui/emotes";
import { tallLayout, trayHeight } from "../ui/layout";

const hudCss: string = readFileSync(new URL("../ui/styles/hud.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

/** The declarations of every top-level rule whose selector list holds exactly `selector`, merged in order. */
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

const MANY = ':root:not([data-layout="wide"]) .hud-v2 .emote-tray:has(> :nth-child(6))';
const FACE = 44;
const GAP = 4;
const PAD = 3;
const BORDER = 2;
/** The tray's own frame and padding over the cards (styles/hud.css #hud.v2: 3 px border, 6 px padding). */
const TRAY_TOP = 3 + 6;
/** Every emote a child can have in the tray: the five and all the Crown Pass ones. */
const ALL = EMOTE_PICKER.length + PASS_EMOTES.length;

describe("a tray with Crown Pass emotes covers the tray, never the board (round 10)", () => {
  const tray = decls(hudCss, MANY);

  it("from six emotes the faces fill the whole tray in rows, their first row level with the bubble, a cell kept for it", () => {
    expect(EMOTE_PICKER.length).toBe(5);
    expect(tray).toMatchObject({
      top: "-5px",
      bottom: "auto",
      left: "-5px",
      "box-sizing": "border-box",
      width: "max-content",
      "max-width": "calc(5px + (var(--nw) + max(44px, min(var(--nw), 56px))) / 2 + 4 * var(--cw) + 5 * var(--tray-gap) + var(--kw))",
      "flex-wrap": "wrap",
      "align-content": "flex-start",
      gap: `${GAP}px`,
      padding: `${PAD}px`,
    });
    // The empty cell under the bubble, as wide as the bubble, and the bubble above the faces.
    expect(decls(hudCss, `${MANY}::before`)).toMatchObject({ content: '""', width: "max(44px, min(var(--nw), 56px))", height: "44px", "pointer-events": "none" });
    // 5 px before the bubble: the tray's 2 px border and 3 px padding, so the first row starts level with it.
    expect(BORDER + PAD).toBe(5);
  });

  for (const [w, h] of [
    [320, 568],
    [320, 640],
    [360, 740],
    [390, 844],
    [430, 932],
    [768, 1024],
  ] as const) {
    it(`${w} x ${h}: all ${ALL} emotes fit in two rows inside the tray, on the screen`, () => {
      const t = tallLayout(w, h);
      const bubble = Math.max(44, Math.min(t.nextW, 56));
      const maxW = 5 + (t.nextW + bubble) / 2 + 4 * t.cardW + 5 * t.gap + t.kingW;
      const inner = maxW - 2 * PAD - 2 * BORDER;
      // Row one: the bubble's cell, then faces; row two: faces only.
      const perRow = Math.floor((inner + GAP) / (FACE + GAP));
      const firstFaces = Math.floor((inner - bubble) / (FACE + GAP));
      expect(firstFaces).toBeGreaterThanOrEqual(EMOTE_PICKER.length);
      expect(firstFaces + perRow).toBeGreaterThanOrEqual(ALL);
      const height = 2 * FACE + GAP + 2 * PAD + 2 * BORDER;
      // The bubble's top: just under the tray's frame (raised 6 px into its padding).
      const trayTop = h - trayHeight(t.cardW);
      const bubbleTop = trayTop + TRAY_TOP - 6;
      const top = bubbleTop - 5;
      // Never more than 2 px over the board's edge, never past the screen's foot.
      expect(top).toBeGreaterThanOrEqual(trayTop - 2);
      expect(top + height).toBeLessThanOrEqual(h);
      // Left and right on the screen.
      const sideLeft = (w - t.handW) / 2 + t.gutter;
      const left = sideLeft + (t.nextW - bubble) / 2 - 5;
      expect(left).toBeGreaterThanOrEqual(0);
      expect(left + maxW).toBeLessThanOrEqual(w);
    });
  }
});

describe("the same tray, left-handed and on a tablet's side panel", () => {
  it("left-handed: it starts from the right end, the bubble's cell first there", () => {
    expect(decls(hudCss, ':root[data-hand="left"]:not([data-layout="wide"]) .hud-v2 .emote-tray:has(> :nth-child(6))')).toMatchObject({
      right: "-5px",
      "flex-direction": "row-reverse",
    });
  });

  it("wide: rows of four beside the bubble, foot level with its foot, so it never reaches across the board's foot", () => {
    expect(decls(hudCss, ':root[data-layout="wide"] .hud-v2 .emote-bar:has(> .emote-tray > :nth-child(6))')["align-items"]).toBe("flex-end");
    const wide = decls(hudCss, ':root[data-layout="wide"] .hud-v2 .emote-tray:has(> :nth-child(6))');
    expect(wide).toMatchObject({ "flex-wrap": "wrap", width: "max-content", "max-width": "calc(4 * 44px + 3 * 6px)" });
    // Measured on a 1024 x 768 tablet: one row ran 86 to 646 px across and covered your King's number (480 to 544);
    // rows of four end at 296 px, three rows tall, inside the screen.
    const rows = Math.ceil(ALL / 4);
    expect(rows).toBe(3);
    expect(86 + 4 * 44 + 3 * 6 + 2 * 6 + 2 * 2).toBeLessThan(480);
  });
});
