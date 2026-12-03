/**
 * Home's Battle tab in a fake DOM (S20, S31, S32): where the quests, the
 * gifts saved for later and the next card on the trail sit, the shelf's
 * gifts and its See all link (the only way from Home to the Gifts screen),
 * and the next card's goal, in both editions.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AppCtx } from "../app/ctx";
import { DECK, DEFAULT_DECK, type CardId } from "../game/cards";
import { GAME_MODES } from "../match/modes";
import { installFakeDom, type FakeElement } from "./fakeDom.testkit";

// Settings, the tutorial overlay, card pictures and the reveal are not under test.
vi.mock("./screens/settings", () => ({ openSettings: () => {} }));
vi.mock("./tutorialOverlay", () => ({ startTutorial: () => {}, HAND_SVG: "" }));
vi.mock("./cardFrame", () => ({ makeCardCanvas: () => document.createElement("canvas") }));
vi.mock("../render3d/cardportraits", () => ({ cardPortrait: () => null }));
vi.mock("./screens/chestReveal", () => ({ playChestReveal: async () => {}, buzz: () => {}, rewardSound: () => {} }));

function memStorage(init: Record<string, string> = {}): Storage {
  const data: Record<string, string> = { ...init };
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

type Edition = "normal" | "arabic";

/** Fresh modules over a tablet in `edition` holding `init`. */
async function boot(edition: Edition, init: Record<string, string> = {}) {
  vi.resetModules();
  installFakeDom();
  vi.stubGlobal("localStorage", memStorage({ "cr-clone-arena-theme": edition, ...init }));
  vi.stubGlobal("sessionStorage", memStorage());
  vi.stubGlobal("addEventListener", () => {});
  vi.stubGlobal("removeEventListener", () => {});
  vi.stubGlobal("requestAnimationFrame", () => 0);
  vi.stubGlobal("location", { search: "", hash: "", href: "http://localhost/", pathname: "/", hostname: "localhost", host: "localhost", protocol: "http:", origin: "http://localhost" });
  const i18n = await import("./i18n");
  const home = await import("./screens/home");
  const chests = await import("./screens/chests");
  const gifts = await import("../meta/gifts");
  const slots = await import("../app/slots");
  const names = await import("../render/cardNames");
  return { tr: i18n.tr, home, chests, gifts, slots, names };
}

function ctxWith(tr: AppCtx["tr"], owned: CardId[] = DEFAULT_DECK.slice(), trophies = 0): AppCtx {
  const deck = DEFAULT_DECK.slice();
  const ctx = {
    tr,
    sound: {},
    meta: {
      profile: { trophies, owned, gold: 100, shards: {}, levels: {}, deck },
      achievements: { counters: { bestTrophies: 0, wins: 0, chests: 0 }, claimed: [] },
      season: { best: 0, key: "2026-12", history: [] },
      quests: { date: "", active: [], progress: {}, claimed: [] },
      cardLevels: {},
      playerDeck: deck,
      gameMode: GAME_MODES[0],
      difficulty: "auto",
      towerTroop: "princess",
      abilityChoice: "rally",
    },
    openChests: vi.fn(),
    openDeckPicker: vi.fn(),
    openLobby: vi.fn(),
    persistProfile: vi.fn(),
  } as unknown as AppCtx;
  return ctx;
}

