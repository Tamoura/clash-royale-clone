/**
 * Home's Battle tab in a fake DOM (S20): where the quests, the gifts saved
 * for later and the next card on the trail sit, in both editions.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AppCtx } from "../app/ctx";
import { DEFAULT_DECK, type CardId } from "../game/cards";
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
