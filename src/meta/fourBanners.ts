/**
 * Four Banners (S41): an offline run of solo battles. The child builds
 * four decks with no card in two of them (Auto-fill builds them from the
 * collection; any card can be swapped), then meets four themed computer
 * opponents in a row (content/bannerFoes.ts), Banner 1's deck against the
 * first, and so on. Each win plants a banner along our own lane path.
 *
 * The run has three soft tries: a loss uses one (and the same bot then
 * plays one step gentler until it is beaten), a draw uses none, and the
 * run waits, saved, for as long as the child likes (no timer, no energy,
 * nothing to miss). With no tries left the run is over and a new one can
 * start at once. Rewards are looks only (meta/wardrobe.ts, "banners").
 *
 * A smaller Two Banners run (two decks, two opponents) opens first, for a
 * child with fewer cards. The rule for each is the fewest cards that can
 * fill its decks with no card used twice: 16 for Two Banners (two decks of
 * eight), 32 of the 41 cards for Four Banners (four decks of eight). The
 * Studio champion is not one of the 41 (it is made, not found, and its
 * strength is the child's own design), so it never goes in a banner deck.
 *
 * Stored in 'cr-clone-banners' (progress class: each player's own, and it
 * travels in save codes): the run in progress, how many runs of each size
 * were finished, and which sizes were already announced and opened.
 */
import { DECK, getCard, isDeckable, type CardId } from "../game/cards";
import { defaultKV, readJson, writeJson, type KV } from "./kv";
import { foesFor, orderForFoes, type BannerFoe } from "../content/bannerFoes";
import { TIERS } from "../match/difficulty";

export const BANNERS_KEY = "cr-clone-banners";

export type RunSize = 2 | 4;
export const RUN_SIZES: readonly RunSize[] = [2, 4];

/** Tries a run starts with: a loss uses one. */
export const RUN_TRIES = 3;
/** Cards in each banner's deck. */
export const DECK_SIZE = 8;
/** Cards a child needs for each run: its decks, with no card used twice. */
export const CARDS_FOR: Readonly<Record<RunSize, number>> = { 2: 2 * DECK_SIZE, 4: 4 * DECK_SIZE };

export interface BannerRun {
  /** Which run this is (counts up), so a battle's result lands only in the run it was played for. */
  id: number;
  size: RunSize;
  /** One deck per banner, in the order the banners are planted. */
  decks: CardId[][];
  /** Banners planted so far; the next battle is with decks[planted]. */
  planted: number;
  /** Tries left (a loss uses one). */
  tries: number;
  /** The last battle against this banner's bot was lost: it plays one step gentler now. */
  softer: boolean;
}

export interface BannersState {
  v: 1;
  run: BannerRun | null;
  /** Runs finished with every banner planted, by size (the looks read this). */
  done: { two: number; four: number };
  /** Runs started so far (the next run's id). */
  started: number;
  /** Sizes whose opening was already told (a toast), or that were open before this build. */
  toasted: RunSize[];
  /** Sizes whose screen was opened (the Trail tile's NEW badge goes). */
  opened: RunSize[];
}

export type RunStatus = "battle" | "won" | "over";

export function freshBanners(): BannersState {
  return { v: 1, run: null, done: { two: 0, four: 0 }, started: 0, toasted: [], opened: [] };
}

// ---- Cards ------------------------------------------------------------------------

/** The cards a banner deck may hold: the 41 found cards (no champion, no token). */
export const BANNER_CARDS: readonly CardId[] = DECK.filter(isDeckable);

const CARD_SET = new Set<string>(BANNER_CARDS);
const isBannerCard = (v: unknown): v is CardId => typeof v === "string" && CARD_SET.has(v);

/** The owned cards a banner deck may use, in collection order. */
export function bannerPool(owned: readonly CardId[]): CardId[] {
  const have = new Set(owned);
  return BANNER_CARDS.filter((id) => have.has(id));
}

/** How many of the 41 cards the child owns. */
export function cardsOwned(owned: readonly CardId[]): number {
  return bannerPool(owned).length;
}

