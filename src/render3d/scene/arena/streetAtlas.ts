/**
 * The street's one painted sheet (round 13), drawn in code: walls, roofs,
 * cobbles, awnings, doors, windows, picture signs, cats and washing. One
 * 512 px canvas per edition, painted once and shared by every street mesh.
 *
 * Walls, roofs and cobbles are near-grey (the house's own colour comes from
 * its vertices); everything else is painted in colour. Lit things (windows,
 * shops, signs) are painted as they look with the light on; street.ts turns
 * the light down.
 *
 * Signs carry pictures, never writing. No star, no crescent, no cross: the
 * windows have curtains or a slanted net instead of crossed bars
 * (src/ui/ornaments.test.ts reads this sheet).
 */
import * as THREE from "three";

type G = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const INK = "#1c1430";
export const STREET_ATLAS_W = 512;
export const STREET_ATLAS_H = 576;

/** Every cell with its size in pixels, packed in rows in this order. */
const CELLS = [
  ["wall0", 128, 64], ["wall1", 128, 64], ["wall2", 128, 64], ["wall3", 128, 64],
  ["roof", 128, 64], ["cobble", 128, 64], ["awning0", 128, 64], ["awning1", 128, 64],
  ["awning2", 128, 64], ["shop", 128, 64], ["washing", 128, 64], ["door0", 64, 64], ["door1", 64, 64],
  ["win0", 64, 64], ["win1", 64, 64], ["winCat", 64, 64], ["winPlant", 64, 64], ["winWave", 64, 64], ["winSmall", 64, 64], ["cat0", 64, 64], ["cat1", 64, 64],
  ["plant", 64, 64], ["basket", 64, 64], ["lantern", 64, 64], ["wheel", 64, 64], ["soft", 64, 64], ["streak", 64, 64], ["white", 64, 64], ["clock", 64, 64],
  ["sign0", 96, 96], ["sign1", 96, 96], ["sign2", 96, 96], ["sign3", 96, 96], ["sign4", 96, 96],
  ["sign5", 96, 96], ["sign6", 96, 96], ["sign7", 96, 96], ["bay", 96, 96], ["gate", 64, 96], ["marble", 64, 96],
  ["folk0", 64, 64], ["folk1", 64, 64], ["folk2", 64, 64], ["folk3", 64, 64], ["boat", 128, 64], ["rug", 64, 64], ["water", 64, 64],
] as const;
export type StreetCell = (typeof CELLS)[number][0];
export const SIGNS = 8;

/** Pixel boxes: x, y (from the top), width, height. */
export const CELL_BOX = {} as Record<StreetCell, readonly [number, number, number, number]>;
{
  let x = 0;
  let y = 0;
  for (const [name, w, h] of CELLS) {
    if (x + w > STREET_ATLAS_W) {
      x = 0;
      y += CELLS.find((c) => CELL_BOX[c[0]]?.[1] === y)![2];
    }
    CELL_BOX[name] = [x, y, w, h];
    x += w;
  }
}

/** A cell's place on the texture: u, v of its lower left corner, width, height (a hair inside its edge). */
export function cellUv(name: StreetCell): readonly [number, number, number, number] {
  const [x, y, w, h] = CELL_BOX[name];
  const pad = name === "white" ? 24 : 1.5;
  const [W, H] = [STREET_ATLAS_W, STREET_ATLAS_H];
  return [(x + pad) / W, 1 - (y + h - pad) / H, (w - pad * 2) / W, (h - pad * 2) / H];
}

// --- Little brushes ---------------------------------------------------------

const box = (g: G, x: number, y: number, w: number, h: number, c: string): void => {
  g.fillStyle = c;
  g.fillRect(x, y, w, h);
};
const oval = (g: G, x: number, y: number, rx: number, ry: number, c: string | CanvasGradient, ink = 0): void => {
  g.beginPath();
  g.ellipse(x, y, rx, ry, 0, 0, TAU);
  done(g, c, ink);
};
const done = (g: G, c: string | CanvasGradient, ink: number): void => {
  g.fillStyle = c;
  g.fill();
  if (ink) {
    g.strokeStyle = INK;
    g.lineWidth = ink;
    g.stroke();
  }
};
/** A closed outline through x, y pairs. */
const poly = (g: G, p: readonly number[], c: string, ink = 0): void => {
  g.beginPath();
  for (let i = 0; i < p.length; i += 2) i ? g.lineTo(p[i], p[i + 1]) : g.moveTo(p[0], p[1]);
  g.closePath();
  done(g, c, ink);
};
const line = (g: G, p: readonly number[], w: number, c: string): void => {
  g.beginPath();
  for (let i = 0; i < p.length; i += 2) i ? g.lineTo(p[i], p[i + 1]) : g.moveTo(p[0], p[1]);
  g.strokeStyle = c;
  g.lineWidth = w;
  g.stroke();
};
/** A round-headed opening standing on (x..x+w, y+h). */
const arch = (g: G, x: number, y: number, w: number, h: number, c: string | CanvasGradient, ink = 0): void => {
  g.beginPath();
  g.moveTo(x, y + h);
  g.lineTo(x, y + w / 2);
  g.arc(x + w / 2, y + w / 2, w / 2, Math.PI, 0);
  g.lineTo(x + w, y + h);
  g.closePath();
  done(g, c, ink);
};
const grey = (v: number): string => `rgb(${Math.round(v * 255)},${Math.round(v * 250)},${Math.round(v * 245)})`;

