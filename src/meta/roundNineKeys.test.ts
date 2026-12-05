/**
 * Round 9's saved progress, all together: the attack puzzles (S39), the
 * Adventure Trail (S38), Four Banners (S41) and Watch again (S43). Each is
 * one player's own (it switches with the player on a shared tablet) and
 * travels in that player's save code.
 */
import { describe, expect, it } from "vitest";
import { createBattle } from "../game/battle";
import { DEFAULT_DECK } from "../game/cards";
import { TapeRecorder } from "../match/tape";
import { ADVENTURE_KEY, loadAdventure, noteTrailMiss, recordTrailWin } from "./adventureProgress";
import { BANNERS_KEY, loadBanners, startRun, saveBanners } from "./fourBanners";
import { addPlayer, readRoster, switchPlayer } from "./players";
import { testStore, type TestStore } from "./players.testkit";
import { PUZZLES_KEY, loadPuzzleProgress, markPuzzleSolved, notePuzzleMiss } from "./puzzleProgress";
import { REPLAYS_KEY, keepTape, savedTapes } from "./replays";
import { applySave, decodeSave, encodeSave, gatherSave } from "./saveCode";
import { PROGRESS_KEYS, SAVE_KEYS } from "./saveKeys";

const NOW = Date.parse("2026-12-05T10:00:00Z");
const ROUND_9 = [PUZZLES_KEY, ADVENTURE_KEY, BANNERS_KEY, REPLAYS_KEY];
const ALL = ["knight","archers","giant","fireball","musketeer","mini-pekka","baby-dragon","arrows","skeletons","zap","cannon","tombstone","valkyrie","bats","stone-golem","hog-rider","wizard","gargoyles","digger","prince","minions","elixir-collector","witch","freeze","rage","balloon","royal-giant","firecracker","heal","skeleton-army","ice-wizard","pekka","tornado","electro-wizard"] as const;

function addAndSwitch(s: TestStore, crest: number): string {
  const gen = readRoster(s)?.gen ?? 0;
  const added = addPlayer(s, crest, gen, NOW);
  if (!added.ok) throw new Error(`add failed: ${added.reason}`);
  const sw = switchPlayer(s, added.id, { gen, now: NOW });
  if (!sw.ok) throw new Error(`switch failed: ${sw.reason}`);
  return added.id;
}

function switchTo(s: TestStore, id: string): void {
  const r = switchPlayer(s, id, { gen: readRoster(s)!.gen, now: NOW });
  if (!r.ok) throw new Error(`switch failed: ${r.reason}`);
}

/** A player's round 9 progress, made through each feature's own saving calls. */
function play(s: TestStore, who: "A" | "B"): void {
  const kv = s as unknown as Parameters<typeof markPuzzleSolved>[1];
  if (who === "A") {
    markPuzzleSolved("atk-first-crown", kv);
    notePuzzleMiss("atk-four-cards", kv);
    recordTrailWin("adv-first-steps", false, ["towers"], kv);
    noteTrailMiss("adv-little-ones", kv);
  } else {
    notePuzzleMiss("atk-tired-king", kv);
    notePuzzleMiss("atk-tired-king", kv);
    recordTrailWin("adv-first-steps", false, [], kv);
    recordTrailWin("adv-little-ones", false, ["crowns"], kv);
  }
  const banners = startRun(loadBanners(kv), who === "A" ? 4 : 2, [...ALL]);
  expect(banners, who).not.toBeNull();
  saveBanners(banners!, kv);
  const rec = new TapeRecorder({ kind: who === "A" ? "banners" : "adventure", arena: "training-camp", setup: { decks: [DEFAULT_DECK.slice(), DEFAULT_DECK.slice()], levels: [{}, {}], elixirRate: 1, towers: ["princess", "princess"], abilities: ["rally", "rally"] } });
  const battle = createBattle(DEFAULT_DECK.slice(), DEFAULT_DECK.slice(), {}, 1);
  rec.deploy(30, "player", "knight", 9, 26);
  expect(keepTape(rec.finish(battle, 60), s as unknown as Storage), who).not.toBeNull();
}

const snapshot = (s: TestStore): Record<string, string | undefined> => Object.fromEntries(ROUND_9.map((k) => [k, s.data[k]]));

describe("round 9's saved progress", () => {
  it("every new key is registered as one player's progress (not a prefix, not the tablet's)", () => {
    for (const k of ROUND_9) {
      expect(SAVE_KEYS.find((d) => d.key === k)?.cls, k).toBe("progress");
      expect(PROGRESS_KEYS, k).toContain(k);
    }
  });

  it("switching players: each keeps their own puzzles, trail, banner run and kept battles", () => {
    const s = testStore();
    play(s, "A");
    const a = snapshot(s);
    for (const k of ROUND_9) expect(a[k], k).toBeDefined();
    const kv = s as unknown as Parameters<typeof loadPuzzleProgress>[0];

    const b = addAndSwitch(s, 4);
    // The new player starts with none of it.
    for (const k of ROUND_9) expect(s.data[k], `B starts without ${k}`).toBeUndefined();
    expect(loadAdventure(kv).won).toEqual([]);
    expect(loadBanners(kv).run).toBeNull();
    expect(savedTapes(s as unknown as Storage)).toEqual([]);
    play(s, "B");
    const bSnap = snapshot(s);
    for (const k of ROUND_9) expect(bSnap[k], k).not.toBe(a[k]);

    switchTo(s, "p1");
    expect(snapshot(s)).toEqual(a);
    expect(loadPuzzleProgress(kv).solved).toContain("atk-first-crown");
    expect(loadBanners(kv).run?.size).toBe(4);
    expect(savedTapes(s as unknown as Storage)[0].tape.kind).toBe("banners");

    switchTo(s, b);
    expect(snapshot(s)).toEqual(bSnap);
    expect(loadAdventure(kv).won).toEqual(["adv-first-steps", "adv-little-ones"]);
    expect(loadBanners(kv).run?.size).toBe(2);
  });

  it("a save code carries them: loaded on another tablet, the same progress", async () => {
    const from = testStore();
    play(from, "A");
    const code = await encodeSave(gatherSave(from, NOW));
    const res = await decodeSave(code);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const to = testStore();
    expect(applySave(to, res.data, NOW).ok).toBe(true);
    for (const k of ROUND_9) expect(to.data[k], k).toBe(from.data[k]);
  });
});
