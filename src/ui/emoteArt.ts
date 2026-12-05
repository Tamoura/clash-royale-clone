/**
 * The emotes, drawn (S08): our own pictures in the game's inked toy style
 * (flat colours, a dark ink outline, round friendly shapes, as in icons.ts),
 * so an emote looks the same on every tablet and like the rest of the game.
 * They replace the tablet's own emoji, which looked different on every
 * device.
 *
 * Hands, things and signs only: a wave, a thumbs up, a sparkle burst (wow),
 * a heart and a raised banner (cheer) in battle; a crown, clapping hands, a
 * kite, a rosette, a sun and a handshake on the Crown Pass. Never a face (no
 * laughing, crying or angry face, no king's or troop's face), no writing,
 * no crescent and no star (the sparkles are four-pointed twinkles, the sun
 * has round rays standing apart from it, the rosette ten round petals).
 *
 * One drawing, two painters: each picture is a list of layers of simple
 * shapes (SVG path data, circles, ellipses) on a 48 x 48 box. emoteSvg()
 * writes it as inline SVG for the emote tray and the Crown Pass, and
 * drawEmote() paints the very same shapes on the battle bubble's canvas
 * (render3d/scene/fx/pool.ts), so the two can never drift apart.
 *
 * A layer is drawn as one silhouette: every piece's ink first, then every
 * piece's colour, so the pieces of a hand (palm, fingers, thumb) share one
 * outline. Circles are circles (never arcs in a path), and no circle covers
 * the middle of an earlier one of another colour, so no shape can make a
 * crescent (ui/emoteArt.test.ts checks every picture).
 *
 * The Golden Age tints them where it fits: teal cuffs with a gold band, a
 * teal banner on a brass pole, a teal and saffron kite, turquoise and coral
 * jewels. Hands are the same warm tone in both editions.
 */

/** Every drawn emote. */
export type EmoteArt =
  | "wave"
  | "thumbs"
  | "wow"
  | "heart"
  | "cheer"
  | "crown"
  | "clap"
  | "kite"
  | "rosette"
  | "sun"
  | "handshake";

export const EMOTE_ARTS: readonly EmoteArt[] = [
  "wave",
  "thumbs",
  "wow",
  "heart",
  "cheer",
  "crown",
  "clap",
  "kite",
  "rosette",
  "sun",
  "handshake",
];

/** The box every picture is drawn on. */
export const EMOTE_BOX = 48;

/** The ink every outline uses (as in icons.ts). */
export const INK = "#1a1030";
/** The default outline width, on the 48 box. */
const OUTLINE = 2.3;
const SKIN = "#f2bd8d";
/**
 * The battle bubble draws the pictures about 12 px tall on a phone, on a
 * pale card (#f2ebdd): there the hands take a deeper warm tone (3.3:1
 * against the card, 4.6:1 against the ink) and a heavier outline, so a
 * wave or a thumbs up never melts into the card. The tray keeps SKIN.
 */
export const BUBBLE_SKIN = "#b86f3c";
/** How much heavier the outline is in the bubble. */
export const BUBBLE_INK = 1.7;
const WHITE = "#fffaf0";

/** A circle (cx, cy, r) or an ellipse (cx, cy, rx, ry); everything else is SVG path data. */
type Shape = { d: string } | { c: readonly [number, number, number] } | { e: readonly [number, number, number, number] };

/** A filled shape (`fill`), or a coloured line `w` wide (`line`). */
export type Piece = Shape & { fill?: string; line?: string; w?: number };

export interface Layer {
  /** Drawn as one silhouette: every piece's ink, then every piece's colour. */
  p: readonly Piece[];
  /** Outline width; 0 draws no outline (ink details, glints). */
  ink?: number;
  /** Turn the layer `deg` degrees about (x, y). */
  rot?: readonly [number, number, number];
}

