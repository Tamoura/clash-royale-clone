/**
 * Sentences in an easy reading font (S24): Atkinson Hyperlegible in
 * Classic, a lighter Baloo Bhaijaan 2 in the Golden Age; the chunky fonts
 * stay for headings, names, numbers and buttons. The fonts ship with the
 * game (woff2 from @fontsource, precached with the rest of assets/), and
 * their licence is listed.
 */
import { describe, expect, it } from "vitest";
// @ts-expect-error -- "node:fs" has no type declarations here; Vitest runs in Node.
import { existsSync, readFileSync } from "node:fs";

const read = (rel: string): string => readFileSync(new URL(rel, import.meta.url), "utf8");
const strip = (css: string): string => css.replace(/\/\*[\s\S]*?\*\//g, "");
const css = strip(read("./styles/reading.css"));
const main = read("../main.ts");
const pkg = JSON.parse(read("../../package.json")) as { dependencies: Record<string, string> };
const notices = read("../../THIRD_PARTY_NOTICES.md");
const settings = read("./screens/settings.ts");

/** Every app source outside the tests (keys relative to src/ui). */
const sources = import.meta.glob<string>(["../**/*.ts", "!../**/*.test.ts", "!../**/*.testkit.ts"], {
  query: "?raw",
  import: "default",
  eager: true,
});
const allSource = Object.values(sources).join("\n");

/** The @font-face blocks, by family. */
function faces(): { family: string; weight: string; src: string; range: string }[] {
  return [...css.matchAll(/@font-face \{([^}]*)\}/g)].map((m) => {
    const body = m[1];
    const get = (k: string): string => new RegExp(`${k}:\\s*([^;]+);`).exec(body)?.[1].trim() ?? "";
    return { family: get("font-family").replace(/"/g, ""), weight: get("font-weight"), src: get("src"), range: get("unicode-range") };
  });
}

function stack(selector: string): string[] {
  const at = css.indexOf(`${selector} {`);
  expect(at, selector).toBeGreaterThanOrEqual(0);
  const body = css.slice(at, css.indexOf("}", at));
  const m = /--cr-font-read:\s*([^;]+);/.exec(body)!;
  return m[1].split(",").map((f) => f.trim().replace(/"/g, ""));
}

describe("the reading fonts", () => {
  it("ship with the game as woff2 from the font packages, nothing fetched from outside", () => {
    const f = faces();
    expect(f.map((x) => x.family).sort()).toEqual(["Atkinson Hyperlegible", "Baloo Bhaijaan 2 Read"]);
    for (const face of f) {
      expect(face.src).toMatch(/^url\("@fontsource\/[a-z0-9-]+\/files\/[a-z0-9-]+\.woff2"\) format\("woff2"\)$/);
      expect(face.src).not.toMatch(/https?:|\.woff"/);
      expect(face.range.length, face.family).toBeGreaterThan(10);
      // The file is really there (the build copies it into assets/, which the service worker precaches).
      const file = /url\("(@fontsource\/[^"]+)"\)/.exec(face.src)![1];
      expect(existsSync(new URL(`../../node_modules/${file}`, import.meta.url)), file).toBe(true);
    }
    expect(pkg.dependencies["@fontsource/atkinson-hyperlegible"]).toBeTruthy();
    expect(main).toContain('import "./ui/styles/reading.css";');
  });

  it("the Golden Age reads in the lighter 500 weight under its own name, so headings keep their heavy weights", () => {
    const baloo = faces().find((x) => x.family === "Baloo Bhaijaan 2 Read")!;
    expect(baloo.src).toContain("baloo-bhaijaan-2-arabic-500-normal.woff2");
    expect(baloo.weight).toBe("400");
    expect(baloo.range).toMatch(/^U\+0600-06FF/);
    // The heading family never gains a 500 weight (it would take over every weight-400 label).
    expect(main).not.toMatch(/baloo-bhaijaan-2\/(arabic-)?500/);
    expect(main).toContain('import "@fontsource/baloo-bhaijaan-2/arabic-700.css";');
    expect(main).toContain('import "@fontsource/baloo-bhaijaan-2/arabic-800.css";');
  });

  it("each edition reads in its own font first, then the other, then the system", () => {
    expect(stack(":root").slice(0, 2)).toEqual(["Atkinson Hyperlegible", "Baloo Bhaijaan 2 Read"]);
    expect(stack(':root[data-edition="arabic"]').slice(0, 2)).toEqual(["Baloo Bhaijaan 2 Read", "Atkinson Hyperlegible"]);
    for (const s of [stack(":root"), stack(':root[data-edition="arabic"]')]) {
      expect(s).not.toContain("Lilita One");
      expect(s.at(-1)).toBe("sans-serif");
    }
  });

  it("sentences use it: every paragraph, and the sentences that are not paragraphs", () => {
    const rule = /((?::where\([^)]*\),?\s*)+)\{\s*font-family: var\(--cr-font-read\);\s*font-weight: 400;\s*\}/.exec(css);
    expect(rule).not.toBeNull();
    const selectors = [...rule![1].matchAll(/:where\(([^)]*)\)/g)].map((m) => m[1]);
    expect(selectors).toContain("p");
    // Coach tip on the result screen, the tutorial coach's hint, a challenge's line,
    // the chest's "add it at the end", the help line under a setting.
    for (const s of [".res-tip", ".tut-coach-hint", ".challenge-blurb", ".rw-card__later", ".v2-set-how"]) {
      expect(selectors, s).toContain(s);
      // The class is really used by the app (the list never rots).
      expect(allSource, s).toContain(`"${s.slice(1)}`);
    }
    // Weak on purpose: a rule that sets its own font (the problem report's plain text) wins.
    expect(rule![1]).not.toMatch(/(^|,)\s*p\s*(,|$)/);
  });

  it("paragraphs carry the sentences the lint counts (coach tips, the tutorial coach, card info, new cards, challenges)", () => {
    const paragraphs: [string, RegExp][] = [
      ["coach tip", /text\.className = "ui-coach-tip__text"/],
      ["tutorial coach", /el\("p", "tut-coach-text"/],
      ["new cards sheet", /lead\.className = "nc-lead"/],
      ["card description in battle", /p\.className = "cb-blurb"/],
      ["rarity line", /rl\.className = "v2-ci-rarity-line"/],
    ];
    for (const [what, re] of paragraphs) expect(allSource, what).toMatch(re);
    expect(read("./screens/cardInfo.ts")).toMatch(/const line = document\.createElement\("p"\);[\s\S]{0,80}line\.textContent = tr\(blurb\.en, blurb\.ar\)/);
  });

  it("headings, numbers, buttons and lead-in labels stay chunky", () => {
    // Bold lead-ins ("Coach tip") inside a sentence, the tier banner and the deck summary.
    expect(css).toMatch(/:where\(p, \.res-tip, \.tut-coach-hint, \.challenge-blurb, \.rw-card__later\) b,[\s\S]*?\{\s*font-family: var\(--cr-font\);\s*\}/);
    expect(css).toContain(":where(.ui-tier-banner__text)");
    expect(css).toContain(":where(.v2-deck-summary)");
    // Nothing chunky is named in the reading list.
    for (const s of ["h1", "h2", "h3", "button", ".ui-btn", ".v2-tile-name", ".v2-cost"]) {
      expect(css, s).not.toMatch(new RegExp(`:where\\(${s.replace(".", "\\.")}\\)\\s*[,{]`));
    }
    // The body font stays the chunky one.
    expect(strip(read("./tokens.css"))).toMatch(/--cr-font:\s*"Lilita One", "Baloo Bhaijaan 2"/);
  });

  it("the licence is listed with the others, and in the game's credits", () => {
    expect(notices).toMatch(/\| Atkinson Hyperlegible[^|]*\| `@fontsource\/atkinson-hyperlegible` [0-9.]+ \| Copyright 2020 Braille Institute of America, Inc\. \| SIL OFL 1\.1 \|/);
    expect(notices).toMatch(/Baloo Bhaijaan 2 \(Arabic, 700 and 800; 500 for sentences/);
    expect(settings).toContain("Atkinson Hyperlegible font: SIL Open Font License 1.1");
    const lic = read("../../node_modules/@fontsource/atkinson-hyperlegible/LICENSE");
    expect(lic).toContain("SIL Open Font License, Version 1.1");
  });
});
