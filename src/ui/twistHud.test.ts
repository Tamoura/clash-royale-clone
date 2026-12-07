/**
 * Round 11's twists and the head start on screen (S44, ui/twistHud.ts and
 * match/twists.ts): which battles get them, what the start card says in
 * both editions, the lane shield's button and lane targets, the computer's
 * shield mark, and the head start's marks for both players. Shown, never
 * hidden help.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { createBattle } from "../game/battle";
import { DEFAULT_DECK } from "../game/cards";
import { applySetup } from "../game/setup";
import { raiseShield } from "../game/shield";
import { tick } from "../game/sim";
import { FakeEvent, installFakeDom, type FakeDocument, type FakeElement } from "./fakeDom.testkit";
import { WORDS_PER_LINE, longestSentence } from "./wordCount";

function memStore(seed: Record<string, string> = {}) {
  const mem = new Map(Object.entries(seed));
  return {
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

function setup(edition: "normal" | "arabic" = "normal"): void {
  vi.resetModules();
  doc = installFakeDom();
  vi.stubGlobal("addEventListener", () => {});
  vi.stubGlobal("removeEventListener", () => {});
  vi.stubGlobal("localStorage", memStore({ "cr-clone-arena-theme": edition }));
  vi.stubGlobal("sessionStorage", memStore());
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("which battles have round 11's twists (match/twists.ts)", () => {
  it("a Rookie battle (against Warm-up or Friendly) has lane shields; any other level has none", async () => {
    const { ladderStart } = await import("../match/twists");
    const normal = { id: "classic" };
    expect(ladderStart(normal, "practice")).toEqual({ rules: { laneShields: true } });
    expect(ladderStart(normal, "rookie")).toEqual({ rules: { laneShields: true } });
    for (const t of ["easy", "normal", "hard"] as const) expect(ladderStart(normal, t)).toBeUndefined();
  });

  it("the Big Finish makes the last minute triple at any level; the Sandbox never has shields", async () => {
    const { ladderStart } = await import("../match/twists");
    expect(ladderStart({ id: "finale", finale: true }, "normal")).toEqual({ rules: { finalMinuteRate: 3 } });
    expect(ladderStart({ id: "finale", finale: true }, "rookie")).toEqual({ rules: { finalMinuteRate: 3, laneShields: true } });
    expect(ladderStart({ id: "sandbox" }, "rookie")).toBeUndefined();
  });

  it("a head start gives its side more Sparks at the start and a faster bar; none gives nothing", async () => {
    const { HEAD_STARTS, familyStart, friendStart, headStartOf } = await import("../match/twists");
    expect(friendStart(0)).toBeUndefined();
    expect(familyStart(0)).toBeUndefined();
    expect(friendStart(2)).toEqual({ enemy: HEAD_STARTS[2] });
    expect(familyStart(1)).toEqual({ player: HEAD_STARTS[1] });
    expect(HEAD_STARTS[1].sparks).toBeGreaterThan(5);
    expect(HEAD_STARTS[2].sparks).toBeGreaterThan(HEAD_STARTS[1].sparks);
    expect(HEAD_STARTS[2].sparksRate).toBeGreaterThan(HEAD_STARTS[1].sparksRate);
    expect(headStartOf(HEAD_STARTS[2])).toBe(2);
    expect(headStartOf(undefined)).toBe(0);
    const b = createBattle(DEFAULT_DECK, DEFAULT_DECK);
    applySetup(b, friendStart(1));
    expect(b.enemy.elixir.amount).toBe(HEAD_STARTS[1].sparks);
    expect(b.enemy.sparksRate).toBe(HEAD_STARTS[1].sparksRate);
    expect(b.player.sparksRate).toBeUndefined();
  });
});

describe("what the twists show (twistView, twistStart)", () => {
  for (const edition of ["normal", "arabic"] as const) {
    it(`(${edition}) a Rookie battle's start card names the shield, says the bot has one too and how to use it`, async () => {
      setup(edition);
      const { twistStart } = await import("./twistHud");
      const { TWIST_WORDS: W } = await import("./twistWords");
      const i = edition === "arabic" ? 1 : 0;
      const b = createBattle(DEFAULT_DECK, DEFAULT_DECK);
      expect(twistStart(b, "player")).toBeNull();
      applySetup(b, { rules: { laneShields: true } });
      const pic = { icon: "shield", word: W.shield[i] };
      expect(twistStart(b, "player")).toEqual({ icon: "shield", head: W.startHead[i], sub: W.startSub[i], hint: W.startHint[i], hintPic: pic });
      // Round 11 review: it says what the shield does, and the hint shows the shield's own picture (the button's).
      expect(W.startSub[0]).toBe("It stops their troops in one lane.");
      expect(W.startHint[i]).toContain("{pic}");
      expect(W.finaleShieldHint[i]).toContain("{pic}");
      applySetup(b, { rules: { finalMinuteRate: 3 } });
      expect(twistStart(b, "player")).toEqual({ icon: "hourglass", head: W.finaleHead[i], sub: W.finaleSub[i], hint: W.finaleShieldHint[i], hintPic: pic });
    });

    it(`(${edition}) a head start shows for both players: yours, or your friend's`, async () => {
      setup(edition);
      const { twistStart, twistView } = await import("./twistHud");
      const { TWIST_WORDS: W } = await import("./twistWords");
      const { friendStart } = await import("../match/twists");
      const i = edition === "arabic" ? 1 : 0;
      const b = createBattle(DEFAULT_DECK, DEFAULT_DECK);
      applySetup(b, friendStart(2)); // the host gave the guest a big head start
      expect(twistView(b, "enemy").headStart).toEqual({ mine: true, theirs: false });
      expect(twistView(b, "player").headStart).toEqual({ mine: false, theirs: true });
      expect(twistStart(b, "enemy")).toMatchObject({ icon: "rabbit", head: W.headStart[i], sub: W.mineSub[i] });
      expect(twistStart(b, "player")).toMatchObject({ icon: "rabbit", head: W.headStart[i], sub: W.theirsSub[i] });
    });
  }

  it("every line is short enough to read, in both editions", async () => {
    const { TWIST_WORDS } = await import("./twistWords");
    for (const [en, ar] of Object.values(TWIST_WORDS)) {
      expect(longestSentence(en), en).toBeLessThanOrEqual(WORDS_PER_LINE);
      expect(longestSentence(ar), ar).toBeLessThanOrEqual(WORDS_PER_LINE);
    }
  });

  it("the shield's phases: ready, up with its time running down, then spent", async () => {
    setup();
    const { twistView } = await import("./twistHud");
    const b = createBattle(DEFAULT_DECK, DEFAULT_DECK);
    applySetup(b, { rules: { laneShields: true } });
    expect(twistView(b, "player").shield).toEqual({ mine: "ready", theirs: "ready", left: 0 });
    raiseShield(b, "enemy", "right");
    expect(twistView(b, "player").shield).toMatchObject({ mine: "ready", theirs: "up" });
    raiseShield(b, "player", "left");
    for (let i = 0; i < 150; i++) tick(b, 1 / 30);
    const half = twistView(b, "player").shield!;
    expect(half.mine).toBe("up");
    expect(half.left).toBeGreaterThan(0.4);
    expect(half.left).toBeLessThan(0.6);
    for (let i = 0; i < 200; i++) tick(b, 1 / 30);
    expect(twistView(b, "player").shield).toMatchObject({ mine: "spent", theirs: "spent" });
  });
});

describe("the twist HUD", () => {
  function parts(): { tray: FakeElement; topbar: FakeElement } {
    const tray = doc.createElement("div") as unknown as FakeElement;
    tray.id = "hud";
    const topbar = doc.createElement("div") as unknown as FakeElement;
    topbar.id = "topbar";
    const foe = doc.createElement("div") as unknown as FakeElement;
    foe.className = "crowns enemy";
    const who = doc.createElement("span") as unknown as FakeElement;
    who.className = "hud-who";
    foe.appendChild(who);
    topbar.appendChild(foe);
    doc.body.appendChild(tray);
    doc.body.appendChild(topbar);
    return { tray, topbar };
  }

  async function make(onRaise: (lane: "left" | "right") => boolean = () => true) {
    const { TwistHud } = await import("./twistHud");
    const p = parts();
    const ups: string[] = [];
    const h = new TwistHud({
      tray: p.tray as unknown as HTMLElement,
      topbar: p.topbar as unknown as HTMLElement,
      onRaise,
      toPage: (x, y) => ({ x: x * 20, y: y * 20 }),
      onShieldUp: (w) => ups.push(w),
    });
    return { h, ...p, ups };
  }

  const click = (e: FakeElement): void => void e.dispatchEvent(new FakeEvent("click"));

  it("shows nothing in a battle without twists", async () => {
    setup();
    const { h } = await make();
    const b = createBattle(DEFAULT_DECK, DEFAULT_DECK);
    h.setBattle({ side: "player", watching: false });
    h.frame(b, true);
    expect(h.button.hidden).toBe(true);
    expect(doc.querySelector(".twist-foe-mark--shield")!.hidden).toBe(true);
    expect(doc.querySelector(".twist-head")!.hidden).toBe(true);
    expect(doc.querySelector(".twist-foe-mark--head")!.hidden).toBe(true);
  });

  it("a Rookie battle: the Shield button (off in the countdown), the lane targets, the raise, then gone when it is down", async () => {
    setup();
    const raised: string[] = [];
    const b = createBattle(DEFAULT_DECK, DEFAULT_DECK);
    applySetup(b, { rules: { laneShields: true } });
    const { h, ups } = await make((lane) => {
      raised.push(lane);
      return raiseShield(b, "player", lane);
    });
    h.setBattle({ side: "player", watching: false });
    h.frame(b, false); // the countdown
    expect(h.button.hidden).toBe(false);
    expect((h.button as unknown as FakeElement).disabled).toBe(true);
    expect(doc.querySelector(".twist-foe-mark--shield")!.hidden).toBe(false); // the bot has one too
    h.frame(b, true);
    expect((h.button as unknown as FakeElement).disabled).toBe(false);
    expect(h.button.getAttribute("aria-label")).toBe("Lane shield: tap it, then tap a lane");
    const lanes = doc.querySelector(".twist-lanes")!;
    expect(lanes.hidden).toBe(true);
    click(h.button as unknown as FakeElement);
    expect(lanes.hidden).toBe(false);
    expect(h.button.getAttribute("aria-pressed")).toBe("true");
    // Each target stands over its own lane, on the child's side.
    const left = doc.querySelector(".twist-lane--left")!;
    const right = doc.querySelector(".twist-lane--right")!;
    expect(parseFloat(left.style.left)).toBeLessThan(parseFloat(right.style.left));
    expect(left.getAttribute("aria-label")).toBe("Shield the left lane");
    // Tapped again: put away. Then armed again and a lane chosen.
    click(h.button as unknown as FakeElement);
    expect(lanes.hidden).toBe(true);
    click(h.button as unknown as FakeElement);
    click(right);
    expect(raised).toEqual(["right"]);
    expect(lanes.hidden).toBe(true);
    h.frame(b, true);
    expect(ups).toEqual(["mine"]);
    expect(h.button.classList.contains("is-up")).toBe(true);
    expect((h.button as unknown as FakeElement).disabled).toBe(true);
    for (let i = 0; i < 400; i++) tick(b, 1 / 30);
    h.frame(b, true);
    expect(h.button.hidden).toBe(true); // used once, gone
  });

  it("the computer's shield: its mark by its name until it rises, then a notice once", async () => {
    setup();
    const b = createBattle(DEFAULT_DECK, DEFAULT_DECK);
    applySetup(b, { rules: { laneShields: true } });
    const { h, ups } = await make();
    h.setBattle({ side: "player", watching: false });
    h.frame(b, true);
    raiseShield(b, "enemy", "left");
    h.frame(b, true);
    h.frame(b, true);
    expect(ups).toEqual(["theirs"]);
    expect(doc.querySelector(".twist-foe-mark--shield")!.hidden).toBe(true);
  });

  it("watching a battle again: the walls show, the button never does", async () => {
    setup();
    const b = createBattle(DEFAULT_DECK, DEFAULT_DECK);
    applySetup(b, { rules: { laneShields: true } });
    const { h } = await make();
    h.setBattle({ side: "player", watching: true });
    h.frame(b, true);
    expect(h.button.hidden).toBe(true);
  });

  it("picking up a card puts the lane targets away", async () => {
    setup();
    const b = createBattle(DEFAULT_DECK, DEFAULT_DECK);
    applySetup(b, { rules: { laneShields: true } });
    const { h } = await make();
    h.setBattle({ side: "player", watching: false });
    h.frame(b, true);
    h.arm();
    expect(h.isArmed).toBe(true);
    h.disarm();
    expect(doc.querySelector(".twist-lanes")!.hidden).toBe(true);
  });

  for (const [side, mine] of [
    ["enemy", true],
    ["player", false],
  ] as const) {
    it(`a friend game with a head start for the guest: the ${side} sees ${mine ? "the pill by its Sparks bar" : "the mark by its friend's name"}`, async () => {
      setup();
      const { friendStart } = await import("../match/twists");
      const b = createBattle(DEFAULT_DECK, DEFAULT_DECK);
      applySetup(b, friendStart(1));
      const { h } = await make();
      h.setBattle({ side, watching: false });
      h.frame(b, true);
      expect(doc.querySelector(".twist-head")!.hidden).toBe(!mine);
      expect(doc.querySelector(".twist-foe-mark--head")!.hidden).toBe(mine);
      expect(h.button.hidden).toBe(true);
    });
  }
});
