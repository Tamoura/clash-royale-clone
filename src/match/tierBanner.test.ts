import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { emit, type MatchEndPayload } from "../app/hooks";
import { resultExtras } from "../app/slots";
import { createBattle } from "../game/battle";
import { AUTO_KEY, DIFF_KEY, autoStep, installAutoDifficulty, loadAutoState, type AutoState } from "./difficulty";
import { FRIENDLIER_LINES, TIER_STEP_LINES, friendlierOfferFor, tierBannerElement, tierBannerText, tierStepFor } from "./tierBanner";
import { installFakeDom, type FakeElement } from "../ui/fakeDom.testkit";

/** Just enough of an element for the banner and the coach tip (no DOM in this test environment). */
class FakeEl {
  className = "";
  dir = "";
  html = "";
  readonly dataset: Record<string, string> = {};
  readonly style: Record<string, string> = {};
  readonly attrs = new Map<string, string>();
  children: Array<FakeEl | string> = [];
  private own = "";
  constructor(readonly tagName: string) {}
  setAttribute(k: string, v: string): void {
    this.attrs.set(k, v);
  }
  getAttribute(k: string): string | null {
    return this.attrs.get(k) ?? null;
  }
  insertAdjacentHTML(_where: string, html: string): void {
    this.html += html;
  }
  appendChild<T extends FakeEl | string>(c: T): T {
    this.children.push(c);
    return c;
  }
  append(...cs: Array<FakeEl | string>): void {
    this.children.push(...cs);
  }
  get textContent(): string {
    return this.own + this.children.map((c) => (typeof c === "string" ? c : c.textContent)).join("");
  }
  set textContent(v: string) {
    this.own = v;
    this.children = [];
  }
}

const fakeDocument = {
  createElement: (tag: string) => new FakeEl(tag),
  createTextNode: (text: string) => text,
};

const ARABIC_SCRIPT = /[؀-ۿ]/;
const LATIN = /[A-Za-z0-9]/;
const EMOJI = /\p{Extended_Pictographic}/u;

describe("the tier banner's words", () => {
  it("cheers a step up and softens a step down, in both languages", () => {
    expect(TIER_STEP_LINES.up[0]).toBe("The bot is getting smarter!");
    expect(TIER_STEP_LINES.down[0]).toBe("The bot will go easier next time");
    for (const [en, ar] of Object.values(TIER_STEP_LINES)) {
      expect(en.length).toBeGreaterThan(0);
      expect(ar).toMatch(ARABIC_SCRIPT);
      expect(ar).not.toMatch(LATIN); // no English words or Latin digits in the Golden Age line
      expect(en + ar).not.toMatch(EMOJI);
    }
  });

  it("reads the edition: Golden Age shows the Arabic line", () => {
    // Under Node the theme module defaults to the Golden Age edition (theme.ts).
    expect(tierBannerText("up")).toBe(TIER_STEP_LINES.up[1]);
    expect(tierBannerText("down")).toBe(TIER_STEP_LINES.down[1]);
  });

  it("reads the edition: Classic shows the English line, left to right", async () => {
    vi.resetModules();
    const mem = new Map([["cr-clone-arena-theme", "normal"]]);
    vi.stubGlobal("localStorage", { getItem: (k: string) => mem.get(k) ?? null, setItem: () => {}, removeItem: () => {} });
    vi.stubGlobal("document", fakeDocument);
    try {
      const classic = await import("./tierBanner");
      expect(classic.tierBannerText("up")).toBe("The bot is getting smarter!");
      expect(classic.tierBannerText("down")).toBe("The bot will go easier next time");
      const el = classic.tierBannerElement("up") as unknown as FakeEl;
      expect(el.dir).toBe("");
      expect(el.textContent).toBe("The bot is getting smarter!");
    } finally {
      vi.unstubAllGlobals();
      vi.resetModules();
    }
  });
});

describe("the tier banner element", () => {
  beforeEach(() => vi.stubGlobal("document", fakeDocument));
  afterEach(() => vi.unstubAllGlobals());

  it("is a status row with an icon and the line, right to left in Golden Age", () => {
    const up = tierBannerElement("up") as unknown as FakeEl;
    expect(up.className).toBe("ui-tier-banner ui-tier-banner--up");
    expect(up.dataset.step).toBe("up");
    expect(up.getAttribute("role")).toBe("status");
    expect(up.dir).toBe("rtl");
    expect(up.html).toContain('class="ui-icon');
    expect(up.textContent).toBe(TIER_STEP_LINES.up[1]);
    const down = tierBannerElement("down") as unknown as FakeEl;
    expect(down.className).toBe("ui-tier-banner ui-tier-banner--down");
    expect(down.textContent).toBe(TIER_STEP_LINES.down[1]);
  });
});

