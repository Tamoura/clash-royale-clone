/**
 * Round 11's new saved things (S44): Team up's computer level and its
 * first-time guide (cr-clone-team-level, cr-clone-team-guide-seen). They
 * are each player's own progress: switching players keeps each one's, a
 * new player starts with neither (the guide shows, the level is Friendly),
 * and a save code carries both. Nothing else round 11 adds is saved: a
 * head start, a lane shield and the Big Finish are chosen for one battle.
 */
import { describe, expect, it } from "vitest";
import { addPlayer, readRoster, switchPlayer } from "./players";
import { testStore, type TestStore } from "./players.testkit";
import { applySave, decodeSave, encodeSave, gatherSave } from "./saveCode";
import { PER_PLAYER_DEVICE_KEYS, PROGRESS_KEYS, SAVE_KEYS } from "./saveKeys";
import { TEAM_GUIDE_KEY, TEAM_LEVEL_KEY, markTeamGuideSeen, saveTeamLevel, savedTeamLevel, teamGuideSeen } from "../match/teamPlay";

const NOW = Date.parse("2026-12-07T10:00:00Z");
const ROUND_11 = [TEAM_LEVEL_KEY, TEAM_GUIDE_KEY];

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

const asStorage = (s: TestStore): Storage => s as unknown as Storage;

describe("round 11's saved things", () => {
  it("only Team up's two keys are new, both registered as each player's progress", () => {
    for (const k of ROUND_11) {
      expect(SAVE_KEYS.find((d) => d.key === k), k).toMatchObject({ cls: "progress" });
      expect(PROGRESS_KEYS, k).toContain(k);
      expect(PER_PLAYER_DEVICE_KEYS, k).not.toContain(k);
    }
  });

  it("switching players: each keeps their own level and guide; a new player starts with neither", () => {
    const s = testStore();
    saveTeamLevel(3, asStorage(s));
    markTeamGuideSeen(asStorage(s));
    expect(savedTeamLevel(asStorage(s))).toBe(3);
    expect(teamGuideSeen(asStorage(s))).toBe(true);

    const b = addAndSwitch(s, 5);
    for (const k of ROUND_11) expect(s.data[k], `the new player starts without ${k}`).toBeUndefined();
    expect(teamGuideSeen(asStorage(s))).toBe(false);
    expect(savedTeamLevel(asStorage(s))).toBe(1); // Friendly
    saveTeamLevel(0, asStorage(s));

    switchTo(s, "p1");
    expect(savedTeamLevel(asStorage(s))).toBe(3);
    expect(teamGuideSeen(asStorage(s))).toBe(true);
    switchTo(s, b);
    expect(savedTeamLevel(asStorage(s))).toBe(0);
    expect(teamGuideSeen(asStorage(s))).toBe(false);
  });

  it("a save code carries both to another tablet", async () => {
    const from = testStore();
    saveTeamLevel(2, asStorage(from));
    markTeamGuideSeen(asStorage(from));
    const code = await encodeSave(gatherSave(from, NOW));
    const res = await decodeSave(code);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const to = testStore();
    expect(applySave(to, res.data, NOW).ok).toBe(true);
    for (const k of ROUND_11) expect(to.data[k], k).toBe(from.data[k]);
    expect(savedTeamLevel(asStorage(to))).toBe(2);
    expect(teamGuideSeen(asStorage(to))).toBe(true);
  });
});
