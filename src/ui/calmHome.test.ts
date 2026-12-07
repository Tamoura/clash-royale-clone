/**
 * The calm first Home: Sandbox opens when the guided battle ends and
 * Challenges after the first trophy win, each with its own picture moment,
 * one at a time; one "More on the road" strip names only the next unlock;
 * Battle setup shows no padlocked rows; trophy battles are counted.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AppCtx } from "../app/ctx";
import { emit } from "../app/hooks";
import { DEFAULT_DECK } from "../game/cards";
import { TUTORED_KEY } from "../game/tutorial";
import { GAME_MODES } from "../match/modes";
import { FIRST_STEPS_KEY } from "../meta/firstSteps";
import { SEEN_UNLOCKS_KEY } from "../meta/unlocks";
import { installFakeDom, pressKey, type FakeDocument, type FakeElement } from "./fakeDom.testkit";
import { tr as uiTr } from "./i18n";
import { WORDS_PER_LINE, longestSentence } from "./wordCount";

// Settings and the tutorial overlay are not under test: keep their import chains out.
vi.mock("./screens/settings", () => ({ openSettings: () => {} }));
vi.mock("./tutorialOverlay", () => ({ startTutorial: () => {}, HAND_SVG: "" }));
// Auto graphics sits on Low here (the "Graphics set to Low" note's own condition).
vi.mock("../render3d/quality", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../render3d/quality")>()),
  liveQuality: () => ({ index: 99, mode: "auto" }),
}));
// Card art needs a real canvas.
vi.mock("./cardFrame", () => ({ makeCardCanvas: () => document.createElement("canvas") }));
vi.mock("../render3d/cardportraits", () => ({ cardPortrait: () => null }));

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

let doc: FakeDocument;
let store: ReturnType<typeof memStorage>;

/** Fresh modules over a fresh tablet: `init` is what localStorage holds at boot. */
async function boot(init: Record<string, string> = {}) {
  vi.resetModules();
  doc = installFakeDom();
  store = memStorage(init);
  vi.stubGlobal("localStorage", store);
  vi.stubGlobal("sessionStorage", memStorage());
  // Modules that listen on window at import time (online, the edition gate).
  vi.stubGlobal("addEventListener", () => {});
  vi.stubGlobal("removeEventListener", () => {});
  vi.stubGlobal("location", { search: "", hash: "", href: "http://localhost/", pathname: "/", hostname: "localhost", host: "localhost", protocol: "http:", origin: "http://localhost" });
  const wire = await import("./firstStepsWire");
  const frame = await import("./screens/frame");
  const setup = await import("./screens/battleSetup");
  const hooks = await import("../app/hooks");
  return { wire, frame, setup, hooks };
}

function ctxAt(trophies = 0): AppCtx {
  return {
    tr: uiTr,
    sound: {},
    meta: {
      profile: { trophies, owned: DEFAULT_DECK.slice(), gold: 0, shards: {}, levels: {}, deck: DEFAULT_DECK.slice() },
      achievements: { counters: { bestTrophies: trophies, wins: 0 } },
      season: { best: trophies },
      cardLevels: {},
      playerDeck: DEFAULT_DECK.slice(),
      gameMode: GAME_MODES[0],
      difficulty: "auto",
      towerTroop: "princess",
      abilityChoice: "rally",
    },
    openChallenges: vi.fn(),
    openDeckPicker: vi.fn(),
    openLobby: vi.fn(),
    persistProfile: () => {},
  } as unknown as AppCtx;
}