/** The run sizes this collection can play (none, Two Banners, or both). */
export function openSizes(owned: readonly CardId[]): RunSize[] {
  const n = cardsOwned(owned);
  return RUN_SIZES.filter((s) => n >= CARDS_FOR[s]);
}

// ---- Storage ----------------------------------------------------------------------

const sizeOf = (v: unknown): RunSize | null => (v === 2 || v === 4 ? v : null);
const count = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);

/** Each deck 8 different banner cards, and no card in two decks. */
export function decksValid(decks: readonly (readonly CardId[])[], size: number): boolean {
  if (decks.length !== size) return false;
  const seen = new Set<CardId>();
  for (const d of decks) {
    if (d.length !== DECK_SIZE) return false;
    for (const id of d) {
      if (!isBannerCard(id) || seen.has(id)) return false;
      seen.add(id);
    }
  }
  return true;
}

function sanitizeRun(raw: unknown): BannerRun | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const size = sizeOf(r.size);
  if (!size || !Array.isArray(r.decks)) return null;
  const decks = r.decks.map((d) => (Array.isArray(d) ? d.filter(isBannerCard) : []));
  if (!decksValid(decks, size)) return null;
  const planted = Math.min(size, count(r.planted));
  const tries = Math.min(RUN_TRIES, count(r.tries));
  // An older save has no "softer": a run there plays its bots as they are.
  return { id: count(r.id), size, decks, planted, tries, softer: r.softer === true && planted < size };
}

/** A stored value as a state: anything odd is dropped, never trusted. */
export function sanitizeBanners(raw: unknown): BannersState {
  const out = freshBanners();
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  const r = raw as Record<string, unknown>;
  out.run = sanitizeRun(r.run);
  const done = r.done && typeof r.done === "object" ? (r.done as Record<string, unknown>) : {};
  out.done = { two: count(done.two), four: count(done.four) };
  out.started = Math.max(count(r.started), out.run?.id ?? 0);
  const sizes = (v: unknown): RunSize[] =>
    Array.isArray(v) ? RUN_SIZES.filter((s) => v.some((x) => sizeOf(x) === s)) : [];
  out.toasted = sizes(r.toasted);
  out.opened = sizes(r.opened);
  return out;
}

/** The stored state, or null when this player has none yet. */
export function storedBanners(kv: KV | null = defaultKV()): BannersState | null {
  const raw = readJson<unknown>(BANNERS_KEY, null, kv);
  return raw === null ? null : sanitizeBanners(raw);
}

export function loadBanners(kv: KV | null = defaultKV()): BannersState {
  return storedBanners(kv) ?? freshBanners();
}

export function saveBanners(state: BannersState, kv: KV | null = defaultKV()): void {
  writeJson(BANNERS_KEY, state, kv);
}

// ---- Telling the child it opened -----------------------------------------------------

/**
 * The sizes still owed their "is open" toast. A player with no state yet
 * (they had the cards before this build) is never told by toast: What's new
 * says it, and the tile is there at once. Returns the toasts and the state
 * to save (the seed is saved too, so it is worked out once).
 */
export function pendingOpenToasts(stored: BannersState | null, owned: readonly CardId[]): { sizes: RunSize[]; state: BannersState } {
  const open = openSizes(owned);
  if (!stored) {
    const seeded = freshBanners();
    seeded.toasted = [...open];
    return { sizes: [], state: seeded };
  }
  const sizes = open.filter((s) => !stored.toasted.includes(s));
  if (sizes.length === 0) return { sizes, state: stored };
  return { sizes, state: { ...stored, toasted: RUN_SIZES.filter((s) => stored.toasted.includes(s) || sizes.includes(s)) } };
}

/** The tile's NEW badge: the biggest open size whose screen was never opened. */
export function isRunNew(state: BannersState, owned: readonly CardId[]): boolean {
  const open = openSizes(owned);
  const top = open[open.length - 1];
  return top !== undefined && !state.opened.includes(top);
}

