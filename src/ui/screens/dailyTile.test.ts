/**
 * The Daily battle tile shows no clock and keeps no ticking timer: a menu
 * never counts down at a child (idea S34's Daily tile part).
 */
// @ts-expect-error -- "node:fs" has no type declarations here; Vitest runs in Node.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { longestSentence } from "../wordCount";
import { DAILY_BATTLE_GOLD } from "../../meta/economy";
import { fmtNum } from "../i18n";
import { dailyTileSub } from "./dailyTile";

const en = (e: string): string => e;
const ar = (_e: string, a: string): string => a;
const read = (f: string): string => readFileSync(new URL(f, import.meta.url), "utf8") as string;

/** A clock or a time left: "3:51:20", "٣:٠٣:٥٦", "Ends in", "New in", "تنتهي بعد", "بعد". */
const CLOCK = /[\d٠-٩]\s*:\s*[\d٠-٩]|Ends in|New in|تنتهي|بعد/;

describe("Daily battle tile", () => {
  it("says what it gives, with no clock, in both editions", () => {
    // The number goes through fmtNum (the edition's digits).
    expect(dailyTileSub(en, false)).toMatch(/^Today's battle: \+\S+ gold$/);
    expect(dailyTileSub(ar, false)).toMatch(/^معركة اليوم: \+\S+ ذهب$/);
    for (const tr of [en, ar]) for (const done of [false, true]) expect(dailyTileSub(tr, done)).not.toMatch(CLOCK);
  });

  it("names the gold the Daily battle really pays", () => {
    expect(dailyTileSub(en, false)).toBe(`Today's battle: +${fmtNum(DAILY_BATTLE_GOLD)} gold`);
    // The payout and the tile read the same number (no literal 100 left behind).
    const rewards = read("../../match/rewards.ts");
    expect(rewards).toContain("gold: meta.profile.gold + DAILY_BATTLE_GOLD");
    expect(rewards).not.toMatch(/gold \+ 100\b/);
  });

  it("once played, says a new one comes tomorrow", () => {
    expect(dailyTileSub(en, true)).toBe("Done today. A new one tomorrow!");
    expect(dailyTileSub(ar, true)).toBe("أُنجزت اليوم. الجديدة غدًا!");
  });

  it("keeps each sentence short", () => {
    for (const tr of [en, ar]) for (const done of [false, true]) expect(longestSentence(dailyTileSub(tr, done))).toBeLessThanOrEqual(8);
  });

  it("the Events tab sets the line once and keeps no ticking timer", () => {
    const home = read("./home.ts");
    expect(home).toContain("dailyTileSub(tr, done)");
    expect(home).not.toMatch(/setInterval|msUntilDailyReset/);
  });
});
