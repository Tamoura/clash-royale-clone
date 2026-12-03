/**
 * The one save conversion of the gifts round: an old profile (made before
 * gifts) becomes a gift profile, once, and nothing the child earned is lost.
 *
 * - Gems turn into gold at GEM_GOLD each (economy.ts says why that rate).
 * - Every chest in the four old slots becomes a gift on the shelf, whatever
 *   its timer said (a chest mid-timer was already earned). A Wooden chest
 *   becomes a small gift, a Rare one a big gift; what is inside is decided
 *   now and saved with it (gifts.ts), so the child sees it before opening.
 * - A free chest that was ready to claim becomes a small gift too.
 * - Draft run chests waiting in the rewards inbox become big gifts.
 * - The old keys (gems, chest slots, the free chest's time, the legendary
 *   counter, the chests-earned counter) are cleared afterwards.
 *
 * Quests and the Crown Pass need no rewrite here: the quest loader keeps
 * every quest a save holds (quests.ts), and a pass from an earlier month is
 * paid out through the Season over card when the month changes (pass.ts
 * passLeftovers, rewardsWire.ts).
 *
 * Safe to run again: the gift state's `conv` record is written first, in
 * one write, with the gold the profile must hold as an absolute number;
 * finishing (writing that gold, clearing the old keys) can repeat after a
 * crash without paying twice. A save that already has the record is left
 * alone. A pasted save code from before gifts has no record (applySave
 * removes keys the code lacks), so it is converted the same way on the
 * reload that follows; saveCode.summarize runs this on a copy, so the
 * confirm screen shows the gold the save will really have.
 */
import { ACHIEVEMENTS_STORAGE_KEY } from "./achievements";
import { GEM_GOLD } from "./economy";
import { earnGift, freshGifts, readGifts, saveGifts, type GiftProfile, type GiftSize, type GiftState } from "./gifts";
import { readJson, removeKey, writeJson, type KV } from "./kv";
import { STORAGE_KEYS, loadProfile } from "./progress";

/** The keys of the old chest and gem economy, read once here. */
export const OLD_KEYS = {
  gems: "cr-clone-gems",
  chests: "cr-clone-chests",
  freeChestAt: "cr-clone-free-chest-at",
  legendaryPity: "cr-clone-legendary-pity",
  chestsEarned: "cr-clone-chests-earned",
} as const;

/** The rewards inbox (rewardsWire.ts): its old Draft run chests become gifts. */
export const INBOX_KEY = "cr-clone-reward-inbox";

interface OldSlot {
  rarity: "free" | "rare";
}

/** The chests in an old slot list (any timer), in slot order. */
export function oldChests(raw: unknown): OldSlot[] {
  if (!Array.isArray(raw)) return [];
  const out: OldSlot[] = [];
  for (const s of raw.slice(0, 8)) {
    if (!s || typeof s !== "object") continue;
    const r = (s as { rarity?: unknown }).rarity;
    if (r === "free" || r === "rare") out.push({ rarity: r });
  }
  return out;
}

const sizeOf = (r: "free" | "rare"): GiftSize => (r === "rare" ? "big" : "small");

function readInt(kv: KV, key: string): number {
  try {
    const n = parseInt(kv.getItem(key) ?? "", 10);
    return Number.isFinite(n) && n > 0 ? n : 0;
  } catch {
    return 0;
  }
}

/** Chests the child has opened (the achievements counter): the first gift's new card follows it. */
function chestsOpened(kv: KV): number {
  const a = readJson<{ counters?: { chests?: unknown } } | null>(ACHIEVEMENTS_STORAGE_KEY, null, kv);
  const n = Number(a?.counters?.chests);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

export interface ConvertResult {
  /** The conversion ran now (false: it had run before, or there was nothing to convert). */
  ran: boolean;
  gemsToGold: number;
  gifts: number;
}

/** Write the target gold, clear the old keys and the inbox's chests, then mark it done. */
function finish(kv: KV, state: GiftState): void {
  const conv = state.conv;
  if (!conv || conv.done) return;
  if (conv.gems > 0) {
    try {
      kv.setItem(STORAGE_KEYS.gold, String(conv.gold));
    } catch {
      return; // storage full: try again next time (the record holds the target)
    }
  }
  for (const k of Object.values(OLD_KEYS)) removeKey(k, kv);
  const inbox = readJson<unknown>(INBOX_KEY, null, kv);
  if (Array.isArray(inbox) && inbox.some((i) => i && typeof i === "object" && (i as { kind?: unknown }).kind === "chest")) {
    writeJson(INBOX_KEY, inbox.filter((i) => !(i && typeof i === "object" && (i as { kind?: unknown }).kind === "chest")), kv);
  }
  saveGifts({ ...state, conv: { ...conv, done: true } }, kv);
}

/**
 * Convert an old profile in `kv` (localStorage, or a copy of a pasted
 * save) to gifts. Run it before the profile is loaded. `now` decides
 * whether the old free chest was ready.
 */
export function convertOldSave(kv: KV, now: number): ConvertResult {
  const none: ConvertResult = { ran: false, gemsToGold: 0, gifts: 0 };
  const existing = readGifts(kv);
  if (existing?.conv) {
    finish(kv, existing); // a conversion cut off half way finishes; a done one is left alone
    return none;
  }
  const base: GiftState = existing ?? freshGifts();
  // A profile from before the meta shell (or a brand-new one) has no gems
  // or chests: loadProfile starts it fresh. Just record that it is done.
  if (kv.getItem(STORAGE_KEYS.migrated) !== "1") {
    saveGifts({ ...base, conv: { v: 1, gems: 0, gold: 0, gifts: 0, done: true } }, kv);
    return none;
  }

  const profile = loadProfile(kv);
  const p: GiftProfile = { trophies: profile.trophies, owned: profile.owned, deck: profile.deck };
  let state: GiftState = { ...base, made: Math.max(base.made, chestsOpened(kv)) };
  let gifts = 0;
  const add = (size: GiftSize, from: "saved" | "free" | "draft"): void => {
    state = earnGift(state, size, from, p).state;
    gifts += 1;
  };

  for (const c of oldChests(readJson<unknown>(OLD_KEYS.chests, null, kv))) add(sizeOf(c.rarity), "saved");

  // The free chest: ready (never claimed, or its four hours were up) means it was waiting.
  const freeAt = readInt(kv, OLD_KEYS.freeChestAt);
  if (freeAt <= now) add("small", "free");

  const inbox = readJson<unknown>(INBOX_KEY, null, kv);
  if (Array.isArray(inbox)) {
    for (const i of inbox) {
      if (i && typeof i === "object" && (i as { kind?: unknown }).kind === "chest") {
        add(sizeOf((i as { rarity?: unknown }).rarity === "rare" ? "rare" : "free"), "draft");
      }
    }
  }

  const gems = readInt(kv, OLD_KEYS.gems);
  const gold = profile.gold + gems * GEM_GOLD;
  state = { ...state, conv: { v: 1, gems, gold, gifts, done: false } };
  saveGifts(state, kv); // the commit point: from here on it never runs again
  const saved = readGifts(kv);
  if (!saved?.conv) return none; // storage full: nothing changed, the next boot tries again
  finish(kv, saved);
  return { ran: true, gemsToGold: gems * GEM_GOLD, gifts };
}
