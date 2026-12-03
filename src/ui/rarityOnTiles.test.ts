/**
 * Every card picture carries its rarity gems (S09): the tiles with a
 * picture box add the DOM strip, the others paint it into the canvas, and
 * the battle hand stands a column in each card's corner.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AppCtx } from "../app/ctx";
import { DEFAULT_DECK, getCard, type CardId } from "../game/cards";
import { installFakeDom, type FakeDocument, type FakeElement } from "./fakeDom.testkit";
import { tr as uiTr } from "./i18n";
import { PIP_COUNT } from "./rarityPips";

/** Every app source outside the tests (keys relative to src/ui). */
const sources = import.meta.glob<string>(["../**/*.ts", "!../**/*.test.ts", "!../**/*.testkit.ts"], {
  query: "?raw",
  import: "default",
  eager: true,
});

// Card art needs a real canvas; record what each picture was asked for.
const made = vi.hoisted(() => ({ calls: [] as { id: string; pips: boolean }[] }));
vi.mock("./cardFrame", () => ({
  makeCardCanvas: (id: string, o: { pips?: boolean } = {}) => {
    made.calls.push({ id, pips: !!o.pips });
    return document.createElement("canvas");
  },
}));
vi.mock("../render3d/cardportraits", () => ({ cardPortrait: () => null, kingPortrait: () => null }));

// Loaded before any fake DOM, as the other tile tests do (some screens wire page listeners on load).
const { cardTile } = await import("./screens/collection");

describe("every card picture has its gems", () => {
  it("each place a card picture is made adds the gems, in the DOM or in the canvas", () => {
    const calls: string[] = [];
    for (const [file, src] of Object.entries(sources)) {
      // The makers themselves (common.ts's cardTileCanvas passes its own pips flag on).
      if (/\/(cardFrame|rarityPips|common)\.ts$/.test(file)) continue;
      const lines = src.split("\n");
      lines.forEach((line, i) => {
        if (/^\s*(\*|\/\/|import )/.test(line)) return;
        const call = /\b(makeCardCanvas|cardTileCanvas|cardSilhouette)\(/.exec(line);
        if (!call) return;
        if (/function (cardTileCanvas|cardSilhouette)\b/.test(line)) return;
        // Inside cardSilhouette (spells' dimmed art): its tile adds the gems.
        if (file.endsWith("/collection.ts") && /const c = cardTileCanvas\(id\);/.test(line)) return;
        // The battle help card's 32 px "Beat it with" chip: too small to count gems, like
        // the hand's Next card (the enemy's own picture on that card has them; foeCard.test.ts).
        if (file.endsWith("/foeCard.ts") && /makeCardCanvas\(o\.counter, /.test(line)) return;
        calls.push(`${file}:${i + 1}`);
        const painted = /pips: true|cardTileCanvas\([^)]*, true\)/.test(line);
        const near = lines.slice(i, i + 4).join("\n");
        const dom = /rarityPips\(/.test(near);
        // A deck builder's ghost spot is an empty slot standing for a card not found yet.
        const ghost = /cardSilhouette\(ghost\)/.test(line);
        expect(painted || dom || ghost, `${file}:${i + 1}: ${line.trim()}`).toBe(true);
      });
    }
    // The scan saw the tiles it guards (collection, deck builder, card info, chest, battle hand...).
    expect(calls.length).toBeGreaterThanOrEqual(15);
    for (const f of ["collection.ts", "deckPicker.ts", "draft.ts", "cardInfo.ts", "chestReveal.ts", "pass.ts", "deckSwap.ts", "chests.ts", "challenges.ts", "newCards.ts", "rewards.ts", "foeCard.ts"]) {
      expect(calls.some((c) => c.includes(`/${f}:`)), f).toBe(true);
    }
  });
});

describe("the collection tile", () => {
  let doc: FakeDocument;
  beforeEach(() => {
    doc = installFakeDom();
  });
  afterEach(() => vi.unstubAllGlobals());

  function ctxWith(owned: CardId[]): AppCtx {
    return {
      tr: uiTr,
      meta: { profile: { owned, shards: {}, gold: 0, trophies: 0, levels: {} }, cardLevels: {}, playerDeck: DEFAULT_DECK.slice() },
    } as unknown as AppCtx;
  }

  it("found or not, shows its gems in the picture box, after the art", () => {
    const ctx = ctxWith(["knight", "princess"]);
    for (const id of ["knight", "princess", "pekka", "digger"] as CardId[]) {
      const tile = cardTile(ctx, id, () => {}) as unknown as FakeElement;
      const art = tile.querySelector(".v2-tile-art")!;
      const pips = art.querySelector(".rarity-pips")!;
      expect(pips, id).not.toBeNull();
      expect(pips.dataset.pips, id).toBe(String(PIP_COUNT[getCard(id).rarity]));
      expect(pips.className, id).toContain(`rarity-pips--${getCard(id).rarity}`);
      // Never in the name ribbon or the level row.
      expect(tile.querySelector(".v2-tile-name")!.querySelector(".rarity-pips")).toBeNull();
      doc.body.appendChild(tile);
    }
  });
});

describe("the battle hand", () => {
  let doc: FakeDocument;
  beforeEach(() => {
    vi.resetModules();
    doc = installFakeDom();
    vi.stubGlobal("addEventListener", () => {});
    vi.stubGlobal("removeEventListener", () => {});
  });
  afterEach(() => vi.unstubAllGlobals());

  it("every card in the hand has a column of gems for its rarity, and a new card brings its own", async () => {
    const { Hud } = await import("../render3d/hud");
    const { createBattle } = await import("../game/battle");
    const deck: CardId[] = ["knight", "wizard", "witch", "princess", "archers", "giant", "pekka", "digger"];
    const b = createBattle(deck, deck, {}, 1, {}, {});
    const top = doc.createElement("div");
    const bottom = doc.createElement("div");
    const overlay = doc.createElement("div");
    doc.body.append(top, bottom, overlay);
    const hud = new Hud(top as never, bottom as never, overlay as never, { onSelectCard: () => {}, onDeployAt: () => {}, onRestart: () => {} });
    hud.update(b, "player");
    const check = (): void => {
      const cards = doc.querySelectorAll("button.card") as unknown as FakeElement[];
      expect(cards.length).toBe(4);
      for (const btn of cards) {
        const id = btn.dataset.card as CardId;
        const pips = btn.querySelectorAll(".rarity-pips");
        expect(pips, id).toHaveLength(1);
        expect(pips[0].className, id).toContain("rarity-pips--column");
        expect(pips[0].dataset.pips, id).toBe(String(PIP_COUNT[getCard(id).rarity]));
        // Above the charge veil, so a card you can't afford yet still shows them.
        const kids = btn.children;
        expect(kids.indexOf(pips[0]), id).toBeGreaterThan(kids.indexOf(btn.querySelector(".elixir-veil")!));
      }
    };
    check();
    // Play the first card: the next one is dealt into its slot with its own gems.
    const first = b.player.hand.cards[0];
    const { playCard } = await import("../game/hand");
    b.player.hand = playCard(b.player.hand, first);
    hud.update(b, "player");
    check();
    expect((doc.querySelectorAll("button.card") as unknown as FakeElement[]).map((c) => c.dataset.card)).not.toContain(first);
  });
});
