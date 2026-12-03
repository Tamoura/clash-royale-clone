/**
 * Persisted player profile: trophies, gold, owned cards, shards, levels and
 * the deck. Migrates legacy trophy/level keys. Gifts (what a win pays) live
 * in gifts.ts; the old gems and chest slots are read once by giftConvert.ts.
 */
import type { CardLevels } from "../game/battle";
import { DEFAULT_DECK, DECK, type CardId } from "../game/cards";
import {
  clampDeckToOwned,
  isOwnedDeck,
  ownedSet,
  starterOwned,
  type ShardMap,
} from "./collection";
import {
  MATCH_GOLD,
  MATCH_TROPHIES,
  MAX_CARD_LEVEL,
  MIGRATION_GOLD_BONUS,
  START_GOLD,
  canAfford,
  earnGold,
  spendGold,
  trophyLossAt,
  upgradeCost,
} from "./economy";
import { getCard } from "../game/cards";
import { mirrorActiveDeck } from "./decks";
import { claimable as roadClaimable } from "./road";
import { claimableTiers, type PassState } from "./pass";
import { ACHIEVEMENTS, isEarned, type AchievementState } from "./achievements";
import { isComplete, type QuestState } from "./quests";

export const STORAGE_KEYS = {
  trophies: "cr-clone-trophies",
  levels: "cr-clone-levels",
  gold: "cr-clone-gold",
  owned: "cr-clone-owned",
  shards: "cr-clone-shards",
  deck: "cr-clone-deck",
  migrated: "cr-clone-meta-v1",
} as const;

export interface MetaStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface PlayerProfile {
  trophies: number;
  gold: number;
  owned: CardId[];
  shards: ShardMap;
  levels: CardLevels;
  /** Deck clamped to owned cards (may be < 8 only mid-edit). */
  deck: CardId[];
}

export interface MatchRewardSummary {
  trophiesDelta: number;
  goldDelta: number;
  /** Legacy-style level-up notes removed; upgrades are collection-only. */
  rewardLine: string;
}

function parseJson<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function sanitizeOwned(raw: unknown): CardId[] {
  if (!Array.isArray(raw)) return starterOwned();
  const known = new Set<string>(DECK);
  const out: CardId[] = [];
  const seen = new Set<CardId>();
  for (const id of raw) {
    if (typeof id !== "string" || !known.has(id) || seen.has(id as CardId)) continue;
    out.push(id as CardId);
    seen.add(id as CardId);
  }
  // Always keep the starter set so the player can always field a deck.
  for (const id of DEFAULT_DECK) {
    if (!seen.has(id)) {
      out.push(id);
      seen.add(id);
    }
  }
  return out;
}

function sanitizeShards(raw: unknown): ShardMap {
  if (!raw || typeof raw !== "object") return {};
  const known = new Set<string>(DECK);
  const out: ShardMap = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!known.has(k)) continue;
    const n = typeof v === "number" ? v : Number(v);
    if (!Number.isFinite(n) || n <= 0) continue;
    out[k as CardId] = Math.floor(n);
  }
  return out;
}

function sanitizeLevels(raw: unknown): CardLevels {
  if (!raw || typeof raw !== "object") return {};
  const known = new Set<string>(DECK);
  const out: CardLevels = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!known.has(k)) continue;
    const n = typeof v === "number" ? v : Number(v);
    if (!Number.isFinite(n)) continue;
    out[k as CardId] = Math.min(MAX_CARD_LEVEL, Math.max(1, Math.floor(n)));
  }
  return out;
}

function readDeck(storage: MetaStorage, owned: CardId[]): CardId[] {
  const raw = parseJson<CardId[]>(storage.getItem(STORAGE_KEYS.deck), []);
  return clampDeckToOwned(Array.isArray(raw) ? raw : [], ownedSet(owned));
}

/**
 * Load profile, migrating legacy trophy/level saves into the meta shell.
 */
