/**
 * The battle scoreboard on a small phone (styles/hud.css): the opponent's
 * name keeps its last word and a friend's animal and number, and in
 * overtime the clock grows no wider than its word, so the name keeps its
 * room. Measured in the browser at 320 x 640: before, overtime squeezed
 * "Duelist Bot" to "D…"; now it keeps 53 px and two lines.
 */
import { describe, expect, it } from "vitest";
// Vitest blanks stylesheet imports, so the file is read from disk (no Node typings here).
// @ts-expect-error -- "node:fs" has no type declarations here; Vitest runs in Node.
import { readFileSync } from "node:fs";

const css: string = readFileSync(new URL("../ui/styles/hud.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

/** The insides of every `@media <query>` block. */
function media(query: string): string[] {
  const out: string[] = [];
  const head = `@media ${query} {`;
  for (let at = css.indexOf(head); at >= 0; at = css.indexOf(head, at + 1)) {
    let depth = 1;
    let i = at + head.length;
    for (; i < css.length && depth > 0; i++) {
      if (css[i] === "{") depth++;
      else if (css[i] === "}") depth--;
    }
    out.push(css.slice(at + head.length, i - 1));
  }
  return out;
}

/** The declarations of `selector` in a block of rules, merged in order. */
function decls(block: string, selector: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of block.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (!m[1].split(",").map((s) => s.trim().replace(/\s+/g, " ")).includes(selector)) continue;
    for (const d of m[2].split(";")) {
      const i = d.indexOf(":");
      if (i > 0) out[d.slice(0, i).trim()] = d.slice(i + 1).trim();
    }
  }
  return out;
}

const ONE_ROW_PHONE = "(max-width: 599px) and (min-aspect-ratio: 47/100)";

describe("the opponent's name on a phone", () => {
  it("takes two lines in the one-row band, where its trophies and badge are hidden", () => {
    const block = media(ONE_ROW_PHONE).join("\n");
    const name = decls(block, ':root[data-layout="tall"] #topbar.v2 .crowns.enemy .pname');
    expect(name["-webkit-line-clamp"]).toBe("2");
    expect(name["line-clamp"]).toBe("2");
    // Those are hidden there, so the second line has its room.
    expect(block).toMatch(/\.crowns\.enemy \.ptrophies[^{]*\{\s*display: none/);
  });

  it("shows a friend's short form (animal and number) there, and the full nickname elsewhere", () => {
    expect(decls(css, "#topbar.v2 .pname-short").display).toBe("none");
    const block = media(ONE_ROW_PHONE).join("\n");
    expect(decls(block, ':root[data-layout="tall"] #topbar.v2 .pname-full').display).toBe("none");
    expect(decls(block, ':root[data-layout="tall"] #topbar.v2 .pname-short').display).toBe("inline");
  });

  it("has room for a friend's whole nickname where the band gives it a row of its own", () => {
    expect(decls(css, ":root[data-layout] #topbar.v2 .crowns.enemy .pname")["max-width"]).toBe("20ch");
    // The longest Classic nickname is 20 letters ("Cheerful Hedgehog 99").
    const oneRow = media("(min-width: 600px), (min-aspect-ratio: 47/100)").join("\n");
    expect(decls(oneRow, ':root[data-layout="tall"] #topbar.v2 .crowns.enemy .pname')["max-width"]).toBe("10ch");
  });
});

describe("the overtime clock on a phone", () => {
  const block = media("(max-width: 599px) and (min-aspect-ratio: 47/100)").join("\n");

  it("is only as wide as its word, kept whole on its own line over the time", () => {
    const clock = decls(block, ':root[data-layout="tall"] #topbar.v2 .clock.overtime');
    expect(clock.width).toBe("min-content");
    expect(clock["min-width"]).toBeUndefined();
    const word = decls(block, ':root[data-layout="tall"] #topbar.v2 .clock.overtime .clock-word');
    expect(word.display).toBe("block");
    expect(word["white-space"]).toBe("nowrap");
  });

  it("on a 320 px phone with bigger text shows only the time, the word kept for screen readers", () => {
    // Measured at 320 x 640, 130% text: the word left "Builder Bot" as "Buil…"; without it the name reads whole.
    const narrow = media("(max-width: 339px) and (min-aspect-ratio: 47/100)").join("\n");
    const word = decls(narrow, ':root[data-layout="tall"]:not([data-text-scale="normal"]) #topbar.v2 .clock.overtime .clock-word');
    expect(word["clip-path"]).toBe("inset(50%)");
    expect(word.position).toBe("absolute");
    expect(word.display).toBeUndefined();
    // Normal text keeps the word (no rule for it).
    expect(narrow).not.toMatch(/data-text-scale="normal"\]\s*#topbar\.v2 \.clock\.overtime \.clock-word/);
  });

  it("reads as one line, word then time, everywhere else", () => {
    expect(decls(css, "#topbar.v2 .clock-word")["margin-inline-end"]).toBe("0.3em");
    expect(decls(css, "#topbar.v2 .clock-word[hidden]").display).toBe("none");
  });
});

describe("the opponent's name keeps whole words (round 10)", () => {
  // Measured in the browser at 320 x 640 with the biggest text: before, the
  // name had 27 px and read "Cycl/er…" (Classic) or «روبو/ت…» (Golden Age);
  // now every computer's, Gatekeeper's, puzzle's and friend's name breaks
  // only between words, and the menu button stays on the screen.
  it("breaks only between words, and is never narrower than its longest word", () => {
    expect(decls(css, ":root[data-layout] #topbar.v2 .crowns.enemy .pname")["overflow-wrap"]).toBe("normal");
    expect(decls(css, ":root[data-layout] #topbar.v2 .crowns.enemy .hud-who")["min-width"]).toBe("min-content");
    // The general rule (your own typed name, which can be anything) still may break anywhere.
    expect(decls(css, ":root[data-layout] #topbar.v2 .pname")["overflow-wrap"]).toBe("anywhere");
  });

  it("the one-row band makes room: with bigger text the clock's sides shrink and your chip drops its shield", () => {
    const block = media(ONE_ROW_PHONE).join("\n");
    const big = ':root[data-layout="tall"]:not([data-text-scale="normal"]) #topbar.v2';
    expect(decls(block, `${big} .clock`)["padding-inline"]).toBe("4px");
    expect(decls(block, `${big} .crowns.player .hud-badge`).display).toBe("none");
    // The crown and its count stay in your chip.
    expect(block).not.toMatch(/\.crowns\.player \.(hud-crown|crown-count)[^{]*\{\s*display: none/);
    const narrow = media("(max-width: 339px) and (min-aspect-ratio: 47/100)").join("\n");
    expect(decls(narrow, ':root[data-layout="tall"] #topbar.v2 .clock')["padding-inline"]).toBe("4px");
    expect(decls(narrow, `${big} .crowns`)["padding-inline-end"]).toBe("4px");
  });
});
