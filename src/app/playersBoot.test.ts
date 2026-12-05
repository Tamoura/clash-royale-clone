/**
 * The start of every load (S61): the players boot runs before anything
 * reads the game, and a tab that another tab's switch left behind refuses
 * to write any player's keys.
 */
import ts from "typescript";
import { afterEach, describe, expect, it, vi } from "vitest";
import { addPlayer, readRoster, switchPlayer } from "../meta/players";
import { fullGame, testStore, type TestStore } from "../meta/players.testkit";
import { genReader, installWriteGuard, playerKey, type GuardTarget } from "./playersBoot";
import { PLAYERS_KEY } from "../meta/players";
import { PREFS_KEY } from "../ui/prefs";
import { PLAY_CLOCK_KEY, PlayClock } from "./playClock";

const SRC = decodeURIComponent(new URL("../", import.meta.url).pathname);
const NOW = Date.parse("2026-12-04T10:00:00Z");

/** The relative imports of one source file, as src paths ("meta/players"). */
function importsOf(path: string): string[] {
  const code = ts.sys.readFile(`${SRC}${path}.ts`) ?? "";
  const sf = ts.createSourceFile(path, code, ts.ScriptTarget.ES2022, true);
  const out: string[] = [];
  for (const st of sf.statements) {
    if (!ts.isImportDeclaration(st) && !ts.isExportDeclaration(st)) continue;
    if (ts.isImportDeclaration(st) && st.importClause?.isTypeOnly) continue;
    const spec = st.moduleSpecifier;
    if (!spec || !ts.isStringLiteral(spec) || !spec.text.startsWith(".")) continue;
    const parts = path.split("/").slice(0, -1);
    for (const seg of spec.text.split("/")) {
      if (seg === "..") parts.pop();
      else if (seg !== ".") parts.push(seg);
    }
    out.push(parts.join("/"));
  }
  return out;
}

/** Every module `path` loads, itself included. */
function graph(path: string, seen = new Set<string>()): Set<string> {
  if (seen.has(path)) return seen;
  seen.add(path);
  for (const p of importsOf(path)) graph(p, seen);
  return seen;
}

describe("runs before anything reads the game", () => {
  it("is main.ts's second import, right after the error traps", () => {
    const main = ts.sys.readFile(`${SRC}main.ts`) ?? "";
    const imports = main.split("\n").filter((l) => l.startsWith("import "));
    expect(imports[0]).toBe('import "./app/errorTraps";');
    expect(imports[1]).toBe('import "./app/playersBoot";');
  });

  it("neither it nor the error traps load a module that reads stored keys when it loads", () => {
    const early = new Set([...graph("app/errorTraps"), ...graph("app/playersBoot")]);
    // render3d/theme.ts reads the edition as it loads; meta/progress.ts and the
    // other loaders read the game. None may come before the boot has run.
    expect([...early].sort()).toEqual(
      [
        "app/buildInfo",
        "app/errorTraps",
        "app/playersBoot",
        "app/problemLog",
        "meta/editionKey",
        "meta/players",
        "meta/saveKeys",
        "net/nicknames",
        "ui/prefs",
      ].sort(),
    );
  });
});

/** A page's storage as the guard sees it: the store and a target whose methods write to it. */
function page(store: TestStore): { target: GuardTarget & { call(k: string, v?: string): void }; other: object } {
  const target = {
    setItem(this: unknown, k: string, v: string) {
      if (this === store) store.setItem(k, v);
    },
    removeItem(this: unknown, k: string) {
      if (this === store) store.removeItem(k);
    },
    call(k: string, v?: string) {
      if (v === undefined) target.removeItem.call(store, k);
      else target.setItem.call(store, k, v);
    },
  };
  return { target, other: {} };
}

