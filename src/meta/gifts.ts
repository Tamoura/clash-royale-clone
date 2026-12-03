/**
 * Gifts: the rewards a child earns (a win, a Trophy Trail gate, a Crown Pass
 * tier, a Draft run, the month's leftovers). A gift opens straight away or
 * waits on the "saved for later" shelf: no slots, no limit, no clock.
 *
 * What is inside is decided when the gift is EARNED and saved with it, so
 * the child sees the gold, the shards and any new card before opening, and
 * nothing is ever rolled at opening time. Nothing here is random:
 *
 * - Gold: a small gift holds GIFT_GOLD.small, a big one GIFT_GOLD.big.
 * - Shards go round the child's own cards in a fixed order (deck cards
 *   first; a big gift adds one card from the rest of the collection).
 *   Legendary shards are not in the round: they come from Crown Pass picks
 *   and from growing a card with gold in its card info (there is no Shop).
 * - New cards come along the card trail: every CARD_EVERY-th gift brings
 *   the next card in unlock order that the child's arena has opened (the
 *   very first gift ever always brings one). Home shows that card and how
 *   many gifts are left as a goal ("Next card on your trail"): no odds, no
 *   hidden counter.
 *
 * Stored in 'cr-clone-gifts' (progress: it travels in save codes). The one
 * conversion from the old chest slots and gems lives in giftConvert.ts.
 */
import type { CardLevels } from "../game/battle";
import { CARDS, getCard, type CardId, type Rarity } from "../game/cards";
import { ARENAS, cardsAvailableAt, unlockTrophiesFor } from "./arenas";
import { addShards, grantOwned, type ShardMap } from "./collection";
import { defaultKV, readJson, writeJson, type KV } from "./kv";
import { newCardLevel } from "./progress";

export const GIFTS_KEY = "cr-clone-gifts";

export type GiftSize = "small" | "big";

/** Where a gift came from (it names the gift on the shelf). */
export type GiftFrom = "win" | "first-win" | "trail" | "pass" | "draft" | "season" | "saved" | "free";

export interface Gift {
  /** Unique and stable ("g12"): the twelfth gift this profile ever made. */
  id: string;
  size: GiftSize;
  from: GiftFrom;
  gold: number;
  /** The new card it brings (decided when earned), or null. */
  card: CardId | null;
  /** Shards for cards the child owns, decided when earned. */
  shards: ShardMap;
}

/** Record of the one save conversion (giftConvert.ts); kept so it never runs twice. */
export interface GiftConversion {
  v: 1;
  /** Gems turned into gold (0 when there were none). */
  gems: number;
  /** The gold the profile must hold right after the conversion (an absolute target, so finishing it twice is safe). */
  gold: number;
  /** Gifts the old chests, the free chest and the Draft run chests became. */
  gifts: number;
  /** All steps written (gold, old keys cleared). */
  done: boolean;
  /**
   * The old slot chests that became gifts, by kind. An older build still
   * open in another tab can write its chest list back after the
   * conversion; only chests beyond these are new (giftConvert.ts).
   */
  slots?: { free: number; rare: number };
  /** The latest pass over old keys that an older build wrote back after the conversion (giftConvert.ts). */
  back?: GiftReclaim;
}

/** One pass over old keys written back after the conversion: like the conversion, a record first, then the writes. */
export interface GiftReclaim {
  /** Passes so far (1 = the first). */
  n: number;
  /** Gems that came back and turned into gold. */
  gems: number;
  /** The gold the profile must hold after this pass (an absolute target, so finishing it twice is safe). */
  gold: number;
  /** New gifts made from chests that came back. */
  gifts: number;
  done: boolean;
}

export interface GiftState {
  v: 1;
  /** Saved for later, oldest first. No limit. */
  shelf: Gift[];
  /** Gifts this profile ever made (ids and the shard round follow it). */
  made: number;
  /** Gifts since the last new card (0 .. CARD_EVERY - 1). */
  steps: number;
  /** The last day (YYYY-MM-DD) a first win of the day made a big gift. */
  firstWin: string;
  conv?: GiftConversion;
}

/** Gold in a gift, by size. The old Wooden and Rare chests held 40-79 and 80-159 gold (averages 60 and 120). */
export const GIFT_GOLD: Readonly<Record<GiftSize, number>> = { small: 60, big: 120 };

/** Every CARD_EVERY-th gift brings the next card on the trail. */
export const CARD_EVERY = 3;