/** A repeatable dice. */
function dice(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (Math.imul(a, 1664525) + 1013904223) >>> 0;
    return a / 4294967296;
  };
}

// --- Walls and ground -------------------------------------------------------

/** Big toy bricks: five courses, some darker, with a lit top edge. */
function bricks(g: G, r: () => number, rows = 5, wide = 32): void {
  box(g, 0, 0, 128, 64, grey(0.56));
  const h = 64 / rows;
  for (let j = 0; j < rows; j++) {
    for (let i = -1; i < 128 / wide; i++) {
      const x = i * wide + (j % 2 ? wide / 2 : 0);
      box(g, x + 1.5, j * h + 1.5, wide - 3, h - 3, grey(0.78 + r() * 0.2));
      box(g, x + 1.5, j * h + 1.5, wide - 3, 2, "rgba(255,255,255,.35)");
      if (r() < 0.2) line(g, [x + 6, j * h + 5, x + 12 + r() * 8, j * h + 7], 1.4, "rgba(20,10,40,.4)"); // a scratch
    }
  }
}

/** Limewash: soft patches, trowel strokes and a hairline crack; `worn`: the bricks show where it fell off. */
function plaster(g: G, r: () => number, worn: boolean): void {
  box(g, 0, 0, 128, 64, grey(0.93));
  for (let i = 0; i < 22; i++) oval(g, r() * 128, r() * 64, 8 + r() * 14, 4 + r() * 5, i % 2 ? "rgba(255,255,255,.16)" : "rgba(60,30,60,.07)");
  line(g, [14, 0, 18, 12, 15, 20, 21, 30], 1.3, "rgba(40,20,40,.45)");
  if (!worn) return;
  poly(g, [74, 64, 72, 50, 84, 44, 90, 34, 108, 36, 116, 48, 128, 50, 128, 64], grey(0.5));
  for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
    const x = 78 + i * 13 + (j % 2) * 6;
    const y = 58 - j * 7;
    if (y > 38 + Math.abs(x - 100) * 0.4) box(g, x, y, 11, 5, grey(0.62 + r() * 0.14));
  }
}

/** Courses of light and dark stone, laid dry. */
function stripes(g: G, r: () => number): void {
  for (let j = 0; j < 6; j++) {
    const h = 64 / 6;
    for (let i = -1; i < 4; i++) {
      const x = i * 36 + (j % 2) * 18;
      box(g, x, j * h, 36, h, grey((j % 2 ? 0.96 : 0.6) + r() * 0.05));
      box(g, x, j * h + 3, 1.5, h - 4, "rgba(30,15,40,.4)");
    }
    box(g, 0, j * h, 128, 1.5, "rgba(30,15,40,.5)");
  }
}

/** Painted boards, one lapping the next. */
function boards(g: G, r: () => number, upright: boolean): void {
  const n = upright ? 9 : 6;
  for (let i = 0; i < n; i++) {
    const s = (upright ? 128 : 64) / n;
    const c = grey(0.86 + r() * 0.13);
    if (upright) {
      box(g, i * s, 0, s, 64, c);
      box(g, i * s, 0, 2, 64, "rgba(20,10,40,.5)");
    } else {
      box(g, 0, i * s, 128, s, c);
      box(g, 0, i * s, 128, 1.6, "rgba(255,255,255,.5)");
      box(g, 0, i * s + s - 2.4, 128, 2.4, "rgba(20,10,40,.42)");
    }
    if (r() < 0.6) line(g, upright ? [i * s + 8, 10 + r() * 20, i * s + 8, 34 + r() * 20] : [r() * 90, i * s + 5, 30 + r() * 90, i * s + 6], 1, "rgba(20,10,40,.22)");
  }
}

/** Round-ended roof tiles in lapping rows. */
function shingles(g: G, r: () => number): void {
  box(g, 0, 0, 128, 64, grey(0.4));
  for (let j = 4; j >= 0; j--) {
    for (let i = -1; i < 9; i++) {
      const x = i * 16 + (j % 2) * 8 + 8;
      const c = grey(0.74 + r() * 0.26);
      box(g, x - 7, j * 12.8 - 6, 14, 13, c);
      oval(g, x, j * 12.8 + 7, 7, 6.5, c);
      line(g, [x - 6, j * 12.8 + 9, x, j * 12.8 + 13, x + 6, j * 12.8 + 9], 1.6, "rgba(20,10,50,.5)");
    }
  }
}

