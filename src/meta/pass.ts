/**
 * Crown Pass: a free monthly track (no purchases). Every crown taken in a
 * real match (ladder, events, online) fills it; each 10 crowns opens one of
 * 30 tiers, and each tier pays once. The pass is keyed by the season key
 * (calendar month): on a new month the old pass is archived and a fresh
 * one starts. Tiers the child opened but never claimed are not lost: the
 * fresh pass remembers them (`owed`) and the Season over card pays them
 * (passLeftovers, rewardsWire.ts). Stored in 'cr-clone-pass'.
 *
 * Permanent unlocks it pays (tower flair, emotes) live in their own keys so
 * the monthly reset never takes them away.
 */
import { CARDS, type CardId, type Rarity } from "../game/cards";
import type { EmoteArt } from "../ui/emoteArt";
import { defaultKV, readJson, writeJson, type KV } from "./kv";

export const PASS_KEY = "cr-clone-pass";
export const PASS_TIERS = 30;
export const CROWNS_PER_TIER = 10;
export const PASS_MAX_CROWNS = PASS_TIERS * CROWNS_PER_TIER;
/** Past passes kept for the profile's season history. */
export const PASS_ARCHIVE_MAX = 12;

export interface PassArchiveEntry {
  key: string;
  crowns: number;
  tier: number;
}

/** Tiers an earlier month's pass opened but the child never claimed. */
export interface PassOwed {
  key: string;
  tiers: number[];
}

export interface PassState {
  /** Season key (YYYY-MM) this pass belongs to. */
  key: string;
  crowns: number;
  /** Tiers already paid out. */
  claimed: number[];
  /** Earlier seasons' passes, newest first. */
  archive: PassArchiveEntry[];
  /** Earlier months' opened but unclaimed tiers, still to be paid (the Season over card). */
  owed?: PassOwed[];
}

export type PassReward =
  | { kind: "gold"; amount: number }
  /** A gift: "free" is a small gift, "rare" a big one (internal ids kept from the old chests). */
  | { kind: "chest"; chest: "free" | "rare" }
  /** Shards for one owned card the player picks from three. */
  | { kind: "shards"; amount: Record<Rarity, number> }
  /** Permanent tower decoration (setTowerFlair tier). */
  | { kind: "flair"; tier: 1 | 2 }
  /** A new in-battle emote. */
  | { kind: "emote" };

// ---- Rewards ----------------------------------------------------------------

/**
 * What tier t (1..30) pays. Every 5th tier is a big gift (it paid gems
 * before gifts); cosmetics at 10, 20 and 30.
 */
export function passRewards(t: number): PassReward[] {
  if (t < 1 || t > PASS_TIERS) return [];
  const late = t > 15;
  switch (t % 5) {
    case 0: {
      const big: PassReward = { kind: "chest", chest: "rare" };
      if (t === 10) return [big, { kind: "flair", tier: 1 }];
      if (t === 20) return [big, { kind: "emote" }];
      if (t === 30) return [big, { kind: "flair", tier: 2 }];
      return [big];
    }
    case 2:
      return [{ kind: "chest", chest: t >= 12 && t % 10 === 2 ? "rare" : "free" }];
    case 3:
      return [
        {
          kind: "shards",
          amount: late ? { common: 15, rare: 9, epic: 4, legendary: 2 } : { common: 10, rare: 6, epic: 3, legendary: 1 },
        },
      ];
    default:
      return [{ kind: "gold", amount: 40 + 10 * t }];
  }
}

/** Gold paid when a season ends: 100 plus a tenth of the season's best trophies. */
export function seasonPayout(best: number): number {
  return 100 + Math.floor(Math.max(0, best) / 10);
}

// ---- State ----------------------------------------------------------------

export function freshPass(key: string, archive: PassArchiveEntry[] = []): PassState {
  return { key, crowns: 0, claimed: [], archive };
}

/** Tiers opened by this many crowns (0..30). */
export function tierOf(crowns: number): number {
  return Math.min(PASS_TIERS, Math.floor(Math.max(0, crowns) / CROWNS_PER_TIER));
}

/** Progress toward the next tier, for the pill and the track. */
export function passProgress(state: PassState): { tier: number; into: number; need: number; maxed: boolean } {
  const tier = tierOf(state.crowns);
  if (tier >= PASS_TIERS) return { tier, into: CROWNS_PER_TIER, need: CROWNS_PER_TIER, maxed: true };
  return { tier, into: state.crowns - tier * CROWNS_PER_TIER, need: CROWNS_PER_TIER, maxed: false };
}

/** Add crowns from a finished match (capped at the end of the track). */
export function addCrowns(state: PassState, n: number): PassState {
  const add = Math.max(0, Math.floor(n));
  if (add === 0) return state;
  return { ...state, crowns: Math.min(PASS_MAX_CROWNS, state.crowns + add) };
}

/** Opened tiers not yet claimed, low to high. */
export function claimableTiers(state: PassState): number[] {
  const out: number[] = [];
  for (let t = 1; t <= tierOf(state.crowns); t++) if (!state.claimed.includes(t)) out.push(t);
  return out;
}

