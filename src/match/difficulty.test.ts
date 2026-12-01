import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_DECK } from "../game/cards";
import {
  DIFFICULTIES,
  DIFF_AR,
  DIFF_BLURB,
  DIFF_NAMES,
  HISTORY_SIZE,
  ROOKIE_MATCHES,
  SOLVER_PROFILE,
  acceptFriendlier,
  autoStep,
  autoTier,
  avgDeckLevel,
  botLevel,
  botLevels,
  AUTO_KEY,
  ensureAutoState,
  freshAutoState,
  keepTier,
  loadAutoState,
  parseAutoState,
  recordAutoMatch,
  recordAutoResult,
  resolveTier,
  outcomeFor,
  sampleOutcome,
  TIERS,
  archetypeTweak,
  keepsOwnPace,
  ladderProfile,
  tierProfile,
  tierStep,
  type AutoState,
  type BotArchetype,
  type MatchSample,
} from "./difficulty";

const diffs = (...d: number[]) => d.map((crownDiff) => ({ crownDiff }));

describe("difficulty options", () => {
  it("offers auto first, then every tier weakest to strongest", () => {
    expect(Object.keys(DIFFICULTIES)).toEqual(["auto", "practice", "rookie", "easy", "normal", "hard"]);
    expect(TIERS).toEqual(["practice", "rookie", "easy", "normal", "hard"]);
    for (const k of Object.keys(DIFFICULTIES)) {
      expect(DIFF_AR[k]).toBeTruthy();
      expect(DIFF_BLURB[k]).toHaveLength(2);
    }
  });

  // The staircase measured in ladder.test.ts (notes/features/bot-ladder.md).
  it("pins easy, normal and hard to the measured staircase", () => {
    expect(DIFFICULTIES.easy).toEqual({ thinkInterval: 5, pushAt: 10, mistakeRate: 0.35, allowFinisher: false, spellIQ: 2, reactionDelay: 1.5 });
    expect(DIFFICULTIES.normal).toEqual({ thinkInterval: 4, pushAt: 10, mistakeRate: 0.25, allowFinisher: true, spellIQ: 1.5, reactionDelay: 1 });
    expect(DIFFICULTIES.hard).toEqual({ thinkInterval: 1, pushAt: 10, mistakeRate: 0, allowFinisher: true, spellIQ: 1, reactionDelay: 0 });
    expect(DIFFICULTIES.auto).toEqual(DIFFICULTIES.normal);
  });

  it("moves every knob one way, weakest to strongest", () => {
    const p = TIERS.map((t) => tierProfile(t));
    for (let i = 1; i < p.length; i++) {
      const [lo, hi] = [p[i - 1], p[i]];
      expect(hi.thinkInterval, TIERS[i]).toBeLessThan(lo.thinkInterval);
      expect(hi.mistakeRate!, TIERS[i]).toBeLessThan(lo.mistakeRate!);
      expect(hi.reactionDelay!, TIERS[i]).toBeLessThan(lo.reactionDelay!);
      expect(hi.spellIQ!, TIERS[i]).toBeLessThan(lo.spellIQ!);
      expect(hi.pushAt, TIERS[i]).toBe(10); // every tier banks a full bar
      if (lo.allowFinisher) expect(hi.allowFinisher, TIERS[i]).toBe(true);
    }
    // Hard plays clean: no slips, no late looks, the finisher on.
    expect(tierProfile("hard")).toMatchObject({ mistakeRate: 0, reactionDelay: 0, allowFinisher: true });
  });

  it("makes the rookie slow, sloppy and polite", () => {
    const r = DIFFICULTIES.rookie;
    expect(r).toEqual({ thinkInterval: 6.5, pushAt: 10, mistakeRate: 0.45, allowFinisher: false, spellIQ: 2.5, reactionDelay: 1.8 });
    expect(r.thinkInterval).toBeGreaterThan(DIFFICULTIES.easy.thinkInterval);
  });

  it("makes practice softer than rookie on every knob", () => {
    const p = DIFFICULTIES.practice;
    const r = DIFFICULTIES.rookie;
    expect(p).toEqual({ thinkInterval: 10, pushAt: 10, mistakeRate: 0.6, allowFinisher: false, spellIQ: 3, reactionDelay: 2.5 });
    expect(p.thinkInterval).toBeGreaterThan(r.thinkInterval);
    expect(p.mistakeRate!).toBeGreaterThan(r.mistakeRate!);
    expect(p.reactionDelay!).toBeGreaterThan(r.reactionDelay!);
    expect(p.spellIQ!).toBeGreaterThan(r.spellIQ!);
    // Named by how it feels (Warm-up), not "practice" (a first choice for the native reader).
    expect(DIFF_AR.practice).toBe("إحماء");
    expect(DIFF_BLURB.practice[0].length).toBeGreaterThan(0);
  });
});

