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
 * crash without paying twice. A pasted save code from before gifts has no
 * record (applySave removes keys the code lacks), so it is converted the
 * same way on the reload that follows; saveCode.summarize runs this on a
 * copy, so the confirm screen shows the gold the save will really have.
 *
 * Old keys that come back: a tab of an older build left open over the
 * update still holds the profile it read before the conversion, and writes
 * it back (its gold without the gem gold, its gems, its chest list) the
 * next time it saves. So every boot looks for old keys again after the
 * conversion is done (`reclaim`): gems that came back turn into gold on top
 * of the gold there is now, once; chests beyond the ones already turned
 * into gifts (`conv.slots`) and Draft run chests in the inbox become gifts;
 * the rest is cleared. It keeps the same record-first rule (`conv.back`).
 * main.ts also nudges older tabs to reload right after a conversion
 * (nudgeOlderTabs), so this is the fallback.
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

/**
 * The save backup slot (saveCode.ts SAVE_BACKUP_KEY; saveCode imports this
 * file, so the name is repeated here and a test keeps the two the same).
 */
export const BACKUP_SLOT_KEY = "cr-clone-save-backup";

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
  /** The conversion (or a pass over old keys that came back) ran now (false: nothing to do). */
  ran: boolean;
  gemsToGold: number;
  gifts: number;
}

const isChestItem = (i: unknown): boolean => !!i && typeof i === "object" && (i as { kind?: unknown }).kind === "chest";

/** The Draft run chests waiting in the inbox, by kind. */
function inboxChests(kv: KV): ("free" | "rare")[] {
  const inbox = readJson<unknown>(INBOX_KEY, null, kv);
  if (!Array.isArray(inbox)) return [];
  return inbox.filter(isChestItem).map((i) => ((i as { rarity?: unknown }).rarity === "rare" ? "rare" : "free"));
}

/** Clear the old keys and the inbox's chests (never throws). */
function clearOld(kv: KV): void {
  for (const k of Object.values(OLD_KEYS)) removeKey(k, kv);
  const inbox = readJson<unknown>(INBOX_KEY, null, kv);
  if (Array.isArray(inbox) && inbox.some(isChestItem)) {
    writeJson(INBOX_KEY, inbox.filter((i) => !isChestItem(i)), kv);
  }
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
  clearOld(kv);
  saveGifts({ ...state, conv: { ...conv, done: true } }, kv);
}

/** Finish a pass over old keys that came back: the same steps as `finish`, under `conv.back`. */
function finishBack(kv: KV, state: GiftState): void {
  const conv = state.conv;
  const back = conv?.back;
  if (!conv || !back || back.done) return;
  if (back.gems > 0) {
    try {
      kv.setItem(STORAGE_KEYS.gold, String(back.gold));
    } catch {
      return; // storage full: the record holds the target for the next boot
    }
  }
  clearOld(kv);
  saveGifts({ ...state, conv: { ...conv, back: { ...back, done: true } } }, kv);
}

/** A key with something in it (a store that cannot remove leaves "" behind). */
function present(kv: KV, key: string): boolean {
  try {
    const v = kv.getItem(key);
    return v !== null && v !== "";
  } catch {
    return false;
  }
}

/**
 * After the conversion: old keys an older build wrote back (see the file
 * comment). Gems turn into gold on top of the gold there is now (that
 * tab's gold never had the gem gold in it); chests beyond the ones already
 * turned into gifts, and Draft run chests in the inbox, become gifts.
 * Nothing that was converted once is paid again.
 */
