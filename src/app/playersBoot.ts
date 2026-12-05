/**
 * Players on one tablet (S61), the part that runs before the game reads
 * anything. main.ts imports it right after the error traps, so it runs
 * before any module reads a stored key (the edition, the champion, the
 * profile): app/errorTraps.ts pulls in nothing that reads the game.
 *
 * - A switch that a closed tab cut off half way is finished, or undone
 *   (meta/players.ts recoverPlayers), so every loader after this reads one
 *   player's whole game.
 * - The switch count this tab starts under is noted. When another tab
 *   switches player, this tab is out of date: from that moment it refuses
 *   to write any player's keys (progress, the per-player device keys, the
 *   settings blob, which holds the per-player fields) and reloads, so one
 *   child's game is never written into another's. The check is made on
 *   every such write, not when the other tab's storage event arrives,
 *   because a tab can be in the middle of saving a battle when it happens.
 * - A tab whose own switch (or add) has put another player's game in
 *   place is on its way out: it reloads, and until the page goes it
 *   writes no player's keys either. A last save on the way out (the play
 *   clock's tick, the page being hidden) would otherwise land in the
 *   next player's game.
 *
 * Imports only modules that read nothing at load (players.ts, saveKeys.ts,
 * ui/prefs.ts); a test keeps it so.
 */
import { PLAYERS_KEY, recoverPlayers, rosterGen, type PlayerStore, type Recovery } from "../meta/players";
import { PER_PLAYER_DEVICE_KEYS, isProgressKey } from "../meta/saveKeys";
import { PREFS_KEY } from "../ui/prefs";

/** The keys that hold a player's game: refused from a tab that is out of date. */
const PER_PLAYER = new Set<string>([...PER_PLAYER_DEVICE_KEYS, PREFS_KEY]);
export function playerKey(key: string): boolean {
  return isProgressKey(key) || PER_PLAYER.has(key);
}

/** The storage methods the guard wraps (Storage.prototype in the page). */
export interface GuardTarget {
  setItem(this: unknown, key: string, value: string): void;
  removeItem(this: unknown, key: string): void;
}

export interface GuardDeps {
  /** The object whose writes are checked (the page's localStorage; sessionStorage is never checked). */
  isGuarded(storage: unknown): boolean;
  /** True when this tab is out of date (another tab switched player). */
  stale(): boolean;
  /** A write was refused (once is enough to act on; it may be called again). */
  refused(key: string): void;
}

/**
 * Wrap setItem and removeItem on `target` so that, while `stale()`, writes
 * of a player's keys to the guarded storage are refused (nothing written).
 * Returns the undo (tests).
 */
export function installWriteGuard(target: GuardTarget, deps: GuardDeps): () => void {
  const set = target.setItem;
  const remove = target.removeItem;
  const blocked = (self: unknown, key: unknown): boolean => {
    try {
      if (!deps.isGuarded(self) || !playerKey(String(key)) || !deps.stale()) return false;
    } catch {
      return false;
    }
    try {
      deps.refused(String(key));
    } catch {
      // the refusal stands even if the reload could not be scheduled
    }
    return true;
  };
  target.setItem = function (this: unknown, key: string, value: string): void {
    if (blocked(this, key)) return;
    set.call(this, key, value);
  };
  target.removeItem = function (this: unknown, key: string): void {
    if (blocked(this, key)) return;
    remove.call(this, key);
  };
  return () => {
    target.setItem = set;
    target.removeItem = remove;
  };
}

/** The roster's switch count, read through a cache keyed on the stored text (every guarded write asks). */
export function genReader(read: () => string | null): () => number {
  let lastRaw: string | null | undefined;
  let lastGen = 0;
  return () => {
    const raw = read();
    if (raw === lastRaw) return lastGen;
    lastRaw = raw;
    lastGen = raw === null ? 0 : rosterGen({ getItem: () => raw, setItem: () => undefined, removeItem: () => undefined });
    return lastGen;
  };
}

// ---- This page ---------------------------------------------------------------------------

let tabGen = 0;
let recovery: Recovery = "none";
let currentGen: () => number = () => tabGen;
let onStale: (key: string) => void = () => {
  try {
    location.reload();
  } catch {
    // no page (tests)
  }
};
let staleSeen = false;
let leaving = false;

/** The switch count this tab runs under. */
export function myGen(): number {
  return tabGen;
}

/** This tab's own switch moved the count on (meta/players.ts switchPlayer onGen). */
export function setMyGen(gen: number): void {
  tabGen = gen;
}

/**
 * This tab's own switch or add went through and the page is reloading:
 * from now on it writes no player's keys (they hold the next player's game
 * now). The reload is already under way, so nothing else is done.
 */
export function markLeaving(): void {
  leaving = true;
}

/** True once this tab's own switch went through (markLeaving). */
export function tabIsLeaving(): boolean {
  return leaving;
}

/** Tests only: a fresh tab again. */
export function resetLeavingForTests(): void {
  leaving = false;
}

/** True when another tab switched player since this tab started. */
export function tabIsStale(): boolean {
  return currentGen() !== tabGen;
}

/** What the start did with a cut-off switch ("none" most of the time). */
export function bootRecovery(): Recovery {
  return recovery;
}

/** What a stale tab does when it first tries to write (keepSafeWire.ts sets it: the same reload as for another tab's save load). */
export function setStaleHandler(fn: (key: string) => void): void {
  onStale = fn;
}

function pageStore(): (PlayerStore & Storage) | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

(function boot(): void {
  const store = pageStore();
  if (!store) return;
  recovery = recoverPlayers(store);
  const read = (): string | null => {
    try {
      return store.getItem(PLAYERS_KEY);
    } catch {
      return null;
    }
  };
  currentGen = genReader(read);
  tabGen = currentGen();
  if (typeof Storage === "undefined") return;
  installWriteGuard(Storage.prototype as unknown as GuardTarget, {
    isGuarded: (s) => s === store,
    stale: () => leaving || tabIsStale(),
    refused: (key) => {
      if (leaving || staleSeen) return; // on its way out already: no second reload
      staleSeen = true;
      onStale(key);
    },
  });
})();