describe("the puzzle solver", () => {
  it("is frozen at the Normal tier the puzzle stars were set with", () => {
    expect(SOLVER_PROFILE).toEqual({ thinkInterval: 1.0, pushAt: 8 });
    expect(Object.isFrozen(SOLVER_PROFILE)).toBe(true);
    expect(() => {
      (SOLVER_PROFILE as { pushAt: number }).pushAt = 10;
    }).toThrow();
  });

  it("is its own object, not a ladder tier's", () => {
    for (const k of Object.keys(DIFFICULTIES)) expect(DIFFICULTIES[k]).not.toBe(SOLVER_PROFILE);
  });
});

describe("ladder personalities", () => {
  const ARCHETYPES: BotArchetype[] = ["balanced", "beatdown", "cycle", "siege"];

  it("leave the novice-calibrated tiers (practice to normal) at their own pace", () => {
    expect(TIERS.filter(keepsOwnPace)).toEqual(["practice", "rookie", "easy", "normal"]);
    for (const t of ["practice", "rookie", "easy", "normal"] as const) {
      for (const a of ARCHETYPES) expect(ladderProfile(t, a)).toEqual(DIFFICULTIES[t]);
    }
  });

  it("tweak hard as main.ts always has", () => {
    const h = tierProfile("hard");
    expect(ladderProfile("hard", "balanced")).toEqual(h);
    expect(ladderProfile("hard", "beatdown")).toEqual({ ...h, pushAt: 10 });
    expect(ladderProfile("hard", "cycle")).toEqual({ ...h, thinkInterval: 0.85, pushAt: 8 });
    expect(ladderProfile("hard", "siege")).toEqual({ ...h, thinkInterval: 1.1, pushAt: 10 });
    // The tweak itself is unchanged (an old-style profile, as main.ts always tweaked it).
    const old = { thinkInterval: 1.0, pushAt: 8 };
    expect(archetypeTweak(old, "beatdown")).toEqual({ ...old, pushAt: 9 });
    expect(archetypeTweak(old, "cycle")).toEqual({ ...old, thinkInterval: 0.85, pushAt: 6 });
    expect(archetypeTweak({ thinkInterval: 0.55, pushAt: 6 }, "cycle").pushAt).toBe(4);
  });

  it("keep practice slower than rookie even if the cycle speed-up were applied", () => {
    const p = archetypeTweak(DIFFICULTIES.practice, "cycle");
    expect(p.thinkInterval).toBeGreaterThan(DIFFICULTIES.rookie.thinkInterval);
  });
});