export function loadProfile(storage: MetaStorage): PlayerProfile {
  const trophies =
    Math.max(0, parseInt(storage.getItem(STORAGE_KEYS.trophies) ?? "0", 10) || 0);
  const levels = sanitizeLevels(parseJson(storage.getItem(STORAGE_KEYS.levels), {}));
  const alreadyMigrated = storage.getItem(STORAGE_KEYS.migrated) === "1";

  let gold: number;
  let owned: CardId[];
  let shards: ShardMap;
  let migrationBonus = 0;

  if (alreadyMigrated) {
    gold = Math.max(0, parseInt(storage.getItem(STORAGE_KEYS.gold) ?? String(START_GOLD), 10) || 0);
    owned = sanitizeOwned(parseJson(storage.getItem(STORAGE_KEYS.owned), starterOwned()));
    shards = sanitizeShards(parseJson(storage.getItem(STORAGE_KEYS.shards), {}));
  } else {
    // Fresh meta: starter owned only. Old saves assumed the full pool — clamp
    // deck to owned starter and grant a gold bonus when the deck had extras.
    gold = START_GOLD;
    owned = starterOwned();
    shards = {};

    const oldDeck = parseJson<CardId[]>(storage.getItem(STORAGE_KEYS.deck), []);
    if (Array.isArray(oldDeck) && oldDeck.length > 0) {
      const ownedNow = ownedSet(owned);
      const hadLocked = oldDeck.some(
        (id) => typeof id === "string" && DECK.includes(id as CardId) && !ownedNow.has(id as CardId),
      );
      if (hadLocked) {
        migrationBonus = MIGRATION_GOLD_BONUS;
        gold += migrationBonus;
      }
    }
  }

  const deck = readDeck(storage, owned);
  const profile: PlayerProfile = {
    trophies,
    gold,
    owned,
    shards,
    levels,
    deck: isOwnedDeck(deck, ownedSet(owned)) ? deck : clampDeckToOwned(deck, ownedSet(owned)),
  };

  if (!alreadyMigrated) {
    storage.setItem(STORAGE_KEYS.migrated, "1");
    saveProfile(storage, profile);
  }

  return profile;
}

export function saveProfile(storage: MetaStorage, profile: PlayerProfile): void {
  storage.setItem(STORAGE_KEYS.trophies, String(profile.trophies));
  storage.setItem(STORAGE_KEYS.levels, JSON.stringify(profile.levels));
  storage.setItem(STORAGE_KEYS.gold, String(profile.gold));
  storage.setItem(STORAGE_KEYS.owned, JSON.stringify(profile.owned));
  storage.setItem(STORAGE_KEYS.shards, JSON.stringify(profile.shards));
  storage.setItem(STORAGE_KEYS.deck, JSON.stringify(profile.deck));
  // The saved deck is the active deck slot's live copy (decks.ts).
  mirrorActiveDeck(storage, profile.deck);
}

export function saveDeck(storage: MetaStorage, deck: CardId[]): void {
  storage.setItem(STORAGE_KEYS.deck, JSON.stringify(deck));
}

/** Trophies a ladder loss costs right now (see economy.ts trophyLossAt). */
export { trophyLossAt };

/**
 * Apply solo match outcome. Online matches must not call this. A loss
 * costs trophyLossAt(trophies): nothing in Practice Meadow, and never enough
 * to fall out of the arena the kid stands in. The gift a win pays (and the
 * fixed reward of a loss) comes from gifts.ts matchGift.
 */
export function applyMatchResult(
  profile: PlayerProfile,
  winner: "player" | "enemy" | "draw",
): { profile: PlayerProfile; summary: MatchRewardSummary } {
  let trophiesDelta = 0;
  let goldDelta = 0;

  if (winner === "player") {
    trophiesDelta = MATCH_TROPHIES.win;
    goldDelta = MATCH_GOLD.win;
  } else if (winner === "enemy") {
    const loss = trophyLossAt(profile.trophies);
    trophiesDelta = loss > 0 ? -loss : 0; // never -0 (it would print as a loss)
    goldDelta = MATCH_GOLD.loss;
  } else {
    trophiesDelta = MATCH_TROPHIES.draw;
    goldDelta = MATCH_GOLD.draw;
  }

  const next: PlayerProfile = {
    ...profile,
    trophies: Math.max(0, profile.trophies + trophiesDelta),
    gold: earnGold(profile.gold, goldDelta),
    owned: [...profile.owned],
    shards: { ...profile.shards },
    levels: { ...profile.levels },
    deck: [...profile.deck],
  };

  const parts: string[] = [];
  if (trophiesDelta > 0) parts.push(`+${trophiesDelta} 🏆`);
  else if (trophiesDelta < 0) parts.push(`${trophiesDelta} 🏆`);
  else parts.push("🏆 unchanged");
  parts.push(`+${goldDelta} 🪙`);

  return {
    profile: next,
    summary: {
      trophiesDelta,
      goldDelta,
      rewardLine: parts.join(" · "),
    },
  };
}

