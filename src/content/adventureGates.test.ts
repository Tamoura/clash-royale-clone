/**
 * The Gatekeepers' curve (S38): a typical child (the game's own bot at a
 * typical level for that part, with a typical deck for it) beats each
 * Gatekeeper often, but a little less often at each gate, and the last one
 * is never a walkover. Set ADVENTURE_RATES=1 to print the rates.
 */
import { describe, expect, it } from "vitest";
import { TRAIL, TYPICAL_DECKS, TYPICAL_SKILL } from "./adventure";
import { BANDS, SEEDS, pct, winRate } from "./adventureBalance.testkit";

const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env ?? {};

describe("the Gatekeepers' curve rises gently", () => {
  it("each Gatekeeper is winnable and no walkover, a little harder than the one before, the last no walkover", () => {
    const gates = TRAIL.filter((b) => b.gate);
    expect(gates).toHaveLength(6);
    const rates = gates.map((b) => winRate(b, "normal", TYPICAL_DECKS[b.chapter], TYPICAL_SKILL[b.chapter], SEEDS.gate));
    const curve = gates.map((b, i) => `${b.gate} ${pct(rates[i])}`).join(", ");
    if (env.ADVENTURE_RATES) console.log(`GATES ${curve}`);
    rates.forEach((r, i) => {
      expect(r, curve).toBeGreaterThanOrEqual(BANDS.gate[0]);
      expect(r, curve).toBeLessThanOrEqual(BANDS.gate[1]);
      if (i > 0) expect(r, `${gates[i].gate} after ${gates[i - 1].gate}: ${curve}`).toBeLessThanOrEqual(rates[i - 1] + BANDS.gateRise);
    });
    expect(rates[0] - rates[rates.length - 1], curve).toBeGreaterThanOrEqual(BANDS.gateFall);
    expect(rates[rates.length - 1], curve).toBeLessThanOrEqual(BANDS.lastGate);
  }, 300_000);
});
