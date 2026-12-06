/**
 * A friend's deck from a deck link or its QR code (S21): the deck shows on
 * Home and the child is asked first. Nothing changes until "Use in Deck 1";
 * "Not now" changes nothing. The deck code's own share sheet carries the
 * QR code of that link. Both editions; the clock is fake.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AppCtx } from "../app/ctx";
import type { CardId } from "../game/cards";
import { encodeDeck } from "../meta/deckCode";
import { installFakeDom, type FakeDocument, type FakeElement } from "./fakeDom.testkit";
import { readQr, svgMatrix } from "./qrReader.testkit";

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

const MINE: CardId[] = ["knight", "archers", "giant", "fireball", "musketeer", "mini-pekka", "baby-dragon", "arrows"];
const FRIEND: CardId[] = ["wizard", "witch", "skeletons", "archers", "valkyrie", "hog-rider", "cannon", "zap"];
const OWNED: CardId[] = [...new Set([...MINE, "wizard", "skeletons", "valkyrie", "cannon", "zap", "hog-rider", "witch"] as CardId[])];
const codeOf = (cards: CardId[]): string => {
  const r = encodeDeck(cards);
  if (!r.ok) throw new Error(r.error);
  return r.code;
};

let doc: FakeDocument;

async function boot(opts: { search: string; edition?: "normal" | "arabic"; tutored?: boolean; owned?: CardId[]; variant?: string | null }) {
  vi.resetModules();
  doc = installFakeDom();
  const store = memStorage({
    "cr-clone-arena-theme": opts.edition ?? "normal",
    ...(opts.tutored === false ? {} : { "cr-clone-tutorial": "done" }),
  });
  vi.stubGlobal("localStorage", store);
  vi.stubGlobal("sessionStorage", memStorage());
  vi.stubGlobal("addEventListener", () => {});
  vi.stubGlobal("removeEventListener", () => {});
  vi.stubGlobal("requestAnimationFrame", () => 0);
  vi.stubGlobal("location", { search: opts.search, hash: "", href: `http://localhost/${opts.search}`, pathname: "/", hostname: "localhost", host: "localhost", protocol: "http:", origin: "http://localhost" });
  vi.stubGlobal("history", { state: null, replaceState: vi.fn() });
  const hooks = await import("../app/hooks");
  const i18n = await import("./i18n");
  const wire = await import("./deckLinkWire");
  const picker = await import("./screens/deckPicker");
  // The deck editor loads on first use (src/app/pieces.ts): in, as after the quiet warm-up.
  await (await import("../app/pieces")).deckPickerPiece.load();
  const deck = MINE.slice();
  const ctx = {
    tr: i18n.tr,
    sound: {},
    variant: opts.variant === undefined ? "clash" : opts.variant,
    meta: { profile: { trophies: 0, owned: (opts.owned ?? OWNED).slice(), deck }, playerDeck: deck },
    openDeckPicker: vi.fn(),
    persistProfile: vi.fn(),
  } as unknown as AppCtx;
  const home = () => hooks.emit("screen", { id: "home", sceneMode: "diorama" });
  const sheet = (): FakeElement | null => doc.querySelector(".dq-link-sheet");
  const buttons = (): FakeElement[] => (sheet()?.querySelectorAll(".dq-link__actions button") ?? []) as FakeElement[];
  return { ctx, wire, picker, hooks, home, sheet, buttons, store, deck };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
});
afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("a deck link opened on this tablet", () => {
  it("shows the friend's deck on Home and asks first; the link leaves the address bar", async () => {
    const code = codeOf(FRIEND);
    const s = await boot({ search: `?deck=${code}` });
    s.home();
    s.wire.handleDeckLink(s.ctx);
    expect(vi.mocked(history.replaceState)).toHaveBeenCalledWith(null, "", "/");
    const sheet = s.sheet()!;
    expect(sheet).not.toBeNull();
    expect(sheet.querySelector(".ui-sheet__title")!.textContent).toBe("A friend's deck");
    expect(sheet.querySelectorAll(".dq-mini-deck .v2-tile")).toHaveLength(8);
    expect(sheet.querySelector(".dq-msg")!.textContent).toBe("A real deck! You have every card in it.");
    expect(sheet.querySelector(".dq-hint")!.textContent).toBe("Use it in Deck 1? Its cards change to these.");
    expect(s.buttons().map((b) => b.textContent)).toEqual(["Use in Deck 1", "Not now"]);
    // Nothing has changed yet.
    expect(s.ctx.meta.playerDeck).toEqual(MINE);
    expect(s.ctx.openDeckPicker).not.toHaveBeenCalled();
    expect(s.store.getItem("cr-clone-deck")).toBeNull();
  });

  it("'Use in Deck 1' opens the deck editor with the friend's deck to load", async () => {
    const s = await boot({ search: `?deck=${codeOf(FRIEND)}` });
    s.home();
    s.wire.handleDeckLink(s.ctx);
    s.buttons()[0].click();
    expect(s.ctx.openDeckPicker).toHaveBeenCalledWith({ mode: "deck", load: FRIEND });
  });

  it("'Not now' changes nothing", async () => {
    const s = await boot({ search: `?deck=${codeOf(FRIEND)}` });
    s.home();
    s.wire.handleDeckLink(s.ctx);
    s.buttons()[1].click();
    vi.advanceTimersByTime(1000);
    expect(s.ctx.openDeckPicker).not.toHaveBeenCalled();
    expect(s.ctx.meta.playerDeck).toEqual(MINE);
    expect(s.ctx.persistProfile).not.toHaveBeenCalled();
  });

  it("names the cards not found yet", async () => {
    const s = await boot({ search: `?deck=${codeOf(FRIEND)}`, owned: MINE });
    s.home();
    s.wire.handleDeckLink(s.ctx);
    expect(s.sheet()!.querySelector(".dq-msg")!.textContent).toMatch(/not found yet|still locked|locked/i);
    expect(s.sheet()!.querySelectorAll(".dq-mini-deck .dq-is-locked").length).toBe(7);
  });

  it("waits while another sheet is open, and until the guided first battle is done", async () => {
    const s = await boot({ search: `?deck=${codeOf(FRIEND)}`, tutored: false });
    const other = document.createElement("div");
    other.className = "ui-sheet";
    document.body.appendChild(other);
    s.home();
    s.wire.handleDeckLink(s.ctx);
    vi.advanceTimersByTime(3000);
    expect(s.sheet()).toBeNull();
    other.remove();
    vi.advanceTimersByTime(3000);
    expect(s.sheet()).toBeNull(); // the lesson is still ahead
    localStorage.setItem("cr-clone-tutorial", "done");
    vi.advanceTimersByTime(800);
    expect(s.sheet()).not.toBeNull();
  });

  it("not on Home (a battle): it waits for the next Home", async () => {
    const s = await boot({ search: `?deck=${codeOf(FRIEND)}` });
    s.hooks.emit("screen", { id: "battle", sceneMode: "battle" });
    s.wire.handleDeckLink(s.ctx);
    vi.advanceTimersByTime(5000);
    expect(s.sheet()).toBeNull();
    s.home();
    expect(s.sheet()).not.toBeNull();
  });

  it("a link that is no real deck asks nothing (and still leaves the address bar)", async () => {
    const s = await boot({ search: "?deck=NOT-A-DECK" });
    s.home();
    s.wire.handleDeckLink(s.ctx);
    expect(vi.mocked(history.replaceState)).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(5000);
    expect(s.sheet()).toBeNull();
  });

  it("before an edition is picked it waits (the edition gate reloads with the link intact)", async () => {
    const s = await boot({ search: `?deck=${codeOf(FRIEND)}`, variant: null });
    s.home();
    s.wire.handleDeckLink(s.ctx);
    expect(vi.mocked(history.replaceState)).not.toHaveBeenCalled();
    expect(s.sheet()).toBeNull();
  });

  it("in the Golden Age, in Arabic", async () => {
    const s = await boot({ search: `?deck=${codeOf(FRIEND)}`, edition: "arabic" });
    s.home();
    s.wire.handleDeckLink(s.ctx);
    const sheet = s.sheet()!;
    expect(sheet.querySelector(".ui-sheet__title")!.textContent).toBe("تشكيلة من صديق");
    expect(sheet.querySelector(".dq-hint")!.textContent).toBe("هل تستخدمها في تشكيلة ١؟ ستتغيّر بطاقاتها إلى هذه.");
    expect(s.buttons().map((b) => b.textContent)).toEqual(["استخدمها في تشكيلة ١", "ليس الآن"]);
  });
});

describe("the deck code's share sheet", () => {
  for (const edition of ["normal", "arabic"] as const) {
    it(`carries a QR code of the deck link, which reads back to the same deck (${edition})`, async () => {
      const s = await boot({ search: "", edition });
      s.picker.openShareSheet(s.ctx, FRIEND, "Deck 1");
      const art = doc.querySelector(".dq-share .dq-qr__art")!;
      const text = readQr(svgMatrix(art.innerHTML)).text;
      expect(text).toBe(`http://localhost/?deck=${codeOf(FRIEND)}`);
      const { deckFromSearch } = await import("../meta/deckLink");
      expect(deckFromSearch(new URL(text).search)?.cards).toEqual(FRIEND);
      expect(art.innerHTML).toContain(edition === "normal" ? 'aria-label="QR code of this deck"' : 'aria-label="رمز QR لهذه التشكيلة"');
      expect(doc.querySelector(".dq-qr__note")!.textContent).toBe(
        edition === "normal" ? "Or your friend points their camera here." : "أو يوجّه صديقك كاميرا جهازه إلى هنا.",
      );
      // The code and Copy code stay as they were.
      expect(doc.querySelector(".dq-share .dq-code")).not.toBeNull();
    });
  }
});