/** Shards for one card in a small gift, by rarity (a big gift doubles them). Legendary: none (see above). */
export const GIFT_SHARDS: Readonly<Record<Exclude<Rarity, "legendary">, number>> = { common: 4, rare: 2, epic: 1 };

/** Shards a gift's card turns into when the child already owns it by the time it opens. */
export const CARD_DUP_SHARDS: Readonly<Record<Rarity, number>> = { common: 10, rare: 6, epic: 3, legendary: 2 };

export function freshGifts(): GiftState {
  return { v: 1, shelf: [], made: 0, steps: 0, firstWin: "" };
}

// ---- Storage ---------------------------------------------------------------------------------

/** A real card id (the Studio champion included: it can be owned). */
function isCard(id: unknown): id is CardId {
  return typeof id === "string" && Object.prototype.hasOwnProperty.call(CARDS, id);
}

function cleanShards(raw: unknown): ShardMap {
  const out: ShardMap = {};
  if (!raw || typeof raw !== "object") return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const n = Number(v);
    if (!isCard(k) || !Number.isFinite(n) || n <= 0) continue;
    out[k] = Math.floor(n);
  }
  return out;
}

function cleanGift(raw: unknown): Gift | null {
  if (!raw || typeof raw !== "object") return null;
  const g = raw as Partial<Gift>;
  if (typeof g.id !== "string" || !g.id) return null;
  const size: GiftSize = g.size === "big" ? "big" : "small";
  const froms: GiftFrom[] = ["win", "first-win", "trail", "pass", "draft", "season", "saved", "free"];
  const from = froms.includes(g.from as GiftFrom) ? (g.from as GiftFrom) : "win";
  const gold = Number(g.gold);
  return {
    id: g.id.slice(0, 40),
    size,
    from,
    gold: Number.isFinite(gold) && gold > 0 ? Math.floor(gold) : 0,
    card: isCard(g.card) ? g.card : null,
    shards: cleanShards(g.shards),
  };
}

function cleanConversion(raw: unknown): GiftConversion | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const c = raw as Partial<GiftConversion>;
  if (c.v !== 1) return undefined;
  const n = (x: unknown): number => (typeof x === "number" && Number.isFinite(x) && x > 0 ? Math.floor(x) : 0);
  const out: GiftConversion = { v: 1, gems: n(c.gems), gold: n(c.gold), gifts: n(c.gifts), done: c.done === true };
  if (c.slots && typeof c.slots === "object") out.slots = { free: n(c.slots.free), rare: n(c.slots.rare) };
  const b = c.back;
  if (b && typeof b === "object") {
    out.back = { n: n(b.n), gems: n(b.gems), gold: n(b.gold), gifts: n(b.gifts), done: b.done === true };
  }
  return out;
}

/** A stored gift state, cleaned (junk gifts dropped, numbers made sane), or null when there is none. */
export function readGifts(kv: KV | null = defaultKV()): GiftState | null {
  const raw = readJson<unknown>(GIFTS_KEY, null, kv);
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const r = raw as Partial<GiftState>;
  const seen = new Set<string>();
  const shelf: Gift[] = [];
  for (const item of Array.isArray(r.shelf) ? r.shelf : []) {
    const g = cleanGift(item);
    if (!g || seen.has(g.id)) continue;
    seen.add(g.id);
    shelf.push(g);
  }
  const made = Number(r.made);
  const steps = Number(r.steps);
  const state: GiftState = {
    v: 1,
    shelf,
    made: Number.isFinite(made) && made > 0 ? Math.floor(made) : 0,
    steps: Number.isFinite(steps) && steps > 0 ? Math.min(CARD_EVERY - 1, Math.floor(steps)) : 0,
    firstWin: typeof r.firstWin === "string" && /^\d{4}-\d{2}-\d{2}$/.test(r.firstWin) ? r.firstWin : "",
  };
  const conv = cleanConversion(r.conv);
  if (conv) state.conv = conv;
  return state;
}

/** The gift state (a fresh one when none is stored). */
export function loadGifts(kv: KV | null = defaultKV()): GiftState {
  return readGifts(kv) ?? freshGifts();
}

export function saveGifts(state: GiftState, kv: KV | null = defaultKV()): void {
  writeJson(GIFTS_KEY, state, kv);
}

// ---- The card trail ----------------------------------------------------------------------------

/** Every findable card in unlock order (arena by arena). */
const UNLOCK_ORDER: readonly CardId[] = ARENAS.flatMap((a) => a.unlocks);