describe("auto difficulty tells the kid when the bot moves", () => {
  const mem = new Map<string, string>();
  const store = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => void mem.set(k, v),
    removeItem: (k: string) => void mem.delete(k),
  };
  let off: () => void = () => {};
  beforeEach(() => {
    mem.clear();
    vi.stubGlobal("localStorage", store);
    vi.stubGlobal("document", fakeDocument);
    off = installAutoDifficulty(() => 400);
  });
  afterEach(() => {
    off();
    vi.unstubAllGlobals();
  });

  const save = (s: AutoState): void => void mem.set(AUTO_KEY, JSON.stringify(s));
  const diffs = (...d: number[]) => d.map((crownDiff) => ({ crownDiff }));
  function finish(myCrowns: number, theirCrowns: number, extra: Partial<MatchEndPayload> = {}): MatchEndPayload {
    const end: MatchEndPayload = {
      kind: "ladder",
      winner: myCrowns > theirCrowns ? "player" : myCrowns < theirCrowns ? "enemy" : "draw",
      mySide: "player",
      myCrowns,
      theirCrowns,
      trophyDelta: 0,
      online: false,
      battle: createBattle(),
      replay: false,
      sandbox: false,
      ...extra,
    };
    emit("matchEnd", end);
    return end;
  }
  const banners = (end: MatchEndPayload) =>
    (resultExtras(end) as unknown as FakeEl[]).filter((e) => e.className.startsWith("ui-tier-banner"));

  it("steps up after the second decisive window and says the bot is getting smarter", () => {
    mem.set(DIFF_KEY, "auto");
    save({ v: 1, ladderMatches: 12, tier: "easy", history: diffs(1, 1, 1, 1, 1) });
    const end = finish(1, 0);
    expect(loadAutoState(400).tier).toBe("normal");
    expect(tierStepFor(end.battle)).toBe("up");
    const shown = banners(end);
    expect(shown).toHaveLength(1);
    expect(shown[0].dataset.step).toBe("up");
    expect(shown[0].textContent).toBe(TIER_STEP_LINES.up[1]);
    // Built twice (the result screen can be), still one banner each time.
    expect(banners(end)).toHaveLength(1);
  });

  it("never cheers a step up under DEFEAT: the climb waits for the next match not lost", () => {
    mem.set(DIFF_KEY, "auto");
    save({ v: 1, ladderMatches: 12, tier: "easy", history: diffs(3, 1, 0, 2, 2) });
    const lost = finish(0, 1); // closes two +3 windows, but it is a defeat
    expect(loadAutoState(400).tier).toBe("easy");
    expect(banners(lost)).toHaveLength(0);
    const won = finish(2, 0); // windows 1+0+2 and 2-1+2: both still decisive
    expect(loadAutoState(400).tier).toBe("normal");
    expect(banners(won).map((b) => b.dataset.step)).toEqual(["up"]);
  });

  // A step down used to happen silently, with "The bot will go easier next
  // time". It is asked now (the "asking before a friendlier opponent" block
  // below runs it on a fuller page); here: nothing moves until the answer.
  it("never steps down by itself: the tier waits for the player's answer", () => {
    mem.set(DIFF_KEY, "auto");
    save({ v: 1, ladderMatches: 12, tier: "normal", history: diffs(-1, -1) });
    const end = finish(0, 1);
    expect(loadAutoState(400).tier).toBe("normal");
    expect(tierStepFor(end.battle)).toBeNull();
    expect(friendlierOfferFor(end.battle)).toEqual({ answer: null });
  });

  it("stays quiet when the tier holds", () => {
    mem.set(DIFF_KEY, "auto");
    save({ v: 1, ladderMatches: 12, tier: "easy", history: diffs(1, 1) });
    const end = finish(1, 0);
    expect(loadAutoState(400).tier).toBe("easy");
    expect(banners(end)).toHaveLength(0);
  });

  it("never asks a player who picked a tier (auto's record still steps, quietly)", () => {
    mem.set(DIFF_KEY, "normal");
    save({ v: 1, ladderMatches: 12, tier: "easy", history: diffs(-1) });
    const end = finish(0, 1);
    expect(loadAutoState(400).tier).toBe("rookie");
    expect(friendlierOfferFor(end.battle)).toBeNull();
    expect(banners(end)).toHaveLength(0);
  });

  it("stays quiet for a tier the player picked (auto still keeps its record)", () => {
    mem.set(DIFF_KEY, "hard");
    save({ v: 1, ladderMatches: 12, tier: "easy", history: diffs(1, 1, 1, 1, 1) });
    const end = finish(1, 0);
    expect(loadAutoState(400).tier).toBe("normal");
    expect(banners(end)).toHaveLength(0);
  });

  it("ignores replays, sandbox and online games", () => {
    mem.set(DIFF_KEY, "auto");
    for (const extra of [{ replay: true }, { sandbox: true }, { online: true }]) {
      save({ v: 1, ladderMatches: 12, tier: "easy", history: diffs(1, 1, 1, 1, 1) });
      const end = finish(1, 0, extra);
      expect(loadAutoState(400).tier).toBe("easy");
      expect(banners(end)).toHaveLength(0);
    }
  });

  it("autoStep compares the tiers the auto option actually plays", () => {
    const at = (tier: AutoState["tier"], ladderMatches = 12): AutoState => ({ v: 1, ladderMatches, tier, history: [] });
    expect(autoStep(at("easy"), at("normal"))).toBe("up");
    expect(autoStep(at("rookie"), at("practice"))).toBe("down");
    expect(autoStep(at("practice", 2), at("rookie", 3))).toBe("up");
    expect(autoStep(at("rookie", 2), at("rookie", 3))).toBeNull();
  });
});

