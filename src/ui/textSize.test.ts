/**
 * Kid-size text that stays kid-size. Every font-size in the game's menu and
 * battle CSS (src/ui) comes from the shared type scale (--fs-xs 12 px to
 * --fs-xl, tokens.css) or follows the Settings text size (--text-scale),
 * and no text is set under 12 px. Pictures drawn with text glyphs or em
 * units (CSS chests, emoji emotes, ornaments) say so with an
 * "art: not text" comment on the same line.
 */
// The project ships no Node typings (browser code only); Vitest runs in Node.
// @ts-expect-error -- "node:fs" has no type declarations here.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { installFakeDom } from "./fakeDom.testkit";

const UI = decodeURIComponent(new URL("./", import.meta.url).pathname);
const ROOT = decodeURIComponent(new URL("../../", import.meta.url).pathname);

function files(dir: string, ext: RegExp): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir) as string[]) {
    const p = `${dir}${dir.endsWith("/") ? "" : "/"}${name}`;
    if ((statSync(p) as { isDirectory(): boolean }).isDirectory()) out.push(...files(p, ext));
    else if (ext.test(name)) out.push(p);
  }
  return out;
}

const rel = (p: string): string => p.replace(ROOT, "");
const ART = /art: not text/;
/** Sizes that scale with their parent's text are fine as they are. */
const RELATIVE = /^(inherit|smaller|larger|[\d.]+(em|%))(\s*!important)?$/;

interface Decl {
  where: string;
  value: string;
  art: boolean;
}

/** Every font-size (and font shorthand with a size) in a stylesheet. */
export function fontSizes(css: string, file = ""): Decl[] {
  const out: Decl[] = [];
  css.split("\n").forEach((line, i) => {
    for (const m of line.matchAll(/(?:^|[\s;{])font-size:\s*([^;]+);/g)) {
      out.push({ where: `${file}:${i + 1}`, value: m[1].trim(), art: ART.test(line) });
    }
    for (const m of line.matchAll(/(?:^|[\s;{])font:\s*([^;]+);/g)) {
      const v = m[1].trim();
      if (/^inherit\b/.test(v)) continue;
      const size = /(\S*\d\S*)(?:\/\S+)?\s+["'a-z]/i.exec(v)?.[1] ?? v;
      out.push({ where: `${file}:${i + 1}`, value: size, art: ART.test(line) });
    }
  });
  return out;
}

/** Why a size breaks the rules, or null. */
export function sizeProblem(d: Decl): string | null {
  if (d.art) return null;
  const px = [...d.value.matchAll(/(\d+(?:\.\d+)?)px/g)].map((m) => Number(m[1]));
  if (px.some((n) => n < 12)) return `under 12 px: ${d.value}`;
  if (RELATIVE.test(d.value)) return null;
  if (!/var\(--fs-|--text-scale/.test(d.value)) return `not on the type scale or the text-size setting: ${d.value}`;
  return null;
}

describe("text sizes", () => {
  const css = files(UI, /\.css$/).map((f) => ({ f, text: readFileSync(f, "utf8") as string }));

  it("finds the game's stylesheets", () => {
    expect(css.length).toBeGreaterThan(10);
    expect(css.map((c) => rel(c.f))).toContain("src/ui/tokens.css");
  });

  it("every font-size uses the type scale or the text-size setting, and nothing is under 12 px", () => {
    const bad: string[] = [];
    for (const { f, text } of css) {
      for (const d of fontSizes(text, rel(f))) {
        const why = sizeProblem(d);
        if (why) bad.push(`${d.where} ${why}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it("the scale's smallest step is 12 px, everyday text 16, and Arabic is one step larger", () => {
    const tokens = readFileSync(`${UI}tokens.css`, "utf8") as string;
    const base = /:root \{[^}]*--fs-xs: calc\((\d+)px[^}]*--fs-sm: calc\((\d+)px[^}]*--fs-md: calc\((\d+)px/s.exec(tokens);
    expect(base?.slice(1).map(Number)).toEqual([12, 14, 16]);
    const ar = /:root\[data-edition="arabic"\] \{[^}]*--fs-xs: calc\((\d+)px[^}]*--fs-sm: calc\((\d+)px[^}]*--fs-md: calc\((\d+)px[^}]*--fs-lg: calc\((\d+)px/s.exec(tokens);
    const [xs, sm, md, lg] = (ar?.slice(1) ?? []).map(Number);
    expect(xs).toBeGreaterThan(12);
    expect(sm).toBeGreaterThanOrEqual(16);
    expect(md).toBeGreaterThanOrEqual(16);
    expect(md).toBeLessThanOrEqual(18);
    // Coach and tutorial lines (--fs-lg) are 20 px or more.
    expect(lg).toBeGreaterThanOrEqual(20);
  });

  it("menu code never sets a fixed text size of its own", () => {
    const bad: string[] = [];
    for (const f of files(UI, /\.ts$/)) {
      if (/\.test\.ts$|testkit\.ts$/.test(f)) continue;
      const text = readFileSync(f, "utf8") as string;
      text.split("\n").forEach((line, i) => {
        if (/font-?size["']?\s*[:=]\s*["'`]?\s*\d+(\.\d+)?px/i.test(line)) bad.push(`${rel(f)}:${i + 1}`);
      });
    }
    expect(bad).toEqual([]);
  });

  it("the check itself catches tiny and fixed sizes", () => {
    const p = (css: string) => fontSizes(css).map(sizeProblem);
    expect(p(".a { font-size: 10px; }")).toEqual([expect.stringContaining("under 12")]);
    expect(p(".a { font-size: 14px; }")).toEqual([expect.stringContaining("not on the type scale")]);
    expect(p(".a { font-size: clamp(10px, 2vw, var(--fs-sm)); }")).toEqual([expect.stringContaining("under 12")]);
    expect(p(".a { font-size: var(--fs-sm); }")).toEqual([null]);
    expect(p(".a { font-size: calc(22px * var(--text-scale)); }")).toEqual([null]);
    expect(p(".a { font-size: 0.8em; }")).toEqual([null]);
    expect(p(".a { font-size: 7px; } /* art: not text */")).toEqual([null]);
    expect(p(".a { font: 400 11px/1.2 sans-serif; }")).toEqual([expect.stringContaining("under 12")]);
  });
});

describe("the text-size setting reaches the page", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("sets --text-scale and a data-text-scale word for layouts that change with bigger text", async () => {
    vi.resetModules();
    const doc = installFakeDom();
    const data: Record<string, string> = {};
    vi.stubGlobal("localStorage", { getItem: (k: string) => data[k] ?? null, setItem: (k: string, v: string) => void (data[k] = v), removeItem: () => {} });
    const prefs = await import("./prefs");
    prefs.setPrefs({ textScale: 1.3 });
    expect(doc.documentElement.style["--text-scale"]).toBe("1.3");
    expect(doc.documentElement.dataset.textScale).toBe("larger");
    prefs.setPrefs({ textScale: 1.15 });
    expect(doc.documentElement.dataset.textScale).toBe("large");
    prefs.setPrefs({ textScale: 1 });
    expect(doc.documentElement.dataset.textScale).toBe("normal");
  });
});
