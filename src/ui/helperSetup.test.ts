/**
 * The Helper and Slower pace on screen (S55): the Grown-ups corner's
 * switch (per player), Battle setup's two switches (only once allowed),
 * the crest and the helper hand in battle, and their words.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { FakeEvent, installFakeDom, type FakeDocument, type FakeElement } from "./fakeDom.testkit";
import { CHILD_LINES, HELPER_WORDS } from "./helperWords";
import { WORDS_PER_LINE, longestSentence } from "./wordCount";

vi.mock("./tutorialOverlay", () => ({ startTutorial: () => {}, tutorialDone: () => true, HAND_SVG: "" }));
vi.mock("./cardFrame", () => ({ makeCardCanvas: () => document.createElement("canvas") }));
vi.mock("../render3d/cardportraits", () => ({ cardPortrait: () => null }));

function memStore(seed: Record<string, string> = {}) {
  const mem = new Map(Object.entries(seed));
  return {
    mem,
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => void mem.set(k, v),
    removeItem: (k: string) => void mem.delete(k),
    get length() {
      return mem.size;
    },
    key: (i: number) => [...mem.keys()][i] ?? null,
  };
}

let doc: FakeDocument;
let store: ReturnType<typeof memStore>;

function setup(seed: Record<string, string> = {}): void {
  vi.resetModules();
  doc = installFakeDom();
  vi.stubGlobal("addEventListener", () => {});
  vi.stubGlobal("removeEventListener", () => {});
  store = memStore(seed);
  vi.stubGlobal("localStorage", store);
  vi.stubGlobal("sessionStorage", memStore());
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const ROSTER = JSON.stringify({
  v: 1,
  gen: 3,
  active: "p2",
  next: 3,
  players: [
    { id: "p1", crest: 0 },
    { id: "p2", crest: 3 },
  ],
});

describe("the Grown-ups corner's switch", () => {
  for (const edition of ["normal", "arabic"] as const) {
    it(`(${edition}) is off, and allows both for this player when a grown-up turns it on`, async () => {
      setup({ "cr-clone-arena-theme": edition });
      const { helperCornerGroup } = await import("./helperSetup");
      const { helperOn, slowerOn } = await import("../meta/helperSettings");
      // The grown-up check answers yes (the sums themselves are tested below).
      const g = helperCornerGroup({ ask: () => Promise.resolve(true) }) as unknown as FakeElement;
      doc.body.appendChild(g);
      const ar = edition === "arabic";
      expect(g.querySelector(".v2-set-title")!.textContent).toBe(ar ? "المساعد والسرعة الأبطأ" : "Helper and slower pace");
      const sw = g.querySelector('.v2-switch[data-helper="allowed"]') as FakeElement;
      expect(sw.getAttribute("role")).toBe("switch");
      expect(sw.getAttribute("aria-label")).toBe(ar ? "مسموح لهذا اللاعب" : "Allowed for this player");
      expect(sw.getAttribute("aria-checked")).toBe("false");
      expect(helperOn()).toBe(false);
      sw.click();
      await Promise.resolve();
      await Promise.resolve();
      expect(sw.getAttribute("aria-checked")).toBe("true");
      expect(helperOn()).toBe(true);
      expect(slowerOn()).toBe(true);
      sw.click();
      expect(helperOn()).toBe(false);
      // With one player on the tablet, no badge: it is the only player's.
      expect(g.querySelector(".helper-corner__who")).toBeNull();
    });
  }

  // Round 10 review: the corner opens with a sum or a 3-second hold whose
  // label a child who reads can follow. Allowing the Helper changes how
  // that player's battles are played, so turning it on asks the
  // door-that-matters check too (two sums right in a row, no hold), as
  // removing a player does. Turning it off asks nothing.
  it("turning it on asks two sums right in a row first (no hold); it stays off until both are right, or if the check is closed", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date", "performance"] });
    try {
      setup();
      const { helperCornerGroup } = await import("./helperSetup");
      const { askGrownUp } = await import("./grownUpGate");
      const { helperSettings } = await import("../meta/helperSettings");
      // The sums' dice: twenty-one plus three, every time.
      const corner: string[] = [];
      const g = helperCornerGroup({
        ask: (o) => askGrownUp({ ...o, rng: () => 0 }),
        closeCorner: () => corner.push("closed"),
        reopenCorner: () => corner.push("opened again"),
      }) as unknown as FakeElement;
      doc.body.appendChild(g);
      const sw = g.querySelector('.v2-switch[data-helper="allowed"]') as FakeElement;
      const submit = (v: string) => {
        (doc.querySelector(".gu-sum__input") as FakeElement & { value: string }).value = v;
        doc.querySelector(".gu-sum")!.dispatchEvent(new FakeEvent("submit"));
      };
      sw.click();
      expect(corner).toEqual(["closed"]);
      // The check is up, with sums only: no hold to follow.
      expect(doc.querySelector(".gu-gate--sums")).not.toBeNull();
      expect(doc.querySelector(".gu-hold")).toBeNull();
      expect(helperSettings().allowed).toBe(false);
      submit("24");
      await vi.advanceTimersByTimeAsync(10);
      expect(helperSettings().allowed).toBe(false);
      expect(sw.getAttribute("aria-checked")).toBe("false");
      submit("24");
      await vi.advanceTimersByTimeAsync(10);
      expect(helperSettings().allowed).toBe(true);
      expect(sw.getAttribute("aria-checked")).toBe("true");
      expect(corner).toEqual(["closed", "opened again"]);
      await vi.advanceTimersByTimeAsync(1000);

      // Turning it off asks nothing.
      sw.click();
      expect(doc.querySelector(".gu-gate")).toBeNull();
      expect(helperSettings().allowed).toBe(false);

      // The check closed without the sums: still off, and the corner comes back.
      sw.click();
      expect(doc.querySelector(".gu-gate--sums")).not.toBeNull();
      const x = doc.querySelector(".ui-sheet__close") as FakeElement;
      x.click();
      await vi.advanceTimersByTimeAsync(1000);
      expect(helperSettings().allowed).toBe(false);
      expect(sw.getAttribute("aria-checked")).toBe("false");
      expect(corner.at(-1)).toBe("opened again");
    } finally {
      vi.useRealTimers();
    }
  });

  it("with two players, it says whose switch it is (the badge playing now)", async () => {
    setup({ "cr-clone-players": ROSTER });
    const { helperCornerGroup } = await import("./helperSetup");
    const g = helperCornerGroup() as unknown as FakeElement;
    expect(g.querySelector(".helper-corner__who")!.textContent).toBe("For the player playing now: Lion");
  });

  it("goes into the corner through its row seam, after the corner's own groups", async () => {
    setup();
    const { installHelperCorner } = await import("./helperWire");
    const { buildGrownUps } = await import("./screens/grownUps");
    const off = installHelperCorner();
    const root = buildGrownUps(() => {}) as unknown as FakeElement;
    const groups = root.children.map((c) => c.className);
    expect(groups.at(-1)).toContain("helper-corner");
    off();
    expect((buildGrownUps(() => {}) as unknown as FakeElement).querySelector(".helper-corner")).toBeNull();
  });
});

describe("Battle setup's switches", () => {
  it("are not there at all until a grown-up allows them", async () => {
    setup();
    const { helperSetupGroup } = await import("./helperSetup");
    const { tr } = await import("./i18n");
    expect(helperSetupGroup({ tr })).toBeNull();
  });

  for (const edition of ["normal", "arabic"] as const) {
    it(`(${edition}) once allowed: Helper and Slower pace, both on, and the child turns each off alone`, async () => {
      setup({ "cr-clone-arena-theme": edition, "cr-clone-helper": JSON.stringify({ v: 1, allowed: true, helper: true, slower: true }) });
      const { helperSetupGroup } = await import("./helperSetup");
      const { helperOn, slowerOn } = await import("../meta/helperSettings");
      const { tr } = await import("./i18n");
      const g = helperSetupGroup({ tr }) as unknown as FakeElement;
      doc.body.appendChild(g);
      const ar = edition === "arabic";
      const helper = g.querySelector('.v2-switch[data-helper="helper"]') as FakeElement;
      const slower = g.querySelector('.v2-switch[data-helper="slower"]') as FakeElement;
      expect(helper.getAttribute("aria-label")).toBe(ar ? "المساعد" : "Helper");
      expect(slower.getAttribute("aria-label")).toBe(ar ? "سرعة أبطأ" : "Slower pace");
      expect(helper.getAttribute("aria-checked")).toBe("true");
      expect(slower.getAttribute("aria-checked")).toBe("true");
      helper.click();
      expect(helperOn()).toBe(false);
      expect(slowerOn()).toBe(true);
      slower.click();
      expect(slowerOn()).toBe(false);
      expect(helper.getAttribute("aria-checked")).toBe("false");
      helper.click();
      expect(helperOn()).toBe(true);
    });
  }

  it("Battle setup's sheet shows the group once allowed, and not before", async () => {
    for (const allowed of [false, true]) {
      setup({ "cr-clone-helper": JSON.stringify({ v: 1, allowed, helper: true, slower: true }) });
      const { openBattleSetup } = await import("./screens/battleSetup");
      const ctx = await fakeCtx();
      openBattleSetup(ctx);
      expect(doc.querySelector(".v2-setup-sheet .helper-setup") !== null, `allowed ${allowed}`).toBe(allowed);
    }
  });
});

/** Just enough of the app's context for Battle setup's sheet. */
async function fakeCtx() {
  const { tr } = await import("./i18n");
  const { GAME_MODES } = await import("../match/modes");
  const { DEFAULT_DECK } = await import("../game/cards");
  const deck = DEFAULT_DECK.slice();
  return {
    tr,
    sound: {},
    meta: {
      profile: { trophies: 0, owned: deck.slice(), gold: 100, shards: {}, levels: {}, deck },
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
    openDeckPicker: () => {},
    openLobby: () => {},
    closeDeckPicker: () => {},
    startLadder: () => {},
  } as never;
}

describe("the words", () => {
  it("a child reads eight words or fewer a line, in both languages", () => {
    for (const [en, ar] of CHILD_LINES) {
      expect(longestSentence(en), en).toBeLessThanOrEqual(WORDS_PER_LINE);
      expect(longestSentence(ar), ar).toBeLessThanOrEqual(WORDS_PER_LINE);
    }
  });

  it("stay neutral: never easy, baby or little", () => {
    for (const [en, ar] of Object.values(HELPER_WORDS)) {
      expect(en).not.toMatch(/\b(easy|easier|baby|babies|little ones?|kid mode)\b/i);
      expect(ar).not.toMatch(/سهل|أسهل|رضيع|طفل صغير|صغار/);
    }
  });
});

describe("in battle: the crest, and its badge on the next card", () => {
  function tray(): FakeElement {
    const hud = doc.createElement("div") as unknown as FakeElement;
    hud.id = "hud";
    for (const id of ["knight", "archers", "giant", "fireball"]) {
      const b = doc.createElement("button") as unknown as FakeElement;
      b.className = "card";
      b.dataset.card = id;
      hud.appendChild(b);
    }
    doc.body.appendChild(hud);
    return hud;
  }

  it("shows nothing in a battle without them", async () => {
    setup();
    const { HelperHud } = await import("./helperHud");
    const h = new HelperHud(tray() as unknown as HTMLElement);
    h.setBattle({ helper: false, slower: false });
    expect(h.pill.hidden).toBe(true);
    h.frame("knight", 0.5);
    expect(doc.querySelector(".helper-next")).toBeNull();
    expect(doc.querySelector(".helper-badge")).toBeNull();
  });

  it("the crest on the child's side for the whole battle, and the pace sign with Slower pace", async () => {
    setup();
    const { HelperHud } = await import("./helperHud");
    const t = tray();
    const h = new HelperHud(t as unknown as HTMLElement);
    h.setBattle({ helper: true, slower: true });
    expect(h.pill.hidden).toBe(false);
    expect((h.pill as unknown as FakeElement).parentNode).toBe(t);
    const parts = (h.pill as unknown as FakeElement).querySelectorAll(".helper-pill__part");
    expect(parts.map((p) => p.hidden)).toEqual([false, false]);
    expect(parts[0].getAttribute("aria-label")).toBe("Your Helper is on your side");
    h.setBattle({ helper: false, slower: true });
    expect(parts.map((p) => p.hidden)).toEqual([true, false]);
    h.setBattle(null);
    expect(h.pill.hidden).toBe(true);
  });

  it("the crest's badge on its next card while it shows it, then gone", async () => {
    setup();
    const { HelperHud } = await import("./helperHud");
    const t = tray();
    const h = new HelperHud(t as unknown as HTMLElement);
    h.setBattle({ helper: true, slower: false });
    h.frame("archers", 0.25);
    const archers = t.querySelector('button.card[data-card="archers"]')!;
    expect(archers.classList.contains("helper-next")).toBe(true);
    expect(archers.querySelector(".helper-badge")).not.toBeNull();
    expect(archers.getAttribute("aria-description")).toBe("Helper plays this next");
    // The card moves on: the badge follows, the old card is plain again.
    h.frame("knight", 0.1);
    expect(archers.classList.contains("helper-next")).toBe(false);
    expect(archers.querySelector(".helper-badge")).toBeNull();
    expect(t.querySelector('button.card[data-card="knight"] .helper-badge')).not.toBeNull();
    h.frame(null, 0);
    expect(t.querySelector(".helper-next")).toBeNull();
    expect(t.querySelector(".helper-badge")).toBeNull();
  });

  // Round 10 review: a white pointing glove over a glowing card is what the
  // guided battle teaches as "tap this card". The Helper's sign on a card is
  // its crest as a badge, with a plain frame: no loose pointing hand, no glow.
  it("never looks like the guided battle's 'tap this card': the crest's badge, no loose glove, no glow", async () => {
    setup();
    const { HelperHud } = await import("./helperHud");
    const { helperCrestArt } = await import("./helperArt");
    const t = tray();
    const h = new HelperHud(t as unknown as HTMLElement);
    h.setBattle({ helper: true, slower: false });
    h.frame("knight", 0.5);
    const badge = t.querySelector(".helper-badge") as FakeElement;
    expect(badge.innerHTML).toBe(helperCrestArt("helper-badge__art"));
    // The crest's roundel is the badge's frame: the glove is never on its own.
    expect(badge.innerHTML).toMatch(/<circle cx="32" cy="32" r="29"/);
    // @ts-expect-error -- "node:fs" has no type declarations here; Vitest runs in Node.
    const { readFileSync } = (await import("node:fs")) as { readFileSync(u: URL, e: string): string };
    const css = readFileSync(new URL("./styles/helper.css", import.meta.url), "utf8");
    const rule = css.match(/#hud\.v2 button\.card\.helper-next \{([^}]*)\}/)![1];
    expect(rule).toMatch(/0 0 0 3px #14a38b/);
    expect(rule).not.toMatch(/0 0 1\dpx|rgba/);
    expect(css).not.toMatch(/\.helper-hand\b/);
  });
});

/**
 * Round 10 integration: on a phone the Helper's sign keeps clear of your
 * King's health number. Measured in the browser at 390 x 844 (both
 * editions): the sign starts 8 px from the edge; the Helper part is 80 px
 * ("Helper") or 91 px («المساعد») wide; Slower pace is 67 px with its word,
 * 34 px with its turtle alone; the parts are 6 px apart; the King's number
 * box is 64 px (Classic) or 52 px (Golden Age) wide, centred.
 */
describe("the sign on a phone keeps clear of the King's health number", () => {
  // @ts-expect-error -- "node:fs" has no type declarations here; Vitest runs in Node.
  const css = (require("node:fs").readFileSync(new URL("./styles/helper.css", import.meta.url), "utf8") as string).replace(/\/\*[\s\S]*?\*\//g, "");

  it("under 430 px Slower pace shows its turtle only; under 360 px both show their pictures only", () => {
    expect(css).toMatch(/@media \(max-width: 429px\) \{\s*\.helper-pill__pace \.helper-pill__word \{\s*display: none;/);
    expect(css).toMatch(/@media \(max-width: 359px\) \{\s*\.helper-pill__word \{\s*display: none;/);
  });

  it("so its right end stays left of the King's number at every phone width", () => {
    const LEFT = 8;
    const GAP = 6;
    const HELPER = { classic: 80, golden: 91 };
    const KING_HALF = { classic: 32, golden: 26 };
    const TURTLE = 34;
    const PACE_WORD = 67;
    const PICTURE = 30;
    for (const ed of ["classic", "golden"] as const) {
      for (let w = 320; w <= 599; w++) {
        const helper = w < 360 ? PICTURE : HELPER[ed];
        const pace = w < 430 ? (w < 360 ? PICTURE : TURTLE) : PACE_WORD;
        const right = LEFT + helper + GAP + pace;
        expect(right, `${ed} at ${w} px`).toBeLessThan(w / 2 - KING_HALF[ed] - 4);
      }
    }
  });
});
