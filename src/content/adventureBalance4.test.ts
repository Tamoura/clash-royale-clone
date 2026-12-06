/**
 * The gentlest try (S38, review ADV-1): a young child who plays about like
 * the Friendly computer and never got better along the trail still gets
 * through every battle once its gentler try has taken its second step
 * (four misses), on seeds never used for tuning. Set ADVENTURE_RATES=1 to
 * print the rates.
 */
import { describe, expect, it } from "vitest";
import { TRAIL, TYPICAL_DECKS } from "./adventure";
import { FRESH_SEEDS, FRIENDLY_CHILD, GENTLEST_MIN, pct, winRate } from "./adventureBalance.testkit";

const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env ?? {};

describe("the gentlest try is never a wall for a Friendly-level child", () => {
  for (const b of TRAIL.filter((x) => x.foe)) {
    it(`${b.id}: won at least ${pct(GENTLEST_MIN)} of the time on its gentlest try`, () => {
      const r = winRate(b, "gentle", TYPICAL_DECKS[b.chapter], FRIENDLY_CHILD, 20, FRESH_SEEDS, 2);
      if (env.ADVENTURE_RATES) console.log(`GENTLEST ${b.id}: Friendly child ${pct(r)}`);
      expect(r, `${b.id}: ${pct(r)}`).toBeGreaterThanOrEqual(GENTLEST_MIN);
    }, 120_000);
  }
});
