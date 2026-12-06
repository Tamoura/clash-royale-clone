/**
 * The four tabs (S20) in a fake DOM: one small dot, never a number, never
 * on the tab the child is on; and Play a friend beside Battle.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AppCtx } from "../app/ctx";
import { DEFAULT_DECK } from "../game/cards";
import { GAME_MODES } from "../match/modes";
import { installFakeDom, type FakeDocument, type FakeElement } from "./fakeDom.testkit";

// Settings and the tutorial overlay are not under test: keep their import chains out.
vi.mock("./screens/settings", () => ({ openSettings: () => {} }));
vi.mock("./tutorialOverlay", () => ({ startTutorial: () => {}, HAND_SVG: "" }));
vi.mock("./cardFrame", () => ({ makeCardCanvas: () => document.createElement("canvas") }));
vi.mock("../render3d/cardportraits", () => ({ cardPortrait: () => null }));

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

let doc: FakeDocument;
let uiTr: (en: string, ar: string) => string = (en) => en;

/** Fresh modules over a fresh Classic tablet (`init` is what localStorage holds). */
async function boot(init: Record<string, string> = {}) {
  vi.resetModules();
  doc = installFakeDom();
  vi.stubGlobal("localStorage", memStorage({ "cr-clone-arena-theme": "normal", ...init }));
  vi.stubGlobal("sessionStorage", memStorage());
  vi.stubGlobal("addEventListener", () => {});
  vi.stubGlobal("removeEventListener", () => {});
  vi.stubGlobal("location", { search: "", hash: "", href: "http://localhost/", pathname: "/", hostname: "localhost", host: "localhost", protocol: "http:", origin: "http://localhost" });
  uiTr = (await import("./i18n")).tr;
  const frame = await import("./screens/frame");
  const home = await import("./screens/home");
  return { frame, home };
}

