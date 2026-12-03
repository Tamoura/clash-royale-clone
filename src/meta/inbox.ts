/**
 * The rewards inbox: payouts that wait on Home (the Battle tab) until the
 * child taps Collect. Its own small module so the tab bar can see whether
 * one waits (screens/frame.ts) without loading the reward screens;
 * meta/rewardsWire.ts fills it and draws its cards.
 *
 * Storage key owned here: 'cr-clone-reward-inbox'.
 */
import { readJson, writeJson } from "./kv";
import type { SeasonLeft } from "./seasonGifts";

export const INBOX_KEY = "cr-clone-reward-inbox";

/**
 * A payout waiting on the Battle tab. "season": the month changed (with the
 * pass tiers it left, if any). "pass": earlier months' pass tiers found
 * without a month change (an old save). Old Draft run chests ("chest") are
 * turned into gifts by giftConvert.ts and never shown here.
 */
export type InboxItem =
  | { id: string; kind: "season"; key: string; best: number; gold: number; left?: SeasonLeft }
  | { id: string; kind: "pass"; left: SeasonLeft };

export function loadInbox(): InboxItem[] {
  const raw = readJson<unknown>(INBOX_KEY, []);
  return Array.isArray(raw)
    ? raw.filter(
        (x): x is InboxItem =>
          !!x &&
          typeof x === "object" &&
          typeof (x as InboxItem).id === "string" &&
          ((x as InboxItem).kind === "season" || ((x as InboxItem).kind === "pass" && !!(x as { left?: unknown }).left)),
      )
    : [];
}

/**
 * Add a payout. Its gifts are already on the shelf and its pass tiers
 * already forgotten by the pass, so it is never dropped: an id already
 * waiting (the same month rolled over twice after the tablet's clock was
 * changed, with the first card not yet collected) gets a fresh one
 * ("season-2026-12-2").
 */
export function pushInbox(item: InboxItem): void {
  const raw = readJson<unknown>(INBOX_KEY, []);
  const items = Array.isArray(raw) ? raw : [];
  const taken = new Set(items.map((i) => (i && typeof i === "object" ? (i as InboxItem).id : null)));
  let id = item.id;
  for (let n = 2; taken.has(id); n++) id = `${item.id}-${n}`;
  writeJson(INBOX_KEY, [...items, { ...item, id }]);
}

/** Remove an inbox item (after it was paid). */
export function takeInbox(id: string): void {
  const raw = readJson<unknown>(INBOX_KEY, []);
  if (!Array.isArray(raw)) return;
  writeJson(INBOX_KEY, raw.filter((i) => !(i && typeof i === "object" && (i as InboxItem).id === id)));
}
