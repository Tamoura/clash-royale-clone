import { describe, expect, it } from "vitest";
import {
  FIRST_STEPS_KEY,
  NEW_CARDS_AFTER_BATTLES,
  hasTrophyWin,
  loadFirstSteps,
  newCardsDue,
  parseFirstSteps,
  recordTrophyBattle,
  seedFirstSteps,
  type FirstStepsStorage,
} from "./firstSteps";
import { isProgressKey, saveKeyDef } from "./saveKeys";

function mem(init: Record<string, string> = {}): FirstStepsStorage & { data: Record<string, string> } {
  const data = { ...init };
  return { data, getItem: (k) => data[k] ?? null, setItem: (k, v) => void (data[k] = v) };
}

describe("first steps: trophy battles for the calm first Home", () => {
  it("a brand-new save starts at nothing (the guided battle's win is a lesson, not a trophy battle)", () => {
    expect(seedFirstSteps({ wins: 0, losses: 0, tutorialPaid: false })).toEqual({ battles: 0, wins: 0, veteran: false });
    expect(seedFirstSteps({ wins: 1, losses: 0, tutorialPaid: true })).toEqual({ battles: 0, wins: 0, veteran: false });
  });

  it("an older save counts the battles it already had, and is a veteran", () => {
    const s = seedFirstSteps({ wins: 4, losses: 3, tutorialPaid: true });
    expect(s).toEqual({ battles: 6, wins: 3, veteran: true });
    expect(newCardsDue(s)).toBe(true);
    expect(hasTrophyWin(s)).toBe(true);
  });

  it("counts each trophy battle, and the New cards sheet waits for five", () => {
    // The plan's number, written out: five trophy battles.
    expect(NEW_CARDS_AFTER_BATTLES).toBe(5);
    let s = seedFirstSteps({ wins: 0, losses: 0, tutorialPaid: true });
    expect(hasTrophyWin(s)).toBe(false);
    s = recordTrophyBattle(s, false);
    expect(hasTrophyWin(s)).toBe(false);
    s = recordTrophyBattle(s, true);
    expect(hasTrophyWin(s)).toBe(true);
    for (let i = s.battles; i < NEW_CARDS_AFTER_BATTLES - 1; i++) s = recordTrophyBattle(s, false);
    expect(newCardsDue(s)).toBe(false);
    expect(s.battles).toBe(4);
    s = recordTrophyBattle(s, false);
    expect(s.battles).toBe(5);
    expect(newCardsDue(s)).toBe(true);
  });

  it("is seeded once, stored, and read back as stored", () => {
    const st = mem();
    let seeded = 0;
    const seed = () => (seeded++, { wins: 2, losses: 1, tutorialPaid: true });
    const a = loadFirstSteps(st, seed);
    expect(JSON.parse(st.data[FIRST_STEPS_KEY])).toEqual(a);
    st.setItem(FIRST_STEPS_KEY, JSON.stringify(recordTrophyBattle(a, true)));
    expect(loadFirstSteps(st, seed)).toEqual({ battles: 3, wins: 2, veteran: true });
    expect(seeded).toBe(1);
  });

  it("drops junk and keeps wins within battles", () => {
    expect(parseFirstSteps(null)).toBeNull();
    expect(parseFirstSteps("nope")).toBeNull();
    expect(parseFirstSteps('{"battles":-3,"wins":9,"veteran":"yes"}')).toEqual({ battles: 0, wins: 0, veteran: false });
    expect(parseFirstSteps('{"battles":4.7,"wins":2}')).toEqual({ battles: 4, wins: 2, veteran: false });
  });

  it("survives storage that throws", () => {
    const bad: FirstStepsStorage = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    };
    expect(loadFirstSteps(bad, () => ({ wins: 0, losses: 0, tutorialPaid: false }))).toEqual({ battles: 0, wins: 0, veteran: false });
    expect(loadFirstSteps(null, () => ({ wins: 0, losses: 0, tutorialPaid: false })).battles).toBe(0);
  });

  it("is progress: it travels in save codes, as JSON", () => {
    expect(isProgressKey(FIRST_STEPS_KEY)).toBe(true);
    expect(saveKeyDef(FIRST_STEPS_KEY)?.shape).toBe("json");
  });
});