describe("autoTier", () => {
  it("plays rookie for the first ladder matches whatever happens", () => {
    for (let n = 0; n < ROOKIE_MATCHES; n++) {
      expect(autoTier(diffs(3, 3, 3), n, "hard")).toBe("rookie");
    }
  });

  it("steps up only after two decisive windows in a row (+3 over the last three, and over the three before)", () => {
    expect(HISTORY_SIZE).toBe(6);
    expect(autoTier(diffs(1, 1, 1), 5, "rookie")).toBe("rookie"); // one window is not enough any more
    expect(autoTier(diffs(1, 1, 1, 1, 1), 9, "rookie")).toBe("rookie");
    expect(autoTier(diffs(1, 1, 1, 1, 1, 1), 9, "rookie")).toBe("easy");
    expect(autoTier(diffs(3, 0, 0, 3, 0, 0), 9, "easy")).toBe("normal");
    expect(autoTier(diffs(-1, 3, 1, -1, 3, 1), 9, "easy")).toBe("normal"); // four wins, two losses
    expect(autoTier(diffs(3, 1, 0, 2, 1, 0), 9, "normal")).toBe("hard"); // a draw can close it
    expect(autoTier(diffs(3, 3, 3, 3, 3, 3), 9, "hard")).toBe("hard"); // already at the top
  });

  it("never steps up on a defeat: the climb waits for a match that is not lost", () => {
    // Both windows are decisive (+4, +3), but the latest match was lost.
    expect(autoTier(diffs(3, 1, 0, 2, 2, -1), 9, "normal")).toBe("normal");
    // A 0-0 tiebreak defeat is a defeat too.
    expect(autoTier([...diffs(3, 1, 0, 2, 2), { crownDiff: 0, outcome: "loss" }], 9, "easy")).toBe("easy");

    let s: AutoState = { v: 1, ladderMatches: 9, tier: "normal", history: diffs(3, 1, 0, 2, 2) };
    s = recordAutoResult(s, -1, "loss");
    expect(s.tier).toBe("normal");
    expect(s.history).toHaveLength(HISTORY_SIZE); // the record is kept, not reset
    // The next win still closes two decisive windows (1+0+2, 2-1+2): up it goes.
    s = recordAutoResult(s, 2, "win");
    expect(s.tier).toBe("hard");
    expect(s.history).toEqual([]);

    // A small win after the defeat no longer makes the latest window decisive (2-1+1).
    let t: AutoState = { v: 1, ladderMatches: 9, tier: "normal", history: diffs(3, 1, 0, 2, 2) };
    t = recordAutoResult(t, -1, "loss");
    t = recordAutoResult(t, 1, "win");
    expect(t.tier).toBe("normal");
  });

  it("does not step up on one lucky window or one big win counted twice", () => {
    expect(autoTier(diffs(3, 3, 3, 0, 1, 0), 9, "easy")).toBe("easy"); // the latest window is +1
    expect(autoTier(diffs(0, 1, 0, 3, 3, 3), 9, "easy")).toBe("easy"); // the earlier window is +1
    expect(autoTier(diffs(-3, 0, 3), 9, "easy")).toBe("easy"); // sums to 0
    // Sliding windows would read +3 twice from one 3-crown win: two wins, two losses.
    expect(autoTier(diffs(-1, 3, 1, -1), 9, "easy")).toBe("easy");
    expect(autoTier(diffs(0, 3, 0, 0), 9, "easy")).toBe("easy");
  });

  it("steps down at -3 or less", () => {
    expect(autoTier(diffs(-1, -1, -1), 9, "normal")).toBe("easy");
    expect(autoTier(diffs(-3, -3, -3), 9, "easy")).toBe("rookie");
    expect(autoTier(diffs(-3, -3, -3), 9, "practice")).toBe("practice"); // floor
    expect(autoTier(diffs(-1, -1), 9, "normal")).toBe("normal"); // needs three
    expect(autoTier(diffs(-1, -1), 9, "hard")).toBe("hard");
  });
});

