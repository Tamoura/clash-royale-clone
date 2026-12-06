import { describe, expect, it } from "vitest";
import { memoryKV } from "./kv";
import { testStore } from "./players.testkit";
import {
  HINT_AFTER_MISSES,
  PUZZLES_KEY,
  hintReady,
  loadPuzzleProgress,
  markPuzzleSolved,
  notePuzzleMiss,
  puzzleMisses,
  puzzlesSolved,
  sanitizePuzzleProgress,
} from "./puzzleProgress";
import { applySave, decodeSave, encodeSave, gatherSave } from "./saveCode";
import { isProgressKey, saveKeyDef } from "./saveKeys";

describe("puzzle progress", () => {
  it("is a progress key: each player's own, in save codes", () => {
    expect(saveKeyDef(PUZZLES_KEY)?.cls).toBe("progress");
    expect(saveKeyDef(PUZZLES_KEY)?.shape).toBe("json");
    expect(isProgressKey(PUZZLES_KEY)).toBe(true);
  });

  it("a solve is recorded once; the first time says so", () => {
    const kv = memoryKV();
    expect(puzzlesSolved(kv).size).toBe(0);
    expect(markPuzzleSolved("atk-first-crown", kv)).toBe(true);
    expect(markPuzzleSolved("atk-first-crown", kv)).toBe(false);
    expect([...puzzlesSolved(kv)]).toEqual(["atk-first-crown"]);
  });

  it("misses count up, and the hint shows after two", () => {
    const kv = memoryKV();
    expect(HINT_AFTER_MISSES).toBe(2);
    expect(hintReady("atk-six-cards", kv)).toBe(false);
    expect(notePuzzleMiss("atk-six-cards", kv)).toBe(1);
    expect(hintReady("atk-six-cards", kv)).toBe(false);
    expect(notePuzzleMiss("atk-six-cards", kv)).toBe(2);
    expect(hintReady("atk-six-cards", kv)).toBe(true);
    expect(puzzleMisses("atk-first-crown", kv)).toBe(0);
    // A solve keeps the count (the hint stays for a replay) and costs nothing.
    markPuzzleSolved("atk-six-cards", kv);
    expect(hintReady("atk-six-cards", kv)).toBe(true);
  });

  it("drops anything that does not look like progress", () => {
    expect(sanitizePuzzleProgress(null)).toEqual({ solved: [], misses: {} });
    expect(sanitizePuzzleProgress([1, 2])).toEqual({ solved: [], misses: {} });
    expect(
      sanitizePuzzleProgress({
        solved: ["atk-a", "atk-a", 7, "Bad Id", "x".repeat(41)],
        misses: { "atk-a": 2.7, "atk-b": -1, "atk-c": "3", "atk-d": 1e9, "Bad Id": 2 },
      }),
    ).toEqual({ solved: ["atk-a"], misses: { "atk-a": 2, "atk-d": 99 } });
    expect(loadPuzzleProgress(memoryKV({ [PUZZLES_KEY]: "not json" }))).toEqual({ solved: [], misses: {} });
  });

  it("never writes without storage, or for an id that is not one", () => {
    expect(markPuzzleSolved("atk-a", null)).toBe(false);
    expect(notePuzzleMiss("atk-a", null)).toBe(0);
    const kv = memoryKV();
    expect(markPuzzleSolved("Not An Id", kv)).toBe(false);
    expect(kv.data[PUZZLES_KEY]).toBeUndefined();
  });

  it("travels in a save code and comes back whole on another tablet", async () => {
    const here = testStore({ "cr-clone-trophies": "120" });
    markPuzzleSolved("atk-first-crown", here);
    notePuzzleMiss("atk-six-cards", here);
    notePuzzleMiss("atk-six-cards", here);
    const data = gatherSave(here, 1_000);
    expect(data.keys[PUZZLES_KEY]).toBe(here.data[PUZZLES_KEY]);
    const code = await encodeSave(data);
    const res = await decodeSave(code);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const there = testStore({ "cr-clone-trophies": "5" });
    expect(applySave(there, res.data, 2_000).ok).toBe(true);
    expect([...puzzlesSolved(there)]).toEqual(["atk-first-crown"]);
    expect(hintReady("atk-six-cards", there)).toBe(true);
  });

  it("a save from before puzzles (no key) loads, and leaves no puzzle progress", async () => {
    const old = testStore({ "cr-clone-trophies": "40" });
    const res = await decodeSave(await encodeSave(gatherSave(old, 1_000)));
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const there = testStore({ "cr-clone-trophies": "5" });
    markPuzzleSolved("atk-first-crown", there);
    expect(applySave(there, res.data, 2_000).ok).toBe(true);
    expect(puzzlesSolved(there).size).toBe(0);
  });
});