/** Laid slabs: a flat roof's deck. */
function slabs(g: G, r: () => number): void {
  box(g, 0, 0, 128, 64, grey(0.72));
  for (let j = 0; j < 3; j++) for (let i = 0; i < 4; i++) box(g, i * 32 + 1, j * 21.3 + 1, 30, 19.3, grey(0.84 + r() * 0.12));
}

/** Rounded setts, laid in courses; street.ts lays the lamps' light on them. */
function cobbles(g: G, r: () => number): void {
  box(g, 0, 0, 128, 64, grey(0.64));
  for (let j = 0; j < 4; j++) for (let i = -1; i < 6; i++) {
    const x = i * 25.6 + (j % 2) * 12.8;
    const v = 0.74 + r() * 0.24;
    g.beginPath();
    g.roundRect(x + 1.2, j * 16 + 1.2, 23.2, 13.6, 5);
    done(g, grey(v), 0);
    box(g, x + 5, j * 16 + 2.6, 14, 1.8, "rgba(255,255,255,.3)");
  }
}

// --- Cloth, doors, windows --------------------------------------------------

/** A striped awning with a scalloped hem, lit from the shop below. */
function awning(g: G, a: string, b: string): void {
  for (let i = 0; i < 8; i++) {
    const c = i % 2 ? b : a;
    box(g, i * 16, 0, 16, 50, c);
    oval(g, i * 16 + 8, 50, 8, 10, c);
    box(g, i * 16, 0, 1.5, 54, "rgba(20,10,40,.3)");
  }
  const l = g.createLinearGradient(0, 0, 0, 64);
  l.addColorStop(0, "rgba(20,10,50,.35)");
  l.addColorStop(0.6, "rgba(255,210,120,0)");
  l.addColorStop(1, "rgba(255,210,120,.5)");
  g.globalCompositeOperation = "source-atop";
  g.fillStyle = l;
  g.fillRect(0, 0, 128, 64);
  g.globalCompositeOperation = "source-over";
}

/** Light behind glass: a bright heart, honey at the edges. */
function lamplight(g: G, x: number, y: number, r: number): CanvasGradient {
  const l = g.createRadialGradient(x, y, 2, x, y, r);
  l.addColorStop(0, "#ffffff");
  l.addColorStop(0.45, "#fff0d0");
  l.addColorStop(1, "#c98a58");
  return l;
}

/** An open shop front: shelves of wares against the light. */
function shop(g: G, golden: boolean): void {
  box(g, 0, 0, 128, 64, "#3a2230");
  g.fillStyle = lamplight(g, 64, 22, 78);
  g.fillRect(5, 5, 118, 56);
  const wares = golden ? ["#b8642a", "#1f8a80", "#c89a2a", "#7a4a86", "#4f7a3a"] : ["#d08a3a", "#3f9a86", "#8a6ac0", "#c8b040", "#b0607a"];
  for (const [y, n] of [[29, 9], [52, 7]] as const) {
    for (let i = 0; i < n; i++) {
      const x = 14 + (i * 100) / (n - 1);
      const c = wares[(i * 3 + n) % 5];
      if (i % 3 === 0) oval(g, x, y - 5, 5.5, 6, c, 1.6); // a pot
      else if (i % 3 === 1) box(g, x - 4, y - 13, 8, 13, c); // a jar or a bolt of cloth
      else poly(g, [x - 6, y, x + 6, y, x, y - 10], c, 1.6); // a heap
    }
    box(g, 5, y, 118, 3, "#4a2a26");
  }
  for (const x of [0, 123]) box(g, x, 0, 5, 64, "#4a2c2c"); // no posts between: with a shelf they would make crosses
  box(g, 0, 0, 128, 5, "#4a2c2c");
}

/** Washing on a line: shirts, a cloth, socks. */
function washing(g: G): void {
  line(g, [0, 5, 32, 9, 64, 11, 96, 9, 128, 5], 2, "#d8c8a8");
  const shirt = (x: number, c: string): void => poly(g, [x, 9, x + 22, 9, x + 30, 20, x + 24, 25, x + 20, 21, x + 20, 45, x + 2, 45, x + 2, 21, x - 2, 25, x - 8, 20], c, 2);
  shirt(14, "#f0e2c4");
  poly(g, [44, 11, 66, 12, 65, 50, 45, 48], "#d8a040", 2);
  box(g, 45, 26, 20, 5, "#f4e6c8");
  shirt(80, "#6fb8a4");
  for (const x of [112, 120]) poly(g, [x, 8, x + 5, 8, x + 5, 26, x + 9, 32, x, 32], "#c49ad0", 1.5);
}

