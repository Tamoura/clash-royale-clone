import { describe, expect, it } from "vitest";
import { TRAIL } from "../content/adventure";
import { memoryKV } from "./kv";
import { testStore } from "./players.testkit";
import {
  ADVENTURE_KEY,
  GENTLE_AFTER_MISSES,
  battleAfter,
  gatesBeaten,
  gentleOffered,
  isOpen,
  loadAdventure,
  nextBattle,
  noteTrailMiss,
  recordTrailWin,
  sanitizeAdventure,
} from "./adventureProgress";
import { applySave, decodeSave, encodeSave, gatherSave } from "./saveCode";
import { isProgressKey, saveKeyDef } from "./saveKeys";

const [first, second, third] = TRAIL;

describe("Adventure Trail progress", () => {
  it("is a progress key: each player's own, in save codes", () => {
    expect(saveKeyDef(ADVENTURE_KEY)?.cls).toBe("progress");
    expect(saveKeyDef(ADVENTURE_KEY)?.shape).toBe("json");
    expect(isProgressKey(ADVENTURE_KEY)).toBe(true);
  });

  it("opens only the first battle at the start, and any win opens the next", () => {
    const kv = memoryKV();
    let p = loadAdventure(kv);
    expect(isOpen(first.id, p)).toBe(true);
    expect(isOpen(second.id, p)).toBe(false);
    expect(nextBattle(p)?.id).toBe(first.id);
    // A plain win with no extra goal met still opens the next battle.
    const w = recordTrailWin(first.id, false, [], kv);
    expect(w).toEqual({ first: true, firstHard: false, newMarks: [] });
    p = loadAdventure(kv);
    expect(isOpen(second.id, p)).toBe(true);
    expect(isOpen(third.id, p)).toBe(false);
    expect(nextBattle(p)?.id).toBe(second.id);
    expect(battleAfter(first.id, p)?.id).toBe(second.id);
    expect(battleAfter(second.id, p)).toBeNull();
  });

  it("marks are kept once each; the harder version is its own first win", () => {
    const kv = memoryKV();
    expect(recordTrailWin(first.id, false, ["towers"], kv).newMarks).toEqual(["towers"]);
    const again = recordTrailWin(first.id, false, ["towers", "crowns"], kv);
    expect(again).toEqual({ first: false, firstHard: false, newMarks: ["crowns"] });
    const hard = recordTrailWin(first.id, true, ["towers", "hard"], kv);
    expect(hard).toEqual({ first: false, firstHard: true, newMarks: ["hard"] });
    expect(recordTrailWin(first.id, true, ["hard"], kv).firstHard).toBe(false);
    expect(loadAdventure(kv).marks[first.id]).toEqual(["towers", "crowns", "hard"]);
  });

  it("two misses offer a gentler try; a win clears the count", () => {
    const kv = memoryKV();
    expect(GENTLE_AFTER_MISSES).toBe(2);
    expect(noteTrailMiss(first.id, kv)).toBe(1);
    expect(gentleOffered(first.id, loadAdventure(kv))).toBe(false);
    expect(noteTrailMiss(first.id, kv)).toBe(2);
    expect(gentleOffered(first.id, loadAdventure(kv))).toBe(true);
    recordTrailWin(first.id, false, [], kv);
    expect(gentleOffered(first.id, loadAdventure(kv))).toBe(false);
    expect(loadAdventure(kv).misses[first.id]).toBeUndefined();
    // A battle already won counts no misses (a replay that missed costs nothing).
    expect(noteTrailMiss(first.id, kv)).toBe(0);
  });

  it("counts the Gatekeepers beaten", () => {
    const kv = memoryKV();
    for (const b of TRAIL.slice(0, 5)) recordTrailWin(b.id, false, [], kv);
    expect(gatesBeaten(loadAdventure(kv))).toEqual(["gk1"]);
    expect(nextBattle(loadAdventure(kv))?.id).toBe(TRAIL[5].id);
  });

  it("the whole trail won leaves nothing next", () => {
    const kv = memoryKV();
    for (const b of TRAIL) recordTrailWin(b.id, false, [], kv);
    expect(nextBattle(loadAdventure(kv))).toBeNull();
    expect(gatesBeaten(loadAdventure(kv))).toHaveLength(6);
  });

  it("drops anything that does not look like progress", () => {
    const blank = { won: [], hard: [], marks: {}, misses: {} };
    expect(sanitizeAdventure(null)).toEqual(blank);
    expect(sanitizeAdventure([1])).toEqual(blank);
    expect(
      sanitizeAdventure({
        won: ["adv-a", "adv-a", 3, "Bad Id"],
        hard: "adv-a",
        marks: { "adv-a": ["towers", "nope", "hard"], "adv-b": [], "Bad Id": ["towers"], "adv-c": "towers" },
        misses: { "adv-a": 2.5, "adv-b": 0, "adv-c": 1e6 },
      }),
    ).toEqual({ won: ["adv-a"], hard: [], marks: { "adv-a": ["towers", "hard"] }, misses: { "adv-a": 2, "adv-c": 99 } });
    expect(loadAdventure(memoryKV({ [ADVENTURE_KEY]: "{nope" }))).toEqual(blank);
  });

  it("never writes without storage, or for an id that is not one", () => {
    expect(recordTrailWin(first.id, false, [], null).first).toBe(false);
    expect(noteTrailMiss(first.id, null)).toBe(0);
    const kv = memoryKV();
    expect(recordTrailWin("Not An Id", false, [], kv).first).toBe(false);
    expect(kv.data[ADVENTURE_KEY]).toBeUndefined();
  });

  it("travels in a save code and comes back whole on another tablet", async () => {
    const here = testStore({ "cr-clone-trophies": "120" });
    recordTrailWin(first.id, false, ["towers"], here);
    noteTrailMiss(second.id, here);
    const data = gatherSave(here, 1_000);
    expect(data.keys[ADVENTURE_KEY]).toBe(here.data[ADVENTURE_KEY]);
    const res = await decodeSave(await encodeSave(data));
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const there = testStore({ "cr-clone-trophies": "5" });
    expect(applySave(there, res.data, 2_000).ok).toBe(true);
    const p = loadAdventure(there);
    expect(p.won).toEqual([first.id]);
    expect(p.marks[first.id]).toEqual(["towers"]);
    expect(p.misses[second.id]).toBe(1);
  });

  it("a save from before the trail (no key) loads, and leaves no trail progress", async () => {
    const old = testStore({ "cr-clone-trophies": "40" });
    const res = await decodeSave(await encodeSave(gatherSave(old, 1_000)));
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const there = testStore({ "cr-clone-trophies": "5" });
    recordTrailWin(first.id, false, [], there);
    expect(applySave(there, res.data, 2_000).ok).toBe(true);
    expect(loadAdventure(there).won).toEqual([]);
  });
});
