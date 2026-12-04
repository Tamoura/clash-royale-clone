/**
 * The Golden Age's Numbers choice in battle (S65): the numbers drawn into
 * textures (the damage numbers' atlas, the level shields) are painted
 * again when the choice changes, and the tower health plates write their
 * numbers again and take the width of the new digits. The choice is made
 * in Settings, out of battle, so the next battle shows it; nothing here
 * waits for a battle to end. Node tests run the Golden Age edition.
 */
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { setPrefs } from "../ui/prefs";
import { installFakeDom } from "../ui/fakeDom.testkit";
import { GLYPHS, GlyphLayer } from "./scene/fx/glyphs";
import { makeLevelBadge } from "./scene/views/troops";
import { TowerHpLayer, hpPlateWidthPx } from "./towerHp";

const ARABIC_DIGIT = /[٠-٩]/;
const LATIN_DIGIT = /[0-9]/;

/** A 2D context that records the text it is asked to draw. */
function recordingContext(texts: string[]): CanvasRenderingContext2D {
  return new Proxy({} as Record<string | symbol, unknown>, {
    get(target, prop) {
      if (prop in target) return target[prop];
      if (prop === "fillText" || prop === "strokeText") return (t: string) => void texts.push(t);
      if (prop === "measureText") return () => ({ width: 52 });
      return () => undefined;
    },
    set(target, prop, value) {
      target[prop] = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
}

afterEach(() => {
  setPrefs({ digits: "arabic" });
});

describe("textures painted with numbers follow the Numbers choice", () => {
  const painted: string[] = [];
  beforeAll(() => {
    vi.stubGlobal("document", {
      createElement: () => ({ width: 64, height: 64, getContext: () => recordingContext(painted) }),
    });
  });
  afterAll(() => vi.unstubAllGlobals());

  it("the damage numbers' atlas is painted again in the new digits", () => {
    painted.length = 0;
    const layer = new GlyphLayer({ value: 0 });
    expect(painted.join("")).toMatch(ARABIC_DIGIT);
    expect(painted.join("")).not.toMatch(LATIN_DIGIT);
    // No change: nothing is painted again.
    painted.length = 0;
    expect(layer.syncDigits()).toBe(false);
    expect(painted).toEqual([]);
    setPrefs({ digits: "western" });
    expect(layer.syncDigits()).toBe(true);
    for (const d of "0123456789") expect(painted).toContain(d);
    expect(painted.join("")).not.toMatch(ARABIC_DIGIT);
    // A new number on screen checks first, so the first hit after a change already shows it.
    painted.length = 0;
    setPrefs({ digits: "arabic" });
    layer.popup(0, 0, 0, "160", 1, "#fff", false, 0);
    expect(painted.join("")).toMatch(ARABIC_DIGIT);
    expect(GLYPHS).toContain("0");
  });

  it("every level shield made so far is painted again", () => {
    painted.length = 0;
    makeLevelBadge("player", 9);
    makeLevelBadge("enemy", 12);
    expect(painted).toContain("٩");
    expect(painted).toContain("١٢");
    painted.length = 0;
    setPrefs({ digits: "western" });
    expect(painted).toContain("9");
    expect(painted).toContain("12");
    expect(painted.join("")).not.toMatch(ARABIC_DIGIT);
  });
});

describe("the tower health plates follow the Numbers choice", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("write their numbers again, sized for the new digits", () => {
    installFakeDom();
    const parent = document.createElement("div") as unknown as HTMLElement;
    const layer = new TowerHpLayer(parent);
    const spot = { id: 1, x: 100, top: 50, mid: 53, left: 60, right: 130, value: 2534 };
    layer.update([spot]);
    expect(layer.label(1)).toBe("٢٥٣٤");
    const plate = (parent as unknown as { querySelector(s: string): { style: { width: string } } }).querySelector(".tower-hp");
    expect(plate.style.width).toBe(`${hpPlateWidthPx(4, true)}px`);
    setPrefs({ digits: "western" });
    layer.update([spot]); // the same health: only the digits changed
    expect(layer.label(1)).toBe("2534");
    expect(plate.style.width).toBe(`${hpPlateWidthPx(4, false)}px`);
    setPrefs({ digits: "arabic" });
    layer.update([spot]);
    expect(layer.label(1)).toBe("٢٥٣٤");
  });
});