interface Tints {
  cuff: string;
  band: string;
  heart: string;
  spark: readonly [string, string, string];
  flag: string;
  stripe: string;
  pole: string;
  knob: string;
  gold: string;
  goldDk: string;
  jewels: readonly [string, string, string];
  kite: readonly [string, string];
  bows: readonly [string, string];
  petal: string;
  ribbon: string;
  centre: string;
  sun: string;
  glow: string;
  cuff2: string;
}

const CLASSIC: Tints = {
  cuff: "#3fae6a",
  band: "#2b7d4b",
  heart: "#ff4f6d",
  spark: ["#ffd23f", "#ff8fb8", "#56cfe8"],
  flag: "#ff7a3d",
  stripe: "#ffd23f",
  pole: "#a0612f",
  knob: "#ffd23f",
  gold: "#ffc83d",
  goldDk: "#e39a1e",
  jewels: ["#ff4f6d", "#45b8f0", "#4cc46f"],
  kite: ["#ff5a4e", "#ffd23f"],
  bows: ["#45b8f0", "#ff5a4e"],
  petal: "#8f63f2",
  ribbon: "#6c43cf",
  centre: "#ffd23f",
  sun: "#ffc83d",
  glow: "#ffe48f",
  cuff2: "#ff8a3d",
};

/** The Golden Age's tints: teal and saffron, brass and turquoise. */
const GOLDEN: Tints = {
  cuff: "#1f8f86",
  band: "#f2c14e",
  heart: "#e0435d",
  spark: ["#f2c14e", "#2bb3a3", "#e8715a"],
  flag: "#1f9e8f",
  stripe: "#f2c14e",
  pole: "#b8862a",
  knob: "#f2c14e",
  gold: "#f2c14e",
  goldDk: "#c9953a",
  jewels: ["#2bb3a3", "#e8715a", "#2bb3a3"],
  kite: ["#1f9e8f", "#f0b84a"],
  bows: ["#e8715a", "#f0b84a"],
  petal: "#1f9e8f",
  ribbon: "#145c57",
  centre: "#f2c14e",
  sun: "#f5a524",
  glow: "#ffd27a",
  cuff2: "#c8643c",
};

const r2 = (n: number): number => Math.round(n * 100) / 100;
const fill = (d: string, f: string): Piece => ({ d, fill: f });
const line = (d: string, color: string, w: number): Piece => ({ d, line: color, w });
const circle = (x: number, y: number, r: number, f: string): Piece => ({ c: [x, y, r], fill: f });

/** A four-pointed twinkle centred at (x, y): points `r` out, sides drawn in to `w`. */
function twinkle(x: number, y: number, r: number, w: number): string {
  const p = (dx: number, dy: number): string => `${r2(x + dx)} ${r2(y + dy)}`;
  return `M${p(0, -r)}Q${p(w, -w)} ${p(r, 0)}Q${p(w, w)} ${p(0, r)}Q${p(-w, w)} ${p(-r, 0)}Q${p(-w, -w)} ${p(0, -r)}Z`;
}

/** A straight line from the angle `deg` (0 = up, clockwise) at radius r0 to r1 about (x, y). */
function ray(x: number, y: number, deg: number, r0: number, r1: number): string {
  const a = (deg * Math.PI) / 180;
  const s = Math.sin(a);
  const c = -Math.cos(a);
  return `M${r2(x + s * r0)} ${r2(y + c * r0)}L${r2(x + s * r1)} ${r2(y + c * r1)}`;
}

/** A sleeve cuff: a band of cloth with a darker stripe, its top-left at (x, y). */
function cuff(x: number, y: number, w: number, h: number, t: Tints, color = t.cuff, rot?: Layer["rot"]): Layer[] {
  return [
    { p: [fill(`M${x} ${y}h${w}v${h}h${-w}z`, color)], rot },
    { p: [line(`M${r2(x + 1.2)} ${r2(y + h * 0.52)}h${r2(w - 2.4)}`, t.band, 1.8)], ink: 0, rot },
  ];
}