/** Cards already promised by gifts waiting on the shelf. */
function promised(state: GiftState): Set<CardId> {
  return new Set(state.shelf.map((g) => g.card).filter((c): c is CardId => !!c));
}

/**
 * The next card on the trail: the first card in unlock order that the
 * child's arena has opened, not owned and not already waiting in a gift.
 * Null when the arena has nothing left to find.
 */
export function nextTrailCard(state: GiftState, trophies: number, owned: readonly CardId[]): CardId | null {
  const have = new Set<CardId>(owned);
  const waiting = promised(state);
  const open = new Set(cardsAvailableAt(trophies));
  return UNLOCK_ORDER.find((id) => open.has(id) && !have.has(id) && !waiting.has(id)) ?? null;
}

/** The first card in unlock order not owned and not waiting in a gift, findable yet or not. */
function nextAnyCard(state: GiftState, owned: readonly CardId[]): CardId | null {
  const have = new Set<CardId>(owned);
  const waiting = promised(state);
  return UNLOCK_ORDER.find((id) => !have.has(id) && !waiting.has(id)) ?? null;
}

/** What Home shows as the goal ("Next card on your trail"). */
export type TrailGoal =
  /** The card comes in `gifts` more gifts (1 = the very next gift). */
  | { card: CardId; gifts: number }
  /** The arena has nothing left to find: the card opens at `trophies`. */
  | { card: CardId; trophies: number };

export function trailGoal(state: GiftState, trophies: number, owned: readonly CardId[]): TrailGoal | null {
  const card = nextTrailCard(state, trophies, owned);
  if (card) return { card, gifts: state.made === 0 ? 1 : Math.max(1, CARD_EVERY - state.steps) };
  const later = nextAnyCard(state, owned);
  return later ? { card: later, trophies: unlockTrophiesFor(later) } : null;
}

// ---- Making a gift ------------------------------------------------------------------------------

/** What a gift's contents are decided from. */
export interface GiftProfile {
  trophies: number;
  owned: readonly CardId[];
  deck: readonly CardId[];
}

function shardable(id: CardId): boolean {
  return id !== "champion" && isCard(id) && getCard(id).rarity !== "legendary";
}

function shardAmount(id: CardId, size: GiftSize): number {
  const r = getCard(id).rarity;
  const base = r === "legendary" ? 0 : GIFT_SHARDS[r];
  return size === "big" ? base * 2 : base;
}

/**
 * The shards in the `n`-th gift: two deck cards in a fixed round (a big
 * gift adds one from the rest of the collection, or a third deck card).
 */
export function giftShards(n: number, size: GiftSize, p: GiftProfile): ShardMap {
  const owned = new Set(p.owned);
  const deck = p.deck.filter((id) => owned.has(id) && shardable(id));
  const deckSet = new Set(deck);
  const rest = p.owned.filter((id) => !deckSet.has(id) && shardable(id));
  const picks: CardId[] = [];
  const pool = deck.length > 0 ? deck : rest;
  const k = Math.max(0, Math.floor(n));
  if (pool.length > 0) {
    picks.push(pool[(k * 2) % pool.length]);
    if (pool.length > 1) picks.push(pool[(k * 2 + 1) % pool.length]);
  }
  if (size === "big") {
    if (deck.length > 0 && rest.length > 0) picks.push(rest[k % rest.length]);
    else if (pool.length > 2) picks.push(pool[(k * 2 + 2) % pool.length]);
  }
  let out: ShardMap = {};
  for (const id of picks) out = addShards(out, id, shardAmount(id, size));
  return out;
}

/**
 * Make a gift and decide everything in it now. Returns the new state (the
 * gift is NOT put on the shelf: see earnGift) and the gift.
 */
export function makeGift(
  state: GiftState,
  size: GiftSize,
  from: GiftFrom,
  p: GiftProfile,
): { state: GiftState; gift: Gift } {
  const first = state.made === 0;
  const wantsCard = first || state.steps + 1 >= CARD_EVERY;
  let card: CardId | null = null;
  if (wantsCard) {
    card = nextTrailCard(state, p.trophies, p.owned);
    // The very first gift always brings a card: in Practice Meadow (where
    // every card is owned) it is the first card the next arena opens.
    if (!card && first) card = nextAnyCard(state, p.owned);
  }
  const gift: Gift = {
    id: `g${state.made + 1}`,
    size,
    from,
    gold: GIFT_GOLD[size],
    card,
    shards: giftShards(state.made, size, p),
  };
  const steps = card ? 0 : Math.min(CARD_EVERY - 1, state.steps + 1);
  return { state: { ...state, made: state.made + 1, steps }, gift };
}

