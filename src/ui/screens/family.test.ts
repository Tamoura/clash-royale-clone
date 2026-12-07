/**
 * Family turns on screen (S42): who takes a turn (the tablet's players by
 * badge, and guests), each with their own gentle level; whose turn it is;
 * the results card; the shared family total with one kind moment each and
 * no ranking.
 */
// @ts-expect-error -- "node:fs" has no type declarations here; Vitest runs in Node.
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AppCtx } from "../../app/ctx";
import type { BattleState } from "../../game/battle";
import { DEFAULT_DECK, type CardId } from "../../game/cards";
import { PLAYERS_KEY } from "../../meta/players";
import { installFakeDom, type FakeDocument, type FakeElement } from "../fakeDom.testkit";
import { WORDS_PER_LINE, longestSentence } from "../wordCount";

vi.mock("../cardFrame", () => ({ makeCardCanvas: () => document.createElement("canvas") }));
vi.mock("./settings", () => ({ openSettings: () => {} }));
vi.mock("../tutorialOverlay", () => ({ startTeachGrownUp: vi.fn(), startTutorial: () => {}, HAND_SVG: "" }));
vi.mock("../../render3d/cardportraits", () => ({ cardPortrait: () => null }));
vi.mock("./frame", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./frame")>()),
  mountSubscreen: (ctx: AppCtx, o: { id: string; title: string; build: (b: HTMLElement) => void; footer?: HTMLElement; onBack?: () => void }) => {
    const root = document.createElement("div");
    root.dataset.screen = o.id;
    root.dataset.title = o.title;
    const body = document.createElement("div");
    root.appendChild(body);
    o.build(body);
    if (o.footer) root.appendChild(o.footer);
    (ctx.pickerRoot as unknown as FakeElement).replaceChildren(root as unknown as FakeElement);
    return { root, body };
  },
}));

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

const FOE: CardId[] = ["knight", "archers", "giant", "musketeer", "fireball", "arrows", "valkyrie", "cannon"];
let doc: FakeDocument;
let host: FakeElement;
let uiTr: (en: string, ar: string) => string = (en) => en;

function ctx(): AppCtx {
  return {
    tr: (en: string, ar: string) => uiTr(en, ar),
    sound: {},
    pickerRoot: host,
    meta: { playerDeck: DEFAULT_DECK.slice(), profile: { trophies: 0 } },
    botDeck: () => FOE.slice(),
    startFamilyTurn: vi.fn(),
    openHome: vi.fn(),
    hud: { dismiss: vi.fn() },
  } as unknown as AppCtx;
}

async function load(init: Record<string, string> = {}) {
  vi.resetModules();
  doc = installFakeDom();
  host = doc.createElement("div");
  vi.stubGlobal("localStorage", memStorage(init));
  vi.stubGlobal("sessionStorage", memStorage());
  vi.stubGlobal("addEventListener", () => {});
  vi.stubGlobal("removeEventListener", () => {});
  const f = await import("./family");
  uiTr = (await import("../i18n")).tr;
  const hooks = await import("../../app/hooks");
  const slots = await import("../../app/slots");
  f.resetFamily();
  return { f, hooks, slots };
}

const calls = (fn: unknown) => (fn as { mock: { calls: unknown[][] } }).mock.calls;
const tap = (el: FakeElement | null) => (el as FakeElement).click();
const button = (label: string) => host.querySelectorAll("button").find((b) => b.textContent?.includes(label)) ?? null;

