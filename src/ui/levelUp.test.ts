/**
 * A real level-up moment (round 4, S35): upgrading a card in its card info
 * sheet plays the upgrade's own rising chime (not the coin chime), the card
 * hops in a ring of gold beads, the new level and the numbers that grew swell in
 * green, and with reduced motion a still "Level 2!" stamp shows instead.
 * The moment is over in under 1.2 s, a tap ends it (and only ends it), and
 * no card goes past today's top level.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AppCtx } from "../app/ctx";
import { DEFAULT_DECK, type CardId } from "../game/cards";
import { GAME_MODES } from "../match/modes";
import { MAX_CARD_LEVEL } from "../meta/economy";
import { cardStatsAtLevel } from "../render/cardinfo";
import { FakeEvent, installFakeDom, type FakeDocument, type FakeElement } from "./fakeDom.testkit";
import { LEVEL_UP_MS, BEAD_COUNT, grownStats, beadRing } from "./levelUp";
// Vitest blanks stylesheet imports (even ?raw), so the CSS is read from disk.
// @ts-expect-error -- "node:fs" has no type declarations here; Vitest runs in Node.
import { readFileSync } from "node:fs";

const levelCss: string = readFileSync(new URL("./styles/levelUp.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const homeCss: string = readFileSync(new URL("./styles/home.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
/** The declarations of the rule whose selector list is exactly `selector`. */
function cssRule(css: string, selector: string): Record<string, string> {
  const m = new RegExp(`(?:^|})\\s*${selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*\\{([^}]*)\\}`).exec(css);
  if (!m) throw new Error(`no rule ${selector}`);
  const out: Record<string, string> = {};
  for (const d of m[1].split(";")) {
    const i = d.indexOf(":");
    if (i > 0) out[d.slice(0, i).trim()] = d.slice(i + 1).trim();
  }
  return out;
}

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

type Tr = (en: string, ar: string) => string;
let tr: Tr;

/** A fresh tablet in one edition ("normal" is Classic), with reduced motion on or off. */
async function boot(reduceMotion: "on" | "off" = "off", edition: "normal" | "arabic" = "normal") {
  vi.resetModules();
  doc = installFakeDom();
  vi.stubGlobal("localStorage", memStorage({ "cr-clone-settings": JSON.stringify({ reduceMotion }), "cr-clone-arena-theme": edition }));
  vi.stubGlobal("sessionStorage", memStorage());
  vi.stubGlobal("addEventListener", () => {});
  vi.stubGlobal("removeEventListener", () => {});
  vi.stubGlobal("location", { search: "", hash: "", href: "http://localhost/", pathname: "/", hostname: "localhost", host: "localhost", protocol: "http:", origin: "http://localhost" });
  tr = (await import("./i18n")).tr;
  return import("./screens/cardInfo");
}

function ctxFor(id: CardId, level: number, gold: number, shards: number) {
  const sound = { levelUp: vi.fn(), claim: vi.fn(), uiTap: vi.fn() };
  const ctx = {
    tr,
    sound,
    meta: {
      profile: { trophies: 400, owned: DEFAULT_DECK.slice(), chests: [], gold, gems: 0, shards: { [id]: shards }, levels: { [id]: level }, deck: DEFAULT_DECK.slice() },
      achievements: { counters: { bestTrophies: 400, wins: 3 } },
      season: { best: 400 },
      cardLevels: { [id]: level },
      playerDeck: DEFAULT_DECK.slice(),
      gameMode: GAME_MODES[0],
      difficulty: "auto",
      towerTroop: "princess",
      abilityChoice: "rally",
    },
    persistProfile: () => {},
    closeDeckPicker: vi.fn(),
    startChallenge: vi.fn(),
  } as unknown as AppCtx;
  return { ctx, sound };
}

