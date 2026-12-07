/**
 * The break reminder (S51): only on the results screen, after about the
 * chosen minutes of play counted on this tablet; one tap closes it; never
 * a countdown, never in a battle. A fixed fake clock: never the real date.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
// Vitest blanks stylesheet imports, so the file is read from disk (no Node typings here).
// @ts-expect-error -- "node:fs" has no type declarations here; Vitest runs in Node.
import { readFileSync } from "node:fs";
import type { MatchEndPayload } from "../app/hooks";
import type { BattleState } from "../game/battle";
import { memoryKV } from "../meta/kv";
import { installFakeDom, type FakeDocument, type FakeElement } from "./fakeDom.testkit";

const MIN = 60_000;
/** 1 March 2030, 10:00 UTC: a fixed day, not today. */
const DAY = Date.UTC(2030, 2, 1, 10, 0, 0);

let doc: FakeDocument;
let stop: (() => void) | null = null;

const end = (o: Partial<MatchEndPayload> = {}): MatchEndPayload => ({
  kind: "ladder",
  winner: "player",
  mySide: "player",
  myCrowns: 1,
  theirCrowns: 0,
  trophyDelta: 30,
  online: false,
  battle: {} as BattleState,
  replay: false,
  sandbox: false,
  ...o,
});

async function setup(
  opts: { minutes?: number; visible?: () => boolean; edition?: "normal" | "arabic"; before?: (slots: typeof import("../app/slots")) => void } = {},
) {
  vi.resetModules();
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date"] });
  vi.setSystemTime(DAY);
  doc = installFakeDom();
  vi.stubGlobal("addEventListener", () => {});
  vi.stubGlobal("removeEventListener", () => {});
  const local = memoryKV({ "cr-clone-arena-theme": opts.edition ?? "normal" });
  vi.stubGlobal("localStorage", local);
  const hooks = await import("../app/hooks");
  const slots = await import("../app/slots");
  opts.before?.(slots);
  const reminder = await import("./breakReminder");
  const installed = reminder.installBreakReminder({
    store: local,
    minutes: () => opts.minutes ?? 40,
    visible: opts.visible ?? (() => true),
  });
  stop = installed.stop;
  /** A battle of `mins` minutes, then its results screen's extras. */
  const battle = (mins: number, o: Partial<MatchEndPayload> = {}): HTMLElement[] => {
    hooks.emit("matchStart", { kind: "ladder", battle: {} as BattleState, mySide: "player", online: !!o.online, replay: !!o.replay });
    vi.advanceTimersByTime(mins * MIN);
    const e = end(o);
    hooks.emit("matchEnd", e);
    return slots.resultExtras(e);
  };
  const card = (extras: HTMLElement[]) => (extras as unknown as FakeElement[]).find((x) => x.classList.contains("gu-break")) ?? null;
  return { battle, card, hooks, clock: installed.clock, local };
}

