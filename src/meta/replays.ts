/**
 * The replay store (S43): the last few solo battles a player can watch
 * again, on this tablet.
 *
 * - Each player's own (a progress key: meta/players.ts keeps one per
 *   player, and it goes into the player's save code like the rest of
 *   their game).
 * - A small, fixed amount of space: the newest KEEP battles, and at most
 *   MAX_CHARS of text in all (a 3-minute battle is about 3-6 KB). A tape
 *   too big on its own (a Sandbox storm of plays) is not kept.
 * - Versioned: every tape carries its format and the battle rules it was
 *   played under. A tape from other rules is kept and labelled "older
 *   version" (match/tape.ts tapeAge), never played wrong and never thrown
 *   away for its age; only a newer battle pushes it out.
 * - Nothing here leaves the tablet, apart from the save code the child
 *   copies themselves.
 */
import { tapeAge, type Tape, type TapeAge } from "../match/tape";

export const REPLAYS_KEY = "cr-clone-replays";

/** How many battles are kept. */
export const KEEP = 5;
/** The whole store's size cap, in characters (well under a save code's per-key cap). */
export const MAX_CHARS = 48_000;
/** One tape bigger than this is not kept (a Sandbox storm). */
export const TAPE_MAX_CHARS = 16_000;

export interface SavedTape {
  /** Its number on this player's list (never reused). */
  id: number;
  tape: Tape;
}

interface Store {
  v: 1;
  next: number;
  list: SavedTape[];
}

type Storage = Pick<globalThis.Storage, "getItem" | "setItem">;

function defaultStorage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

function empty(): Store {
  return { v: 1, next: 1, list: [] };
}

/** A stored entry that is shaped like a tape (its contents are checked when played). */
function looksLikeTape(t: unknown): t is Tape {
  if (!t || typeof t !== "object") return false;
  const o = t as Record<string, unknown>;
  return (
    typeof o.v === "number" &&
    typeof o.kind === "string" &&
    Array.isArray(o.moves) &&
    !!o.setup &&
    typeof o.setup === "object" &&
    !!o.end &&
    typeof o.end === "object"
  );
}

function read(storage: Storage | null): Store {
  if (!storage) return empty();
  let raw: string | null = null;
  try {
    raw = storage.getItem(REPLAYS_KEY);
  } catch {
    return empty();
  }
  if (!raw) return empty();
  try {
    const o = JSON.parse(raw) as Partial<Store>;
    if (!o || typeof o !== "object" || !Array.isArray(o.list)) return empty();
    const list = o.list.filter(
      (e): e is SavedTape => !!e && typeof e === "object" && typeof e.id === "number" && looksLikeTape(e.tape),
    );
    const top = list.reduce((m, e) => Math.max(m, e.id), 0);
    const next = typeof o.next === "number" && o.next > top ? o.next : top + 1;
    return { v: 1, next, list: list.slice(0, KEEP) };
  } catch {
    return empty();
  }
}

/** The kept battles, newest first. */
export function savedTapes(storage: Storage | null = defaultStorage()): SavedTape[] {
  return read(storage).list;
}

/** One kept battle by its number, or null. */
export function savedTape(id: number, storage: Storage | null = defaultStorage()): SavedTape | null {
  return read(storage).list.find((e) => e.id === id) ?? null;
}

/** The list a new tape makes: it first, then the older ones while they fit. */
export function withTape(list: readonly SavedTape[], entry: SavedTape): SavedTape[] {
  const out: SavedTape[] = [entry];
  let size = JSON.stringify(entry).length;
  for (const e of list) {
    if (out.length >= KEEP) break;
    const n = JSON.stringify(e).length;
    if (size + n > MAX_CHARS) break;
    out.push(e);
    size += n;
  }
  return out;
}

/** Keep `tape` as the newest battle. Returns its number, or null when it was not kept (too big, or no storage). */
export function keepTape(tape: Tape, storage: Storage | null = defaultStorage()): number | null {
  if (!storage) return null;
  if (JSON.stringify(tape).length > TAPE_MAX_CHARS) return null;
  const store = read(storage);
  const entry: SavedTape = { id: store.next, tape };
  const next: Store = { v: 1, next: store.next + 1, list: withTape(store.list, entry) };
  try {
    storage.setItem(REPLAYS_KEY, JSON.stringify(next));
    return entry.id;
  } catch {
    return null; // storage full or blocked: the battle simply is not kept
  }
}

/** Whether a kept battle plays exactly in this build ("older": labelled, not played). */
export function savedAge(e: SavedTape): TapeAge {
  return tapeAge(e.tape);
}