describe("auto step-down to practice and back", () => {
  const loss = (crownDiff = -1): MatchSample => ({ crownDiff, outcome: "loss" });
  const win = (crownDiff = 1): MatchSample => ({ crownDiff, outcome: "win" });

  it("two straight losses at rookie or easy drop one tier at once", () => {
    expect(autoTier([loss(), loss()], 2, "rookie")).toBe("practice"); // even in the first matches
    expect(autoTier([loss(), loss()], 9, "rookie")).toBe("practice");
    expect(autoTier([loss(), loss()], 9, "easy")).toBe("rookie");
    expect(autoTier([loss()], 2, "rookie")).toBe("rookie"); // one loss is not a streak
    expect(autoTier([loss(), win(), loss()], 9, "easy")).toBe("easy"); // not straight
  });

  it("counts a 0-0 tiebreak defeat as a loss", () => {
    expect(autoTier([loss(0), loss(0)], 1, "rookie")).toBe("practice");
    // Older saves have no outcome: the crown difference decides.
    expect(autoTier(diffs(-1, -2), 9, "easy")).toBe("rookie");
    expect(autoTier(diffs(0, 0), 9, "easy")).toBe("easy");
  });

  it("normal and hard keep the three-match window", () => {
    expect(autoTier([loss(), loss()], 9, "normal")).toBe("normal");
    expect(autoTier([loss(), loss(), loss()], 9, "normal")).toBe("easy");
  });

  it("a win at practice returns to rookie; other results stay", () => {
    expect(autoTier([win()], 2, "practice")).toBe("rookie");
    expect(autoTier([win(0)], 9, "practice")).toBe("rookie"); // a tiebreak win counts
    expect(autoTier([loss()], 2, "practice")).toBe("practice");
    expect(autoTier([loss(), loss(), loss()], 9, "practice")).toBe("practice");
    expect(autoTier([{ crownDiff: 0, outcome: "draw" }], 9, "practice")).toBe("practice");
  });

  it("the first matches never climb above rookie, but practice stays practice", () => {
    expect(autoTier([], 0, "practice")).toBe("practice");
    expect(autoTier([], 3, "easy")).toBe("rookie");
    expect(resolveTier("auto", { v: 1, ladderMatches: 2, tier: "practice", history: [] })).toBe("practice");
  });

  it("records the outcome and steps: rookie -> practice -> rookie", () => {
    // A player at rookie (a new player starts at practice now, see "the gentlest start").
    let s: AutoState = { v: 1, ladderMatches: 1, tier: "rookie", history: [] };
    s = recordAutoResult(s, -1, "loss");
    expect(s.tier).toBe("rookie");
    s = recordAutoResult(s, 0, "loss"); // a tiebreak defeat
    expect(s.tier).toBe("practice");
    expect(s.history).toEqual([]);
    expect(resolveTier("auto", s)).toBe("practice");
    s = recordAutoResult(s, -1, "loss");
    expect(s.tier).toBe("practice");
    s = recordAutoResult(s, 1, "win");
    expect(s.tier).toBe("rookie");
    expect(s.history).toEqual([]);
    expect(resolveTier("auto", s)).toBe("rookie");
  });

  it("outcomeFor reads the winner from my side", () => {
    expect(outcomeFor("player", "player")).toBe("win");
    expect(outcomeFor("enemy", "player")).toBe("loss");
    expect(outcomeFor("player", "enemy")).toBe("loss");
    expect(outcomeFor("draw", "player")).toBe("draw");
    expect(sampleOutcome({ crownDiff: 2 })).toBe("win");
    expect(sampleOutcome({ crownDiff: 0, outcome: "loss" })).toBe("loss");
  });

  it("parses stored outcomes and drops junk ones", () => {
    const s = parseAutoState(
      JSON.stringify({ v: 1, ladderMatches: 2, tier: "practice", history: [{ crownDiff: 0, outcome: "loss" }, { crownDiff: 1, outcome: "meh" }] }),
      0,
    );
    expect(s.tier).toBe("practice");
    expect(s.history).toEqual([{ crownDiff: 0, outcome: "loss" }, { crownDiff: 1 }]);
  });

  it("records matches as a ring and starts a fresh window after a step", () => {
    // From rookie with no matches yet (a new player now starts at practice instead).
    let s: AutoState = { v: 1, ladderMatches: 0, tier: "rookie", history: [] };
    for (let i = 0; i < ROOKIE_MATCHES; i++) s = recordAutoResult(s, 1);
    expect(s.ladderMatches).toBe(ROOKIE_MATCHES);
    expect(s.tier).toBe("rookie"); // match 5: +3, +3 not yet two whole windows
    s = recordAutoResult(s, 1); // match 6: two windows of +3
    expect(s.tier).toBe("easy");
    expect(s.history).toEqual([]);
    s = recordAutoResult(s, 2);
    s = recordAutoResult(s, 0);
    s = recordAutoResult(s, 1); // one decisive window at easy
    expect(s.tier).toBe("easy");
    s = recordAutoResult(s, 1);
    s = recordAutoResult(s, 1);
    expect(s.tier).toBe("easy");
    s = recordAutoResult(s, 1); // the second one in a row
    expect(s.tier).toBe("normal");
    expect(s.history).toEqual([]);
    for (let i = 0; i < 8; i++) s = recordAutoResult(s, 0);
    expect(s.history).toHaveLength(HISTORY_SIZE);
  });

  it("names the direction of a tier change", () => {
    expect(tierStep("rookie", "easy")).toBe("up");
    expect(tierStep("practice", "rookie")).toBe("up");
    expect(tierStep("normal", "easy")).toBe("down");
    expect(tierStep("rookie", "practice")).toBe("down");
    expect(tierStep("hard", "hard")).toBeNull();
  });

  it("resolves the auto option, and passes real tiers through", () => {
    const veteran: AutoState = { v: 1, ladderMatches: 40, tier: "hard", history: [] };
    expect(resolveTier("auto", freshAutoState(0))).toBe("practice"); // a new player starts gentlest
    expect(resolveTier("auto", veteran)).toBe("hard");
    expect(resolveTier("easy", veteran)).toBe("easy");
    expect(resolveTier("bogus", veteran)).toBe("normal");
  });

  it("seeds an existing profile where the old default left it", () => {
    expect(freshAutoState(0).tier).toBe("practice"); // a new player: the gentlest start
    expect(freshAutoState(420).tier).toBe("normal");
    expect(freshAutoState(420).ladderMatches).toBeGreaterThanOrEqual(ROOKIE_MATCHES);
  });

  it("parses stored state defensively", () => {
    expect(parseAutoState(null, 0)).toEqual(freshAutoState(0));
    expect(parseAutoState("{oops", 0)).toEqual(freshAutoState(0));
    expect(parseAutoState(JSON.stringify({ ladderMatches: 3, tier: "mega", history: [] }), 0)).toEqual(
      freshAutoState(0),
    );
    const s = parseAutoState(
      JSON.stringify({ v: 1, ladderMatches: 7, tier: "easy", history: [{ crownDiff: 1 }, { crownDiff: "x" }, 4, 5, 6, 7, 8] }),
      0,
    );
    expect(s.tier).toBe("easy");
    expect(s.ladderMatches).toBe(7);
    expect(s.history.every((m) => Number.isFinite(m.crownDiff))).toBe(true);
    expect(s.history.length).toBeLessThanOrEqual(HISTORY_SIZE);
  });
});

