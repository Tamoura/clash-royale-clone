/**
 * Gold helpers and card upgrade costs by rarity. Gold is the only currency:
 * it is earned by playing and never bought (nothing is ever sold).
 */
import type { Rarity } from "../game/cards";
import { arenaForTrophies } from "./arenas";

export const START_GOLD = 100;
export const MAX_CARD_LEVEL = 11;

/** Gold granted after a solo match. */
export const MATCH_GOLD = {
  win: 50,
  loss: 15,
  draw: 25,
} as const;

/** Trophy delta after a solo match. */
export const MATCH_TROPHIES = {
  win: 30,
  loss: -20,
  draw: 0,
} as const;

/**
 * Below this many trophies (Practice Meadow) a loss costs nothing: new kids
 * learn without watching their first trophies drain away.
 */
export const FREE_LOSS_BELOW = 100;

/**
 * Trophies a ladder loss costs at `trophies` (0 or more). Practice Meadow is
 * free, and a loss never drops a kid out of an arena they reached: at most
 * MATCH_TROPHIES.loss, and never below the current arena's floor.
 */
export function trophyLossAt(trophies: number): number {
  const t = Number.isFinite(trophies) ? Math.max(0, Math.floor(trophies)) : 0;
  if (t < FREE_LOSS_BELOW) return 0;
  const floor = arenaForTrophies(t).trophies;
  return Math.max(0, Math.min(-MATCH_TROPHIES.loss, t - floor));
}

/**
 * Gold each old gem turns into, once (giftConvert.ts). Gems only ever paid
 * to skip a chest's wait: 10 of them opened one chest early, and a chest
 * held about 60 (Wooden) to 120 (Rare) gold. 10 gold a gem pays 100 for
 * those 10 gems, between the two, and is a round number a child can check
 * (37 gems become 370 gold). The Crown Pass's 10-gem tiers sat between
 * gold tiers paying 80 to 300, so no child ends up with less.
 */
export const GEM_GOLD = 10;

/** Gold for the Daily battle, once a day (match/rewards.ts and the Events tile say the same number). */
export const DAILY_BATTLE_GOLD = 100;

/** Gold price to craft one missing upgrade shard (player agency: no
 * more waiting on chest luck to level the card you actually play). */
export const SHARD_GOLD_PRICE = 15;

/**
 * Gold to craft one shard, by rarity. Legendary shards are the scarce ones
 * (one chest roll each, see chests.ts), so crafting one costs half a
 * level-1 legendary upgrade: kids can still finish a level they are close
 * to, but chest shards keep their worth.
 */
export const SHARD_GOLD_PRICES: Readonly<Record<Rarity, number>> = {
  common: SHARD_GOLD_PRICE,
  rare: SHARD_GOLD_PRICE,
  epic: SHARD_GOLD_PRICE,
  legendary: 200,
};

export function shardGoldPrice(rarity: Rarity): number {
  return SHARD_GOLD_PRICES[rarity];
}

/** One-time bonus when migrating an old all-cards save. */
export const MIGRATION_GOLD_BONUS = 200;

export interface UpgradeCost {
  gold: number;
  shards: number;
}

/**
 * Cost per level by rarity (times the level being left). Legendary shards
 * are scarce, so a legendary needs one shard per level instead of two, and
 * pays for the wow in gold.
 */
export const UPGRADE_BASE: Readonly<Record<Rarity, UpgradeCost>> = {
  common: { gold: 20, shards: 2 },
  rare: { gold: 50, shards: 2 },
  epic: { gold: 200, shards: 2 },
  legendary: { gold: 400, shards: 1 },
};
const BASE = UPGRADE_BASE;

/**
 * Cost to upgrade from `fromLevel` → fromLevel+1.
 * Returns null when already at the cap.
 */
export function upgradeCost(
  rarity: Rarity,
  fromLevel: number,
): UpgradeCost | null {
  if (fromLevel < 1 || fromLevel >= MAX_CARD_LEVEL) return null;
  const b = BASE[rarity];
  return {
    gold: b.gold * fromLevel,
    shards: b.shards * fromLevel,
  };
}

export function canAfford(
  gold: number,
  shardsOwned: number,
  cost: UpgradeCost,
): boolean {
  return gold >= cost.gold && shardsOwned >= cost.shards;
}

export function clampNonNeg(n: number): number {
  return Math.max(0, Math.floor(n));
}

export function earnGold(current: number, amount: number): number {
  return clampNonNeg(current) + clampNonNeg(amount);
}

export function spendGold(current: number, amount: number): number | null {
  const have = clampNonNeg(current);
  const need = clampNonNeg(amount);
  if (have < need) return null;
  return have - need;
}
