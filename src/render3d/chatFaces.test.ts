/**
 * The chat bubble's faces open inside the tray, beside the side column,
 * never over the board (round 5: they covered your King's health number on
 * a tall phone): read from the stylesheet, on the sizes layout.ts predicts.
 */
import { describe, expect, it } from "vitest";
// Vitest blanks stylesheet imports, so the files are read from disk (no Node typings here).
// @ts-expect-error -- "node:fs" has no type declarations here; Vitest runs in Node.
import { readFileSync } from "node:fs";
import { EMOTE_PICKER } from "../ui/emotes";
import { tallLayout, trayHeight } from "../ui/layout";

const hudCss: string = readFileSync(new URL("../ui/styles/hud.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const styleCss: string = readFileSync(new URL("../ui/style.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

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

describe("the chat faces open inside the tray, never over the board (round 5)", () => {
  // styles/style.css and hud.css: 44 px faces, 6 px apart, 6 px padding and a 2 px border.
  const FACE = 44;
  const facesW = EMOTE_PICKER.length * FACE + (EMOTE_PICKER.length - 1) * 6 + 2 * 6 + 2 * 2;
  const facesH = FACE + 2 * 6 + 2 * 2;

  it("the faces' tray hangs from the chat bubble (raised 6 px to just under the tray's frame) 4 px down: 4 px inside the tray, not above it", () => {
    expect(decls(hudCss, ':root:not([data-layout="wide"]) .hud-v2 .emote-bar')).toMatchObject({ position: "relative", inset: "auto", "margin-top": "-6px" });
    // style.css's old floating offsets would otherwise move the positioned bubble.
    expect(decls(styleCss, ".emote-bar")).toMatchObject({ left: "8px", bottom: "8px" });
    expect(decls(hudCss, ".hud-v2 .emote-bar")["align-self"]).toBe("start");
    const tray = decls(hudCss, ':root:not([data-layout="wide"]) .hud-v2 .emote-tray');
    expect(tray).toMatchObject({ top: "4px", bottom: "auto" });
    expect(decls(hudCss, ".hud-v2 .emote-tray button")).toMatchObject({ width: `${FACE}px`, height: `${FACE}px` });
  });

  for (const [w, h] of [
    [320, 568],
    [320, 640],
    [360, 740],
    [390, 844],
    [430, 932],
    [768, 1024],
  ] as const) {
    it(`${w} x ${h}: the faces fit inside the tray beside the side column`, () => {
      const t = tallLayout(w, h);
      // The tray's padding box: its full height less the 3 px top border.
      expect(4 + facesH).toBeLessThanOrEqual(trayHeight(t.cardW) - 3);
      // The bubble is max(44, min(--nw, 56)) wide, centred in the side column; the faces start a gap past it.
      const bubble = Math.max(44, Math.min(t.nextW, 56));
      const left = (w - t.handW) / 2 + t.gutter + (t.nextW - bubble) / 2 + bubble + t.gap;
      expect(left + facesW).toBeLessThanOrEqual(w);
    });
  }
});