/** Claim tier t once. Null when it is locked or already claimed. */
export function claimTier(state: PassState, t: number): { state: PassState; rewards: PassReward[] } | null {
  if (!Number.isInteger(t) || t < 1 || t > tierOf(state.crowns) || state.claimed.includes(t)) return null;
  return {
    state: { ...state, claimed: [...state.claimed, t].sort((a, b) => a - b) },
    rewards: passRewards(t),
  };
}

/**
 * The pass for season `key`. A pass from an earlier season is archived
 * (newest first, capped) and replaced by a fresh one; `rolled` says so.
 * Its opened but unclaimed tiers move to the fresh pass's `owed` list, so
 * they are paid later, never lost.
 */
export function ensurePassSeason(state: PassState | null, key: string): { state: PassState; rolled: boolean } {
  if (!state) return { state: freshPass(key), rolled: false };
  if (state.key === key) return { state, rolled: false };
  const entry: PassArchiveEntry = { key: state.key, crowns: state.crowns, tier: tierOf(state.crowns) };
  const archive = [entry, ...state.archive.filter((a) => a.key !== state.key)].slice(0, PASS_ARCHIVE_MAX);
  const fresh = freshPass(key, archive);
  const waiting = claimableTiers(state);
  const owed = [...(state.owed ?? []), ...(waiting.length > 0 ? [{ key: state.key, tiers: waiting }] : [])];
  return { state: owed.length > 0 ? { ...fresh, owed } : fresh, rolled: true };
}

/** Everything an earlier month's unclaimed tiers pay, decided once (the Season over card shows it). */
export interface PassLeftovers {
  /** Tiers paid, all months together. */
  tiers: number;
  gold: number;
  /** Shard tiers: the default card is the first card the picker would have offered (a deck card). */
  shards: { card: CardId; n: number }[];
  /** Gift tiers, by size ("free" small, "rare" big). */
  gifts: ("free" | "rare")[];
  /** The best tower flair among them (0: none). */
  flair: number;
  /** New emotes among them. */
  emotes: number;
}

/** What `owed` tiers pay. Shard tiers go to a sensible default card (see PassLeftovers). */
export function passLeftovers(owed: readonly PassOwed[], owned: readonly CardId[], deck: readonly CardId[]): PassLeftovers {
  const out: PassLeftovers = { tiers: 0, gold: 0, shards: [], gifts: [], flair: 0, emotes: 0 };
  for (const o of owed) {
    for (const t of o.tiers) {
      out.tiers += 1;
      for (const r of passRewards(t)) {
        switch (r.kind) {
          case "gold":
            out.gold += r.amount;
            break;
          case "chest":
            out.gifts.push(r.chest);
            break;
          case "shards": {
            const card = shardChoices(owned, deck, o.key, t)[0];
            if (!card) break;
            const n = r.amount[CARDS[card].rarity];
            const same = out.shards.find((s) => s.card === card);
            if (same) same.n += n;
            else out.shards.push({ card, n });
            break;
          }
          case "flair":
            out.flair = Math.max(out.flair, r.tier);
            break;
          case "emote":
            out.emotes += 1;
            break;
        }
      }
    }
  }
  return out;
}

function sanitizePass(raw: unknown): PassState | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Partial<PassState>;
  if (typeof r.key !== "string" || !/^\d{4}-\d{2}$/.test(r.key)) return null;
  const crowns = Number(r.crowns);
  const claimed = Array.isArray(r.claimed)
    ? [...new Set(r.claimed.filter((t): t is number => Number.isInteger(t) && t >= 1 && t <= PASS_TIERS))]
    : [];
  const archive = Array.isArray(r.archive)
    ? r.archive
        .filter((a): a is PassArchiveEntry => !!a && typeof a.key === "string" && Number.isFinite(a.crowns))
        .map((a) => ({ key: a.key, crowns: Math.max(0, Math.floor(a.crowns)), tier: tierOf(a.crowns) }))
        .slice(0, PASS_ARCHIVE_MAX)
    : [];
  const owed = Array.isArray(r.owed)
    ? r.owed
        .filter((o): o is PassOwed => !!o && typeof o.key === "string" && /^\d{4}-\d{2}$/.test(o.key) && Array.isArray(o.tiers))
        .map((o) => ({
          key: o.key,
          tiers: [...new Set(o.tiers.filter((t): t is number => Number.isInteger(t) && t >= 1 && t <= PASS_TIERS))].sort((a, b) => a - b),
        }))
        .filter((o) => o.tiers.length > 0)
        .slice(0, PASS_ARCHIVE_MAX)
    : [];
  const state: PassState = {
    key: r.key,
    crowns: Number.isFinite(crowns) ? Math.min(PASS_MAX_CROWNS, Math.max(0, Math.floor(crowns))) : 0,
    claimed: claimed.sort((a, b) => a - b),
    archive,
  };
  if (owed.length > 0) state.owed = owed;
  return state;
}