function ctxWith(deck = DEFAULT_DECK.slice(), owned = DEFAULT_DECK.slice()): AppCtx {
  return {
    tr: uiTr,
    sound: {},
    meta: {
      profile: { trophies: 0, owned, gold: 0, shards: {}, levels: {}, deck },
      achievements: { counters: { bestTrophies: 0, wins: 0 }, claimed: [] },
      season: { best: 0, key: "2026-12", history: [] },
      quests: { date: "", active: [], progress: {}, claimed: [] },
      cardLevels: {},
      playerDeck: deck,
      gameMode: GAME_MODES[0],
      difficulty: "auto",
      towerTroop: "princess",
      abilityChoice: "rally",
    },
    openDeckPicker: vi.fn(),
    openLobby: vi.fn(),
    persistProfile: () => {},
  } as unknown as AppCtx;
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const tab = (nav: FakeElement, id: string): FakeElement => nav.querySelector(`.home-tab[data-tab="${id}"]`)!;
const dot = (nav: FakeElement, id: string): FakeElement => tab(nav, id).querySelector(".dq-tab-badge")!;

describe("the tab bar", () => {
  it("has four tabs, Cards, Battle, Trail and Me, and no Shop", async () => {
    const { frame } = await boot();
    const nav = frame.buildTabBar(ctxWith(), "battle", () => {}) as unknown as FakeElement;
    const tabs = nav.querySelectorAll(".home-tab");
    expect(tabs.map((b) => b.dataset.tab)).toEqual(["cards", "battle", "events", "profile"]);
    expect(nav.querySelector('.home-tab[data-tab="shop"]')).toBeNull();
    expect(tab(nav, "battle").classList.contains("active")).toBe(true);
    expect(tab(nav, "battle").getAttribute("aria-current")).toBe("page");
  });

  it("shows one small dot, never a number, and never on the tab the child is on", async () => {
    const { frame } = await boot();
    const ctx = ctxWith();
    const nav = frame.buildTabBar(ctx, "battle", () => {}) as unknown as FakeElement;
    frame.paintTabBadges(ctx, nav as unknown as HTMLElement, { cards: true, battle: true, events: true, profile: false });
    // On Battle: Battle's own dot stays hidden, even with something to collect there.
    expect(dot(nav, "battle").hidden).toBe(true);
    expect(tab(nav, "battle").classList.contains("has-badge")).toBe(false);
    expect(dot(nav, "events").hidden).toBe(false);
    expect(dot(nav, "profile").hidden).toBe(true);
    for (const id of ["cards", "battle", "events", "profile"]) expect(dot(nav, id).textContent).toBe("");
    // The spoken label says there is something to collect, with no count.
    expect(tab(nav, "events").getAttribute("aria-label")).toBe("Trail: something to collect");
    expect(tab(nav, "profile").getAttribute("aria-label")).toBeNull();
    // Moving to Trail: its dot goes, Battle's comes.
    tab(nav, "battle").classList.remove("active");
    tab(nav, "events").classList.add("active");
    frame.paintTabBadges(ctx, nav as unknown as HTMLElement, { cards: false, battle: true, events: true, profile: false });
    expect(dot(nav, "events").hidden).toBe(true);
    expect(dot(nav, "battle").hidden).toBe(false);
  });

  it("lights Battle for a quest to collect, from the real counts", async () => {
    const { frame } = await boot();
    const ctx = ctxWith();
    const today = new Date();
    const key = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
    const quests = await import("../meta/quests");
    const q = quests.loadQuests(key);
    const id = q.active[0];
    const def = quests.questDef(id)!;
    ctx.meta.quests = { ...q, progress: { ...q.progress, [id]: def.target } };
    // On a sub-screen (no tab lit) the Battle dot shows.
    const nav = frame.buildTabBar(ctx, null, () => {}) as unknown as FakeElement;
    expect(dot(nav, "battle").hidden).toBe(false);
    expect(dot(nav, "cards").hidden).toBe(true);
  });
});

describe("Play a friend beside Battle", () => {
  it("opens the friend lobby with a playable deck", async () => {
    const { home } = await boot();
    const ctx = ctxWith();
    const b = home.friendButton(ctx) as unknown as FakeElement;
    expect(b.textContent).toContain("Play a friend");
    b.click();
    expect(ctx.openLobby).toHaveBeenCalledTimes(1);
    expect(ctx.openDeckPicker).not.toHaveBeenCalled();
  });

  it("says why when the deck holds the Champion (bot battles only)", async () => {
    const { home } = await boot();
    const deck = [...DEFAULT_DECK.slice(0, 7), "champion"] as typeof DEFAULT_DECK;
    const ctx = ctxWith(deck, deck);
    const b = home.friendButton(ctx) as unknown as FakeElement;
    expect(b.getAttribute("aria-disabled")).toBe("true");
    b.click();
    expect(ctx.openLobby).not.toHaveBeenCalled();
    expect(doc.querySelectorAll(".ui-toast").map((t) => t.textContent)).toContain("Your Champion is for bot battles only");
  });

  it("a deck that cannot be played opens the deck editor, as Battle does", async () => {
    const { home } = await boot();
    const ctx = ctxWith(DEFAULT_DECK.slice(), DEFAULT_DECK.slice(0, 4));
    (home.friendButton(ctx) as unknown as FakeElement).click();
    expect(ctx.openLobby).not.toHaveBeenCalled();
    expect(ctx.openDeckPicker).toHaveBeenCalledWith({ mode: "battle" });
  });
});

describe("the quiet NEW on Family turns and Watch again (round 10)", () => {
  for (const ed of ["normal", "arabic"] as const) {
    it(`${ed}: each tile says NEW, standing still, until its screen is first opened; then never again`, async () => {
      const { home } = await boot({ "cr-clone-arena-theme": ed });
      const ctx = { ...ctxWith(), openFamily: vi.fn(), openWatch: vi.fn() } as unknown as AppCtx;
      const word = ed === "arabic" ? "جديد" : "NEW";
      for (const make of [home.familyTile, home.watchTile]) {
        const mark = (make(ctx) as unknown as FakeElement).querySelector(".v2-new") as FakeElement;
        expect(mark.textContent).toBe(word);
        expect(mark.className).toContain("v2-new--quiet");
      }
      const seen = await import("../meta/tilesSeen");
      seen.markTileSeen("family");
      expect((home.familyTile(ctx) as unknown as FakeElement).querySelector(".v2-new")).toBeNull();
      expect((home.watchTile(ctx) as unknown as FakeElement).querySelector(".v2-new")).not.toBeNull();
      seen.markTileSeen("watch");
      expect((home.watchTile(ctx) as unknown as FakeElement).querySelector(".v2-new")).toBeNull();
      // A tap still opens the screen (which is what clears the mark).
      (home.watchTile(ctx) as unknown as FakeElement).click();
      expect(ctx.openWatch).toHaveBeenCalledTimes(1);
    });
  }
});

describe("Battle stays whole on a tablet while the first gift is brought into view (round 10)", () => {
  // Measured on a 1024 x 768 tablet right after the guided battle (ddbfdfe):
  // the panel 346-696, Battle 369-445 in the left column, the first gift's
  // shelf 665-743 in the right one. The panel scrolled 55 px and Battle
  // sat half under the arena's name card.
  const panel = { top: 346, bottom: 696, left: 0, right: 1024 };
  const battle = { top: 369, bottom: 445, left: 20, right: 502 };
  const shelf = { top: 665, bottom: 743, left: 522, right: 1000 };

  it("beside Battle, the panel scrolls no further than keeps Battle whole", async () => {
    const { home } = await boot();
    const by = home.shelfScrollBy(shelf, panel, battle);
    expect(by).toBe(battle.top - panel.top - 8);
    expect(battle.top - by).toBeGreaterThanOrEqual(panel.top);
    // Without Battle to keep, it would have scrolled the whole shelf into view.
    expect(home.shelfScrollBy(shelf, panel, null)).toBe(743 - 696 + 8);
  });

  it("in one column (a phone), the shelf comes into view as before; a shelf already in view stays put", async () => {
    const { home } = await boot();
    const phoneBattle = { top: 145, bottom: 213, left: 12, right: 378 };
    const phoneShelf = { top: 600, bottom: 700, left: 12, right: 378 };
    expect(home.shelfScrollBy(phoneShelf, { top: 130, bottom: 650, left: 0, right: 390 }, phoneBattle)).toBe(700 - 650 + 8);
    expect(home.shelfScrollBy({ ...shelf, bottom: 680 }, panel, battle)).toBe(0);
  });
});
