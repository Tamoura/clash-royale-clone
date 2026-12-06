/**
 * Players on one tablet (S61): every progress key is each child's own, a
 * switch never loses or mixes a game (also when the tab closes half way or
 * storage is full), and one player stays exactly as before.
 */
import { describe, expect, it } from "vitest";
import { EID_CREST, giveEidCrest, loadKeepsakes } from "./keepsakes";
import { convertOldSave } from "./giftConvert";
import { SAVE_A, SAVE_B } from "./giftConvert.testkit";
import { loadGifts } from "./gifts";
import { loadProfile } from "./progress";
import {
  BACKUP_KEY,
  MAX_PLAYERS,
  PLAYERS_KEY,
  PLAYER_CREST_COUNT,
  PLAYER_SAVES_KEY,
  REMOVED_KEY,
  addPlayer,
  bundleOf,
  bundleSummary,
  freeCrests,
  gatherBundle,
  playerCount,
  readBundles,
  readRoster,
  recoverPlayers,
  removePlayer,
  removedPlayer,
  removedPlayers,
  restoreRemoved,
  KEPT_REMOVED,
  sanitizeRoster,
  setPlayerCrest,
  switchPlayer,
  type PlayerBundle,
} from "./players";
import { fullGame, testStore, valueFor, type TestStore } from "./players.testkit";
import { SAVE_BACKUP_KEY, applySave, decodeSave, encodeSave, gatherSave, readBackupSlot, undoLastLoad } from "./saveCode";
import { PER_PLAYER_DEVICE_KEYS, PROGRESS_KEYS, SAVE_KEYS, isProgressKey } from "./saveKeys";
import { DEFAULT_PREFS, PREFS_KEY } from "../ui/prefs";

const NOW = Date.parse("2026-12-04T10:00:00Z");
const ARENA = "cr-clone-arena-theme";

/** The settings blob with this child's fields and the tablet's own. */
function settings(fields: Record<string, unknown>): string {
  return JSON.stringify({ ...DEFAULT_PREFS, master: 0.4, textScale: 1.15, digits: "western", ...fields });
}

/** A player's whole game as the usual keys hold it: progress, per-player device keys, and the four settings fields. */
function liveGame(s: TestStore): { keys: Record<string, string>; prefs: Record<string, unknown> } {
  const keys: Record<string, string> = {};
  for (const [k, v] of Object.entries(s.data)) if (isProgressKey(k) || PER_PLAYER_DEVICE_KEYS.includes(k)) keys[k] = v;
  // A switch cut off while it touches the Undo copy (so an older build's tab
  // reloads) can leave a space after it: the same JSON, the same copy.
  if (keys[BACKUP_KEY] !== undefined) keys[BACKUP_KEY] = keys[BACKUP_KEY].trimEnd();
  const p = JSON.parse(s.data[PREFS_KEY] ?? "{}") as Record<string, unknown>;
  return { keys, prefs: { playerName: p.playerName, crest: p.crest, nick: p.nick, leftHanded: p.leftHanded } };
}

/** The tablet's own settings (never per player). */
function tabletSettings(s: TestStore): Record<string, unknown> {
  const p = JSON.parse(s.data[PREFS_KEY] ?? "{}") as Record<string, unknown>;
  const { playerName: _n, crest: _c, nick: _k, leftHanded: _l, ...rest } = p;
  return rest;
}

function bundleGame(b: PlayerBundle): { keys: Record<string, string>; prefs: Record<string, unknown> } {
  return { keys: { ...b.keys, ...b.dev }, prefs: { ...b.prefs } };
}

/** Add a player and switch to them, as "Add a player" does. */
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

describe("the saves module and the players agree", () => {
  it("names the same Undo copy", () => {
    expect(BACKUP_KEY).toBe(SAVE_BACKUP_KEY);
  });

  it("registers the new keys as this tablet's, never in a save code", () => {
    for (const k of [PLAYERS_KEY, PLAYER_SAVES_KEY, REMOVED_KEY]) {
      expect(SAVE_KEYS.find((d) => d.key === k)?.cls).toBe("device");
      expect(isProgressKey(k)).toBe(false);
    }
    expect(PER_PLAYER_DEVICE_KEYS).toEqual(
      expect.arrayContaining([
        "cr-clone-save-backup",
        "cr-clone-battle-help",
        "cr-clone-last-played",
        "cr-clone-news-seen",
        "cr-clone-festive-seen",
        "cr-clone-play-clock",
        // The last trophy battle's tape: Home offers it as "your" last battle.
        "cr-clone-replay",
      ]),
    );
    // The tablet's own device keys stay one for everyone.
    for (const k of ["cr-clone-settings", "cr-clone-gfx-memory", "cr-clone-problem-log", "cr-clone-left-match"]) {
      expect(PER_PLAYER_DEVICE_KEYS).not.toContain(k);
    }
  });

  it("allows four players and twice as many crests", () => {
    expect(MAX_PLAYERS).toBe(4);
    expect(PLAYER_CREST_COUNT).toBe(8);
  });
});

