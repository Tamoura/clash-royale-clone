import { afterEach, describe, expect, it, vi } from "vitest";
import { ARCHETYPE_NAMES, archetypeName, dailyBotName, draftBotName, replayOpponentName } from "./botNames";

describe("computer opponents' names", () => {
  it("always say they are the computer, in both languages", () => {
    for (const [en, ar] of Object.values(ARCHETYPE_NAMES)) {
      expect(en).toMatch(/ Bot$/);
      expect(ar).toMatch(/^روبوت /);
    }
  });

  it("never boast or threaten (the old Crusher Bot and Siege Bot are gone)", () => {
    const all = Object.values(ARCHETYPE_NAMES).flat().join(" | ");
    expect(all).not.toMatch(/crush|siege|smash|destroy|wreck|doom|killer|terror/i);
    for (const word of ["ساحق", "حصار", "مدمر", "قاتل", "رعب"]) expect(all).not.toContain(word);
    expect(ARCHETYPE_NAMES.beatdown).toEqual(["Teddy Bot", "روبوت دبدوب"]);
    expect(ARCHETYPE_NAMES.siege).toEqual(["Builder Bot", "روبوت البنّاء"]);
    const names = Object.values(ARCHETYPE_NAMES).map(([en]) => en);
    expect(new Set(names).size).toBe(names.length);
  });

  it("read the edition (Node runs the Golden Age)", () => {
    expect(archetypeName("siege")).toBe("روبوت البنّاء");
    expect(draftBotName()).toBe("روبوت الانتقاء");
    expect(dailyBotName()).toMatch(/^روبوت /);
  });
});

describe("a replay's opponent", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it("is the personality's name today when the tape kept its id", () => {
    expect(replayOpponentName("beatdown", "Crusher Bot")).toBe("روبوت دبدوب");
    expect(replayOpponentName("balanced", "anything")).toBe(ARCHETYPE_NAMES.balanced[1]);
  });

  it("renames the old boastful names on older tapes, and keeps any other stored name", () => {
    expect(replayOpponentName(undefined, "Crusher Bot")).toBe("روبوت دبدوب");
    expect(replayOpponentName(undefined, "روبوت ساحق")).toBe("روبوت دبدوب");
    expect(replayOpponentName(undefined, "Siege Bot")).toBe("روبوت البنّاء");
    expect(replayOpponentName(undefined, "روبوت حصار ")).toBe("روبوت البنّاء");
    expect(replayOpponentName(undefined, "Cycler Bot")).toBe("Cycler Bot");
  });

  it("in the Classic edition, in English", async () => {
    vi.resetModules();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => (k === "cr-clone-arena-theme" ? "normal" : null),
      setItem: () => {},
      removeItem: () => {},
    });
    const classic = await import("./botNames");
    expect(classic.replayOpponentName(undefined, "روبوت ساحق")).toBe("Teddy Bot");
    expect(classic.archetypeName("siege")).toBe("Builder Bot");
    expect(classic.draftBotName()).toBe("Draft Bot");
    expect(classic.dailyBotName()).toBe("Daily Bot");
  });
});