describe("asking before a friendlier opponent", () => {
  const mem = new Map<string, string>();
  let off: () => void = () => {};
  beforeEach(() => {
    mem.clear();
    installFakeDom();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => void mem.set(k, v),
      removeItem: (k: string) => void mem.delete(k),
    });
    mem.set(DIFF_KEY, "auto");
    off = installAutoDifficulty(() => 400);
  });
  afterEach(() => {
    off();
    vi.unstubAllGlobals();
  });

  const save = (s: AutoState): void => void mem.set(AUTO_KEY, JSON.stringify(s));
  const losses = (n: number) => Array.from({ length: n }, () => ({ crownDiff: -1, outcome: "loss" as const }));
  function lose(): MatchEndPayload {
    const end: MatchEndPayload = {
      kind: "ladder",
      winner: "enemy",
      mySide: "player",
      myCrowns: 0,
      theirCrowns: 1,
      trophyDelta: 0,
      online: false,
      battle: createBattle(),
      replay: false,
      sandbox: false,
    };
    emit("matchEnd", end);
    return end;
  }
  const question = (end: MatchEndPayload): FakeElement | undefined =>
    (resultExtras(end) as unknown as FakeElement[]).find((e) => e.className.includes("ui-tier-banner"));
  const buttons = (q: FakeElement): FakeElement[] => q.querySelectorAll("button.ui-tier-ask__btn");

  it("after two losses in a row: the question, above the coach tip, with Yes and Keep it the same size", () => {
    save({ v: 1, ladderMatches: 12, tier: "normal", history: losses(1) });
    const end = lose();
    const extras = resultExtras(end) as unknown as FakeElement[];
    const q = extras[0];
    expect(q.className).toContain("ui-tier-banner--ask");
    expect(q.dir).toBe("rtl");
    expect(q.querySelector(".ui-tier-banner__text")!.textContent).toBe(FRIENDLIER_LINES.ask[1]);
    const [yes, keep] = buttons(q);
    expect(yes.textContent).toBe(FRIENDLIER_LINES.yes[1]);
    expect(keep.textContent).toBe(FRIENDLIER_LINES.keep[1]);
    expect(yes.className).toBe(keep.className); // the same size and look: neither is pushed
    expect(extras.some((e) => e.className === "ui-coach-tip")).toBe(true);
    expect(FRIENDLIER_LINES.ask[0]).toBe("Want a friendlier opponent next time?");
    expect([FRIENDLIER_LINES.yes[0], FRIENDLIER_LINES.keep[0]]).toEqual(["Yes", "Keep it"]);
  });

  it("Yes: a friendlier opponent from the next match, said back kindly, once", () => {
    save({ v: 1, ladderMatches: 12, tier: "normal", history: losses(1) });
    const end = lose();
    const q = question(end)!;
    buttons(q)[0].click();
    expect(loadAutoState(400)).toEqual({ v: 1, ladderMatches: 13, tier: "easy", history: [] });
    expect(q.dataset.answer).toBe("yes");
    expect(q.textContent).toBe(FRIENDLIER_LINES.saidYes[1]);
    expect(buttons(q)).toHaveLength(0);
    // The screen built again shows the answer, not the question.
    const again = question(end)!;
    expect(again.dataset.answer).toBe("yes");
    expect(buttons(again)).toHaveLength(0);
  });

  it("Keep it: the same opponent, and two new losses before it asks again", () => {
    save({ v: 1, ladderMatches: 12, tier: "rookie", history: losses(1) });
    const q = question(lose())!;
    buttons(q)[1].click();
    expect(loadAutoState(400)).toEqual({ v: 1, ladderMatches: 13, tier: "rookie", history: [] });
    expect(q.textContent).toBe(FRIENDLIER_LINES.saidKeep[1]);
    expect(question(lose())).toBeUndefined(); // one new loss
    expect(question(lose())?.className).toContain("ui-tier-banner--ask"); // the second
  });

  it("never asks at the gentlest level, which has nowhere softer to go", () => {
    save({ v: 1, ladderMatches: 12, tier: "practice", history: losses(3) });
    const end = lose();
    expect(question(end)).toBeUndefined();
    expect(loadAutoState(400).tier).toBe("practice");
  });

  it("has every line in both languages, with no Latin in the Arabic and no countdown", () => {
    for (const [en, ar] of Object.values(FRIENDLIER_LINES)) {
      expect(en.length).toBeGreaterThan(0);
      expect(ar).toMatch(/[؀-ۿ]/);
      expect(ar).not.toMatch(/[A-Za-z0-9]/);
      expect(en + ar).not.toMatch(/\p{Extended_Pictographic}/u);
      expect(en).not.toMatch(/\d|second|hurry|now!/i);
    }
  });
});
