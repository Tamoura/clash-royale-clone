// The project ships no Node typings (browser code only), hence the directive.
// @ts-expect-error -- "node:fs" has no type declarations here; Vitest runs in Node.
import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { giftGuide } from "./chests";
import { TABS } from "./frame";

const ROOT = decodeURIComponent(new URL("../../../", import.meta.url).pathname);
const read = (f: string): string => readFileSync(`${ROOT}${f}`, "utf8");

describe("giftGuide: the first-gift pointer (it points at the shelf; the chest slots are gone)", () => {
  it("points at the shelf after a gift was earned while one waits", () => {
    expect(giftGuide("1", null, 1)).toBe(true);
    expect(giftGuide("1", null, 4)).toBe(true);
  });
  it("stays away once the kid has opened a gift there, with no fresh gift, or an empty shelf", () => {
    expect(giftGuide("1", "1", 1)).toBe(false);
    expect(giftGuide(null, null, 1)).toBe(false);
    expect(giftGuide("1", null, 0)).toBe(false);
  });
});

describe("four tabs of our own, and no Shop (S20)", () => {
  it("Cards, Battle, Trail and Me, in that order (the Golden Age mirrors it with dir=rtl)", () => {
    expect(TABS.map(([id]) => id)).toEqual(["cards", "battle", "events", "profile"]);
    expect(TABS.map(([, , en]) => en)).toEqual(["Cards", "Battle", "Trail", "Me"]);
    expect(TABS.map(([, , , ar]) => ar)).toEqual(["البطاقات", "قتال", "الرحلة", "أنا"]);
  });

  it("has no Shop tab or Shop slot anywhere", () => {
    const words = TABS.flatMap(([id, , en, ar]) => [id, en, ar]);
    expect(words).not.toContain("shop");
    expect(words).not.toContain("Shop");
    expect(words).not.toContain("المتجر");
    expect(read("src/app/slots.ts")).not.toMatch(/"shop"/);
    expect(read("src/ui/screens/home.ts")).not.toMatch(/shopTab|Shard workshop|ورشة الشظايا/);
  });

  it("growing a card with gold lives in that card's info only", () => {
    const ui = (readdirSync(`${ROOT}src/ui`, { recursive: true, encoding: "utf8" }) as string[])
      .filter((f) => f.endsWith(".ts") && !f.endsWith(".test.ts") && !f.endsWith(".testkit.ts"))
      .filter((f) => /\bspendGold\(|\bshardGoldPrice\(/.test(read(`src/ui/${f}`)));
    expect(ui.map((f) => f.replace(/\\/g, "/"))).toEqual(["screens/cardInfo.ts"]);
    const info = read("src/ui/screens/cardInfo.ts");
    expect(info).toMatch(/async function craft\(missing: number\)/);
  });
});
