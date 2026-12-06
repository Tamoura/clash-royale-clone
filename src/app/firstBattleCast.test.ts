/**
 * Round 10 review: a brand-new player's first guided battle shows the
 * modelled characters. After the edition pick's reload the character pack
 * took about 6 s, longer than a battle start's usual 3 s wait, so the guided
 * battle began with the simpler backup figures. Now the boot splash and
 * that first start wait for the pack, up to FIRST_CAST_WAIT_MS; every later
 * start keeps the 3 s wait. (A browser check measures the real timing.)
 */
import { describe, expect, it } from "vitest";
// @ts-expect-error -- "node:fs" has no type declarations here; Vitest runs in Node.
import { readFileSync } from "node:fs";

const main = readFileSync(new URL("../main.ts", import.meta.url), "utf8") as string;

/** A top-level function's body in main.ts. */
function body(name: string): string {
  const start = main.search(new RegExp(`^function ${name}\\(`, "m"));
  expect(start, name).toBeGreaterThan(0);
  return main.slice(start, main.indexOf("\n}\n", start) + 2);
}

describe("a new player's first battle waits for the modelled characters", () => {
  it("the boot splash waits for the guided battle's file and for the pack, at most FIRST_CAST_WAIT_MS", () => {
    const cap = Number(main.match(/const FIRST_CAST_WAIT_MS = (\d+);/)?.[1]);
    const usual = Number(main.match(/const CAST_WAIT_MS = (\d+);/)?.[1]);
    expect(usual).toBe(3000);
    // Longer than the pack took after the edition reload (about 6 s), and
    // under the splash's own "still loading" line (12 s).
    expect(cap).toBeGreaterThan(6000);
    expect(cap).toBeLessThan(12000);
    expect(main).toContain("Promise.all([tutorialPiece.load().catch(() => undefined), castWithin(FIRST_CAST_WAIT_MS)])");
    expect(main).toMatch(/let bootHold: Promise<unknown> \| null = EDITION_CHOSEN && !tutorialDone\(\) \? firstBattleHold\(\) : null;/);
    expect(body("firstScreen")).toContain("bootHold ??= firstBattleHold();");
    expect(body("castWithin")).toContain("Promise.race([castReady(),");
  });

  it("the first start of a new player's session waits as long; every later start the usual 3 s", () => {
    expect(main).toMatch(/let castWaitMs = EDITION_CHOSEN && !tutorialDone\(\) \? FIRST_CAST_WAIT_MS : CAST_WAIT_MS;/);
    const gate = body("afterCastGate");
    // Read once, then back to the usual wait, before anything else (a settled pack starts at once).
    const read = gate.indexOf("const waitMs = castWaitMs;");
    const reset = gate.indexOf("castWaitMs = CAST_WAIT_MS;");
    expect(read).toBeGreaterThan(0);
    expect(reset).toBeGreaterThan(read);
    expect(reset).toBeLessThan(gate.indexOf("if (castSettled)"));
    expect(gate).toContain("castWithin(waitMs)");
    expect(main.match(/castWaitMs = /g)).toHaveLength(2);
  });
});
