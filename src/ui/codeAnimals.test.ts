/**
 * The room-code animals (S46): one picture for each of the twenty code
 * words, drawn here in the icons' hand (flat colours, the same dark ink, a
 * 24 x 24 box), with no writing and no outside art.
 */
import { describe, expect, it } from "vitest";
import { CODE_WORDS } from "../net/codewords";
import { CODE_ANIMAL_ART, codeAnimalSvg } from "./codeAnimals";

const INK = "#1a1030";

describe("the room-code animals", () => {
  it("every code word has its own picture", () => {
    expect(Object.keys(CODE_ANIMAL_ART).sort()).toEqual([...CODE_WORDS].sort());
    expect(new Set(Object.values(CODE_ANIMAL_ART)).size).toBe(CODE_WORDS.length);
  });

  it("are plain shapes only: no writing, no pictures from elsewhere, no emoji", () => {
    for (const w of CODE_WORDS) {
      const art = CODE_ANIMAL_ART[w];
      const tags = [...art.matchAll(/<(\w+)/g)].map((m) => m[1]);
      for (const t of tags) expect(["path", "circle", "ellipse", "rect"], `${w}: <${t}>`).toContain(t);
      expect(art, w).not.toMatch(/<text|<image|href|url\(|<use|<foreignObject/i);
      expect(art, w).not.toMatch(/\p{Extended_Pictographic}/u);
      // Every element is closed.
      expect((art.match(/<\w+/g) ?? []).length, w).toBe((art.match(/\/>/g) ?? []).length);
    }
  });

  it("share one hand: the same dark ink outline on every animal, and the shapes stay in the box", () => {
    for (const w of CODE_WORDS) {
      const art = CODE_ANIMAL_ART[w];
      expect(art, w).toContain(`stroke="${INK}"`);
      for (const m of art.matchAll(/\b(cx|cy)="(-?[\d.]+)"/g)) {
        const v = Number(m[2]);
        expect(v, `${w} ${m[1]}`).toBeGreaterThanOrEqual(0);
        expect(v, `${w} ${m[1]}`).toBeLessThanOrEqual(24);
      }
    }
  });

  it("the picture is hidden from screen readers (the word beside it says the animal)", () => {
    const svg = codeAnimalSvg("LION", "x");
    expect(svg).toMatch(/^<svg class="code-animal x" viewBox="0 0 24 24" aria-hidden="true" focusable="false">/);
  });
});