/** A mitten hand standing up, its palm's foot at (x, y): `thumb` is -1 (left) or 1 (right). */
function mitten(x: number, y: number, thumb: -1 | 1): Piece[] {
  return [
    fill(`M${x - 7} ${y}V${y - 17}c0-4 3.1-7 7-7s7 3 7 7V${y}z`, SKIN),
    line(`M${x + thumb * 6} ${y - 9}l${thumb * 5} -5.5`, SKIN, 5),
  ];
}

/** The pictures, by name: layers drawn in order. */
function layers(art: EmoteArt, t: Tints): Layer[] {
  switch (art) {
    // ---- Battle emotes ----------------------------------------------------
    case "wave": {
      // An open hand held up and waving, fingers spread, two wave marks beside it.
      const rot = [9, 24, 42] as const;
      return [
        { p: [line("M8.6 7.6q-3.4 5.4-.6 11.4", INK, 2.3), line("M42.4 21.6q2.8 5.8-.8 11.2", INK, 2.3)], ink: 0 },
        {
          p: [
            fill("M15.8 29c0-2.8 2.1-5 4.8-5h7c2.7 0 4.8 2.2 4.8 5v7c0 4.6-3.7 8.2-8.3 8.2s-8.3-3.6-8.3-8.2z", SKIN),
            line("M18.6 26.5L14.2 12.6", SKIN, 4.6),
            line("M22.4 25.6L21.6 8.6", SKIN, 4.6),
            line("M26.4 25.8L29.2 10.4", SKIN, 4.6),
            line("M30.2 28L36.2 17.6", SKIN, 4.6),
            line("M16.4 35L9.6 29.6", SKIN, 4.6),
          ],
          rot,
        },
        ...cuff(17.6, 41.6, 12.8, 6, t, t.cuff, rot),
      ];
    }
    case "thumbs": {
      // A fist, side on, the thumb up; the curled fingers as three creases.
      const rot = [-6, 24, 34] as const;
      return [
        {
          p: [
            fill("M13.5 25c0-2.5 2-4.5 4.5-4.5h12.5c3 0 5.5 2.5 5.5 5.5v9.5c0 3.2-2.6 5.8-5.8 5.8H18c-2.5 0-4.5-2-4.5-4.5z", SKIN),
            line("M19.6 22.5L21.4 8.8", SKIN, 6.8),
          ],
          rot,
        },
        { p: [line("M27.6 26.2h7.4M27.6 31.2h7.4M27.6 36.2h6.6", INK, 2)], ink: 0, rot },
        ...cuff(13, 39, 12, 7, t, t.cuff, rot),
      ];
    }
    case "wow": {
      // A sparkle burst: one big twinkle, two small ones, dots and burst marks.
      const marks = [22.5, 67.5, 112.5, 157.5, 202.5, 247.5, 292.5, 337.5].map((a) => ray(24, 25, a, 16.5, 20.5)).join("");
      return [
        { p: [line(marks, INK, 2.2)], ink: 0 },
        { p: [fill(twinkle(24, 25, 15.5, 3.4), t.spark[0])], ink: 2.4 },
        { p: [fill(twinkle(20.3, 20.6, 3.6, 0.8), WHITE)], ink: 0 },
        { p: [fill(twinkle(39.5, 8.5, 6.2, 1.4), t.spark[1])], ink: 1.8 },
        { p: [fill(twinkle(8.5, 40, 5.4, 1.2), t.spark[2])], ink: 1.8 },
        { p: [circle(40.5, 39, 2.3, t.spark[1]), circle(8.5, 9.5, 2, t.spark[2])], ink: 1.6 },
      ];
    }
    case "heart":
      // A plump heart with a glint.
      return [
        {
          p: [
            fill(
              "M24 42.5C14.3 35.6 7 29.3 7 20.6c0-5.3 4-9.3 9-9.3 3.6 0 6.3 1.9 8 5 1.7-3.1 4.4-5 8-5 5 0 9 4 9 9.3 0 8.7-7.3 15-17 21.9z",
              t.heart,
            ),
          ],
          ink: 2.5,
        },
        { p: [line("M12.6 23.2c-.6-3.6 1.3-6.8 4.4-7.8", WHITE, 2.8)], ink: 0 },
      ];
    case "cheer":
      // A banner held high: a plain swallow-tailed pennant on a pole, waving.
      return [
        { p: [line("M30.5 3.6l1.6-2.6M37.2 4.2l2.6-2M42.6 9.6l2.8-.4", INK, 2)], ink: 0 },
        { p: [line("M14.2 45.5L21.6 7", t.pole, 3.6), circle(21.8, 5.6, 3, t.knob)] },
        { p: [fill("M20.9 10C27.2 7 32.6 12.6 41.4 10l-4.6 7.6 5.6 7.6C33.6 28.2 28 22.2 18 25.4z", t.flag)] },
        { p: [line("M19.6 18.2C25.5 15.4 30.5 19.8 36.2 18.3", t.stripe, 3)], ink: 0 },
      ];
    // ---- Crown Pass emotes ------------------------------------------------
    case "crown":
      // A crown with three round tips and three jewels.
      return [
        {
          p: [
            fill("M9.5 36L6.8 16.8l9.4 7.6L24 12l7.8 12.4 9.4-7.6L38.5 36z", t.gold),
            circle(6.8, 15, 2.9, t.gold),
            circle(24, 10, 2.9, t.gold),
            circle(41.2, 15, 2.9, t.gold),
          ],
        },
        { p: [fill("M8.8 31.5h30.4v7.5H8.8z", t.goldDk)] },
        { p: [circle(16, 35.2, 2.2, t.jewels[0]), circle(24, 35.2, 2.5, t.jewels[1]), circle(32, 35.2, 2.2, t.jewels[2])], ink: 1.5 },
        { p: [line("M13.4 28.6l-1.6-6.8", WHITE, 2)], ink: 0 },
      ];
    case "clap": {
      // Two hands clapping, side on: they swing in from either side and meet
      // in a burst, tipped well over (never upright and pressed together).
      const left = [52, 14, 38] as const;
      const right = [-52, 34, 38] as const;
      return [
        { p: [line("M24 12.6V6.4M18.2 14.4l-3.4-4.6M29.8 14.4l3.4-4.6", INK, 2.3)], ink: 0 },
        { p: mitten(14, 38, -1), rot: left },
        { p: [line("M12 21v6M16 20.6v6.4", INK, 1.6)], ink: 0, rot: left },
        ...cuff(7.5, 37.5, 13, 5.5, t, t.cuff, left),
        { p: mitten(34, 38, 1), rot: right },
        { p: [line("M32 20.6v6.4M36 21v6", INK, 1.6)], ink: 0, rot: right },
        ...cuff(27.5, 37.5, 13, 5.5, t, t.cuff, right),
      ];
    }
    case "kite": {
      // A diamond kite in two colours on its cross spars, its tail with two bows.
      const [a, b] = t.kite;
      const bow = (x: number, y: number, c: string): Piece[] => [
        fill(`M${x - 3.6} ${y - 2.4}L${x} ${y}L${x - 3.6} ${y + 2.4}z`, c),
        fill(`M${x + 3.6} ${y - 2.4}L${x} ${y}L${x + 3.6} ${y + 2.4}z`, c),
      ];
      return [
        { p: [line("M24 33c4.6 3.2-4.2 6.2.4 9.4 2.6 1.8 1.6 3.4-.6 4.6", INK, 1.8)], ink: 0 },
        { p: bow(25.2, 36.6, t.bows[0]), ink: 1.3 },
        { p: bow(23.6, 43, t.bows[1]), ink: 1.3 },
        {
          p: [
            fill("M24 2.5L24 15.5L9 15.5z", a),
            fill("M24 2.5L39 15.5L24 15.5z", b),
            fill("M9 15.5L24 15.5L24 34z", b),
            fill("M24 15.5L39 15.5L24 34z", a),
          ],
          ink: 2.3,
        },
        { p: [line("M24 3.5V33M10.2 15.5h27.6", INK, 1.6)], ink: 0 },
      ];
    }
    case "rosette": {
      // A prize rosette: ten round petals round a gold middle, two ribbon tails.
      const petals: Piece[] = [];
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        petals.push(circle(r2(24 + Math.sin(a) * 11.4), r2(19 - Math.cos(a) * 11.4), 5.2, t.petal));
      }
      return [
        { p: [fill("M18.6 25.5L12 45l5.2-3 4 4.6 5.8-18.4z", t.ribbon), fill("M29.4 25.5L36 45l-5.2-3-4 4.6-5.8-18.4z", t.ribbon)] },
        { p: petals },
        { p: [circle(24, 19, 8.2, t.centre)] },
        { p: [circle(24, 19, 4.2, WHITE)], ink: 0 },
      ];
    }
    case "sun": {
      // A round sun with eight round rays standing apart from it.
      const rays = [0, 45, 90, 135, 180, 225, 270, 315].map((a) => ray(24, 24, a, 16, 20.4)).join("");
      return [
        { p: [line(rays, t.sun, 4.6)] },
        { p: [circle(24, 24, 11.5, t.sun)], ink: 2.5 },
        { p: [circle(24, 24, 6.8, t.glow)], ink: 0 },
        { p: [line("M16.4 21.6c.9-2.9 3.2-5 6-5.5", WHITE, 2.4)], ink: 0 },
      ];
    }
    case "handshake":
      // Two arms rising from either side in their own sleeves, hands clasped
      // in the middle: a thumb on top, the fingers wrapped round.
      return [
        ...cuff(2.5, 34.5, 12.5, 8.5, t, t.cuff, [-38, 9, 39]),
        ...cuff(33, 34.5, 12.5, 8.5, t, t.cuff2, [38, 39, 39]),
        {
          p: [
            line("M12.4 33.4L20 25.6", SKIN, 8.6),
            line("M35.6 33.4L28 25.6", SKIN, 8.6),
            { e: [24, 22.6, 10.4, 7.6], fill: SKIN },
            line("M26.4 15.8L31.4 10.6", SKIN, 4.6),
          ],
        },
        { p: [line("M18.6 18.4c2.4 1.6 2.6 5.4.6 8.2M22.8 17.4c2.4 1.8 2.6 5.8.6 8.8M27 18c2.2 1.8 2.2 5.4.4 8", INK, 1.6)], ink: 0 },
      ];
  }
}

