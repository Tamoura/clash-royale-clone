/**
 * Menus that use the whole tablet screen (S28): which screens get them,
 * the stylesheet that lays them out, and the promises around it (phones
 * unchanged, the battle untouched, text one step larger within the
 * text-size scale).
 */
import { describe, expect, it } from "vitest";
// Vitest blanks stylesheet imports, so the files are read from disk (no Node typings here).
// @ts-expect-error -- "node:fs" has no type declarations here; Vitest runs in Node.
import { readFileSync } from "node:fs";
import {
  HOME_WINDOW_VH,
  HOME_WINDOW_VH_UPRIGHT,
  PHONE_WINDOW_MIN,
  PHONE_WINDOW_ROOM,
  TABLET_MENUS,
  TABLET_MIN_H,
  TABLET_MIN_W,
  homeWindowPx,
  homeWindowVh,
  isTabletSize,
  tabletMenus,
} from "./tabletMenus";

const raw = (f: string): string => readFileSync(new URL(f, import.meta.url), "utf8") as string;
const noComments = (css: string): string => css.replace(/\/\*[\s\S]*?\*\//g, "");
const tablet = noComments(raw("./styles/tablet.css"));
const tokens = noComments(raw("./tokens.css"));

/** Every block of an at-rule whose prelude is exactly `head` (e.g. "@media (...)"). */
function blocks(css: string, head: string): string[] {
  const out: string[] = [];
  for (let at = css.indexOf(head + " {"); at >= 0; at = css.indexOf(head + " {", at + 1)) {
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

/** The css with every @-rule block taken out (what applies at every size). */
function outsideAtRules(css: string): string {
  let out = "";
  let i = 0;
  while (i < css.length) {
    const at = css.indexOf("@", i);
    if (at < 0) {
      out += css.slice(i);
      break;
    }
    out += css.slice(i, at);
    const open = css.indexOf("{", at);
    let depth = 1;
    let j = open + 1;
    for (; j < css.length && depth > 0; j++) {
      if (css[j] === "{") depth++;
      else if (css[j] === "}") depth--;
    }
    i = j;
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
      if (i > 0) out[d.slice(0, i).trim()] = d.slice(i + 1).trim().replace(/\s+/g, " ");
    }
  }
  return out;
}

const SIZES = {
  tablets: [
    [768, 1024],
    [820, 1180],
    [1024, 768],
    [1180, 820],
    [1366, 1024],
    [1440, 900],
  ],
  phones: [
    [320, 568],
    [320, 640],
    [360, 740],
    [390, 844],
    [430, 932],
    // On their side: wide, but a phone.
    [844, 390],
    [932, 430],
  ],
} as const;

describe("which screens get the tablet menus", () => {
  it("every tablet and laptop size the owner named, either way up", () => {
    for (const [w, h] of SIZES.tablets) expect(isTabletSize(w, h), `${w}x${h}`).toBe(true);
  });

  it("no phone, upright or on its side", () => {
    for (const [w, h] of SIZES.phones) expect(isTabletSize(w, h), `${w}x${h}`).toBe(false);
  });

  it("the media query says the same as the numbers, here, in the stylesheet and in the page", () => {
    expect(TABLET_MENUS).toBe(`(min-width: ${TABLET_MIN_W}px) and (min-height: ${TABLET_MIN_H}px)`);
    expect(TABLET_MIN_W).toBe(760);
    expect(blocks(tablet, `@media ${TABLET_MENUS}`).length).toBe(1);
    expect(raw("../../index.html")).toContain(`@media ${TABLET_MENUS} {`);
  });

  it("is off where there is no window to ask", () => {
    expect(tabletMenus()).toBe(false);
  });
});

describe("phones see no change", () => {
  it("outside the tablet queries the stylesheet only folds the two columns into one", () => {
    const always = outsideAtRules(tablet).replace(/\s+/g, " ").trim();
    expect(always).toBe(".v2-split, .v2-col { display: contents; } .v2-col > * { flex: none; }");
  });

  it("every other rule sits behind the tablet size", () => {
    const heads = [...tablet.matchAll(/@media ([^{]+)\{/g)].map((m) => m[1].trim());
    expect(heads.length).toBeGreaterThan(0);
    for (const h of heads) expect(h.startsWith(TABLET_MENUS), h).toBe(true);
  });

  it("the page's own first paint keeps the phone column too", () => {
    const page = raw("../../index.html");
    expect(page).toMatch(/#app \{[^}]*width: min\(100vw, max\(52vh, 420px\)\);/);
  });
});

describe("the battle stays exactly as it is", () => {
  it("the text step applies only while no battle is on screen", () => {
    const main = blocks(tablet, `@media ${TABLET_MENUS}`)[0];
    expect(decls(main, ":root:not([data-layout])")["--text-scale-menu"]).toBe("min(1.3, calc(var(--text-scale) + 0.15))");
    // Nothing else in the stylesheet names the battle's own parts.
    expect(tablet).not.toMatch(/#hud|#topbar|\.hud-|data-layout="/);
  });

  it("the canvas only reaches the window's foot between battles", () => {
    const main = blocks(tablet, `@media ${TABLET_MENUS}`)[0];
    expect(decls(main, ":root:not([data-layout]) #stage")).toEqual({ position: "absolute", inset: "0" });
  });

  it("the battle's own text sizes still follow the Settings size alone", () => {
    const hud = noComments(raw("./styles/hud.css"));
    expect(hud).not.toContain("--text-scale-menu");
  });
});

describe("text one step larger, within the text-size scale", () => {
  it("every type token follows the menu scale, which is the Settings size by default", () => {
    expect(decls(tokens, ":root")["--text-scale-menu"]).toBe("var(--text-scale)");
    for (const t of ["--fs-xs", "--fs-sm", "--fs-md", "--fs-lg", "--fs-xl", "--fs-display"]) {
      expect(decls(tokens, ":root")[t], t).toContain("var(--text-scale-menu)");
    }
    expect(decls(tokens, ":root")["--text-scale-display"]).toContain("var(--text-scale-menu)");
    for (const t of ["--fs-xs", "--fs-sm", "--fs-md", "--fs-lg"]) {
      expect(decls(tokens, ':root[data-edition="arabic"]')[t], t).toContain("var(--text-scale-menu)");
    }
  });

  it("Normal reads as Large and Large as Larger; Larger stays Larger", () => {
    const step = (s: number): number => Math.min(1.3, s + 0.15);
    expect([1, 1.15, 1.3].map((s) => Math.round(step(s) * 100) / 100)).toEqual([1.15, 1.3, 1.3]);
  });
});

describe("Home's window onto the arena", () => {
  it("is taller on an upright tablet, the same elsewhere", () => {
    expect(homeWindowVh(820, 1180)).toBe(HOME_WINDOW_VH_UPRIGHT);
    expect(homeWindowVh(768, 1024)).toBe(HOME_WINDOW_VH_UPRIGHT);
    expect(homeWindowVh(1024, 768)).toBe(HOME_WINDOW_VH);
    expect(homeWindowVh(1440, 900)).toBe(HOME_WINDOW_VH);
    expect(homeWindowVh(390, 844)).toBe(HOME_WINDOW_VH);
    expect(HOME_WINDOW_VH).toBe(0.38);
  });

  it("the stylesheet sets the same height the arena is framed for", () => {
    const upright = blocks(tablet, `@media ${TABLET_MENUS} and (max-aspect-ratio: 1/1)`).join("\n");
    expect(decls(upright, ".v2-home .home-window:not(.is-strip)").height).toBe(`${Math.round(HOME_WINDOW_VH_UPRIGHT * 100)}vh`);
    // A tablet on its side keeps 38% of its height...
    const main = blocks(tablet, `@media ${TABLET_MENUS}`)[0];
    expect(decls(main, ".v2-home .home-window:not(.is-strip)").height).toBe(`${Math.round(HOME_WINDOW_VH * 100)}vh`);
    // ...and the phone rule it adjusts gives way to the Battle tab (S20).
    const home = noComments(raw("./styles/home.css"));
    expect(decls(home, ".v2-home .home-window").height).toBe(
      `clamp(${PHONE_WINDOW_MIN}px, calc(100dvh - ${PHONE_WINDOW_ROOM}px), ${Math.round(HOME_WINDOW_VH * 100)}dvh)`,
    );
  });

  it("on a phone it gives way to the Battle tab, down to the strip; a tablet keeps its share (S20)", () => {
    // 390 x 844: a shorter window, so Battle, Play a friend under it (S21),
    // the quests, the gifts and the next card all fit. (Changed on purpose
    // from 120 px: Play a friend became a second full-width button.)
    expect(homeWindowPx(390, 844)).toBe(76);
    // 320 x 640 and 375 x 667: the 72 px strip, so the quests still show.
    expect(homeWindowPx(320, 640)).toBe(PHONE_WINDOW_MIN);
    expect(homeWindowPx(375, 667)).toBe(PHONE_WINDOW_MIN);
    // A tall phone keeps more of the arena, never more than 38%.
    expect(homeWindowPx(430, 932)).toBe(932 - PHONE_WINDOW_ROOM);
    expect(homeWindowPx(390, 2000)).toBeCloseTo(2000 * HOME_WINDOW_VH);
    // A phone on its side: the strip.
    expect(homeWindowPx(844, 390)).toBe(PHONE_WINDOW_MIN);
    // Tablets keep their share of the height, either way up.
    expect(homeWindowPx(1024, 768)).toBeCloseTo(768 * HOME_WINDOW_VH);
    expect(homeWindowPx(768, 1024)).toBeCloseTo(1024 * HOME_WINDOW_VH_UPRIGHT);
  });

  it("a phone's Battle tab shows the arena's name and trophy bar in one row (the next arena is on the Trail tab)", () => {
    const home = noComments(raw("./styles/home.css"));
    const phone = blocks(home, "@media (max-width: 759.98px), (max-height: 599.98px)").join("\n");
    expect(decls(phone, ".v2-home .home-window:not(.is-strip) .home-arena-next").display).toBe("none");
    expect(decls(phone, ".v2-home .home-window:not(.is-strip) .v2-arena").display).toBe("grid");
    // The next card's name and its line share a row; isolated, so in the
    // Golden Age the row reads right to left, the name first.
    const goal = decls(phone, ".v2-home .rw-goal .rw-goal__text");
    expect(goal.display).toBe("block");
    expect(goal["unicode-bidi"]).toBe("isolate");
    // Its twin of the tablet size is the same one tabletMenus.ts uses.
    expect(TABLET_MIN_W - 0.02).toBe(759.98);
    expect(TABLET_MIN_H - 0.02).toBe(599.98);
  });
});

describe("the layout", () => {
  const main = blocks(tablet, `@media ${TABLET_MENUS}`)[0];

  it("the arena canvas and the menus span the window", () => {
    expect(decls(main, "#app").width).toBe("100%");
    expect(decls(main, ".home-shell").width).toBe("100%");
    expect(decls(main, ".v2-screen").width).toBe("100%");
  });

  it("two real columns, each scrolling on its own for the deck and the collection", () => {
    expect(decls(main, ".v2-split").display).toBe("grid");
    expect(decls(main, ".v2-col").display).toBe("flex");
    expect(decls(main, ".v2-split--scroll > .v2-col")["overflow-y"]).toBe("auto");
  });

  it("columns use logical order, so the Golden Age mirrors them (no left or right anywhere)", () => {
    expect(tablet).not.toMatch(/(^|[^-])(left|right)\s*:/m);
    expect(tablet).not.toMatch(/margin-left|margin-right|padding-left|padding-right|float:/);
  });

  it("Edit sits under the deck's cards and never scrolls out of sight", () => {
    expect(decls(main, ".v2-col .v2-deck")["grid-template-areas"]).toBe('"title" "slots" "tiles" "tools"');
    const tools = decls(main, ".v2-col .v2-deck .v2-deck-tools");
    expect(tools["grid-area"]).toBe("tools");
    expect(tools.position).toBe("sticky");
    expect(tools.bottom).toBe("0");
    expect(decls(main, ".v2-col .v2-deck .v2-deck-tools .ui-btn")["min-height"]).toBe("56px");
  });

  it("the deck's pictures may get shorter (tileFit.ts) so its last row never ends under the pinned Edit", () => {
    const art = decls(main, ".v2-col .v2-deck .v2-grid--deck .v2-tile-art");
    expect(art["aspect-ratio"]).toBe("1 / var(--tile-art, 1)");
    // An aspect-ratio box would otherwise never get shorter than its picture.
    expect(art["min-height"]).toBe("0");
    expect(art.overflow).toBe("hidden");
    expect(decls(main, ".v2-col .v2-deck .v2-grid--deck .v2-tile-art canvas")["object-fit"]).toBe("cover");
    // Home asks for it on the Cards tab's deck, against the pinned Edit row.
    expect(raw("./screens/home.ts")).toMatch(/keepFitted\(\[a, grid\], \(\) => fitTileArt\(grid, pinnedButtonTop\(a, tools\), DECK_COLUMN_ART_MIN, a\)\)/);
  });

  it("an upright tablet shows the deck three a row, as big as the collection's cards; on its side four", () => {
    const upright = blocks(tablet, `@media ${TABLET_MENUS} and (max-aspect-ratio: 1/1)`).join("\n");
    expect(decls(upright, ".v2-split--cards .v2-col--a .v2-grid--deck")["grid-template-columns"]).toBe("repeat(3, minmax(0, 1fr))");
    const side = blocks(tablet, `@media ${TABLET_MENUS} and (min-aspect-ratio: 1/1)`).join("\n");
    expect(side).not.toContain(".v2-grid--deck");
    expect(main).not.toMatch(/\.v2-grid--deck\s*\{[^}]*grid-template-columns/);
  });

  it("the Gifts screen keeps a sensible width (the chest slots it replaced are gone)", () => {
    expect(decls(main, ".rw-gift-room")["max-width"]).toBe("920px");
    expect(main).not.toContain(".home-chests");
    expect(main).not.toContain(".rw-slots");
  });

  it("on its side the far corners of the arena world fade into the menu colour", () => {
    const side = blocks(tablet, `@media ${TABLET_MENUS} and (min-aspect-ratio: 1/1)`).join("\n");
    expect(decls(side, ".home-shell").background).toMatch(/^radial-gradient\( ?ellipse \d+vh \d+vh at 50% \d+vh, transparent/);
  });

  it("the Studio's choices column grows with the menu text, so its picture cards keep whole words", () => {
    // The phone rule (style.css) caps the column beside the preview; the tablet scales that cap.
    const phone = decls(noComments(raw("./style.css")), ".studio-controls")["max-width"];
    expect(phone).toBe("300px");
    expect(decls(main, ".v2-studio .studio-controls")["max-width"]).toBe(`calc(${phone} * var(--text-scale-menu))`);
  });

  it("is the last stylesheet the game loads, so it wins over the phone rules", () => {
    const main = raw("../main.ts") as string;
    const imports = [...main.matchAll(/^import\s+(?:[^;]*?from\s+)?"([^"]+)";/gm)].map((m) => m[1]);
    expect(imports[imports.length - 1]).toBe("./ui/styles/tablet.css");
  });
});
