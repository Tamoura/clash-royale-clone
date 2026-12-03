/**
 * The month's leftovers: Crown Pass tiers the child opened but never
 * claimed are paid when the month changes, through the Season over card
 * (rewardsWire.ts), never lost. When the pass rolls over (pass.ts
 * ensurePassSeason) those tiers move to the new pass's `owed` list; here
 * they are decided once: gold and shards are added up (a shard tier goes
 * to a sensible default card, passLeftovers), gift tiers become gifts on
 * the shelf with their contents decided now, tower flair and emotes are
 * listed. The card then pays the gold, shards, flair and emotes on Collect.
 *
 * Order matters so nothing is lost: the gifts are saved, then the caller
 * keeps the leftovers (the inbox item), and only then is `owed` cleared.
 * A crash in between can only pay twice, never not at all.
 */
import type { CardId } from "../game/cards";
import { earnGift, loadGifts, saveGifts } from "./gifts";
import { defaultKV, type KV } from "./kv";
import { passLeftovers, savePass, type PassLeftovers, type PassState } from "./pass";

/** What the Season over card pays (or already put on the shelf: the gifts). */
export interface SeasonLeft extends PassLeftovers {
  /** The months the tiers came from (for the card's words). */
  months: string[];
  /** The gifts already on the shelf. */
  giftIds: string[];
}

/** The profile fields the leftovers are decided from. */
export interface LeftProfile {
  trophies: number;
  owned: readonly CardId[];
  deck: readonly CardId[];
}

/**
 * Decide a pass's owed tiers: gifts go on the shelf now; the rest is
 * returned for the card. Null when nothing is owed. Call `clearOwed` once
 * the result is kept.
 */
export function decideOwed(pass: PassState, p: LeftProfile, kv: KV | null = defaultKV()): SeasonLeft | null {
  const owed = pass.owed ?? [];
  if (owed.length === 0) return null;
  const left = passLeftovers(owed, p.owned, p.deck);
  let gifts = loadGifts(kv);
  const giftIds: string[] = [];
  for (const c of left.gifts) {
    const r = earnGift(gifts, c === "rare" ? "big" : "small", "season", p);
    gifts = r.state;
    giftIds.push(r.gift.id);
  }
  if (giftIds.length > 0) saveGifts(gifts, kv);
  return { ...left, months: owed.map((o) => o.key), giftIds };
}

/** Forget the owed tiers (after their leftovers are kept on the Season over card). */
export function clearOwed(pass: PassState, kv: KV | null = defaultKV()): PassState {
  const next: PassState = { ...pass };
  delete next.owed;
  savePass(next, kv);
  return next;
}
