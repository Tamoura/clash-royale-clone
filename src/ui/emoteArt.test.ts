/**
 * The drawn emotes (S08): one picture each, drawn by us in the inked style,
 * written as SVG and painted on the battle bubble's canvas from the same
 * shapes; kind pictures only (no face, no writing), and nothing that could
 * read as a crescent or a star.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import artSource from "./emoteArt.ts?raw";
import { PASS_EMOTES } from "../meta/pass";
import { EMOTES } from "./emotes";
import { EMOTE_BUBBLE, paintBubble } from "../render3d/scene/fx/pool";
import {
  BUBBLE_SKIN,
  EMOTE_ARTS,
  EMOTE_BOX,
  INK,
  drawEmote,
  emoteLayers,
  emoteSvg,
  isEmoteArt,
  type EmoteArt,
  type EmoteCanvas,
  type Layer,
} from "./emoteArt";

const both = [false, true] as const;

/** Every circle (and ellipse, by its larger radius) of a picture, in drawing order, with its layer's turn. */
function circles(layers: Layer[]): { x: number; y: number; r: number; fill: string; rot: boolean }[] {
  const out: { x: number; y: number; r: number; fill: string; rot: boolean }[] = [];
  for (const l of layers) {
    for (const p of l.p) {
      if ("c" in p) out.push({ x: p.c[0], y: p.c[1], r: p.c[2], fill: p.fill ?? p.line ?? "", rot: !!l.rot });
      if ("e" in p) out.push({ x: p.e[0], y: p.e[1], r: Math.max(p.e[2], p.e[3]), fill: p.fill ?? "", rot: !!l.rot });
    }
  }
  return out;
}

/**
 * A later circle `b` leaves a crescent of an earlier `a` when it covers a's
 * middle but not all of it (off its centre).
 */
function bites(a: { x: number; y: number; r: number }, b: { x: number; y: number; r: number }): boolean {
  const d = Math.hypot(a.x - b.x, a.y - b.y);
  return d < b.r && d + a.r > b.r + 1e-9 && d > 0.05 * a.r;
}

