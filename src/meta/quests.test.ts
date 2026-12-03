import { describe, expect, it } from "vitest";
import {
  QUEST_POOL,
  QUEST_SLOTS,
  claimQuest,
  isComplete,
  questDef,
  recordMatch,
  refreshQuests,
  rollQuests,
  sanitizeQuests,
} from "./quests";

describe("quests", () => {
  it("rolls three distinct quests deterministically per day", () => {
    const a = rollQuests("2026-07-20");
    const b = rollQuests("2026-07-20");
    expect(a.active).toEqual(b.active);
    expect(new Set(a.active).size).toBe(3);
    for (const id of a.active) expect(questDef(id)).toBeDefined();
    // A different day usually rolls a different set.
    const c = rollQuests("2026-07-21");
    expect(c.active.length).toBe(3);
  });

  it("accumulates progress per measure and caps at target", () => {
    let s = rollQuests("2026-07-20");
    s = { ...s, active: ["win2", "play20", "dmg30"] };
    s = recordMatch(s, { won: true, cardsPlayed: 12, damage: 20000 });
    expect(s.progress.win2).toBe(1);
    expect(s.progress.play20).toBe(12);
    expect(s.progress.dmg30).toBe(20000);
    s = recordMatch(s, { won: true, cardsPlayed: 30, damage: 50000 });
    expect(s.progress.win2).toBe(2);
    expect(s.progress.play20).toBe(20); // capped
    expect(s.progress.dmg30).toBe(30000); // capped
    expect(isComplete(s, "win2")).toBe(true);
    expect(isComplete(s, "play20")).toBe(true);
  });

  it("losses count cards and damage but not wins", () => {
    let s = { ...rollQuests("x"), active: ["win2", "play20", "dmg30"] };
    s = recordMatch(s, { won: false, cardsPlayed: 8, damage: 5000 });
    expect(s.progress.win2 ?? 0).toBe(0);
    expect(s.progress.play20).toBe(8);
  });

  it("claims pay once and only when complete", () => {
    let s = { ...rollQuests("x"), active: ["win2", "play20", "dmg30"] };
    expect(claimQuest(s, "win2")).toBeNull(); // not complete yet
    s = recordMatch(s, { won: true, cardsPlayed: 0, damage: 0 });
    s = recordMatch(s, { won: true, cardsPlayed: 0, damage: 0 });
    const claim = claimQuest(s, "win2");
    expect(claim).not.toBeNull();
    expect(claim!.reward).toBe(questDef("win2")!.reward);
    expect(claimQuest(claim!.state, "win2")).toBeNull(); // no double-dip
  });

  it("pool entries are sane", () => {
    for (const q of QUEST_POOL) {
      expect(q.target).toBeGreaterThan(0);
      expect(q.reward).toBeGreaterThan(0);
      expect(q.en.length).toBeGreaterThan(3);
      expect(q.ar.length).toBeGreaterThan(3);
    }
  });
});

describe("quests wait: nothing expires", () => {
  const board = (date: string, active: string[], progress: Record<string, number> = {}, claimed: string[] = []) => ({
    date,
    active,
    progress,
    claimed,
  });

  it("the same day keeps the board exactly as it is", () => {
    const s = board("2026-12-03", ["win2", "play20", "dmg30"], { win2: 1 });
    expect(refreshQuests(s, "2026-12-03")).toBe(s);
  });

  it("a finished quest stays until it is collected, however many days go by", () => {
    let s = board("2026-12-01", ["win2", "play20", "dmg30"], { win2: 2, play20: 7 });
    for (const day of ["2026-12-02", "2026-12-05", "2027-01-20"]) {
      s = refreshQuests(s, day);
      expect(s.active).toEqual(["win2", "play20", "dmg30"]);
      expect(isComplete(s, "win2")).toBe(true);
      expect(s.progress.play20).toBe(7); // unfinished ones keep their progress too
    }
    expect(claimQuest(s, "win2")).not.toBeNull();
  });

  it("a collected quest makes room for a new one the next day, not before", () => {
    let s = board("2026-12-03", ["win2", "play20", "dmg30"], { win2: 2 });
    s = claimQuest(s, "win2")!.state;
    expect(refreshQuests(s, "2026-12-03").active).toContain("win2"); // shown as collected today
    const next = refreshQuests(s, "2026-12-04");
    expect(next.active).toHaveLength(QUEST_SLOTS);
    expect(next.active.slice(0, 2)).toEqual(["play20", "dmg30"]);
    expect(["play20", "dmg30"]).not.toContain(next.active[2]);
    expect(next.progress[next.active[2]] ?? 0).toBe(0);
    expect(next.claimed).toEqual([]);
    // Deterministic: the same day gives the same new quest.
    expect(refreshQuests(s, "2026-12-04")).toEqual(next);
  });

  it("never more than three open, and a collected quest gathers no more progress", () => {
    let s = board("2026-12-03", ["win2", "play20", "dmg30"], { win2: 2 });
    s = claimQuest(s, "win2")!.state;
    s = recordMatch(s, { won: true, cardsPlayed: 5, damage: 10 });
    expect(s.progress.win2).toBe(2);
    expect(s.active.length).toBeLessThanOrEqual(QUEST_SLOTS);
  });

  it("an old save's quests (one day only before) carry over, junk dropped", () => {
    // As 6a916e7 saved them: yesterday's board, two finished, one collected.
    const old = { date: "2026-11-30", active: ["win2", "win3", "play20", "nope"], progress: { win2: 2, win3: 3, play20: 20, nope: 9 }, claimed: ["play20"] };
    const s = sanitizeQuests(old)!;
    expect(s.active).toEqual(["win2", "win3", "play20"]);
    const now = refreshQuests(s, "2026-12-03");
    expect(now.active.slice(0, 2)).toEqual(["win2", "win3"]);
    expect(isComplete(now, "win2") && isComplete(now, "win3")).toBe(true);
    expect(sanitizeQuests(null)).toBeNull();
    expect(sanitizeQuests({ date: "yesterday", active: [] })).toBeNull();
  });
});