/** The layers of a picture, in the edition's tints. */
export function emoteLayers(art: EmoteArt, golden: boolean): Layer[] {
  return layers(art, golden ? GOLDEN : CLASSIC);
}

export function isEmoteArt(v: unknown): v is EmoteArt {
  return typeof v === "string" && (EMOTE_ARTS as readonly string[]).includes(v);
}

// ---- SVG ------------------------------------------------------------------------

function shapeSvg(s: Piece, attrs: string): string {
  if ("c" in s) return `<circle cx="${s.c[0]}" cy="${s.c[1]}" r="${s.c[2]}"${attrs}/>`;
  if ("e" in s) return `<ellipse cx="${s.e[0]}" cy="${s.e[1]}" rx="${s.e[2]}" ry="${s.e[3]}"${attrs}/>`;
  return `<path d="${s.d}"${attrs}/>`;
}

function layerSvg(l: Layer): string {
  const ink = l.ink ?? OUTLINE;
  let out = "";
  if (ink > 0) {
    for (const s of l.p) out += shapeSvg(s, ` fill="none" stroke="${INK}" stroke-width="${r2((s.line ? s.w ?? 0 : 0) + 2 * ink)}"`);
  }
  for (const s of l.p) {
    out += s.line ? shapeSvg(s, ` fill="none" stroke="${s.line}" stroke-width="${s.w ?? 1}"`) : shapeSvg(s, ` fill="${s.fill ?? "none"}"`);
  }
  return l.rot ? `<g transform="rotate(${l.rot[0]} ${l.rot[1]} ${l.rot[2]})">${out}</g>` : out;
}

