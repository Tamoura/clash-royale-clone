/**
 * The two match phases a child must notice: the last minute of regular
 * time and overtime. Pure (no DOM): which phase a battle is in, the words of
 * its banner and the lasting chip under the clock. banner.ts shows the
 * banner, hud.ts draws the chip, and both say only what the sim really does:
 *
 * - last minute: Sparks come twice as fast (three times in the Big Finish
 *   party twist; unless the mode runs one flat rate all match, Triple or
 *   Mega Sparks, or the sandbox);
 * - overtime: Sparks come three times as fast, troop and building hits on
 *   a tower land three times harder (spells keep their usual damage), and
 *   the next tower to fall wins. If none falls, the weakest tower loses.
 */
import type { BattleState } from "../game/battle";
import { BATTLE_DURATION, DOUBLE_ELIXIR_AT, OVERTIME_DURATION, OVERTIME_TOWER_DAMAGE, elixirMultiplier } from "../game/sim";
import { fmtNum, tr } from "./i18n";

export type PhaseKind = "double" | "overtime";

/** Which phase the battle is in (null before the last minute, and once it is over). */
export function matchPhaseOf(state: Pick<BattleState, "time" | "overtime" | "result">): PhaseKind | null {
  if (state.result) return null;
  if (state.overtime) return "overtime";
  return state.time >= DOUBLE_ELIXIR_AT ? "double" : null;
}

/**
 * True when the mode sets one Sparks rate for the whole match (Triple,
 * Mega, the sandbox): the clock's phases then never change how fast
 * Sparks come.
 */
export function flatSparks(state: Pick<BattleState, "elixirRate">): boolean {
  return state.elixirRate > 1;
}

/**
 * The sim's own Sparks rate in a phase (2 in the last minute, 3 in the Big
 * Finish's; 3 in overtime), for a battle with `state`'s rules.
 */
export function phaseSparksRate(kind: PhaseKind, state: Pick<BattleState, "finalMinuteRate"> = {}): number {
  const at = kind === "overtime" ? { overtime: true, time: BATTLE_DURATION } : { overtime: false, time: DOUBLE_ELIXIR_AT };
  return elixirMultiplier({ ...at, finalMinuteRate: state.finalMinuteRate });
}

/** "x2 Sparks" in the edition's own digits ("الشرارات ×٢"). */
function sparksTimes(n: number): string {
  return tr(`x${n} Sparks`, `الشرارات ×${fmtNum(n)}`);
}

/**
 * The phase banner: a headline, then short lines ("\n" splits them, see
 * bannerLines). The overtime lines say every rule that changes.
 */
export function phaseBannerText(kind: PhaseKind, state: Pick<BattleState, "elixirRate" | "finalMinuteRate">): string {
  const flat = flatSparks(state);
  if (kind === "double") {
    if (flat) return tr("Last minute!", "آخر دقيقة!");
    // The Big Finish (S44): the last minute is triple.
    if (phaseSparksRate("double", state) === 3) return tr("Last minute!\nTriple Sparks!", "آخر دقيقة!\nشرارات ثلاثية!");
    return tr("Last minute!\nDouble Sparks!", "آخر دقيقة!\nشرارات مضاعفة!");
  }
  const lines = [
    tr("OVERTIME!", "وقت إضافي!"),
    tr("Next tower to fall wins!", "من يُسقط برجًا يفوز!"),
  ];
  if (!flat) lines.push(sparksTimes(phaseSparksRate("overtime")));
  const hit = OVERTIME_TOWER_DAMAGE;
  lines.push(
    tr(`Troops and buildings hit towers ${hit}x`, `الجنود والمباني تضرب الأبراج ×${fmtNum(hit)}`),
    tr("Spells hit the same as before", "الحيل تضرب كما كانت"),
  );
  return lines.join("\n");
}

/** The lasting chip under the clock: a short headline and, in overtime, the rule that wins it. */
export interface PhaseChip {
  kind: PhaseKind;
  head: string;
  sub: string | null;
}

/**
 * The chip for a phase. Its headline is the Sparks rate the phase brings
 * ("x2 Sparks", "x3 Sparks"); a flat-rate mode (whose rate never changes)
 * names the phase instead.
 */
export function phaseChip(kind: PhaseKind, state: Pick<BattleState, "elixirRate" | "finalMinuteRate">): PhaseChip {
  const flat = flatSparks(state);
  if (kind === "double") {
    return { kind, head: flat ? tr("Last minute", "آخر دقيقة") : sparksTimes(phaseSparksRate("double", state)), sub: null };
  }
  return {
    kind,
    head: flat ? tr("Overtime", "وقت إضافي") : sparksTimes(phaseSparksRate("overtime")),
    sub: tr("Next tower wins!", "أسقط برجًا لتفوز!"),
  };
}

/**
 * True when a finished match ended because its clock ran out (regular time
 * with the crowns apart, or overtime's last second, decided on tower health),
 * not because a tower fell. Its "match over" sound differs from the one for
 * going into overtime (audio/phaseSounds.ts).
 */
export function endedOnClock(state: Pick<BattleState, "time" | "overtime" | "result">): boolean {
  if (!state.result) return false;
  const end = state.overtime ? BATTLE_DURATION + OVERTIME_DURATION : BATTLE_DURATION;
  return state.time >= end - 1e-6;
}