/** A finished turn's battle, as main.ts hands it to the hooks. */
function playTurn(hooks: typeof import("../../app/hooks"), crowns: number): BattleState {
  const b = {
    entities: [],
    player: { crowns, stats: { damageDealt: 0, damageByCard: { knight: 400 } } },
    enemy: { crowns: 0, stats: { damageDealt: 0, damageByCard: {} } },
  } as unknown as BattleState;
  hooks.emit("matchStart", { kind: "ladder", battle: b, mySide: "player", online: false, replay: false });
  hooks.emit("matchEnd", { kind: "ladder", winner: "player", mySide: "player", myCrowns: crowns, theirCrowns: 0, trophyDelta: 0, online: false, battle: b, replay: false, sandbox: true });
  return b;
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("Family turns", () => {
  it("opening it takes the quiet NEW off the Trail tab's Family turns tile", async () => {
    const { f } = await load();
    expect(localStorage.getItem("cr-clone-tiles-seen")).toBeNull();
    f.openFamily(ctx());
    expect(JSON.parse(localStorage.getItem("cr-clone-tiles-seen")!)).toEqual(["family"]);
  });

  it("lists the tablet's players by badge, adds guests with a free badge, each with their own gentle level", async () => {
    const roster = { v: 1, gen: 0, active: "p1", next: 3, players: [{ id: "p1", crest: 0 }, { id: "p2", crest: 3 }] };
    const { f } = await load({ [PLAYERS_KEY]: JSON.stringify(roster) });
    const c = ctx();
    f.openFamily(c);
    const members = () => host.querySelectorAll(".fam-member");
    expect(members().map((m) => m.dataset.crest)).toEqual(["0", "3"]);
    // Four gentle levels each, Friendly picked.
    const levels = members()[0].querySelectorAll(".ui-seg__opt");
    expect(levels.map((b) => b.textContent)).toEqual(["Warm-up", "Friendly", "Steady", "Fair"].map((w, i) => uiTr(w, ["إحماء", "ودود", "متمهّل", "متكافئ"][i])));
    expect(members()[0].querySelector(".ui-seg__opt.is-selected")!.textContent).toBe(uiTr("Friendly", "ودود"));
    // A guest picks a badge nobody has.
    tap(button(uiTr("Add a guest", "أضف ضيفًا")));
    const picks = doc.querySelectorAll(".fam-guest__pick").map((b) => b.dataset.crest);
    expect(picks).toEqual(["1", "2", "4", "5", "6", "7"]);
    tap(doc.querySelector('.fam-guest__pick[data-crest="5"]'));
    expect(members().map((m) => `${m.dataset.crest}${m.dataset.guest}`)).toEqual(["00", "30", "51"]);
    // The guest picks Warm-up.
    tap(members()[2].querySelectorAll(".ui-seg__opt")[0]);
    tap(button(uiTr("Start the turns", "ابدأ الأدوار")));
    expect(host.querySelector(".fam-turn__title")!.textContent).toBe(uiTr(...f.turnTitle(0)));
    expect(f.turnTitle(0)).toEqual(["Kite's turn!", `الدور الآن: ${f.badgeName(0)[1]}!`]);
    tap(button(uiTr("Play", "العب")));
    const [plan] = calls(c.startFamilyTurn)[0] as [{ tier: string; kind: string; modeId: string; setup: { decks: CardId[][] } }];
    expect(plan.tier).toBe("rookie");
    expect(plan.kind).toBe("ladder");
    expect(plan.modeId).toBe("classic");
    expect(plan.setup.decks).toEqual([DEFAULT_DECK, FOE]);
  });

  for (const edition of ["normal", "arabic"] as const) {
    it(`(${edition}) a head start is chosen for one member: shown on their hand-off card and built into their turn only (S44)`, async () => {
      const roster = { v: 1, gen: 0, active: "p1", next: 3, players: [{ id: "p1", crest: 0 }, { id: "p2", crest: 3 }] };
      const { f, hooks } = await load({ [PLAYERS_KEY]: JSON.stringify(roster), "cr-clone-arena-theme": edition });
      const { TWIST_WORDS: W } = await import("../twistWords");
      const { HEAD_STARTS } = await import("../../match/twists");
      const { battleFromSetup } = await import("../../match/tape");
      const c = ctx();
      f.openFamily(c);
      const members = () => host.querySelectorAll(".fam-member");
      // Off for everyone until chosen.
      expect(members().map((m) => m.querySelector(".fam-head")!.getAttribute("aria-pressed"))).toEqual(["false", "false"]);
      const second = members()[1].querySelector(".fam-head")!;
      expect(second.textContent).toBe(uiTr(...W.familyToggle));
      tap(second);
      expect(second.getAttribute("aria-pressed")).toBe("true");
      tap(button(uiTr("Start the turns", "ابدأ الأدوار")));
      // The first member has none: no line, an ordinary battle.
      expect(host.querySelector(".fam-turn__head")).toBeNull();
      tap(button(uiTr("Play", "العب")));
      const [first] = calls(c.startFamilyTurn)[0] as [{ setup: Parameters<typeof battleFromSetup>[0] }];
      expect(first.setup.start).toBeUndefined();
      expect(battleFromSetup(first.setup).player.sparksRate).toBeUndefined();
      // The second member's turn says it, and their battle has it.
      f.registerFamily();
      playTurn(hooks, 1);
      expect(f.familyTakesOver(c)).toBe(true);
      expect(host.querySelector(".fam-turn__head")!.textContent).toBe(uiTr(...W.familyHandOff));
      tap(button(uiTr("Play", "العب")));
      const [second2] = calls(c.startFamilyTurn)[1] as [{ setup: Parameters<typeof battleFromSetup>[0] }];
      expect(second2.setup.start).toEqual({ player: HEAD_STARTS[1] });
      const b = battleFromSetup(second2.setup);
      expect(b.player.elixir.amount).toBe(HEAD_STARTS[1].sparks);
      expect(b.player.sparksRate).toBe(HEAD_STARTS[1].sparksRate);
      expect(b.enemy.sparksRate).toBeUndefined();
    });
  }

  it("each turn's crowns join one family total; the end shows it and one kind moment each, no ranking", async () => {
    const { f, hooks, slots } = await load();
    const c = ctx();
    const offLine = slots.registerResultExtra(() => document.createElement("p") as unknown as HTMLElement);
    f.registerFamily();
    f.openFamily(c);
    tap(button(uiTr("Add a guest", "أضف ضيفًا")));
    tap(doc.querySelector('.fam-guest__pick[data-crest="4"]'));
    tap(button(uiTr("Start the turns", "ابدأ الأدوار")));
    // Turn 1: the kite.
    tap(button(uiTr("Play", "العب")));
    const b1 = playTurn(hooks, 2);
    const end1 = { kind: "ladder" as const, winner: "player" as const, mySide: "player" as const, myCrowns: 2, theirCrowns: 0, trophyDelta: 0, online: false, battle: b1, replay: false, sandbox: true };
    // The family card comes before the other lines (seen without scrolling).
    expect(slots.resultExtras(end1)[0].classList.contains("fam-result")).toBe(true);
    offLine();
    const card = slots.resultExtras(end1);
    expect(card).toHaveLength(1);
    expect(card[0].textContent).toContain(uiTr("Your crowns join the family total.", "تيجانك تنضمّ إلى مجموع العائلة."));
    // Play again never replays the turn: it says where it goes, the next player.
    expect(f.familyAgainLabel(b1)).toBe(uiTr("Next turn", "الدور التالي"));
    expect(f.familyAgainLabel({} as BattleState)).toBeNull();
    // One way on in the card: the pinned Play again and OK (no third button).
    expect(card[0].querySelectorAll("button")).toHaveLength(0);
    // The battle's own OK comes back to the round: the guest's turn.
    expect(f.familyTakesOver(c)).toBe(true);
    expect(host.querySelector(".fam-turn__title")!.textContent).toBe(uiTr(...f.turnTitle(4)));
    tap(button(uiTr("Play", "العب")));
    const b2 = playTurn(hooks, 1);
    // The last turn's Play again goes to the total.
    expect(f.familyAgainLabel(b2)).toBe(uiTr("Family total", "مجموع العائلة"));
    expect(f.familyTakesOver(c)).toBe(true);
    expect(f.familyAgainLabel(b2)).toBeNull();
    // The total.
    expect(host.querySelector('[data-screen="family-total"]') ?? host.querySelector(".fam-total")).not.toBeNull();
    const text = host.textContent!;
    expect(text).toContain(uiTr(...f.totalWords(3)));
    expect(host.querySelectorAll(".fam-moment")).toHaveLength(2);
    expect(text).not.toMatch(/winner|first place|1st|best player|ranking/i);
    for (const p of host.querySelectorAll(".fam-moment__text, .fam-total__line")) {
      expect(longestSentence(p.textContent!), p.textContent!).toBeLessThanOrEqual(WORDS_PER_LINE);
    }
    // Done: Home, and the round is gone.
    tap(button(uiTr("Done", "تمّ")));
    expect(calls(c.openHome)).toHaveLength(1);
    expect(f.familyActive()).toBe(false);
  });

  it("an ordinary battle started while the round waits is not taken for a turn", async () => {
    const { f, hooks } = await load();
    const c = ctx();
    f.registerFamily();
    f.openFamily(c);
    tap(button(uiTr("Start the turns", "ابدأ الأدوار")));
    // Not Play: the child leaves to Home and plays a trophy battle.
    playTurn(hooks, 3);
    expect(f.familyActive()).toBe(false);
    expect(f.familyTakesOver(c)).toBe(false);
  });

  it("moments name cards after a colon and speak kindly", async () => {
    const { f } = await load();
    expect(f.momentWords({ kind: "top-card", card: "giant" })[1]).toMatch(/^أقوى بطاقة: /);
    expect(f.momentWords({ kind: "brave" })).toEqual(["A brave try!", "محاولة شجاعة!"]);
    expect(f.momentWords({ kind: "rested" })).toEqual(["Sat this one out", "استراحة هذه المرة"]);
  });

  it("a skipped turn sits out: it is never called a brave try, and adds nothing", async () => {
    const { f, hooks } = await load();
    const c = ctx();
    f.registerFamily();
    f.openFamily(c);
    tap(button(uiTr("Add a guest", "أضف ضيفًا")));
    tap(doc.querySelector('.fam-guest__pick[data-crest="4"]'));
    tap(button(uiTr("Start the turns", "ابدأ الأدوار")));
    tap(button(uiTr("Skip this turn", "تخطَّ هذا الدور")));
    tap(button(uiTr("Play", "العب")));
    playTurn(hooks, 2);
    expect(f.familyTakesOver(c)).toBe(true);
    const moments = host.querySelectorAll(".fam-moment__text").map((p) => p.textContent);
    expect(moments[0]).toBe(uiTr("Sat this one out", "استراحة هذه المرة"));
    expect(moments[1]).not.toBe(uiTr("A brave try!", "محاولة شجاعة!"));
    expect(moments.join(" ")).not.toMatch(/tower came down|towers came down|سقط/);
    expect(host.textContent).toContain(uiTr(...f.totalWords(2)));
  });

  it("Sit out reads as something to do, and ending the round says the total is wiped (Arabic)", async () => {
    const roster = { v: 1, gen: 0, active: "p1", next: 3, players: [{ id: "p1", crest: 0 }] };
    const { f } = await load({ [PLAYERS_KEY]: JSON.stringify(roster) });
    f.openFamily(ctx());
    const toggle = host.querySelector(".fam-member__toggle")!;
    expect(toggle.textContent).toBe(uiTr("Sit out", "استرح"));
    const src = readFileSync(decodeURIComponent(new URL("./family.ts", import.meta.url).pathname), "utf8") as string;
    expect(src).not.toContain("خارج الدور");
    expect(src).not.toContain("سيذهب");
    expect(src).toContain("سيُمحى مجموع العائلة حتى الآن.");
  });
});
