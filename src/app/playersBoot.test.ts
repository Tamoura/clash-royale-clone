/**
 * The start of every load (S61): the players boot runs before anything
 * reads the game, and a tab that another tab's switch left behind refuses
 * to write any player's keys.
 */
import ts from "typescript";
import { describe, expect, it } from "vitest";
import { addPlayer, readRoster, switchPlayer } from "../meta/players";
import { fullGame, testStore, type TestStore } from "../meta/players.testkit";
import { genReader, installWriteGuard, playerKey, type GuardTarget } from "./playersBoot";
import { PLAYERS_KEY } from "../meta/players";
import { PREFS_KEY } from "../ui/prefs";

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