function reclaim(kv: KV, state: GiftState): ConvertResult {
  const none: ConvertResult = { ran: false, gemsToGold: 0, gifts: 0 };
  const conv = state.conv;
  if (!conv?.done) return none;
  if (conv.back && !conv.back.done) {
    finishBack(kv, state); // a pass cut off half way finishes; it never pays twice
    return none;
  }
  const drafts = inboxChests(kv);
  if (!Object.values(OLD_KEYS).some((k) => present(kv, k)) && drafts.length === 0) return none;

  const gems = readInt(kv, OLD_KEYS.gems);
  const listed = oldChests(readJson<unknown>(OLD_KEYS.chests, null, kv));
  const had = conv.slots ?? { free: 0, rare: 0 };
  const seen = { free: 0, rare: 0 };
  const extra: ("free" | "rare")[] = [];
  for (const c of listed) {
    seen[c.rarity] += 1;
    if (seen[c.rarity] > had[c.rarity]) extra.push(c.rarity);
  }
  if (gems === 0 && extra.length === 0 && drafts.length === 0) {
    clearOld(kv); // empty slots, a zero gem count, a free chest's time: nothing to pay
    return none;
  }

  const profile = loadProfile(kv);
  const p: GiftProfile = { trophies: profile.trophies, owned: profile.owned, deck: profile.deck };
  let next: GiftState = state;
  let gifts = 0;
  for (const r of extra) {
    next = earnGift(next, sizeOf(r), "saved", p).state;
    gifts += 1;
  }
  for (const r of drafts) {
    next = earnGift(next, sizeOf(r), "draft", p).state;
    gifts += 1;
  }
  const slots = { free: Math.max(had.free, seen.free), rare: Math.max(had.rare, seen.rare) };
  const back = { n: (conv.back?.n ?? 0) + 1, gems, gold: profile.gold + gems * GEM_GOLD, gifts, done: false };
  saveGifts({ ...next, conv: { ...conv, slots, back } }, kv); // the commit point, as in the conversion
  const saved = readGifts(kv);
  if (!saved?.conv?.back || saved.conv.back.done || saved.conv.back.n !== back.n) return none; // storage full: next boot
  finishBack(kv, saved);
  return { ran: true, gemsToGold: gems * GEM_GOLD, gifts };
}

/**
 * Right after a conversion on this tablet: make tabs of an older build
 * that are still open reload (into this build) before they write their
 * old profile back. Since the save backup round, every build reloads when
 * another tab changes the backup slot ('cr-clone-save-backup'), so this
 * touches the slot and leaves it as it was: the same text with a space
 * added and then taken off again, or, with no backup, a mark that is
 * removed at once. Any Undo copy stays exactly as it was. Builds older
 * than the backup slot do not listen; `reclaim` covers them.
 */
export function nudgeOlderTabs(kv: KV): void {
  try {
    const was = kv.getItem(BACKUP_SLOT_KEY);
    if (was === null) {
      kv.setItem(BACKUP_SLOT_KEY, "{}");
      if (kv.removeItem) kv.removeItem(BACKUP_SLOT_KEY);
      else kv.setItem(BACKUP_SLOT_KEY, "");
    } else {
      kv.setItem(BACKUP_SLOT_KEY, `${was} `);
      kv.setItem(BACKUP_SLOT_KEY, was);
    }
  } catch {
    // storage full or blocked: the older tab's write-back is caught at the next boot (reclaim)
  }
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
    if (!existing.conv.done) {
      finish(kv, existing); // a conversion cut off half way finishes, without paying twice
      return none;
    }
    return reclaim(kv, existing); // done: only old keys an older tab wrote back since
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

  const slots = { free: 0, rare: 0 };
  for (const c of oldChests(readJson<unknown>(OLD_KEYS.chests, null, kv))) {
    slots[c.rarity] += 1;
    add(sizeOf(c.rarity), "saved");
  }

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
  state = { ...state, conv: { v: 1, gems, gold, gifts, done: false, slots } };
  saveGifts(state, kv); // the commit point: from here on it never runs again
  const saved = readGifts(kv);
  if (!saved?.conv) return none; // storage full: nothing changed, the next boot tries again
  finish(kv, saved);
  return { ran: true, gemsToGold: gems * GEM_GOLD, gifts };
}