describe("the drawn emotes", () => {
  it("draws every picture the battle tray and the Crown Pass use", () => {
    for (const art of EMOTES) if (art) expect(EMOTE_ARTS).toContain(art);
    for (const e of PASS_EMOTES) expect(EMOTE_ARTS).toContain(e.art);
    expect(new Set(EMOTE_ARTS).size).toBe(EMOTE_ARTS.length);
    expect(EMOTE_ARTS).toHaveLength(11);
    for (const art of EMOTE_ARTS) expect(isEmoteArt(art)).toBe(true);
    for (const junk of ["", "x", "length", "__proto__", 7, null]) expect(isEmoteArt(junk)).toBe(false);
  });

  it("writes each one as a 48-box SVG with an ink outline, hidden from screen readers", () => {
    for (const golden of both) {
      for (const art of EMOTE_ARTS) {
        const svg = emoteSvg(art, golden);
        expect(svg.startsWith(`<svg class="emote-art" viewBox="0 0 ${EMOTE_BOX} ${EMOTE_BOX}" aria-hidden="true"`), art).toBe(true);
        expect(svg, art).toContain(`stroke="${INK}"`);
        expect(svg).not.toMatch(/NaN|undefined/);
      }
    }
  });

  it("is drawn, not written: no text, no letters, no emoji", () => {
    for (const golden of both) {
      for (const art of EMOTE_ARTS) {
        const svg = emoteSvg(art, golden);
        expect(svg).not.toMatch(/<text|<image|<foreignObject|href=/);
        expect(svg).not.toMatch(/[؀-ۿ]|\p{Extended_Pictographic}/u);
      }
    }
    expect(artSource).not.toMatch(/\p{Extended_Pictographic}/u);
  });

  it("makes no crescent: no arcs in a path, and no circle covers the middle of another colour's without covering it all", () => {
    for (const golden of both) {
      for (const art of EMOTE_ARTS) {
        for (const l of emoteLayers(art, golden)) for (const p of l.p) if ("d" in p) expect(p.d, art).not.toMatch(/[Aa]/);
        const cs = circles(emoteLayers(art, golden));
        cs.forEach((a, i) => {
          for (const b of cs.slice(i + 1)) {
            if (a.fill === b.fill || a.rot || b.rot) continue;
            expect(bites(a, b), `${art}: a ${b.fill} circle bites a ${a.fill} one`).toBe(false);
          }
        });
      }
    }
    // The guard itself works: a disc half over another's middle leaves a crescent.
    expect(bites({ x: 24, y: 24, r: 10 }, { x: 28, y: 22, r: 9 })).toBe(true);
    expect(bites({ x: 24, y: 24, r: 10 }, { x: 24, y: 24, r: 5 })).toBe(false); // the same centre: a ring
    expect(bites({ x: 24, y: 24, r: 4 }, { x: 25, y: 24, r: 9 })).toBe(false); // covered whole
  });

  it("draws no star: wow is a party popper of round confetti, the sun's rays stand apart from it, the rosette has ten round petals", () => {
    // Wow: no curved sparkle at all, only a cone, a stripe, lines and round confetti.
    const wow = emoteLayers("wow", false).flatMap((l) => l.p);
    expect(wow.filter((p) => "d" in p && p.fill).every((p) => !/[QqCc]/.test("d" in p ? p.d : ""))).toBe(true);
    expect(circles(emoteLayers("wow", false)).length).toBeGreaterThanOrEqual(5);
    // The sun: rays start beyond the disc and its outline.
    const sun = emoteLayers("sun", false);
    const disc = circles(sun).find((c) => c.r > 10)!;
    const rays = sun.flatMap((l) => l.p).find((p) => "d" in p && p.line)!;
    const starts = [...("d" in rays ? rays.d : "").matchAll(/M(-?[\d.]+) (-?[\d.]+)/g)].map(([, x, y]) => Math.hypot(Number(x) - disc.x, Number(y) - disc.y));
    expect(starts).toHaveLength(8);
    for (const r of starts) expect(r).toBeGreaterThan(disc.r + 2.5);
    // The rosette: ten petals, all circles.
    const petals = circles(emoteLayers("rosette", false)).filter((c) => c.r > 5 && c.r < 6);
    expect(petals).toHaveLength(10);
  });

  it("tints the Golden Age where it fits, and keeps hands one warm tone in both", () => {
    const colours = (art: EmoteArt, golden: boolean): string => JSON.stringify(emoteLayers(art, golden));
    for (const art of ["cheer", "kite", "rosette", "wave"] as const) expect(colours(art, true), art).not.toBe(colours(art, false));
    const skin = (golden: boolean) => new Set(emoteLayers("wave", golden).flatMap((l) => l.p).map((p) => p.fill ?? p.line).filter((c) => c === "#f2bd8d"));
    expect(skin(true)).toEqual(skin(false));
  });

  it("keeps the kind replacements under the old pass ids, so emotes won stay won", () => {
    expect(PASS_EMOTES.map((e) => e.id)).toEqual(["crown", "clap", "fire", "muscle", "star", "handshake"]);
    const art = Object.fromEntries(PASS_EMOTES.map((e) => [e.id, e.art]));
    expect(art.fire).toBe("kite");
    expect(art.muscle).toBe("rosette");
    expect(art.star).toBe("sun");
    for (const e of PASS_EMOTES) {
      expect(e.name[0].length).toBeGreaterThan(0);
      expect(e.name[1]).toMatch(/[؀-ۿ]/);
    }
  });
});

