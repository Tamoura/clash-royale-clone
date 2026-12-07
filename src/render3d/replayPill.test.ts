/**
 * The replay's speed pill sits under the clock and below anything it would
 * cover (round 10): on a 390 phone it sat on the far King's number and bar
 * (measured on ddbfdfe: the pill 188-370 x 74-122, the number 163-227 x
 * 74-98, the bar 152-227 x 99-107).
 */
import { describe, expect, it } from "vitest";
// Vitest blanks stylesheet imports, so the file is read from disk (no Node typings here).
// @ts-expect-error -- "node:fs" has no type declarations here; Vitest runs in Node.
import { readFileSync } from "node:fs";
import { pillTop } from "./hud";

const box = (x0: number, y0: number, x1: number, y1: number) => ({ x0, y0, x1, y1 });
const over = (top: number, left: number, w: number, h: number, b: { x0: number; x1: number; y0: number; y1: number }): boolean =>
  left < b.x1 && left + w > b.x0 && top < b.y1 && top + h > b.y0;

describe("the replay pill keeps off the towers' numbers and bars", () => {
  it("on a 390 phone it goes under the far King's number and bar, above the side towers' bars", () => {
    const parts = [box(163, 74, 227, 98), box(152, 99, 227, 107), box(41, 188, 106, 200), box(273, 188, 338, 200), box(332, 22, 380, 70)];
    const top = pillTop(74, 188, 182, 48, parts);
    for (const p of parts) expect(over(top, 188, 182, 48, p)).toBe(false);
    expect(top).toBe(107 + 8);
    expect(top + 48).toBeLessThan(188);
  });

  it("on a 320 phone with the biggest text it goes under the far King's bar", () => {
    const parts = [box(41, 53, 124, 84), box(127, 66, 185, 73), box(42, 135, 91, 144), box(220, 135, 270, 144)];
    const top = pillTop(59, 128, 182, 48, parts);
    for (const p of parts) expect(over(top, 128, 182, 48, p)).toBe(false);
  });

  it("stays put where nothing is under it (a tablet's side panel)", () => {
    expect(pillTop(152, 8, 182, 48, [box(321, 129, 401, 144), box(392, 7, 456, 31)])).toBe(152);
  });

  it("the HUD hands it the top band's chips, every tower's number and every bar", () => {
    const hud: string = readFileSync(new URL("./hud.ts", import.meta.url), "utf8");
    const place = hud.slice(hud.indexOf("private placeReplayPill"), hud.indexOf("this.replayPill.style.left"));
    expect(place).toContain('querySelectorAll(".crowns, .menu-toggle, .phase-chip")');
    expect(place).toContain('document.querySelectorAll("#tower-hp .tower-hp")');
    expect(place).toContain("this.barBoxes?.()");
    expect(place).toContain("pillTop(");
  });
});