function door(g: G, golden: boolean, c: string, dark: string): void {
  if (golden) {
    arch(g, 5, 2, 54, 62, "#c9a878", 3);
    arch(g, 11, 9, 42, 55, c, 3);
  } else {
    box(g, 6, 2, 52, 62, INK);
    box(g, 9, 5, 46, 59, "#d8c6b0");
    box(g, 13, 10, 38, 54, c);
    oval(g, 32, 21, 9, 7, "#ffd890", 2); // a lit fanlight
  }
  for (const x of [16, 25, 38, 47]) box(g, x, 30, 1.6, 34, dark);
  box(g, 31, 26, 2, 38, INK);
  for (const x of [27, 37]) oval(g, x, 46, 2, 2, "#ffd880");
}

/** A window with the light on: a round head and a slanted net in the Golden Age, curtains in the toy town. */
function pane(g: G, golden: boolean, net: boolean): void {
  if (golden) {
    arch(g, 5, 1, 54, 62, INK);
    arch(g, 8, 4, 48, 60, "#a8764a");
    arch(g, 13, 10, 38, 53, lamplight(g, 32, 38, 34));
    if (net) {
      g.save();
      g.beginPath();
      g.rect(13, 11, 38, 53);
      g.clip();
      for (let i = -4; i < 9; i++) {
        line(g, [i * 9, 10, i * 9 + 40, 64], 2.4, "#7a4a30");
        line(g, [i * 9 + 24, 10, i * 9 - 16, 64], 2.4, "#7a4a30");
      }
      g.restore();
    }
    return;
  }
  box(g, 3, 1, 58, 62, INK);
  box(g, 6, 4, 52, 56, "#e8d8c0");
  g.fillStyle = lamplight(g, 32, 36, 34);
  g.fillRect(11, 9, 42, 47);
  if (net) {
    // Curtains drawn back.
    poly(g, [11, 9, 28, 9, 20, 34, 11, 46], "#c07a50", 1.6);
    poly(g, [53, 9, 36, 9, 44, 34, 53, 46], "#c07a50", 1.6);
  }
  box(g, 11, 27, 42, 3, "#7a5040");
  box(g, 3, 58, 58, 5, "#d0bca0");
}

const SHADE = "#4a2436";
/** A cat at (x, y = its seat), `k` big, looking out. */
function cat(g: G, x: number, y: number, k: number, c: string, rim = ""): void {
  oval(g, x, y - 10 * k, 9 * k, 11 * k, c);
  oval(g, x, y - 25 * k, 8.5 * k, 7.5 * k, c);
  for (const s of [-1, 1]) poly(g, [x + s * 8 * k, y - 27 * k, x + s * 7.5 * k, y - 38 * k, x + s * 1.5 * k, y - 31 * k], c);
  g.beginPath();
  g.moveTo(x + 7 * k, y - 2 * k);
  g.quadraticCurveTo(x + 20 * k, y - 2 * k, x + 17 * k, y - 17 * k);
  g.lineWidth = 4 * k;
  g.lineCap = "round";
  g.strokeStyle = c;
  g.stroke();
  if (rim) {
    for (const s of [-1, 1]) oval(g, x + s * 3.4 * k, y - 25 * k, 1.5 * k, 1.9 * k, "#ffd860");
    line(g, [x - 8 * k, y - 28 * k, x - 7.5 * k, y - 37 * k, x - 2 * k, y - 32 * k], 1.8, rim);
    line(g, [x - 9 * k, y - 8 * k, x - 7 * k, y - 18 * k], 1.8, rim);
  }
}

/** A neighbour out for the evening: a bell of a robe or a coat, a round head, something on it. */
function folk(g: G, golden: boolean, i: number): void {
  const robe = (golden ? ["#d9a24a", "#2f8a7c", "#8a5a94", "#e6d6b4"] : ["#e0a040", "#3f9a84", "#a07ad0", "#f0dcb8"])[i];
  const skin = ["#c98a5e", "#e0a878", "#a86c46", "#d89a6c"][i];
  const top = (golden ? ["#f4ead2", "#7a4a7e", "#c8602c", "#3f7a5a"] : ["#7a4a2c", "#d8602c", "#3a2a40", "#5a8a4a"])[i];
  const h = i === 3 ? 14 : 0; // the last one is a child
  g.beginPath();
  g.moveTo(16 + h / 3, 62);
  g.quadraticCurveTo(20, 34 + h, 32, 28 + h);
  g.quadraticCurveTo(44, 34 + h, 48 - h / 3, 62);
  g.closePath();
  done(g, robe, 2.5);
  line(g, [20, 54, 44, 54], 3, "rgba(255,255,255,.4)");
  const cover = golden && i === 1; // a scarf over the hair and shoulders
  if (cover) oval(g, 32, 24, 13, 15, top, 2.5);
  oval(g, 32, 22 + h, 9.5, 10, skin, cover ? 0 : 2.5);
  if (!cover) {
    oval(g, 32, 14 + h, 11, 6.5, top, 2.5);
    if (!golden && i === 0) box(g, 18, 15, 28, 3.5, top); // a brim
  }
  for (const x of [28, 36]) oval(g, x, 23 + h, 1.5, 2, INK);
}

// --- Signs: pictures, never writing -----------------------------------------