beforeEach(() => {
  stop = null;
});
afterEach(() => {
  stop?.();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("the break reminder", () => {
  it("waits for about 40 minutes of play, then comes on the results screen with a picture and one X", async () => {
    const { battle, card } = await setup();
    for (let i = 0; i < 9; i++) expect(card(battle(4))).toBeNull(); // 36 minutes
    expect(card(battle(3))).toBeNull(); // 39
    const c = card(battle(3))!; // 42
    expect(c).not.toBeNull();
    expect(c.innerHTML).toContain("gu-break__art");
    expect(c.querySelector("b")!.textContent).toBe("Good time for a break?");
    expect(c.querySelector(".gu-break__text span")!.textContent).toBe("Stand up, have a drink, rest your eyes.");
    // No clock, no countdown, no number at all.
    expect(c.textContent).not.toMatch(/[0-9]/);
    const x = c.querySelector(".gu-break__close")!;
    expect(x.getAttribute("aria-label")).toBe("Close");
    doc.body.appendChild(c);
    x.click();
    expect(doc.querySelector(".gu-break")).toBeNull();
  });

  it("comes first among the results screen's lines, so a phone's panel shows it above the pinned buttons", async () => {
    let tip: HTMLElement | null = null;
    let off = (): void => {};
    // A line registered before the reminder (a coach tip, say).
    const { battle, card } = await setup({
      before: (slots) => {
        tip = document.createElement("div");
        off = slots.registerResultExtra(() => tip);
      },
    });
    for (let i = 0; i < 9; i++) battle(4); // 36 minutes
    const extras = battle(5); // 41
    expect(card(extras)).not.toBeNull();
    expect(extras[0]).toBe(card(extras));
    expect(extras).toContain(tip);
    off();
  });

  it("is never shown in a battle: only the results screen carries it", async () => {
    const { hooks, card, battle } = await setup();
    hooks.emit("matchStart", { kind: "ladder", battle: {} as BattleState, mySide: "player", online: false, replay: false });
    vi.advanceTimersByTime(90 * MIN);
    expect(doc.querySelector(".gu-break")).toBeNull();
    expect(card(battle(0))).not.toBeNull();
  });

  it("once shown, the next waits for another full stretch of play", async () => {
    const { battle, card } = await setup();
    expect(card(battle(41))).not.toBeNull();
    expect(card(battle(3))).toBeNull();
    for (let i = 0; i < 12; i++) battle(3); // 36 more minutes, never shown
    expect(card(battle(5))).not.toBeNull();
  });

  it("follows the grown-up's choice: 20 or 60 minutes, or never", async () => {
    const twenty = await setup({ minutes: 20 });
    expect(twenty.card(twenty.battle(19))).toBeNull();
    expect(twenty.card(twenty.battle(2))).not.toBeNull();
    stop?.();
    const sixty = await setup({ minutes: 60 });
    expect(sixty.card(sixty.battle(45))).toBeNull();
    expect(sixty.card(sixty.battle(16))).not.toBeNull();
    stop?.();
    const off = await setup({ minutes: 0 });
    expect(off.card(off.battle(180))).toBeNull();
  });

  it("is on by default at 40 minutes, read from the Grown-ups corner", async () => {
    vi.resetModules();
    const grown = await import("../app/grownUps");
    expect(grown.grownUps(memoryKV()).breakMinutes).toBe(40);
  });

  it("counts only time the game is on screen", async () => {
    let shown = false;
    const { battle, card } = await setup({ visible: () => shown });
    expect(card(battle(120))).toBeNull();
    shown = true;
    expect(card(battle(41))).not.toBeNull();
  });

  it("skips a watched replay, and comes after a friend game too", async () => {
    const { battle, card } = await setup();
    expect(card(battle(45, { replay: true }))).toBeNull();
    expect(card(battle(1, { online: true }))).not.toBeNull();
  });

  it("a ten-minute break starts the count again", async () => {
    const { battle, card, hooks } = await setup();
    battle(35);
    // Ten minutes on Home with nobody touching: menus stop counting after a few minutes, then it is a break.
    vi.advanceTimersByTime(14 * MIN);
    hooks.emit("input", { kind: "select" });
    expect(card(battle(6))).toBeNull();
  });

  it("speaks Arabic in the Golden Age", async () => {
    const { battle, card } = await setup({ edition: "arabic" });
    const c = card(battle(41))!;
    expect(c.querySelector("b")!.textContent).toBe("ما رأيك في استراحة قصيرة؟");
    expect(c.querySelector(".gu-break__text span")!.textContent).toBe("قم وتحرّك، واشرب ماءً، وأرِح عينيك.");
    expect(c.querySelector(".gu-break__close")!.getAttribute("aria-label")).toBe("إغلاق");
  });

  it("writes play time only to this tablet's own key", async () => {
    const { battle, local } = await setup();
    battle(5);
    expect(Object.keys(local.data).sort()).toEqual(["cr-clone-arena-theme", "cr-clone-play-clock"]);
  });
});

describe("the card is compact (round 10)", () => {
  const css: string = readFileSync(new URL("./styles/grownups.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  const rule = (sel: string): string => {
    const m = new RegExp(`(?:^|\\})\\s*${sel.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*\\{([^}]*)\\}`).exec(css);
    return m ? m[1] : "";
  };

  it("picture and title share a row with the X in its corner; the sentence runs under them across the card", () => {
    expect(rule(".gu-break")).toContain('grid-template-areas: "art title" "line line"');
    expect(rule(".gu-break")).toContain("position: relative");
    expect(rule(".gu-break__text")).toContain("display: contents");
    expect(rule(".gu-break__text b")).toContain("grid-area: title");
    expect(rule(".gu-break__text b")).toContain("padding-inline-end: 40px");
    expect(rule(".gu-break__text span")).toContain("grid-area: line");
    expect(rule(".gu-break__close")).toContain("position: absolute");
    // Under 360 px with bigger text the words take the picture's room.
    expect(css).toMatch(/@media \(max-width: 359px\) \{\s*:root:not\(\[data-text-scale="normal"\]\) \.gu-break \{ grid-template-columns: minmax\(0, 1fr\); grid-template-areas: "title" "line"; \}\s*:root:not\(\[data-text-scale="normal"\]\) \.gu-break__art \{ display: none; \}/);
  });

  it("still names itself, its two sentences and its one X", () => {
    const words: string = readFileSync(new URL("./breakReminder.ts", import.meta.url), "utf8");
    expect(words).toContain('tr("Good time for a break?", "ما رأيك في استراحة قصيرة؟")');
    expect(words).toContain('tr("Stand up, have a drink, rest your eyes.", "قم وتحرّك، واشرب ماءً، وأرِح عينيك.")');
  });
});
