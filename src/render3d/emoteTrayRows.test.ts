/**
 * With Crown Pass emotes won the tray holds the five battle emotes and up to
 * six more (round 8). One row ran off the screen's edge; from six it wraps
 * into rows beside the side column, hanging where the five do, reaching down
 * to the cards' bottom edge and growing upward only when its rows need more
 * height. Read from the stylesheet, on the sizes layout.ts predicts. The
 * five alone keep round 5's one row (chatFaces.test.ts).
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
const GAP = 5;
const PAD = 5;
const BORDER = 2;
/** Every emote a child can have in the tray: the five and all the Crown Pass ones. */
const ALL = EMOTE_PICKER.length + PASS_EMOTES.length;

describe("a tray with Crown Pass emotes wraps and stays on the screen (round 8)", () => {
  const tray = decls(hudCss, MANY);

  it("from six emotes the tray wraps, as wide as the cards and the King, down to the cards' bottom edge", () => {
    expect(EMOTE_PICKER.length).toBe(5);
    expect(tray).toMatchObject({
      top: "auto",
      // The bubble's top is the Sparks rail's: 16 px rail, 7 px gap, the cards.
      bottom: "calc(100% - 23px - var(--ch))",
      "min-height": "calc(25px + var(--ch))",
      "box-sizing": "border-box",
      width: "max-content",
      "max-width": "calc(4 * var(--cw) + 4 * var(--tray-gap) + var(--kw))",
      "flex-wrap": "wrap",
      "align-content": "flex-start",
      gap: `${GAP}px`,
      padding: `${PAD}px`,
    });
  });

  for (const [w, h] of [
    [320, 568],
    [320, 640],
    [360, 740],
    [390, 844],
    [430, 932],
    [768, 1024],
  ] as const) {
    it(`${w} x ${h}: all ${ALL} emotes are on the screen, in at most three rows`, () => {
      const t = tallLayout(w, h);
      const maxW = 4 * t.cardW + 4 * t.gap + t.kingW;
      const perRow = Math.floor((maxW - 2 * PAD - 2 * BORDER + GAP) / (FACE + GAP));
      const rows = Math.ceil(ALL / perRow);
      const width = Math.min(maxW, ALL * FACE + (ALL - 1) * GAP + 2 * PAD + 2 * BORDER);
      const height = rows * FACE + (rows - 1) * GAP + 2 * PAD + 2 * BORDER;
      // The five battle emotes fill the first row whole on every phone.
      expect(perRow).toBeGreaterThanOrEqual(EMOTE_PICKER.length);
      expect(rows).toBeLessThanOrEqual(3);
      // Beside the bubble (min(--nw, 56) wide, centred in the side column), a gap past it.
      const bubble = Math.min(t.nextW, 56);
      const left = (w - t.handW) / 2 + t.gutter + (t.nextW - bubble) / 2 + bubble + t.gap;
      expect(left + width).toBeLessThanOrEqual(w);
      // The bubble's top: the tray's 3 px frame and 6 px padding under the tray's top.
      const barTop = h - trayHeight(t.cardW) + 3 + 6;
      const bottom = barTop + 23 + t.cardH;
      // The cards' bottom edge: the tray's 10 px bottom padding above the screen's.
      expect(bottom).toBeCloseTo(h - 10, 5);
      const top = bottom - Math.max(height, 25 + t.cardH);
      expect(top).toBeGreaterThan(h / 2);
      // When the rows fit, the tray's top is the five's (2 px above the bubble).
      if (height <= 25 + t.cardH) expect(top).toBeCloseTo(barTop - 2, 5);
    });
  }
});
