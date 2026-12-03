/**
 * Battle help on screen (S30): a new enemy's picture card, an enemy held
 * still and the once-ever King tip. Only solo battles pause; friend games
 * and replays never; the rate limit keeps a battle from stuttering; the
 * pause is a sim hold and a frozen presentation, nothing in the battle.
 *
 * Runs in the fake DOM (no layout): placement is tested on its own.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createBattle, deployCard, type BattleEvent, type BattleState, type Entity } from "../game/battle";
import type { CardId } from "../game/cards";
import { stateChecksum } from "../net/checksum";
import { tick } from "../game/sim";
import { FakeEvent, installFakeDom, type FakeDocument, type FakeElement } from "./fakeDom.testkit";

vi.mock("./cardFrame", () => ({
  makeCardCanvas: (id: string, o: { pips?: boolean } = {}) =>
    Object.assign(document.createElement("canvas"), { dataset: { card: id, pips: o.pips ? "yes" : "no" } }),
}));

type Listener = (e: FakeEvent) => void;
type FoeCard = typeof import("./foeCard");
type Hooks = typeof import("../app/hooks");

let doc: FakeDocument;
let winListeners: Map<string, Listener[]>;
let fc: FoeCard;
let hooks: Hooks;
let slots: typeof import("../app/slots");
let prefs: typeof import("./prefs");
let store: Map<string, string>;
let uninstall: (() => void) | null = null;

function fireWindow(type: string, init: Record<string, unknown>): FakeEvent {
  const e = new FakeEvent(type, init);
  for (const fn of [...(winListeners.get(type) ?? [])]) fn(e);
  return e;
}

beforeEach(async () => {
  vi.resetModules();
  vi.useFakeTimers();
  doc = installFakeDom();
  winListeners = new Map();
  vi.stubGlobal("addEventListener", (type: string, fn: Listener) => {
    winListeners.set(type, [...(winListeners.get(type) ?? []), fn]);
  });
  vi.stubGlobal("removeEventListener", (type: string, fn: Listener) => {
    winListeners.set(type, (winListeners.get(type) ?? []).filter((f) => f !== fn));
  });
  store = new Map();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, String(v)),
    removeItem: (k: string) => void store.delete(k),
  });
  fc = await import("./foeCard");
  hooks = await import("../app/hooks");
  slots = await import("../app/slots");
  prefs = await import("./prefs");
  (await import("./banner")).setPhase("playing");
});

afterEach(() => {
  uninstall?.();
  uninstall = null;
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

interface Rig {
  canvas: FakeElement;
  picked: { on: boolean };
  owned: CardId[];
}

/** Install the help with a board where a tile is 20 px and (x, y) tiles sit at (x * 20, y * 20) px. */
function rig(owned: CardId[] = ["knight", "archers", "mini-pekka", "musketeer"]): Rig {
  const canvas = doc.createElement("canvas");
  doc.body.appendChild(canvas);
  const picked = { on: false };
  uninstall = fc.installFoeHelp({
    canvas: canvas as unknown as HTMLElement,
    toScreen: (x, y) => ({ x: x * 20, y: y * 20 }),
    owned: () => owned,
    cardPicked: () => picked.on,
    tutorial: () => false,
  });
  return { canvas, picked, owned };
}

function start(b: BattleState, o: { online?: boolean; replay?: boolean; mySide?: "player" | "enemy" } = {}): void {
  hooks.emit("matchStart", { kind: "ladder", battle: b, mySide: o.mySide ?? "player", online: !!o.online, replay: !!o.replay });
}
const event = (ev: BattleEvent, mySide: "player" | "enemy" = "player"): void => hooks.emit("battleEvent", { ev, mySide });
const frame = (b: BattleState): void => hooks.emit("frame", { dt: 1 / 60, presentDt: 1 / 60, alpha: 1, phase: "playing", battle: b });
const card = (): FakeElement | null => doc.querySelector(".foe-card");
const okButton = (): FakeElement => doc.querySelector(".fc-ok")!;
/** The enemy plays `id` at (x, y) tiles (in battle `_b`, for the reader). */
const enemyPlays = (_b: BattleState, id: CardId, x = 9, y = 8): void => event({ type: "deploy", side: "enemy", cardId: id, x, y });

