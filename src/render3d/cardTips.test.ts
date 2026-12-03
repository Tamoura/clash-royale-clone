/**
 * A hand card's info in battle, only when a child asks for it: a mouse that
 * rests on a card, or a finger that holds a card still. Never for a pointer
 * crossing the hand on its way to the board, never on the picked card or
 * during a drag, gone at once on a press, a pick or the pointer leaving, and off
 * altogether with the Settings switch "Card tips". The info is small: the
 * name, the Sparks cost and the card's one line (who it is good against
 * and its numbers stay on the Card info screen).
 *
 * The Hud runs in the fake DOM (no layout: placement is cardInfoSpot.test.ts).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createBattle, type BattleState } from "../game/battle";
import { getCard, type CardId } from "../game/cards";
import { blurbText } from "../render/cardBlurbs";
import { cardDisplayName } from "../render/cardNames";
import { fmtNum, sparks } from "../ui/i18n";
import { FakeEvent, installFakeDom, type FakeDocument, type FakeElement } from "../ui/fakeDom.testkit";
import { HOVER_REST_MS, HOVER_SLOP_PX, LONG_PRESS_MS, type Hud } from "./hud";

type Listener = (e: FakeEvent) => void;

let doc: FakeDocument;
let winListeners: Map<string, Listener[]>;
let HudClass: typeof Hud;
let prefs: typeof import("../ui/prefs");

function fireWindow(type: string, init: Record<string, unknown>): void {
  const e = new FakeEvent(type, init);
  for (const fn of [...(winListeners.get(type) ?? [])]) fn(e);
}

/** A mouse with no button down over `card`: it enters, or moves to (x, y). */
function mouseEnter(card: FakeElement, x: number, y: number): void {
  card.dispatchEvent(new FakeEvent("pointerenter", { pointerId: 1, pointerType: "mouse", buttons: 0, clientX: x, clientY: y }));
}
function mouseMove(card: FakeElement, x: number, y: number, buttons = 0): void {
  card.dispatchEvent(new FakeEvent("pointermove", { pointerId: 1, pointerType: "mouse", buttons, clientX: x, clientY: y }));
}
function mouseLeave(card: FakeElement, x: number, y: number): void {
  card.dispatchEvent(new FakeEvent("pointerleave", { pointerId: 1, pointerType: "mouse", buttons: 0, clientX: x, clientY: y }));
}
function mouseDown(card: FakeElement, x: number, y: number): void {
  card.dispatchEvent(new FakeEvent("pointerdown", { pointerId: 1, pointerType: "mouse", button: 0, buttons: 1, clientX: x, clientY: y }));
}
function mouseUp(card: FakeElement, x: number, y: number): void {
  const init = { pointerId: 1, pointerType: "mouse", button: 0, buttons: 0, clientX: x, clientY: y };
  card.dispatchEvent(new FakeEvent("pointerup", init));
  fireWindow("pointerup", init);
}
/** A finger: down on the card, moves (window), up on the card it started on. */
function fingerDown(card: FakeElement, x: number, y: number): void {
  card.dispatchEvent(new FakeEvent("pointerdown", { pointerId: 7, pointerType: "touch", button: 0, clientX: x, clientY: y }));
}
function fingerMove(x: number, y: number): void {
  fireWindow("pointermove", { pointerId: 7, pointerType: "touch", clientX: x, clientY: y });
}
function fingerUp(card: FakeElement, x: number, y: number): void {
  const init = { pointerId: 7, pointerType: "touch", clientX: x, clientY: y };
  card.dispatchEvent(new FakeEvent("pointerup", init));
  fireWindow("pointerup", init);
}

interface Rig {
  hud: Hud;
  held: () => CardId | null;
  log: string[];
  cards: () => FakeElement[];
  card: (id: CardId) => FakeElement;
  info: () => FakeElement;
}

function rig(battle: BattleState): Rig {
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
    onDeployAt: () => log.push(held ? `place ${held}` : "place nothing"),
    onRestart: () => {},
  });
  hud.update(battle, "player");
  return {
    hud,
    held: () => held,
    log,
    cards: () => doc.querySelectorAll("button.card"),
    card: (id) => {
      const c = doc.querySelector(`button.card[data-card="${id}"]`);
      if (!c) throw new Error(`no ${id} in the hand`);
      return c;
    },
    info: () => doc.querySelector(".card-bubble")!,
  };
}