export function tryUpgradeCard(
  profile: PlayerProfile,
  id: CardId,
): { profile: PlayerProfile; ok: boolean; reason?: string } {
  if (!profile.owned.includes(id)) {
    return { profile, ok: false, reason: "locked" };
  }
  const level = profile.levels[id] ?? 1;
  const cost = upgradeCost(getCard(id).rarity, level);
  if (!cost) return { profile, ok: false, reason: "max" };
  const haveShards = profile.shards[id] ?? 0;
  if (!canAfford(profile.gold, haveShards, cost)) {
    return { profile, ok: false, reason: "afford" };
  }
  const gold = spendGold(profile.gold, cost.gold);
  if (gold === null) return { profile, ok: false, reason: "afford" };
  const next: PlayerProfile = {
    ...profile,
    gold,
    shards: { ...profile.shards, [id]: haveShards - cost.shards },
    levels: { ...profile.levels, [id]: level + 1 },
    owned: [...profile.owned],
    deck: [...profile.deck],
  };
  return { profile: next, ok: true };
}

/** The level a newly unlocked card starts at: two below the deck's average. */
export function newCardLevel(deck: readonly CardId[], levels: CardLevels): number {
  const avg = deck.length > 0 ? deck.reduce((n, id) => n + (levels[id] ?? 1), 0) / deck.length : 1;
  return Math.min(MAX_CARD_LEVEL, Math.max(1, Math.round(avg) - 2));
}

// ---- Tab badges ---------------------------------------------------------------

/** Owned cards whose next level the player can pay for right now (shards and gold). */
export function affordableUpgrades(
  p: Pick<PlayerProfile, "owned" | "shards" | "gold">,
  levels: CardLevels,
): CardId[] {
  return p.owned.filter((id) => {
    const cost = upgradeCost(getCard(id).rarity, levels[id] ?? 1);
    return !!cost && canAfford(p.gold, p.shards[id] ?? 0, cost);
  });
}

/** What a tab badge counts. Each source is optional: missing = nothing to claim. */
export interface BadgeSources {
  profile: Pick<PlayerProfile, "owned" | "shards" | "gold">;
  levels: CardLevels;
  /** Trophy Trail: best trophies reached and the thresholds already claimed. */
  road?: { reached: number; claimed: readonly number[] };
  pass?: PassState | null;
  achievements?: AchievementState | null;
  /** The open quests. */
  quests?: QuestState | null;
  /** Payouts waiting on Home (the Season over card, earlier pass tiers): meta/inbox.ts. */
  inbox?: number;
}

export interface BadgeCounts {
  upgrades: number;
  road: number;
  pass: number;
  achievements: number;
  quests: number;
  inbox: number;
}

/** How many things wait for the player, by kind. */
export function badgeCounts(s: BadgeSources): BadgeCounts {
  const a = s.achievements;
  const q = s.quests;
  return {
    upgrades: affordableUpgrades(s.profile, s.levels).length,
    road: s.road ? roadClaimable(s.road.reached, s.road.claimed).length : 0,
    pass: s.pass ? claimableTiers(s.pass).length : 0,
    achievements: a ? ACHIEVEMENTS.filter((d) => isEarned(a, d) && !a.claimed.includes(d.id)).length : 0,
    quests: q ? q.active.filter((id) => isComplete(q, id) && !q.claimed.includes(id)).length : 0,
    inbox: Math.max(0, Math.floor(s.inbox ?? 0)),
  };
}

export type BadgeTab = "cards" | "battle" | "events" | "profile";

/**
 * Whether each bottom tab gets its small dot: something can be collected
 * on that tab's own screen. Battle (Home) has the quests and the payouts
 * waiting there; Trail (the "events" tab) the Trophy Trail and the Crown
 * Pass; Me (the "profile" tab) the achievements. Cards never gets one: an
 * upgrade is a choice to spend gold, not a reward waiting (the card tiles
 * show their own up arrow). The tab bar shows a dot, never a number.
 */
export function tabBadges(c: BadgeCounts): Record<BadgeTab, boolean> {
  return {
    cards: false,
    battle: c.quests + c.inbox > 0,
    events: c.road + c.pass > 0,
    profile: c.achievements > 0,
  };
}

export { MAX_CARD_LEVEL, starterOwned, isOwnedDeck, clampDeckToOwned, ownedSet };
