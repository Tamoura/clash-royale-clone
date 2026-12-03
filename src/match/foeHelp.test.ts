import { describe, expect, it } from "vitest";
import { createBattle, type BattleEvent } from "../game/battle";
import { CARDS, type CardId } from "../game/cards";
import { tick } from "../game/sim";
import { CARD_BLURBS } from "../render/cardBlurbs";
import { WORDS_PER_LINE, longestSentence } from "../ui/wordCount";
import {
  AUTO_GAP_S,
  AUTO_PER_BATTLE,
  BATTLE_HELP_KEY,
  HELP_OK,
  HelpPacer,
  KING_TIP,
  counterFor,
  createKingWatch,
  foeCardWords,
  isNewFoe,
  kingWokeByAccident,
  loadHelpMemory,
  parseHelpMemory,
  saveHelpMemory,
} from "./foeHelp";

const ALL = Object.keys(CARDS) as CardId[];

describe("what the child has met (one device key)", () => {
  it("reads junk as nothing met, and keeps only real card ids, once each", () => {
    expect(parseHelpMemory(null)).toEqual({ met: [], kingTip: false });
    expect(parseHelpMemory("{nope")).toEqual({ met: [], kingTip: false });
    expect(parseHelpMemory('{"met":"giant"}')).toEqual({ met: [], kingTip: false });
    expect(parseHelpMemory('{"met":["giant","giant","not-a-card",3],"kingTip":true}')).toEqual({ met: ["giant"], kingTip: true });
    expect(parseHelpMemory('{"kingTip":"yes"}').kingTip).toBe(false);
  });

  it("saves and loads through the store, and a blocked store never throws", () => {
    const m = new Map<string, string>();
    const store = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
    saveHelpMemory({ met: ["balloon"], kingTip: true }, store);
    expect(m.has(BATTLE_HELP_KEY)).toBe(true);
    expect(loadHelpMemory(store)).toEqual({ met: ["balloon"], kingTip: true });
    const broken = {
      getItem: (): string | null => {
        throw new Error("blocked");
      },
      setItem: (): void => {
        throw new Error("blocked");
      },
    };
    expect(loadHelpMemory(broken)).toEqual({ met: [], kingTip: false });
    expect(() => saveHelpMemory({ met: [], kingTip: false }, broken)).not.toThrow();
  });
});

describe("a new enemy", () => {
  const none = { met: [] as CardId[], kingTip: false };

  it("is a card the child neither owns nor has been shown", () => {
    expect(isNewFoe("balloon", none, ["knight"])).toBe(true);
    expect(isNewFoe("knight", none, ["knight"])).toBe(false);
    expect(isNewFoe("balloon", { met: ["balloon"], kingTip: false }, [])).toBe(false);
    // The Studio champion is the child's own design, never "new".
    expect(isNewFoe("champion", none, [])).toBe(false);
  });
});

describe("Beat it with: a card from the good-vs data, only one the child owns", () => {
  it("names a card that beats the enemy, or one good against it, and never the enemy itself", () => {
    const owned = ["knight", "archers", "mini-pekka", "valkyrie", "fireball", "zap", "musketeer", "cannon"] as CardId[];
    for (const foe of ALL) {
      const c = counterFor(foe, owned);
      if (c === null) continue;
      expect(owned, foe).toContain(c);
      expect(c, foe).not.toBe(foe);
      const listed = (CARD_BLURBS[foe]?.watch ?? []).includes(c) || (CARD_BLURBS[c]?.good ?? []).includes(foe);
      expect(listed, `${foe} -> ${c}`).toBe(true);
    }
  });

  it("the cards listed as beating it come first, then this battle's deck before the rest of the collection", () => {
    // The Giant's own list: the Mini Pekka and the Pekka beat him.
    expect(CARD_BLURBS.giant?.watch).toEqual(["mini-pekka", "pekka"]);
    expect(counterFor("giant", ["pekka", "mini-pekka"])).toBe("mini-pekka");
    expect(counterFor("giant", ["pekka", "mini-pekka"], ["pekka"])).toBe("pekka");
    // Neither owned: a card that lists the Giant as one it is good against.
    const c = counterFor("giant", ["cannon", "knight"]);
    expect(c).toBe("cannon");
    expect(CARD_BLURBS.cannon?.good).toContain("giant");
  });

  it("none owned: no card named (the kind line instead)", () => {
    expect(counterFor("giant", [])).toBeNull();
    expect(counterFor("heal", ["knight"])).toBeNull();
  });

  it("the words: 'New!' only for a new enemy; 'Beat it with:' or a kind line, eight words or fewer", () => {
    const a = foeCardWords(true, "knight");
    expect(a.badge).toEqual(["New!", "جديد!"]);
    expect(a.line[0]).toBe("Beat it with:");
    const b = foeCardWords(false, null);
    expect(b.badge).toBeNull();
    expect(b.line[0]).toBe("Watch what it does, then try a card!");
    for (const line of [...a.line, ...b.line, ...(a.badge ?? []), ...KING_TIP, ...HELP_OK]) {
      expect(longestSentence(line), line).toBeLessThanOrEqual(WORDS_PER_LINE);
    }
    // Never a mocking or scary word.
    for (const line of [a.line[0], b.line[0], KING_TIP[0]]) expect(line).not.toMatch(/\b(fail|lose|wrong|bad|dumb|silly)\b/i);
  });

  it("the Arabic names the enemy, never 'him' or 'her': many Golden Age names are feminine", () => {
    const a = foeCardWords(true, "knight");
    const b = foeCardWords(false, null);
    expect(a.line[1]).toBe("اهزم العدو بهذه:");
    expect(b.line[1]).toBe("راقب ما يفعله العدو، ثم جرّب بطاقة!");
    // No pronoun ending that picks the enemy's gender on the verb (اهزمه / اهزمها).
    for (const line of [a.line[1], b.line[1]]) expect(line).not.toMatch(/اهزمه|اهزمها|تفعله/);
  });
});

