import { describe, expect, it } from "vitest";

describe("no two things share the Golden Age's «الصقّار» (round 11 review)", () => {
  it("the Kite Flyer card is the falconer; Gatekeeper Rami is the keeper of falcons", async () => {
    const { cardNameIn } = await import("../render/cardNames");
    const { GATEKEEPERS } = await import("./adventure");
    expect(cardNameIn("kite-flyer", true)).toBe("الصقّار");
    const rami = GATEKEEPERS.find((g) => g.id === "gk5")!;
    expect(rami.title[1]).toBe("راعي الصقور");
    for (const g of GATEKEEPERS) expect(g.title[1], g.id).not.toBe(cardNameIn("kite-flyer", true));
  });
});