describe("a new enemy pauses a solo battle for its picture card", () => {
  it("New! its picture and name, Beat it with: a card the child owns, and a ring on the board", () => {
    const b = createBattle();
    b.time = 10;
    rig();
    start(b);
    enemyPlays(b, "giant");
    expect(card()).toBeNull(); // shown on the next frame, not inside the battle's own events
    frame(b);
    const c = card()!;
    expect(c.dataset.kind).toBe("new");
    expect(c.querySelector(".fc-new")?.textContent).toBe("New!");
    expect(c.querySelector(".fc-name")?.textContent).toBe("Giant");
    expect(c.querySelector(".fc-line")?.textContent).toContain("Beat it with:");
    expect(c.querySelector(".fc-counter")?.dataset.card).toBe("mini-pekka");
    expect(doc.querySelector(".fc-ring")).not.toBeNull();
    // The pause: the solo sim is held and the presentation frozen.
    expect(hooks.simHeld()).toBe(true);
    expect(fc.foeHelpPausing()).toBe(true);
    okButton().click();
    expect(card()).toBeNull();
    expect(hooks.simHeld()).toBe(false);
    expect(fc.foeHelpPausing()).toBe(false);
  });

  it("the enemy's picture wears its rarity gems; the small Beat it with chip does not, like the Next card", () => {
    const b = createBattle();
    b.time = 10;
    rig();
    start(b);
    enemyPlays(b, "giant");
    frame(b);
    const c = card()!;
    const pic = c.querySelector(".fc-pic canvas") as unknown as FakeElement;
    expect(pic.dataset.card).toBe("giant");
    expect(pic.dataset.pips).toBe("yes");
    const chip = c.querySelector(".fc-counter canvas") as unknown as FakeElement;
    expect(chip.dataset.card).toBe("mini-pekka");
    expect(chip.dataset.pips).toBe("no");
    okButton().click();
  });

  it("no counter owned: a kind line instead", () => {
    const b = createBattle();
    b.time = 10;
    rig(["archers"]);
    start(b);
    enemyPlays(b, "giant");
    frame(b);
    expect(card()!.querySelector(".fc-counter")).toBeNull();
    expect(card()!.querySelector(".fc-line")?.textContent).toBe("Watch what it does, then try a card!");
  });

  it("a card the child owns, or was already shown, is never new; a shown one is remembered on this device", () => {
    const b = createBattle();
    b.time = 10;
    rig();
    start(b);
    enemyPlays(b, "knight"); // owned
    frame(b);
    expect(card()).toBeNull();
    enemyPlays(b, "balloon");
    frame(b);
    expect(card()).not.toBeNull();
    okButton().click();
    expect(JSON.parse(store.get("cr-clone-battle-help")!).met).toEqual(["balloon"]);
    // The next battle: the Balloon is not new any more.
    const b2 = createBattle();
    b2.time = 10;
    start(b2);
    enemyPlays(b2, "balloon");
    frame(b2);
    expect(card()).toBeNull();
  });

  it("a tap anywhere, Esc or Enter closes it; the key goes no further (no card pick, no KING)", () => {
    const b = createBattle();
    b.time = 10;
    rig();
    start(b);
    enemyPlays(b, "balloon");
    frame(b);
    const e = fireWindow("keydown", { key: "1" });
    expect(e.stopped).toBe(true);
    expect(card()).not.toBeNull();
    fireWindow("keydown", { key: "Escape" });
    expect(card()).toBeNull();

    b.time += 30;
    enemyPlays(b, "witch");
    frame(b);
    expect(card()).not.toBeNull();
    // A press in the same instant it opened is part of the same tap...
    doc.querySelector(".foe-help")!.dispatchEvent(new FakeEvent("pointerdown", { pointerId: 3 }));
    expect(card()).not.toBeNull();
    // ...a later one closes it.
    vi.advanceTimersByTime(300);
    doc.querySelector(".foe-help")!.dispatchEvent(new FakeEvent("pointerdown", { pointerId: 3 }));
    expect(card()).toBeNull();
  });
});