const shown = (r: Rig): boolean => !r.info().hidden && r.info().classList.contains("show");
/** One frame (the fake DOM runs requestAnimationFrame on a 16 ms timer): the tip shows on the frame after the rest. */
const FRAME = 16;

beforeEach(async () => {
  vi.resetModules();
  HudClass = (await import("./hud")).Hud;
  prefs = await import("../ui/prefs");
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

describe("the mouse's rest tip on a hand card", () => {
  it("waits for the pointer to rest, then shows the name, the Sparks cost and the one line", () => {
    const b = createBattle();
    const r = rig(b);
    const id = b.player.hand.cards[1];
    const card = r.card(id);
    mouseEnter(card, 150, 780);
    vi.advanceTimersByTime(HOVER_REST_MS - 1);
    expect(shown(r)).toBe(false);
    vi.advanceTimersByTime(1);
    expect(shown(r)).toBe(false); // the rest is over; it shows on the next frame
    vi.advanceTimersByTime(FRAME);
    expect(shown(r)).toBe(true);
    const info = r.info();
    expect(info.dataset.card).toBe(id);
    expect(info.dataset.via).toBe("hover");
    expect(info.querySelector(".cb-name")?.textContent).toBe(cardDisplayName(id));
    // "3 sparks" (a narrow box shows the spark and "3", the words still read out).
    const cost = getCard(id).cost;
    expect(info.querySelector(".cb-cost-words")?.textContent).toBe(sparks(cost));
    expect(info.querySelector(".cb-cost-num")?.textContent).toBe(fmtNum(cost));
    expect(info.querySelector(".cb-cost-num")?.getAttribute("aria-hidden")).toBe("true");
    expect(info.querySelector(".cb-blurb")?.textContent).toBe(blurbText(id));
    // Nothing else: the numbers stay on the Card info screen.
    expect(info.textContent).toBe(`${cardDisplayName(id)}${sparks(cost)}${fmtNum(cost)}${blurbText(id)}`);
  });

  it("keeps waiting through a hand's small wobble, and starts over when the pointer really moves", () => {
    const b = createBattle();
    const r = rig(b);
    const card = r.card(b.player.hand.cards[0]);
    mouseEnter(card, 100, 780);
    vi.advanceTimersByTime(HOVER_REST_MS - 100);
    mouseMove(card, 100 + HOVER_SLOP_PX - 2, 781); // a wobble
    vi.advanceTimersByTime(100 + FRAME);
    expect(shown(r)).toBe(true);
    mouseLeave(card, 60, 780);
    expect(shown(r)).toBe(false);
    mouseEnter(card, 100, 780);
    vi.advanceTimersByTime(HOVER_REST_MS - 100);
    mouseMove(card, 100, 780 - HOVER_SLOP_PX - 4); // a real move: the rest starts again
    vi.advanceTimersByTime(100 + FRAME);
    expect(shown(r)).toBe(false);
    vi.advanceTimersByTime(HOVER_REST_MS + FRAME);
    expect(shown(r)).toBe(true);
  });

  it("on a busy page, a move that arrives late (after the wait ran out, before the frame) starts the rest over", () => {
    const b = createBattle();
    const r = rig(b);
    const card = r.card(b.player.hand.cards[1]);
    mouseEnter(card, 140, 780);
    vi.advanceTimersByTime(HOVER_REST_MS); // the timer ran (late, say), the pointer was still moving
    mouseMove(card, 140 + HOVER_SLOP_PX + 6, 780);
    vi.advanceTimersByTime(FRAME);
    expect(shown(r)).toBe(false);
    vi.advanceTimersByTime(HOVER_REST_MS + FRAME);
    expect(shown(r)).toBe(true);
  });

  it("never flashes for a pointer crossing the hand on its way to the board", () => {
    const b = createBattle();
    const r = rig(b);
    const cards = r.cards();
    // Across all four cards, a step every 40 ms (a slow, steady hand), then up and away.
    let x = 40;
    for (const card of cards) {
      mouseEnter(card, x, 790);
      for (let k = 0; k < 6; k++) {
        x += 12;
        mouseMove(card, x, 790 - k * 8);
        vi.advanceTimersByTime(40);
        expect(shown(r)).toBe(false);
      }
      mouseLeave(card, x, 740);
    }
    vi.advanceTimersByTime(HOVER_REST_MS * 2);
    expect(shown(r)).toBe(false);
  });

  it("goes at once when the pointer leaves the card", () => {
    const b = createBattle();
    const r = rig(b);
    const card = r.card(b.player.hand.cards[2]);
    mouseEnter(card, 220, 780);
    vi.advanceTimersByTime(HOVER_REST_MS + FRAME);
    expect(shown(r)).toBe(true);
    mouseLeave(card, 220, 700);
    expect(shown(r)).toBe(false);
    vi.advanceTimersByTime(HOVER_REST_MS);
    expect(shown(r)).toBe(false);
  });

  it("goes at once on a press, picks the card as always, and stays away from the picked card", () => {
    const b = createBattle();
    const r = rig(b);
    const id = b.player.hand.cards[1];
    const card = r.card(id);
    mouseEnter(card, 150, 780);
    vi.advanceTimersByTime(HOVER_REST_MS + FRAME);
    expect(shown(r)).toBe(true);
    mouseDown(card, 150, 780);
    expect(shown(r)).toBe(false);
    mouseUp(card, 150, 780);
    expect(r.held()).toBe(id);
    // Resting on the picked card shows nothing.
    mouseMove(card, 151, 780);
    vi.advanceTimersByTime(HOVER_REST_MS * 2);
    expect(shown(r)).toBe(false);
    mouseLeave(card, 200, 780);
  });

  it("with a card picked, resting on another card shows that card (to compare before placing); the pick stays", () => {
    const b = createBattle();
    const r = rig(b);
    const [a, , c, d] = b.player.hand.cards;
    const card = r.card(a);
    mouseEnter(card, 100, 780);
    mouseDown(card, 100, 780);
    mouseUp(card, 100, 780);
    expect(r.held()).toBe(a);
    mouseLeave(card, 200, 780);
    const other = r.card(c);
    mouseEnter(other, 220, 780);
    vi.advanceTimersByTime(HOVER_REST_MS - 1);
    expect(shown(r)).toBe(false);
    vi.advanceTimersByTime(1 + FRAME);
    expect(shown(r)).toBe(true);
    expect(r.info().dataset.card).toBe(c);
    expect(r.held()).toBe(a);
    // Leaving it takes it away; a pick of another card (a number key) does too.
    mouseLeave(other, 220, 700);
    expect(shown(r)).toBe(false);
    mouseEnter(other, 220, 780);
    vi.advanceTimersByTime(HOVER_REST_MS + FRAME);
    expect(shown(r)).toBe(true);
    r.hud.setSelected(d);
    expect(shown(r)).toBe(false);
    // Now that card is the picked one: resting on it shows nothing.
    mouseLeave(other, 220, 700);
    const picked = r.card(d);
    mouseEnter(picked, 260, 780);
    vi.advanceTimersByTime(HOVER_REST_MS * 2);
    expect(shown(r)).toBe(false);
  });

  it("does not come back after a click that puts the card down until the pointer leaves the card", () => {
    const b = createBattle();
    const r = rig(b);
    const id = b.player.hand.cards[0];
    const card = r.card(id);
    mouseEnter(card, 100, 780);
    mouseDown(card, 100, 780);
    mouseUp(card, 100, 780);
    mouseDown(card, 100, 780); // a second click puts it down
    mouseUp(card, 100, 780);
    expect(r.held()).toBeNull();
    mouseMove(card, 120, 790);
    vi.advanceTimersByTime(HOVER_REST_MS * 2);
    expect(shown(r)).toBe(false);
    mouseLeave(card, 160, 790);
    mouseEnter(card, 120, 790);
    vi.advanceTimersByTime(HOVER_REST_MS + FRAME);
    expect(shown(r)).toBe(true);
  });

  it("goes when a card is picked another way (a number key), and shows nothing during a drag", () => {
    const b = createBattle();
    const r = rig(b);
    const [a, , c] = b.player.hand.cards;
    const card = r.card(a);
    mouseEnter(card, 100, 780);
    vi.advanceTimersByTime(HOVER_REST_MS + FRAME);
    expect(shown(r)).toBe(true);
    r.hud.setSelected(c); // main.ts on the key "3"
    expect(shown(r)).toBe(false);
    r.hud.setSelected(null);
    // A button held down: a drag passing over a card.
    const other = r.card(c);
    other.dispatchEvent(new FakeEvent("pointerenter", { pointerId: 1, pointerType: "mouse", buttons: 1, clientX: 220, clientY: 780 }));
    mouseMove(other, 221, 780, 1);
    vi.advanceTimersByTime(HOVER_REST_MS * 2);
    expect(shown(r)).toBe(false);
  });

  it("waits about half a second: long enough that a stop to aim stays a stop, short enough for a child who looks", () => {
    // Fixed numbers, not the constant: a later change cannot quietly bring back the tip at a touch.
    expect(HOVER_REST_MS).toBeGreaterThanOrEqual(500);
    expect(HOVER_REST_MS).toBeLessThanOrEqual(600);
  });

  it("a slow pass that stops on each card for 300 ms shows nothing; a 700 ms stop shows the tip", () => {
    const b = createBattle();
    const r = rig(b);
    let x = 40;
    for (const card of r.cards()) {
      mouseEnter(card, x, 790);
      vi.advanceTimersByTime(300); // a short stop to aim, the pointer still
      expect(shown(r)).toBe(false);
      x += 20;
      mouseMove(card, x, 790);
      vi.advanceTimersByTime(40);
      mouseLeave(card, x + 30, 790);
      x += 30;
    }
    vi.advanceTimersByTime(1000);
    expect(shown(r)).toBe(false);
    const card = r.card(b.player.hand.cards[1]);
    mouseEnter(card, 150, 780);
    vi.advanceTimersByTime(700);
    expect(shown(r)).toBe(true);
  });

  it("is a mouse's alone: a finger crossing a card starts nothing", () => {
    const b = createBattle();
    const r = rig(b);
    const card = r.card(b.player.hand.cards[0]);
    card.dispatchEvent(new FakeEvent("pointerenter", { pointerId: 7, pointerType: "touch", buttons: 0, clientX: 100, clientY: 780 }));
    vi.advanceTimersByTime(HOVER_REST_MS * 2);
    expect(shown(r)).toBe(false);
  });
});

describe("the hand changing under the info", () => {
  /** The card in `slot` is played: the first card in the queue takes its place. */
  const deal = (b: BattleState, slot: number): CardId => {
    const cards = [...b.player.hand.cards];
    const [fresh, ...queue] = b.player.hand.queue;
    queue.push(cards[slot]);
    cards[slot] = fresh;
    b.player.hand = { cards, queue };
    return fresh;
  };

  it("a new card dealt into the slot takes the old card's info away; another slot's new card leaves it", () => {
    const b = createBattle();
    const r = rig(b);
    const a = b.player.hand.cards[0];
    fingerDown(r.card(a), 100, 780);
    vi.advanceTimersByTime(LONG_PRESS_MS);
    expect(shown(r)).toBe(true);
    expect(r.info().dataset.card).toBe(a);
    deal(b, 2); // a different slot: the info stays
    r.hud.update(b, "player");
    expect(shown(r)).toBe(true);
    const fresh = deal(b, 0); // its own slot: the card it was about has left
    r.hud.update(b, "player");
    expect(r.cards()[0].dataset.card).toBe(fresh);
    expect(shown(r)).toBe(false);
  });

  it("the info for a card in another slot stays when one slot is dealt", () => {
    const b = createBattle();
    const r = rig(b);
    const id = b.player.hand.cards[1];
    const card = r.card(id);
    mouseEnter(card, 150, 780);
    vi.advanceTimersByTime(HOVER_REST_MS + FRAME);
    expect(shown(r)).toBe(true);
    deal(b, 3);
    r.hud.update(b, "player");
    expect(shown(r)).toBe(true);
    expect(r.info().dataset.card).toBe(id);
  });

  it("a rest under way when a new battle starts shows nothing", () => {
    const b = createBattle();
    const r = rig(b);
    mouseEnter(r.card(b.player.hand.cards[0]), 100, 780);
    vi.advanceTimersByTime(HOVER_REST_MS - 100);
    r.hud.update(createBattle(), "player");
    vi.advanceTimersByTime(HOVER_REST_MS + FRAME);
    expect(shown(r)).toBe(false);
  });
});

describe("the match ending", () => {
  const finish = (b: BattleState): void => {
    b.result = { winner: "player", playerCrowns: 1, enemyCrowns: 0 };
  };

  it("takes a rest tip that is up away at once", () => {
    const b = createBattle();
    const r = rig(b);
    const card = r.card(b.player.hand.cards[1]);
    mouseEnter(card, 150, 780);
    vi.advanceTimersByTime(HOVER_REST_MS + FRAME);
    expect(shown(r)).toBe(true);
    finish(b);
    r.hud.update(b, "player");
    expect(shown(r)).toBe(false);
    mouseMove(card, 151, 780);
    vi.advanceTimersByTime(HOVER_REST_MS + FRAME);
    expect(shown(r)).toBe(false);
  });

  it("a rest that began before the finish shows nothing after it", () => {
    const b = createBattle();
    const r = rig(b);
    const card = r.card(b.player.hand.cards[0]);
    mouseEnter(card, 100, 780);
    vi.advanceTimersByTime(HOVER_REST_MS - 100);
    finish(b);
    r.hud.update(b, "player");
    vi.advanceTimersByTime(100 + FRAME);
    expect(shown(r)).toBe(false);
  });

  it("a rest whose wait ran out just before the finish shows nothing on the frame after it", () => {
    const b = createBattle();
    const r = rig(b);
    const card = r.card(b.player.hand.cards[2]);
    mouseEnter(card, 220, 780);
    vi.advanceTimersByTime(HOVER_REST_MS); // the wait is over; the tip would show on the next frame
    finish(b); // the last blow lands before that frame (the Hud has not drawn it yet)
    vi.advanceTimersByTime(FRAME);
    expect(shown(r)).toBe(false);
  });

  it("no rest starts once the match is over", () => {
    const b = createBattle();
    const r = rig(b);
    finish(b);
    r.hud.update(b, "player");
    const card = r.card(b.player.hand.cards[3]);
    mouseEnter(card, 260, 780);
    vi.advanceTimersByTime(HOVER_REST_MS * 2);
    expect(shown(r)).toBe(false);
  });

  it("takes a finger's hold bubble away, and a hold that began before the finish opens nothing", () => {
    const b = createBattle();
    const r = rig(b);
    const [a, c] = b.player.hand.cards;
    fingerDown(r.card(a), 100, 780);
    vi.advanceTimersByTime(LONG_PRESS_MS);
    expect(shown(r)).toBe(true);
    finish(b);
    r.hud.update(b, "player");
    expect(shown(r)).toBe(false);
    fingerUp(r.card(a), 100, 780);

    const b2 = createBattle();
    r.hud.update(b2, "player");
    fingerDown(r.card(c), 160, 780);
    vi.advanceTimersByTime(LONG_PRESS_MS - 100);
    finish(b2);
    r.hud.update(b2, "player");
    vi.advanceTimersByTime(200);
    expect(shown(r)).toBe(false);
  });
});

describe("the finger's hold bubble", () => {
  it("has the same small content: no picture and no 'Good vs' or 'Watch out' rows", () => {
    const b = createBattle();
    const r = rig(b);
    const id = b.player.hand.cards[0];
    const card = r.card(id);
    fingerDown(card, 100, 780);
    vi.advanceTimersByTime(LONG_PRESS_MS);
    expect(shown(r)).toBe(true);
    const info = r.info();
    expect(info.dataset.via).toBe("hold");
    expect(info.querySelector(".cb-name")?.textContent).toBe(cardDisplayName(id));
    expect(info.querySelector(".cb-blurb")?.textContent).toBe(blurbText(id));
    expect(info.querySelector("canvas")).toBeNull();
    expect(info.querySelector(".cb-row")).toBeNull();
    expect(info.textContent).not.toMatch(/Good vs|Watch out|قوية ضد|احذر من/);
    fingerUp(card, 100, 780);
    expect(shown(r)).toBe(false);
  });
});

describe("the Settings switch 'Card tips'", () => {
  it("is on by default and kept in the settings blob", () => {
    expect(prefs.getPrefs().cardTips).toBe(true);
    expect(prefs.sanitizePrefs({ cardTips: false }).cardTips).toBe(false);
    expect(prefs.sanitizePrefs({ cardTips: "no" }).cardTips).toBe(true);
    expect(prefs.PREFS_KEY).toBe("cr-clone-settings");
  });

  it("off: a resting mouse gets no tip", () => {
    prefs.setPrefs({ cardTips: false });
    const b = createBattle();
    const r = rig(b);
    const card = r.card(b.player.hand.cards[0]);
    mouseEnter(card, 100, 780);
    vi.advanceTimersByTime(HOVER_REST_MS * 3);
    expect(shown(r)).toBe(false);
  });

  it("off: a finger held still shows nothing and keeps the card, and the drag after it places the card", () => {
    prefs.setPrefs({ cardTips: false });
    const b = createBattle();
    const r = rig(b);
    const id = b.player.hand.cards[1];
    const card = r.card(id);
    fingerDown(card, 140, 780);
    vi.advanceTimersByTime(LONG_PRESS_MS * 3);
    expect(shown(r)).toBe(false);
    expect(r.held()).toBe(id);
    fingerMove(140, 700);
    fingerMove(150, 450);
    fingerUp(card, 150, 450);
    expect(r.log).toEqual([`select ${id}`, `place ${id}`]);
  });

  it("turned off while a tip is up takes it away", () => {
    const b = createBattle();
    const r = rig(b);
    const card = r.card(b.player.hand.cards[0]);
    mouseEnter(card, 100, 780);
    vi.advanceTimersByTime(HOVER_REST_MS + FRAME);
    expect(shown(r)).toBe(true);
    prefs.setPrefs({ cardTips: false });
    expect(shown(r)).toBe(false);
  });
});

describe("the info box over the tray's side column (round 4's hand tray)", () => {
  type Rect = { left: number; top: number; right: number; bottom: number; width: number; height: number; x: number; y: number };
  const at = (left: number, top: number, w: number, h: number): Rect => ({ left, top, right: left + w, bottom: top + h, width: w, height: h, x: left, y: top });
  const place = (e: FakeElement | null, r: Rect): void => {
    if (!e) throw new Error("not built");
    (e as unknown as { getBoundingClientRect: () => Rect }).getBoundingClientRect = () => ({ ...r });
  };

  /**
   * A 390 x 844 phone's tray as layout.ts lays it out: the side column (the
   * chat bubble at its top, the Next card and its tab at its foot), the four
   * cards and KING. The box is 99 px tall, as the longest Golden Age line is.
   */
  function phoneTray(): { r: Rig; b: BattleState; host: FakeElement } {
    const emotes = doc.createElement("div");
    emotes.id = "emotes";
    const toggle = doc.createElement("button");
    toggle.className = "emote-toggle";
    emotes.appendChild(toggle);
    doc.body.appendChild(emotes);
    const b = createBattle();
    const r = rig(b);
    const host = r.info().parentElement!;
    place(host, at(0, 725, 390, 119));
    Object.assign(host, { clientLeft: 0, clientTop: 3 }); // its 3 px top border
    place(toggle, at(8, 734, 52, 30));
    place(doc.querySelector(".hud-next"), at(8, 768, 52, 66));
    place(doc.querySelector(".hud-next-label"), at(14, 826, 40, 16));
    r.cards().forEach((c, i) => place(c, at(65 + i * 67.75, 757, 62.75, 77)));
    r.info().offsetHeight = 99;
    return { r, b, host };
  }

  it("a box beside a card on the hand's far side hides the Next card and the chat bubble it covers, and they come back when it goes", () => {
    const { r, b, host } = phoneTray();
    const card = r.card(b.player.hand.cards[2]);
    fingerDown(card, 230, 790);
    vi.advanceTimersByTime(LONG_PRESS_MS);
    expect(shown(r)).toBe(true);
    // Beside the card on the side with more room: over the first two cards and the side column.
    expect(r.info().dataset.spot).toBe("beside");
    expect(parseFloat(r.info().style.left)).toBeLessThan(65);
    expect(host.classList.contains("info-over-next")).toBe(true);
    expect(host.classList.contains("info-over-chat")).toBe(true);
    fingerUp(card, 230, 790);
    expect(shown(r)).toBe(false);
    expect(host.classList.contains("info-over-next")).toBe(false);
    expect(host.classList.contains("info-over-chat")).toBe(false);
  });

  it("a box on the KING side leaves the Next card and the chat bubble in view", () => {
    const { r, b, host } = phoneTray();
    const card = r.card(b.player.hand.cards[0]);
    fingerDown(card, 95, 790);
    vi.advanceTimersByTime(LONG_PRESS_MS);
    expect(shown(r)).toBe(true);
    expect(parseFloat(r.info().style.left)).toBeGreaterThan(128);
    expect(host.classList.contains("info-over-next")).toBe(false);
    expect(host.classList.contains("info-over-chat")).toBe(false);
    fingerUp(card, 95, 790);
  });

  it("a mouse's rest tip that goes when the pointer leaves gives the side column back too", () => {
    const { r, b, host } = phoneTray();
    const card = r.card(b.player.hand.cards[3]);
    mouseEnter(card, 300, 790);
    vi.advanceTimersByTime(HOVER_REST_MS + FRAME);
    expect(shown(r)).toBe(true);
    expect(host.classList.contains("info-over-next")).toBe(true);
    mouseLeave(card, 300, 700);
    expect(shown(r)).toBe(false);
    expect(host.classList.contains("info-over-next")).toBe(false);
  });

  /**
   * Left-handed (S66): the live HUD hands the switch to cardInfoSpot, which
   * breaks a tie the other way. A card in the tray's middle has the same
   * room on both sides: the box opens toward the reading side for a
   * right-handed child (right in Classic, left in the Golden Age) and to
   * the other side with Left-handed on.
   */
  for (const edition of ["normal", "arabic"] as const) {
    for (const leftHanded of [false, true]) {
      it(`a card with the same room on both sides (${edition}, ${leftHanded ? "Left-handed" : "right-handed"}): the box opens on the ${(edition === "normal") !== leftHanded ? "right" : "left"}`, async () => {
        const mem = new Map<string, string>([["cr-clone-arena-theme", edition]]);
        vi.stubGlobal("localStorage", {
          getItem: (k: string) => mem.get(k) ?? null,
          setItem: (k: string, v: string) => void mem.set(k, v),
          removeItem: (k: string) => void mem.delete(k),
        });
        vi.resetModules();
        HudClass = (await import("./hud")).Hud;
        prefs = await import("../ui/prefs");
        expect((await import("./theme")).ARABIC).toBe(edition === "arabic");
        prefs.setPrefs({ leftHanded });
        const { r, b } = phoneTray();
        const card = r.card(b.player.hand.cards[1]);
        // 163.625 + 62.75 / 2 = 195, the middle of the 390 px tray: 151.625 px free on each side.
        place(card, at(163.625, 757, 62.75, 77));
        fingerDown(card, 195, 790);
        vi.advanceTimersByTime(LONG_PRESS_MS);
        expect(shown(r)).toBe(true);
        expect(r.info().dataset.spot).toBe("beside");
        // 6 px off the card's right edge (226.375), or ending 6 px off its left edge at the tray's 6 px margin.
        const onRight = (edition === "normal") !== leftHanded;
        expect(parseFloat(r.info().style.left)).toBe(onRight ? 232 : 6);
        fingerUp(card, 195, 790);
      });
    }
  }
});