export function markOpened(state: BannersState, owned: readonly CardId[]): BannersState {
  const open = openSizes(owned);
  const opened = RUN_SIZES.filter((s) => state.opened.includes(s) || open.includes(s));
  return { ...state, opened };
}

// ---- Auto-fill ---------------------------------------------------------------------

/** What a card mostly does in a deck, for spreading the collection fairly. */
export type CardRole = "attacker" | "air" | "spell" | "magic" | "building" | "ground";

/**
 * - attacker: a troop that goes for towers, or a big one (a win condition);
 * - air: a troop that can hit flying troops;
 * - spell: a spell that deals damage or brings troops;
 * - magic: a spell that helps (rage, heal, freeze, tornado, mirror);
 * - building; ground: every other troop.
 */
export function cardRole(id: CardId): CardRole {
  const c = getCard(id);
  if (c.kind === "spell") return c.damage > 0 || c.spawnUnit ? "spell" : "magic";
  if (c.kind === "building") return "building";
  const u = c.unit;
  if (u.targetsBuildingsOnly || u.maxHp * c.count >= 1400) return "attacker";
  if (u.targetsAir) return "air";
  return "ground";
}

const RARITY_RANK = { common: 0, rare: 1, epic: 2, legendary: 3 } as const;

/** A rough "how strong a pick" used only to spread cards evenly: rarity first, then cost. */
function pickValue(id: CardId): number {
  const c = getCard(id);
  return RARITY_RANK[c.rarity] * 10 + c.cost;
}

/** How many of each role a deck wants at most (the rest of the slots stay open). */
const ROLE_CAP: Readonly<Record<CardRole, number>> = { attacker: 2, air: 3, spell: 2, magic: 1, building: 1, ground: 3 };

/** A card of 6 Sparks or more: one per deck, or the deck waits too long to play. */
function isHeavy(id: CardId): boolean {
  return getCard(id).cost >= 6;
}

/** A spell's damage (0 for a card that is not a spell). */
function spellDamage(id: CardId): number {
  const c = getCard(id);
  return c.kind === "spell" ? c.damage : 0;
}

/** The average cost Auto-fill aims for. */
export const TARGET_COST = 3.6;

/**
 * Build `n` decks of eight from `pool` with no card used twice, as evenly
 * as the cards allow: first one attacker, one air troop and one damage
 * spell for every deck (snake order, so the strongest of each kind are
 * spread), then a second of the first two, then the open slots, each deck
 * taking the card that keeps its average cost near TARGET_COST without
 * piling up one kind. The same cards always give the same decks. Null when
 * the pool is too small.
 */
