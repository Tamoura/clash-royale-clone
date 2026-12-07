/**
 * Party modes (S40): one always-open sheet lists every fun mode at once
 * (Triple, Mega, Mirror, Crazy, Draft) and the Mixed-up deck. A party
 * battle is one battle in that mode: the saved Battle setup is untouched.
 * No month, no reward track, no clock.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AppCtx } from "../../app/ctx";
import { DECK, DEFAULT_DECK, type CardId } from "../../game/cards";
import { TUTORED_KEY } from "../../game/tutorial";
import { GAME_MODES, MODE_KEY } from "../../match/modes";
import { SEEN_UNLOCKS_KEY } from "../../meta/unlocks";
import { installFakeDom, type FakeDocument, type FakeElement } from "../fakeDom.testkit";
import { tr as uiTr } from "../i18n";
import { WORDS_PER_LINE, longestSentence } from "../wordCount";

vi.mock("../cardFrame", () => ({ makeCardCanvas: () => document.createElement("canvas") }));
vi.mock("./settings", () => ({ openSettings: () => {} }));
vi.mock("../tutorialOverlay", () => ({ startTutorial: () => {}, HAND_SVG: "" }));
vi.mock("../../render3d/cardportraits", () => ({ cardPortrait: () => null }));
// The screen frame (top bar, tab bar) is not under test: a plain root with the body and footer.
vi.mock("./frame", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./frame")>()),
  mountSubscreen: (ctx: AppCtx, o: { id: string; title: string; build: (b: HTMLElement) => void; footer?: HTMLElement }) => {
    const root = document.createElement("div");
    root.dataset.screen = o.id;
    root.dataset.title = o.title;
    const body = document.createElement("div");
    body.className = "v2-screen-body";
    root.appendChild(body);
    o.build(body);
    if (o.footer) {
      o.footer.classList.add("v2-footer");
      root.appendChild(o.footer);
    }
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

let doc: FakeDocument;
let host: FakeElement;
let store: ReturnType<typeof memStorage>;

function ctxAt(trophies: number, owned: CardId[] = DEFAULT_DECK.slice(), deck: CardId[] = DEFAULT_DECK.slice()): AppCtx {
  return {
    tr: uiTr,
    sound: {},
    pickerRoot: host,
    meta: {
      profile: { trophies, owned, chests: [], gold: 0, gems: 0, shards: {}, levels: {}, deck },
      achievements: { counters: { bestTrophies: trophies, wins: 0 } },
      season: { best: trophies },
      cardLevels: {},
      playerDeck: deck,
      gameMode: GAME_MODES[0],
    },
    startParty: vi.fn(),
    startLadder: vi.fn(),
    openDraft: vi.fn(),
    openDeckPicker: vi.fn(),
    closeDeckPicker: vi.fn(),
  } as unknown as AppCtx;
}

async function load(init: Record<string, string> = {}) {
  vi.resetModules();
  doc = installFakeDom();
  host = doc.createElement("div");
  store = memStorage({ [TUTORED_KEY]: "1", ...init });
  vi.stubGlobal("localStorage", store);
  vi.stubGlobal("sessionStorage", memStorage());
  vi.stubGlobal("addEventListener", () => {});
  vi.stubGlobal("removeEventListener", () => {});
  vi.stubGlobal("location", { search: "", hash: "", href: "http://localhost/", pathname: "/", hostname: "localhost", host: "localhost", protocol: "http:", origin: "http://localhost" });
  return import("./partyModes");
}

const rows = () => doc.querySelectorAll(".v2-party-row").map((r) => r.dataset.party);
const row = (id: string) => doc.querySelector(`.v2-party-row[data-party="${id}"]`) as FakeElement;
const calls = (fn: unknown) => (fn as { mock: { calls: unknown[][] } }).mock.calls;

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("the Party modes sheet lists every fun mode at once", () => {
  it("from the start: all six fun modes and the Mixed-up deck; Mirror and Draft say what opens them, with no padlock", async () => {
    const p = await load();
    const c = ctxAt(0);
    p.openPartyModes(c);
    expect(doc.querySelector(".ui-sheet__title")!.textContent).toBe(uiTr("Party modes", "أنماط المرح"));
    expect(rows()).toEqual(["triple", "finale", "mega", "mirror", "crazy", "draft", "mixed"]);
    expect(doc.querySelectorAll(".v2-party-row .v2-lock")).toHaveLength(0);
    expect(doc.querySelectorAll(".v2-party-row.is-later").map((r) => r.dataset.party)).toEqual(["mirror", "draft"]);
    const { unlockGoal } = await import("./battleSetup");
    const { fmtNum } = await import("../i18n");
    const [goal, goalAr] = unlockGoal("mirror", fmtNum);
    expect(row("mirror").querySelector("small")!.textContent).toBe(uiTr(goal, goalAr));
    expect(row("mirror").getAttribute("aria-disabled")).toBe("true");
    expect(row("mirror").innerHTML).not.toContain("v2-party-go"); // no play arrow
    // A tap says what opens it and starts nothing.
    row("mirror").click();
    expect(calls(c.startParty)).toHaveLength(0);
    expect(doc.querySelectorAll(".ui-toast").map((t) => t.textContent).join(" ")).toContain(uiTr(goal, goalAr));
    // The open ones play as before.
    expect(row("triple").getAttribute("aria-disabled")).toBeNull();
    expect(doc.querySelector(".v2-party-next")).toBeNull();
  });

  it("once every arena is reached: all seven open, none waiting", async () => {
    const p = await load();
    p.openPartyModes(ctxAt(3000));
    expect(rows()).toEqual(["triple", "finale", "mega", "mirror", "crazy", "draft", "mixed"]);
    expect(doc.querySelectorAll(".v2-party-row.is-later")).toHaveLength(0);
  });

  it("says nothing about a month, a deadline, a track or a prize, and keeps its lines short", async () => {
    const p = await load();
    p.openPartyModes(ctxAt(3000));
    const text = doc.querySelector(".v2-party")!.textContent!;
    expect(text).not.toMatch(/month|week|today|left|hurry|last chance|ends|reward|prize|win \d|streak/i);
    for (const id of ["triple", "finale", "mega", "mirror", "crazy", "draft", "mixed"] as const) {
      const t = p.PARTY_TEXT[id];
      for (const s of [...t.name, ...t.line]) expect(longestSentence(s), s).toBeLessThanOrEqual(WORDS_PER_LINE);
    }
  });

  it("a mode opened since the last look wears NEW once; opening the sheet clears it", async () => {
    const p = await load({ [SEEN_UNLOCKS_KEY]: JSON.stringify({ toasted: [], seen: ["triple", "mega", "crazy"] }) });
    const c = ctxAt(800); // Mirror Match is open now, not yet looked at
    expect(p.partyIsNew(c)).toBe(true);
    p.openPartyModes(c);
    expect(row("mirror").querySelector(".v2-new")).not.toBeNull();
    expect(row("triple").querySelector(".v2-new")).toBeNull();
    expect(p.partyIsNew(c)).toBe(false);
  });
});

describe("a party battle is one battle in that mode", () => {
  it("Triple starts at once with the saved deck and leaves the saved mode alone", async () => {
    const p = await load();
    const c = ctxAt(0);
    p.openPartyModes(c);
    row("triple").click();
    expect(c.startParty).toHaveBeenCalledTimes(1);
    const [play] = calls(c.startParty)[0] as [{ mode: { id: string; elixirRate: number }; deck: unknown }];
    expect(play.mode.id).toBe("triple");
    expect(play.mode.elixirRate).toBe(3);
    expect(play.deck).toBeNull();
    expect(c.closeDeckPicker).toHaveBeenCalled();
    expect(store.data[MODE_KEY]).toBeUndefined();
    expect(c.meta.gameMode.id).toBe("classic");
    // The sheet closes behind it.
    vi.advanceTimersByTime(1000);
    expect(doc.querySelector(".v2-party")).toBeNull();
  });

  it("Mirror is the game mode (one new deck for both sides), and Draft opens its picks", async () => {
    const p = await load();
    const c = ctxAt(3000);
    p.openPartyModes(c);
    row("mirror").click();
    const [play] = calls(c.startParty)[0] as [{ mode: { id: string; mirror: boolean } }];
    expect(play.mode.id).toBe("mirror");
    expect(play.mode.mirror).toBe(true);
    p.openPartyModes(c);
    row("draft").click();
    expect(c.openDraft).toHaveBeenCalledTimes(1);
    expect(c.startParty).toHaveBeenCalledTimes(1);
  });

  it("a mode that is not open yet never starts, even if asked directly", async () => {
    const p = await load();
    const c = ctxAt(0);
    p.startPartyMode(c, "mirror");
    p.startPartyMode(c, "draft");
    expect(c.startParty).not.toHaveBeenCalled();
    expect(c.openDraft).not.toHaveBeenCalled();
  });

  it("a saved deck that cannot be played opens the deck editor instead", async () => {
    const p = await load();
    const c = ctxAt(0, ["knight", "archers"], ["knight", "archers"]);
    p.startPartyMode(c, "mega");
    expect(c.startParty).not.toHaveBeenCalled();
    expect(c.openDeckPicker).toHaveBeenCalledWith({ mode: "battle" });
  });
});

describe("the Mixed-up deck", () => {
  it("shows its eight cards, all from the collection, then Go! starts one Normal battle with them", async () => {
    const p = await load();
    const owned = DECK.filter((id) => id !== "champion").slice(0, 14);
    const c = ctxAt(0, owned);
    p.openPartyModes(c);
    row("mixed").click();
    expect(c.startParty).not.toHaveBeenCalled();
    const screen = host.querySelector('[data-screen="party"]')!;
    expect(screen.dataset.title).toBe(uiTr("Mixed-up deck", "تشكيلة مخلوطة"));
    const cards = host.querySelectorAll(".v2-mixed-deck .v2-tile--big");
    expect(cards).toHaveLength(8);
    const go = host.querySelectorAll(".v2-footer button");
    expect(go).toHaveLength(1);
    go[0].click();
    go[0].click();
    expect(c.startParty).toHaveBeenCalledTimes(1);
    const [play] = calls(c.startParty)[0] as [{ mode: { id: string }; deck: CardId[] }];
    expect(play.mode.id).toBe("classic");
    expect(play.deck).toHaveLength(8);
    expect(new Set(play.deck).size).toBe(8);
    for (const id of play.deck) expect(owned).toContain(id);
    expect(store.data[MODE_KEY]).toBeUndefined();
  });

  it("the same seed shows the same deck: nothing spins or reveals one card at a time", async () => {
    const p = await load();
    const owned = DECK.filter((id) => id !== "champion");
    const c = ctxAt(0, owned);
    p.startPartyMode(c, "mixed", 9);
    const first = host.querySelectorAll(".v2-mixed-deck .v2-tile--big").map((t) => t.getAttribute("aria-label"));
    p.startPartyMode(c, "mixed", 9);
    const again = host.querySelectorAll(".v2-mixed-deck .v2-tile--big").map((t) => t.getAttribute("aria-label"));
    expect(again).toEqual(first);
    expect(host.querySelectorAll(".v2-mixed-deck [class*='spin'], .v2-mixed-deck [class*='reveal']")).toHaveLength(0);
  });
});