const ladderEnd = (won: boolean, extra: Record<string, unknown> = {}) =>
  ({
    kind: "ladder",
    winner: won ? "player" : "enemy",
    mySide: "player",
    myCrowns: 0,
    theirCrowns: 0,
    trophyDelta: 0,
    online: false,
    battle: {},
    replay: false,
    sandbox: false,
    ...extra,
  }) as never;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("trophy battles are counted for the first steps", () => {
  it("a brand-new tablet starts at nothing and counts only ladder battles against the computer", async () => {
    const { wire, hooks } = await boot();
    expect(wire.firstSteps()).toEqual({ battles: 0, wins: 0, veteran: false });
    hooks.emit("matchEnd", ladderEnd(true, { kind: "challenge" }));
    hooks.emit("matchEnd", ladderEnd(true, { online: true }));
    hooks.emit("matchEnd", ladderEnd(true, { sandbox: true }));
    hooks.emit("matchEnd", ladderEnd(true, { replay: true }));
    expect(wire.firstSteps().battles).toBe(0);
    hooks.emit("matchEnd", ladderEnd(false));
    hooks.emit("matchEnd", ladderEnd(true));
    expect(wire.firstSteps()).toEqual({ battles: 2, wins: 1, veteran: false });
    expect(JSON.parse(store.data[FIRST_STEPS_KEY])).toEqual({ battles: 2, wins: 1, veteran: false });
  });

  it("an older save is seeded at boot from its wins and losses, less the guided battle", async () => {
    const { wire } = await boot({
      "cr-clone-achievements": JSON.stringify({ counters: { wins: 5 } }),
      "cr-clone-losses": "3",
      "cr-clone-tutorial-paid": "1",
    });
    expect(wire.firstSteps()).toEqual({ battles: 7, wins: 4, veteran: true });
    expect(wire.seedFactsFrom(null)).toEqual({ wins: 0, losses: 0, tutorialPaid: false });
  });
});

