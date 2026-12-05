import { describe, expect, it } from "vitest";
import { ARENAS } from "../meta/arenas";
import { arenaPicture } from "./arenaArt";

/** S06: a picture of every arena on the Trophy Trail, in both editions, by the owner's rules. */

const ALL = ARENAS.flatMap((a) => [false, true].map((golden) => ({ id: a.id, golden, svg: arenaPicture(a.id, golden) })));

interface Round {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  fill: string;
}

/** Every filled circle and ellipse in the markup, in drawing order. */
function rounds(svg: string): Round[] {
  const out: Round[] = [];
  const num = (tag: string, n: string): number => Number(new RegExp(`\\s${n}="(-?[\\d.]+)"`).exec(tag)?.[1] ?? NaN);
  for (const [tag] of svg.matchAll(/<(?:circle|ellipse)\b[^>]*>/g)) {
    const fill = /\sfill="([^"]+)"/.exec(tag)?.[1] ?? "";
    if (fill === "none") continue;
    const r = num(tag, "r");
    out.push({ cx: num(tag, "cx"), cy: num(tag, "cy"), rx: Number.isNaN(r) ? num(tag, "rx") : r, ry: Number.isNaN(r) ? num(tag, "ry") : r, fill });
  }
  return out;
}

describe("Trophy Trail pictures (S06)", () => {
  it("every arena has its own picture in each edition", () => {
    expect(ALL).toHaveLength(ARENAS.length * 2);
    expect(new Set(ALL.map((p) => p.svg)).size).toBe(ALL.length);
    for (const p of ALL) {
      expect(p.svg.startsWith('<svg class="rw-gate__pic"')).toBe(true);
      // The name is the text under it: the picture itself is not read out.
      expect(p.svg).toContain('aria-hidden="true"');
      expect(p.svg.length).toBeLessThan(9000);
    }
  });

  it("each picture's sky gradient has its own id, so pictures on one page never share one", () => {
    const ids = ALL.map((p) => /<linearGradient id="([^"]+)"/.exec(p.svg)![1]);
    expect(new Set(ids).size).toBe(ALL.length);
    for (const [i, p] of ALL.entries()) expect(p.svg).toContain(`url(#${ids[i]})`);
  });

  it("draws no writing, no arc, no link and nothing from outside", () => {
    for (const p of ALL) {
      expect(p.svg, p.id).not.toMatch(/<text|<image|<use|<a\b|href|<script|<foreignObject/);
      for (const [, d] of p.svg.matchAll(/\sd="([^"]+)"/g)) expect(d, `${p.id}: ${d}`).not.toMatch(/[Aa]/);
    }
  });

  it("no two round shapes of different colours overlap off-centre (a crescent cannot show), small dots on them aside", () => {
    for (const p of ALL) {
      const rs = rounds(p.svg);
      for (let i = 0; i < rs.length; i++) {
        for (let j = i + 1; j < rs.length; j++) {
          const [a, b] = [rs[i], rs[j]];
          if (a.fill === b.fill) continue;
          // Overlap, by the ellipses' boxes (a generous test).
          const apart = Math.abs(a.cx - b.cx) >= a.rx + b.rx || Math.abs(a.cy - b.cy) >= a.ry + b.ry;
          if (apart) continue;
          const size = (r: Round): number => Math.sqrt(r.rx * r.ry);
          const [big, small] = size(a) >= size(b) ? [a, b] : [b, a];
          const concentric = Math.hypot(a.cx - b.cx, a.cy - b.cy) <= 0.1 * size(big);
          const dot = size(small) <= 0.4 * size(big);
          expect(concentric || dot, `${p.golden ? "golden" : "classic"} ${p.id}: ${JSON.stringify(a)} / ${JSON.stringify(b)}`).toBe(true);
        }
      }
    }
  });
});
