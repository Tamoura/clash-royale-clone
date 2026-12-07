/**
 * The start card of a puzzle or trail battle (round 11): its time to read
 * counts over the frames it is drawn on. On a slow tablet the battle can
 * take a few seconds to build after the child taps Play; the card's 5.2 s
 * used to run during that, so a line like "They start with no Sparks. Race
 * them!" showed for only about two seconds. A card with no frame drawn at
 * all still goes on time, as before.
 *
 * The Hud runs in the fake DOM on fake timers (performance.now() included),
 * as in hudFinish.test.ts.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createBattle, type BattleState } from "../game/battle";
import { installFakeDom, type FakeDocument } from "../ui/fakeDom.testkit";
import type { Hud } from "./hud";

let doc: FakeDocument;
let HudClass: typeof Hud;
let mod: typeof import("./hud");

function rig(): Hud {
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
  });
}

const shown = (): boolean => {
  const g = doc.querySelector(".hud-goal") as unknown as { hidden: boolean } | null;
  return g !== null && !g.hidden;
};

/** `ms` of frames, one every 16 ms, each drawing the HUD. */
function frames(hud: Hud, b: BattleState, ms: number): void {
  for (let t = 0; t < ms; t += 16) {
    vi.advanceTimersByTime(16);
    hud.update(b, "player");
  }
}

/** The battle on screen, then its start card. */
function start(): { hud: Hud; b: BattleState } {
  const hud = rig();
  const b = createBattle();
  hud.update(b, "player");
  hud.showStartCard("<i></i>", { head: "Race to the King", sub: "They start with no Sparks. Race them!", hint: null });
  return { hud, b };
}

beforeEach(async () => {
  vi.resetModules();
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date", "performance"] });
  doc = installFakeDom();
  const store = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, String(v)),
    removeItem: (k: string) => void store.delete(k),
  });
  vi.stubGlobal("addEventListener", () => {});
  vi.stubGlobal("removeEventListener", () => {});
  mod = await import("./hud");
  HudClass = mod.Hud;
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("the start card's time to read", () => {
  it("drawn from the start: it goes after its time, as before", () => {
    const { hud, b } = start();
    expect(shown()).toBe(true);
    frames(hud, b, mod.GOAL_CARD_MS - 200);
    expect(shown()).toBe(true);
    frames(hud, b, 400);
    expect(shown()).toBe(false);
  });

  it("a battle that takes 3 s to build does not eat it: still up 5 s after the first frame", () => {
    const { hud, b } = start();
    vi.advanceTimersByTime(3000); // the battle is being built: no frame drawn
    frames(hud, b, mod.GOAL_CARD_MS - 300);
    expect(shown()).toBe(true);
    frames(hud, b, 600);
    expect(shown()).toBe(false);
  });

  it("one long frame (a stall) counts for a quarter of a second at most", () => {
    const { hud, b } = start();
    frames(hud, b, 1000);
    vi.advanceTimersByTime(3000);
    hud.update(b, "player"); // the frame after the stall
    frames(hud, b, mod.GOAL_CARD_MS - 1000 - mod.GOAL_FRAME_CAP_MS - 200);
    expect(shown()).toBe(true);
    frames(hud, b, 600);
    expect(shown()).toBe(false);
  });

  it("with no frame drawn at all it goes on time", () => {
    start();
    vi.advanceTimersByTime(mod.GOAL_CARD_MS - 100);
    expect(shown()).toBe(true);
    vi.advanceTimersByTime(200);
    expect(shown()).toBe(false);
  });

  it("a card with a hint keeps its longer time, counted the same way", () => {
    const hud = rig();
    const b = createBattle();
    hud.update(b, "player");
    hud.showStartCard("<i></i>", { head: "Just Three Cards", sub: null, hint: "Giant, then Musketeer behind." });
    vi.advanceTimersByTime(2000);
    frames(hud, b, mod.GOAL_HINT_MS - 300);
    expect(shown()).toBe(true);
    frames(hud, b, 600);
    expect(shown()).toBe(false);
  });

  it("once something else hid it (the battle ended), its timer only tidies up", () => {
    const { hud, b } = start();
    frames(hud, b, 1000);
    b.result = { winner: "player", playerCrowns: 1, enemyCrowns: 0 };
    hud.update(b, "player");
    expect(shown()).toBe(false);
    vi.advanceTimersByTime(mod.GOAL_CARD_MS);
    // It stays hidden, and the start card's own look is taken off.
    expect(shown()).toBe(false);
    const g = doc.querySelector(".hud-goal") as unknown as { classList: { contains(c: string): boolean } };
    expect(g.classList.contains("is-puzzle")).toBe(false);
  });
});

describe("the lane shield's start card (round 11 review)", () => {
  it("goes as soon as the child taps Shield (the lane targets would sit on its words), and stays gone", () => {
    const hud = rig();
    const b = createBattle();
    hud.update(b, "player");
    hud.showStartCard("<i></i>", { head: "Lane shield", sub: "It stops their troops in one lane.", hint: "One each. Tap {pic}, then a lane.", hintPic: { icon: "shield", word: "Shield" } });
    frames(hud, b, 500);
    expect(shown()).toBe(true);
    hud.dismissStartCard();
    expect(shown()).toBe(false);
    frames(hud, b, mod.GOAL_HINT_MS);
    expect(shown()).toBe(false);
    // Nothing to put away: nothing happens.
    hud.dismissStartCard();
    expect(shown()).toBe(false);
  });

  it("its hint shows the shield's own picture and word where it says to tap", () => {
    const hud = rig();
    hud.showStartCard("<i></i>", { head: "Lane shield", sub: null, hint: "One each. Tap {pic}, then a lane.", hintPic: { icon: "shield", word: "Shield" } });
    const pic = doc.querySelector(".hud-goal__pic") as unknown as { textContent: string; innerHTML: string } | null;
    expect(pic).not.toBeNull();
    expect(pic!.textContent).toBe("Shield");
    expect(pic!.innerHTML).toContain("ui-icon");
    const hint = doc.querySelector(".hud-goal__hint") as unknown as { textContent: string };
    expect(hint.textContent).toBe("One each. Tap Shield, then a lane.");
    expect(hint.textContent).not.toContain("{pic}");
  });

  it("a hint with no picture is plain words, as before", () => {
    const into = doc.createElement("span") as unknown as HTMLElement;
    mod.hintWords(into, "Fireball the Cannon.");
    expect(into.textContent).toBe("Fireball the Cannon.");
  });
});