describe("one new thing at a time", () => {
  it("before the guided battle nothing arrives; after it, Sandbox gets its own moment", async () => {
    const { frame } = await boot();
    const ctx = ctxAt(0);
    frame.toastNewUnlocks(ctx);
    expect(doc.querySelector(".um-backdrop")).toBeNull();
    expect(frame.isUnlocked(ctx, "sandbox")).toBe(false);
    // The friend-game modes are open from the start, quietly.
    expect(frame.isUnlocked(ctx, "triple")).toBe(true);
    expect(frame.isFeatureNew(ctx, "triple")).toBe(false);

    store.setItem(TUTORED_KEY, "1");
    expect(frame.isUnlocked(ctx, "sandbox")).toBe(true);
    expect(frame.isUnlocked(ctx, "challenges")).toBe(false);
    const show = vi.fn();
    frame.toastNewUnlocks(ctx, { show: { sandbox: show } });
    const m = doc.querySelector(".um-backdrop")!;
    expect(m.dataset.feature).toBe("sandbox");
    expect(m.querySelector(".um-title")!.textContent).toBe(uiTr("New: Sandbox!", "جديد: ساحة التجربة!"));
    m.querySelector(".um-show")!.click();
    expect(show).toHaveBeenCalledTimes(1);
    expect(doc.querySelector(".um-backdrop")).toBeNull();
    // Shown once: the next Home is quiet.
    frame.toastNewUnlocks(ctx);
    expect(doc.querySelector(".um-backdrop")).toBeNull();
  });

  it("Challenges arrive after the first trophy win, in a moment of their own", async () => {
    const { frame, hooks } = await boot({ [TUTORED_KEY]: "1" });
    const ctx = ctxAt(0);
    frame.toastNewUnlocks(ctx);
    (doc.querySelector(".um-later") as FakeElement).click();
    hooks.emit("matchEnd", ladderEnd(false));
    frame.toastNewUnlocks(ctx);
    expect(doc.querySelector(".um-backdrop")).toBeNull();
    hooks.emit("matchEnd", ladderEnd(true));
    expect(frame.isUnlocked(ctx, "challenges")).toBe(true);
    frame.toastNewUnlocks(ctx, { show: { challenges: () => ctx.openChallenges() } });
    const m = doc.querySelector(".um-backdrop")!;
    expect(m.dataset.feature).toBe("challenges");
    pressKey(doc, "Escape");
    expect(doc.querySelector(".um-backdrop")).toBeNull();
    expect(ctx.openChallenges).not.toHaveBeenCalled();
  });

  it("an older save that gains both at once still gets them one per visit, and none over the chest pointer", async () => {
    const { frame } = await boot({
      [TUTORED_KEY]: "1",
      [SEEN_UNLOCKS_KEY]: JSON.stringify({ toasted: [], seen: [] }),
      [FIRST_STEPS_KEY]: JSON.stringify({ battles: 3, wins: 2, veteran: true }),
    });
    const ctx = ctxAt(0);
    frame.toastNewUnlocks(ctx, { busy: true });
    expect(doc.querySelector(".um-backdrop")).toBeNull();
    frame.toastNewUnlocks(ctx);
    expect(doc.querySelector(".um-backdrop")!.dataset.feature).toBe("sandbox");
    (doc.querySelector(".um-later") as FakeElement).click();
    frame.toastNewUnlocks(ctx);
    expect(doc.querySelector(".um-backdrop")!.dataset.feature).toBe("challenges");
  });

  it("the 'Graphics set to Low' note waits for a visit to Home that nothing else has taken", async () => {
    const { frame, hooks } = await boot({ [TUTORED_KEY]: "1" });
    const gfx = await import("../render3d/gfxNote");
    gfx.registerGfxNote();
    const ctx = ctxAt(0);
    const notes = () => doc.querySelectorAll(".ui-toast").filter((t) => t.textContent === gfx.lowNoteText());
    const home = () => hooks.emit("screen", { id: "home", sceneMode: "diorama" });
    gfx.noteLowGraphics();
    hooks.emit("screen", { id: "battle", sceneMode: "battle" });

    // First Home after the battle: Sandbox's moment has it. The note waits,
    // even once the moment is closed (one thing per visit).
    frame.toastNewUnlocks(ctx);
    expect(doc.querySelector(".um-backdrop")).not.toBeNull();
    home();
    vi.advanceTimersByTime(gfx.GFX_NOTE_SETTLE_MS + 100);
    expect(notes()).toHaveLength(0);
    (doc.querySelector(".um-later") as FakeElement).click();
    vi.advanceTimersByTime(20_000);
    expect(notes()).toHaveLength(0);

    // The next visit has the first-chest pointer: still waiting.
    const hand = doc.createElement("span");
    hand.className = "home-chest-hand";
    doc.body.appendChild(hand);
    home();
    vi.advanceTimersByTime(20_000);
    expect(notes()).toHaveLength(0);
    hand.remove();

    // A calm visit, but another message is up: the note comes once it fades.
    const { toast } = await import("./components");
    toast("Unlocked: Draft!", "accent");
    home();
    vi.advanceTimersByTime(gfx.GFX_NOTE_SETTLE_MS + 100);
    expect(notes()).toHaveLength(0);
    vi.advanceTimersByTime(3000);
    expect(notes()).toHaveLength(1);
    vi.advanceTimersByTime(gfx.GFX_NOTE_MS + 1000);
    expect(notes()).toHaveLength(0);
    // Once per device.
    gfx.noteLowGraphics();
    hooks.emit("screen", { id: "battle", sceneMode: "battle" });
    home();
    for (let i = 0; i < 10; i++) {
      vi.advanceTimersByTime(1000);
      expect(notes()).toHaveLength(0);
    }
  });

  it("the note never shows on a screen other than Home", async () => {
    const { hooks } = await boot({ [TUTORED_KEY]: "1" });
    const gfx = await import("../render3d/gfxNote");
    gfx.registerGfxNote();
    gfx.noteLowGraphics();
    hooks.emit("screen", { id: "battle", sceneMode: "battle" });
    hooks.emit("screen", { id: "chests", sceneMode: "none" });
    vi.advanceTimersByTime(20_000);
    expect(doc.querySelectorAll(".ui-toast")).toHaveLength(0);
    expect(gfx.noteLook(false, false, false)).toBe("next-visit");
    expect(gfx.noteLook(true, true, false)).toBe("next-visit");
    expect(gfx.noteLook(true, false, true)).toBe("soon");
    expect(gfx.noteLook(true, false, false)).toBe("show");
  });

  it("each moment says one short line", async () => {
    const { MOMENT_WORDS, MOMENT_BUTTONS } = await import("./unlockMoments");
    for (const w of Object.values(MOMENT_WORDS)) {
      for (const t of [...w.title, ...w.line]) expect(longestSentence(t), t).toBeLessThanOrEqual(WORDS_PER_LINE);
    }
    expect(MOMENT_BUTTONS.show[0]).toBe("Show me");
  });
});