/** The eight trades: the board's own light (street.ts lays it on the wall and the lights list carries it). */
export const SIGN_COLORS: Readonly<Record<"golden" | "classic", readonly number[]>> = {
  golden: [0xffc050, 0x3fd0b8, 0xffd070, 0xffba68, 0xb89aff, 0x58d8a0, 0xffc040, 0x6fe0d0],
  classic: [0xffc050, 0x4fe0c0, 0xffe070, 0xffbe70, 0xb894ff, 0x7fe08a, 0xffd050, 0x70e0d8],
};
const hex = (c: number): string => `#${c.toString(16).padStart(6, "0")}`;

/** loaf, fish, kite, lamp, shoe, teapot, spices or a cake, jar or a marble: drawn round (48, 50) with an ink edge. */
const PICTURES: ReadonlyArray<(g: G, golden: boolean) => void> = [
  (g) => {
    oval(g, 48, 52, 27, 17, "#d8863a", 4);
    oval(g, 46, 46, 18, 7, "#f0b060");
    for (const x of [36, 48, 60]) line(g, [x - 4, 57, x + 4, 44], 4, "#8a4620");
  },
  (g) => {
    poly(g, [64, 50, 82, 36, 80, 64], "#e8863a", 4);
    oval(g, 44, 50, 25, 15, "#ff9f45", 4);
    line(g, [50, 39, 55, 50, 50, 61], 3, INK);
    oval(g, 32, 46, 3.6, 3.6, INK);
  },
  (g) => {
    line(g, [52, 60, 62, 70, 58, 80, 70, 86], 3, INK);
    poly(g, [46, 14, 70, 38, 50, 68, 26, 40], "#8f6ae0", 4);
    poly(g, [46, 26, 59, 39, 49, 55, 37, 40], "#ffe08a");
    for (const [x, y] of [[62, 71], [66, 83]]) oval(g, x, y, 5, 3, "#f08a3a", 2);
  },
  (g) => {
    line(g, [48, 14, 48, 26], 3, INK);
    poly(g, [32, 40, 48, 22, 64, 40], "#d8a03a", 4);
    poly(g, [35, 40, 61, 40, 56, 72, 40, 72], "#fff6c8", 4);
    line(g, [48, 41, 48, 71], 2.5, "#b07a2a");
    box(g, 36, 71, 24, 8, "#8a5a24");
  },
  (g, golden) => {
    g.beginPath();
    if (golden) {
      g.moveTo(22, 40); // a soft slipper, its toe turned up
      g.lineTo(42, 40);
      g.quadraticCurveTo(58, 56, 80, 38);
      g.quadraticCurveTo(80, 66, 56, 68);
      g.lineTo(22, 66);
    } else {
      g.moveTo(32, 24);
      g.lineTo(54, 24);
      g.lineTo(54, 46);
      g.quadraticCurveTo(76, 48, 78, 68);
      g.lineTo(32, 68);
    }
    g.closePath();
    done(g, "#c8602c", 4);
    box(g, golden ? 22 : 32, golden ? 62 : 64, golden ? 38 : 46, 6, "#5a2c1c");
    if (!golden) for (const y of [32, 40]) line(g, [44, y, 54, y + 3], 3, "#ffe0a0");
  },
  (g) => {
    g.beginPath();
    g.ellipse(68, 50, 11, 12, 0, 0, TAU);
    g.lineWidth = 9;
    g.strokeStyle = INK;
    g.stroke();
    g.lineWidth = 4;
    g.strokeStyle = "#e8b850";
    g.stroke();
    poly(g, [30, 58, 12, 36, 20, 34, 36, 48], "#e8b850", 4);
    oval(g, 48, 54, 22, 18, "#f0c45a", 4);
    oval(g, 42, 48, 9, 5, "#fff0b0");
    oval(g, 48, 33, 11, 5, "#d89a3a", 3);
    oval(g, 48, 26, 4, 4, "#d89a3a", 3);
  },
  (g, golden) => {
    if (golden) {
      for (const [x, c] of [[34, "#d8482a"], [62, "#c8a020"], [48, "#f08a28"]] as const) poly(g, [x - 15, 56, x, 24, x + 15, 56], c, 4);
      poly(g, [16, 56, 80, 56, 68, 76, 28, 76], "#3a8a8a", 4);
    } else {
      poly(g, [28, 52, 68, 52, 62, 76, 34, 76], "#c8864a", 4);
      for (const x of [40, 48, 56]) line(g, [x, 55, x, 74], 2.5, "#8a5228");
      oval(g, 48, 46, 24, 13, "#fbe3ee", 4);
      oval(g, 48, 34, 15, 9, "#fbe3ee", 4);
      oval(g, 48, 24, 5.5, 5.5, "#f0a030", 3);
    }
  },
  (g, golden) => {
    if (golden) {
      box(g, 40, 18, 16, 16, "#a85c34");
      oval(g, 48, 52, 21, 24, "#c8703c", 4);
      oval(g, 48, 20, 13, 5, "#e09a5a", 4);
      line(g, [29, 48, 48, 54, 67, 48], 4, "#ffd890");
    } else {
      oval(g, 48, 50, 25, 25, "#5ad0c8", 4);
      g.beginPath();
      g.moveTo(28, 54);
      g.quadraticCurveTo(44, 26, 52, 50);
      g.quadraticCurveTo(58, 72, 70, 44);
      g.lineWidth = 7;
      g.strokeStyle = "#8a5ae0";
      g.stroke();
      oval(g, 39, 38, 6, 4, "#ffffff");
    }
  },
];

