/**
 * Two open tabs (or windows) of the game on one tablet share one storage,
 * but each keeps its own copy of the profile in memory. Without care, the
 * tab that saves last writes its copy over what the other tab earned: a
 * gift opened in tab A (its gold, its new card, its shards) would be gone
 * once tab B collects a quest, and the gift has already left the shelf.
 *
 * So every profile save goes through a ProfileSync. It remembers what the
 * storage held after this tab's last save (`base`). If the storage still
 * holds that, the save is written as it is (one tab: nothing changes). If
 * another tab saved in between, this tab's changes since `base` are put on
 * top of what is stored now instead:
 *
 * - gold, trophies and shards: what is stored, plus this tab's change
 *   (never below 0);
 * - cards owned: every card either side has (a card is never taken away);
 * - card levels: what is stored, plus the levels this tab added;
 * - the deck: this tab's, if it changed it here, otherwise the stored one.
 *
 * Pure apart from the storage it is given; main.ts makes the one the app
 * uses (persistProfile).
 */
import type { CardLevels } from "../game/battle";
import type { CardId } from "../game/cards";
import type { ShardMap } from "./collection";
import { MAX_CARD_LEVEL } from "./economy";
import { STORAGE_KEYS, loadProfile, saveProfile, type MetaStorage, type PlayerProfile } from "./progress";

function sameList(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((x, i) => x === b[i]);
}

function sameMap(a: Record<string, number | undefined>, b: Record<string, number | undefined>): boolean {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) if ((a[k] ?? 0) !== (b[k] ?? 0)) return false;
  return true;
}

/** The same profile, field by field. */
export function sameProfile(a: PlayerProfile, b: PlayerProfile): boolean {
  return (
    a.gold === b.gold &&
    a.trophies === b.trophies &&
    sameList(a.owned, b.owned) &&
    sameList(a.deck, b.deck) &&
    sameMap(a.shards, b.shards) &&
    sameMap(a.levels, b.levels)
  );
}

/**
 * Put this tab's changes since `base` (`mine`) on top of what another tab
 * stored since (`stored`). See the file comment for each field.
 */
export function mergeProfile(base: PlayerProfile, mine: PlayerProfile, stored: PlayerProfile): PlayerProfile {
  const gold = Math.max(0, stored.gold + (mine.gold - base.gold));
  const trophies = Math.max(0, stored.trophies + (mine.trophies - base.trophies));
  const have = new Set<CardId>(stored.owned);
  const owned: CardId[] = [...stored.owned, ...mine.owned.filter((id) => !have.has(id))];

  const shards: ShardMap = {};
  for (const id of new Set([...Object.keys(stored.shards), ...Object.keys(mine.shards), ...Object.keys(base.shards)]) as Set<CardId>) {
    const n = (stored.shards[id] ?? 0) + (mine.shards[id] ?? 0) - (base.shards[id] ?? 0);
    if (n > 0) shards[id] = Math.floor(n);
  }

  const levels: CardLevels = {};
  for (const id of new Set([...Object.keys(stored.levels), ...Object.keys(mine.levels)]) as Set<CardId>) {
    const added = Math.max(0, (mine.levels[id] ?? 1) - (base.levels[id] ?? 1));
    levels[id] = Math.min(MAX_CARD_LEVEL, (stored.levels[id] ?? 1) + added);
  }

  const deck = sameList(mine.deck, base.deck) ? [...stored.deck] : [...mine.deck];
  return { ...mine, gold, trophies, owned, shards, levels, deck };
}

export interface ProfileSync {
  /**
   * Save `mine`. Returns what was written: `mine` itself when no other tab
   * saved since this tab's last save, otherwise the merged profile (the
   * caller keeps that in memory from now on).
   */
  write(mine: PlayerProfile): PlayerProfile;
}

/** What the storage holds now, read without writing anything (null before the profile migration ran). */
function readStored(storage: MetaStorage): PlayerProfile | null {
  try {
    if (storage.getItem(STORAGE_KEYS.migrated) !== "1") return null; // loadProfile would write its fresh start
    return loadProfile(storage);
  } catch {
    return null;
  }
}

/** A ProfileSync over `storage`, starting from what it holds now. */
export function profileSync(storage: MetaStorage): ProfileSync {
  let base = readStored(storage);
  return {
    write(mine: PlayerProfile): PlayerProfile {
      const stored = readStored(storage);
      const out = base && stored && !sameProfile(stored, base) ? mergeProfile(base, mine, stored) : mine;
      saveProfile(storage, out);
      base = readStored(storage);
      return out;
    },
  };
}
