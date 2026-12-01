import { describe, expect, it } from "vitest";
import { CLAP_SEC, GUST_SEC, LANTERN_FLARE_GAIN, LANTERN_FLARE_SEC, flourishEnvelope } from "./flourish";

describe("the phase flourish", () => {
  it("one swell: rises fast, falls slowly, 0 outside its life, never a pulse", () => {
    for (const total of [LANTERN_FLARE_SEC, GUST_SEC]) {
      const samples: number[] = [];
      for (let i = 0; i <= 100; i++) samples.push(flourishEnvelope(total * (1 - i / 100), total));
      expect(Math.max(...samples)).toBeCloseTo(1, 5);
      const peak = samples.indexOf(Math.max(...samples));
      expect(peak).toBeLessThanOrEqual(20); // the first fifth
      for (let i = 1; i <= peak; i++) expect(samples[i]).toBeGreaterThanOrEqual(samples[i - 1]);
      for (let i = peak + 1; i < samples.length; i++) expect(samples[i]).toBeLessThanOrEqual(samples[i - 1]);
      expect(samples[samples.length - 1]).toBe(0);
    }
    expect(flourishEnvelope(0, 1)).toBe(0);
    expect(flourishEnvelope(-1, 1)).toBe(0);
    expect(flourishEnvelope(1, 0)).toBe(0);
  });

  it("stays small and short: a third brighter at most, under two seconds", () => {
    expect(LANTERN_FLARE_GAIN).toBeGreaterThan(0);
    expect(LANTERN_FLARE_GAIN).toBeLessThanOrEqual(0.3);
    for (const s of [LANTERN_FLARE_SEC, CLAP_SEC, GUST_SEC]) {
      expect(s).toBeGreaterThan(0.5);
      expect(s).toBeLessThan(2);
    }
  });
});