const sheet = () => doc.querySelector(".v2-cardinfo") as FakeElement;
const upgradeButton = () => doc.querySelector(".v2-cardinfo .v2-ci-upgrade") as FakeElement | null;
const levelOf = (ctx: AppCtx, id: CardId) => ctx.meta.cardLevels[id];

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("the level-up moment's parts", () => {
  it("a ring of gold beads all the way round, a short burst", () => {
    const ring = beadRing();
    expect(ring).toHaveLength(BEAD_COUNT);
    const angles = ring.map((s) => ((Math.atan2(s.y, s.x) * 180) / Math.PI + 360) % 360).sort((a, b) => a - b);
    for (let i = 1; i < angles.length; i++) expect(angles[i] - angles[i - 1]).toBeLessThanOrEqual(360 / BEAD_COUNT + 20);
    for (const s of ring) {
      expect(s.delay).toBeLessThan(200);
      // Each ends outside the 104 px card.
      expect(Math.max(Math.abs(s.x), Math.abs(s.y))).toBeGreaterThan(52);
    }
    expect(LEVEL_UP_MS).toBeLessThanOrEqual(1200);
  });

  it("the numbers that grow are the ones a level adds to", () => {
    expect(grownStats(cardStatsAtLevel("knight", 1), cardStatsAtLevel("knight", 2))).toEqual(["hp", "damage"]);
    expect(grownStats(cardStatsAtLevel("fireball", 1), cardStatsAtLevel("fireball", 2))).toEqual(["damage"]);
    expect(grownStats(cardStatsAtLevel("knight", 3), cardStatsAtLevel("knight", 3))).toEqual([]);
  });

  it("the stamp says the new level in each edition, with each edition's digits", async () => {
    await boot("on", "normal");
    let m = await import("./levelUp");
    expect(m.levelStampText(2, tr)).toBe("Level 2!");
    await boot("on", "arabic");
    m = await import("./levelUp");
    expect(m.levelStampText(2, tr)).toBe("المستوى ٢!");
    expect(m.levelStampText(11, tr)).toBe("المستوى ١١!");
  });
});

describe("the moment fits its sheet", () => {
  it("the hop never rises past the card row's room under the scrolling body's top edge", () => {
    const hop = /@keyframes lvlHop\s*\{([\s\S]*?)\n\}/.exec(levelCss)![1];
    const rise = Math.max(...[...hop.matchAll(/translateY\((-?[\d.]+)px\)/g)].map((m) => -Number(m[1])));
    const grow = Math.max(...[...hop.matchAll(/scale\(([\d.]+)\)/g)].map((m) => Number(m[1])));
    // The card is a 104 px square (home.css), growing about its middle.
    expect(cssRule(homeCss, ".v2-ci-art").width).toBe("104px");
    const over = rise + ((grow - 1) * 104) / 2;
    expect(over).toBeGreaterThan(10);
    const room = parseFloat(cssRule(levelCss, ".v2-cardinfo-sheet .v2-ci-head")["padding-top"]);
    expect(room).toBeGreaterThanOrEqual(Math.ceil(over));
  });

  it("the still stamp stays on one line, word and number together, near the card's width", () => {
    const stamp = cssRule(levelCss, ".v2-lvl-stamp");
    expect(stamp["white-space"]).toBe("nowrap");
    expect(stamp["max-width"]).toBe("calc(100% + 24px)");
    // Its text stops growing at 18 px, at least 12 px.
    expect(stamp["font-size"]).toBe("min(var(--fs-md), 18px)");
  });
});