describe("one player: exactly as before", () => {
  it("writes nothing at start and counts one player", () => {
    const s = testStore({ ...fullGame("A"), [PREFS_KEY]: settings({ playerName: "Sara" }) });
    const before = { ...s.data };
    expect(recoverPlayers(s)).toBe("none");
    expect(s.data).toEqual(before);
    expect(s.log).toEqual([]);
    expect(playerCount(s)).toBe(1);
    expect(readRoster(s)).toBeNull();
  });

  it("a brand-new tablet stays empty", () => {
    const s = testStore();
    expect(recoverPlayers(s)).toBe("none");
    expect(s.data).toEqual({});
  });
});

describe("a real save from before this round becomes the first player", () => {
  /** What a tablet on the previous build holds: the old code pasted, then converted at its start. */
  async function oldTablet(code: string, made: number): Promise<TestStore> {
    const res = await decodeSave(code);
    if (!res.ok) throw new Error(res.reason);
    const s = testStore({ [PREFS_KEY]: settings({ playerName: "Omar", crest: 5, leftHanded: true, nick: 1234 }) });
    expect(applySave(s, res.data, made).ok).toBe(true);
    convertOldSave(s, made + 60_000);
    s.removeItem(SAVE_BACKUP_KEY); // the paste's own Undo copy: not part of this test
    s.log.length = 0;
    return s;
  }

  for (const [name, save] of [
    ["A (Classic)", SAVE_A],
    ["B (Golden Age)", SAVE_B],
  ] as const) {
    it(`${name}: kept whole while a sibling plays, and back exactly as it was`, async () => {
      const s = await oldTablet(save.code, save.made);
      const before = liveGame(s);
      const tablet = tabletSettings(s);
      const profile = loadProfile(s);
      const gifts = loadGifts(s).shelf.length;
      expect(gifts).toBeGreaterThan(0); // the conversion made gifts: it is the real thing

      const id = addAndSwitch(s, 3);
      const r = readRoster(s)!;
      expect(r.players).toEqual([
        { id: "p1", crest: 0 },
        { id, crest: 3 },
      ]);
      expect(r.active).toBe(id);
      // The first player's game waits whole in its bundle.
      expect(bundleGame(readBundles(s).p1)).toEqual(before);
      // The new player starts fresh in the same edition, with nothing else.
      const fresh = liveGame(s);
      expect(fresh.keys).toEqual({ [ARENA]: before.keys[ARENA] });
      expect(fresh.prefs).toEqual({ playerName: "", crest: 0, nick: DEFAULT_PREFS.nick, leftHanded: false });
      expect(loadProfile(s).trophies).toBe(0);
      expect(tabletSettings(s)).toEqual(tablet);

      switchTo(s, "p1");
      expect(liveGame(s)).toEqual(before);
      expect(tabletSettings(s)).toEqual(tablet);
      expect(loadProfile(s)).toEqual(profile);
      expect(loadGifts(s).shelf.length).toBe(gifts);
      expect(Object.keys(readBundles(s))).toEqual([id]);
    });
  }
});