describe("never in a friend game, a replay or the guided first battle; off with Card tips", () => {
  it("a friend game never pauses", () => {
    const b = createBattle();
    b.time = 10;
    rig();
    start(b, { online: true });
    enemyPlays(b, "balloon");
    frame(b);
    expect(card()).toBeNull();
    expect(hooks.simHeld()).toBe(false);
  });

  it("a replay never pauses (and remembers nothing)", () => {
    const b = createBattle();
    b.time = 10;
    rig();
    start(b, { replay: true });
    enemyPlays(b, "balloon");
    frame(b);
    expect(card()).toBeNull();
    expect(store.has("cr-clone-battle-help")).toBe(false);
  });

  it("the guided first battle has its own coach", () => {
    const b = createBattle();
    b.time = 10;
    const canvas = doc.createElement("canvas");
    uninstall = fc.installFoeHelp({
      canvas: canvas as unknown as HTMLElement,
      toScreen: (x, y) => ({ x, y }),
      owned: () => [],
      cardPicked: () => false,
      tutorial: () => true,
    });
    start(b);
    enemyPlays(b, "balloon");
    frame(b);
    expect(card()).toBeNull();
  });

  it("the Card tips switch off: no new-enemy card", () => {
    prefs.setPrefs({ cardTips: false });
    const b = createBattle();
    b.time = 10;
    rig();
    start(b);
    enemyPlays(b, "balloon");
    frame(b);
    expect(card()).toBeNull();
  });
});

describe("rare, so a battle never stutters", () => {
  it("two new enemies a battle at most, 20 seconds of battle time apart; one held up waits for its next play", () => {
    const b = createBattle();
    b.time = 10;
    rig();
    start(b);
    enemyPlays(b, "balloon");
    frame(b);
    okButton().click();
    b.time = 15;
    enemyPlays(b, "witch"); // too soon: left for its next play
    frame(b);
    expect(card()).toBeNull();
    b.time = 31;
    enemyPlays(b, "witch");
    frame(b);
    expect(card()?.querySelector(".fc-name")?.textContent).toBe("Witch");
    okButton().click();
    b.time = 90;
    enemyPlays(b, "prince"); // a third: never in this battle
    frame(b);
    expect(card()).toBeNull();
  });

  it("waits while a card is picked in the hand, and is left for next time after 6 seconds", () => {
    const b = createBattle();
    b.time = 10;
    const r = rig();
    start(b);
    r.picked.on = true;
    enemyPlays(b, "balloon");
    frame(b);
    expect(card()).toBeNull();
    b.time = 12;
    r.picked.on = false;
    frame(b);
    expect(card()).not.toBeNull(); // the card was put down: now
    okButton().click();
    b.time = 40;
    r.picked.on = true;
    enemyPlays(b, "witch");
    frame(b);
    b.time = 47;
    frame(b);
    r.picked.on = false;
    frame(b);
    expect(card()).toBeNull(); // waited too long: next time
  });
});

