/**
 * One balance test per part pair (the work is split across files so the
 * test runner can run them side by side). See adventureBalance.testkit.ts.
 */
import { expect, it } from "vitest";
import { TRAIL, TYPICAL_DECKS, TYPICAL_SKILL } from "./adventure";
import { BANDS, battleRates, pct } from "./adventureBalance.testkit";

const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env ?? {};

/** Check every bot battle of these parts (a Gatekeeper's own rate is checked with the curve). */
export function checkParts(parts: readonly number[]): void {
  for (const b of TRAIL.filter((x) => parts.includes(x.chapter) && x.foe)) {
    it(`${b.id}: winnable, not a wall, not a walkover; harder and gentler versions behave`, () => {
      const r = battleRates(b, TYPICAL_DECKS[b.chapter], TYPICAL_DECKS[0], TYPICAL_SKILL[b.chapter]);
      const line = `${b.id} (part ${b.chapter + 1}, level ${b.foe!.level}): typical ${pct(r.normal)}, harder ${pct(r.hard)}, gentler ${pct(r.gentle)}, starter deck ${pct(r.starter)}`;
      if (env.ADVENTURE_RATES) console.log(`RATES ${line}`);
      if (!b.gate) {
        expect(r.normal, line).toBeGreaterThanOrEqual(BANDS.battle[0]);
        expect(r.normal, line).toBeLessThanOrEqual(BANDS.battle[1]);
      }
      expect(r.hard, line).toBeGreaterThanOrEqual(BANDS.hard);
      expect(r.hard, line).toBeLessThanOrEqual(r.normal + BANDS.hardOver);
      expect(r.gentle, line).toBeGreaterThanOrEqual(Math.max(BANDS.gentleMin, r.normal - BANDS.gentleUnder));
      expect(r.starter, line).toBeGreaterThanOrEqual(BANDS.starter);
    }, 240_000);
  }
}
