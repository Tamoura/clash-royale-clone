/**
 * The Cards tab's head on a small phone (320 x 640, measured in the
 * browser; tools/tile-names.mjs checks it): before, the Golden Age's deck
 * slots read "تشك…", the Edit button sat off the left edge (and off the
 * right in Classic at the largest text), and the trophy bar showed
 * "١٬١٥٠ /" with its goal cut away on a hidden second line.
 */
import { describe, expect, it } from "vitest";
// Vitest blanks stylesheet imports, so the files are read from disk (no Node typings here).
// @ts-expect-error -- "node:fs" has no type declarations here; Vitest runs in Node.
import { readFileSync } from "node:fs";

const read = (f: string): string => (readFileSync(new URL(f, import.meta.url), "utf8") as string).replace(/\/\*[\s\S]*?\*\//g, "");
const home = read("./styles/home.css");
const decks = read("./styles/decks.css");

/** Every block of an at-rule whose prelude starts with `head`, e.g. "@container (max-width: 20em)". */
function blocks(css: string, head: string): string[] {
  const out: string[] = [];
  for (let at = css.indexOf(head); at >= 0; at = css.indexOf(head, at + 1)) {
    const open = css.indexOf("{", at);
    let depth = 1;
    let i = open + 1;
    for (; i < css.length && depth > 0; i++) {
      if (css[i] === "{") depth++;
      else if (css[i] === "}") depth--;
    }
    out.push(css.slice(open + 1, i - 1));
  }
  return out;
}

/** The declarations of `selector` in a block of rules, merged in order. */
function decls(css: string, selector: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (!m[1].split(",").map((s) => s.trim().replace(/\s+/g, " ")).includes(selector)) continue;
    for (const d of m[2].split(";")) {
      const i = d.indexOf(":");
      if (i > 0) out[d.slice(0, i).trim()] = d.slice(i + 1).trim();
    }
  }
  return out;
}

describe("the deck's head on the Cards tab", () => {
  it("lets the tools (the pace and Edit) move under the title, and Edit under the pace", () => {
    expect(decls(home, ".v2-deck > .v2-section-head")["flex-wrap"]).toBe("wrap");
    const tools = decls(home, ".v2-deck-tools");
    expect(tools["flex-wrap"]).toBe("wrap");
    expect(tools["margin-inline-start"]).toBe("auto");
  });

  it("stacks a slot's number over its name when the slots are narrow, so the name keeps the slot's width", () => {
    const tall = blocks(decks, "@media (min-height: 521px)").join("\n");
    expect(decls(tall, ".dq-slots")["container-type"]).toBe("inline-size");
    // Measured in the switcher's own text size, so bigger text stacks sooner.
    expect(decls(tall, ".dq-slots")["font-size"]).toBe("var(--fs-sm)");
    const narrow = blocks(decks, "@container (max-width: 20em)").join("\n");
    expect(decls(narrow, ".dq-slot")["flex-direction"]).toBe("column");
    expect(decls(narrow, ".dq-slot__name")["max-width"]).toBe("100%");
  });
});

describe("the trophy bar", () => {
  it("puts its number on a dark pill, on one line, readable over the gold fill", () => {
    const pill = decls(home, ".v2-arena .home-road > span");
    expect(pill.background).toMatch(/rgba\(10, 15, 36, 0\.8\d?\)/);
    expect(pill["white-space"]).toBe("nowrap");
  });

  it("drops the goal (not the number) where the bar is short, in each edition's own size", () => {
    expect(decls(home, ".v2-arena .home-road")["container-type"]).toBe("inline-size");
    const classic = blocks(home, "@container (max-width: 9.5em)").join("\n");
    expect(decls(classic, ':root:not([data-edition="arabic"]) .v2-arena .home-road-goal').display).toBe("none");
    const golden = blocks(home, "@container (max-width: 8em)").join("\n");
    expect(decls(golden, ':root[data-edition="arabic"] .v2-arena .home-road-goal').display).toBe("none");
  });

  it("writes the goal in its own part, after the number", () => {
    const src = readFileSync(new URL("./screens/home.ts", import.meta.url), "utf8") as string;
    expect(src).toMatch(/\$\{fmtNum\(meta\.profile\.trophies\)\}\$\{prog\.next \? `<span class="home-road-goal"> \/ \$\{fmtNum\(prog\.next\.trophies\)\}<\/span>`/);
  });
});
