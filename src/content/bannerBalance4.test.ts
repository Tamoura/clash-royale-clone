/**
 * Four Banners for children (review FB-1, FB-2): see bannerBalance.testkit.ts.
 * Set BANNERS_LOG=1 to print the rates.
 */
import { describe, expect, it } from "vitest";
import { foesFor } from "./bannerFoes";
import {
  FIRST_TRY_MAX,
  FIRST_TRY_MIN,
  FRIENDLY_CHILD,
  SOFTER_MIN,
  STEADY_CHILD,
  childRate,
  collections,
  runDecks,
  softerFoe,
} from "./bannerBalance.testkit";

const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env ?? {};
const pct = (r: number): string => `${Math.round(r * 100)}%`;

describe("Four Banners: no wall and no walkover for a child, on several collections", () => {
  for (const [label, owned] of collections(4, 2)) {
    it(`${label}: a Steady-level child's first try wins, a Friendly-level child's does not always, and its gentler second try wins`, () => {
      const decks = runDecks(owned, 4);
      foesFor(4).forEach((f, i) => {
        const first = childRate(decks[i], f, STEADY_CHILD);
        const easy = childRate(decks[i], f, FRIENDLY_CHILD);
        const softer = childRate(decks[i], softerFoe(4, i), FRIENDLY_CHILD);
        const line = `${label}, banner ${i + 1} against ${f.id} (${f.tier}): Steady child ${pct(first)}, Friendly child ${pct(easy)}, after a loss ${pct(softer)}`;
        if (env.BANNERS_LOG) console.log(line);
        expect(first, line).toBeGreaterThanOrEqual(FIRST_TRY_MIN);
        expect(easy, line).toBeLessThanOrEqual(FIRST_TRY_MAX);
        expect(softer, line).toBeGreaterThanOrEqual(SOFTER_MIN);
      });
    }, 240_000);
  }
});
