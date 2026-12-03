/**
 * Rarity you can read without colour (S09): 1-4 gems on every card, rare
 * and legendary far apart in colour (also for colour-blind eyes), frames
 * of our own that never turn, and words that say "special", never
 * "stronger".
 */
import { afterEach, describe, expect, it, vi } from "vitest";
// @ts-expect-error -- "node:fs" has no type declarations here; Vitest runs in Node.
import { readFileSync } from "node:fs";
import { DECK, getCard, type Rarity } from "../game/cards";
import { CVDS, deltaE2000, simulateCvd } from "../render3d/colorCheck.testkit";
import { installFakeDom, type FakeElement } from "./fakeDom.testkit";
import { legendaryTwinkles } from "./cardFrame";
import {
  PIP_COUNT,
  PIP_FILL,
  RARITY_LINE,
  gemShare,
  pipBox,
  pipStripSize,
  pipsSvg,
  rarityPips,
} from "./rarityPips";
import { WORDS_PER_LINE, longestSentence } from "./wordCount";
import type { AppCtx } from "../app/ctx";
import { rarityLabel as revealWord } from "./screens/chestReveal";
import { rarityLabel as infoWord } from "./screens/cardInfo";
import cardInfoSource from "./screens/cardInfo.ts?raw";

const strip = (css: string): string => css.replace(/\/\*[\s\S]*?\*\//g, "");
const tokens: string = strip(readFileSync(new URL("./tokens.css", import.meta.url), "utf8"));
const rarityCss: string = strip(readFileSync(new URL("./styles/rarity.css", import.meta.url), "utf8"));
const homeCss: string = strip(readFileSync(new URL("./styles/home.css", import.meta.url), "utf8"));
const levelCss: string = strip(readFileSync(new URL("./styles/levelUp.css", import.meta.url), "utf8"));
const rewardsCss: string = strip(readFileSync(new URL("./styles/rewards.css", import.meta.url), "utf8"));

const RARITIES: Rarity[] = ["common", "rare", "epic", "legendary"];
const hex = (s: string): number => parseInt(s.replace("#", ""), 16);

/** A custom property's value in the first block of `css` opened by `selector`. */
function prop(css: string, selector: string, name: string): string {
  const at = css.indexOf(`${selector} {`);
  expect(at, selector).toBeGreaterThanOrEqual(0);
  const body = css.slice(at, css.indexOf("}", at));
  const m = new RegExp(`${name}:\\s*([^;]+);`).exec(body);
  expect(m, `${selector} ${name}`).not.toBeNull();
  return m![1].trim();
}

afterEach(() => vi.unstubAllGlobals());

describe("the gems", () => {
  it("count 1 to 4, one more for each rarer kind, on every card", () => {
    expect(RARITIES.map((r) => PIP_COUNT[r])).toEqual([1, 2, 3, 4]);
    for (const id of DECK) expect(PIP_COUNT[getCard(id).rarity], id).toBeGreaterThan(0);
  });

  it("are a decorative SVG strip with one gem per count, in a row or a column", () => {
    installFakeDom();
    for (const r of RARITIES) {
      const el = rarityPips(r) as unknown as FakeElement;
      expect(el.className).toBe(`rarity-pips rarity-pips--${r}`);
      expect(el.dataset.pips).toBe(String(PIP_COUNT[r]));
      expect(el.getAttribute("aria-hidden")).toBe("true");
      const col = rarityPips(r, { vertical: true }) as unknown as FakeElement;
      expect(col.className).toContain("rarity-pips--column");
      expect(col.innerHTML).toContain('aria-hidden="true"');
    }
    for (const n of [1, 2, 3, 4]) {
      // One closed diamond (and one lit facet) per gem.
      expect(pipsSvg(n).match(/Z/g)).toHaveLength(n * 2);
      expect(pipsSvg(n, true).match(/Z/g)).toHaveLength(n * 2);
      // A row is wider than tall from two gems up; a column the other way round.
      const [w, h] = pipStripSize(n);
      const [cw, ch] = pipStripSize(n, true);
      if (n > 1) expect(w).toBeGreaterThan(h);
      expect(ch).toBeGreaterThan(cw);
    }
    // No pictures fetched and nothing a screen reader reads out.
    expect(pipsSvg(4)).not.toMatch(/href|url\(|<text/);
  });

  it("sit in the bottom end corner of a canvas picture, inside it and clear of the top corners", () => {
    for (const size of [64, 96, 112, 128, 200]) {
      for (const r of RARITIES) {
        for (const rtl of [false, true]) {
          const b = pipBox(r, size, size, rtl);
          expect(b.x).toBeGreaterThanOrEqual(0);
          expect(b.x + b.w).toBeLessThanOrEqual(size);
          expect(b.y + b.h).toBeLessThanOrEqual(size);
          // The bottom quarter: the cost (top start), the upgrade arrow and
          // the deck tick (top end) never meet it.
          expect(b.y, `${size} ${r}`).toBeGreaterThan(size * 0.75);
          // The end side: right in Classic, left in the Golden Age.
          if (rtl) expect(b.x).toBeLessThan(size * 0.1);
          else expect(b.x + b.w).toBeGreaterThan(size * 0.9);
        }
      }
    }
  });

  it("are big enough to count where the picture is shown small", () => {
    // [canvas size, its size on screen]: chest summary, card info refs, pass picker, reveal,
    // and the battle help card's enemy picture (60 px, 48 px on a narrow phone).
    for (const [canvas, shown] of [[96, 64], [64, 44], [112, 96], [200, 156], [64, 60], [64, 48]]) {
      const gemOnScreen = gemShare(canvas) * shown;
      expect(gemOnScreen, `${canvas} shown at ${shown}`).toBeGreaterThanOrEqual(5.5);
    }
  });

  it("legendary twinkles keep off the bottom corners where the gems go", () => {
    for (const id of DECK.filter((i) => getCard(i).rarity === "legendary")) {
      for (const t of legendaryTwinkles(id)) {
        for (const rtl of [false, true]) {
          const b = pipBox("legendary", 1, 1, rtl);
          const reach = t.r * 1.5; // the soft halo round each twinkle
          const clearX = t.x + reach < b.x || t.x - reach > b.x + b.w;
          const clearY = t.y + reach < b.y;
          expect(clearX || clearY, `${id} twinkle at ${t.x.toFixed(2)},${t.y.toFixed(2)}`).toBe(true);
        }
      }
    }
  });

  it("are placed by the stylesheet off the cost, the level and the name", () => {
    // Tiles: bottom end corner of the picture box, at least 10 px tall.
    expect(rarityCss).toMatch(/\.rarity-pips \{[^}]*bottom: 3px;[^}]*inset-inline-end: 3px;/);
    expect(rarityCss).toMatch(/\.v2-tile-art \.rarity-pips \{ --pip-h: clamp\(10px,/);
    // A locked tile's line ("In chests" or the trophies) moves up off the gems.
    expect(rarityCss).toMatch(/\.v2-tile\.is-locked \.v2-tile-lock \{ bottom: calc\(/);
    // The cost stays in the top start corner and the upgrade arrow in the top end one.
    expect(homeCss).toMatch(/\.v2-cost \{[^}]*top: 2px;[^}]*inset-inline-start: 2px;/);
    expect(homeCss).toMatch(/\.v2-tile-up \{[^}]*top: 2px;[^}]*inset-inline-end: 2px;/);
    // The battle hand: a column in the bottom corner, right in Classic and
    // left in the Golden Age, never under 6 px wide.
    expect(rarityCss).toMatch(/#hud\.v2 button\.card \.rarity-pips \{[^}]*bottom: 3px;[^}]*right: -2px;/);
    expect(rarityCss).toMatch(/:root\[data-edition="arabic"\] #hud\.v2 button\.card \.rarity-pips \{[^}]*left: -2px;/);
    expect(rarityCss).toMatch(/#hud\.v2 button\.card \.rarity-pips svg \{[^}]*width: clamp\(6px,/);
  });
});

describe("rarity colours", () => {
  const classic = (r: Rarity): number => hex(prop(tokens, ":root", `--cr-rarity-${r}`));

  it("the canvas gems use the stylesheet's colours", () => {
    for (const r of RARITIES) expect(PIP_FILL[r].toLowerCase(), r).toBe(prop(tokens, ":root", `--cr-rarity-${r}`).toLowerCase());
  });

  it("rare and legendary are far apart, for every kind of colour vision", () => {
    const rare = classic("rare");
    const gold = classic("legendary");
    const golden = hex(prop(tokens, ':root[data-edition="arabic"]', "--cr-rarity-legendary"));
    // The old amber (#F59E0B) was 16.7 from the gold, and 9.1 for red-green colour blindness.
    expect(deltaE2000(rare, gold)).toBeGreaterThan(30);
    expect(deltaE2000(rare, golden)).toBeGreaterThan(30);
    for (const kind of CVDS) {
      expect(deltaE2000(simulateCvd(rare, kind), simulateCvd(gold, kind)), kind).toBeGreaterThan(18);
      expect(deltaE2000(simulateCvd(rare, kind), simulateCvd(golden, kind)), `${kind} golden`).toBeGreaterThan(18);
    }
  });

  it("every pair of rarities stays apart for every kind of colour vision", () => {
    for (let i = 0; i < RARITIES.length; i++) {
      for (let j = i + 1; j < RARITIES.length; j++) {
        const a = classic(RARITIES[i]);
        const b = classic(RARITIES[j]);
        expect(deltaE2000(a, b), `${RARITIES[i]} ${RARITIES[j]}`).toBeGreaterThan(20);
        for (const kind of CVDS) {
          expect(deltaE2000(simulateCvd(a, kind), simulateCvd(b, kind)), `${RARITIES[i]} ${RARITIES[j]} ${kind}`).toBeGreaterThan(18);
        }
      }
    }
  });
});

describe("frames of our own", () => {
  it("the turning rainbow ring is gone: no spin, no turning angle, no rainbow stops", () => {
    for (const css of [rarityCss, tokens, levelCss, rewardsCss]) {
      expect(css).not.toMatch(/crLegSpin|--cr-leg-angle|--cr-legendary-ring|@property/);
    }
    // The only animation left on a card frame is the soft sweep of light.
    const animations = [...rarityCss.matchAll(/animation:\s*([^;]+);/g)].map((m) => m[1]);
    expect(animations.length).toBeGreaterThan(0);
    for (const a of animations) expect(a).toMatch(/^crLegShine /);
    // Classic's legendary rays are gold, cream and sky blue now.
    const rays = prop(tokens, ":root", "--cr-legendary-rays");
    expect(rays).not.toMatch(/#ff7ad9|#9d7bff|#7dffb0/i);
  });

  it("a kite-tail ribbon in Classic and a zellige tile border in the Golden Age, for each special rarity", () => {
    for (const r of ["rare", "epic", "legendary"]) {
      expect(prop(rarityCss, ":root", `--frame-${r}`), r).toMatch(/^repeating-linear-gradient\(\s*135deg/);
      expect(prop(rarityCss, ':root[data-edition="arabic"]', `--frame-${r}`), r).toMatch(/^repeating-conic-gradient\(from 45deg/);
    }
    // Still paint only: no pictures, masks or filters in a frame.
    const frames = [...rarityCss.matchAll(/--frame-[a-z-]+:\s*([^;]+);/g)].map((m) => m[1]);
    for (const f of frames) expect(f).not.toMatch(/url\(|mask|filter/);
    // Every special rarity's tile and card info picture wears its frame.
    for (const r of ["rare", "epic", "legendary"]) {
      expect(rarityCss).toMatch(new RegExp(`\\.v2-tile\\.rarity-${r}[^{]*\\{[^}]*var\\(--frame-${r}\\) border-box`));
      expect(rarityCss).toMatch(new RegExp(`\\.rw-card--${r} \\.rw-card__front \\{[^}]*var\\(--frame-${r}\\) border-box`));
    }
  });

  it("the battle hand's legendary frame is plain on the lowest graphics level, and the sweep stops there and with calm motion", () => {
    expect(rarityCss).toMatch(/#hud\.v2 button\.card\[data-rarity="legendary"\]:not\(\.selected\):not\(\.dragging\) \{[^}]*var\(--frame-legendary-hand\) border-box/);
    expect(rarityCss).toMatch(
      /:root\[data-gfx="low"\] #hud\.v2 button\.card\[data-rarity="legendary"\]:not\(\.selected\):not\(\.dragging\) \{[^}]*border-color: var\(--cr-rarity-legendary\);[^}]*background: #0d1426;/,
    );
    // The sweep never runs in the battle hand.
    expect(rarityCss).not.toMatch(/#hud[^{]*::after/);
    for (const root of [':root[data-gfx="low"]', ":root[data-reduce-motion]", ".v2-calm"]) {
      expect(rarityCss).toContain(`${root} .rarity-legendary::after`);
    }
    expect(rarityCss).toMatch(/@media \(prefers-reduced-motion: reduce\) \{[^@]*\.rarity-legendary::after/);
  });
});

describe("words about rarity", () => {
  it("say special, never stronger, in short lines", () => {
    for (const r of RARITIES) {
      const [en, ar] = RARITY_LINE[r];
      expect(en).not.toMatch(/strong|power|better|best|weak/i);
      expect(ar).not.toMatch(/قوي|أقوى|أفضل|ضعيف/);
      expect(longestSentence(en)).toBeLessThanOrEqual(WORDS_PER_LINE);
      expect(longestSentence(ar)).toBeLessThanOrEqual(WORDS_PER_LINE);
    }
    for (const r of ["rare", "epic", "legendary"] as const) {
      expect(RARITY_LINE[r][0]).toMatch(/special/i);
      expect(RARITY_LINE[r][1]).toContain("مميزة");
    }
    // A common card is never called plain or ordinary.
    expect(RARITY_LINE.common.join(" ")).not.toMatch(/plain|ordinary|basic|عادية/i);
  });

  it("card info shows the line under the rarity badge", () => {
    expect(cardInfoSource).toMatch(/rl\.className = "v2-ci-rarity-line";[\s\S]{0,80}rl\.textContent = tr\(\.\.\.RARITY_LINE\[card\.rarity\]\);/);
    expect(homeCss).toMatch(/\.v2-ci-rarity-line \{[^}]*font-size: var\(--fs-sm\);/);
  });

  it("each rarity has one name, the same in card info and the chest reveal (common is never 'ordinary')", () => {
    for (const pick of [0, 1] as const) {
      const tr = (en: string, ar: string): string => (pick ? ar : en);
      for (const r of RARITIES) expect(revealWord(r, tr), r).toBe(infoWord({ tr } as unknown as AppCtx, r));
    }
    expect(revealWord("common", (_en, ar) => ar)).toBe("شائعة");
  });
});