describe("a long press on an enemy troop shows its card (solo only)", () => {
  function enemyAt(b: BattleState, id: CardId, x: number, y: number): Entity {
    const e = { ...b.entities.find((t) => t.side === "enemy")!, id: 9001, kind: "troop", cardId: id, sourceCardId: id, x, y, hp: 100, flying: false, burrowTimer: 0 } as Entity;
    b.entities.push(e);
    return e;
  }

  it("held still 0.8 s: the troop's card, without New!, and the battle pauses", () => {
    const b = createBattle();
    b.time = 10;
    const r = rig();
    start(b);
    enemyAt(b, "valkyrie", 5, 10);
    r.canvas.dispatchEvent(new FakeEvent("pointerdown", { pointerId: 4, button: 0, clientX: 101, clientY: 205 }));
    vi.advanceTimersByTime(fc.FOE_HOLD_MS - 1);
    expect(card()).toBeNull();
    vi.advanceTimersByTime(1);
    expect(card()?.dataset.kind).toBe("hold");
    expect(card()!.querySelector(".fc-new")).toBeNull();
    expect(card()!.querySelector(".fc-name")?.textContent).toBe("Valkyrie");
    expect(hooks.simHeld()).toBe(true);
    // The finger lifting is not a tap that closes it.
    doc.querySelector(".foe-help")!.dispatchEvent(new FakeEvent("pointerdown", { pointerId: 4 }));
    vi.advanceTimersByTime(400);
    doc.querySelector(".foe-help")!.dispatchEvent(new FakeEvent("pointerup", { pointerId: 4 }));
    expect(card()).not.toBeNull();
    okButton().click();
    expect(hooks.simHeld()).toBe(false);
  });

  it("a moving finger, a card picked in the hand, nothing there, Card tips off, or a friend game: nothing", () => {
    const b = createBattle();
    b.time = 10;
    const r = rig();
    start(b);
    enemyAt(b, "valkyrie", 5, 10);
    const press = (x: number, y: number): void => {
      r.canvas.dispatchEvent(new FakeEvent("pointerdown", { pointerId: 4, button: 0, clientX: x, clientY: y }));
    };
    press(100, 200);
    fireWindow("pointermove", { pointerId: 4, clientX: 120, clientY: 200 });
    vi.advanceTimersByTime(1000);
    expect(card()).toBeNull();
    r.picked.on = true;
    press(100, 200);
    vi.advanceTimersByTime(1000);
    expect(card()).toBeNull();
    r.picked.on = false;
    press(300, 500); // empty ground
    vi.advanceTimersByTime(1000);
    expect(card()).toBeNull();
    prefs.setPrefs({ cardTips: false });
    press(100, 200);
    vi.advanceTimersByTime(1000);
    expect(card()).toBeNull();
    prefs.setPrefs({ cardTips: true });
    start(createBattle(), { online: true });
    press(100, 200);
    vi.advanceTimersByTime(1000);
    expect(card()).toBeNull();
  });

  it("picks the enemy nearest the finger, never a tower, a friend or one still underground", () => {
    const b = createBattle();
    const near = enemyAt(b, "valkyrie", 5, 10);
    const toScreen = (x: number, y: number): { x: number; y: number } => ({ x: x * 20, y: y * 20 });
    expect(fc.foeAt(b.entities, "enemy", 100, 205, toScreen, 30)?.id).toBe(near.id);
    near.burrowTimer = 1;
    expect(fc.foeAt(b.entities, "enemy", 100, 205, toScreen, 30)).toBeNull();
    near.burrowTimer = 0;
    expect(fc.foeAt(b.entities, "player", 100, 205, toScreen, 30)).toBeNull();
    const king = b.entities.find((e) => e.side === "enemy" && e.kind === "king-tower")!;
    expect(fc.foeAt(b.entities, "enemy", king.x * 20, king.y * 20, toScreen, 30)).toBeNull();
  });
});

