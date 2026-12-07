import { describe, expect, it } from "vitest";
import { levelMultiplier } from "../game/battle";
import { DECK, getCard } from "../game/cards";
import { cardStatLines, cardStatsAtLevel } from "./cardinfo";

// Node runs under the Arabic edition by default (theme.ts fallback), so
// assertions accept either language wherever text is edition-dependent.
describe("card stat lines", () => {
  it("describes a troop with hp and damage", () => {
    const lines = cardStatLines("knight").join(" | ");
    expect(lines).toMatch(/Troop|وحدة/);
    expect(lines).toMatch(/1400|١٬٤٠٠/);
    expect(lines).toMatch(/160|١٦٠/);
  });

  it("describes spells by damage, radius and effects", () => {
    expect(cardStatLines("fireball").join(" ")).toMatch(/570|٥٧٠/);
    // The Golden Age calls a spell a حيلة (a clever device), never a charm.
    expect(cardStatLines("fireball")[0]).toMatch(/^(Spell|حيلة) · /);
    expect(cardStatLines("mirror")[0]).toMatch(/^(Spell|حيلة) · /);
    expect(cardStatLines("freeze").join(" ")).toMatch(/stun|صعق/i);
    expect(cardStatLines("rage").join(" ")).toMatch(/faster|boost|تسريع/i);
  });

  it("mentions special powers", () => {
    // Summon text uses the active edition's name (Skeletons / المشاة).
    expect(cardStatLines("witch").join(" ")).toMatch(/skeleton|المشاة/i);
    expect(cardStatLines("balloon").join(" ")).toMatch(/bursts when it falls|انفجار عند السقوط/);
    expect(cardStatLines("elixir-collector").join(" ")).toMatch(/spark|شرارة/i);
    // The battle resource is Sparks on screen, and the death bomb is a burst.
    for (const id of ["witch", "balloon", "elixir-collector", "tombstone"] as const) {
      expect(cardStatLines(id).join(" ")).not.toMatch(/elixir|إكسير|ميليشيا|death|موت/i);
    }
  });

  it("covers the whole pool with at least two lines each", () => {
    for (const id of DECK) {
      expect(cardStatLines(id).length).toBeGreaterThanOrEqual(2);
    }
  });

  it("explains the card wave 3 mechanics", () => {
    expect(cardStatLines("stone-golem").join(" ")).toMatch(/Splits into 2 Pebble Golems|ينقسم إلى ٢ من حصاة/);
    expect(cardStatLines("tombstone").join(" ")).toMatch(/Releases 4 Skeletons when it falls|يطلق ٤ من المشاة عند سقوطه/);
    expect(cardStatLines("digger").join(" ")).toMatch(/Digs to any spot|يحفر إلى أي مكان/);
    expect(cardStatLines("digger").join(" ")).toMatch(/35% damage to towers|٣٥٪ ضرر للأبراج/);
    const comet = cardStatLines("comet");
    // A no-break space keeps the number and its unit on one line.
    expect(comet[2]).toMatch(/Lands after 1\.8\u00a0s|يسقط بعد ١٫٨\u00a0ث/);
    expect(cardStatLines("knight").join(" ")).not.toMatch(/towers|للأبراج/);
  });

  it("names a summon in the plural once, never 'Skeletonss'", () => {
    expect(cardStatLines("witch").join(" ")).not.toMatch(/Skeletonss/);
  });

  it("shows Golden Age numbers in Arabic-Indic digits, never Latin ones", () => {
    // Node runs the Golden Age edition: every number in the tooltip and card
    // sheet lines must read like the clock and the costs (fmtNum).
    for (const id of DECK) {
      const text = cardStatLines(id).join(" | ");
      expect(text, id).not.toMatch(/[0-9]/);
    }
    expect(cardStatLines("knight")[1]).toBe("١٬٤٠٠ صحة · ١٦٠ ضرر");
    expect(cardStatLines("archers")[0]).toMatch(/×٢/);
  });

  it("calls out piercing shots and recoil", () => {
    expect(cardStatLines("magic-archer").join(" ")).toMatch(/pierc|يخترق/i);
    expect(cardStatLines("firecracker").join(" ")).toMatch(/recoil|kick|ارتداد/i);
  });
});

describe("cardStatsAtLevel", () => {
  it("scales HP by the sim's level multiplier", () => {
    for (const id of ["knight", "giant", "cannon", "archers"] as const) {
      const base = getCard(id);
      if (base.kind === "spell") continue;
      for (const L of [1, 2, 5, 11]) {
        const s = cardStatsAtLevel(id, L);
        expect(s.hp).toBe(base.unit.maxHp * levelMultiplier({ [id]: L }, id));
      }
    }
  });

  it("raises damage and DPS level over level, and keeps rate stats fixed", () => {
    const a = cardStatsAtLevel("knight", 3);
    const b = cardStatsAtLevel("knight", 4);
    expect(b.damage!).toBeGreaterThan(a.damage!);
    expect(b.dps!).toBeCloseTo(b.damage! / b.hitSpeed!, 9);
    expect(b.hitSpeed).toBe(a.hitSpeed);
    expect(b.range).toBe(a.range);
    expect(b.speed).toBe("medium");
    expect(b.targets).toBe("ground");
  });

  it("describes spells by cast damage and radius", () => {
    const s = cardStatsAtLevel("fireball", 2);
    const card = getCard("fireball");
    expect(s.kind).toBe("spell");
    expect(s.hp).toBeNull();
    expect(s.damage).toBe(card.kind === "spell" ? card.damage * 1.1 : NaN);
    expect(s.targets).toBe("area");
  });

  it("reports counts, flyers and building hunters", () => {
    expect(cardStatsAtLevel("archers", 1).count).toBe(2);
    expect(cardStatsAtLevel("giant", 1).targets).toBe("buildings");
    expect(cardStatsAtLevel("musketeer", 1).targets).toBe("air-ground");
    expect(cardStatsAtLevel("elixir-collector", 1).dps).toBeNull();
  });

  it("covers every card without throwing", () => {
    for (const id of DECK) expect(() => cardStatsAtLevel(id, 1)).not.toThrow();
  });
});

describe("a machine she builds is made, never summoned (round 11 review)", () => {
  it("the Toymaker / engineer winds up her beetles: «تصنع», the verb agreeing with المهندسة", () => {
    const line = cardStatLines("toymaker").join(" ");
    expect(line).toMatch(/winds up Wind-up Beetles|تصنع خنفساء آلية/);
    expect(line).not.toMatch(/summons|يستدعي/);
  });

  it("the War Drummer (قارعة الطبول, a woman) still calls her own: the verb agrees with her", () => {
    const line = cardStatLines("witch").join(" ");
    expect(line).toMatch(/summons|تستدعي/);
    expect(line).not.toMatch(/يستدعي/);
  });
});
