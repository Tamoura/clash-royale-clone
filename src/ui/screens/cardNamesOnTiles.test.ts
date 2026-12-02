/**
 * A name under every card tile (Cards tab, collection, deck picker, draft,
 * the chest's "You got" summary), and card info told in pictures.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
// The project ships no Node typings (browser code only); Vitest runs in Node.
// @ts-expect-error -- "node:fs" has no type declarations here.
import { readFileSync } from "node:fs";
import type { AppCtx } from "../../app/ctx";
import { DECK, DEFAULT_DECK, getCard, type CardId } from "../../game/cards";
import { cardStatLines, cardStatsAtLevel } from "../../render/cardinfo";
import { CLASSIC_NAME, cardDisplayName, cardNameIn } from "../../render/cardNames";
import { installFakeDom, type FakeDocument, type FakeElement } from "../fakeDom.testkit";
import { countAr, fmtNum, measureAr, tr as uiTr } from "../i18n";
import { cardRefRow } from "../cardRefs";
import { SPEED_STEP, STAT_STEPS, averageCost, deckPace, statKeysFor, statStep } from "./cardStats";
import { nameFitChars, tileName } from "./common";

// Card art needs a real canvas.
vi.mock("../cardFrame", () => ({ makeCardCanvas: () => document.createElement("canvas") }));
vi.mock("../../render3d/cardportraits", () => ({ cardPortrait: () => null }));

const { cardTile } = await import("./collection");
const { cardInfoTraits, statCells, unlockArena } = await import("./cardInfo");

describe("name ribbons", () => {
  it("fit the widest line of a two-line name, never breaking a word", () => {
    expect(nameFitChars("Knight")).toBe(6);
    expect(nameFitChars("Steel Guard")).toBe(5);
    expect(nameFitChars("Little Steel Guard")).toBe(11);
    expect(nameFitChars("Lightning Wizard")).toBe(9);
    expect(nameFitChars("أمير المماليك")).toBe(8);
    expect(nameFitChars("  ")).toBe(1);
  });

  it("every card name in both editions fits in two lines of at most 14 letters", () => {
    for (const id of DECK) {
      for (const arabic of [false, true]) {
        expect(nameFitChars(cardNameIn(id, arabic)), `${id} ${cardNameIn(id, arabic)}`).toBeLessThanOrEqual(14);
      }
    }
    // The longest Classic name is one of the renamed cards.
    expect(Object.values(CLASSIC_NAME)).toContain("Little Steel Guard");
  });

  describe("on the page", () => {
    let doc: FakeDocument;
    beforeEach(() => {
      doc = installFakeDom();
    });
    afterEach(() => vi.unstubAllGlobals());

    it("tileName shows the edition's name and how wide it must fit", () => {
      const el = tileName("mini-pekka") as unknown as FakeElement;
      expect(el.className).toBe("v2-tile-name");
      expect(el.textContent).toBe(cardDisplayName("mini-pekka"));
      expect(el.style["--fit-ch"]).toBe(String(nameFitChars(cardDisplayName("mini-pekka"))));
      expect(el.dir).toBe("auto");
    });

    function ctxWith(owned: CardId[], trophies = 0): AppCtx {
      return {
        tr: uiTr,
        meta: {
          profile: { owned, shards: {}, gold: 0, trophies, levels: {} },
          cardLevels: {},
          playerDeck: DEFAULT_DECK.slice(),
        },
      } as unknown as AppCtx;
    }

    it("collection tiles name their card, found or not", () => {
      const ctx = ctxWith(["knight"]);
      for (const id of ["knight", "pekka"] as CardId[]) {
        const tile = cardTile(ctx, id, () => {}) as unknown as FakeElement;
        const name = tile.querySelector(".v2-tile-name");
        expect(name?.textContent, id).toBe(cardDisplayName(id));
        doc.body.appendChild(tile);
      }
    });

    it("a locked tile shows a padlock and the trophies that open it on the art, above the name", () => {
      const ctx = ctxWith(["knight"]);
      const tile = cardTile(ctx, "pekka", () => {}) as unknown as FakeElement;
      const art = tile.querySelector(".v2-tile-art")!;
      const lock = art.querySelector(".v2-tile-lock");
      expect(lock).not.toBeNull();
      expect(lock!.innerHTML).toContain("ui-icon");
      expect(lock!.textContent).toMatch(/[0-9٠-٩]/);
      // The name comes after the art, never under the lock.
      expect(tile.children.indexOf(tile.querySelector(".v2-tile-name")!)).toBeGreaterThan(tile.children.indexOf(art));
      expect(tile.getAttribute("aria-label")).toContain(cardDisplayName("pekka"));
    });

    it("a locked tile's goal counts its trophies the Golden Age way (the noun agrees with the number)", () => {
      const ctx = ctxWith(["knight"]);
      const tile = cardTile(ctx, "pekka", () => {}) as unknown as FakeElement;
      const { trophies } = unlockArena("pekka");
      const goal = uiTr(`Unlocks at ${trophies} trophies.`, `تُفتح عند ${countAr(trophies, "trophy")}.`);
      expect(tile.getAttribute("aria-label")).toContain(goal);
    });
  });
});

describe("card info in pictures", () => {
  it("bars run from 1 to 5 against cards of the same kind", () => {
    for (const id of DECK) {
      for (const key of statKeysFor(id)) {
        const step = statStep(id, key)!;
        expect(step, `${id} ${key}`).toBeGreaterThanOrEqual(1);
        expect(step, `${id} ${key}`).toBeLessThanOrEqual(STAT_STEPS);
      }
    }
    // Close-up fighters share the lowest range step; the longest shot gets the top one.
    expect(statStep("knight", "range")).toBe(1);
    const troops = DECK.filter((id) => getCard(id).kind === "troop" && id !== "champion");
    const longest = troops.reduce((a, b) => ((cardStatsAtLevel(a, 1).range ?? 0) >= (cardStatsAtLevel(b, 1).range ?? 0) ? a : b));
    expect(statStep(longest, "range")).toBe(STAT_STEPS);
    const toughest = troops.reduce((a, b) => ((cardStatsAtLevel(a, 1).hp ?? 0) >= (cardStatsAtLevel(b, 1).hp ?? 0) ? a : b));
    expect(statStep(toughest, "hp")).toBe(STAT_STEPS);
  });

  it("never says a fact twice: who a card hits is in its Hits row, not again in the traits", () => {
    for (const id of DECK) {
      const traits = cardInfoTraits(cardStatLines(id)).join(" · ");
      expect(traits, id).not.toMatch(/hits air|targets buildings|يضرب الجو|يستهدف المباني/i);
      expect(traits, id).not.toMatch(/speed|range|سرعة|مدى/i);
    }
    // The tooltip itself still says it (battle bubble), and other traits stay.
    expect(cardStatLines("musketeer").join(" ")).toMatch(/hits air|يضرب الجو/);
    expect(cardInfoTraits(cardStatLines("baby-dragon")).join(" ")).toMatch(/flies|يطير/);
  });

  it("the speed bar follows its word: slow below medium below fast, on every troop", () => {
    // Counting the cards below put slow (Giant) and medium (Knight) both on 1.
    expect(SPEED_STEP.slow).toBeLessThan(SPEED_STEP.medium);
    expect(SPEED_STEP.medium).toBeLessThan(SPEED_STEP.fast);
    expect(SPEED_STEP.fast).toBe(STAT_STEPS);
    expect(statStep("giant", "speed")).toBeLessThan(statStep("knight", "speed")!);
    for (const id of DECK) {
      const sp = cardStatsAtLevel(id, 1).speed;
      if (sp) expect(statStep(id, "speed"), id).toBe(SPEED_STEP[sp]);
    }
  });

  it("a spell shows damage and area, a troop health, damage, speed and range", () => {
    expect(statKeysFor("fireball")).toEqual(["damage", "range"]);
    expect(statKeysFor("knight")).toEqual(["hp", "damage", "speed", "range"]);
    expect(statKeysFor("cannon")).not.toContain("speed");
  });

  it("each cell keeps the exact number, and what the next level adds", () => {
    const now = cardStatsAtLevel("knight", 3);
    const next = cardStatsAtLevel("knight", 4);
    const en = (a: string): string => a;
    const cells = statCells("knight", now, next, en);
    const hp = cells.find((c) => c.key === "hp")!;
    expect(hp.label).toBe("Health");
    expect(hp.value).toBe(fmtNum(Math.round(now.hp!)));
    expect(hp.up).toMatch(/^\+/);
    const dmg = cells.find((c) => c.key === "damage")!;
    expect(dmg.value).toMatch(/every/);
    expect(cells.find((c) => c.key === "range")!.value).toBe("Close up");
    // At max level (no next) nothing is added.
    expect(statCells("knight", now, null, en).every((c) => c.up === null)).toBe(true);
  });

  it("in Arabic, tiles and seconds agree with their number and seconds are written in full", () => {
    const ar = (_en: string, a: string): string => a;
    let fractions = 0;
    let twos = 0;
    for (const id of DECK) {
      const st = cardStatsAtLevel(id, 1);
      for (const c of statCells(id, st, null, ar)) {
        if (c.key === "range" && st.range !== null && c.value !== "قريب") {
          expect(c.value, id).toBe(measureAr(st.range, "tile"));
          if (!Number.isInteger(st.range)) fractions++;
          if (st.range === 2) twos++;
        }
        if (c.key === "damage" && st.hitSpeed !== null) {
          expect(c.value, id).toContain(`كل ${measureAr(st.hitSpeed, "second", "acc")}`);
          expect(c.value, id).not.toMatch(/\sث$/);
          // The Arabic comma after the damage: a middle dot beside a number reads as the dot-like zero.
          expect(c.value, id).toMatch(/^[\u0660-\u0669\u066C]+، كل /);
          expect(c.value, id).not.toContain("·");
        }
      }
    }
    // The cases the old words got wrong are really there: "٢ مربعات", "٢٫٥ مربعات".
    expect(fractions).toBeGreaterThan(0);
    expect(twos).toBeGreaterThan(0);
  });

  describe("Good vs and Watch out", () => {
    beforeEach(() => {
      installFakeDom();
    });
    afterEach(() => vi.unstubAllGlobals());

    it("are small card pictures with names, each a button that opens that card", () => {
      const opened: CardId[] = [];
      const row = cardRefRow({
        label: "Good vs",
        ids: ["knight", "giant"],
        cls: "v2-ci-refs is-good",
        canvas: () => document.createElement("canvas"),
        onTap: (id) => opened.push(id),
        tapLabel: (n) => `${n}: open card`,
      }) as unknown as FakeElement;
      const minis = row.querySelectorAll(".cb-mini");
      expect(minis.map((m) => m.tagName)).toEqual(["BUTTON", "BUTTON"]);
      expect(minis[1].textContent).toBe(cardDisplayName("giant"));
      expect(minis[1].getAttribute("aria-label")).toBe(`${cardDisplayName("giant")}: open card`);
      minis[1].click();
      expect(opened).toEqual(["giant"]);
      expect(row.querySelector(".cb-label")?.textContent).toBe("Good vs");
    });

    it("are built in one place, card info, and never in the battle's card tips", () => {
      // The battle's card info is a small box (name, cost, one line): the rows left it.
      const hudSrc = readFileSync(new URL("../../render3d/hud.ts", import.meta.url), "utf8") as string;
      expect(hudSrc).not.toMatch(/cardRefRow|cardBlurb\(/);
      // No second copy of the row's parts.
      expect(hudSrc).not.toMatch(/className = "cb-mini"|className = "cb-label"/);
      const infoSrc = readFileSync(new URL("./cardInfo.ts", import.meta.url), "utf8") as string;
      expect(infoSrc).toMatch(/cardRefRow\(/);
    });

    it("show nothing for an empty list", () => {
      expect(cardRefRow({ label: "x", ids: [], cls: "", canvas: () => document.createElement("canvas") })).toBeNull();
    });
  });
});

describe("the deck's pace", () => {
  it("is fast up to 3.0 Sparks, medium up to 4.0, slow above", () => {
    expect(deckPace(2.6)).toBe("fast");
    expect(deckPace(3.0)).toBe("fast");
    expect(deckPace(3.04)).toBe("fast"); // shows as 3.0
    expect(deckPace(3.1)).toBe("medium");
    expect(deckPace(4.0)).toBe("medium");
    expect(deckPace(4.1)).toBe("slow");
  });

  it("reads the deck's average cost", () => {
    expect(averageCost([])).toBe(0);
    expect(averageCost(["knight", "giant"])).toBe((getCard("knight").cost + getCard("giant").cost) / 2);
    expect(["fast", "medium", "slow"]).toContain(deckPace(averageCost(DEFAULT_DECK)));
  });
});
