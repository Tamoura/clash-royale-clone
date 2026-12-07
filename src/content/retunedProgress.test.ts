/**
 * Round 11's content update keeps every child's progress (S44): a puzzle or
 * trail battle the update changed keeps its id, so one already won stays
 * won, with its marks and its harder battle, and pays no first-win gold
 * twice. The new puzzles start unsolved. The stores are read exactly as the
 * game before the update wrote them (e4b43cc: 'cr-clone-puzzles' and
 * 'cr-clone-adventure').
 */
import { describe, expect, it } from "vitest";
import { memoryKV } from "../meta/kv";
import { ADVENTURE_KEY, isOpen, loadAdventure, nextBattle, recordTrailWin } from "../meta/adventureProgress";
import { PUZZLES_KEY, markPuzzleSolved, puzzlesSolved } from "../meta/puzzleProgress";
import { TRAIL, trailBattle } from "./adventure";
import { PUZZLES, puzzleById } from "./puzzles";

/** The puzzles and trail battles round 11 changed (they kept their ids), and the ones it added. */
const CHANGED_PUZZLES = ["atk-break-through", "atk-three-cards"];
const NEW_PUZZLES = ["atk-last-spell", "atk-the-fort"];
const CHANGED_BATTLES = ["adv-builders", "adv-race"];

describe("a child's progress from before the update", () => {
  it("the changed puzzles are still there under their ids, and the new ones are added", () => {
    for (const id of [...CHANGED_PUZZLES, ...NEW_PUZZLES]) expect(puzzleById(id), id).not.toBeNull();
    for (const id of CHANGED_BATTLES) expect(trailBattle(id), id).toBeDefined();
    expect(PUZZLES).toHaveLength(10);
  });

  it("a changed puzzle solved before stays solved (no second first-solve gold); a new one starts unsolved", () => {
    // As the game before the update kept it.
    const kv = memoryKV({ [PUZZLES_KEY]: JSON.stringify({ solved: ["atk-first-crown", ...CHANGED_PUZZLES], misses: { "atk-six-cards": 3 } }) });
    const solved = puzzlesSolved(kv);
    for (const id of CHANGED_PUZZLES) {
      expect(solved.has(id), id).toBe(true);
      expect(markPuzzleSolved(id, kv), `${id}: no second first-solve`).toBe(false);
    }
    for (const id of NEW_PUZZLES) expect(solved.has(id), id).toBe(false);
    expect(markPuzzleSolved("atk-the-fort", kv)).toBe(true);
  });

  it("a changed trail battle won before stays won, with its marks and harder battle, and the trail goes on after it", () => {
    const upTo = TRAIL.findIndex((b) => b.id === "adv-builders");
    const won = TRAIL.slice(0, upTo + 1).map((b) => b.id);
    const kv = memoryKV({
      [ADVENTURE_KEY]: JSON.stringify({ won, hard: ["adv-race"], marks: { "adv-builders": ["towers"], "adv-race": ["crowns", "hard"] }, misses: {} }),
    });
    const p = loadAdventure(kv);
    for (const id of CHANGED_BATTLES) expect(p.won, id).toContain(id);
    expect(p.hard).toContain("adv-race");
    expect(p.marks["adv-builders"]).toEqual(["towers"]);
    expect(p.marks["adv-race"]).toEqual(["crowns", "hard"]);
    // The battle after the fort is the one to play next.
    expect(nextBattle(p)?.id).toBe(TRAIL[upTo + 1].id);
    expect(isOpen(TRAIL[upTo + 1].id, p)).toBe(true);
    // Winning a changed battle again pays no first-win gold twice.
    expect(recordTrailWin("adv-builders", false, ["towers"], kv).first).toBe(false);
    expect(recordTrailWin("adv-race", true, [], kv).firstHard).toBe(false);
  });
});