function sign(g: G, i: number, golden: boolean): void {
  const col = SIGN_COLORS[golden ? "golden" : "classic"][i];
  const panel = g.createRadialGradient(48, 44, 6, 48, 48, 50);
  panel.addColorStop(0, "#fffdf0");
  panel.addColorStop(0.5, hex(col));
  panel.addColorStop(1, hex(col));
  const rim = golden ? "#e0a83c" : "#fff0c8";
  if (i % 2) {
    oval(g, 48, 48, 46, 46, INK);
    oval(g, 48, 48, 42, 42, rim);
    oval(g, 48, 48, 36, 36, panel, 2);
  } else if (golden) {
    arch(g, 4, 2, 88, 92, INK);
    arch(g, 8, 6, 80, 84, rim);
    arch(g, 14, 12, 68, 72, panel, 2);
  } else {
    box(g, 3, 5, 90, 86, INK);
    box(g, 7, 9, 82, 78, rim);
    g.fillStyle = panel;
    g.fillRect(13, 15, 70, 66);
  }
  PICTURES[i](g, golden);
}

// --- The sheet ---------------------------------------------------------------

/** What each cell holds, for one edition. */
function painters(golden: boolean): Record<StreetCell, (g: G) => void> {
  const r = dice(golden ? 71 : 29);
  const cloth = golden ? ["#d9962a", "#1f8f86", "#8a5a9a"] : ["#49b295", "#e0ac3a", "#9a78d0"];
  const cream = golden ? "#f3e2c0" : "#fbf2e2";
  const signs = Object.fromEntries(PICTURES.map((_, i) => [`sign${i}`, (g: G) => sign(g, i, golden)])) as Record<`sign${0 | 1 | 2 | 3 | 4 | 5 | 6 | 7}`, (g: G) => void>;
  return {
    ...signs,
    wall0: (g) => (golden ? plaster(g, r, false) : bricks(g, r)),
    wall1: (g) => (golden ? plaster(g, r, true) : boards(g, r, false)),
    wall2: (g) => (golden ? stripes(g, r) : boards(g, r, true)),
    wall3: (g) => (golden ? bricks(g, r, 6, 26) : plaster(g, r, true)),
    roof: (g) => (golden ? slabs(g, r) : shingles(g, r)),
    cobble: (g) => cobbles(g, r),
    awning0: (g) => awning(g, cloth[0], cream),
    awning1: (g) => awning(g, cloth[1], cream),
    awning2: (g) => awning(g, cloth[2], cream),
    shop: (g) => shop(g, golden),
    washing,
    door0: (g) => door(g, golden, golden ? "#1f7f86" : "#3f8f74", golden ? "#0f4a5a" : "#205a48"),
    door1: (g) => door(g, golden, "#8a4a2c", "#4a2418"),
    win0: (g) => pane(g, golden, false),
    win1: (g) => pane(g, golden, true),
    winCat: (g) => {
      pane(g, golden, false);
      cat(g, 30, golden ? 63 : 57, 0.95, SHADE);
    },
    winPlant: (g) => {
      pane(g, golden, false);
      poly(g, [24, 48, 40, 48, 37, 58, 27, 58], SHADE);
      for (const [x, y] of [[24, 38], [32, 32], [40, 38], [32, 42]]) oval(g, x, y, 7, 6, "#3a5a34");
    },
    winWave: (g) => {
      pane(g, golden, false);
      oval(g, 29, 58, 11, 11, SHADE); // someone waving: shoulders, a round head, a raised arm
      oval(g, 29, 38, 8, 8.5, SHADE);
      line(g, [36, 54, 45, 44, 45, 32], 5, SHADE);
      oval(g, 45, 29, 4.5, 4.5, SHADE);
      g.globalCompositeOperation = "destination-in"; // the wall hides what is under the sill
      box(g, 3, 1, 58, 62, "#000");
      g.globalCompositeOperation = "source-over";
    },
    winSmall: (g) => {
      oval(g, 32, 32, 29, 29, INK);
      oval(g, 32, 32, 26, 26, golden ? "#a8764a" : "#e8d8c0");
      oval(g, 32, 32, 20, 20, lamplight(g, 32, 32, 26));
    },
    cat0: (g) => cat(g, 28, 62, 1.45, "#3a3050", "#a8a4e0"),
    cat1: (g) => cat(g, 28, 62, 1.35, "#c87a3a", "#ffd8a0"),
    plant: (g) => {
      for (const [x, y, q] of [[18, 26, 11], [32, 16, 13], [46, 26, 11], [32, 30, 13]]) oval(g, x, y, q, q * 0.9, "#4a8a4a", 2.5);
      for (const [x, y] of [[22, 20], [34, 12], [44, 24]]) oval(g, x, y, 3.4, 3.4, golden ? "#ffb84a" : "#fbe3ee");
      poly(g, [18, 40, 46, 40, 41, 62, 23, 62], "#b8643a", 2.5);
      box(g, 16, 37, 32, 7, "#d07c48");
    },
    basket: (g) => {
      const c = golden ? ["#f0a030", "#d8602a", "#e8c840"] : ["#f0a030", "#7ac060", "#e8c840"];
      for (let i = 0; i < 7; i++) oval(g, 12 + i * 6.6, i % 2 ? 22 : 28, 7, 7, c[i % 3], 2);
      poly(g, [4, 32, 60, 32, 52, 62, 12, 62], "#b07a3c", 2.5);
      for (const y of [40, 48, 56]) line(g, [8, y, 56, y], 2, "#6a4420");
    },
    lantern: (g) => {
      poly(g, [16, 18, 32, 3, 48, 18], golden ? "#e0a83c" : "#4a4468", 3);
      poly(g, [17, 18, 47, 18, 42, 52, 22, 52], INK);
      g.beginPath();
      g.moveTo(21, 21);
      for (const [x, y] of [[43, 21], [39, 49], [25, 49]]) g.lineTo(x, y);
      g.closePath();
      done(g, lamplight(g, 32, 35, 26), 0);
      line(g, [32, 20, 32, 50], 2, "#9a6a30");
      box(g, 20, 51, 24, 6, golden ? "#e0a83c" : "#4a4468");
    },
    wheel: (g) => {
      oval(g, 32, 32, 30, 30, INK);
      oval(g, 32, 32, 26, 26, "#9a6432");
      oval(g, 32, 32, 18, 18, "#3a2230");
      for (let i = 0; i < 3; i++) line(g, [32 + Math.cos(i * 1.047) * 20, 32 + Math.sin(i * 1.047) * 20, 32 - Math.cos(i * 1.047) * 20, 32 - Math.sin(i * 1.047) * 20], 4, "#9a6432");
      oval(g, 32, 32, 6, 6, "#e0b060");
    },
    soft: (g) => {
      const l = g.createRadialGradient(32, 32, 0, 32, 32, 31);
      for (const [t, a] of [[0, 1], [0.3, 0.55], [0.65, 0.16], [1, 0]]) l.addColorStop(t, `rgba(255,255,255,${a})`);
      g.fillStyle = l;
      g.fillRect(0, 0, 64, 64);
    },
    streak: (g) => {
      // A lamp's light drawn out on wet stone: broken by the setts, gone at its end.
      for (let j = 0; j < 16; j++) {
        const t = j / 15;
        const w = 9 + 12 * t;
        const a = (1 - t) * (j % 3 ? 0.9 : 0.5);
        const l = g.createLinearGradient(32 - w, 0, 32 + w, 0);
        l.addColorStop(0, "rgba(255,255,255,0)");
        l.addColorStop(0.5, `rgba(255,255,255,${a.toFixed(2)})`);
        l.addColorStop(1, "rgba(255,255,255,0)");
        g.fillStyle = l;
        g.fillRect(32 - w, 2 + j * 3.8, w * 2, 3.8);
      }
    },
    white: (g) => box(g, 0, 0, 64, 64, "#ffffff"),
    clock: (g) => {
      oval(g, 32, 32, 31, 31, INK);
      oval(g, 32, 32, 27, 27, "#e0a83c");
      oval(g, 32, 32, 22, 22, lamplight(g, 32, 30, 40));
      for (let i = 0; i < 12; i++) oval(g, 32 + Math.cos(i * 0.5236) * 18, 32 + Math.sin(i * 0.5236) * 18, 1.6, 1.6, INK);
      line(g, [32, 32, 23, 24], 3.4, INK);
      line(g, [32, 32, 45, 27], 2.6, INK);
    },
    bay: (g) => {
      // The front of a bay: three lit lights side by side, netted or curtained.
      box(g, 0, 0, 96, 96, INK);
      box(g, 3, 3, 90, 90, golden ? "#8a5836" : "#e8d8c0");
      for (let i = 0; i < 3; i++) {
        const x = 7 + i * 29;
        g.fillStyle = lamplight(g, x + 12, 40, 46);
        g.fillRect(x, 10, 24, 58);
        if (golden) for (let k = -3; k < 6; k++) {
          g.save();
          g.beginPath();
          g.rect(x, 10, 24, 58);
          g.clip();
          line(g, [x + k * 8, 10, x + k * 8 + 40, 68], 2.2, "#7a4a30");
          line(g, [x + k * 8 + 16, 10, x + k * 8 - 24, 68], 2.2, "#7a4a30");
          g.restore();
        } else box(g, x, 30, 24, 3, "#7a5040");
      }
      for (let i = 0; i < 6; i++) box(g, 7 + i * 14, 74, 11, 15, golden ? "#6a3f28" : "#c8b498");
    },
    gate: (g) => {
      // The street goes on through an arch: dusk, a lit lane, small lamps.
      const l = g.createLinearGradient(0, 0, 0, 96);
      l.addColorStop(0, "#241c48");
      l.addColorStop(0.6, "#5a3a5a");
      l.addColorStop(1, "#c88448");
      arch(g, 1, 1, 62, 97, INK);
      arch(g, 4, 4, 56, 94, golden ? "#e0a83c" : "#fff0c8");
      arch(g, 8, 9, 48, 90, l);
      poly(g, [24, 96, 29, 66, 35, 66, 40, 96], "#ffcf80");
      for (const [x, y, q] of [[17, 64, 3], [47, 64, 3], [23, 56, 2], [41, 56, 2]]) oval(g, x, y, q, q * 1.3, "#ffe6a0");
    },
    folk0: (g) => folk(g, golden, 0),
    folk1: (g) => folk(g, golden, 1),
    folk2: (g) => folk(g, golden, 2),
    folk3: (g) => folk(g, golden, 3),
    boat: (g) => {
      g.beginPath();
      g.moveTo(6, 30);
      g.quadraticCurveTo(64, 44, 122, 30);
      g.quadraticCurveTo(104, 62, 64, 62);
      g.quadraticCurveTo(24, 62, 6, 30);
      g.closePath();
      done(g, "#9a5a30", 3);
      line(g, [14, 40, 64, 50, 114, 40], 3, "#e0b060");
      for (const x of [46, 82]) line(g, [x, 42, x, 14], 3, "#5a3a24");
      poly(g, [38, 16, 90, 16, 96, 26, 32, 26], golden ? "#d9962a" : "#49b295", 2.5);
    },
    rug: (g) => {
      box(g, 2, 2, 60, 60, INK);
      box(g, 4, 4, 56, 56, golden ? "#a8482e" : "#6fa88a");
      box(g, 9, 9, 46, 46, golden ? "#e6c07a" : "#f4e4c0");
      box(g, 13, 13, 38, 38, golden ? "#7a3a5a" : "#c8885a");
      poly(g, [32, 17, 46, 32, 32, 47, 18, 32], golden ? "#e6a83c" : "#f4d480");
      oval(g, 32, 32, 6, 6, golden ? "#2f8a7c" : "#8a6ac0");
    },
    water: (g) => {
      box(g, 0, 0, 64, 64, "#b8c8e8");
      for (let j = 0; j < 8; j++) for (let i = 0; i < 3; i++) {
        const x = i * 24 + (j % 2) * 12 + r() * 6;
        g.beginPath();
        g.moveTo(x, j * 8 + 4);
        g.quadraticCurveTo(x + 7, j * 8, x + 14, j * 8 + 4);
        g.lineWidth = 2;
        g.strokeStyle = j % 3 ? "#e8f2ff" : "#8aa0d0";
        g.stroke();
      }
    },
    marble: (g) => {
      oval(g, 32, 48, 31, 46, INK);
      oval(g, 32, 48, 27, 41, "#ffffff");
      oval(g, 34, 56, 20, 26, "#c8c0d8");
      line(g, [14, 62, 30, 44, 50, 34], 7, "#ffffff");
      oval(g, 23, 28, 6, 8, "#ffffff");
    },
  };
}

