/**
 * Pressing a hand card: a still hold opens the card's info, and a long press
 * that then moves picks the card back up, so letting go places it. Young
 * players press first and choose where to go after; a drag that silently
 * placed nothing read as a broken game.
 *
 * The Hud runs in the fake DOM; rig() plays main.ts's part (the held card,
 * and placing it where the finger lifts). The page has one Hud (it owns the
 * slow-motion hook), so each test loads a fresh copy of the module.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createBattle, deployCard, type BattleState } from "../game/battle";
import type { CardId } from "../game/cards";
import { KNIGHT_TILE, Tutorial, prepareTutorialBattle, tutorialChallenge, type TutorialStorage } from "../game/tutorial";
import { FakeEvent, installFakeDom, type FakeDocument, type FakeElement } from "../ui/fakeDom.testkit";
import { LONG_PRESS_MS, LONG_PRESS_SLOP_PX, type Hud } from "./hud";

type Listener = (e: FakeEvent) => void;

let doc: FakeDocument;
let winListeners: Map<string, Listener[]>;

/** An event the window sees (the Hud's own move and lift listeners live there). */
function fireWindow(type: string, init: Record<string, unknown>): void {
  const e = new FakeEvent(type, init);
  for (const fn of [...(winListeners.get(type) ?? [])]) fn(e);
}

/** A finger on a card: pointerdown on the card, then moves and the lift. */
function down(card: FakeElement, x: number, y: number, pointerType = "touch"): void {
  card.dispatchEvent(new FakeEvent("pointerdown", { pointerId: 7, button: 0, clientX: x, clientY: y, pointerType }));
}
function move(x: number, y: number, pointerType = "touch"): void {
  fireWindow("pointermove", { pointerId: 7, clientX: x, clientY: y, pointerType });
}
/** A touch lifts on the card it started on (the browser captures it there); the window hears it after. */
function liftOnCard(card: FakeElement, x: number, y: number): void {
  const init = { pointerId: 7, clientX: x, clientY: y, pointerType: "touch" };
  card.dispatchEvent(new FakeEvent("pointerup", init));
  fireWindow("pointerup", init);
}
/** A mouse is not captured: its lift lands on the field (main.ts deploys there), then the window. */
function liftMouseOnField(x: number, y: number, field: () => void): void {
  field();
  fireWindow("pointerup", { pointerId: 7, clientX: x, clientY: y, pointerType: "mouse" });
}

interface Rig {
  hud: Hud;
  /** main.ts's held card. */
  held: () => CardId | null;
  /** What main.ts was asked to do, in order. */
  log: string[];
  card: (id: CardId) => FakeElement;
  bubble: () => FakeElement;
}

let HudClass: typeof Hud;

function rig(battle: BattleState, onDeploy: (id: CardId, x: number, y: number) => void = () => {}): Rig {
  const top = doc.createElement("div");
  const wrap = doc.createElement("div");
  const bottom = doc.createElement("div");
  const overlay = doc.createElement("div");
  wrap.appendChild(bottom);
  doc.body.append(top, wrap, overlay);
  let held: CardId | null = null;
  const log: string[] = [];
  const hud: Hud = new HudClass(top as never, bottom as never, overlay as never, {
    onSelectCard: (id) => {
      held = id;
      hud.setSelected(id);
      log.push(id ? `select ${id}` : "put down");
    },
    onDeployAt: (x, y) => {
      log.push(held ? `place ${held}` : "place nothing");
      if (held) onDeploy(held, x, y);
    },
    onRestart: () => {},
  });
  hud.update(battle, "player");
  return {
    hud,
    held: () => held,
    log,
    card: (id) => {
      const c = doc.querySelector(`button.card[data-card="${id}"]`);
      if (!c) throw new Error(`no ${id} in the hand`);
      return c;
    },
    bubble: () => doc.querySelector(".card-bubble")!,
  };
}

