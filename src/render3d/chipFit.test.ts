import { describe, expect, it } from "vitest";
// Vitest blanks stylesheet imports, so the file is read from disk (no Node typings here).
// @ts-expect-error -- "node:fs" has no type declarations here; Vitest runs in Node.
import { readFileSync } from "node:fs";
import { CHIP_FIT_GAP_PX, CHIP_FIT_LEVELS, chipFitLevel, chipFloor, type FitBox } from "./chipFit";

const box = (x0: number, y0: number, x1: number, y1: number): FitBox => ({ x0, y0, x1, y1 });

// The 320 x 640 overtime case, measured in the browser: the chip under the
// menu at full size reached y 153 over the right far tower's segmented bar
// (x 221-270, y 132-141); with the tie line gone it ends at y 126.
const FAR_LEFT = box(41, 132, 91, 141);
const FAR_RIGHT = box(221, 132, 270, 141);
const FAR_KING = box(126, 63, 185, 69);
const NEAR = box(221, 464, 270, 470);
const BARS = [FAR_LEFT, FAR_RIGHT, FAR_KING, NEAR];

describe("the bars under the phase chip", () => {
  it("is the top of the nearest bar below the chip in its columns", () => {
    expect(chipFloor(box(202, 58, 316, 153), BARS)).toBe(132);
  });

  it("ignores bars beside the chip and bars above its top", () => {
    // The far king's bar starts below the chip's top but is left of it.
    expect(chipFloor(box(202, 58, 316, 100), [FAR_KING, FAR_LEFT])).toBeNull();
    expect(chipFloor(box(202, 140, 316, 180), [FAR_RIGHT])).toBeNull();
    expect(chipFloor(box(202, 58, 316, 100), [])).toBeNull();
  });
});

describe("how much the phase chip sheds", () => {
  /** A chip whose bottom at each step is `bottoms[step]`. */
  const chip = (bottoms: number[]) => {
    const seen: number[] = [];
    return { seen, measure: (lv: number) => (seen.push(lv), box(202, 58, 316, bottoms[lv])) };
  };

  it("keeps everything when it clears the bars", () => {
    const c = chip([120, 110, 100, 90]);
    expect(chipFitLevel(c.measure, (b) => chipFloor(b, BARS))).toBe(0);
    expect(c.seen).toEqual([0]);
  });

  it("drops the tie line first, as on a 320 px phone in Classic", () => {
    const c = chip([153, 126, 102, 98]);
    expect(chipFitLevel(c.measure, (b) => chipFloor(b, BARS))).toBe(1);
  });

  it("then the Sparks rate, then a smaller size, as the room shrinks", () => {
    expect(chipFitLevel(chip([172, 135, 102, 98]).measure, (b) => chipFloor(b, BARS))).toBe(2);
    expect(chipFitLevel(chip([190, 150, 137, 128]).measure, (b) => chipFloor(b, BARS))).toBe(3);
  });

  it("keeps the gap above the bar", () => {
    const at = 132 - CHIP_FIT_GAP_PX;
    expect(chipFitLevel(chip([at, 0, 0, 0]).measure, (b) => chipFloor(b, BARS))).toBe(0);
    expect(chipFitLevel(chip([at + 1, at, 0, 0]).measure, (b) => chipFloor(b, BARS))).toBe(1);
  });

  it("settles on the smallest chip when nothing fits", () => {
    const c = chip([300, 290, 280, 270]);
    expect(chipFitLevel(c.measure, (b) => chipFloor(b, BARS))).toBe(CHIP_FIT_LEVELS - 1);
    expect(c.seen).toEqual([0, 1, 2, 3]);
  });

  it("with no bars known (menus, a wide layout's side panel) keeps everything", () => {
    expect(chipFitLevel(chip([500, 0, 0, 0]).measure, () => null)).toBe(0);
  });
});

const hudCss: string = readFileSync(new URL("../ui/styles/hud.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

/** The declarations of every rule whose selector list includes `selector`, merged in order. */
function decls(selector: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of hudCss.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const sels = m[1].split(/,(?![^(]*\))/).map((s) => s.trim().replace(/\s+/g, " "));
    if (!sels.includes(selector)) continue;
    for (const d of m[2].split(";")) {
      const i = d.indexOf(":");
      if (i > 0) out[d.slice(0, i).trim()] = d.slice(i + 1).trim();
    }
  }
  return out;
}

const HIDDEN = (d: Record<string, string>): boolean =>
  d.position === "absolute" && d.width === "1px" && d.height === "1px" && d["clip-path"] === "inset(50%)";

describe("the chip's steps in the stylesheet", () => {
  it("step 1 on hides the tie line from sight, not from screen readers", () => {
    const d = decls('#topbar.v2 .phase-chip:is([data-fit="1"], [data-fit="2"], [data-fit="3"]) .clock-hint');
    expect(HIDDEN(d)).toBe(true);
    expect(d.display).toBeUndefined();
  });

  it("step 2 on, overtime's Sparks rate goes the same way and the picture sits beside the rule that wins", () => {
    expect(HIDDEN(decls('#topbar.v2 .phase-chip[data-phase="overtime"]:is([data-fit="2"], [data-fit="3"]) .phase-chip-head'))).toBe(true);
    expect(decls('#topbar.v2 .phase-chip[data-phase="overtime"]:is([data-fit="2"], [data-fit="3"])').display).toBe("grid");
    expect(decls('#topbar.v2 .phase-chip[data-phase="overtime"]:is([data-fit="2"], [data-fit="3"]) .phase-chip-row').display).toBe("contents");
  });

  it("a hidden chip stays hidden at every step: overtime's own layout never brings it back in the next battle", () => {
    expect(decls("#topbar.v2 .phase-chip[hidden]").display).toBe("none !important");
  });

  it("step 3 is a step smaller, never under 12 px, and follows the text size", () => {
    const size = decls('#topbar.v2 .phase-chip[data-fit="3"]')["font-size"];
    expect(size).toMatch(/var\(--text-scale\)/);
    expect(Number(/(\d+)px/.exec(size)![1])).toBeGreaterThanOrEqual(12);
    expect(Number(/(\d+)px/.exec(size)![1])).toBeLessThan(16);
  });

  it("overtime's little clock stays inside its own row, off the line below", () => {
    const badge = decls("#topbar.v2 .phase-chip-clock");
    const overhang = -parseFloat(badge.bottom);
    expect(overhang).toBeGreaterThan(0);
    const row = decls('#topbar.v2 .phase-chip[data-phase="overtime"] .phase-chip-row');
    expect(parseFloat(row["margin-bottom"])).toBeGreaterThanOrEqual(overhang);
  });
});