describe("add, switch and switch back: every progress key compared", () => {
  it("keeps each child's every key, and the tablet's settings for everyone", () => {
    const A = fullGame("A");
    const s = testStore({ ...A, [PREFS_KEY]: settings({ playerName: "Lina", crest: 2, leftHanded: true, nick: 77 }), "cr-clone-gfx-memory": "{}" });
    const gameA = liveGame(s);
    const tablet = tabletSettings(s);
    const b = addAndSwitch(s, 6);
    // B plays: every key gets B's own value, and B picks a name and the other hand.
    const B = fullGame("BB");
    for (const [k, v] of Object.entries(B)) s.setItem(k, v);
    s.setItem(PREFS_KEY, settings({ ...JSON.parse(s.data[PREFS_KEY] ?? "{}"), playerName: "Yusuf", crest: 9, leftHanded: false, nick: 5 }));
    // The tablet's own setting changed while B played: it stays for both.
    s.setItem(PREFS_KEY, JSON.stringify({ ...JSON.parse(s.data[PREFS_KEY]), master: 0.9 }));
    const gameB = liveGame(s);
    expect(gameB.keys).not.toEqual(gameA.keys);

    switchTo(s, "p1");
    expect(liveGame(s)).toEqual(gameA);
    expect(tabletSettings(s)).toEqual({ ...tablet, master: 0.9 });
    expect(s.data["cr-clone-gfx-memory"]).toBe("{}");
    for (const k of PROGRESS_KEYS) expect(s.data[k], k).toBe(A[k]);

    switchTo(s, b);
    expect(liveGame(s)).toEqual(gameB);
    for (const k of PROGRESS_KEYS) expect(s.data[k], k).toBe(B[k]);

    // A third and a fourth; then no more.
    const c = addAndSwitch(s, 1);
    const d = addAndSwitch(s, 4);
    expect(readRoster(s)!.players.map((p) => p.id)).toEqual(["p1", b, c, d]);
    expect(addPlayer(s, 7, readRoster(s)!.gen, NOW)).toEqual({ ok: false, reason: "full" });
    switchTo(s, "p1");
    expect(liveGame(s)).toEqual(gameA);
    switchTo(s, b);
    expect(liveGame(s)).toEqual(gameB);
  });

  it("each crest belongs to one player", () => {
    const s = testStore(fullGame("A"));
    addAndSwitch(s, 2);
    expect(addPlayer(s, 2, readRoster(s)!.gen, NOW)).toEqual({ ok: false, reason: "crest" });
    expect(addPlayer(s, 0, readRoster(s)!.gen, NOW)).toEqual({ ok: false, reason: "crest" });
    expect(freeCrests(s)).toEqual([1, 3, 4, 5, 6, 7]);
    expect(setPlayerCrest(s, "p1", 2)).toEqual({ ok: false, reason: "crest" });
    expect(setPlayerCrest(s, "p1", 7).ok).toBe(true);
    expect(readRoster(s)!.players[0]).toEqual({ id: "p1", crest: 7 });
  });

  it("before any second player, the first one's crest is the first crest", () => {
    expect(freeCrests(testStore())).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it("shows each player's trophies and name in the picker", () => {
    const s = testStore({ ...fullGame("A"), "cr-clone-trophies": "450", [PREFS_KEY]: settings({ playerName: "Sara" }) });
    const b = addAndSwitch(s, 1);
    s.setItem("cr-clone-trophies", "30");
    expect(bundleSummary(bundleOf(s, "p1", NOW))).toEqual({ trophies: 450, name: "Sara" });
    expect(bundleSummary(bundleOf(s, b, NOW))).toEqual({ trophies: 30, name: "" });
    expect(bundleSummary(null)).toEqual({ trophies: 0, name: "" });
  });
});

describe("a tab closed half way through a switch", () => {
  /** Run a switch that stops after `n` writes, then the next start. */
  function cutAt(n: number): { s: TestStore; gameA: ReturnType<typeof liveGame>; gameB: ReturnType<typeof liveGame> } {
    const s = testStore({ ...fullGame("A"), [PREFS_KEY]: settings({ playerName: "A", leftHanded: true }) });
    const gameA = liveGame(s);
    const b = addAndSwitch(s, 5);
    for (const [k, v] of Object.entries(fullGame("BB"))) s.setItem(k, v);
    s.removeItem("cr-clone-deck-slots"); // B never saved a deck slot: a key A has and B lacks
    const gameB = liveGame(s);
    s.dieAfter = n;
    switchPlayer(s, "p1", { gen: readRoster(s)!.gen, now: NOW });
    s.dieAfter = Infinity;
    recoverPlayers(s);
    expect(b).toBe("p2");
    return { s, gameA, gameB };
  }

  it("never loses or mixes a player, wherever it stops", () => {
    // How many writes a whole switch makes, to cut at every one of them.
    const whole = testStore({ ...fullGame("A") });
    addAndSwitch(whole, 5);
    for (const [k, v] of Object.entries(fullGame("BB"))) whole.setItem(k, v);
    whole.log.length = 0;
    switchTo(whole, "p1");
    const writes = whole.log.length;
    expect(writes).toBeGreaterThan(20);

    const outcomes = new Set<string>();
    for (let n = 0; n <= writes; n++) {
      const { s, gameA, gameB } = cutAt(n);
      const r = readRoster(s)!;
      expect(r.switching, `cut at ${n}`).toBeUndefined();
      const live = liveGame(s);
      const kept = readBundles(s);
      expect(Object.keys(kept), `cut at ${n}`).toHaveLength(1);
      if (r.active === "p1") {
        expect(live, `cut at ${n}: A playing`).toEqual(gameA);
        expect(bundleGame(kept.p2), `cut at ${n}: B kept`).toEqual(gameB);
      } else {
        expect(r.active).toBe("p2");
        expect(live, `cut at ${n}: B playing`).toEqual(gameB);
        expect(bundleGame(kept.p1), `cut at ${n}: A kept`).toEqual(gameA);
      }
      outcomes.add(r.active);
    }
    // Early cuts leave B playing; once the switch is under way it is finished.
    expect([...outcomes].sort()).toEqual(["p1", "p2"]);
  });

  it("puts the first player back when the second's game does not fit", () => {
    const s = testStore({ ...fullGame("A"), [PREFS_KEY]: settings({ playerName: "A" }) });
    const b = addAndSwitch(s, 5);
    for (const [k, v] of Object.entries(fullGame("BB"))) s.setItem(k, v);
    // B's game is big: a long deck-slot list.
    s.setItem("cr-clone-deck-slots", JSON.stringify(Array.from({ length: 400 }, (_, i) => `slot-${i}`)));
    const gameB = liveGame(s);
    switchTo(s, "p1");
    const gameA = liveGame(s);
    // Room for A's copy and the roster's note, but not for B's big game coming back in.
    let total = 0;
    for (const [k, v] of Object.entries(s.data)) total += k.length + v.length;
    const copy = JSON.stringify({ ...readBundles(s), p1: gatherBundle(s, NOW) }).length - (s.data[PLAYER_SAVES_KEY]?.length ?? 0);
    s.quota = total + copy + 300;
    expect(switchPlayer(s, b, { gen: readRoster(s)!.gen, now: NOW })).toEqual({ ok: false, reason: "storage" });
    s.quota = Infinity;
    const r = readRoster(s)!;
    expect(r.active).toBe("p1");
    expect(r.switching).toBeUndefined();
    expect(liveGame(s)).toEqual(gameA);
    expect(Object.keys(readBundles(s))).toEqual([b]);
    expect(bundleGame(readBundles(s)[b])).toEqual(gameB);
    expect(recoverPlayers(s)).toBe("none");
    // With room again, the switch goes through.
    switchTo(s, b);
    expect(liveGame(s)).toEqual(gameB);
  });

  it("refuses at once when there is no room even for the first copy, changing nothing", () => {
    const s = testStore({ ...fullGame("A") });
    addAndSwitch(s, 5);
    const before = { ...s.data };
    let total = 0;
    for (const [k, v] of Object.entries(s.data)) total += k.length + v.length;
    s.quota = total + 10;
    expect(switchPlayer(s, "p1", { gen: readRoster(s)!.gen, now: NOW })).toEqual({ ok: false, reason: "storage" });
    expect(s.data).toEqual(before);
  });

  it("a switch the next start finds with B's game missing is undone", () => {
    const s = testStore({ ...fullGame("A") });
    const gameA = liveGame(s);
    addAndSwitch(s, 5);
    switchTo(s, "p1");
    // A stored roster that says "switching p1 to p2" with only A's copy kept.
    const bundles = readBundles(s);
    const roster = readRoster(s)!;
    s.setItem(PLAYER_SAVES_KEY, JSON.stringify({ p1: gatherBundle(s, NOW) }));
    s.setItem(PLAYERS_KEY, JSON.stringify({ ...roster, switching: { from: "p1", to: "p2" } }));
    expect(bundles.p2).toBeDefined();
    expect(recoverPlayers(s)).toBe("undone");
    expect(readRoster(s)!.active).toBe("p1");
    expect(liveGame(s)).toEqual(gameA);
  });
});

describe("tidying at the start", () => {
  it("drops a leftover copy of the player playing now and a bundle nobody owns", () => {
    const s = testStore({ ...fullGame("A") });
    addAndSwitch(s, 5);
    const roster = readRoster(s)!;
    const kept = readBundles(s);
    s.setItem(PLAYER_SAVES_KEY, JSON.stringify({ ...kept, [roster.active]: gatherBundle(s, NOW), p9: gatherBundle(s, NOW) }));
    expect(recoverPlayers(s)).toBe("tidied");
    expect(Object.keys(readBundles(s))).toEqual(["p1"]);
    expect(recoverPlayers(s)).toBe("none");
  });

  it("rebuilds a roster that does not read, keeping every game", () => {
    const s = testStore({ ...fullGame("A") });
    addAndSwitch(s, 5);
    const b = addAndSwitch(s, 6);
    const kept = readBundles(s);
    s.setItem(PLAYERS_KEY, "{not json");
    expect(recoverPlayers(s)).toBe("rebuilt");
    const r = readRoster(s)!;
    expect(r.players).toHaveLength(3);
    expect(r.players.map((p) => p.id)).toEqual(expect.arrayContaining(Object.keys(kept)));
    expect(new Set(r.players.map((p) => p.crest)).size).toBe(3);
    expect(Object.keys(kept)).not.toContain(b);
    expect(readBundles(s)).toEqual(kept);
  });

  it("checks a stored roster", () => {
    expect(sanitizeRoster(null)).toBeNull();
    expect(sanitizeRoster({ players: [] })).toBeNull();
    expect(sanitizeRoster({ players: [{ id: "p1", crest: 0 }], active: "p2" })).toBeNull();
    const r = sanitizeRoster({
      gen: 3,
      active: "p1",
      players: [
        { id: "p1", crest: 2 },
        { id: "p1", crest: 3 },
        { id: "x", crest: 4 },
        { id: "p4", crest: 2 },
        { id: "p5", crest: 99 },
      ],
      switching: { from: "p1", to: "p7" },
    });
    expect(r).toEqual({
      v: 1,
      gen: 3,
      active: "p1",
      next: 6,
      players: [
        { id: "p1", crest: 2 },
        { id: "p4", crest: 0 },
        { id: "p5", crest: 1 },
      ],
    });
  });
});

describe("removing a player", () => {
  it("removes another player, never the one playing", () => {
    const s = testStore({ ...fullGame("A") });
    const b = addAndSwitch(s, 5);
    const gen = readRoster(s)!.gen;
    expect(removePlayer(s, b, gen)).toEqual({ ok: false, reason: "playing" });
    expect(removePlayer(s, "p1", gen - 1)).toEqual({ ok: false, reason: "stale" });
    expect(removePlayer(s, "p1", gen)).toEqual({ ok: true, id: "p1" });
    expect(readRoster(s)!.players.map((p) => p.id)).toEqual([b]);
    expect(readBundles(s)).toEqual({});
    expect(s.data[PLAYER_SAVES_KEY]).toBeUndefined();
    expect(playerCount(s)).toBe(1);
  });

  it("a removal cut off after the roster leaves a bundle the next start drops", () => {
    const s = testStore({ ...fullGame("A") });
    const b = addAndSwitch(s, 5);
    s.dieAfter = 2; // the kept copy, then the roster
    removePlayer(s, "p1", readRoster(s)!.gen);
    s.dieAfter = Infinity;
    expect(Object.keys(readBundles(s))).toEqual(["p1"]);
    expect(recoverPlayers(s)).toBe("tidied");
    expect(readBundles(s)).toEqual({});
    expect(readRoster(s)!.active).toBe(b);
  });
});

describe("a player removed can be brought back", () => {
  /** A, then B, C (crests 5, 1) added; A playing. */
  function three(): { s: TestStore; b: string; c: string; gameC: PlayerBundle } {
    const s = testStore({ ...fullGame("A") });
    const b = addAndSwitch(s, 5);
    for (const [k, v] of Object.entries(fullGame("B"))) s.setItem(k, v);
    const c = addAndSwitch(s, 1);
    for (const [k, v] of Object.entries(fullGame("C"))) s.setItem(k, v);
    s.setItem("cr-clone-trophies", "1777");
    switchTo(s, "p1");
    return { s, b, c, gameC: readBundles(s)[c] };
  }

  it("keeps their game aside, and a grown-up brings it back whole", () => {
    const { s, c, gameC } = three();
    expect(removedPlayer(s)).toBeNull();
    expect(removePlayer(s, c, readRoster(s)!.gen, NOW)).toEqual({ ok: true, id: c });
    expect(readBundles(s)[c]).toBeUndefined();
    expect(removedPlayer(s)).toEqual({ crest: 1, at: NOW, bundle: gameC });
    const back = restoreRemoved(s, readRoster(s)!.gen);
    expect(back.ok).toBe(true);
    const id = back.ok ? back.id : "";
    expect(id).not.toBe(c); // a new id: never mixed with anything left of the old one
    expect(readRoster(s)!.players.map((p) => [p.id, p.crest])).toEqual([
      ["p1", 0],
      ["p2", 5],
      [id, 1],
    ]);
    expect(readBundles(s)[id]).toEqual(gameC);
    expect(s.data[REMOVED_KEY]).toBeUndefined();
    expect(removedPlayer(s)).toBeNull();
    // Their game plays again exactly as it was.
    switchTo(s, id);
    expect(s.data["cr-clone-trophies"]).toBe("1777");
  });

  it("keeps the last three removed, newest first; a fourth removal lets the oldest go", () => {
    const { s, b, c, gameC } = three();
    const gameB = readBundles(s)[b];
    removePlayer(s, b, readRoster(s)!.gen, NOW);
    removePlayer(s, c, readRoster(s)!.gen, NOW + 1);
    expect(removedPlayers(s).map((r) => [r.id, r.crest, r.at])).toEqual([
      [c, 1, NOW + 1],
      [b, 5, NOW],
    ]);
    expect(removedPlayer(s)?.bundle).toEqual(gameC);
    // Two more players come and go: the three newest stay, B (the oldest) goes.
    const d = addPlayer(s, 6, readRoster(s)!.gen, NOW);
    const e = addPlayer(s, 7, readRoster(s)!.gen, NOW);
    const ids = [d, e].map((r) => (r.ok ? r.id : ""));
    removePlayer(s, ids[0], readRoster(s)!.gen, NOW + 2);
    removePlayer(s, ids[1], readRoster(s)!.gen, NOW + 3);
    expect(removedPlayers(s).map((r) => r.id)).toEqual([ids[1], ids[0], c]);
    expect(KEPT_REMOVED).toBe(3);
    expect(removedPlayers(s).some((r) => r.bundle === gameB || r.id === b)).toBe(false);
    // An older build reads the newest at the top of the key, as it always did.
    const raw = JSON.parse(s.data[REMOVED_KEY]) as { v: number; id: string; crest: number; older: { id: string }[] };
    expect([raw.v, raw.id, raw.crest, raw.older.map((o) => o.id)]).toEqual([1, ids[1], 7, [ids[0], c]]);
  });

  it("any of the three comes back, whole, and the others stay kept", () => {
    const { s, b, c, gameC } = three();
    removePlayer(s, b, readRoster(s)!.gen, NOW);
    removePlayer(s, c, readRoster(s)!.gen, NOW + 1);
    // The older one first (C was removed last).
    const back = restoreRemoved(s, readRoster(s)!.gen, b);
    expect(back.ok).toBe(true);
    expect(removedPlayers(s).map((r) => r.id)).toEqual([c]);
    expect(restoreRemoved(s, readRoster(s)!.gen, b)).toEqual({ ok: false, reason: "missing" });
    const again = restoreRemoved(s, readRoster(s)!.gen);
    expect(again.ok).toBe(true);
    expect(readBundles(s)[again.ok ? again.id : ""]).toEqual(gameC);
    expect(removedPlayers(s)).toEqual([]);
    expect(s.data[REMOVED_KEY]).toBeUndefined();
    expect(readRoster(s)!.players.map((p) => p.crest)).toEqual([0, 5, 1]);
    expect(restoreRemoved(s, readRoster(s)!.gen)).toEqual({ ok: false, reason: "missing" });
  });

  it("reads what an older build kept (one removed player)", () => {
    const { s, c, gameC } = three();
    removePlayer(s, c, readRoster(s)!.gen, NOW);
    const raw = JSON.parse(s.data[REMOVED_KEY]) as Record<string, unknown>;
    expect(raw.older).toBeUndefined();
    // Exactly the shape builds before round 10 wrote.
    s.setItem(REMOVED_KEY, JSON.stringify({ v: 1, id: c, crest: 1, at: NOW, bundle: gameC }));
    expect(removedPlayers(s).map((r) => r.id)).toEqual([c]);
    expect(restoreRemoved(s, readRoster(s)!.gen).ok).toBe(true);
  });

  it("a full tablet keeps the newest removed and lets older ones go rather than refuse", () => {
    const { s, b, c } = three();
    removePlayer(s, b, readRoster(s)!.gen, NOW);
    const before = s.data[REMOVED_KEY].length;
    // Room for one more kept game, not for two.
    s.quota = Object.entries(s.data).reduce((n, [k, v]) => n + k.length + v.length, 0) + Math.round(before * 0.6);
    expect(removePlayer(s, c, readRoster(s)!.gen, NOW + 1).ok).toBe(true);
    expect(removedPlayers(s).map((r) => r.id)).toEqual([c]);
  });

  it("keeps their badge unless another player took it meanwhile", () => {
    const { s, c } = three();
    removePlayer(s, c, readRoster(s)!.gen, NOW);
    const d = addPlayer(s, 1, readRoster(s)!.gen, NOW);
    expect(d.ok).toBe(true);
    const back = restoreRemoved(s, readRoster(s)!.gen);
    const crests = readRoster(s)!.players.map((p) => p.crest);
    expect(new Set(crests).size).toBe(crests.length);
    expect(readRoster(s)!.players.find((p) => back.ok && p.id === back.id)?.crest).toBe(2);
  });

  it("not past four players, not from a tab that is out of date, not mid-switch", () => {
    const { s, c } = three();
    removePlayer(s, c, readRoster(s)!.gen, NOW);
    const gen = readRoster(s)!.gen;
    expect(restoreRemoved(s, gen - 1)).toEqual({ ok: false, reason: "stale" });
    expect(addPlayer(s, 6, gen, NOW).ok).toBe(true);
    expect(addPlayer(s, 7, gen, NOW).ok).toBe(true);
    expect(restoreRemoved(s, gen)).toEqual({ ok: false, reason: "full" });
    expect(removedPlayer(s)).not.toBeNull(); // still kept for later
  });

  it("no room to keep their game: nothing is removed", () => {
    const { s, c } = three();
    const before = { ...s.data };
    s.quota = Object.entries(s.data).reduce((n, [k, v]) => n + k.length + v.length, 0) + 10;
    expect(removePlayer(s, c, readRoster(s)!.gen, NOW)).toEqual({ ok: false, reason: "storage" });
    expect(s.data).toEqual(before);
  });

  it("a removal cut off before the roster changed offers nothing to bring back", () => {
    const { s, c } = three();
    s.dieAfter = 1; // only the kept copy
    removePlayer(s, c, readRoster(s)!.gen, NOW);
    s.dieAfter = Infinity;
    expect(readRoster(s)!.players.map((p) => p.id)).toContain(c);
    expect(removedPlayer(s)).toBeNull();
    expect(restoreRemoved(s, readRoster(s)!.gen)).toEqual({ ok: false, reason: "missing" });
  });
});

describe("save codes carry only the player who makes them", () => {
  it("a code holds the player playing now, and loading one changes only that player", async () => {
    const A = fullGame("A");
    const s = testStore({ ...A, "cr-clone-trophies": "900", [PREFS_KEY]: settings({ playerName: "Ali" }) });
    s.removeItem(SAVE_BACKUP_KEY);
    const codeA = await encodeSave(gatherSave(s, NOW));
    const b = addAndSwitch(s, 5);
    s.setItem("cr-clone-trophies", "40");
    const keptA = readBundles(s).p1;

    // B's code is B's game only.
    const dataB = gatherSave(s, NOW);
    expect(dataB.keys["cr-clone-trophies"]).toBe("40");
    expect(Object.keys(dataB.keys).every(isProgressKey)).toBe(true);
    expect(JSON.stringify(dataB)).not.toContain("player-saves");

    // A's code loaded while B plays: B's game changes, A's waits untouched.
    const res = await decodeSave(codeA);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(applySave(s, res.data, NOW).ok).toBe(true);
    expect(s.data["cr-clone-trophies"]).toBe("900");
    expect(readBundles(s).p1).toEqual(keptA);
    expect(readRoster(s)!.active).toBe(b);
    // B's Undo copy is B's, and goes with B.
    expect(readBackupSlot(s)?.data.keys["cr-clone-trophies"]).toBe("40");
    switchTo(s, "p1");
    expect(readBackupSlot(s)).toBeNull(); // A never loaded anything
    expect(s.data["cr-clone-trophies"]).toBe("900");
    switchTo(s, b);
    expect(readBackupSlot(s)?.kind).toBe("load");
    expect(undoLastLoad(s, NOW).ok).toBe(true);
    expect(s.data["cr-clone-trophies"]).toBe("40");
    expect(readBundles(s).p1.keys["cr-clone-trophies"]).toBe("900");
  });

  it("an old code loaded into the second player is converted into gifts there only", async () => {
    // The first player: save B, converted on its own start long ago.
    const first = await decodeSave(SAVE_B.code);
    if (!first.ok) throw new Error(first.reason);
    const s = testStore();
    applySave(s, first.data, SAVE_B.made);
    convertOldSave(s, SAVE_B.made);
    const goldA = loadProfile(s).gold;
    const giftsA = loadGifts(s).shelf.length;
    const b = addAndSwitch(s, 5);
    const res = await decodeSave(SAVE_A.code);
    if (!res.ok) throw new Error(res.reason);
    applySave(s, res.data, NOW);
    convertOldSave(s, NOW); // the next start
    expect(readRoster(s)!.active).toBe(b);
    expect(loadGifts(s).shelf.length).toBeGreaterThan(0);
    expect(s.data["cr-clone-gems"]).toBeUndefined();
    const keptA = readBundles(s).p1;
    expect(keptA.keys["cr-clone-gold"]).toBe(String(goldA));
    switchTo(s, "p1");
    convertOldSave(s, NOW);
    expect(loadProfile(s).gold).toBe(goldA);
    expect(loadGifts(s).shelf.length).toBe(giftsA);
    // And the second player's gifts are still theirs when they come back.
    const giftsB = readBundles(s)[b].keys["cr-clone-gifts"];
    switchTo(s, b);
    expect(s.data["cr-clone-gifts"]).toBe(giftsB);
  });
});

describe("the Eid crest lands on the player who plays at Eid", () => {
  it("is given to the player playing, and each player gets their own", () => {
    const s = testStore({ ...fullGame("A") });
    s.removeItem("cr-clone-keepsakes");
    const b = addAndSwitch(s, 5);
    const eid = { day: "eid" as const, id: "eid-fitr-2027" };
    expect(giveEidCrest(eid as never, true, s)).toBe(true);
    expect(loadKeepsakes(s)[EID_CREST]).toBe("eid-fitr-2027");
    expect(readBundles(s).p1.keys["cr-clone-keepsakes"]).toBeUndefined();
    switchTo(s, "p1");
    expect(loadKeepsakes(s)[EID_CREST]).toBeUndefined();
    expect(giveEidCrest(eid as never, true, s)).toBe(true);
    switchTo(s, b);
    expect(loadKeepsakes(s)[EID_CREST]).toBe("eid-fitr-2027");
  });
});

describe("other tabs and older builds", () => {
  it("the Undo copy is written last, then touched, so an older build's open tab reloads into the new player", () => {
    const s = testStore({ ...fullGame("A") });
    addAndSwitch(s, 5);
    s.log.length = 0;
    switchTo(s, "p1");
    const keys = s.log.map((w) => w.key);
    const lastLive = Math.max(...keys.map((k, i) => (isProgressKey(k) || k === PREFS_KEY ? i : -1)));
    const backupWrites = keys.map((k, i) => (k === BACKUP_KEY ? i : -1)).filter((i) => i >= 0);
    expect(backupWrites.length).toBeGreaterThanOrEqual(2);
    expect(Math.min(...backupWrites)).toBeGreaterThan(lastLive);
    expect(s.data[BACKUP_KEY]).toBe(valueFor(BACKUP_KEY, "A"));
  });

  it("a tab under an older switch count adds, switches and removes nobody", () => {
    const s = testStore({ ...fullGame("A") });
    const b = addAndSwitch(s, 5);
    const old = readRoster(s)!.gen - 1;
    const before = { ...s.data };
    expect(switchPlayer(s, "p1", { gen: old, now: NOW })).toEqual({ ok: false, reason: "stale" });
    expect(addPlayer(s, 6, old, NOW)).toEqual({ ok: false, reason: "stale" });
    expect(removePlayer(s, "p1", old)).toEqual({ ok: false, reason: "stale" });
    expect(s.data).toEqual(before);
    expect(readRoster(s)!.active).toBe(b);
  });

  it("each switch counts one more, and the switching tab hears it before the keys change", () => {
    const s = testStore({ ...fullGame("A") });
    addAndSwitch(s, 5);
    const gen = readRoster(s)!.gen;
    let heard = -1;
    let trophiesThen: string | undefined;
    switchPlayer(s, "p1", {
      gen,
      now: NOW,
      onGen: (g) => {
        heard = g;
        trophiesThen = s.data["cr-clone-trophies"];
      },
    });
    expect(heard).toBe(gen + 1);
    expect(readRoster(s)!.gen).toBe(gen + 1);
    expect(trophiesThen).toBeUndefined(); // the new player's (empty) game was still in the keys
  });
});
