/**
 * The rewards inbox (inbox.ts): a payout is never dropped. After a clock
 * change the same month can roll over twice while its first Season over
 * card still waits; the second card's Crown Pass leftovers (their gifts
 * already on the shelf, their tiers already forgotten by the pass) must
 * still be shown and paid.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_DECK } from "../game/cards";
import { INBOX_KEY, loadInbox, pushInbox, takeInbox, type InboxItem } from "./inbox";
import { passLeftovers } from "./pass";
import type { SeasonLeft } from "./seasonGifts";

function memStorage(): Storage {
  const data: Record<string, string> = {};
  return {
    get length() {
      return Object.keys(data).length;
    },
    key: (i: number) => Object.keys(data)[i] ?? null,
    getItem: (k: string) => data[k] ?? null,
    setItem: (k: string, v: string) => void (data[k] = String(v)),
    removeItem: (k: string) => void delete data[k],
    clear: () => Object.keys(data).forEach((k) => delete data[k]),
  } as Storage;
}

beforeEach(() => vi.stubGlobal("localStorage", memStorage()));
afterEach(() => vi.unstubAllGlobals());

const left = (tiers: number[], giftIds: string[]): SeasonLeft => ({
  ...passLeftovers([{ key: "2026-12", tiers }], DEFAULT_DECK, DEFAULT_DECK),
  months: ["2026-12"],
  giftIds,
});

describe("the rewards inbox", () => {
  it("the same month rolled over twice: both Season over cards wait, with their own leftovers", () => {
    // 15 Dec: the clock jumps to Jan 2000; December's card (10 tiers) waits uncollected.
    const first: InboxItem = { id: "season-2026-12", kind: "season", key: "2026-12", best: 1290, gold: 229, left: left([3, 4, 5, 6, 7, 8, 9, 10, 11, 12], ["g7", "g8"]) };
    pushInbox(first);
    // The clock comes back, the child fills December's fresh pass, and the real January rolls December over again.
    const second: InboxItem = { id: "season-2026-12", kind: "season", key: "2026-12", best: 1145, gold: 207, left: left([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], ["g11", "g12"]) };
    pushInbox(second);
    const waiting = loadInbox();
    expect(waiting.map((i) => i.id)).toEqual(["season-2026-12", "season-2026-12-2"]);
    expect(waiting.map((i) => (i.kind === "season" ? i.gold : 0))).toEqual([229, 207]);
    expect(waiting[1].left?.giftIds).toEqual(["g11", "g12"]);
    expect(waiting[1].left?.gold).toBe(second.left!.gold);
    // Collecting one leaves the other.
    takeInbox("season-2026-12");
    expect(loadInbox().map((i) => i.id)).toEqual(["season-2026-12-2"]);
    // A third roll of the same month gets its own id too.
    pushInbox({ ...second, id: "season-2026-12" });
    pushInbox({ ...second, id: "season-2026-12" });
    expect(loadInbox().map((i) => i.id)).toEqual(["season-2026-12-2", "season-2026-12", "season-2026-12-3"]);
  });

  it("a different month or a pass payout keeps its own id", () => {
    pushInbox({ id: "season-2026-11", kind: "season", key: "2026-11", best: 900, gold: 190 });
    pushInbox({ id: "pass-2026-10", kind: "pass", left: { ...left([10], []), months: ["2026-10"] } });
    expect(loadInbox().map((i) => i.id)).toEqual(["season-2026-11", "pass-2026-10"]);
    expect(JSON.parse(localStorage.getItem(INBOX_KEY)!)).toHaveLength(2);
  });
});