/** Paint the whole sheet into `g` (any 2D context: the ornament guard hands in one that records). */
export function paintStreetAtlas(g: G, golden: boolean): void {
  const paint = painters(golden);
  for (const [name] of CELLS) {
    const [x, y, w, h] = CELL_BOX[name];
    g.save();
    g.translate(x, y);
    g.beginPath();
    g.rect(0, 0, w, h);
    g.clip();
    g.beginPath();
    paint[name](g);
    g.restore();
  }
}

const sheets: Partial<Record<"golden" | "classic", THREE.Texture>> = {};

/** The edition's sheet as a texture, painted on first use and kept. */
export function streetAtlas(golden: boolean): THREE.Texture {
  const key = golden ? "golden" : "classic";
  if (!sheets[key]) {
    let tex: THREE.Texture;
    const g = typeof document === "undefined" ? null : document.createElement("canvas").getContext("2d");
    if (g) {
      g.canvas.width = STREET_ATLAS_W;
      g.canvas.height = STREET_ATLAS_H;
      paintStreetAtlas(g, golden);
      tex = new THREE.CanvasTexture(g.canvas);
      tex.minFilter = THREE.LinearMipmapNearestFilter; // the camera never moves nearer: one mip is enough, and a weak tablet reads half as much
    } else {
      tex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
      tex.needsUpdate = true;
    }
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.userData.shared = true;
    sheets[key] = tex;
  }
  return sheets[key]!;
}