describe("More on the road, and locks that match", () => {
  it("the strip names only the next unlock and its goal", async () => {
    const { setup } = await boot();
    const ctx = ctxAt(0);
    let strip = setup.roadStrip(ctx) as unknown as FakeElement;
    expect(strip.dataset.feature).toBe("sandbox");
    store.setItem(TUTORED_KEY, "1");
    strip = setup.roadStrip(ctx) as unknown as FakeElement;
    expect(strip.dataset.feature).toBe("challenges");
    expect(strip.textContent).toContain(uiTr("Win a trophy battle", "انتصر في معركة كؤوس"));
    expect(strip.querySelectorAll(".v2-road-strip__next").length).toBe(1);
    // Everything open: no strip.
    expect(setup.roadStrip(ctxAt(99_999))).toBeNull();
  });

  it("Battle setup shows no padlocked rows: locked groups and modes are left out, the strip stands in", async () => {
    const { setup } = await boot({ [TUTORED_KEY]: "1" });
    setup.openBattleSetup(ctxAt(0));
    const sheet = doc.querySelector(".v2-setup")!;
    const groups = sheet.querySelectorAll(".v2-setup-group");
    const visible = groups.filter((g) => !g.hidden);
    // Difficulty and mode only: tower troops and King's ability wait for their arenas.
    expect(visible.length).toBe(2);
    expect(sheet.querySelectorAll(".v2-lock").length).toBe(0);
    // Modes: the ones a friend game offers, round 11's Big Finish (open from
    // the start, like Triple), and Sandbox after the guided battle; not Mirror yet.
    const modes = sheet.querySelector(".v2-setup-group--modes")!;
    const labels = modes.querySelectorAll(".ui-seg__opt").filter((b) => !b.hidden).map((b) => b.dataset.value ?? b.textContent);
    expect(labels.length).toBe(6);
    expect(sheet.querySelector(".v2-road-strip")!.dataset.feature).toBe("challenges");
  });

  it("enforcing unlocks keeps a friend-game mode a new player picked", async () => {
    const { setup } = await boot();
    const ctx = ctxAt(0);
    ctx.meta.gameMode = GAME_MODES.find((m) => m.id === "triple")!;
    setup.enforceUnlocks(ctx);
    expect(ctx.meta.gameMode.id).toBe("triple");
    ctx.meta.gameMode = GAME_MODES.find((m) => m.id === "mirror")!;
    setup.enforceUnlocks(ctx);
    expect(ctx.meta.gameMode.id).toBe("classic");
  });
});

describe("new cards arrive as normal unlocks, each with its Try it battle", () => {
  it("card info for a card with a trial offers Try it, even before it unlocks", async () => {
    await boot({ [TUTORED_KEY]: "1" });
    const { openCardInfo } = await import("./screens/cardInfo");
    const { trialFor } = await import("../game/challenges");
    const ctx = ctxAt(0);
    (ctx as unknown as { startChallenge: unknown }).startChallenge = vi.fn();
    (ctx as unknown as { closeDeckPicker: unknown }).closeDeckPicker = vi.fn();
    openCardInfo(ctx, "digger");
    const info = doc.querySelector(".v2-cardinfo")!;
    // Pictures, not a table: one cell per stat, each with a five-step bar.
    expect(info.querySelector("table")).toBeNull();
    const bars = info.querySelectorAll(".v2-ci-bar");
    expect(bars.length).toBeGreaterThan(1);
    for (const b of bars) expect(b.querySelectorAll("i").length).toBe(5);
    // Good vs / Watch out: small card pictures to tap.
    expect(info.querySelectorAll("button.cb-mini").length).toBeGreaterThan(0);
    const tryIt = info.querySelector(".v2-ci-try")!;
    expect(tryIt).not.toBeNull();
    (tryIt as FakeElement).click();
    expect(ctx.startChallenge).toHaveBeenCalledWith(trialFor("digger"));
  });

  it("a card without a trial has no Try it", async () => {
    await boot();
    const { openCardInfo } = await import("./screens/cardInfo");
    openCardInfo(ctxAt(0), "knight");
    expect(doc.querySelector(".v2-cardinfo .v2-ci-try")).toBeNull();
  });
});

// Keep the import used even when a test above is skipped.
void emit;
