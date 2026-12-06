/**
 * Round 10's new per-player settings, all together: read-aloud (S53,
 * cr-clone-read-aloud), the Helper and Slower pace (S55, cr-clone-helper)
 * and the quiet NEW marks on the Trail's tiles (rough spots,
 * cr-clone-tiles-seen). Each is a tablet setting ("device") kept for each
 * player on their own: switching players keeps each one's, a new player
 * starts with none of them (read-aloud off, the Helper not allowed, every
 * NEW mark showing), and a save code carries none of them.
 */
import { describe, expect, it } from "vitest";
import { HELPER_KEY, helperSettings, setHelperAllowed, setHelperSwitch } from "./helperSettings";
import { addPlayer, readRoster, switchPlayer } from "./players";
import { PUZZLES_KEY, markPuzzleSolved } from "./puzzleProgress";
import { testStore, type TestStore } from "./players.testkit";
import { applySave, decodeSave, encodeSave, gatherSave } from "./saveCode";
import { PER_PLAYER_DEVICE_KEYS, PROGRESS_KEYS, SAVE_KEYS } from "./saveKeys";
import { TILES_SEEN_KEY, markTileSeen, tileIsNew } from "./tilesSeen";
import { READ_ALOUD_KEY, readAloudMode, setReadAloudMode } from "../ui/readAloud";

const NOW = Date.parse("2026-12-06T10:00:00Z");
const ROUND_10 = [READ_ALOUD_KEY, HELPER_KEY, TILES_SEEN_KEY];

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

const snapshot = (s: TestStore): Record<string, string | undefined> => Object.fromEntries(ROUND_10.map((k) => [k, s.data[k]]));

describe("round 10's per-player settings", () => {
  it("every new key is registered as this tablet's, kept for each player, never progress", () => {
    for (const k of ROUND_10) {
      expect(SAVE_KEYS.find((d) => d.key === k), k).toMatchObject({ cls: "device", perPlayer: true });
      expect(PER_PLAYER_DEVICE_KEYS, k).toContain(k);
      expect(PROGRESS_KEYS, k).not.toContain(k);
    }
  });

  it("switching players: each keeps their own read-aloud, Helper and NEW marks", () => {
    const s = testStore();
    // The first player: read-aloud on Auto, the Helper allowed (Slower pace turned off by the child), the Adventure visited.
    setReadAloudMode("auto", s);
    setHelperAllowed(true, s);
    setHelperSwitch("slower", false, s);
    markTileSeen("adventure", s);
    const a = snapshot(s);
    for (const k of ROUND_10) expect(a[k], k).toBeDefined();

    const b = addAndSwitch(s, 4);
    // A new player starts with none of it: read-aloud off, the Helper not allowed, every NEW mark.
    for (const k of ROUND_10) expect(s.data[k], `B starts without ${k}`).toBeUndefined();
    expect(readAloudMode(s)).toBe("off");
    expect(helperSettings(s).allowed).toBe(false);
    expect(tileIsNew("adventure", false, s)).toBe(true);
    // The second player: Tap to hear, the Helper allowed with the Helper itself off, Watch again visited.
    setReadAloudMode("tap", s);
    setHelperAllowed(true, s);
    setHelperSwitch("helper", false, s);
    markTileSeen("watch", s);
    const bSnap = snapshot(s);

    switchTo(s, "p1");
    expect(snapshot(s)).toEqual(a);
    expect(readAloudMode(s)).toBe("auto");
    expect(helperSettings(s)).toMatchObject({ allowed: true, helper: true, slower: false });
    expect(tileIsNew("adventure", false, s)).toBe(false);
    expect(tileIsNew("watch", false, s)).toBe(true);

    switchTo(s, b);
    expect(snapshot(s)).toEqual(bSnap);
    expect(readAloudMode(s)).toBe("tap");
    expect(helperSettings(s)).toMatchObject({ allowed: true, helper: false, slower: true });
    expect(tileIsNew("watch", false, s)).toBe(false);
    expect(tileIsNew("adventure", false, s)).toBe(true);
  });

  it("a save code carries none of them: loaded on another tablet, read-aloud is off and the Helper not allowed", async () => {
    const from = testStore();
    // Some progress for the code to carry (a puzzle solved), beside the three settings.
    markPuzzleSolved("atk-first-crown", from as unknown as Parameters<typeof markPuzzleSolved>[1]);
    setReadAloudMode("auto", from);
    setHelperAllowed(true, from);
    markTileSeen("family", from);
    const code = await encodeSave(gatherSave(from, NOW));
    const res = await decodeSave(code);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const to = testStore();
    expect(applySave(to, res.data, NOW).ok).toBe(true);
    expect(to.data[PUZZLES_KEY]).toBe(from.data[PUZZLES_KEY]);
    for (const k of ROUND_10) expect(to.data[k], k).toBeUndefined();
    expect(readAloudMode(to)).toBe("off");
    expect(helperSettings(to).allowed).toBe(false);
  });
});
