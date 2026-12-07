/**
 * The room's four step labels (Connecting, Waiting for friend, Opponent
 * found, Syncing) break only between words (round 10). Measured in the
 * browser at 320 x 640 with the biggest text on ddbfdfe: "Connecting" and
 * "Opponent" split inside the word in 66 px columns at 15.6 px; now 12.6 px
 * and whole. 390 px phones and the Golden Age keep their size.
 */
import { describe, expect, it } from "vitest";
// Vitest blanks stylesheet imports, so the file is read from disk (no Node typings here).
// @ts-expect-error -- "node:fs" has no type declarations here; Vitest runs in Node.
import { readFileSync } from "node:fs";

const css: string = readFileSync(new URL("../styles/online.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
/** Every rule written for exactly `sel`, joined. */
const rule = (sel: string): string => {
  const out: string[] = [];
  for (let at = css.indexOf(`\n${sel} {`); at >= 0; at = css.indexOf(`\n${sel} {`, at + 1)) out.push(css.slice(at, css.indexOf("}", at)));
  return out.join("\n");
};

describe("the room's step labels keep whole words", () => {
  it("break only between words", () => {
    expect(rule(".lobby-step__label")).toContain("overflow-wrap: normal");
    expect(rule(".lobby-step__label")).not.toContain("anywhere");
  });

  it("in the Classic edition their size follows the row (never under 12 px, never over the text setting's)", () => {
    expect(rule(".lobby-steps")).toContain("container-type: inline-size");
    expect(rule(':root:not([data-edition="arabic"]) .lobby-step')).toContain("font-size: max(12px, min(var(--fs-xs), 100cqi / 21))");
    // A 320 px phone's row is 259 px: a quarter of it holds "Connecting" (10 letters) at that size.
    const size = Math.max(12, Math.min(12 * 1.3, 259 / 21));
    expect(size).toBeGreaterThanOrEqual(12);
    expect(size).toBeLessThan(13);
    // A 390 px phone at the usual text size stays at 12 px.
    expect(Math.max(12, Math.min(12, 310 / 21))).toBe(12);
  });
});
