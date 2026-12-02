import { describe, expect, it } from "vitest";
import {
  NICK_ADJECTIVES,
  NICK_ANIMALS,
  NICK_COUNT,
  NICK_NUMBERS,
  NO_NICK,
  isNickId,
  nickId,
  nickParts,
  randomNickId,
} from "./nicknames";
import { nicknameIn, nicknameShortIn } from "../ui/nickname";

/** Arabic as often typed: no harakat, shadda or tatweel, and bare alefs (as in src/app/oldNames.test.ts). */
const plain = (t: string): string => t.replace(/[ً-ْٰـ]/g, "").replace(/[آأإٱ]/g, "ا");

describe("friend-game nickname lists", () => {
  it("are fixed in size: 16 adjectives, 16 animals and 1..99 (the id layout is part of the wire format)", () => {
    expect(NICK_ADJECTIVES).toHaveLength(16);
    expect(NICK_ANIMALS).toHaveLength(16);
    expect(NICK_NUMBERS).toBe(99);
    expect(NICK_COUNT).toBe(16 * 16 * 99);
  });

  it("pair each English word with an Arabic one, with no repeats", () => {
    for (const list of [NICK_ADJECTIVES, NICK_ANIMALS]) {
      const en = list.map(([e]) => e);
      const ar = list.map(([, a]) => plain(a));
      expect(new Set(en).size).toBe(list.length);
      expect(new Set(ar).size).toBe(list.length);
      for (const [e, a] of list) {
        expect(e).toMatch(/^[A-Z][a-z]+$/);
        expect(a).toMatch(/^[ء-يّ]+$/);
      }
    }
  });

  it("leave out animals used as insults or bad omens", () => {
    // From the card and the child-safety check (mule, donkey, goat, owl, dog,
    // pig), plus others Arabic uses as insults or omens.
    const NOT_AR = ["بغل", "حمار", "تيس", "بومة", "بوم", "كلب", "خنزير", "غراب", "قرد", "ثعلب", "ببغاء", "طاووس", "خروف", "بقرة", "ثور", "حرباء", "ضبع", "فار", "جرذ", "دجاجة"];
    const NOT_EN = /mule|donkey|goat|owl|dog|pig|crow|monkey|fox|parrot|peacock|sheep|cow|bull|rat|mouse|hyena|chicken/i;
    for (const [en, ar] of [...NICK_ANIMALS, ...NICK_ADJECTIVES]) {
      expect(en).not.toMatch(NOT_EN);
      for (const bad of NOT_AR) expect(plain(ar), bad).not.toBe(bad);
    }
  });
});

describe("nickname ids", () => {
  it("round-trip through their parts, first to last", () => {
    for (const id of [0, 1, 98, 99, 1234, NICK_COUNT - 1]) {
      const parts = nickParts(id)!;
      expect(nickId(parts)).toBe(id);
      expect(parts.number).toBeGreaterThanOrEqual(1);
      expect(parts.number).toBeLessThanOrEqual(NICK_NUMBERS);
    }
    expect(nickParts(0)).toEqual({ adjective: 0, animal: 0, number: 1 });
    expect(nickParts(NICK_COUNT - 1)).toEqual({ adjective: 15, animal: 15, number: 99 });
  });

  it("only whole numbers in range are nicknames", () => {
    for (const bad of [NO_NICK, NICK_COUNT, 1.5, NaN, Infinity, "3", null, undefined]) {
      expect(isNickId(bad), String(bad)).toBe(false);
      if (typeof bad === "number") expect(nickParts(bad)).toBeNull();
    }
  });

  it("pick at random in range, never the one to avoid", () => {
    const rolls = [0, 0.25, 0.5, 0.999999];
    for (const r of rolls) expect(isNickId(randomNickId(() => r))).toBe(true);
    expect(randomNickId(() => 0.999999999)).toBe(NICK_COUNT - 1);
    for (const avoid of [0, 500, NICK_COUNT - 1]) {
      const same = (avoid + 0.5) / NICK_COUNT;
      for (const second of [0, 0.3, 0.999999]) {
        let n = 0;
        const id = randomNickId(() => (n++ === 0 ? same : second), avoid);
        expect(id).not.toBe(avoid);
        expect(isNickId(id)).toBe(true);
      }
    }
  });
});

describe("nickname words, per edition", () => {
  it("reads 'Brave Lion 12' in Classic and 'أسد شجاع ١٢' in the Golden Age", () => {
    const id = nickId({ adjective: 0, animal: 0, number: 12 });
    expect(nicknameIn(id, false)).toBe("Brave Lion 12");
    expect(nicknameIn(id, true)).toBe("أسد شجاع ١٢");
  });

  it("uses Arabic-Indic digits and only Arabic words in the Golden Age, Latin in Classic", () => {
    for (let id = 0; id < NICK_COUNT; id += 97) {
      const ar = nicknameIn(id, true)!;
      const en = nicknameIn(id, false)!;
      expect(ar).not.toMatch(/[0-9A-Za-z]/);
      expect(ar).toMatch(/[٠-٩]$/);
      expect(en).toMatch(/^[A-Z][a-z]+ [A-Z][a-z]+ [0-9]{1,2}$/);
    }
  });

  it("has no words for something that is not a nickname", () => {
    expect(nicknameIn(NO_NICK, false)).toBeNull();
    expect(nicknameIn(NICK_COUNT, true)).toBeNull();
    expect(nicknameShortIn(NO_NICK, false)).toBeNull();
  });

  it("has a short form for a small phone's scoreboard: the animal and the number", () => {
    const id = nickId({ adjective: 0, animal: 0, number: 12 });
    expect(nicknameShortIn(id, false)).toBe("Lion 12");
    expect(nicknameShortIn(id, true)).toBe("أسد ١٢");
    for (let id2 = 0; id2 < NICK_COUNT; id2 += 97) {
      for (const ar of [false, true]) {
        const full = nicknameIn(id2, ar)!.split(" ");
        const short = nicknameShortIn(id2, ar)!.split(" ");
        // The animal and the number from the full nickname; only the adjective goes.
        expect(short).toHaveLength(2);
        expect(short[1]).toBe(full[2]);
        expect(full).toContain(short[0]);
      }
    }
  });
});