export function autoFillDecks(pool: readonly CardId[], n: number): CardId[][] | null {
  const free = [...new Set(pool)].filter(isBannerCard);
  if (n <= 0) return [];
  if (free.length < n * DECK_SIZE) return null;
  const order = new Map(BANNER_CARDS.map((id, i) => [id, i]));
  const byValue = (a: CardId, b: CardId): number => pickValue(b) - pickValue(a) || order.get(a)! - order.get(b)!;
  const left = new Set(free);
  const decks: CardId[][] = Array.from({ length: n }, () => []);
  const snake = (round: number): number[] => {
    const idx = Array.from({ length: n }, (_, i) => i);
    return round % 2 === 0 ? idx : idx.reverse();
  };
  let round = 0;
  const heavies = (deck: readonly CardId[]): number => deck.filter(isHeavy).length;
  /** One pass of a kind: each deck in snake order takes the best card of it that fits. */
  const deal = (role: CardRole, fits: (id: CardId) => boolean = () => true): void => {
    for (const d of snake(round++)) {
      const id = [...left].filter((c) => cardRole(c) === role && fits(c) && !(isHeavy(c) && heavies(decks[d]) > 0)).sort(byValue)[0];
      if (!id) continue;
      decks[d].push(id);
      left.delete(id);
    }
  };
  deal("attacker");
  deal("air");
  // A spell that really hits (Zap and up) first; any damage spell where there is none.
  deal("spell", (id) => spellDamage(id) >= 200);
  for (const d of decks) {
    if (d.some((id) => cardRole(id) === "spell")) continue;
    const id = [...left].filter((c) => cardRole(c) === "spell").sort(byValue)[0];
    if (id) {
      d.push(id);
      left.delete(id);
    }
  }
  deal("attacker");
  deal("air");
  const roleCount = (deck: readonly CardId[], role: CardRole): number => deck.filter((id) => cardRole(id) === role).length;
  const cost = (deck: readonly CardId[]): number => deck.reduce((s, id) => s + getCard(id).cost, 0);
  while (decks.some((d) => d.length < DECK_SIZE)) {
    for (const d of snake(round++)) {
      const deck = decks[d];
      if (deck.length >= DECK_SIZE) continue;
      const slotsAfter = DECK_SIZE - deck.length - 1;
      let best: CardId | null = null;
      let bestScore = Infinity;
      for (const id of [...left].sort(byValue)) {
        const role = cardRole(id);
        const over = Math.max(0, roleCount(deck, role) + 1 - ROLE_CAP[role]);
        const heavy = isHeavy(id) && heavies(deck) > 0 ? 1 : 0;
        // Where the average would land if the rest were average cards.
        const avg = (cost(deck) + getCard(id).cost + slotsAfter * TARGET_COST) / DECK_SIZE;
        // A helping spell is a fine pick, but a fighter is a better one for most children.
        const helper = role === "magic" ? 0.5 : 0;
        const score = (over + heavy) * 10 + helper + Math.abs(avg - TARGET_COST) - pickValue(id) * 0.01;
        if (score < bestScore) {
          bestScore = score;
          best = id;
        }
      }
      if (!best) return null;
      deck.push(best);
      left.delete(best);
    }
  }
  // When every card is used, the last picks can leave two big cards in one
  // deck: one of them changes places with a card of the same kind (or the
  // dearest smaller one) from a deck with none.
  for (const deck of decks) {
    while (heavies(deck) > 1) {
      const other = decks.find((d) => heavies(d) === 0);
      if (!other) break;
      const big = deck.filter(isHeavy).sort((a, b) => getCard(a).cost - getCard(b).cost)[0];
      const small = [...other].sort((a, b) => getCard(b).cost - getCard(a).cost);
      const partner = small.find((id) => cardRole(id) === cardRole(big)) ?? small[0];
      deck[deck.indexOf(big)] = partner;
      other[other.indexOf(partner)] = big;
    }
  }
  return decks;
}

// ---- The run -------------------------------------------------------------------------

export function runStatus(run: BannerRun): RunStatus {
  if (run.planted >= run.size) return "won";
  if (run.tries <= 0) return "over";
  return "battle";
}

/** Which banner's deck holds `id` (an index), or -1. */
export function deckOf(run: Pick<BannerRun, "decks">, id: CardId): number {
  return run.decks.findIndex((d) => d.includes(id));
}

/** The cards in no banner's deck yet. */
export function freeCards(run: Pick<BannerRun, "decks">, owned: readonly CardId[]): CardId[] {
  const used = new Set(run.decks.flat());
  return bannerPool(owned).filter((id) => !used.has(id));
}

/**
 * A new run of `size` with Auto-fill's decks. Null when the collection is
 * too small for it.
 */
export function startRun(state: BannersState, size: RunSize, owned: readonly CardId[]): BannersState | null {
  const made = autoFillDecks(bannerPool(owned), size);
  if (!made) return null;
  const decks = orderForFoes(made, foesFor(size));
  const id = state.started + 1;
  return { ...state, started: id, run: { id, size, decks, planted: 0, tries: RUN_TRIES, softer: false } };
}

/**
 * Auto-fill again: the decks of banners still to plant are built anew from
 * every card not in a planted banner's deck. Planted decks stay as they won.
 */
