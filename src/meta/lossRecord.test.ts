import { describe, expect, it } from "vitest";
import { countsAsLoss } from "./lossRecord";

const lost = { kind: "ladder" as const, online: false, replay: false, sandbox: false, winner: "enemy" as const, mySide: "player" as const };

describe("Losses on the player card", () => {
  it("count a real solo battle lost", () => {
    expect(countsAsLoss(lost, false)).toBe(true);
    expect(countsAsLoss({ ...lost, kind: "banners" }, false)).toBe(true);
    expect(countsAsLoss({ ...lost, kind: "challenge" }, false)).toBe(true);
  });

  it("never a missed attack puzzle or a missed trail battle: a miss costs nothing", () => {
    expect(countsAsLoss({ ...lost, kind: "challenge" }, true)).toBe(false);
    expect(countsAsLoss({ ...lost, kind: "adventure" }, false)).toBe(false);
  });

  it("never a win, a draw, a replay, practice, a Family turn or a friend game", () => {
    expect(countsAsLoss({ ...lost, winner: "player" }, false)).toBe(false);
    expect(countsAsLoss({ ...lost, winner: "draw" }, false)).toBe(false);
    expect(countsAsLoss({ ...lost, replay: true }, false)).toBe(false);
    expect(countsAsLoss({ ...lost, sandbox: true }, false)).toBe(false);
    expect(countsAsLoss({ ...lost, online: true }, false)).toBe(false);
  });

  it("the player card's listener asks it, with the puzzle run of that battle (profile.ts)", async () => {
    // @ts-expect-error -- "node:fs" has no type declarations here; Vitest runs in Node.
    const { readFileSync } = await import("node:fs");
    const src = readFileSync(decodeURIComponent(new URL("../ui/screens/profile.ts", import.meta.url).pathname), "utf8") as string;
    expect(src).toContain("if (!countsAsLoss(m, puzzleFor(m.battle) !== null)) return;");
  });
});
