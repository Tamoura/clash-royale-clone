/**
 * A deck the child chose (S38, review ADV-3): with no card that hits
 * flyers, every battle but a flyer battle is still winnable on its gentlest
 * try; a flyer battle says "Bring cards that hit flyers" with Change deck
 * instead (content/adventure.ts needsAirHitters, ui/screens/adventure.ts).
 * Seeds never used for tuning. Set ADVENTURE_RATES=1 to print the rates.
 */
import { describe, expect, it } from "vitest";
import { TRAIL, TYPICAL_SKILL, flyerBattle, needsAirHitters } from "./adventure";
import { FRESH_SEEDS, GENTLEST_MIN, GROUND_DECK, pct, winRate } from "./adventureBalance.testkit";

const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env ?? {};

describe("a ground-only deck on the trail", () => {
  for (const b of TRAIL.filter((x) => x.foe)) {
    if (flyerBattle(b)) {
      it(`${b.id}: a flyer battle, so the trail tells this deck to bring cards that hit flyers`, () => {
        expect(needsAirHitters(b, GROUND_DECK)).toBe(true);
      });
      continue;
    }
    it(`${b.id}: won at least ${pct(GENTLEST_MIN)} of the time on its gentlest try`, () => {
      const r = winRate(b, "gentle", GROUND_DECK, TYPICAL_SKILL[b.chapter], 20, FRESH_SEEDS, 2);
      if (env.ADVENTURE_RATES) console.log(`GROUND ${b.id}: ${pct(r)}`);
      expect(r, `${b.id}: ${pct(r)}`).toBeGreaterThanOrEqual(GENTLEST_MIN);
    }, 120_000);
  }
});
