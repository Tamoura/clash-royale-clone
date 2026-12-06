import { describe, expect, it } from "vitest";
// Vitest blanks stylesheet imports, so the file is read from disk (no Node typings here).
// @ts-expect-error -- "node:fs" has no type declarations here; Vitest runs in Node.
import { readFileSync } from "node:fs";
import { icon } from "./icons";
import {
  BANNER_MIN_MS,
  BANNER_SHOW_MS,
  BANNER_STALE_MS,
  BannerQueue,
  PHASE_FADE_IN_MS,
  PHASE_FADE_OUT_MS,
  PHASE_MIN_MS,
  PHASE_OPAQUE_MS,
  PHASE_SHOW_MS,
  PHASE_TOP_FRAC,
  bannerMinMs,
  bannerShowMs,
  BANNER_DETAIL_SIZE,
  phaseBannerTop,
  phasePicture,
} from "./banner";

describe("BannerQueue", () => {
  it("shows a banner at once when the slot is free", () => {
    const q = new BannerQueue();
    expect(q.push("Hello", {}, 0)).toBe("show");
    expect(q.current?.text).toBe("Hello");
    // Once its animation has run, the slot is free again.
    expect(q.push("Again", {}, BANNER_SHOW_MS + 1)).toBe("show");
  });

  it("makes lower and equal priorities wait, in priority order", () => {
    // A phase call is showing: it holds the slot PHASE_MIN_MS (see the
    // phase-call tests below); every other banner holds it BANNER_MIN_MS.
    const q = new BannerQueue();
    q.push("phase", { priority: "phase" }, 0);
    expect(q.push("info 1", { priority: "info" }, 10)).toBe("queued");
    expect(q.push("tip", { priority: "tip" }, 20)).toBe("queued");
    expect(q.push("info 2", { priority: "info" }, 30)).toBe("queued");
    expect(q.push("phase 2", { priority: "phase" }, 40)).toBe("queued");
    expect(q.waiting.map((w) => w.text)).toEqual(["phase 2", "tip", "info 1", "info 2"]);
    // Nothing replaces the current banner before its minimum time.
    expect(q.poll(PHASE_MIN_MS - 1)).toBeNull();
    expect(q.nextPollAt(100)).toBe(PHASE_MIN_MS);
    const t1 = PHASE_MIN_MS;
    expect(q.poll(t1)?.text).toBe("phase 2");
    expect(q.poll(t1 + 10)).toBeNull();
    const t2 = t1 + PHASE_MIN_MS;
    expect(q.poll(t2)?.text).toBe("tip");
    expect(q.poll(t2 + BANNER_MIN_MS)?.text).toBe("info 1");
    expect(q.poll(t2 + 2 * BANNER_MIN_MS)?.text).toBe("info 2");
    expect(q.poll(t2 + 3 * BANNER_MIN_MS)).toBeNull();
    expect(q.nextPollAt(t2 + 3 * BANNER_MIN_MS)).toBeNull();
  });

  it("lets a higher priority pre-empt what is showing", () => {
    const q = new BannerQueue();
    q.push("Tap a card", { priority: "tip" }, 0);
    expect(q.push("Last minute", { priority: "phase" }, 100)).toBe("show");
    expect(q.current?.text).toBe("Last minute");
    // A phase call holds its first PHASE_MIN_MS against everything (this
    // used to let a countdown beat cut in at once; a new match clears the
    // queue before its countdown, so that never mattered in play).
    expect(q.push("3", { priority: "countdown", big: true }, 200)).toBe("queued");
    q.clear();
    q.push("Tap a card", { priority: "tip" }, 0);
    expect(q.push("3", { priority: "countdown", big: true }, 200)).toBe("show");
    // Countdown beats replace each other without waiting.
    expect(q.push("2", { priority: "countdown", big: true }, 300)).toBe("show");
    expect(q.current).toMatchObject({ text: "2", big: true });
    // The pre-empted tip is not resurrected; a lower one still waits.
    expect(q.push("info", {}, 400)).toBe("queued");
  });

  it("collapses duplicates of the showing or a waiting banner", () => {
    const q = new BannerQueue();
    q.push("OVERTIME!", { priority: "phase" }, 0);
    expect(q.push("OVERTIME!", { priority: "phase" }, 50)).toBe("dropped");
    expect(q.push("Keep spending", { priority: "tip" }, 60)).toBe("queued");
    expect(q.push("Keep spending", { priority: "tip" }, 70)).toBe("dropped");
    expect(q.waiting).toHaveLength(1);
    // A duplicate with a stronger claim upgrades the waiting entry.
    expect(q.push("Keep spending", { priority: "phase" }, 80)).toBe("dropped");
    expect(q.waiting[0].priority).toBe("phase");
  });

  it("drops tips that waited too long", () => {
    const q = new BannerQueue();
    q.push("phase", { priority: "phase" }, 0);
    q.push("stale tip", { priority: "tip" }, 10);
    q.push("A phase call", { priority: "phase" }, 20);
    expect(q.poll(PHASE_MIN_MS)?.text).toBe("A phase call");
    expect(q.poll(BANNER_STALE_MS + 100)).toBeNull();
    expect(q.waiting).toHaveLength(0);
  });

  it("clear() empties the slot and the queue", () => {
    const q = new BannerQueue();
    q.push("a", {}, 0);
    q.push("b", {}, 1);
    q.clear();
    expect(q.current).toBeNull();
    expect(q.waiting).toHaveLength(0);
  });
});