describe("how often (so a battle never stutters)", () => {
  it("at most two new enemies a battle, 20 seconds of battle time apart", () => {
    const p = new HelpPacer();
    expect(AUTO_GAP_S).toBe(20);
    expect(AUTO_PER_BATTLE).toBe(2);
    expect(p.canShow("new", 5)).toBe(true);
    p.shown("new", 5);
    expect(p.canShow("new", 5 + AUTO_GAP_S - 0.1)).toBe(false);
    expect(p.canShow("new", 5 + AUTO_GAP_S)).toBe(true);
    p.shown("new", 30);
    expect(p.canShow("new", 200)).toBe(false); // the third never comes
    expect(p.newCount).toBe(2);
  });

  it("the King tip keeps the same gap but is not one of the two", () => {
    const p = new HelpPacer();
    p.shown("new", 10);
    p.shown("new", 40);
    expect(p.canShow("king", 50)).toBe(false);
    expect(p.canShow("king", 60)).toBe(true);
    p.shown("king", 60);
    expect(p.canShow("new", 100)).toBe(false);
    p.reset();
    expect(p.canShow("new", 1)).toBe(true);
  });
});

describe("the enemy King woken by accident", () => {
  it("a wake with both side towers standing is an accident; after a side tower falls it is the plan", () => {
    const w = createKingWatch("player");
    expect(w.foe).toBe("enemy");
    expect(kingWokeByAccident(w, { type: "king-wake", side: "player" })).toBe(false); // my own King
    expect(kingWokeByAccident(w, { type: "king-wake", side: "enemy" })).toBe(true);
    const w2 = createKingWatch("player");
    const fell: BattleEvent = { type: "death", kind: "princess-tower", cardId: null, side: "enemy", x: 3, y: 6 };
    expect(kingWokeByAccident(w2, fell)).toBe(false);
    expect(kingWokeByAccident(w2, { type: "king-wake", side: "enemy" })).toBe(false);
    // The guest of a friend game plays the "enemy" side: their foe is "player".
    expect(createKingWatch("enemy").foe).toBe("player");
  });

  it("in the real battle: a hit on the King wakes him (accident); a side tower's fall wakes him (not)", () => {
    const hit = createBattle();
    const king = hit.entities.find((e) => e.side === "enemy" && e.kind === "king-tower")!;
    king.hp -= 10;
    tick(hit, 1 / 30);
    const w = createKingWatch("player");
    expect(hit.events.some((ev) => kingWokeByAccident(w, ev))).toBe(true);

    const fall = createBattle();
    const side = fall.entities.find((e) => e.side === "enemy" && e.kind === "princess-tower")!;
    side.hp = 0;
    tick(fall, 1 / 30);
    const w2 = createKingWatch("player");
    const evs = fall.events.map((ev) => [ev.type, kingWokeByAccident(w2, ev)] as const);
    expect(evs.some(([t]) => t === "king-wake")).toBe(true);
    expect(evs.some(([, accident]) => accident)).toBe(false);
  });
});
