/**
 * A quiet one-time NEW mark on three Trail tiles (round 10): the Adventure
 * Trail, Family turns and Watch again. The mark shows until the child first
 * opens that screen (from the tile or any other door), then never again.
 *
 * Each player keeps their own record ("cr-clone-tiles-seen", a device key
 * that is each player's own, like the other one-time notices: never in a
 * save code). It only ever says "not visited yet": nothing waits on it,
 * nothing counts, and the mark never moves or blinks.
 *
 * A player who already played an Adventure battle before this record
 * existed has visited the Adventure: no mark there (`visited`).
 */
import { defaultKV, readJson, writeJson, type KV } from "./kv";

export const TILES_SEEN_KEY = "cr-clone-tiles-seen";

/** The tiles that carry the mark. */
export const NEW_TILES = ["adventure", "family", "watch"] as const;
export type NewTile = (typeof NEW_TILES)[number];

const isTile = (v: unknown): v is NewTile => typeof v === "string" && (NEW_TILES as readonly string[]).includes(v);

/** The tiles this player has opened (never throws; a broken record reads as none). */
export function tilesSeen(kv: KV | null = defaultKV()): NewTile[] {
  const raw = readJson<unknown>(TILES_SEEN_KEY, [], kv);
  return Array.isArray(raw) ? [...new Set(raw.filter(isTile))] : [];
}

/**
 * True while `tile` shows its NEW mark: not opened yet, and nothing says it
 * was used before the record began (`visited`, e.g. a trail battle played).
 */
export function tileIsNew(tile: NewTile, visited = false, kv: KV | null = defaultKV()): boolean {
  return !visited && !tilesSeen(kv).includes(tile);
}

/** The child opened `tile`'s screen: its mark goes for good (a blocked store just shows it again next time). */
export function markTileSeen(tile: NewTile, kv: KV | null = defaultKV()): void {
  const seen = tilesSeen(kv);
  if (seen.includes(tile)) return;
  writeJson(TILES_SEEN_KEY, [...seen, tile], kv);
}