/** The picture as inline SVG (a 48 x 48 box, sized by CSS), hidden from screen readers (its button has the name). */
export function emoteSvg(art: EmoteArt, golden: boolean): string {
  return (
    `<svg class="emote-art" viewBox="0 0 ${EMOTE_BOX} ${EMOTE_BOX}" aria-hidden="true" focusable="false">` +
    `<g stroke-linejoin="round" stroke-linecap="round">${emoteLayers(art, golden).map(layerSvg).join("")}</g></svg>`
  );
}

// ---- Canvas ---------------------------------------------------------------------

/** What drawEmote needs of a 2D context (a canvas's, or a test's stand-in). */
export type EmoteCanvas = Pick<
  CanvasRenderingContext2D,
  "save" | "restore" | "translate" | "rotate" | "scale" | "fill" | "stroke" | "beginPath" | "arc" | "ellipse"
> & {
  fillStyle: CanvasRenderingContext2D["fillStyle"];
  strokeStyle: CanvasRenderingContext2D["strokeStyle"];
  lineWidth: number;
  lineJoin: CanvasLineJoin;
  lineCap: CanvasLineCap;
};

/** A shape as a path the canvas can fill or stroke; null where the browser has no Path2D. */
function shapePath(s: Piece): Path2D | null {
  if (typeof Path2D === "undefined") return null;
  if ("d" in s) return new Path2D(s.d);
  const p = new Path2D();
  if ("c" in s) p.arc(s.c[0], s.c[1], s.c[2], 0, Math.PI * 2);
  else p.ellipse(s.e[0], s.e[1], s.e[2], s.e[3], 0, 0, Math.PI * 2);
  return p;
}

