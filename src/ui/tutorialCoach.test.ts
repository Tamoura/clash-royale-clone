/**
 * The guided battle's coach keeps off the glowing tile (round 10). At 320 x
 * 640 with the biggest text, in the Golden Age, the push lesson's line
 * waiting for Sparks grew the bubble docked at the top down over the tile
 * (measured on ddbfdfe: the bubble 95-383, the tile 338-396), and once the
 * Giant was played the bubble moved under the finger and its click opened
 * "Skip the tutorial?".
 */
import { afterEach, describe, expect, it, vi } from "vitest";
// Vitest blanks stylesheet imports, so the files are read from disk (no Node typings here).
// @ts-expect-error -- "node:fs" has no type declarations here; Vitest runs in Node.
import { readFileSync } from "node:fs";
import { FakeEvent, installFakeDom, type FakeElement } from "./fakeDom.testkit";

const asked = vi.fn(() => Promise.resolve(false));
vi.mock("./components", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./components")>()),
  confirm: () => asked(),
}));

afterEach(() => {
  asked.mockClear();
});

describe("the coach and the glowing tile", () => {
  it("measures how much of the tile a bubble covers (with a little room round the tile)", async () => {
    const { coachCoversTile, TILE_CLEAR_PX } = await import("./tutorialOverlay");
    const tile = { x: 76, y: 367, r: 29 };
    // The bubble before: down to 383 over a tile from 338.
    expect(coachCoversTile({ top: 95, bottom: 383, left: 16, right: 304 }, tile)).toBe(383 - (338 - TILE_CLEAR_PX));
    // Tight, it ends at 281: clear.
    expect(coachCoversTile({ top: 95, bottom: 281, left: 4, right: 316 }, tile)).toBe(0);
    // Beside the tile (a wide layout's bubble over the board's other half): clear.
    expect(coachCoversTile({ top: 300, bottom: 400, left: 200, right: 300 }, tile)).toBe(0);
  });

  it("the overlay checks after every draw, tightening first and then trying the other dock", () => {
    const src: string = readFileSync(new URL("./tutorialOverlay.ts", import.meta.url), "utf8");
    expect(src).toMatch(/drawCoach\(s, b, step, view\.holding\);\n\s*keepCoachOffTile\(s, view\.tile\);/);
    const fn = src.slice(src.indexOf("function keepCoachOffTile"), src.indexOf("function render("));
    expect(fn.indexOf('c.dataset.tight = "1"')).toBeLessThan(fn.indexOf("c.dataset.place = other"));
    const css: string = readFileSync(new URL("./styles/tutorial.css", import.meta.url), "utf8");
    expect(css).toMatch(/\.tut-coach\[data-tight\] \.tut-coach-avatar \{\s*display: none;/);
    expect(css).toMatch(/:root:not\(\[data-layout="wide"\]\) \.tut-coach\[data-tight\] \{\s*width: calc\(100vw - 2 \* var\(--sp-2\)\);/);
  });
});

describe("Skip tutorial answers only a finger that went down on it", () => {
  it("a click from a finger that went down elsewhere (the card it just played) is ignored", async () => {
    installFakeDom();
    const { skipLink } = await import("./tutorialOverlay");
    const s = { guide: null, modal: false };
    const link = skipLink(s as never) as unknown as FakeElement;
    link.dispatchEvent(new FakeEvent("click", { detail: 1 }));
    expect(asked).not.toHaveBeenCalled();
    expect(s.modal).toBe(false);
  });

  it("a finger pressed on it, or a key, asks", async () => {
    installFakeDom();
    const { skipLink } = await import("./tutorialOverlay");
    const s = { guide: null, modal: false };
    const link = skipLink(s as never) as unknown as FakeElement;
    link.dispatchEvent(new FakeEvent("pointerdown"));
    link.dispatchEvent(new FakeEvent("click", { detail: 1 }));
    expect(asked).toHaveBeenCalledTimes(1);
    await Promise.resolve();
    const k = { guide: null, modal: false };
    const key = skipLink(k as never) as unknown as FakeElement;
    key.dispatchEvent(new FakeEvent("click", { detail: 0 }));
    expect(asked).toHaveBeenCalledTimes(2);
  });

  it("a coach that changes under a finger swallows that finger's click, as a step change does", () => {
    const src: string = readFileSync(new URL("./tutorialOverlay.ts", import.meta.url), "utf8");
    const draw = src.slice(src.indexOf("function drawCoach"), src.indexOf("export function inviteText"));
    expect(draw).toMatch(/if \(s\.pointerIsDown \|\| now - s\.pointerDownAt < 600\) \{\s*s\.swallowUntil = Math\.max\(s\.swallowUntil, now \+ SWALLOW_MS\);/);
  });
});
