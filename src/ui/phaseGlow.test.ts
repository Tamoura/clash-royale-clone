import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SCREEN_FLASH_MAX } from "../render3d/look/material";
import { teamColor } from "../render3d/teamColors";
import { installFakeDom, type FakeElement } from "./fakeDom.testkit";
import { PHASE_GLOW_ALPHA, PHASE_GLOW_MS, PHASE_GLOW_RGB, hidePhaseGlow, showPhaseGlow } from "./phaseGlow";

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  hidePhaseGlow();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("the board's edge glow as a phase begins", () => {
  it("lasts one second, no brighter than the screen-flash cap", () => {
    expect(PHASE_GLOW_MS).toBe(1000);
    expect(PHASE_GLOW_ALPHA).toBeLessThanOrEqual(SCREEN_FLASH_MAX);
  });

  it("is a warm white that belongs to neither team (both palettes)", () => {
    const [r, g, b] = PHASE_GLOW_RGB;
    // Near white: every channel high, little saturation.
    expect(Math.min(r, g, b)).toBeGreaterThanOrEqual(200);
    expect(Math.max(r, g, b) - Math.min(r, g, b)).toBeLessThanOrEqual(40);
    const dist = (hex: number): number =>
      Math.hypot(((hex >> 16) & 255) - r, ((hex >> 8) & 255) - g, (hex & 255) - b);
    for (const palette of ["default", "cb"] as const) {
      for (const side of ["player", "enemy"] as const) expect(dist(teamColor(side, "main", palette))).toBeGreaterThan(120);
    }
  });

  it("frames the board's rect, fades once, and goes after a second", () => {
    const doc = installFakeDom();
    showPhaseGlow(doc as unknown as Document, { x: 6, y: 135, w: 348, h: 468 }, false);
    const el = doc.querySelector(".phase-glow") as FakeElement;
    expect(el).not.toBeNull();
    expect(el.getAttribute("aria-hidden")).toBe("true");
    expect([el.style.left, el.style.top, el.style.width, el.style.height]).toEqual(["6px", "135px", "348px", "468px"]);
    expect(el.classList.contains("on")).toBe(true);
    expect(el.classList.contains("still")).toBe(false);
    vi.advanceTimersByTime(PHASE_GLOW_MS);
    expect(el.classList.contains("on")).toBe(false);
  });

  it("with reduced motion it is still: it shows and goes, with no animation", () => {
    const doc = installFakeDom();
    showPhaseGlow(doc as unknown as Document, { x: 0, y: 0, w: 100, h: 100 }, true);
    const el = doc.querySelector(".phase-glow") as FakeElement;
    expect(el.classList.contains("still")).toBe(true);
    vi.advanceTimersByTime(PHASE_GLOW_MS);
    expect(el.classList.contains("on")).toBe(false);
    expect(el.classList.contains("still")).toBe(false);
  });

  it("does nothing for a board with no size (no battle on screen)", () => {
    const doc = installFakeDom();
    showPhaseGlow(doc as unknown as Document, { x: 0, y: 0, w: 0, h: 0 }, false);
    expect(doc.querySelector(".phase-glow")).toBeNull();
  });
});
