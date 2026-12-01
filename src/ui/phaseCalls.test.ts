/**
 * The phase calls say only what the sim does: the last minute's Sparks
 * rate, overtime's Sparks rate, its tower-hit multiplier (troops and
 * buildings, never spells) and that the next tower to fall wins.
 */
import { describe, expect, it } from "vitest";
import { createBattle } from "../game/battle";
import { BATTLE_DURATION, DOUBLE_ELIXIR_AT, OVERTIME_DURATION, OVERTIME_TOWER_DAMAGE, SANDBOX_ELIXIR_RATE, elixirMultiplier } from "../game/sim";
import { fmtNum, tr } from "./i18n";
import { endedOnClock, flatSparks, matchPhaseOf, phaseBannerText, phaseChip, phaseSparksRate } from "./phaseCalls";

describe("which phase a battle is in", () => {
  it("none before the last minute, the last minute from 2:00, then overtime, none once decided", () => {
    const b = createBattle();
    expect(matchPhaseOf(b)).toBeNull();
    b.time = DOUBLE_ELIXIR_AT - 0.01;
    expect(matchPhaseOf(b)).toBeNull();
    b.time = DOUBLE_ELIXIR_AT;
    expect(matchPhaseOf(b)).toBe("double");
    b.time = BATTLE_DURATION + 1;
    b.overtime = true;
    expect(matchPhaseOf(b)).toBe("overtime");
    b.result = { winner: "player", playerCrowns: 1, enemyCrowns: 0 };
    expect(matchPhaseOf(b)).toBeNull();
  });

  it("reads the sim's own Sparks rate for each phase", () => {
    expect(phaseSparksRate("double")).toBe(elixirMultiplier({ ...createBattle(), time: DOUBLE_ELIXIR_AT }));
    expect(phaseSparksRate("double")).toBe(2);
    expect(phaseSparksRate("overtime")).toBe(3);
  });
});

describe("the phase banners", () => {
  it("the last minute says Double Sparks, unless the mode's rate never changes", () => {
    const b = createBattle();
    expect(phaseBannerText("double", b)).toBe(tr("Last minute!\nDouble Sparks!", "آخر دقيقة!\nشرارات مضاعفة!"));
    for (const rate of [3, 7, SANDBOX_ELIXIR_RATE]) {
      const flat = createBattle(undefined, undefined, {}, rate);
      expect(flatSparks(flat)).toBe(true);
      expect(phaseBannerText("double", flat)).toBe(tr("Last minute!", "آخر دقيقة!"));
    }
  });

  it("overtime names every rule that changes, and only true ones", () => {
    const lines = phaseBannerText("overtime", createBattle()).split("\n");
    expect(lines[0]).toBe(tr("OVERTIME!", "وقت إضافي!"));
    // The rule that wins comes first.
    expect(lines[1]).toBe(tr("Next tower to fall wins!", "من يُسقط برجًا يفوز!"));
    expect(lines).toContain(tr("x3 Sparks", `الشرارات ×${fmtNum(3)}`));
    // Troop and building hits scale by the sim's own factor; spells do not.
    expect(OVERTIME_TOWER_DAMAGE).toBe(3);
    expect(lines).toContain(
      tr(`Troops and buildings hit towers ${OVERTIME_TOWER_DAMAGE}x`, `الجنود والمباني تضرب الأبراج ×${fmtNum(OVERTIME_TOWER_DAMAGE)}`),
    );
    expect(lines).toContain(tr("Spells hit the same as before", "الحيل تضرب كما كانت"));
    // The old banner's "Troops hit towers 3x!" left buildings out.
    expect(lines.join(" ")).not.toMatch(/Troops hit towers 3x!|الجنود يضربون الأبراج/);
  });

  it("a flat-rate mode's overtime banner keeps the rules but no Sparks line", () => {
    const lines = phaseBannerText("overtime", createBattle(undefined, undefined, {}, 3)).split("\n");
    expect(lines.some((l) => l === tr("x3 Sparks", `الشرارات ×${fmtNum(3)}`))).toBe(false);
    expect(lines[1]).toBe(tr("Next tower to fall wins!", "من يُسقط برجًا يفوز!"));
  });
});

describe("the lasting chip", () => {
  it("reads x2 Sparks in the last minute and x3 Sparks with the rule that wins in overtime", () => {
    const b = createBattle();
    expect(phaseChip("double", b)).toEqual({ kind: "double", head: tr("x2 Sparks", `الشرارات ×${fmtNum(2)}`), sub: null });
    expect(phaseChip("overtime", b)).toEqual({
      kind: "overtime",
      head: tr("x3 Sparks", `الشرارات ×${fmtNum(3)}`),
      sub: tr("Next tower wins!", "أسقط برجًا لتفوز!"),
    });
  });

  it("a flat-rate mode names the phase instead of a rate it never had", () => {
    const flat = createBattle(undefined, undefined, {}, 7);
    expect(phaseChip("double", flat).head).toBe(tr("Last minute", "آخر دقيقة"));
    expect(phaseChip("overtime", flat).head).toBe(tr("Overtime", "وقت إضافي"));
    expect(phaseChip("overtime", flat).sub).toBe(tr("Next tower wins!", "أسقط برجًا لتفوز!"));
  });
});

describe("how a match ended", () => {
  it("on the clock: regular time with the crowns apart, or overtime's last second", () => {
    const b = createBattle();
    expect(endedOnClock(b)).toBe(false);
    b.time = BATTLE_DURATION;
    b.result = { winner: "player", playerCrowns: 1, enemyCrowns: 0 };
    expect(endedOnClock(b)).toBe(true);
    const ot = createBattle();
    ot.overtime = true;
    ot.time = BATTLE_DURATION + OVERTIME_DURATION;
    ot.result = { winner: "draw", playerCrowns: 0, enemyCrowns: 0 };
    expect(endedOnClock(ot)).toBe(true);
  });

  it("not on the clock: a tower fell first (a knockout, or overtime's next tower)", () => {
    const ko = createBattle();
    ko.time = 90;
    ko.result = { winner: "enemy", playerCrowns: 0, enemyCrowns: 3 };
    expect(endedOnClock(ko)).toBe(false);
    const ot = createBattle();
    ot.overtime = true;
    ot.time = BATTLE_DURATION + 20;
    ot.result = { winner: "player", playerCrowns: 1, enemyCrowns: 0 };
    expect(endedOnClock(ot)).toBe(false);
  });
});