/** The saved pass for season `key` (rolled over if it belongs to an older month). */
export function loadPass(key: string, kv: KV | null = defaultKV()): PassState {
  const saved = sanitizePass(readJson<unknown>(PASS_KEY, null, kv));
  const { state, rolled } = ensurePassSeason(saved, key);
  if (rolled || !saved) savePass(state, kv);
  return state;
}

export function savePass(state: PassState, kv: KV | null = defaultKV()): void {
  writeJson(PASS_KEY, state, kv);
}

// ---- Shard picks --------------------------------------------------------------

function hash(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/**
 * Three owned cards to pick shards for at tier t: deck cards first, then
 * the rest of the collection, in a seeded order (stable per season and tier,
 * so reopening the picker offers the same three).
 */
export function shardChoices(owned: readonly CardId[], deck: readonly CardId[], key: string, t: number): CardId[] {
  const known = owned.filter((id) => id in CARDS && id !== "champion");
  const rank = (id: CardId): number => hash(`${key}#${t}#${id}`);
  const inDeck = known.filter((id) => deck.includes(id)).sort((a, b) => rank(a) - rank(b));
  const rest = known.filter((id) => !deck.includes(id)).sort((a, b) => rank(a) - rank(b));
  // Mix: two from the deck and one from the collection when both exist.
  const picks = [...inDeck.slice(0, rest.length > 0 ? 2 : 3), ...rest.slice(0, 1)];
  for (const id of [...inDeck, ...rest]) {
    if (picks.length >= 3) break;
    if (!picks.includes(id)) picks.push(id);
  }
  return picks.slice(0, 3);
}

// ---- Permanent unlocks ------------------------------------------------------

export const FLAIR_KEY = "cr-clone-tower-flair";
export const EMOTES_UNLOCKED_KEY = "cr-clone-emotes-unlocked";

/** A Crown Pass emote: its stable id, its drawn picture and its name. */
export interface PassEmote {
  id: string;
  /** The picture (ui/emoteArt.ts), the same on every tablet. */
  art: EmoteArt;
  /** Its name, for the tray button and the "New emote" note: [English, Arabic]. */
  name: readonly [string, string];
}

/**
 * Emotes the pass can unlock, in unlock order. Ids are stable (they are what
 * 'cr-clone-emotes-unlocked' keeps, so an emote won stays won); the pictures
 * may be redrawn. Round 8 (S08) drew them all in the game's own style and
 * gave two of them kinder pictures under their old ids: "fire" is now a
 * kite and "muscle" a rosette. "star" is a sun (the game draws no stars).
 */
export const PASS_EMOTES: readonly PassEmote[] = [
  { id: "crown", art: "crown", name: ["Crown", "تاج"] },
  { id: "clap", art: "clap", name: ["Clapping", "تصفيق"] },
  { id: "fire", art: "kite", name: ["Kite", "طائرة ورقية"] },
  { id: "muscle", art: "rosette", name: ["Rosette", "وسام"] },
  { id: "star", art: "sun", name: ["Sunshine", "شمس"] },
  { id: "handshake", art: "handshake", name: ["Good game!", "مباراة جميلة!"] },
];

export function towerFlairUnlocked(kv: KV | null = defaultKV()): number {
  const n = readJson<number>(FLAIR_KEY, 0, kv);
  return typeof n === "number" && Number.isFinite(n) ? Math.max(0, Math.min(2, Math.floor(n))) : 0;
}

export function unlockTowerFlair(tier: number, kv: KV | null = defaultKV()): number {
  const next = Math.max(towerFlairUnlocked(kv), Math.max(0, Math.min(2, Math.floor(tier))));
  writeJson(FLAIR_KEY, next, kv);
  return next;
}

export function emotesUnlocked(kv: KV | null = defaultKV()): string[] {
  const raw = readJson<unknown>(EMOTES_UNLOCKED_KEY, [], kv);
  const ids = new Set(PASS_EMOTES.map((e) => e.id));
  return Array.isArray(raw) ? [...new Set(raw.filter((x): x is string => typeof x === "string" && ids.has(x)))] : [];
}

/** The next emote a pass would unlock (null when all are owned). */
export function nextPassEmote(kv: KV | null = defaultKV()): PassEmote | null {
  const have = new Set(emotesUnlocked(kv));
  return PASS_EMOTES.find((e) => !have.has(e.id)) ?? null;
}

/** Unlock the next pass emote; returns it, or null when all are owned. */
export function unlockNextEmote(kv: KV | null = defaultKV()): PassEmote | null {
  const next = nextPassEmote(kv);
  if (next) writeJson(EMOTES_UNLOCKED_KEY, [...emotesUnlocked(kv), next.id], kv);
  return next;
}

/** The unlocked emotes, in unlock order, for the in-battle tray. */
export function unlockedPassEmotes(kv: KV | null = defaultKV()): PassEmote[] {
  const have = new Set(emotesUnlocked(kv));
  return PASS_EMOTES.filter((e) => have.has(e.id));
}