describe("the King woken by accident: a tip, once ever", () => {
  it("a solo battle pauses for it once; a side tower's fall never brings it", () => {
    const b = createBattle();
    b.time = 30;
    rig();
    start(b);
    event({ type: "death", kind: "princess-tower", cardId: null, side: "enemy", x: 3, y: 6 });
    event({ type: "king-wake", side: "enemy" });
    frame(b);
    expect(card()).toBeNull();

    const b2 = createBattle();
    b2.time = 30;
    start(b2);
    event({ type: "king-wake", side: "enemy" });
    frame(b2);
    expect(card()?.dataset.kind).toBe("king");
    expect(card()!.textContent).toContain("Hitting the King wakes him. Take a side tower first!");
    expect(hooks.simHeld()).toBe(true);
    okButton().click();
    expect(JSON.parse(store.get("cr-clone-battle-help")!).kingTip).toBe(true);

    const b3 = createBattle();
    b3.time = 30;
    start(b3);
    event({ type: "king-wake", side: "enemy" });
    frame(b3);
    expect(card()).toBeNull(); // once ever
  });

  it("a friend game never pauses: the tip waits for the result screen, once", () => {
    const b = createBattle();
    b.time = 30;
    rig();
    start(b, { online: true, mySide: "enemy" });
    event({ type: "king-wake", side: "player" }, "enemy"); // the guest woke the host's King
    frame(b);
    expect(card()).toBeNull();
    const end = { kind: "ladder" as const, winner: "draw" as const, mySide: "enemy" as const, myCrowns: 0, theirCrowns: 0, trophyDelta: 0, online: true, battle: b, replay: false, sandbox: false };
    const extras = slots.resultExtras(end);
    expect(extras.map((e) => (e as unknown as FakeElement).dataset.tip)).toContain("king-wake");
    expect(slots.resultExtras(end).map((e) => (e as unknown as FakeElement).dataset.tip)).not.toContain("king-wake");
  });
});

describe("the pause never changes the battle", () => {
  it("a battle paused for a card, then resumed, ends exactly as one never paused (the loop only skips ticks)", () => {
    // main.ts skips the solo sim while simHeld() is true; here the same loop, with and without a pause.
    const run = (pauseAt: number | null): string => {
      const b = createBattle();
      b.player.elixir = { amount: 10 };
      b.enemy.elixir = { amount: 10 };
      let held = 0;
      let ticks = 0;
      while (ticks < 30 * 40) {
        if (ticks === 60) {
          // Both sides play, as a battle would.
          deployCard(b, "player", b.player.hand.cards[0], 4, 26);
          deployCard(b, "enemy", b.enemy.hand.cards[0], 14, 6);
        }
        if (pauseAt !== null && ticks === pauseAt && held < 90) {
          held++; // 3 s of frames with the card up: the clock waits, no tick
          continue;
        }
        tick(b, 1 / 30);
        ticks++;
      }
      return `${stateChecksum(b)} ${b.time.toFixed(4)}`;
    };
    expect(run(300)).toBe(run(null));
  });
});

describe("where the card goes (never over the board)", () => {
  it("a tall tray: across it, inside it when it fits", () => {
    const tray = { left: 0, top: 725, right: 390, bottom: 844 };
    const s = fc.foeCardSpot("tall", tray, { w: 390, h: 844 }, () => 80);
    expect(s.width).toBeLessThanOrEqual(fc.FC_MAX_W);
    expect(s.left).toBeGreaterThanOrEqual(tray.left + fc.FC_EDGE);
    expect(s.left + s.width).toBeLessThanOrEqual(tray.right - fc.FC_EDGE);
    expect(s.top).toBeGreaterThanOrEqual(tray.top);
    expect(s.top + 80).toBeLessThanOrEqual(tray.bottom);
  });

  it("the wide layout: above the hand panel at the screen's edge, or inside it when there is no room", () => {
    const panel = { left: 1180, top: 420, right: 1416, bottom: 888 };
    const s = fc.foeCardSpot("wide", panel, { w: 1440, h: 900 }, () => 90);
    expect(s.top + 90).toBeLessThanOrEqual(panel.top);
    expect(s.left + s.width).toBe(panel.right);
    // A left-handed mirror: the panel on the left.
    const left = { left: 24, top: 420, right: 260, bottom: 888 };
    expect(fc.foeCardSpot("wide", left, { w: 1440, h: 900 }, () => 90).left).toBe(24);
    // A short landscape phone: no room above.
    const low = { left: 640, top: 20, right: 830, bottom: 380 };
    const t = fc.foeCardSpot("wide", low, { w: 844, h: 390 }, () => 90);
    expect(t.top).toBeGreaterThanOrEqual(low.top);
    expect(t.left + t.width).toBeLessThanOrEqual(844 - fc.FC_EDGE);
  });
});
