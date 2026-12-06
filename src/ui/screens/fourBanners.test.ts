/**
 * Four Banners (S41) on screen: the Trail tile (from 16 cards; Four
 * Banners from 32), the run screen (start, the decks, the next bot,
 * Battle!), the swap sheet (a card in another banner shows its flag and
 * changes places), and a run battle from its start to its results card and
 * Play again's words. Both editions; every line short.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AppCtx, BannerBattle } from "../../app/ctx";
import { TUTORED_KEY } from "../../game/tutorial";
import type { BattleState } from "../../game/battle";
import type { CardId } from "../../game/cards";
import { ARENAS } from "../../meta/arenas";
import { BANNERS_KEY, decksValid, type BannersState } from "../../meta/fourBanners";
import { installFakeDom, type FakeDocument, type FakeElement } from "../fakeDom.testkit";
import { WORDS_PER_LINE, longestSentence } from "../wordCount";

vi.mock("../cardFrame", () => ({ makeCardCanvas: () => document.createElement("canvas") }));
vi.mock("./settings", () => ({ openSettings: () => {} }));
vi.mock("../tutorialOverlay", () => ({ startTutorial: () => {}, HAND_SVG: "" }));
vi.mock("../../render3d/cardportraits", () => ({ cardPortrait: () => null }));
vi.mock("../../render3d/scene3d", () => ({ setTowerLooks: () => {}, setTowerFlair: () => {} }));
// The screen frame (top bar, tab bar) is not under test: a plain root with the body.
vi.mock("./frame", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./frame")>()),
  mountSubscreen: (ctx: AppCtx, o: { id: string; title: string; build: (b: HTMLElement) => void }) => {
    const root = document.createElement("div");
    root.dataset.screen = o.id;
    root.dataset.title = o.title;
    const body = document.createElement("div");
    body.className = "v2-screen-body";
    root.appendChild(body);
    o.build(body);
    (ctx.pickerRoot as unknown as FakeElement).replaceChildren(root as unknown as FakeElement);
    return { root, body };
  },
}));

function memStorage(init: Record<string, string> = {}): Storage & { data: Record<string, string> } {
  const data: Record<string, string> = { ...init };
  return {
    data,
    get length() {
      return Object.keys(data).length;
    },
    key: (i: number) => Object.keys(data)[i] ?? null,
    getItem: (k: string) => data[k] ?? null,
    setItem: (k: string, v: string) => void (data[k] = String(v)),
    removeItem: (k: string) => void delete data[k],
    clear: () => Object.keys(data).forEach((k) => delete data[k]),
  } as Storage & { data: Record<string, string> };
}

const ALL: CardId[] = ARENAS.flatMap((a) => a.unlocks);
const UP_TO_CASTLE: CardId[] = ARENAS.slice(0, 8).flatMap((a) => a.unlocks); // 33 cards

let doc: FakeDocument;
let host: FakeElement;
let store: ReturnType<typeof memStorage>;
let uiTr: (en: string, ar: string) => string = (en) => en;

function ctxWith(owned: CardId[]): AppCtx & { starts: BannerBattle[] } {
  const starts: BannerBattle[] = [];
  const ctx = {
    tr: uiTr,
    sound: {},
    pickerRoot: host,
    hud: { dismiss: vi.fn() },
    meta: {
      profile: { trophies: 1700, owned, gold: 0, shards: {}, levels: {}, deck: owned.slice(0, 8) },
      achievements: { counters: { bestTrophies: 1700, wins: 0 } },
      season: { best: 1700 },
      cardLevels: {},
      playerDeck: owned.slice(0, 8),
    },
    starts,
    closeDeckPicker: vi.fn(),
    openHome: vi.fn(),
    showPicker: vi.fn(),
    startBanners: (b: BannerBattle) => void starts.push(b),
    openBanners: vi.fn(),
  };
  ctx.openBanners = vi.fn(() => screen.openFourBanners(ctx as unknown as AppCtx));
  return ctx as unknown as AppCtx & { starts: BannerBattle[] };
}

let screen: typeof import("./fourBanners");

async function load(init: Record<string, string> = {}, edition: "normal" | "arabic" = "normal") {
  vi.resetModules();
  doc = installFakeDom();
  host = doc.createElement("div");
  doc.body.appendChild(host);
  store = memStorage({ [TUTORED_KEY]: "1", "cr-clone-arena-theme": edition, ...init });
  vi.stubGlobal("localStorage", store);
  vi.stubGlobal("sessionStorage", memStorage());
  vi.stubGlobal("addEventListener", () => {});
  vi.stubGlobal("removeEventListener", () => {});
  vi.stubGlobal("location", { search: "", hash: "", href: "http://localhost/", pathname: "/", hostname: "localhost", host: "localhost", protocol: "http:", origin: "http://localhost" });
  screen = await import("./fourBanners");
  const wire = await import("../fourBannersWire");
  const hooks = await import("../../app/hooks");
  const slots = await import("../../app/slots");
  uiTr = (await import("../i18n")).tr;
  return { screen, wire, hooks, slots };
}

const state = (): BannersState => JSON.parse(store.data[BANNERS_KEY]);
const toasts = () => doc.querySelectorAll(".ui-toast").map((t) => t.textContent).join(" | ");
const deckCards = (i: number) => doc.querySelectorAll(`.fb-deck[data-banner="${i}"] .fb-card`).map((c) => c.dataset.card);

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("the Trail tile", () => {
  it("waits for 16 cards, shows Two Banners until 32, then Four Banners, NEW until opened", async () => {
    await load();
    expect(screen.bannersTile(ctxWith(ALL.slice(0, 15)))).toBeNull();
    const two = screen.bannersTile(ctxWith(ALL.slice(0, 16)))!;
    expect(two.querySelector("b")!.textContent).toBe("Two Banners");
    expect(two.querySelector(".v2-new")).not.toBeNull();
    const c = ctxWith(ALL.slice(0, 32));
    expect(screen.bannersTile(c)!.querySelector("b")!.textContent).toBe("Four Banners");
    screen.bannersTile(c)!.click();
    expect(c.openBanners).toHaveBeenCalled();
    expect(screen.bannersTile(c)!.querySelector(".v2-new")).toBeNull();
  });
});

describe("the run screen", () => {
  it("with no run: what a run is in short lines, and Start for each open size", async () => {
    await load();
    const c = ctxWith(UP_TO_CASTLE);
    screen.openFourBanners(c);
    const lines = doc.querySelectorAll(".fb-intro-lines li").map((l) => l.textContent!);
    expect(lines).toHaveLength(4);
    for (const l of lines) expect(longestSentence(l), l).toBeLessThanOrEqual(WORDS_PER_LINE);
    expect(lines.join(" ")).not.toMatch(/hurry|timer|left today|ends|buy|gem/i);
    expect(doc.querySelectorAll(".fb-start").map((b) => b.dataset.size)).toEqual(["4", "2"]);
  });

  it("with fewer than 32 cards: only Two Banners, and how many cards open Four Banners", async () => {
    await load();
    screen.openFourBanners(ctxWith(ALL.slice(0, 20)));
    expect(doc.querySelectorAll(".fb-start").map((b) => b.dataset.size)).toEqual(["2"]);
    expect(doc.querySelector(".fb-later")!.textContent).toBe("Four Banners opens at 32 cards. You have 20.");
  });

  it("Start builds four decks with no card twice; Battle! plays Banner 1's deck against the first bot", async () => {
    await load();
    const c = ctxWith(UP_TO_CASTLE);
    screen.openFourBanners(c);
    (doc.querySelector('.fb-start[data-size="4"]') as FakeElement).click();
    const s = state();
    expect(s.run!.size).toBe(4);
    expect(decksValid(s.run!.decks, 4)).toBe(true);
    expect(doc.querySelectorAll(".fb-deck")).toHaveLength(4);
    expect(deckCards(0)).toEqual(s.run!.decks[0]);
    expect(doc.querySelector(".fb-deck.is-next")!.dataset.banner).toBe("0");
    expect(doc.querySelector(".fb-next")!.dataset.foe).toBe("swift-4");
    expect(doc.querySelector(".fb-tries span")!.textContent).toBe("3 tries left");
    (doc.querySelector(".fb-go") as FakeElement).click();
    expect(c.starts).toHaveLength(1);
    expect(c.starts[0]).toMatchObject({ runId: 1, index: 0, deck: s.run!.decks[0] });
    expect(c.starts[0].foe.id).toBe("swift-4");
  });

  it("a card from another banner shows that banner's flag and number, and the two change places", async () => {
    await load();
    const c = ctxWith(UP_TO_CASTLE);
    screen.openFourBanners(c);
    (doc.querySelector('.fb-start[data-size="4"]') as FakeElement).click();
    const before = state().run!;
    (doc.querySelector('.fb-deck[data-banner="1"] .fb-card[data-slot="2"]') as FakeElement).click();
    expect(doc.querySelector(".ui-sheet__title")!.textContent).toContain("Swap: ");
    // The one free card first, then Banners 1, 3 and 4, each with its flag.
    expect(doc.querySelectorAll(".fb-swap-group").map((g) => g.dataset.group)).toEqual(["free", "banner-0", "banner-2", "banner-3"]);
    const theirs = before.decks[3][4];
    const tile = doc.querySelector(`.fb-swap-group[data-group="banner-3"] .fb-card[data-card="${theirs}"]`) as FakeElement;
    expect(tile.querySelector(".fb-tag")!.textContent).toBe("4");
    expect(tile.getAttribute("aria-label")).toContain("in Banner 4: they swap");
    tile.click();
    const after = state().run!;
    expect(after.decks[1][2]).toBe(theirs);
    expect(after.decks[3][4]).toBe(before.decks[1][2]);
    expect(decksValid(after.decks, 4)).toBe(true);
    expect(toasts()).toContain("The two cards swapped.");
    expect(deckCards(1)[2]).toBe(theirs); // the screen shows it at once
  });

  it("a planted banner's cards stay: shown, but a tap only says why", async () => {
    await load();
    const c = ctxWith(UP_TO_CASTLE);
    screen.openFourBanners(c);
    (doc.querySelector('.fb-start[data-size="4"]') as FakeElement).click();
    const s = state();
    store.setItem(BANNERS_KEY, JSON.stringify({ ...s, run: { ...s.run!, planted: 1 } }));
    screen.openFourBanners(c);
    expect(doc.querySelectorAll('.fb-deck[data-banner="0"] button')).toHaveLength(0);
    (doc.querySelector('.fb-deck[data-banner="1"] .fb-card') as FakeElement).click();
    const planted = doc.querySelector('.fb-swap-group[data-group="banner-0"]')!;
    expect(planted.classList.contains("is-planted")).toBe(true);
    (planted.querySelector(".fb-card") as FakeElement).click();
    expect(toasts()).toContain("A planted banner keeps its cards.");
    expect(state().run!.decks).toEqual(s.run!.decks);
  });

  it("End this run asks first, then the run is gone and Start is back", async () => {
    await load();
    const c = ctxWith(UP_TO_CASTLE);
    screen.openFourBanners(c);
    (doc.querySelector('.fb-start[data-size="2"]') as FakeElement).click();
    expect(state().run!.size).toBe(2);
    (doc.querySelector(".fb-leave") as FakeElement).click();
    expect(state().run).not.toBeNull(); // nothing yet: the question is up
    const ok = doc.querySelectorAll(".ui-modal .ui-btn").find((b) => b.textContent === "End run") as FakeElement;
    ok.click();
    await vi.runAllTimersAsync();
    expect(state().run).toBeNull();
    expect(doc.querySelectorAll(".fb-start")).toHaveLength(2);
  });
});

function fakeBattle(): BattleState {
  return { result: null, events: [] } as unknown as BattleState;
}

describe("a run battle, start to result", () => {
  async function playOne(winner: "player" | "enemy" | "draw", setup?: (s: BannersState) => BannersState) {
    const m = await load();
    const c = ctxWith(UP_TO_CASTLE);
    // A reward line registered before the run's card: the card still comes first.
    m.slots.registerResultExtra((e) => (e.kind === "banners" ? (document.createElement("p") as unknown as HTMLElement) : null));
    m.wire.registerFourBanners(c);
    screen.openFourBanners(c);
    (doc.querySelector('.fb-start[data-size="4"]') as FakeElement).click();
    if (setup) store.setItem(BANNERS_KEY, JSON.stringify(setup(state())));
    expect(screen.startBannerBattle(c)).toBe(true);
    const b = c.starts[c.starts.length - 1];
    m.wire.noteBannerBattle(b);
    const battle = fakeBattle();
    m.hooks.emit("matchStart", { kind: "banners", battle, mySide: "player", online: false, replay: false });
    const end = { kind: "banners" as const, winner, mySide: "player" as const, myCrowns: 1, theirCrowns: 0, trophyDelta: 0, online: false, battle, replay: false, sandbox: false };
    m.hooks.emit("matchEnd", end);
    const extras = m.slots.resultExtras(end);
    return { ...m, c, extras, end };
  }

  it("a win plants the banner; the card says so and names the next bot; Play again reads Next battle", async () => {
    const { wire, extras } = await playOne("player");
    expect(state().run).toMatchObject({ planted: 1, tries: 3 });
    const card = extras.find((e) => e.classList.contains("fb-result"))!;
    expect(extras[0]).toBe(card); // above the reward lines: seen without scrolling
    expect(card.textContent).toContain("Banner 1 planted!");
    expect(card.textContent).toContain("Next: Wall Bot");
    expect(wire.bannersAgainLabel()).toBe("Next battle");
  });

  it("a loss uses a try and says how many are left; Play again reads Try again and meets the same bot", async () => {
    const { wire, extras, c } = await playOne("enemy");
    expect(state().run).toMatchObject({ planted: 0, tries: 2 });
    expect(extras.find((e) => e.classList.contains("fb-result"))!.textContent).toContain("2 tries left");
    // The next try is gentler, and the card says so.
    expect(extras.find((e) => e.classList.contains("fb-result"))!.textContent).toContain("Next try is gentler. Or swap some cards.");
    expect(wire.bannersAgainLabel()).toBe("Try again");
    const before = c.starts[c.starts.length - 1];
    wire.bannersAgain(c);
    expect(c.starts[c.starts.length - 1]).toMatchObject({ index: 0 });
    // The same bot, one step gentler (meta/fourBanners.ts nextFoe).
    expect(c.starts[c.starts.length - 1].foe.id).toBe(before.foe.id);
    expect(before.foe.tier).toBe("easy");
    expect(c.starts[c.starts.length - 1].foe.tier).toBe("rookie");
  });

  it("a draw uses no try", async () => {
    const { extras } = await playOne("draw");
    expect(state().run).toMatchObject({ planted: 0, tries: 3 });
    expect(extras.find((e) => e.classList.contains("fb-result"))!.textContent).toContain("A draw uses no try.");
  });

  it("the last try lost: the run is over, and Play again opens the screen with New run", async () => {
    const { wire, extras, c } = await playOne("enemy", (s) => ({ ...s, run: { ...s.run!, planted: 2, tries: 1 } }));
    expect(state().run).toMatchObject({ planted: 2, tries: 0 });
    expect(extras.find((e) => e.classList.contains("fb-result"))!.textContent).toContain("You planted 2 banners. Well done!");
    expect(wire.bannersAgainLabel()).toBe("My banners");
    const n = c.starts.length;
    wire.bannersAgain(c);
    expect(c.starts).toHaveLength(n);
    expect(c.hud.dismiss).toHaveBeenCalled();
    expect(doc.querySelector(".fb-over")).not.toBeNull();
    expect(doc.querySelector(".fb-new-run")).not.toBeNull();
  });

  it("the last banner: the run is won, its looks are earned (first time) and the wardrobe has them", async () => {
    const { extras } = await playOne("player", (s) => ({ ...s, run: { ...s.run!, planted: 3 } }));
    expect(state().done).toEqual({ two: 0, four: 1 });
    const card = extras.find((e) => e.classList.contains("fb-result"))!;
    expect(card.textContent).toContain("All four banners planted!");
    expect(card.textContent).toContain("New looks in your Tower wardrobe!");
    const { ownedIn } = await import("../../meta/wardrobe");
    const { wardrobeFacts } = await import("./wardrobe");
    const facts = wardrobeFacts(ctxWith(UP_TO_CASTLE));
    expect(ownedIn("banner", facts).map((l) => l.id)).toEqual(expect.arrayContaining(["pennants", "quarters"]));
    expect(ownedIn("trim", facts).map((l) => l.id)).toContain("emerald");
    screen.openFourBanners(ctxWith(UP_TO_CASTLE));
    expect(doc.querySelector(".fb-won .fb-looks")!.textContent).toBe("Looks for your towers: Emerald, Pennants, Four squares");
  });

  it("another battle (a ladder one) gets no card and changes nothing", async () => {
    const m = await load();
    const c = ctxWith(UP_TO_CASTLE);
    m.wire.registerFourBanners(c);
    const battle = fakeBattle();
    m.hooks.emit("matchStart", { kind: "ladder", battle, mySide: "player", online: false, replay: false });
    const end = { kind: "ladder" as const, winner: "player" as const, mySide: "player" as const, myCrowns: 1, theirCrowns: 0, trophyDelta: 30, online: false, battle, replay: false, sandbox: false };
    m.hooks.emit("matchEnd", end);
    expect(m.slots.resultExtras(end).some((e) => e.classList.contains("fb-result"))).toBe(false);
    expect(store.data[BANNERS_KEY]).toBeUndefined();
  });

  it("with less motion the banner does not drop in", async () => {
    const { extras } = await playOne("player");
    const card = extras.find((e) => e.classList.contains("fb-result"))!;
    expect(card.innerHTML).toContain("fb-fresh");
    const prefs = await import("../prefs");
    prefs.setPrefs({ reduceMotion: "on" } as never);
    const { wire } = { wire: await import("../fourBannersWire") };
    const still = wire.bannerResultCard(wire.lastBannerResult()!)!;
    expect(still.classList.contains("is-still")).toBe(true);
  });
});

describe("telling the child", () => {
  it("a run size that opens later gets one Unlocked toast on Home", async () => {
    const m = await load({ [BANNERS_KEY]: JSON.stringify({ v: 1, run: null, done: { two: 0, four: 0 }, started: 0, toasted: [2], opened: [2] }) });
    const c = ctxWith(ALL.slice(0, 32));
    m.wire.registerFourBanners(c);
    m.hooks.emit("screen", { id: "home", sceneMode: "diorama" });
    await vi.advanceTimersByTimeAsync(1000);
    expect(toasts()).toContain("Unlocked: Four Banners!");
    expect(state().toasted).toEqual([2, 4]);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(toasts()).not.toContain("Unlocked");
    m.hooks.emit("screen", { id: "home", sceneMode: "diorama" });
    await vi.advanceTimersByTimeAsync(2000);
    expect(toasts()).not.toContain("Unlocked"); // once only
  });

  it("a child who already had the cards gets no toast: the tile is simply there, NEW", async () => {
    const m = await load();
    const c = ctxWith(ALL);
    m.wire.registerFourBanners(c);
    m.hooks.emit("screen", { id: "home", sceneMode: "diorama" });
    await vi.advanceTimersByTimeAsync(2000);
    expect(toasts()).not.toContain("Unlocked");
    expect(state().toasted).toEqual([2, 4]);
    expect(screen.bannersTile(c)!.querySelector(".v2-new")).not.toBeNull();
  });
});

describe("in the Golden Age", () => {
  it("speaks Arabic with counts that agree, and every line stays short", async () => {
    await load({}, "arabic");
    const t = uiTr;
    expect(screen.triesWords(t, 3)).toBe("بقيت ٣ محاولات");
    expect(screen.triesWords(t, 2)).toBe("بقيت محاولتان");
    expect(screen.triesWords(t, 1)).toBe("بقيت محاولة واحدة");
    expect(screen.triesWords(t, 0)).toBe("لم تبقَ محاولات");
    expect(screen.plantedWords(t, 2)).toBe("غرست رايتين. أحسنت!");
    expect(screen.plantedWords(t, 3)).toBe("غرست ٣ رايات. أحسنت!");
    // The lane picture's name: the label first, then the numbers (never «٢ رايات»).
    expect(screen.laneWords(t, 1, 2)).toBe("دربك: الرايات المغروسة ١ من ٢");
    expect(screen.laneWords(t, 3, 4)).toBe("دربك: الرايات المغروسة ٣ من ٤");
    const c = ctxWith(UP_TO_CASTLE);
    screen.openFourBanners(c);
    expect(doc.querySelector(".v2-screen-body")!.parentElement!.dataset.title).toBe("أربع رايات");
    expect(doc.querySelector(".fb-intro-lines")!.textContent).toContain("لديك ٣ محاولات. العب متى شئت.");
    (doc.querySelector('.fb-start[data-size="4"]') as FakeElement).click();
    expect(doc.querySelector(".fb-next b")!.textContent).toBe("روبوت خاطف");
    expect(doc.querySelector('.fb-deck[data-banner="0"] .fb-deck-head b')!.textContent).toBe("الراية ١");
  });

  it("every word of the screen, the bots and the results keeps to eight words a line, in both languages", async () => {
    await load();
    const { foeWords } = await import("../../content/bannerFoes");
    const words = [...screen.bannersWords(), ...foeWords()];
    for (const [en, ar] of words) {
      expect(longestSentence(en), en).toBeLessThanOrEqual(WORDS_PER_LINE);
      expect(longestSentence(ar), ar).toBeLessThanOrEqual(WORDS_PER_LINE);
    }
  });
});
