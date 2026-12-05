/**
 * The finish as the HUD plays it (S16): the winning blow in slow motion,
 * the moment on the field, then the results card; a tap or key skips to the
 * card (never the finishing tap, and the skipping tap never presses a
 * button on the card); none of it under reduced motion. And the scoreboard
 * crown changes and pops only as the flying crown lands.
 *
 * The Hud runs in the fake DOM, as in resultNames.test.ts, on fake timers
 * (performance.now() included).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createBattle, type BattleState } from "../game/battle";
import { FakeEvent, installFakeDom, type FakeDocument } from "../ui/fakeDom.testkit";
import { BLOW_MS, BLOW_MS_CALM, MOMENT_MS, RESULT_TAP_GUARD_MS, REVEAL_MS_OLD, SKIP_GUARD_MS } from "./celebration";
import type { Hud, HudCallbacks } from "./hud";
import type { Outcome } from "./hudModel";

type Listener = (e: FakeEvent) => void;

let doc: FakeDocument;
let HudClass: typeof Hud;
let listeners: Map<string, Listener[]>;

function rig(cb: Partial<HudCallbacks>): Hud {
  const top = doc.createElement("div");
  const wrap = doc.createElement("div");
  const bottom = doc.createElement("div");
  const overlay = doc.createElement("div");
  overlay.id = "overlay";
  wrap.appendChild(bottom);
  doc.body.append(top, wrap, overlay);
  return new HudClass(top as never, bottom as never, overlay as never, {
    onSelectCard: () => {},
    onDeployAt: () => {},
    onRestart: () => {},
    ...cb,
  });
}

/** A battle on screen, then its end (`winner`). */
function finish(hud: Hud, winner: "player" | "enemy" | "draw" = "player"): BattleState {
  const b = createBattle();
  hud.update(b, "player");
  b.result = { winner, playerCrowns: winner === "player" ? 1 : 0, enemyCrowns: winner === "enemy" ? 1 : 0 };
  hud.update(b, "player");
  return b;
}

const card = (): boolean => doc.querySelector(".res-panel") !== null;
/** What the window's capture listeners hear (the HUD's skip listens there). */
function fire(type: string, init: Record<string, unknown> = {}): FakeEvent {
  const e = new FakeEvent(type, init);
  for (const fn of listeners.get(type) ?? []) fn(e);
  return e;
}

async function load(settings: Record<string, unknown> = {}): Promise<void> {
  vi.resetModules();
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date", "performance"] });
  doc = installFakeDom();
  const store = new Map<string, string>([["cr-clone-settings", JSON.stringify(settings)]]);
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, String(v)),
    removeItem: (k: string) => void store.delete(k),
  });
  listeners = new Map();
  vi.stubGlobal("addEventListener", (type: string, fn: Listener) => {
    listeners.set(type, [...(listeners.get(type) ?? []), fn]);
  });
  vi.stubGlobal("removeEventListener", (type: string, fn: Listener) => {
    listeners.set(type, (listeners.get(type) ?? []).filter((f) => f !== fn));
  });
  HudClass = (await import("./hud")).Hud;
}

