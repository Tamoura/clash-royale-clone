import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createBattle, type BattleState } from "../game/battle";
import { BATTLE_DURATION } from "../game/sim";
import { installFakeDom, type FakeDocument } from "../ui/fakeDom.testkit";
import type { Hud } from "./hud";
import { hudModel, type HandSlotModel } from "./hudModel";
import {
  SPARKS_HINT_AFTER,
  SPARKS_HINT_BATTLES,
  SPARKS_HINT_MS,
  SPARKS_HINT_PER_BATTLE,
  SparksHintClock,
  cheapestPlayable,
  sparksHintText,
} from "./sparksHint";

/** Run `clock` over `battle` from its time now to `until`, 30 frames a second; the frames that said "show". */
function run(clock: SparksHintClock, b: BattleState, until: number, allowed = true, full = true): number[] {
  const shows: number[] = [];
  while (b.time < until - 1e-9) {
    b.time += 1 / 30;
    b.player.elixir = { amount: full ? 10 : 4 };
    if (clock.step(b, "player", allowed)) shows.push(b.time);
  }
  return shows;
}

describe("when the 'Sparks full!' hint shows", () => {
  it("after about 3 seconds at a full bar, not before", () => {
    const b = createBattle();
    b.time = 20;
    const clock = new SparksHintClock();
    expect(run(clock, b, 20 + SPARKS_HINT_AFTER - 0.1)).toEqual([]);
    const shows = run(clock, b, 26);
    expect(shows).toHaveLength(1);
    expect(shows[0]).toBeCloseTo(20 + SPARKS_HINT_AFTER, 1);
  });

  it("at most twice a battle, the second only after the bar drops and fills again", () => {
    const b = createBattle();
    b.time = 10;
    const clock = new SparksHintClock();
    // A long sit at full: one hint, not one every 3 seconds.
    expect(run(clock, b, 40)).toHaveLength(1);
    run(clock, b, 41, true, false); // a card played
    expect(run(clock, b, 50)).toHaveLength(1);
    run(clock, b, 51, true, false);
    expect(run(clock, b, 70)).toHaveLength(0); // the third never comes
    expect(clock.count).toBe(SPARKS_HINT_PER_BATTLE);
  });

  it("starts fresh in the next battle", () => {
    const clock = new SparksHintClock();
    const a = createBattle();
    a.time = 10;
    expect(run(clock, a, 20)).toHaveLength(1);
    const b = createBattle();
    b.time = 10;
    expect(run(clock, b, 20)).toHaveLength(1);
  });

  it("never in Double Sparks, a faster mode, or overtime", () => {
    const clock = new SparksHintClock();
    const double = createBattle();
    double.time = BATTLE_DURATION - 50; // the last minute: Double Sparks
    expect(run(clock, double, BATTLE_DURATION - 30)).toEqual([]);
    const triple = createBattle(undefined, undefined, {}, 3);
    triple.time = 10;
    expect(run(clock, triple, 30)).toEqual([]);
    const ot = createBattle();
    ot.time = BATTLE_DURATION + 10;
    ot.overtime = true;
    expect(run(clock, ot, BATTLE_DURATION + 30)).toEqual([]);
  });

  it("never when not allowed (the switch is off, or past the first battles), nor after the match ends", () => {
    const clock = new SparksHintClock();
    const b = createBattle();
    b.time = 10;
    expect(run(clock, b, 30, false)).toEqual([]);
    const over = createBattle();
    over.time = 10;
    over.result = { winner: "player", playerCrowns: 1, enemyCrowns: 0 };
    expect(run(clock, over, 30)).toEqual([]);
  });

  it("counts the first battles and has the words in both editions", () => {
    expect(SPARKS_HINT_BATTLES).toBe(10);
    // Under Node the edition is the Golden Age.
    expect(sparksHintText()).toBe("الشرارات ممتلئة! العب بطاقة!");
  });
});

