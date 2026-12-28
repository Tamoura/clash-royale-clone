import { describe, expect, it } from "vitest";
import { blowOf, blowTrauma } from "./impactfx";

describe("melee blows", () => {
  it("heavy hitters shake the screen, light troops never do", () => {
    expect(blowTrauma("pekka")).toBeGreaterThan(blowTrauma("knight"));
    expect(blowTrauma("skeletons")).toBe(0);
    expect(blowTrauma("bats")).toBe(0);
    expect(blowTrauma(null)).toBe(0);
  });

  it("the mini P.E.K.K.A and prince hit nearly as hard as the P.E.K.K.A", () => {
    expect(blowTrauma("mini-pekka")).toBeGreaterThan(0.2);
    expect(blowTrauma("prince")).toBeGreaterThan(0.2);
    expect(blowTrauma("pekka")).toBeGreaterThanOrEqual(blowTrauma("mini-pekka"));
    expect(blowOf("mini-pekka").weight).toBeGreaterThan(blowOf("knight").weight);
  });

  it("each kind of weapon has its own contact shape", () => {
    expect(blowOf("knight", false).kind).toBe("cut");
    expect(blowOf("giant", false).kind).toBe("crush");
    expect(blowOf("prince", false).kind).toBe("pierce");
    expect(blowOf("gargoyles", false).kind).toBe("claw");
    expect(blowOf("wind-up-beetle", false).kind).toBe("bite");
  });

  it("falls back to a light bump for unknown cards", () => {
    expect(blowOf(null).weight).toBe(1);
    expect(blowOf(null).swing).toBe("none");
  });
});