beforeEach(async () => {
  vi.resetModules();
  HudClass = (await import("./hud")).Hud;
  vi.useFakeTimers();
  doc = installFakeDom();
  winListeners = new Map();
  vi.stubGlobal("addEventListener", (type: string, fn: Listener) => {
    winListeners.set(type, [...(winListeners.get(type) ?? []), fn]);
  });
  vi.stubGlobal("removeEventListener", (type: string, fn: Listener) => {
    winListeners.set(type, (winListeners.get(type) ?? []).filter((f) => f !== fn));
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const bubbleOpen = (r: Rig): boolean => !r.bubble().hidden && r.bubble().classList.contains("show");

describe("a long press on a hand card in battle", () => {
  it("held still: shows the card's info, puts the card down, and lifting places nothing", () => {
    const b = createBattle();
    const r = rig(b);
    const id = b.player.hand.cards[0];
    const card = r.card(id);
    down(card, 100, 760);
    expect(r.held()).toBe(id);
    vi.advanceTimersByTime(LONG_PRESS_MS);
    expect(bubbleOpen(r)).toBe(true);
    expect(r.bubble().dataset.card).toBe(id);
    expect(r.held()).toBeNull();
    // A finger is never perfectly still: a wobble under the slop keeps the info up.
    move(100 + LONG_PRESS_SLOP_PX - 3, 760);
    expect(bubbleOpen(r)).toBe(true);
    expect(r.held()).toBeNull();
    liftOnCard(card, 100 + LONG_PRESS_SLOP_PX - 3, 760);
    expect(bubbleOpen(r)).toBe(false);
    expect(r.log).toEqual([`select ${id}`, "put down"]);
  });

  it("then a drag: the info closes as soon as the finger moves, and lifting on the field places the card", () => {
    const b = createBattle();
    const r = rig(b);
    const id = b.player.hand.cards[1];
    const card = r.card(id);
    down(card, 140, 760);
    vi.advanceTimersByTime(LONG_PRESS_MS + 200);
    expect(bubbleOpen(r)).toBe(true);
    expect(r.held()).toBeNull();
    // The first move past the slop picks the card back up.
    move(140, 760 - LONG_PRESS_SLOP_PX - 1);
    expect(bubbleOpen(r)).toBe(false);
    expect(r.held()).toBe(id);
    expect(card.classList.contains("dragging")).toBe(true);
    expect(card.classList.contains("selected")).toBe(true);
    move(160, 520);
    move(180, 400);
    liftOnCard(card, 180, 400);
    expect(r.log).toEqual([`select ${id}`, "put down", `select ${id}`, `place ${id}`]);
    expect(card.classList.contains("dragging")).toBe(false);
  });

  it("with a mouse, a press held still opens nothing (the mouse has the rest tip), and the drag places the card", () => {
    const b = createBattle();
    const r = rig(b);
    const id = b.player.hand.cards[2];
    const card = r.card(id);
    down(card, 200, 760, "mouse");
    vi.advanceTimersByTime(LONG_PRESS_MS * 2);
    expect(bubbleOpen(r)).toBe(false);
    expect(r.held()).toBe(id); // still the press's pick
    move(200, 600, "mouse");
    expect(bubbleOpen(r)).toBe(false);
    let placed: CardId | null = null;
    liftMouseOnField(200, 420, () => {
      placed = r.held(); // main.ts's field listener deploys the held card here
    });
    expect(placed).toBe(id);
    expect(r.log).toEqual([`select ${id}`]);
  });

  it("a finger that stops to choose for less than the hold time drags on as if it never paused", () => {
    const b = createBattle();
    const r = rig(b);
    const id = b.player.hand.cards[1];
    const card = r.card(id);
    down(card, 140, 760);
    // 600 ms still: the old 450 ms hold opened the info here.
    expect(LONG_PRESS_MS).toBeGreaterThan(600);
    vi.advanceTimersByTime(600);
    expect(bubbleOpen(r)).toBe(false);
    expect(r.held()).toBe(id);
    move(150, 600);
    move(160, 450);
    vi.advanceTimersByTime(LONG_PRESS_MS);
    expect(bubbleOpen(r)).toBe(false);
    liftOnCard(card, 160, 450);
    expect(r.log).toEqual([`select ${id}`, `place ${id}`]);
  });

  it("a quick drag with no pause still places the card, and the info never opens", () => {
    const b = createBattle();
    const r = rig(b);
    const id = b.player.hand.cards[3];
    const card = r.card(id);
    down(card, 300, 760);
    move(300, 700);
    vi.advanceTimersByTime(LONG_PRESS_MS * 2);
    expect(bubbleOpen(r)).toBe(false);
    liftOnCard(card, 280, 450);
    expect(r.log).toEqual([`select ${id}`, `place ${id}`]);
  });

  it("does not pick up a card that left the hand under the bubble", () => {
    const b = createBattle();
    const r = rig(b);
    const id = b.player.hand.cards[0];
    const card = r.card(id);
    down(card, 100, 760);
    vi.advanceTimersByTime(LONG_PRESS_MS);
    // A key played it meanwhile: the slot now deals another card.
    card.dataset.card = b.player.hand.queue[0];
    move(100, 600);
    expect(bubbleOpen(r)).toBe(false);
    expect(r.held()).toBeNull();
  });

  it("does not pick a card back up once the match is over", () => {
    const b = createBattle();
    const r = rig(b);
    const id = b.player.hand.cards[0];
    down(r.card(id), 100, 760);
    vi.advanceTimersByTime(LONG_PRESS_MS);
    b.result = { winner: "enemy", playerCrowns: 0, enemyCrowns: 1 };
    move(100, 600);
    expect(r.held()).toBeNull();
  });
});

describe("a long press on a hand card in the tutorial", () => {
  const mem = (): TutorialStorage => {
    const m = new Map<string, string>();
    return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) };
  };

  it("a long press on the Knight, then a drag to the glowing tile, places him and the lesson moves on", () => {
    const ch = tutorialChallenge(0);
    const b = createBattle(ch.deck, ch.deck, {}, 1, { player: "princess", enemy: "princess" }, { player: "rally", enemy: "salvo" });
    prepareTutorialBattle(b, ch);
    const t = new Tutorial(mem());
    t.enter(b);
    expect(t.current?.id).toBe("deploy");
    b.player.elixir = { amount: 10 };
    // main.ts turns the lift into the sim's deploy at the tile under the finger.
    const r = rig(b, (id) => {
      deployCard(b, "player", id, KNIGHT_TILE.x, KNIGHT_TILE.y);
    });
    const knight = r.card("knight");
    down(knight, 120, 760);
    vi.advanceTimersByTime(LONG_PRESS_MS + 300);
    expect(bubbleOpen(r)).toBe(true);
    move(110, 700);
    expect(bubbleOpen(r)).toBe(false);
    move(90, 470);
    liftOnCard(knight, 90, 470);
    expect(r.log.at(-1)).toBe("place knight");
    for (const ev of b.events.splice(0)) t.feed(ev, b);
    expect(t.step).toBe(1); // the Knight lesson is done
    expect(b.entities.some((e) => e.side === "player" && e.cardId === "knight")).toBe(true);
  });

  it("a still hold on the Knight shows his info and never places him", () => {
    const ch = tutorialChallenge(0);
    const b = createBattle(ch.deck, ch.deck, {}, 1, { player: "princess", enemy: "princess" }, { player: "rally", enemy: "salvo" });
    prepareTutorialBattle(b, ch);
    const t = new Tutorial(mem());
    t.enter(b);
    const r = rig(b, (id) => void deployCard(b, "player", id, KNIGHT_TILE.x, KNIGHT_TILE.y));
    const knight = r.card("knight");
    down(knight, 120, 760);
    vi.advanceTimersByTime(LONG_PRESS_MS);
    expect(bubbleOpen(r)).toBe(true);
    liftOnCard(knight, 121, 761);
    expect(r.log).toEqual(["select knight", "put down"]);
    for (const ev of b.events.splice(0)) t.feed(ev, b);
    expect(t.step).toBe(0);
  });
});