describe("bot levels", () => {
  it("follows the deck average, shifted by tier", () => {
    expect(botLevel(5, "practice")).toBe(3);
    expect(botLevel(5, "rookie")).toBe(3);
    expect(botLevel(5, "easy")).toBe(4);
    expect(botLevel(5, "normal")).toBe(5);
    expect(botLevel(5, "hard")).toBe(6);
    expect(botLevel(4.5, "normal")).toBe(5); // rounds half up
    expect(botLevel(4.4, "normal")).toBe(4);
  });

  it("clamps to 1..11", () => {
    expect(botLevel(1, "rookie")).toBe(1);
    expect(botLevel(2, "easy")).toBe(1);
    expect(botLevel(11, "hard")).toBe(11);
    expect(botLevel(10.6, "hard")).toBe(11);
  });

  it("is the same for every card, and the champion bonus stays capped", () => {
    const lv = botLevels(9, "normal");
    expect(new Set(Object.values(lv))).toEqual(new Set([9]));
    expect(new Set(Object.values(botLevels(9, "normal", 1)))).toEqual(new Set([10]));
    expect(new Set(Object.values(botLevels(11, "hard", 1)))).toEqual(new Set([11]));
  });

  it("averages a deck with missing levels as 1", () => {
    expect(avgDeckLevel(DEFAULT_DECK, {})).toBe(1);
    expect(avgDeckLevel(DEFAULT_DECK, { knight: 9 })).toBe(2);
    expect(avgDeckLevel([], {})).toBe(1);
  });
});