describe("the bubble's canvas paints the same shapes as the SVG", () => {
  afterEach(() => vi.unstubAllGlobals());

  /** A 2D context that logs what is filled and stroked, and in which colour. */
  function recorder() {
    const log: string[] = [];
    let depth = 0;
    const ctx = {
      fillStyle: "" as unknown,
      strokeStyle: "" as unknown,
      lineWidth: 1,
      lineJoin: "miter" as CanvasLineJoin,
      lineCap: "butt" as CanvasLineCap,
      save: () => void depth++,
      restore: () => void depth--,
      translate: () => undefined,
      rotate: () => log.push("rotate"),
      scale: () => undefined,
      beginPath: () => undefined,
      arc: () => undefined,
      ellipse: () => undefined,
      fill(p: { d: string }) {
        log.push(`fill ${String(this.fillStyle)} ${p.d}`);
      },
      stroke(p: { d: string }) {
        log.push(`stroke ${String(this.strokeStyle)} ${Math.round(this.lineWidth * 100) / 100} ${p.d}`);
      },
    };
    return { ctx: ctx as unknown as EmoteCanvas, log, depth: () => depth };
  }

  class FakePath2D {
    d: string;
    constructor(d = "") {
      this.d = d;
    }
    arc(x: number, y: number, r: number) {
      this.d = `circle ${x} ${y} ${r}`;
    }
    ellipse(x: number, y: number, rx: number, ry: number) {
      this.d = `ellipse ${x} ${y} ${rx} ${ry}`;
    }
  }

  it("one fill or stroke on the canvas for every element of the SVG, in the same colours and order", () => {
    vi.stubGlobal("Path2D", FakePath2D);
    for (const golden of both) {
      for (const art of EMOTE_ARTS) {
        const { ctx, log, depth } = recorder();
        drawEmote(ctx, art, golden, 10, 20, 64);
        expect(depth(), art).toBe(0);
        const painted = log.filter((s) => s !== "rotate");
        const svg = emoteSvg(art, golden);
        const elements = [...svg.matchAll(/<(path|circle|ellipse) [^>]*?(?:fill="([^"]+)")?[^>]*?(?:stroke="([^"]+)")?[^>]*\/>/g)];
        expect(painted.length, art).toBe(elements.length);
        // The colours line up, element by element.
        const svgColours = [...svg.matchAll(/<(?:path|circle|ellipse) ([^>]*)\/>/g)].map(([, attrs]) => {
          const fill = /fill="([^"]+)"/.exec(attrs)![1];
          const stroke = /stroke="([^"]+)"/.exec(attrs)?.[1];
          return fill === "none" ? `stroke ${stroke}` : `fill ${fill}`;
        });
        expect(painted.map((s) => s.split(" ").slice(0, 2).join(" ")), art).toEqual(svgColours);
        // Turned layers turn on the canvas too.
        expect(log.filter((s) => s === "rotate").length).toBe(emoteLayers(art, golden).filter((l) => l.rot).length);
      }
    }
  });

  it("in the battle bubble the hands are deeper and the outline heavier, so they read on the pale card", () => {
    vi.stubGlobal("Path2D", FakePath2D);
    /** WCAG relative luminance of "#rrggbb". */
    const lum = (hex: string): number => {
      const ch = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
      return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
    };
    const contrast = (a: string, b: string): number => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
    expect(contrast(BUBBLE_SKIN, EMOTE_BUBBLE.fill)).toBeGreaterThanOrEqual(3);
    expect(contrast(BUBBLE_SKIN, INK)).toBeGreaterThanOrEqual(3);
    for (const golden of both) {
      for (const art of ["wave", "thumbs", "clap", "handshake"] as const) {
        const tray = recorder();
        drawEmote(tray.ctx, art, golden, 0, 0, 64);
        const bubble = recorder();
        drawEmote(bubble.ctx, art, golden, 0, 0, 64, true);
        // The same shapes, in the same order...
        expect(bubble.log.length, art).toBe(tray.log.length);
        // ...the hands deeper...
        expect(tray.log.some((l) => l.includes("#f2bd8d")), art).toBe(true);
        expect(bubble.log.some((l) => l.includes("#f2bd8d")), art).toBe(false);
        expect(bubble.log.some((l) => l.includes(BUBBLE_SKIN)), art).toBe(true);
        // ...and the ink outlines heavier (the fine ink details, creases and wave marks, keep their width).
        const inkW = (log: string[]) => log.filter((l) => l.startsWith(`stroke ${INK} `)).map((l) => Number(l.split(" ")[2]));
        const t = inkW(tray.log);
        const b = inkW(bubble.log);
        expect(b.length, art).toBe(t.length);
        b.forEach((w, i) => expect(w, art).toBeGreaterThanOrEqual(t[i]));
        expect(b.filter((w, i) => w > t[i]).length, art).toBeGreaterThanOrEqual(3);
      }
    }
    // The bubble itself paints bold.
    const fills: string[] = [];
    const canvasCtx = {
      ...recorder().ctx,
      clearRect: () => undefined,
      lineTo: () => undefined,
      closePath: () => undefined,
      fill(this: { fillStyle: unknown }) {
        fills.push(String(this.fillStyle));
      },
      stroke: () => undefined,
    };
    paintBubble(canvasCtx as unknown as CanvasRenderingContext2D, "wave", false);
    expect(fills[0]).toBe(EMOTE_BUBBLE.fill);
    expect(fills).toContain(BUBBLE_SKIN);
  });

  it("paints nothing, and does not throw, where the browser has no Path2D", () => {
    vi.stubGlobal("Path2D", undefined);
    const { ctx, log, depth } = recorder();
    expect(() => drawEmote(ctx, "heart", false, 0, 0, 64)).not.toThrow();
    expect(log).toEqual([]);
    expect(depth()).toBe(0);
  });
});