/** Make a gift and put it on the shelf (saved for later until it is opened). */
export function earnGift(
  state: GiftState,
  size: GiftSize,
  from: GiftFrom,
  p: GiftProfile,
): { state: GiftState; gift: Gift } {
  const made = makeGift(state, size, from, p);
  return { state: { ...made.state, shelf: [...made.state.shelf, made.gift] }, gift: made.gift };
}

// ---- Match rewards -------------------------------------------------------------------------------

/** Extra gold every ladder loss (or draw) pays, in place of the old 35% chance of a chest. */
export const LOSS_BONUS_GOLD = 20;

/** Whole days from one YYYY-MM-DD to another (negative when `b` is earlier). */
function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

/**
 * Is `today` a new day for the first win's big gift? A later day is. A
 * clock set a day back (and forward again) is not, so flipping the date
 * never brings big gift after big gift. A date further back than that
 * means the last one was wrong (a clock that was set ahead): the big gift
 * comes again rather than waiting for that day.
 */
export function newWinDay(last: string, today: string): boolean {
  if (!last || today > last) return true;
  return daysBetween(today, last) > 1;
}

/**
 * The gift (or the fixed reward) a ladder match pays. A win makes a gift;
 * the first win of the day makes a big one (it never expires: it simply
 * waits on the shelf like any other). A loss or a draw that was played to
 * its end pays LOSS_BONUS_GOLD; a match given up from the battle menu or
 * left by a reload (`played` false) pays only the usual loss gold, so the
 * Good try bonus cannot be collected by leaving battle after battle.
 */
export function matchGift(
  state: GiftState,
  won: boolean,
  today: string,
  p: GiftProfile,
  played = true,
): { state: GiftState; gift: Gift | null; bonusGold: number } {
  if (!won) return { state, gift: null, bonusGold: played ? LOSS_BONUS_GOLD : 0 };
  const firstToday = newWinDay(state.firstWin, today);
  const res = earnGift(state, firstToday ? "big" : "small", firstToday ? "first-win" : "win", p);
  // The day only moves on with a big gift: a small one (a clock set back) leaves it.
  return { state: { ...res.state, firstWin: firstToday ? today : state.firstWin }, gift: res.gift, bonusGold: 0 };
}

// ---- Opening ---------------------------------------------------------------------------------------

/** A profile a gift opens into (the fields it changes). */
export interface GiftWallet {
  gold: number;
  owned: CardId[];
  shards: ShardMap;
  levels: CardLevels;
  deck: CardId[];
}

/** What an opened gift paid (its card turns into shards when it is already owned). */
export interface GiftPaid {
  gold: number;
  newCard: CardId | null;
  shards: ShardMap;
}

/** Pay a gift into a profile (pure). */
export function payGift<P extends GiftWallet>(profile: P, gift: Gift): { profile: P; paid: GiftPaid } {
  let owned = [...profile.owned];
  let shards: ShardMap = { ...profile.shards };
  const levels: CardLevels = { ...profile.levels };
  let newCard: CardId | null = null;
  const paidShards: ShardMap = { ...gift.shards };
  if (gift.card) {
    if (owned.includes(gift.card)) {
      const n = CARD_DUP_SHARDS[getCard(gift.card).rarity];
      paidShards[gift.card] = (paidShards[gift.card] ?? 0) + n;
    } else {
      newCard = gift.card;
      owned = grantOwned(owned, gift.card);
      // A late card joins near the deck's level, not at 1, so it is worth trying.
      levels[gift.card] = Math.max(levels[gift.card] ?? 1, newCardLevel(profile.deck, profile.levels));
    }
  }
  for (const [id, n] of Object.entries(paidShards) as [CardId, number][]) shards = addShards(shards, id, n);
  return {
    profile: { ...profile, gold: Math.max(0, Math.floor(profile.gold)) + gift.gold, owned, shards, levels, deck: [...profile.deck] },
    paid: { gold: gift.gold, newCard, shards: paidShards },
  };
}

/** Take a gift off the shelf (null when it is not there: a gift never pays twice). */
export function takeGift(state: GiftState, id: string): { state: GiftState; gift: Gift } | null {
  const gift = state.shelf.find((g) => g.id === id);
  if (!gift) return null;
  return { state: { ...state, shelf: state.shelf.filter((g) => g.id !== id) }, gift };
}