const styleCss = readFileSync(new URL("./style.css", import.meta.url), "utf8");

describe("phase calls a 7-year-old can't miss", () => {
  it("stay up at least 3 s, fully visible at least 2 s of it", () => {
    expect(PHASE_SHOW_MS).toBeGreaterThanOrEqual(3000);
    expect(PHASE_OPAQUE_MS).toBeGreaterThanOrEqual(2000);
    expect(PHASE_FADE_IN_MS + PHASE_OPAQUE_MS + PHASE_FADE_OUT_MS).toBe(PHASE_SHOW_MS);
    expect(bannerShowMs({ priority: "phase" })).toBe(PHASE_SHOW_MS);
    expect(bannerShowMs({ priority: "tip" })).toBe(BANNER_SHOW_MS);
    expect(bannerMinMs({ priority: "phase" })).toBe(PHASE_MIN_MS);
    expect(bannerMinMs({ priority: "info" })).toBe(BANNER_MIN_MS);
  });

  it("nothing replaces one in its first 2 s, not even a countdown beat or another phase", () => {
    expect(PHASE_MIN_MS).toBeGreaterThanOrEqual(2000);
    const q = new BannerQueue();
    expect(q.push("OVERTIME!", { priority: "phase", pic: "overtime" }, 0)).toBe("show");
    for (const [text, priority] of [["1", "countdown"], ["Last minute!", "phase"], ["Tip", "tip"], ["Info", "info"]] as const) {
      expect(q.push(text, { priority }, 500)).toBe("queued");
    }
    expect(q.poll(PHASE_MIN_MS - 1)).toBeNull();
    expect(q.current).toMatchObject({ text: "OVERTIME!", pic: "overtime" });
    // After its hold, the strongest waiting banner takes the slot.
    expect(q.poll(PHASE_MIN_MS)?.text).toBe("1");
  });

  it("with nothing waiting, it stays up its full time and then frees the slot", () => {
    const q = new BannerQueue();
    q.push("Last minute!", { priority: "phase", pic: "double" }, 0);
    expect(q.push("Last minute!", { priority: "phase" }, PHASE_SHOW_MS - 1)).toBe("dropped");
    expect(q.push("Hello", {}, PHASE_SHOW_MS)).toBe("show");
  });

  it("the stylesheet's animation lasts PHASE_SHOW_MS and holds fully visible between the fades", () => {
    const rule = /#banner\.phase\.show\s*\{\s*animation:\s*phaseBanner\s+([\d.]+)s/.exec(styleCss);
    expect(rule).not.toBeNull();
    expect(Number(rule![1]) * 1000).toBe(PHASE_SHOW_MS);
    for (const name of ["phaseBanner", "phaseBannerStill"]) {
      const body = new RegExp(`@keyframes ${name} \\{([\\s\\S]*?)\\n\\}`).exec(styleCss)![1];
      const stops = [...body.matchAll(/([\d.]+)%\s*\{([^}]*)\}/g)].map((m) => ({ at: Number(m[1]), css: m[2] }));
      const opaque = stops.filter((st) => /opacity:\s*1\b/.test(st.css)).map((st) => st.at);
      expect(Math.min(...opaque)).toBeCloseTo((PHASE_FADE_IN_MS / PHASE_SHOW_MS) * 100, 0);
      expect(Math.max(...opaque)).toBeCloseTo(((PHASE_SHOW_MS - PHASE_FADE_OUT_MS) / PHASE_SHOW_MS) * 100, 0);
    }
    // Reduced motion only fades: no scale pop.
    expect(/@keyframes phaseBannerStill \{[^@]*transform/.test(styleCss)).toBe(false);
    expect(styleCss).toMatch(/:root\[data-reduce-motion\] #banner\.phase\.show \{\s*animation-name: phaseBannerStill;/);
  });

  it("sits in the board's upper part, never over the near half where cards are played", () => {
    const board = { y: 135, h: 468 };
    const top = phaseBannerTop(board, 0)!;
    expect(top).toBe(Math.round(135 + 468 * PHASE_TOP_FRAC));
    expect(top).toBeGreaterThanOrEqual(board.y);
    expect(top).toBeLessThan(board.y + board.h * 0.1);
    // In the banner's parent's own coordinates.
    expect(phaseBannerTop(board, 40)).toBe(top - 40);
    expect(phaseBannerTop(null, 0)).toBeNull();
    expect(phaseBannerTop({ y: 0, h: 0 }, 0)).toBeNull();
  });

  it("carry a big picture: two sparks for the last minute, a crown with a clock for overtime", () => {
    const two = phasePicture("double");
    expect(two.match(/pic-spark/g)).toHaveLength(2);
    expect(two).toContain(icon("elixir", "pic-spark"));
    const ot = phasePicture("overtime");
    expect(ot).toContain(icon("crown-filled", "pic-crown"));
    expect(ot).toContain(icon("clock", "pic-clock"));
    for (const html of [two, ot]) expect(html).toContain('aria-hidden="true"');
  });
});

/** The insides of every `@media (prefers-reduced-motion: reduce)` block in a stylesheet. */
function reducedMotionBlocks(css: string): string[] {
  const out: string[] = [];
  const head = /@media \(prefers-reduced-motion: reduce\)\s*\{/g;
  for (let m = head.exec(css); m; m = head.exec(css)) {
    let depth = 1;
    let i = head.lastIndex;
    for (; i < css.length && depth > 0; i++) {
      if (css[i] === "{") depth++;
      else if (css[i] === "}") depth--;
    }
    out.push(css.slice(head.lastIndex, i - 1));
  }
  return out;
}

/** The declarations of `selector` inside a block of rules (comments dropped). */
function declsIn(block: string, selector: string): Record<string, string> | null {
  const css = block.replace(/\/\*[\s\S]*?\*\//g, "");
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (!m[1].split(",").map((s) => s.trim()).includes(selector)) continue;
    const out: Record<string, string> = {};
    for (const decl of m[2].split(";")) {
      const i = decl.indexOf(":");
      if (i > 0) out[decl.slice(0, i).trim()] = decl.slice(i + 1).trim();
    }
    return out;
  }
  return null;
}

describe("banners with the tablet's own reduced-motion setting", () => {
  const tokensCss: string = readFileSync(new URL("./tokens.css", import.meta.url), "utf8");

  it("the global rule they answer still cuts every animation short", () => {
    // If this rule goes away, the full-time stills below are no longer needed.
    expect(reducedMotionBlocks(tokensCss).join("\n")).toMatch(/animation-duration:\s*0\.001ms !important/);
  });

  it("the phase call keeps its full time and only fades, so it reaches full opacity", () => {
    const blocks = reducedMotionBlocks(styleCss).map((b) => declsIn(b, "#banner.phase.show")).filter((d) => d);
    expect(blocks).toHaveLength(1);
    const d = blocks[0]!;
    expect(d["animation-name"]).toBe("phaseBannerStill");
    expect(d["animation-duration"]).toBe(`${PHASE_SHOW_MS / 1000}s !important`);
  });

  it("the countdown (3, 2, 1, FIGHT!) and other banners keep theirs too", () => {
    const blocks = reducedMotionBlocks(styleCss).map((b) => declsIn(b, "#banner.show")).filter((d) => d);
    expect(blocks).toHaveLength(1);
    const d = blocks[0]!;
    expect(d["animation-name"]).toBe("bannerStill");
    expect(d["animation-duration"]).toBe(`${BANNER_SHOW_MS / 1000}s !important`);
    // The in-game setting uses the same still.
    expect(styleCss).toMatch(/:root\[data-reduce-motion\] #banner\.show \{\s*animation-name: bannerStill;/);
    // The normal banner lasts the same time.
    const normal = /#banner\.show\s*\{\s*animation:\s*bannerPop\s+([\d.]+)s/.exec(styleCss);
    expect(Number(normal![1]) * 1000).toBe(BANNER_SHOW_MS);
  });

  it("the stills have no movement, and are fully visible most of their time", () => {
    for (const name of ["bannerStill", "phaseBannerStill"]) {
      const body = new RegExp(`@keyframes ${name} \\{([\\s\\S]*?)\\n\\}`).exec(styleCss)![1];
      expect(body).not.toMatch(/transform/);
      const stops = [...body.matchAll(/([\d.]+)%\s*\{([^}]*)\}/g)].map((m) => ({ at: Number(m[1]), css: m[2] }));
      const opaque = stops.filter((st) => /opacity:\s*1\b/.test(st.css)).map((st) => st.at);
      expect(Math.max(...opaque) - Math.min(...opaque)).toBeGreaterThanOrEqual(60);
    }
  });
});

// Every banner the player reads must come through tr(): a raw string literal
// as the first argument of showBanner( would show English in the Islamic
// edition.
const sources = import.meta.glob<string>(["../**/*.ts", "!../**/*.test.ts"], {
  query: "?raw",
  import: "default",
  eager: true,
});

describe("banner text is translated", () => {
  it("scans the whole src tree", () => {
    const keys = Object.keys(sources);
    expect(keys).toContain("../main.ts");
    expect(keys).toContain("./banner.ts");
    expect(keys.length).toBeGreaterThan(50);
  });

  it("never calls showBanner( with a raw string literal", () => {
    const offenders: string[] = [];
    for (const [file, src] of Object.entries(sources)) {
      src.split("\n").forEach((line, i) => {
        if (/showBanner\(\s*["'`]/.test(line)) offenders.push(`${file}:${i + 1}: ${line.trim()}`);
      });
      // Calls whose literal starts on the next line.
      for (const m of src.matchAll(/showBanner\(\s*\n\s*["'`]/g)) {
        offenders.push(`${file}: ${m[0].replace(/\s+/g, " ")}`);
      }
    }
    expect(offenders).toEqual([]);
  });
});

describe("a banner's smaller lines read comfortably (round 10)", () => {
  const tokens: string = readFileSync(new URL("./tokens.css", import.meta.url), "utf8");
  const banner: string = readFileSync(new URL("./banner.ts", import.meta.url), "utf8");

  it("are never under the body text's size: a show-me clip's tip was 12.9 to 13.9 px on a phone", () => {
    expect(BANNER_DETAIL_SIZE).toBe("max(0.55em, var(--fs-md))");
    // The body text: 16 px, 18 px in the Golden Age, before the text setting grows it.
    const md = [...tokens.matchAll(/--fs-md: calc\((\d+)px \* var\(--text-scale-menu\)\)/g)].map((m) => Number(m[1]));
    expect(md).toEqual([16, 18]);
    // A tip or info banner's head on a 390 px phone (6vw), and its line before and after.
    const head = Math.min(28, Math.max(22, 0.06 * 390));
    expect(head * 0.55).toBeLessThan(13);
    expect(Math.max(head * 0.55, md[0])).toBeGreaterThanOrEqual(16);
    // The drawing uses it for every line under a head (a phase call sizes its own in CSS).
    expect(banner).toContain("if (!item.pic) sub.style.fontSize = BANNER_DETAIL_SIZE;");
    expect(banner).not.toContain('"0.55em"');
  });
});
