/**
 * The Sparks colour is the game's own (a spring mint, src/ui/sparksColors.ts),
 * not the pink-purple it first borrowed. These checks keep it apart from
 * everything else that carries meaning, also for colour-blind eyes (the
 * Machado simulations, full strength), keep its numbers readable, and make
 * sure no Sparks bar, droplet, glow or icon is left in the old pink.
 */
// Vitest blanks every stylesheet import (even ?raw), so files are read from
// disk. The project ships no Node typings (browser code only), hence the directive.
// @ts-expect-error -- "node:fs" has no type declarations here; Vitest runs in Node.
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CVDS, deltaE2000, simulateCvd } from "../render3d/colorCheck.testkit";
import { LOOKS } from "../render3d/arenaLooks";
import { LOOK_TEAM_BLUE, TEAM } from "../render3d/teamColors";
import { icon } from "./icons";
import { SPARKS, sparksCss, type SparksShade } from "./sparksColors";

const ROOT = decodeURIComponent(new URL("../../", import.meta.url).pathname);
const read = (f: string): string => readFileSync(`${ROOT}${f}`, "utf8") as string;
const strip = (css: string): string => css.replace(/\/\*[\s\S]*?\*\//g, "");
const tokens = strip(read("src/ui/tokens.css"));
const CSS_FILES = ["src/ui/tokens.css", "src/ui/style.css", ...(readdirSync(`${ROOT}src/ui/styles`) as string[]).map((f) => `src/ui/styles/${f}`)];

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
const hex = (s: string): number => parseInt(s.replace("#", ""), 16);
const rgbOf = (n: number): string => [(n >> 16) & 255, (n >> 8) & 255, n & 255].join(", ");

/** The colours the Sparks used to be. */
const OLD_PINK = [0xe91e9b, 0xff8fd0, 0xf23aa8, 0xc01878, 0xd946ef, 0xe879f9, 0xb0158a];

const VIEWS = ["normal", ...CVDS] as const;
/** The smallest CIEDE2000 difference between two colours, for normal vision and each colour-blindness. */
function minDiff(a: number, b: number): number {
  return Math.min(...VIEWS.map((v) => (v === "normal" ? deltaE2000(a, b) : deltaE2000(simulateCvd(a, v), simulateCvd(b, v)))));
}

/** Relative luminance and the WCAG contrast ratio. */
function lum(n: number): number {
  const f = (c: number): number => {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * f((n >> 16) & 255) + 0.7152 * f((n >> 8) & 255) + 0.0722 * f(n & 255);
}
const contrast = (a: number, b: number): number => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);

/** Everything else on screen that carries a meaning, in both editions. */
function meaningful(): Record<string, number> {
  const out: Record<string, number> = {};
  for (const palette of ["default", "cb"] as const) {
    for (const side of ["player", "enemy"] as const) {
      out[`team ${palette} ${side}`] = TEAM[palette][side].main;
      out[`team ${palette} ${side} dark`] = TEAM[palette][side].dark;
    }
  }
  for (const [look, blue] of Object.entries(LOOK_TEAM_BLUE)) out[`your blue on ${look}`] = blue.main;
  for (const r of ["common", "rare", "epic", "legendary"]) out[`rarity ${r}`] = hex(prop(tokens, ":root", `--cr-rarity-${r}`)!);
  out["rarity legendary (Golden Age)"] = hex(prop(tokens, ':root[data-edition="arabic"]', "--cr-rarity-legendary")!);
  out.gold = hex(prop(tokens, ":root", "--cr-gold")!);
  // The battle trays the Sparks bar and droplet sit on (style.css #hud).
  out["Classic tray"] = 0x2d5cc0;
  out["Golden Age tray"] = 0x16807e;
  out["Golden Age turquoise"] = hex(prop(tokens, ":root", "--cr-border-arabic")!);
  return out;
}

describe("the Sparks colour is the game's own", () => {
  it("tokens.css carries the same mint as sparksColors.ts (one colour, two homes)", () => {
    const names: Record<SparksShade, string> = {
      main: "--cr-elixir", light: "--cr-elixir-light", mid: "--cr-elixir-mid", dark: "--cr-elixir-dark",
      deep: "--cr-elixir-deep", rim: "--cr-elixir-rim", text: "--cr-elixir-text", bright: "--cr-elixir-bright",
    };
    for (const [shade, name] of Object.entries(names) as [SparksShade, string][]) {
      expect(prop(tokens, ":root", name)?.toLowerCase(), name).toBe(sparksCss(shade));
    }
    expect(prop(tokens, ":root", "--cr-elixir-rgb")).toBe(rgbOf(SPARKS.main));
    expect(prop(tokens, ":root", "--cr-elixir-light-rgb")).toBe(rgbOf(SPARKS.light));
    expect(prop(tokens, ":root", "--cr-elixir-deep-rgb")).toBe(rgbOf(SPARKS.deep));
    // The Golden Age keeps the same Sparks: no edition override.
    expect(prop(tokens, ':root[data-edition="arabic"]', "--cr-elixir")).toBeNull();
  });

  it("is far from the pink-purple it replaced", () => {
    for (const shade of ["main", "light", "mid", "dark"] as const) {
      for (const old of OLD_PINK) expect(deltaE2000(SPARKS[shade], old), `${shade} vs #${old.toString(16)}`).toBeGreaterThan(40);
    }
  });

  it("stays apart from the team, rarity and gold colours and both trays, also for colour-blind eyes", () => {
    // The old pink came within 3.1 of the Golden Age turquoise and 6.6 of the
    // copper rare; the mint keeps at least 13 from every one of them.
    for (const [what, c] of Object.entries(meaningful())) {
      expect(minDiff(SPARKS.main, c), what).toBeGreaterThan(13);
      expect(minDiff(SPARKS.light, c), `light vs ${what}`).toBeGreaterThan(13);
    }
    // The bar's middle and its deep end are never mistaken for a team colour.
    for (const [what, c] of Object.entries(meaningful()).filter(([k]) => k.startsWith("team") || k.startsWith("your"))) {
      expect(minDiff(SPARKS.mid, c), `mid vs ${what}`).toBeGreaterThan(9);
    }
  });

  it("the Spark Well's glow stands out on every arena floor, also for colour-blind eyes", () => {
    for (const [id, look] of Object.entries(LOOKS)) {
      const floor = hex(look.floor.a);
      expect(deltaE2000(SPARKS.main, floor), id).toBeGreaterThan(20);
      expect(minDiff(SPARKS.main, floor), id).toBeGreaterThan(12);
    }
  });
});

describe("Sparks numbers stay readable", () => {
  const INK = 0x1a1030; // the game's outline (--cr-outline)
  it("the dark outline round a cost or the Sparks count stands out on every part of the droplet", () => {
    for (const shade of ["light", "main", "mid", "dark"] as const) {
      expect(contrast(INK, SPARKS[shade]), shade).toBeGreaterThanOrEqual(3);
    }
  });

  it("white text on the deep end and on the dark 'Sparks needed' badge passes 4.5:1", () => {
    expect(contrast(0xffffff, SPARKS.dark)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(0xffffff, SPARKS.deep)).toBeGreaterThanOrEqual(4.5);
  });

  it("mint words on the dark info boxes pass 7:1", () => {
    for (const box of [0x0d1322, 0x0a0e1c, 0x141d3a]) expect(contrast(SPARKS.text, box)).toBeGreaterThanOrEqual(7);
  });

  it("every small Sparks number in the menus wears the dark ring (deck slots, picks, the Studio, tiles)", () => {
    const style = strip(read("src/ui/style.css"));
    const home = strip(read("src/ui/styles/home.css"));
    const rule = (css: string, selector: string): string => {
      const re = /([^{}]+)\{([^{}]*)\}/g;
      for (let m = re.exec(css); m; m = re.exec(css)) if (m[1].trim() === selector) return m[2];
      throw new Error(`no ${selector}`);
    };
    for (const sel of ["#deckpicker .deck-slot .pcost", "#deckpicker .pick .pcost", ".studio-cost"]) {
      expect(rule(style, sel), sel).toMatch(/text-shadow:\s*var\(--cr-outline-ring\)/);
    }
    expect(rule(home, ".v2-cost")).toMatch(/text-shadow:\s*var\(--cr-outline-ring\)/);
    // The battle's cost droplets and the Sparks count keep the full outline.
    expect(style).toMatch(/\.card-cost,\s*\.elixir-num,[^{]*\{\s*text-shadow:\s*var\(--cr-outline\)/);
  });
});

describe("no Sparks bar, droplet, glow or icon is left in the old pink", () => {
  /** Every value the old pink Sparks were drawn with, as the CSS wrote them. */
  const OLD_CSS = [
    "#e91e9b", "#ff8fd0", "#f23aa8", "#c01878", "#ff8fd8", "#fbcfe8", "#f472b6", "#db2777", "#f5d0fe", "#fbe3ff",
    "#fff1fa", "#ff9ad4", "#ff9ad8", "#a21caf",
    "242, 58, 168", "255, 143, 208", "233, 30, 155", "193, 24, 120", "255, 190, 235",
  ];

  it("in any stylesheet", () => {
    for (const f of CSS_FILES) {
      const css = strip(read(f)).toLowerCase().replace(/\s*,\s*/g, ", ");
      for (const old of OLD_CSS) expect(css.includes(old), `${f}: ${old}`).toBe(false);
    }
  });

  it("in the Sparks icon and the 'wait for Sparks' placement pip", () => {
    for (const name of ["elixir", "place-wait"] as const) {
      const svg = icon(name).toLowerCase();
      for (const old of OLD_PINK) expect(svg.includes(`#${old.toString(16)}`), `${name}: #${old.toString(16)}`).toBe(false);
    }
    expect(icon("elixir").toLowerCase()).toContain(sparksCss("mid"));
    expect(icon("place-wait").toLowerCase()).toContain(sparksCss("deep"));
  });

  it("in the Spark Well, drawn or modelled", () => {
    for (const f of ["src/render/characters.ts", "src/render3d/characters3d.ts"]) {
      const src = read(f).toLowerCase();
      for (const old of OLD_PINK) {
        const h = old.toString(16);
        expect(src.includes(`#${h}`) || src.includes(`0x${h}`), `${f}: ${h}`).toBe(false);
      }
    }
  });
});
