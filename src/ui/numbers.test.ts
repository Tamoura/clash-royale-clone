/**
 * Golden Age numbers a child can read. The Arabic-Indic zero (٠) is a small
 * dot, and the game's heavy outline (1.5 px each way plus a 3 px drop) ran
 * "٣٬٠٠٠" into one blob on the trophy bar. styles/numbers.css gives every
 * outlined number a thin outline in the Golden Age (--cr-outline-num) and a
 * little space between its digits; Classic keeps its outline.
 */
// Vitest blanks every stylesheet import (even ?raw), so files are read from
// disk. The project ships no Node typings (browser code only), hence the directive.
// @ts-expect-error -- "node:fs" has no type declarations here; Vitest runs in Node.
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const ROOT = decodeURIComponent(new URL("../../", import.meta.url).pathname);
const read = (f: string): string => readFileSync(`${ROOT}${f}`, "utf8") as string;
const strip = (css: string): string => css.replace(/\/\*[\s\S]*?\*\//g, "");

const tokens = strip(read("src/ui/tokens.css"));
const numbers = strip(read("src/ui/styles/numbers.css"));

/** The value of a custom property in the first block whose selector is exactly `selector`. */
function prop(css: string, selector: string, name: string): string | null {
  const re = /([^{}]+)\{([^{}]*)\}/g;
  for (let m = re.exec(css); m; m = re.exec(css)) {
    if (m[1].trim() !== selector) continue;
    const hit = new RegExp(`${name}\\s*:\\s*([^;]+);`).exec(m[2]);
    if (hit) return hit[1].replace(/\s+/g, " ").trim();
  }
  return null;
}

/** [x, y] offsets (px) of each shadow in a text-shadow list. */
function offsets(shadow: string): [number, number][] {
  return shadow.split(/,(?![^(]*\))/).map((s) => {
    const [x, y] = s.trim().split(/\s+/).map((t) => parseFloat(t));
    return [x, y];
  });
}

/** The outlined numbers on the screens: class name and where the game makes it. */
const NUMBERS: [string, string][] = [
  [".home-road span", "the trophy bar on Home"],
  [".v2-chip b", "gold and gems at the top of the menus"],
  [".v2-buy span", "prices in the shop"],
  [".v2-tile-level", "a card tile's level"],
  [".rw-bar__label", "the Crown Pass bar"],
  [".v2-stat b", "the profile's numbers"],
  [".hud-badge.text", "a player's level in battle"],
  [".ptrophies", "a player's trophies in battle"],
  [".crown-count", "crowns in battle"],
  [".clock-time", "the battle clock"],
  [".card-cost", "a card's Sparks cost in the hand"],
  [".elixir-num", "the Sparks count in battle"],
];

describe("Golden Age numbers keep their dot-shaped zeros apart", () => {
  it("Classic keeps the game's outline for numbers", () => {
    expect(prop(tokens, ":root", "--cr-outline-num")).toBe("var(--cr-outline)");
  });

  it("the Golden Age outline for numbers is a 1 px ring and a short drop, thinner than the text outline", () => {
    const num = prop(tokens, ':root[data-edition="arabic"]', "--cr-outline-num");
    expect(num).not.toBeNull();
    const ring = offsets(num!);
    expect(ring.length).toBeGreaterThanOrEqual(4);
    for (const [x, y] of ring) {
      expect(Math.abs(x)).toBeLessThanOrEqual(1);
      expect(y).toBeLessThanOrEqual(2);
      expect(y).toBeGreaterThanOrEqual(-1);
    }
    const text = offsets(prop(tokens, ":root", "--cr-outline")!);
    expect(Math.max(...text.map(([, y]) => y))).toBeGreaterThan(Math.max(...ring.map(([, y]) => y)));
  });

  it("every outlined number on the screens uses it, with a little space between the digits", () => {
    for (const [sel, what] of NUMBERS) {
      const rule = new RegExp(`:root\\[data-edition="arabic"\\][^{]*:is\\([^)]*${sel.replace(/[.[\]]/g, "\\$&")}[,)][^{]*\\{([^}]*)\\}`).exec(numbers);
      expect(rule, `${sel} (${what})`).not.toBeNull();
      expect(rule![1]).toMatch(/text-shadow:\s*var\(--cr-outline-num\)/);
      expect(rule![1]).toMatch(/letter-spacing:\s*0\.0[4-9]em/);
    }
  });

  it("the classes it names are the ones the screens make", () => {
    const sources = (readdirSync(`${ROOT}src`, { recursive: true, encoding: "utf8" }) as string[])
      .filter((f) => f.endsWith(".ts") && !f.endsWith(".test.ts"))
      .map((f) => read(`src/${f}`))
      .join("\n") + read("index.html");
    for (const [sel] of NUMBERS) {
      for (const cls of sel.match(/\.[\w-]+/g)!) expect(sources, cls).toMatch(new RegExp(`["' ]${cls.slice(1)}["' ]`));
    }
  });

  it("the trophy bar on Home is a little bigger in the Golden Age", () => {
    const span = /:root\[data-edition="arabic"\] \.v2-arena \.home-road span \{([^}]*)\}/.exec(numbers);
    expect(span).not.toBeNull();
    expect(span![1]).toMatch(/font-size:\s*var\(--fs-sm\)/); // 14 px, was 12
    expect(span![1]).toMatch(/letter-spacing:\s*0\.06em/);
    expect(numbers).toMatch(/:root\[data-edition="arabic"\] \.v2-arena \.home-road \{ height: 22px; \}/);
  });

  it("is loaded with the game's styles", () => {
    const main = read("src/main.ts");
    expect(main.indexOf('import "./ui/styles/numbers.css";')).toBeGreaterThan(main.indexOf('import "./ui/style.css";'));
  });
});