describe("ensureAutoState", () => {
  const mem = new Map<string, string>();
  const store = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => void mem.set(k, v),
    removeItem: (k: string) => void mem.delete(k),
  };
  beforeEach(() => {
    mem.clear();
    vi.stubGlobal("localStorage", store);
  });
  afterEach(() => vi.unstubAllGlobals());

  it("pins a brand-new profile to the gentlest start so a tutorial payout cannot make it a veteran", () => {
    ensureAutoState(0);
    expect(mem.has(AUTO_KEY)).toBe(true);
    // the tutorial win grants trophies afterwards
    const s = loadAutoState(30);
    expect(s.tier).toBe("practice");
    expect(s.ladderMatches).toBe(0);
    expect(resolveTier("auto", s)).toBe("practice");
    // and a first ladder win stays in the rookie period
    const after = recordAutoResult(s, 3);
    expect(after.tier).toBe("rookie");
    expect(after.ladderMatches).toBe(1);
  });

  it("keeps a veteran (trophies or an older save) at their level", () => {
    ensureAutoState(420);
    expect(loadAutoState(420).tier).toBe("normal");
    mem.clear();
    ensureAutoState(0, true);
    expect(loadAutoState(0).tier).toBe("normal");
    expect(loadAutoState(0).ladderMatches).toBeGreaterThanOrEqual(ROOKIE_MATCHES);
  });

  it("never overwrites an existing record", () => {
    mem.set(AUTO_KEY, JSON.stringify({ v: 1, ladderMatches: 3, tier: "easy", history: [] }));
    ensureAutoState(500, true);
    expect(loadAutoState(500).tier).toBe("easy");
  });
});

describe("the gentlest start: practice until the first trophy win", () => {
  const loss = (crownDiff = -1): MatchSample => ({ crownDiff, outcome: "loss" });

  it("a new player keeps practice through any number of losses and draws", () => {
    let s = freshAutoState(0);
    for (let i = 0; i < 8; i++) {
      s = recordAutoResult(s, i % 3 === 2 ? 0 : -3, i % 3 === 2 ? "draw" : "loss");
      expect(s.tier).toBe("practice");
      expect(resolveTier("auto", s)).toBe("practice");
    }
  });

  it("the first trophy win moves to rookie, and no higher", () => {
    let s = freshAutoState(0);
    s = recordAutoResult(s, -1, "loss");
    s = recordAutoResult(s, 3, "win");
    expect(s.tier).toBe("rookie");
    expect(s.history).toEqual([]);
    expect(resolveTier("auto", s)).toBe("rookie");
    expect(autoStep(freshAutoState(0), s)).toBe("up");
  });

  it("reads the old new-player record (rookie, nothing played) as the gentlest start", () => {
    const old = JSON.stringify({ v: 1, ladderMatches: 0, tier: "rookie", history: [] });
    expect(parseAutoState(old, 0).tier).toBe("practice");
    expect(parseAutoState(old, 30).tier).toBe("practice"); // the tutorial's trophies do not change that
    // Anyone who has played a trophy battle keeps their tier.
    expect(parseAutoState(JSON.stringify({ v: 1, ladderMatches: 1, tier: "rookie", history: [] }), 0).tier).toBe("rookie");
    expect(parseAutoState(JSON.stringify({ v: 1, ladderMatches: 0, tier: "rookie", history: [loss()] }), 0).tier).toBe("rookie");
    expect(parseAutoState(JSON.stringify({ v: 1, ladderMatches: 10, tier: "normal", history: [] }), 0).tier).toBe("normal");
  });
});

