/**
 * A screen's title keeps its whole name beside Back on a 320 px phone with
 * the biggest text (round 10). Measured on ddbfdfe: the Trophy Trail's
 * title read "Trophy T…" (33.8 px in 163 px); at 8.4vw (26.9 px) it is
 * whole, as Four Banners' already was. 390 px phones and tablets keep the
 * extra-large step at the usual text size.
 */
import { describe, expect, it } from "vitest";
// Vitest blanks stylesheet imports, so the files are read from disk (no Node typings here).
// @ts-expect-error -- "node:fs" has no type declarations here; Vitest runs in Node.
import { readFileSync } from "node:fs";

const read = (f: string): string => (readFileSync(new URL(`./styles/${f}`, import.meta.url), "utf8") as string).replace(/\/\*[\s\S]*?\*\//g, "");
const FIT = "font-size: max(var(--fs-lg), min(var(--fs-xl), 8.4vw))";

describe("screen titles fit beside Back", () => {
  it("every sub-screen's title and the Trophy Trail's (and the gift room's) shrink a little on a narrow phone", () => {
    expect(read("home.css")).toContain(`.v2-screen .ui-header__title { ${FIT}; }`);
    expect(read("rewards.css")).toMatch(/\.rw-screen > \.ui-header \.ui-header__title \{\s*font-size: max\(var\(--fs-lg\), min\(var\(--fs-xl\), 8\.4vw\)\);/);
    expect(read("fourBanners.css")).toContain(FIT);
  });

  it("never under the large step, and unchanged where there is room", () => {
    const size = (vw: number, scale: number) => Math.max(20 * scale, Math.min(26 * scale, 0.084 * vw));
    // 320 px at the biggest text: 26.9 px, over the large step (26 px).
    expect(size(320, 1.3)).toBeCloseTo(26.88, 2);
    // A 390 phone at the usual size, and a tablet at the biggest: the extra-large step as before.
    expect(size(390, 1)).toBe(26);
    expect(size(1024, 1.3)).toBeCloseTo(33.8, 5);
  });
});
