/**
 * The Left-handed switch (S66) mirrors the battle tray: read from the
 * stylesheet. Every mirror rule is scoped to :root[data-hand="left"], so a
 * right-handed child's tray is exactly as it was.
 */
import { describe, expect, it } from "vitest";
// Vitest blanks stylesheet imports, so the files are read from disk (no Node typings here).
// @ts-expect-error -- "node:fs" has no type declarations here; Vitest runs in Node.
import { readFileSync } from "node:fs";

const hudCss: string = readFileSync(new URL("../ui/styles/hud.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const styleCss: string = readFileSync(new URL("../ui/style.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

/** The declarations of every top-level rule whose selector list holds exactly `selector`, merged in order. */
function decls(sheet: string, selector: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of sheet.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (!m[1].split(",").map((s) => s.trim().replace(/\s+/g, " ")).includes(selector)) continue;
    for (const d of m[2].split(";")) {
      const i = d.indexOf(":");
      if (i > 0) out[d.slice(0, i).trim()] = d.slice(i + 1).trim().replace(/\s+/g, " ");
    }
  }
  return out;
}

const hudSrc: string = readFileSync(new URL("./hud.ts", import.meta.url), "utf8");
const settingsSrc: string = readFileSync(new URL("../ui/screens/settings.ts", import.meta.url), "utf8");

const TALL_L = ':root[data-hand="left"]:not([data-layout="wide"])';
const WIDE_L = ':root[data-hand="left"][data-layout="wide"]';

describe("Left-handed: the tall tray's mirror", () => {
  it("KING at the left end, Next and the chat bubble's column at the right; the right-handed tray is the reverse", () => {
    const base = decls(hudCss, "#hud.v2");
    expect(base["grid-template-columns"]).toBe("var(--nw) auto var(--kw)");
    expect(base["grid-template-areas"]).toBe('"side elixir elixir" "side hand king"');
    const left = decls(hudCss, `${TALL_L} #hud.v2`);
    expect(left["grid-template-columns"]).toBe("var(--kw) auto var(--nw)");
    expect(left["grid-template-areas"]).toBe('"elixir elixir side" "king hand side"');
  });

  it("Next's arrow points into the hand from the other side, and the chat bubble's tail turns round", () => {
    expect(decls(hudCss, "#hud.v2 .hud-next-arrow").right).toBe("-9px");
    const arrow = decls(hudCss, `${TALL_L} #hud.v2 .hud-next-arrow`);
    expect(arrow).toMatchObject({ right: "auto", left: "-9px" });
    expect(arrow.transform).toContain("scaleX(-1)");
    expect(decls(hudCss, ".hud-v2 .emote-bar .emote-toggle")["border-radius"]).toBe("10px 10px 10px 3px");
    expect(decls(hudCss, `${TALL_L} .hud-v2 .emote-bar .emote-toggle`)["border-radius"]).toBe("10px 10px 3px 10px");
  });

  it("KING's 'Charging' bubble opens toward the hand: leftward at the right end, rightward at the left end", () => {
    expect(decls(hudCss, "#hud.v2 .hud-ability-bubble").right).toBe("-4px");
    expect(decls(hudCss, `${TALL_L} #hud.v2 .hud-ability-bubble`)).toMatchObject({ right: "auto", left: "-4px" });
    expect(decls(hudCss, `${TALL_L} #hud.v2 .hud-ability-bubble::after`)).toMatchObject({ right: "auto", left: "20px" });
  });

  it("the Sparks hint's two ends swap, so 'start' stays the end by the side column", () => {
    expect(decls(hudCss, '#hud.v2 .sparks-hint[data-spot="start"]').left).toBe("8px");
    expect(decls(hudCss, `${TALL_L} #hud.v2 .sparks-hint[data-spot="start"]`)).toMatchObject({ left: "auto", right: "8px" });
    expect(decls(hudCss, `${TALL_L} #hud.v2 .sparks-hint[data-spot="end"]`)).toMatchObject({ right: "auto", left: "8px" });
  });

  it("the chat faces open beside the side column, toward the hand, on its own side", () => {
    const beside = "calc(100% + var(--tray-gap))";
    expect(decls(hudCss, ':root:not([data-layout="wide"]) .hud-v2 .emote-tray').left).toBe(beside);
    expect(decls(hudCss, `${TALL_L} .hud-v2 .emote-tray`)).toMatchObject({ left: "auto", right: beside });
  });
});

describe("Left-handed: the wide layout's panels swap sides", () => {
  it("the hand panel on the left, the clock and scores on the right at the screen's edge", () => {
    expect(decls(hudCss, ':root[data-layout="wide"] #hud.v2')["inset-inline-end"]).toBe("max(var(--hug), env(safe-area-inset-right))");
    expect(decls(hudCss, `${WIDE_L} #hud.v2`)).toMatchObject({
      "inset-inline-end": "auto",
      "inset-inline-start": "max(var(--hug), env(safe-area-inset-left))",
    });
    expect(decls(hudCss, `${WIDE_L} #topbar`)["inset-inline"]).toBe("auto max(var(--hug), env(safe-area-inset-right))");
    expect(decls(hudCss, `${WIDE_L} #topbar .clock`)["justify-self"]).toBe("end");
  });

  it("KING and the chat bubble low in the right panel; Charging opens toward the board; the faces open toward it too", () => {
    expect(decls(hudCss, `${WIDE_L} #hud.v2 .hud-ability`)["inset-inline"]).toBe("auto calc(max(var(--hug), env(safe-area-inset-right)) + 6px)");
    expect(decls(hudCss, `${WIDE_L} #hud.v2 .hud-ability-bubble`)).toMatchObject({ left: "auto", right: "-4px" });
    const bar = decls(hudCss, `${WIDE_L} .hud-v2 .emote-bar`);
    expect(bar).toMatchObject({ "inset-inline-start": "auto", "flex-direction": "row" });
    expect(bar["inset-inline-end"]).toBe("max(var(--hug), env(safe-area-inset-right))");
    // DOM order is faces then bubble: a plain row puts the bubble at the screen's edge.
    expect(decls(hudCss, ':root[data-layout="wide"] .hud-v2 .emote-bar')["flex-direction"]).toBe("row-reverse");
  });

  it("every mirror rule is for the left hand only", () => {
    for (const m of hudCss.matchAll(/([^{}]+)\{[^{}]*\}/g)) {
      const sel = m[1].trim();
      if (sel.includes("data-hand")) expect(sel, sel).toMatch(/data-hand="left"/);
    }
    expect(styleCss).not.toContain("data-hand");
  });
});

describe("Left-handed: the line under the Settings switch is true in both layouts", () => {
  type Side = "left" | "right";
  /** Where KING and Next sit in the tall tray: the ends of its bottom row ("side" is Next's column). */
  const tallEnds = (areas: string): { king: Side; next: Side } => {
    const row = [...areas.matchAll(/"([^"]+)"/g)].pop()![1].split(/\s+/);
    const end = (area: string): Side => (row.indexOf(area) === 0 ? "left" : row.lastIndexOf(area) === row.length - 1 ? "right" : (null as never));
    return { king: end("king"), next: end("side") };
  };
  /** A wide-layout box's side from its inline insets (the HUD is laid out left to right in both editions). */
  const wideSide = (d: Record<string, string>): Side => {
    if (d["inset-inline"]) return d["inset-inline"].startsWith("auto") ? "right" : "left";
    if (d["inset-inline-start"] && d["inset-inline-start"] !== "auto") return "left";
    return "right";
  };

  it("says KING and Next swap sides (and nothing about which side), in both editions", () => {
    const m = /"leftHanded",\s*tr\("([^"]+)", "([^"]+)"\)/.exec(settingsSrc);
    expect(m?.[1]).toBe("KING and Next swap sides.");
    expect(m?.[2]).toBe("يتبادل زر الملك والتالية مكانيهما.");
    // The tray's own labels, so a child can find the two things the line names.
    expect(hudSrc).toContain('tr("KING", "الملك")');
    expect(hudSrc).toContain('tr("Next", "التالية")');
  });

  it("a phone or an upright tablet: KING goes from the right end to the left, Next from the left to the right", () => {
    const right = tallEnds(decls(hudCss, "#hud.v2")["grid-template-areas"]);
    const left = tallEnds(decls(hudCss, `${TALL_L} #hud.v2`)["grid-template-areas"]);
    expect(right).toEqual({ king: "right", next: "left" });
    expect(left).toEqual({ king: "left", next: "right" });
  });

  it("a screen on its side: the hand panel with Next goes from the right to the left, KING from the left to the right", () => {
    // Next sits in the hand panel (#hud.v2); KING is pinned on its own (.hud-ability).
    const right = {
      king: wideSide(decls(hudCss, ':root[data-layout="wide"] #hud.v2 .hud-ability')),
      next: wideSide(decls(hudCss, ':root[data-layout="wide"] #hud.v2')),
    };
    const left = {
      king: wideSide({ ...decls(hudCss, ':root[data-layout="wide"] #hud.v2 .hud-ability'), ...decls(hudCss, `${WIDE_L} #hud.v2 .hud-ability`) }),
      next: wideSide({ ...decls(hudCss, ':root[data-layout="wide"] #hud.v2'), ...decls(hudCss, `${WIDE_L} #hud.v2`) }),
    };
    expect(right).toEqual({ king: "left", next: "right" });
    expect(left).toEqual({ king: "right", next: "left" });
  });
});
