import { describe, expect, it } from "vitest";
import { botPlays, sandboxApplies } from "./soloRules";

describe("who plays the top side, and when Sandbox applies", () => {
  it("round 9's own battles always meet their computer, whatever the saved Battle setup", () => {
    for (const mode of ["classic", "sandbox", "triple"]) {
      expect(botPlays("adventure", mode), mode).toBe(true);
      expect(botPlays("banners", mode), mode).toBe(true);
      expect(sandboxApplies("adventure", mode), mode).toBe(false);
      expect(sandboxApplies("banners", mode), mode).toBe(false);
    }
  });

  it("the older kinds keep their rules: Sandbox sleeps the bot, a challenge's waves are the opponent", () => {
    expect(botPlays("ladder", "sandbox")).toBe(false);
    expect(sandboxApplies("ladder", "sandbox")).toBe(true);
    expect(botPlays("ladder", "classic")).toBe(true);
    expect(sandboxApplies("ladder", "classic")).toBe(false);
    expect(botPlays("challenge", "classic")).toBe(false);
    for (const kind of ["draft", "daily", "warmup"] as const) {
      expect(botPlays(kind, "classic"), kind).toBe(true);
      expect(sandboxApplies(kind, "sandbox"), kind).toBe(true);
    }
  });
});
