/**
 * A card's level and upgrade state in the player's save, and the arena where
 * it becomes findable: the collection's tiles show them on Home's Cards tab,
 * and the card info sheet (./cardInfo.ts, which loads on first use,
 * src/app/pieces.ts) builds on them.
 */
import type { AppCtx } from "../../app/ctx";
import { getCard, type CardId } from "../../game/cards";
import { ARENAS, unlockTrophiesFor } from "../../meta/arenas";
import { upgradeCost } from "../../meta/economy";
import { ownedSet } from "../../meta/progress";

/** Level and upgrade state for a card in the player's save. */
export function cardProgress(ctx: AppCtx, id: CardId): {
  owned: boolean;
  level: number;
  shards: number;
  need: number | null;
  gold: number | null;
  canUpgrade: boolean;
} {
  const { meta } = ctx;
  const owned = ownedSet(meta.profile.owned).has(id);
  const level = meta.cardLevels[id] ?? 1;
  const shards = meta.profile.shards[id] ?? 0;
  const cost = upgradeCost(getCard(id).rarity, level);
  return {
    owned,
    level,
    shards,
    need: cost?.shards ?? null,
    gold: cost?.gold ?? null,
    canUpgrade: owned && !!cost && shards >= cost.shards && meta.profile.gold >= cost.gold,
  };
}

/** The arena (index, names and trophies) where a card becomes findable. */
export function unlockArena(id: CardId): { index: number; name: string; ar: string; trophies: number } {
  const need = unlockTrophiesFor(id);
  const index = Math.max(0, ARENAS.findIndex((a) => a.trophies === need));
  return { index, name: ARENAS[index].name, ar: ARENAS[index].ar, trophies: ARENAS[index].trophies };
}
