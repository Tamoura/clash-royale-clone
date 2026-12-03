import { afterEach, describe, expect, it, vi } from "vitest";
// @ts-expect-error -- "node:fs" has no type declarations here; Vitest runs in Node.
import { readFileSync } from "node:fs";
import { installFakeDom } from "./fakeDom.testkit";
import { GFX_ATTR, REDUCE_MOTION_ATTR, applyGfxAttr, applyMotionAttr } from "./motionAttr";

afterEach(() => vi.unstubAllGlobals());

const mainSrc: string = readFileSync(new URL("../main.ts", import.meta.url), "utf8");

describe("reduce-motion attribute", () => {
  it("toggles data-reduce-motion on <html>", () => {
    const doc = installFakeDom();
    const html = doc.documentElement as unknown as Element;
    applyMotionAttr(html, true);
    expect(doc.documentElement.hasAttribute(REDUCE_MOTION_ATTR)).toBe(true);
    applyMotionAttr(html, true);
    expect(doc.documentElement.hasAttribute(REDUCE_MOTION_ATTR)).toBe(true);
    applyMotionAttr(html, false);
    expect(doc.documentElement.hasAttribute(REDUCE_MOTION_ATTR)).toBe(false);
  });
});

describe("graphics-level attribute", () => {
  it("marks <html> data-gfx=\"low\" only on the last level of the ladder, and says when it changed", () => {
    const doc = installFakeDom();
    const html = doc.documentElement as unknown as Element;
    expect(applyGfxAttr(html, 0, 5)).toBe(false);
    expect(doc.documentElement.getAttribute(GFX_ATTR)).toBeNull();
    for (const i of [1, 2, 3]) expect(applyGfxAttr(html, i, 5)).toBe(false);
    expect(applyGfxAttr(html, 4, 5)).toBe(true);
    expect(doc.documentElement.getAttribute(GFX_ATTR)).toBe("low");
    expect(applyGfxAttr(html, 4, 5)).toBe(false);
    // Stepping back up (a session's one try upward) clears it.
    expect(applyGfxAttr(html, 3, 5)).toBe(true);
    expect(doc.documentElement.hasAttribute(GFX_ATTR)).toBe(false);
    // No ladder, no mark.
    expect(applyGfxAttr(html, 0, 0)).toBe(false);
  });

  it("main.ts sets it at boot and after each battle render", () => {
    expect(mainSrc).toMatch(/applyGfxAttr\(document\.documentElement, gfxLevel, QUALITY_LEVELS\.length\)/);
    expect(mainSrc).toMatch(/scene\.render\(scaledDt\);\n\s*syncGfxAttr\(\);/);
  });
});