describe("upgrading a card", () => {
  it("plays the rising chime, not the coin chime, and the card hops in a ring of gold beads", async () => {
    const { openCardInfo } = await boot("off");
    const { ctx, sound } = ctxFor("knight", 1, 100, 10);
    openCardInfo(ctx, "knight");
    // The Upgrade button sits low on the sheet: the card is brought into view.
    const scrolled: string[] = [];
    (Object.getPrototypeOf(doc.createElement("div")) as { scrollIntoView?: unknown }).scrollIntoView = function (this: FakeElement) {
      scrolled.push(this.className);
    };
    upgradeButton()!.click();
    expect(levelOf(ctx, "knight")).toBe(2);
    expect(sound.levelUp).toHaveBeenCalledTimes(1);
    expect(sound.claim).not.toHaveBeenCalled();
    expect(scrolled).toEqual(["v2-ci-head"]);
    const s = sheet();
    expect(s.querySelector(".v2-ci-art.is-levelup")).not.toBeNull();
    expect(s.querySelectorAll(".v2-lvl-bead")).toHaveLength(BEAD_COUNT);
    expect(s.querySelector(".v2-ci-level.is-grow")).not.toBeNull();
    expect(s.querySelector('.v2-ci-stat[data-stat="hp"] .v2-ci-stat__num.is-grow')).not.toBeNull();
    expect(s.querySelector('.v2-ci-stat[data-stat="damage"] .v2-ci-stat__num.is-grow')).not.toBeNull();
    // The still stamp is there for the tablet's own reduced-motion setting, but off here.
    expect(s.querySelector(".v2-lvl-stamp.is-on")).toBeNull();
    // Over in under 1.2 s.
    vi.advanceTimersByTime(LEVEL_UP_MS);
    expect(s.querySelector(".v2-lvl-layer")).toBeNull();
    expect(s.querySelector(".is-levelup")).toBeNull();
    expect(s.querySelector(".is-grow")).toBeNull();
  });

  it("the burst sits on the sheet's panel over the card, so the scrolling body can't cut it off", async () => {
    const { openCardInfo } = await boot("off");
    const { ctx } = ctxFor("knight", 1, 100, 10);
    openCardInfo(ctx, "knight");
    const proto = Object.getPrototypeOf(doc.createElement("div")) as { getBoundingClientRect(): unknown };
    const plain = proto.getBoundingClientRect;
    proto.getBoundingClientRect = function (this: FakeElement) {
      if (this.classList.contains("v2-ci-art")) return { left: 40, top: 130, right: 144, bottom: 234, width: 104, height: 104, x: 40, y: 130 };
      if (this.classList.contains("ui-sheet__panel")) return { left: 0, top: 100, right: 390, bottom: 844, width: 390, height: 744, x: 0, y: 100 };
      return plain.call(this);
    };
    try {
      upgradeButton()!.click();
      const layer = doc.querySelector(".v2-lvl-layer.is-placed") as FakeElement;
      expect(layer).not.toBeNull();
      expect(layer.parentNode?.classList.contains("ui-sheet__panel")).toBe(true);
      expect([layer.style.left, layer.style.top, layer.style.width, layer.style.height]).toEqual(["40px", "30px", "104px", "104px"]);
      expect(layer.querySelectorAll(".v2-lvl-bead")).toHaveLength(BEAD_COUNT);
      vi.advanceTimersByTime(LEVEL_UP_MS);
      expect(doc.querySelector(".v2-lvl-layer")).toBeNull();
    } finally {
      proto.getBoundingClientRect = plain;
    }
  });

  it("each number swells from where its own text starts, whichever way it reads", async () => {
    const { openCardInfo } = await boot("off", "arabic");
    const { ctx } = ctxFor("knight", 1, 100, 10);
    openCardInfo(ctx, "knight");
    const proto = Object.getPrototypeOf(doc.createElement("div")) as { getBoundingClientRect(): unknown };
    const plain = proto.getBoundingClientRect;
    // Every line is 160 px wide; its text sits at the left for the health
    // number (Arabic digits read left to right) and at the right for the rest.
    proto.getBoundingClientRect = function (this: FakeElement) {
      if (this.classList.contains("v2-ci-stat__num") || this.classList.contains("v2-ci-level")) return { left: 200, right: 360, width: 160, top: 0, bottom: 20, height: 20, x: 200, y: 0 };
      return plain.call(this);
    };
    let measuring: FakeElement | null = null;
    (document as unknown as { createRange: unknown }).createRange = () => ({
      selectNodeContents(el: FakeElement) {
        measuring = el;
      },
      getBoundingClientRect() {
        const health = measuring?.closest('[data-stat="hp"]');
        return health ? { left: 200, right: 260, width: 60 } : { left: 280, right: 360, width: 80 };
      },
    });
    try {
      upgradeButton()!.click();
      const s = sheet();
      const hp = s.querySelector('.v2-ci-stat[data-stat="hp"] .v2-ci-stat__num') as FakeElement;
      const dmg = s.querySelector('.v2-ci-stat[data-stat="damage"] .v2-ci-stat__num') as FakeElement;
      expect(hp.style.transformOrigin).toBe("0px 50%");
      expect(dmg.style.transformOrigin).toBe("160px 50%");
      vi.advanceTimersByTime(LEVEL_UP_MS);
      expect(hp.style.transformOrigin ?? "").toBe("");
    } finally {
      proto.getBoundingClientRect = plain;
      delete (document as unknown as { createRange?: unknown }).createRange;
    }
  });

  it("with reduced motion: no hop or beads, a still 'Level 2!' stamp and the same chime", async () => {
    const { openCardInfo } = await boot("on");
    const { ctx, sound } = ctxFor("knight", 1, 100, 10);
    openCardInfo(ctx, "knight");
    upgradeButton()!.click();
    expect(sound.levelUp).toHaveBeenCalledTimes(1);
    const s = sheet();
    expect(s.querySelector(".is-levelup")).toBeNull();
    expect(s.querySelectorAll(".v2-lvl-bead")).toHaveLength(0);
    const stamp = s.querySelector(".v2-lvl-stamp.is-on")!;
    expect(stamp.textContent).toBe("Level 2!");
    // Still there just before the end (a class and a timer, not an animation)...
    vi.advanceTimersByTime(LEVEL_UP_MS - 50);
    expect(s.querySelector(".v2-lvl-stamp.is-on")).not.toBeNull();
    // ...and gone after.
    vi.advanceTimersByTime(50);
    expect(s.querySelector(".v2-lvl-stamp")).toBeNull();
  });

  it("the Golden Age edition: the same moment, the stamp in Arabic with Arabic digits", async () => {
    const { openCardInfo } = await boot("on", "arabic");
    const { ctx, sound } = ctxFor("knight", 1, 100, 10);
    openCardInfo(ctx, "knight");
    upgradeButton()!.click();
    expect(sound.levelUp).toHaveBeenCalledTimes(1);
    expect(sheet().querySelector(".v2-lvl-stamp.is-on")!.textContent).toBe("المستوى ٢!");
  });

  it("a tap ends the moment at once, and that tap never buys another upgrade", async () => {
    const { openCardInfo } = await boot("off");
    const { ctx, sound } = ctxFor("knight", 1, 1000, 50);
    openCardInfo(ctx, "knight");
    upgradeButton()!.click();
    const gold = ctx.meta.profile.gold;
    // A quick second tap lands on the next Upgrade button while the moment plays.
    const again = upgradeButton()!;
    again.dispatchEvent(new FakeEvent("pointerdown", { pointerId: 1 }));
    again.click();
    expect(sheet().querySelector(".v2-lvl-layer")).toBeNull();
    expect(levelOf(ctx, "knight")).toBe(2);
    expect(ctx.meta.profile.gold).toBe(gold);
    expect(sound.levelUp).toHaveBeenCalledTimes(1);
    // Once the moment is over, the button works as before.
    vi.advanceTimersByTime(700);
    upgradeButton()!.click();
    expect(levelOf(ctx, "knight")).toBe(3);
    expect(sound.levelUp).toHaveBeenCalledTimes(2);
  });

  it("a level never goes past today's top level", async () => {
    const { openCardInfo } = await boot("on");
    const { tryUpgradeCard } = await import("../meta/progress");
    const { ctx } = ctxFor("knight", MAX_CARD_LEVEL - 1, 5000, 500);
    openCardInfo(ctx, "knight");
    upgradeButton()!.click();
    expect(levelOf(ctx, "knight")).toBe(MAX_CARD_LEVEL);
    expect(sheet().querySelector(".v2-lvl-stamp")!.textContent).toBe(`Level ${MAX_CARD_LEVEL}!`);
    vi.advanceTimersByTime(LEVEL_UP_MS);
    // At the top level there is nothing more to buy.
    expect(upgradeButton()).toBeNull();
    const at = { ...ctx.meta.profile, levels: ctx.meta.cardLevels };
    expect(tryUpgradeCard(at as never, "knight")).toMatchObject({ ok: false, reason: "max" });
  });

  it("crafting shards keeps the coin chime (it is not a level-up)", async () => {
    const { openCardInfo } = await boot("off");
    const { ctx, sound } = ctxFor("knight", 1, 500, 0);
    openCardInfo(ctx, "knight");
    const craft = [...doc.querySelectorAll(".v2-cardinfo .v2-ci-actions button")].find((b) => /Craft/.test(b.textContent ?? "")) as FakeElement;
    craft.click();
    expect(sound.claim).toHaveBeenCalledTimes(1);
    expect(sound.levelUp).not.toHaveBeenCalled();
    expect(sheet().querySelector(".v2-lvl-layer")).toBeNull();
  });
});