export function refillRun(run: BannerRun, owned: readonly CardId[]): BannerRun | null {
  const kept = run.decks.slice(0, run.planted);
  const used = new Set(kept.flat());
  const made = autoFillDecks(
    bannerPool(owned).filter((id) => !used.has(id)),
    run.size - run.planted,
  );
  if (!made) return null;
  const decks = orderForFoes(made, foesFor(run.size).slice(run.planted));
  return { ...run, decks: [...kept.map((d) => [...d]), ...decks] };
}

/** Why a card could not go into a slot. */
export type PlaceRefusal = "planted" | "locked" | "same" | "unknown";

/**
 * Put `card` into banner `deck`'s slot `slot`. A free card replaces the one
 * there; a card in another banner still to plant changes places with it,
 * so both decks stay full and no card is in two. A planted banner's deck
 * never changes, and its cards stay there.
 */
export function placeCard(
  run: BannerRun,
  deck: number,
  slot: number,
  card: CardId,
  owned: readonly CardId[],
): { run: BannerRun; swappedWith: number | null } | { refused: PlaceRefusal } {
  if (deck < 0 || deck >= run.size || slot < 0 || slot >= DECK_SIZE) return { refused: "unknown" };
  if (deck < run.planted) return { refused: "planted" };
  if (!bannerPool(owned).includes(card)) return { refused: "unknown" };
  const where = deckOf(run, card);
  if (where === deck) return { refused: "same" };
  if (where >= 0 && where < run.planted) return { refused: "locked" };
  const decks = run.decks.map((d) => [...d]);
  const old = decks[deck][slot];
  decks[deck][slot] = card;
  if (where >= 0) decks[where][decks[where].indexOf(card)] = old;
  return { run: { ...run, decks }, swappedWith: where >= 0 ? where : null };
}

/**
 * Keep a loaded run playable with the cards owned now (a save code from
 * another tablet brings its own cards, so this is rare): a deck still to
 * plant holding a card the child does not have is built again by Auto-fill.
 * Null when that is not possible (the run is dropped).
 */
export function repairRun(run: BannerRun, owned: readonly CardId[]): BannerRun | null {
  const have = new Set(bannerPool(owned));
  const ok = run.decks.slice(run.planted).every((d) => d.every((id) => have.has(id)));
  return ok ? run : refillRun(run, owned);
}

export type BattleOutcome = "win" | "loss" | "draw";

/**
 * One battle of run `runId` ended: a win plants banner `index` (and a last
 * one finishes the run), a loss uses a try, a draw changes nothing. A
 * result for another run, or for a banner already planted, is ignored.
 */
export function recordBattle(state: BannersState, runId: number, index: number, outcome: BattleOutcome): BannersState {
  const run = state.run;
  if (!run || run.id !== runId || run.planted !== index || runStatus(run) !== "battle") return state;
  if (outcome === "win") {
    const planted = run.planted + 1;
    const next = { ...state, run: { ...run, planted, softer: false } };
    if (planted >= run.size) {
      next.done = run.size === 4 ? { ...state.done, four: state.done.four + 1 } : { ...state.done, two: state.done.two + 1 };
    }
    return next;
  }
  if (outcome === "loss") return { ...state, run: { ...run, tries: Math.max(0, run.tries - 1), softer: true } };
  return state;
}

/**
 * The bot the next battle meets: banner `planted`'s bot, one step gentler
 * after a loss against it (the Adventure Trail's gentler try, for a run:
 * three losses end it, so the second and third tries are kinder).
 */
export function nextFoe(run: Pick<BannerRun, "size" | "planted" | "softer">): BannerFoe {
  const f = foesFor(run.size)[run.planted];
  if (!run.softer) return f;
  // Gentler: one step down, and it plays its cards the usual way instead of
  // leading with its theme cards (S44: a theme lead found a deck with few
  // air hitters too sharply for a second try).
  return { ...f, tier: TIERS[Math.max(0, TIERS.indexOf(f.tier) - 1)], leadWith: [] };
}

/** Leave the run for good (Start over, or a finished or ended run put away). */
export function endRun(state: BannersState): BannersState {
  return { ...state, run: null };
}