describe("asking before a friendlier opponent (the auto option)", () => {
  const loss = (crownDiff = -1): MatchSample => ({ crownDiff, outcome: "loss" });
  const win = (crownDiff = 1): MatchSample => ({ crownDiff, outcome: "win" });
  const at = (tier: AutoState["tier"], history: MatchSample[] = [], ladderMatches = 9): AutoState => ({
    v: 1,
    ladderMatches,
    tier,
    history,
  });

  it("two losses in a row offer one tier gentler, at every tier above practice, and change nothing yet", () => {
    const cases: [AutoState["tier"], AutoState["tier"]][] = [
      ["rookie", "practice"],
      ["easy", "rookie"],
      ["normal", "easy"],
      ["hard", "normal"],
    ];
    for (const [tier, gentler] of cases) {
      const r = recordAutoMatch(at(tier, [loss()]), -1, "loss");
      expect(r.offer, tier).toBe(gentler);
      expect(r.state.tier, tier).toBe(tier);
      expect(r.state.ladderMatches).toBe(10);
      expect(r.state.history.map(sampleOutcome)).toEqual(["loss", "loss"]);
    }
  });

  it("asks in the first matches too, but never below the gentlest", () => {
    expect(recordAutoMatch(at("rookie", [loss()], 2), -2, "loss").offer).toBe("practice");
    expect(recordAutoMatch(at("practice", [loss(), loss()], 2), -3, "loss").offer).toBeNull();
  });

  it("one loss, or losses with a win between, ask nothing", () => {
    expect(recordAutoMatch(at("easy"), -1, "loss").offer).toBeNull();
    expect(recordAutoMatch(at("easy", [loss(), win()]), -1, "loss").offer).toBeNull();
  });

  it("asks instead of the crown window's silent step down", () => {
    // -1, a 0-0 draw, -2: no two losses in a row, but the window adds up to -3.
    const r = recordAutoMatch(at("normal", [loss(), { crownDiff: 0, outcome: "draw" }]), -2, "loss");
    expect(r.offer).toBe("easy");
    expect(r.state.tier).toBe("normal");
  });

  it("steps up as before, with nothing to ask", () => {
    const r = recordAutoMatch(at("easy", [win(), win(), win(), win(), win()]), 1, "win");
    expect(r.offer).toBeNull();
    expect(r.state.tier).toBe("normal");
  });

  it("Yes plays the gentler tier from the next match; Keep it waits for two new losses", () => {
    const r = recordAutoMatch(at("easy", [loss()]), -1, "loss");
    const yes = acceptFriendlier(r.state, r.offer!);
    expect(yes).toEqual({ v: 1, ladderMatches: 10, tier: "rookie", history: [] });
    expect(resolveTier("auto", yes)).toBe("rookie");
    const keep = keepTier(r.state);
    expect(keep).toEqual({ v: 1, ladderMatches: 10, tier: "easy", history: [] });
    expect(recordAutoMatch(keep, -1, "loss").offer).toBeNull(); // one new loss is not two
    expect(recordAutoMatch(recordAutoMatch(keep, -1, "loss").state, -1, "loss").offer).toBe("rookie");
  });

  it("left unanswered, nothing changes and the next loss asks again", () => {
    const first = recordAutoMatch(at("rookie", [loss()], 3), -1, "loss");
    expect(first.offer).toBe("practice");
    const again = recordAutoMatch(first.state, -1, "loss");
    expect(again.offer).toBe("practice");
    expect(again.state.tier).toBe("rookie");
  });
});

describe("level names", () => {
  it("name each level by how it feels: Warm-up, Friendly, Steady, Fair, Tough", () => {
    expect(TIERS.map((t) => DIFF_NAMES[t][0])).toEqual(["Warm-up", "Friendly", "Steady", "Fair", "Tough"]);
    expect(DIFF_NAMES.auto[0]).toBe("Auto");
    const all = Object.values(DIFF_NAMES).flat();
    expect(new Set(all).size).toBe(all.length);
  });

  it("never by age or by 'easy', in either language", () => {
    for (const [en, ar] of Object.values(DIFF_NAMES)) {
      expect(en).not.toMatch(/easy|hard|rookie|beginner|baby|kid|normal/i);
      for (const word of ["سهل", "صعب", "مبتدئ", "عادي", "طفل", "صغير"]) expect(ar).not.toContain(word);
      expect(ar).toMatch(/[؀-ۿ]/);
    }
    for (const k of Object.keys(DIFFICULTIES)) expect(DIFF_AR[k]).toBe(DIFF_NAMES[k][1]);
  });
});