describe("a tab left behind by another tab's switch", () => {
  it("knows which keys are a player's", () => {
    expect(playerKey("cr-clone-trophies")).toBe(true);
    expect(playerKey("cr-clone-save-backup")).toBe(true);
    expect(playerKey(PREFS_KEY)).toBe(true);
    expect(playerKey("cr-clone-gfx-memory")).toBe(false);
    expect(playerKey("cr-clone-left-match")).toBe(false);
    expect(playerKey(PLAYERS_KEY)).toBe(false);
  });

  it("refuses to write a player's keys, and lets the tablet's own keys through", () => {
    const store = testStore();
    const { target } = page(store);
    let stale = false;
    const refused: string[] = [];
    const undo = installWriteGuard(target, { isGuarded: (s) => s === store, stale: () => stale, refused: (k) => refused.push(k) });
    target.call("cr-clone-trophies", "10");
    expect(store.data["cr-clone-trophies"]).toBe("10");
    stale = true;
    target.call("cr-clone-trophies", "99");
    target.call("cr-clone-gold");
    target.call(PREFS_KEY, "{}");
    target.call("cr-clone-gfx-memory", "{}");
    expect(store.data["cr-clone-trophies"]).toBe("10");
    expect(store.data[PREFS_KEY]).toBeUndefined();
    expect(store.data["cr-clone-gfx-memory"]).toBe("{}");
    expect(refused).toEqual(["cr-clone-trophies", "cr-clone-gold", PREFS_KEY]);
    // Another storage (sessionStorage) is never checked.
    const session = testStore();
    target.setItem.call(session, "cr-clone-trophies", "1");
    undo();
    target.call("cr-clone-trophies", "99");
    expect(store.data["cr-clone-trophies"]).toBe("99");
  });

  it("two tabs: after one switches, the other's battle reward never lands in the new player's game", () => {
    const store = testStore({ ...fullGame("A"), "cr-clone-gold": "500" });
    // Tab 1 and tab 2 both start with player A (one player: count 0).
    const read = (): string | null => store.getItem(PLAYERS_KEY);
    const tab2Gen = genReader(read)();
    const { target } = page(store);
    let reloads = 0;
    installWriteGuard(target, {
      isGuarded: (s) => s === store,
      stale: () => genReader(read)() !== tab2Gen,
      refused: () => (reloads += 1),
    });
    // Tab 1 adds B: still A playing, tab 2 may go on writing A's game.
    const added = addPlayer(store, 4, 0, NOW);
    expect(added.ok).toBe(true);
    target.call("cr-clone-gold", "520");
    expect(store.data["cr-clone-gold"]).toBe("520");
    expect(reloads).toBe(0);
    // Tab 1 switches to B.
    expect(switchPlayer(store, added.ok ? added.id : "", { gen: 0, now: NOW }).ok).toBe(true);
    expect(store.data["cr-clone-gold"]).toBeUndefined(); // B is new
    // Tab 2 settles A's battle: refused, so B's game stays B's.
    target.call("cr-clone-gold", "570");
    target.call("cr-clone-trophies", "1230");
    expect(store.data["cr-clone-gold"]).toBeUndefined();
    expect(store.data["cr-clone-trophies"]).toBeUndefined();
    expect(reloads).toBe(2);
    // A's game kept the gold it had when it was put aside.
    expect(JSON.parse(store.data["cr-clone-player-saves"]).p1.keys["cr-clone-gold"]).toBe("520");
    expect(readRoster(store)!.gen).toBe(1);
  });

  it("reads the switch count once per stored text", () => {
    let reads = 0;
    let raw: string | null = null;
    const gen = genReader(() => {
      reads += 1;
      return raw;
    });
    expect(gen()).toBe(0);
    raw = JSON.stringify({ v: 1, gen: 4, active: "p1", next: 3, players: [{ id: "p1", crest: 0 }] });
    expect(gen()).toBe(4);
    expect(gen()).toBe(4);
    expect(reads).toBe(3);
  });
});

/** A page's own localStorage, as the boot sees it: a Storage class whose prototype the guard wraps. */
function pageStorage(seed: Record<string, string>): { data: Record<string, string>; Storage: new () => object; ls: object } {
  const data: Record<string, string> = { ...seed };
  class FakeStorage {
    getItem(k: string): string | null {
      return k in data ? data[k] : null;
    }
    setItem(k: string, v: string): void {
      data[k] = String(v);
    }
    removeItem(k: string): void {
      delete data[k];
    }
    get length(): number {
      return Object.keys(data).length;
    }
    key(i: number): string | null {
      return Object.keys(data)[i] ?? null;
    }
  }
  return { data, Storage: FakeStorage, ls: new FakeStorage() };
}

describe("a tab whose own switch went through, on its way out", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it("writes no player's keys until the reload: the play clock's last tick never lands in the next player's game", async () => {
    // A plays with 35 minutes counted; B is a brand-new player (no play counted yet).
    const seed = testStore({ ...fullGame("A"), [PLAY_CLOCK_KEY]: JSON.stringify({ v: 1, ms: 2_100_000, at: NOW }) });
    const added = addPlayer(seed, 4, 0, NOW);
    expect(added.ok).toBe(true);
    const page = pageStorage(seed.data);
    vi.resetModules();
    vi.stubGlobal("Storage", page.Storage);
    vi.stubGlobal("localStorage", page.ls);
    const boot = await import("./playersBoot");
    boot.resetLeavingForTests();
    const reloads: string[] = [];
    boot.setStaleHandler((k) => reloads.push(k));
    const ls = page.ls as Storage;
    // A's clock, as this page holds it in memory.
    let now = NOW;
    const clock = new PlayClock({ now: () => now, store: ls });
    clock.step(true);
    now += 5_000;
    clock.step(true);
    // The page switches to B (what Who is playing? and Me > Switch player do), then marks itself leaving.
    const res = switchPlayer(ls, added.ok ? added.id : "", { gen: boot.myGen(), now, onGen: boot.setMyGen });
    expect(res.ok).toBe(true);
    const bLive = page.data[PLAY_CLOCK_KEY];
    expect(bLive).toBeUndefined();
    boot.markLeaving();
    expect(boot.tabIsLeaving()).toBe(true);
    // The page is hidden as it reloads, and the 15 s tick fires: A's count must not reach B's key.
    now += 26;
    clock.step(false);
    now += 15_000;
    clock.step(true);
    ls.setItem(PREFS_KEY, "{}");
    expect(page.data[PLAY_CLOCK_KEY]).toBe(bLive);
    expect(page.data[PREFS_KEY]).toBeUndefined();
    // The tablet's own keys still go through, and no second reload is asked for.
    ls.setItem("cr-clone-gfx-memory", "{}");
    expect(page.data["cr-clone-gfx-memory"]).toBe("{}");
    expect(reloads).toEqual([]);
    // A's game kept the count it had when it was put aside.
    expect(JSON.parse(JSON.parse(page.data["cr-clone-player-saves"]).p1.dev[PLAY_CLOCK_KEY]).ms).toBeGreaterThanOrEqual(2_100_000);
  });

  it("a tab that has not switched writes as before", async () => {
    const page = pageStorage({ ...fullGame("A") });
    vi.resetModules();
    vi.stubGlobal("Storage", page.Storage);
    vi.stubGlobal("localStorage", page.ls);
    const boot = await import("./playersBoot");
    boot.resetLeavingForTests();
    (page.ls as Storage).setItem(PLAY_CLOCK_KEY, "x");
    expect(page.data[PLAY_CLOCK_KEY]).toBe("x");
    expect(boot.tabIsLeaving()).toBe(false);
  });
});