beforeEach(async () => {
  await load();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("the finish: the blow, the moment on the field, then the card", () => {
  it("plays the moment for the outcome once the blow has played, then brings the card", () => {
    const moments: Outcome[] = [];
    const hud = rig({ onFieldMoment: (o) => (moments.push(o), true) });
    finish(hud, "player");
    vi.advanceTimersByTime(BLOW_MS - 10);
    expect(moments).toEqual([]);
    expect(card()).toBe(false);
    vi.advanceTimersByTime(20);
    expect(moments).toEqual(["win"]);
    vi.advanceTimersByTime(MOMENT_MS - 30);
    expect(card()).toBe(false);
    vi.advanceTimersByTime(40);
    expect(card()).toBe(true);
  });

  it("a loss gets the shrug's moment, a draw the wave's", async () => {
    for (const [winner, want] of [["enemy", "loss"], ["draw", "draw"]] as const) {
      await load(); // one Hud per page
      const moments: Outcome[] = [];
      const hud = rig({ onFieldMoment: (o) => (moments.push(o), true) });
      finish(hud, winner);
      vi.advanceTimersByTime(BLOW_MS + MOMENT_MS + 50);
      expect(moments).toEqual([want]);
      expect(card()).toBe(true);
    }
  });

  it("with no field to play it on, the card comes as before (1.6 s)", async () => {
    const hud = rig({ onFieldMoment: () => false });
    finish(hud);
    vi.advanceTimersByTime(BLOW_MS + 20);
    expect(card()).toBe(true);
    await load(); // one Hud per page
    const plain = rig({});
    finish(plain);
    vi.advanceTimersByTime(REVEAL_MS_OLD - 20);
    expect(card()).toBe(false);
    vi.advanceTimersByTime(40);
    expect(card()).toBe(true);
  });

  it("with reduced motion: no moment, the card after the same short pause as before", async () => {
    await load({ reduceMotion: "on" });
    const moments: Outcome[] = [];
    const hud = rig({ onFieldMoment: (o) => (moments.push(o), true) });
    finish(hud);
    vi.advanceTimersByTime(BLOW_MS_CALM + 20);
    expect(card()).toBe(true);
    vi.advanceTimersByTime(MOMENT_MS);
    expect(moments).toEqual([]);
  });

  it("a moment that fails to start never holds the card back", () => {
    const hud = rig({
      onFieldMoment: () => {
        throw new Error("no scene");
      },
    });
    finish(hud);
    vi.advanceTimersByTime(BLOW_MS + 20);
    expect(card()).toBe(true);
  });
});

describe("a tap skips to the card", () => {
  it("not the finishing tap: a tap in the first SKIP_GUARD_MS does nothing", () => {
    const hud = rig({ onFieldMoment: () => true });
    finish(hud);
    vi.advanceTimersByTime(SKIP_GUARD_MS - 100);
    fire("pointerdown");
    expect(card()).toBe(false);
    vi.advanceTimersByTime(300);
    fire("pointerdown");
    expect(card()).toBe(true);
  });

  it("during the moment, a tap brings the card at once, and the moment's timer never shows it twice", () => {
    const hud = rig({ onFieldMoment: () => true });
    finish(hud);
    vi.advanceTimersByTime(BLOW_MS + 500);
    fire("pointerdown");
    expect(card()).toBe(true);
    const panel = doc.querySelector(".res-panel");
    vi.advanceTimersByTime(MOMENT_MS);
    expect(doc.querySelector(".res-panel")).toBe(panel);
    // The listeners are gone: a later tap on the card is just a tap.
    expect(listeners.get("pointerdown") ?? []).toEqual([]);
  });

  it("the tap or key that skipped never presses a button on the card; a moment later they work", () => {
    let home = 0;
    let again = 0;
    const hud = rig({ onFieldMoment: () => true, onHome: () => home++, onRestart: () => again++ });
    finish(hud);
    vi.advanceTimersByTime(BLOW_MS + 200);
    const key = fire("keydown", { key: "Enter" });
    expect(key.defaultPrevented).toBe(true);
    expect(card()).toBe(true);
    const ok = doc.querySelector(".res-ok")!;
    const playAgain = doc.querySelector(".res-again")!;
    ok.click();
    playAgain.click();
    expect([home, again]).toEqual([0, 0]);
    vi.advanceTimersByTime(RESULT_TAP_GUARD_MS + 10);
    playAgain.click();
    expect(again).toBe(1);
    ok.click();
    expect(home).toBe(1);
  });

  it("a card that came by itself answers at once", () => {
    let home = 0;
    const hud = rig({ onFieldMoment: () => true, onHome: () => home++ });
    finish(hud);
    vi.advanceTimersByTime(BLOW_MS + MOMENT_MS + 20);
    doc.querySelector(".res-ok")!.click();
    expect(home).toBe(1);
  });

  it("only Enter, Space and Escape skip; other keys are left alone", () => {
    const hud = rig({ onFieldMoment: () => true });
    finish(hud);
    vi.advanceTimersByTime(BLOW_MS + 100);
    const a = fire("keydown", { key: "a" });
    expect(card()).toBe(false);
    expect(a.defaultPrevented).toBe(false);
    fire("keydown", { key: "Escape" });
    expect(card()).toBe(true);
  });

  it("a new match before the card stops the old finish: no card, no skip", () => {
    const hud = rig({ onFieldMoment: () => true });
    finish(hud);
    vi.advanceTimersByTime(BLOW_MS + 100);
    hud.update(createBattle(), "player");
    fire("pointerdown");
    vi.advanceTimersByTime(MOMENT_MS + 100);
    expect(card()).toBe(false);
  });
});

describe("the scoreboard crown waits for the flying crown", () => {
  const count = (side: "player" | "enemy"): string => doc.querySelector(`.crowns.${side} .crown-count`)?.textContent ?? "";
  const popped = (side: "player" | "enemy"): boolean => doc.querySelector(`.crowns.${side} .crown-count`)?.classList.contains("crown-pop") ?? false;

  it("changes and pops as the crown lands, not when the tower falls", () => {
    const hud = rig({});
    const b = createBattle();
    hud.update(b, "player");
    expect(count("player")).toMatch(/^[0٠]$/);
    // A tower falls: main.ts sends its crown flying, then the HUD's next frame sees the new count.
    const land = hud.crownFlying("player");
    b.player.crowns = 1;
    hud.update(b, "player");
    expect(count("player")).toMatch(/^[0٠]$/);
    expect(popped("player")).toBe(false);
    vi.advanceTimersByTime(900);
    hud.update(b, "player");
    expect(popped("player")).toBe(false);
    land();
    expect(count("player")).toMatch(/^[1١]$/);
    expect(popped("player")).toBe(true);
  });

  it("with no crown flying (less motion), the count changes at once", () => {
    const hud = rig({});
    const b = createBattle();
    hud.update(b, "player");
    b.enemy.crowns = 1;
    hud.update(b, "player");
    expect(count("enemy")).toMatch(/^[1١]$/);
    expect(popped("enemy")).toBe(true);
  });

  it("a flight that never reports lands anyway, and one from an old match changes nothing", () => {
    const hud = rig({});
    const b = createBattle();
    hud.update(b, "player");
    hud.crownFlying("player");
    b.player.crowns = 1;
    hud.update(b, "player");
    vi.advanceTimersByTime(1600);
    expect(count("player")).toMatch(/^[1١]$/);
    // A new match: the old flight's landing does nothing to its scoreboard.
    const land = hud.crownFlying("enemy");
    const next = createBattle();
    hud.update(next, "player");
    land();
    expect(count("enemy")).toMatch(/^[0٠]$/);
  });
});