/** Three gifts on the shelf, made the way a win makes them. */
async function threeGifts(): Promise<Record<string, string>> {
  vi.resetModules();
  const gifts = await import("../meta/gifts");
  const p = { trophies: 0, owned: DEFAULT_DECK.slice(), deck: DEFAULT_DECK.slice() };
  let s = gifts.freshGifts();
  for (const size of ["big", "small", "small"] as const) s = gifts.earnGift(s, size, "win", p).state;
  return { [gifts.GIFTS_KEY]: JSON.stringify(s) };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const cols = (panel: FakeElement): { a: FakeElement; b: FakeElement } => ({
  a: panel.querySelector(".v2-col--a")!,
  b: panel.querySelector(".v2-col--b")!,
});

describe("the Battle tab's two columns (a tablet; a phone shows a, then b)", () => {
  for (const edition of ["normal", "arabic"] as const) {
    it(`${edition}: the quests head the second column, beside Battle, with the shelf and the next card under them`, async () => {
      const { tr, home, slots } = await boot(edition, await threeGifts());
      // A payout waiting (the Season over card fills this slot): it stays beside Battle.
      const off = slots.registerHomeSlot("battle-top", (host) => {
        const card = document.createElement("section");
        card.className = "rw-inbox";
        host.appendChild(card);
      });
      const panel = document.createElement("div") as unknown as FakeElement;
      home.battleTab(ctxWith(tr), panel as unknown as HTMLElement, () => {});
      off();
      const { a, b } = cols(panel);
      expect(b.children.map((c) => c.className.split(" ").find((k) => ["quest-board", "rw-shelf", "rw-goal"].includes(k)) ?? c.className)).toEqual([
        "quest-board",
        "rw-shelf",
        "rw-goal",
      ]);
      expect(a.children.map((c) => c.className)).toEqual(["home-play-row", "v2-setup-row", "rw-inbox"]);
      expect(a.querySelector(".quest-board")).toBeNull();
    });
  }
});

describe("Saved for later on Home (S31)", () => {
  it("holds every gift waiting, with its count; See all opens the Gifts screen", async () => {
    const { tr, home } = await boot("normal", await threeGifts());
    const ctx = ctxWith(tr);
    const panel = document.createElement("div") as unknown as FakeElement;
    home.battleTab(ctx, panel as unknown as HTMLElement, () => {});
    const shelf = panel.querySelector(".rw-shelf")!;
    expect(shelf.querySelectorAll(".rw-shelf__gift")).toHaveLength(3);
    expect(shelf.querySelector(".rw-shelf__count")!.textContent).toBe("3 gifts");
    expect(shelf.querySelector(".rw-shelf__head")!.textContent).toContain("Saved for later");
    shelf.querySelector(".rw-shelf__all")!.click();
    expect(ctx.openChests).toHaveBeenCalledTimes(1);
  });

  it("a tap opens that gift: it is paid into the profile and leaves the shelf", async () => {
    const { tr, chests, gifts } = await boot("normal", await threeGifts());
    const ctx = ctxWith(tr);
    const redraw = vi.fn();
    const shelf = chests.giftShelf(ctx, redraw, () => {}) as unknown as FakeElement;
    const first = shelf.querySelectorAll(".rw-shelf__gift")[0];
    const id = first.dataset.gift;
    const gift = gifts.loadGifts().shelf.find((g) => g.id === id)!;
    first.click();
    await vi.waitFor(() => expect(redraw).toHaveBeenCalled());
    expect(gifts.loadGifts().shelf.map((g) => g.id)).not.toContain(id);
    expect(gifts.loadGifts().shelf).toHaveLength(2);
    expect(ctx.meta.profile.gold).toBe(100 + gift.gold);
    expect(ctx.persistProfile).toHaveBeenCalled();
    // Drawn again, the shelf holds the other two.
    expect((chests.giftShelf(ctx, redraw) as unknown as FakeElement).querySelectorAll(".rw-shelf__gift")).toHaveLength(2);
  });

  it("is not drawn when no gift waits", async () => {
    const { tr, chests } = await boot("normal");
    expect(chests.giftShelf(ctxWith(tr), () => {}, () => {})).toBeNull();
  });

  it("Golden Age: the shelf's words and count are in Arabic, read right to left", async () => {
    const { tr, chests } = await boot("arabic", await threeGifts());
    const shelf = chests.giftShelf(ctxWith(tr), () => {}, () => {}) as unknown as FakeElement;
    expect(shelf.dir).toBe("rtl");
    expect(shelf.querySelector(".rw-shelf__head")!.textContent).toContain("محفوظة لوقت لاحق");
    expect(shelf.querySelector(".rw-shelf__count")!.textContent).toBe("٣ هدايا");
    expect(shelf.querySelector(".rw-shelf__all")!.textContent).toBe("عرض الكل");
  });
});

describe("Next card on your trail (S32)", () => {
  for (const edition of ["normal", "arabic"] as const) {
    it(`${edition}: names the trail's next card and how many gifts away it is`, async () => {
      const { tr, chests, gifts, names } = await boot(edition, await threeGifts());
      // Three gifts made, the first brought a card: two steps on the way to the next.
      const state = gifts.loadGifts();
      const ctx = ctxWith(tr, DEFAULT_DECK.slice(), 1300);
      const goal = gifts.trailGoal(state, 1300, ctx.meta.profile.owned)!;
      expect("gifts" in goal).toBe(true);
      const box = chests.nextCardGoal(ctx) as unknown as FakeElement;
      expect(box).not.toBeNull();
      expect(box.querySelector("b")!.textContent).toBe(names.cardDisplayName(goal.card));
      const n = (goal as { gifts: number }).gifts;
      const when = box.querySelector(".rw-goal__when")!.textContent;
      if (edition === "normal") {
        expect(box.querySelector("small")!.textContent).toBe("Next card on your trail");
        expect(when).toBe(n === 1 ? "It comes in your next gift!" : `It comes in ${n} gifts.`);
      } else {
        expect(box.dir).toBe("rtl");
        expect(box.querySelector("small")!.textContent).toBe("البطاقة التالية في طريقك");
        expect(when).toMatch(n === 1 ? /^تأتي في هديتك القادمة!$/ : /^تأتي بعد .+\.$/);
      }
      expect(box.getAttribute("aria-label")).toContain(names.cardDisplayName(goal.card));
    });
  }

  it("is not drawn once every card is found", async () => {
    const { tr, chests } = await boot("normal");
    const all = [...DECK] as CardId[];
    expect(chests.nextCardGoal(ctxWith(tr, all, 9000))).toBeNull();
  });

  it("a card the arena has not opened yet: the trophies that open it", async () => {
    const { tr, chests, gifts } = await boot("normal");
    // Practice Meadow with its cards owned and a gift already made: the next card waits for an arena.
    const ctx = ctxWith(tr, DEFAULT_DECK.slice(), 0);
    localStorage.setItem(gifts.GIFTS_KEY, JSON.stringify({ ...gifts.freshGifts(), made: 1 }));
    const goal = gifts.trailGoal(gifts.loadGifts(), 0, ctx.meta.profile.owned)!;
    expect("trophies" in goal).toBe(true);
    const box = chests.nextCardGoal(ctx) as unknown as FakeElement;
    expect(box.querySelector(".rw-goal__when")!.textContent).toBe(`Reach ${(goal as { trophies: number }).trophies.toLocaleString("en-US")} trophies to find it.`);
    expect(box.querySelector(".rw-goal__dots")).toBeNull();
  });
});
