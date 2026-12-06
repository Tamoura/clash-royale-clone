/**
 * An attack puzzle on screen (S39), in both editions: the goal chip and the
 * clock (none on a one-star puzzle; never a survive countdown), the start
 * card (the hint after two missed tries), the results' kind reason and the
 * hint card, which shows only for a puzzle that missed with its hint ready.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import type { MatchEndPayload } from "../app/hooks";
import type { BattleState } from "../game/battle";
import { memoryKV } from "../meta/kv";
import { installFakeDom, type FakeElement } from "./fakeDom.testkit";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function setup(edition: "normal" | "arabic", seed: Record<string, string> = {}) {
  vi.resetModules();
  installFakeDom();
  const local = memoryKV({ "cr-clone-arena-theme": edition, ...seed });
  vi.stubGlobal("localStorage", local);
  const puzzles = await import("../content/puzzles");
  const runMod = await import("../match/puzzleRun");
  const hudModel = await import("../render3d/hudModel");
  const ui = await import("./puzzleHud");
  const words = await import("./goalWords");
  const slots = await import("../app/slots");
  const byId = (id: string) => puzzles.puzzleById(id)!;
  return { local, puzzles, runMod, hudModel, ui, words, slots, byId };
}

const endOf = (battle: BattleState, o: Partial<MatchEndPayload> = {}): MatchEndPayload => ({
  kind: "challenge",
  winner: "enemy",
  mySide: "player",
  myCrowns: 0,
  theirCrowns: 0,
  trophyDelta: 0,
  online: false,
  battle,
  replay: false,
  sandbox: false,
  ...o,
});

describe("the goal chip and the clock", () => {
  it("a one-star puzzle shows its goal's picture where the time would be, and nothing counts down", async () => {
    const { runMod, hudModel, ui, byId } = await setup("normal");
    const run = new runMod.PuzzleRun(byId("atk-first-crown"));
    const clock = ui.puzzleClock(run);
    expect(clock.clock).toBe(false);
    const m = hudModel.hudModel(run.battle, "player", 0, clock);
    expect(m.clockText).toBe("");
    expect(m.clockIcon).toBe("tower");
    expect(m.survive).toBe(false);
    expect(m.chip).toEqual({ kind: "goal", head: "Left tower", sub: null, icon: "tower" });
    // The same words give the same chip (the HUD redraws only on a change).
    expect(hudModel.hudModel(run.battle, "player", 0, clock).chip).toBe(m.chip);
  });

  it("a puzzle with the clock shows the battle's time to its end, no SURVIVE word", async () => {
    const { runMod, hudModel, ui, byId } = await setup("normal");
    // No puzzle on the list shows a clock now (no countdowns); the HUD still can.
    const run = new runMod.PuzzleRun({ ...byId("atk-both-towers"), clock: true });
    const m = hudModel.hudModel(run.battle, "player", 0, ui.puzzleClock(run));
    expect(m.clockText).toBe("2:59");
    expect(m.clockIcon).toBeNull();
    expect(m.chip?.kind).toBe("goal");
    expect(m.chip?.head).toBe("Both side towers");
  });

  it("the cards left count down on the chip as cards go down", async () => {
    const { runMod, hudModel, ui, byId } = await setup("normal");
    const run = new runMod.PuzzleRun(byId("atk-four-cards"));
    const clock = ui.puzzleClock(run);
    expect(hudModel.hudModel(run.battle, "player", 0, clock).chip?.sub).toBe("Cards: 4");
    run.notePlay("giant");
    expect(hudModel.hudModel(run.battle, "player", 0, clock).chip?.sub).toBe("Cards: 3");
    expect(clock.start).toEqual({ head: "Knock down the right tower", sub: "Cards left: 4", hint: null });
  });

  it("in the Golden Age: Arabic words, Arabic digits, the King's three crowns", async () => {
    const { runMod, hudModel, ui, byId } = await setup("arabic");
    const six = new runMod.PuzzleRun(byId("atk-six-cards"));
    const m = hudModel.hudModel(six.battle, "player", 0, ui.puzzleClock(six));
    expect(m.chip?.head).toBe("برج الملك");
    expect(m.chip?.sub).toBe("البطاقات: ٦");
    expect(ui.puzzleClock(six).start.head).toBe("أسقط برج الملك: ٣ تيجان");
    const keep = new runMod.PuzzleRun(byId("atk-defend-strike"));
    expect(ui.puzzleClock(keep).chip().sub).toBe("احمِ أبراجك · البطاقات: ٦");
    const timed = new runMod.PuzzleRun({ ...byId("atk-defend-strike"), clock: true });
    expect(hudModel.hudModel(timed.battle, "player", 0, ui.puzzleClock(timed)).clockText).toBe("٢:٥٩");
  });
});

describe("the hint after two tries", () => {
  it("is on the start card only once two tries have missed", async () => {
    const one = await setup("normal", { "cr-clone-puzzles": JSON.stringify({ solved: [], misses: { "atk-three-cards": 1 } }) });
    expect(one.ui.puzzleClock(new one.runMod.PuzzleRun(one.byId("atk-three-cards"))).start.hint).toBeNull();
    const two = await setup("arabic", { "cr-clone-puzzles": JSON.stringify({ solved: [], misses: { "atk-three-cards": 2 } }) });
    expect(two.ui.puzzleClock(new two.runMod.PuzzleRun(two.byId("atk-three-cards"))).start.hint).toBe(
      "فيل الحرب، ثم حامل البندقية خلفه. قذيفة النفط على الرماة قرب البرج.",
    );
  });

  it("comes on the results screen after a miss, only for that puzzle and only once it is ready", async () => {
    const s = await setup("normal", { "cr-clone-puzzles": JSON.stringify({ solved: [], misses: { "atk-four-cards": 2 } }) });
    // A reward line registered first still comes after the hint (the hint is the battle's own news).
    const offLine = s.slots.registerResultExtra((e) =>
      e.battle === run.battle && run.status.state === "lost" ? (document.createElement("p") as unknown as HTMLElement) : null,
    );
    const off = s.ui.registerPuzzleResults();
    const run = new s.runMod.PuzzleRun(s.byId("atk-four-cards"));
    s.runMod.setCurrentPuzzle(run);
    // Still playing: nothing.
    expect(s.slots.resultExtras(endOf(run.battle))).toEqual([]);
    // A miss: every card played, nothing left at work.
    for (const c of ["giant", "musketeer", "archers", "knight"] as const) run.notePlay(c);
    run.battle.time = 10;
    run.afterStep();
    run.battle.time = 12;
    run.afterStep();
    expect(run.status).toEqual({ state: "lost", why: "out-of-cards" });
    expect(run.battle.result?.winner).toBe("enemy");
    const both = s.slots.resultExtras(endOf(run.battle)) as unknown as FakeElement[];
    expect(both).toHaveLength(2);
    expect(both[0].classList.contains("puzzle-hint")).toBe(true);
    offLine();
    const extras = s.slots.resultExtras(endOf(run.battle)) as unknown as FakeElement[];
    expect(extras).toHaveLength(1);
    expect(extras[0].classList.contains("puzzle-hint")).toBe(true);
    expect(extras[0].textContent).toContain("Hint");
    expect(extras[0].textContent).toContain("Giant first, at the right bridge.");
    // Another battle, a replay or a friend game: nothing.
    expect(s.slots.resultExtras(endOf({} as BattleState))).toEqual([]);
    expect(s.slots.resultExtras(endOf(run.battle, { replay: true }))).toEqual([]);
    // Another puzzle whose hint is not ready: nothing.
    const other = new s.runMod.PuzzleRun(s.byId("atk-first-crown"));
    s.runMod.setCurrentPuzzle(other);
    other.battle.time = 179;
    other.afterStep();
    expect(other.status.state).toBe("lost");
    expect(s.slots.resultExtras(endOf(other.battle))).toEqual([]);
    off();
    s.runMod.setCurrentPuzzle(null);
  });
});

describe("the results' reason", () => {
  it("is kind for every way a try can miss, and says so when solved", async () => {
    for (const ed of ["normal", "arabic"] as const) {
      const { words } = await setup(ed);
      const misses = ["tower-fell", "out-of-cards", "wrong-card", "time", "battle-over"] as const;
      for (const why of misses) {
        const t = words.missText(why);
        expect(t.length, `${ed} ${why}`).toBeGreaterThan(0);
        if (ed === "arabic") expect(t).toMatch(/[؀-ۿ]/);
        else expect(t).not.toMatch(/[؀-ۿ]/);
        expect(t).not.toMatch(/lost|fail|wrong!|خسرت|فشل/i);
      }
      expect(words.solvedText()).toBe(ed === "arabic" ? "حللت اللغز!" : "Puzzle solved!");
    }
  });

  it("the HUD's result reason reads the puzzle's verdict", async () => {
    const { runMod, hudModel, ui, byId } = await setup("normal");
    const run = new runMod.PuzzleRun(byId("atk-first-crown"));
    const clock = ui.puzzleClock(run);
    expect(clock.reason(run.battle)).toBeNull();
    const t = run.battle.entities.find((e) => e.side === "enemy" && e.kind === "princess-tower" && e.x < 9)!;
    t.hp = 0;
    const { tick } = await import("../game/sim");
    tick(run.battle, 1 / 30);
    run.afterStep();
    expect(run.status).toEqual({ state: "won" });
    expect(hudModel.resultReason(run.battle, "player", clock)).toBe("Puzzle solved!");
  });
});

describe("the goal words", () => {
  it("every aim in full and in short, in both editions, eight words or fewer", async () => {
    const { longestSentence, WORDS_PER_LINE } = await import("./wordCount");
    for (const ed of ["normal", "arabic"] as const) {
      const { words } = await setup(ed);
      const aims = [
        { kind: "tower", lane: "left" },
        { kind: "tower", lane: "right" },
        { kind: "tower", lane: "any" },
        { kind: "crowns", count: 1 },
        { kind: "crowns", count: 2 },
        { kind: "crowns", count: 3 },
        { kind: "survive", seconds: 45 },
      ] as const;
      for (const aim of aims) {
        for (const t of [words.aimText(aim), words.aimShort(aim)]) {
          expect(t.length).toBeGreaterThan(0);
          expect(longestSentence(t), t).toBeLessThanOrEqual(WORDS_PER_LINE);
          if (ed === "arabic") expect(t, t).not.toMatch(/[0-9]/);
        }
        // The short form is the chip's: never longer than the full one.
        expect(words.aimShort(aim).length).toBeLessThanOrEqual(words.aimText(aim).length);
      }
      expect(words.rulesText({ keepTowers: true }, 2)).toBe(
        ed === "arabic" ? "أبقِ أبراجك قائمة · البطاقات الباقية: ٢" : "Keep your towers standing · Cards left: 2",
      );
      expect(words.rulesText(undefined, null)).toBeNull();
      expect(words.goalSpoken({ aim: { kind: "tower", lane: "left" }, rules: { maxPlays: 3 } })).toBe(
        ed === "arabic" ? "أسقط البرج الأيسر. البطاقات الباقية: ٣." : "Knock down the left tower. Cards left: 3.",
      );
    }
  });
});