describe("the card the hint pulses", () => {
  const slot = (cost: number | null, affordable = true): HandSlotModel => ({
    id: "knight",
    cost,
    affordable,
    chargePct: 100,
    need: 0,
  });

  it("is the cheapest card that can be played, the first of a tie", () => {
    expect(cheapestPlayable([slot(4), slot(2), slot(5), slot(2)])).toBe(1);
    expect(cheapestPlayable([slot(3), slot(1, false), slot(null, false), slot(4)])).toBe(0);
    expect(cheapestPlayable([slot(null, false)])).toBe(-1);
  });
});

// ---- On the battle screen ----------------------------------------------------

describe("the hint on the battle screen", () => {
  let doc: FakeDocument;
  let HudClass: typeof Hud;
  beforeEach(async () => {
    vi.resetModules();
    HudClass = (await import("./hud")).Hud;
    vi.useFakeTimers();
    doc = installFakeDom();
    vi.stubGlobal("addEventListener", () => {});
    vi.stubGlobal("removeEventListener", () => {});
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  function screen(allowed: boolean): { hud: Hud; hint: () => { shown: boolean; text: string } } {
    const top = doc.createElement("div");
    const wrap = doc.createElement("div");
    const bottom = doc.createElement("div");
    wrap.appendChild(bottom);
    doc.body.append(top, wrap, doc.createElement("div"));
    const hud = new HudClass(top as never, bottom as never, doc.createElement("div") as never, {
      onSelectCard: () => {},
      onDeployAt: () => {},
      onRestart: () => {},
      sparksHintAllowed: () => allowed,
    });
    return {
      hud,
      hint: () => {
        const n = doc.querySelector(".sparks-hint")!;
        return { shown: !n.hidden, text: n.textContent };
      },
    };
  }

  /** Frames of a battle with a full bar, `seconds` long. */
  function sitFull(hud: Hud, b: BattleState, seconds: number): void {
    for (let i = 0; i < seconds * 30; i++) {
      b.time += 1 / 30;
      b.player.elixir = { amount: 10 };
      hud.update(b, "player");
    }
  }

  it("says 'Sparks full! Play a card!' and pulses the cheapest card, then goes", () => {
    const s = screen(true);
    const b = createBattle();
    b.time = 5;
    sitFull(s.hud, b, 1);
    expect(s.hint().shown).toBe(false);
    sitFull(s.hud, b, SPARKS_HINT_AFTER);
    expect(s.hint()).toEqual({ shown: true, text: sparksHintText() });
    const nudged = doc.querySelectorAll("button.card.spark-nudge");
    expect(nudged).toHaveLength(1);
    const m = hudModel(b, "player");
    expect(nudged[0].dataset.card).toBe(m.hand[cheapestPlayable(m.hand)].id);
    vi.advanceTimersByTime(SPARKS_HINT_MS);
    expect(s.hint().shown).toBe(false);
    expect(doc.querySelectorAll("button.card.spark-nudge")).toHaveLength(0);
  });

  it("goes at once when a card is played", () => {
    const s = screen(true);
    const b = createBattle();
    b.time = 5;
    sitFull(s.hud, b, SPARKS_HINT_AFTER + 0.5);
    expect(s.hint().shown).toBe(true);
    b.player.elixir = { amount: 6 };
    s.hud.update(b, "player");
    expect(s.hint().shown).toBe(false);
  });

  it("stays away when the battle does not allow it", () => {
    const s = screen(false);
    const b = createBattle();
    b.time = 5;
    sitFull(s.hud, b, 10);
    expect(s.hint().shown).toBe(false);
  });

  it("stays away when the Settings switch is off", async () => {
    const prefs = await import("../ui/prefs");
    prefs.setPrefs({ sparksHint: false });
    const s = screen(true);
    const b = createBattle();
    b.time = 5;
    sitFull(s.hud, b, 10);
    expect(s.hint().shown).toBe(false);
  });

  it("a card you can't afford shows a spark and the missing number, never a plus", () => {
    const s = screen(true);
    const b = createBattle();
    b.player.elixir = { amount: 1 };
    s.hud.update(b, "player");
    const need = doc.querySelector("button.card .card-need")!;
    expect(need.innerHTML).toContain('class="ui-icon');
    expect(need.textContent).not.toContain("+");
    const card = need.parentNode!;
    expect(card.style.cssText).toMatch(/--need:\d/);
  });
});