/**
 * Paint a picture on a canvas, its box's top-left at (x, y), `size` pixels
 * square: the same shapes, in the same order, as emoteSvg() writes. `bold`
 * (the battle bubble): deeper hands and a heavier outline.
 */
export function drawEmote(ctx: EmoteCanvas, art: EmoteArt, golden: boolean, x: number, y: number, size: number, bold = false): void {
  const skin = (c: string | undefined): string | undefined => (bold && c === SKIN ? BUBBLE_SKIN : c);
  const k = size / EMOTE_BOX;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(k, k);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  for (const l of emoteLayers(art, golden)) {
    ctx.save();
    if (l.rot) {
      ctx.translate(l.rot[1], l.rot[2]);
      ctx.rotate((l.rot[0] * Math.PI) / 180);
      ctx.translate(-l.rot[1], -l.rot[2]);
    }
    const paths = l.p.map(shapePath);
    const ink = (l.ink ?? OUTLINE) * (bold ? BUBBLE_INK : 1);
    if (ink > 0) {
      ctx.strokeStyle = INK;
      l.p.forEach((s, i) => {
        const p = paths[i];
        if (!p) return;
        ctx.lineWidth = (s.line ? s.w ?? 0 : 0) + 2 * ink;
        ctx.stroke(p);
      });
    }
    l.p.forEach((s, i) => {
      const p = paths[i];
      if (!p) return;
      if (s.line) {
        ctx.strokeStyle = skin(s.line)!;
        ctx.lineWidth = s.w ?? 1;
        ctx.stroke(p);
      } else if (s.fill) {
        ctx.fillStyle = skin(s.fill)!;
        ctx.fill(p);
      }
    });
    ctx.restore();
  }
  ctx.restore();
}
