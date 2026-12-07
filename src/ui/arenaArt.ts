/**
 * A picture of every arena for the Trophy Trail's gate banners (S06), in
 * both editions: the place's own sky and far hills, the place itself on the
 * far bank (the Kite Workshop's kites, the Pebble Lighthouse, the Golden
 * Age's fountain court, its spice souk...), and the court in front with its
 * river and two bridges. Drawn here in SVG in the game's own flat style,
 * with the colours each arena's 3D look uses (render3d/arenaLooks.ts).
 *
 * No crescent, no star, no building of worship, no writing: circles are
 * whole <circle> or <ellipse> elements (no path arcs), and arenaArt.test.ts
 * and ui/ornaments.test.ts read every picture.
 */
import { lookForArena, type ArenaLook } from "../render3d/arenaLooks";

const r1 = (n: number): number => Math.round(n * 10) / 10;
const hex = (n: number): string => "#" + (n & 0xffffff).toString(16).padStart(6, "0");
const INK = "#2a1c18";

const rect = (x: number, y: number, w: number, h: number, fill: string, extra = ""): string =>
  `<rect x="${r1(x)}" y="${r1(y)}" width="${r1(w)}" height="${r1(h)}" fill="${fill}"${extra}/>`;
const poly = (pts: ReadonlyArray<readonly [number, number]>, fill: string, extra = ""): string =>
  `<polygon points="${pts.map(([x, y]) => `${r1(x)},${r1(y)}`).join(" ")}" fill="${fill}"${extra}/>`;
const circle = (cx: number, cy: number, r: number, fill: string, extra = ""): string =>
  `<circle cx="${r1(cx)}" cy="${r1(cy)}" r="${r1(r)}" fill="${fill}"${extra}/>`;
const ellipse = (cx: number, cy: number, rx: number, ry: number, fill: string, extra = ""): string =>
  `<ellipse cx="${r1(cx)}" cy="${r1(cy)}" rx="${r1(rx)}" ry="${r1(ry)}" fill="${fill}"${extra}/>`;
const line = (x1: number, y1: number, x2: number, y2: number, stroke: string, w = 0.8): string =>
  `<line x1="${r1(x1)}" y1="${r1(y1)}" x2="${r1(x2)}" y2="${r1(y2)}" stroke="${stroke}" stroke-width="${w}" stroke-linecap="round"/>`;

/** A diamond kite with a smaller diamond on it (no spars drawn) and a string of bows, its middle at (x, y). */
function kite(x: number, y: number, s: number, face: string, inner: string, tail = true): string {
  let out = poly([[x, y - 5 * s], [x + 3.6 * s, y], [x, y + 5 * s], [x - 3.6 * s, y]], face);
  out += poly([[x, y - 2.4 * s], [x + 1.7 * s, y], [x, y + 2.4 * s], [x - 1.7 * s, y]], inner);
  if (tail) {
    out += line(x, y + 5 * s, x + 1.5 * s, y + 12 * s, "#f6ecd6", 0.5);
    for (let i = 0; i < 3; i++) out += ellipse(x + 0.5 * s * (i + 1), y + (7 + i * 2) * s, 1.1 * s, 0.6 * s, i % 2 ? inner : face);
  }
  return out;
}

/** A round tree: a trunk and a crown of three discs, all one green (discs of two colours overlapping could read as a crescent). */
function tree(x: number, y: number, s: number, crown: string): string {
  return rect(x - 0.8 * s, y - 5 * s, 1.6 * s, 5 * s, "#6a4a2a") + circle(x - 2.2 * s, y - 6 * s, 3 * s, crown) + circle(x + 2.2 * s, y - 6.3 * s, 2.8 * s, crown) + circle(x, y - 8.4 * s, 3.4 * s, crown);
}

/** A pine: three stacked triangles on a stub. */
function pine(x: number, y: number, s: number, a: string, b: string, snow = false): string {
  let out = rect(x - 0.6 * s, y - 2 * s, 1.2 * s, 2 * s, "#5a3a22");
  for (let i = 0; i < 3; i++) out += poly([[x - (5 - i) * s, y - (2 + i * 3) * s], [x + (5 - i) * s, y - (2 + i * 3) * s], [x, y - (8 + i * 3) * s]], i % 2 ? b : a);
  if (snow) out += poly([[x - 1.6 * s, y - 12.5 * s], [x + 1.6 * s, y - 12.5 * s], [x, y - 14 * s]], "#f4f8fc");
  return out;
}

/** A palm: a leaning trunk and six fronds. */
function palm(x: number, y: number, s: number, a: string, b: string): string {
  let out = poly([[x - 0.9 * s, y], [x + 0.9 * s, y], [x + 1.6 * s, y - 14 * s], [x + 0.4 * s, y - 14 * s]], "#8a6a3e");
  const tx = x + 1 * s;
  const ty = y - 14 * s;
  for (let i = 0; i < 6; i++) {
    const ang = -Math.PI + (i / 5) * Math.PI;
    const ex = tx + Math.cos(ang) * 7 * s;
    const ey = ty + Math.sin(ang) * 3 * s + 2 * s;
    out += poly([[tx, ty - 0.6 * s], [ex, ey], [tx, ty + 0.8 * s]], i % 2 ? a : b);
  }
  return out;
}

/** A lantern: a glowing body under a brass cap, hanging at (x, y). */
function lantern(x: number, y: number, s: number, glow: string): string {
  return line(x, y - 4 * s, x, y - 2.4 * s, "#8a6a2a", 0.5) + poly([[x - 1.4 * s, y - 2.4 * s], [x + 1.4 * s, y - 2.4 * s], [x, y - 3.6 * s]], "#c9a04a") + rect(x - 1.2 * s, y - 2.4 * s, 2.4 * s, 3.4 * s, glow) + rect(x - 1.4 * s, y + s, 2.8 * s, 0.6 * s, "#c9a04a");
}

/** A gabled house: walls, a roof, a door and a lit window. */
function house(x: number, y: number, w: number, h: number, wall: string, roofC: string, lit = "#ffd27a"): string {
  return rect(x - w / 2, y - h, w, h, wall) + poly([[x - w / 2 - 1, y - h], [x + w / 2 + 1, y - h], [x, y - h - w * 0.45]], roofC) + rect(x - w * 0.3, y - h * 0.55, w * 0.18, h * 0.55, "#5a3a22") + rect(x + w * 0.08, y - h * 0.75, w * 0.2, h * 0.24, lit);
}

/** What stands on the far bank: each place drawn in its own few shapes (its baseline is y = 40). */
const SCENES: Readonly<Record<string, (L: ArenaLook) => string>> = {
  // --- Classic: our own kites-and-pebbles world ---
  workshop: () =>
    rect(30, 26, 100, 14, "#a8763e") + poly([[28, 26], [132, 26], [120, 18], [40, 18]], "#9a4a2a") +
    rect(52, 30, 14, 10, "#3a2414") + rect(94, 30, 14, 10, "#3a2414") + rect(55, 31, 8, 2, "#ffc46b") + rect(97, 31, 8, 2, "#ffc46b") +
    kite(42, 32, 0.7, "#e0455a", "#f2c14e", false) + kite(80, 32, 0.7, "#3b6fe0", "#ffffff", false) + kite(118, 32, 0.7, "#59b85a", "#fff176", false) +
    line(70, 40, 64, 12, "#f6ecd6", 0.4) + kite(64, 9, 0.9, "#f2c14e", "#e0455a") + line(100, 40, 108, 6, "#f6ecd6", 0.4) + kite(108, 5, 0.7, "#e0455a", "#3b6fe0"),
  bone: () =>
    poly([[0, 40], [0, 30], [18, 26], [34, 31], [50, 28], [50, 40]], "#8a8270") + poly([[112, 40], [124, 29], [142, 31], [160, 27], [160, 40]], "#9a9080") +
    rect(32, 12, 10, 28, "#f6f1e6") + rect(32, 16, 10, 4, "#c8323a") + rect(32, 24, 10, 4, "#c8323a") + rect(32, 32, 10, 4, "#c8323a") +
    rect(30, 10, 14, 2, "#3a3a44") + rect(33, 5, 8, 5, "#fff2b0") + poly([[31, 5], [43, 5], [37, 0.5]], "#c8323a") +
    house(56, 40, 12, 8, "#f0e8d8", "#2c4a7a") +
    poly([[92, 38], [104, 38], [102, 40], [94, 40]], "#8a4a2a") + poly([[98, 37], [98, 26], [104, 37]], "#ffffff") +
    poly([[122, 39], [130, 39], [129, 40.5], [123, 40.5]], "#8a4a2a") + poly([[126, 38], [126, 31], [130, 38]], "#f2c14e") +
    [70, 76, 82, 140, 146].map((x, i) => ellipse(x, 39, 2.6 - (i % 2) * 0.6, 1.4, ["#b8b0a0", "#9a968e", "#d0c8b4"][i % 3])).join(""),
  meadow: (L) =>
    rect(0, 34, 160, 6, "#e4c060") + rect(0, 37, 160, 3, "#d8b04a") +
    [[44, 1.1], [116, 1.0]].map(([x, s]) => {
      let out = poly([[x - 5 * s, 40], [x + 5 * s, 40], [x + 3.4 * s, 18], [x - 3.4 * s, 18]], "#f2ece0") + poly([[x - 4.6 * s, 18], [x + 4.6 * s, 18], [x, 12]], "#5a3a28");
      out += rect(x - 1.4 * s, 33, 2.8 * s, 7, "#5a3a20");
      const hx = x;
      const hy = 19;
      for (let i = 0; i < 4; i++) {
        const a = Math.PI / 4 + (i * Math.PI) / 2;
        const dx = Math.sin(a);
        const dy = -Math.cos(a);
        const ox = Math.cos(a) * 1.8;
        const oy = Math.sin(a) * 1.8;
        out += line(hx, hy, hx + dx * 13 * s, hy + dy * 13 * s, "#5a3a28", 0.9);
        out += poly([[hx + dx * 3 * s + ox, hy + dy * 3 * s + oy], [hx + dx * 13 * s + ox, hy + dy * 13 * s + oy], [hx + dx * 13 * s + ox * 2, hy + dy * 13 * s + oy * 2], [hx + dx * 3 * s + ox * 2, hy + dy * 3 * s + oy * 2]], "#f4ead8");
      }
      return out + circle(hx, hy, 1.4, "#3a2a1a");
    }).join("") +
    rect(72, 28, 4, 12, "#b8ad98") + rect(86, 28, 4, 12, "#b8ad98") + rect(70, 27, 22, 2, "#6a4426") + circle(74, 26, 2, "#d0c6b0") + circle(88, 26, 2, "#d0c6b0") +
    tree(16, 40, 0.9, hex(L.tree.leafA)) + ellipse(140, 38, 4, 2.4, "#e0be5a"),
  mystic: () =>
    [0, 1, 2].map((r) => [0, 1, 2, 3, 4].map((i) => ellipse(8 + i * 24 + (r % 2) * 10, 29 + r * 4.6, 11, 2.2, r % 2 ? "#8a6ad0" : "#7a5ac0")).join("")).join("") +
    house(36, 30, 20, 12, "#f2ead8", "#b8603a") +
    [104, 112, 120].map((x) => rect(x - 3, 28, 6, 3, "#f6f0e0") + rect(x - 3, 31, 6, 3, "#f2d26a") + rect(x - 3, 34, 6, 3, "#f6f0e0") + rect(x - 3.6, 27, 7.2, 1.2, "#8a6a4a")).join("") +
    tree(146, 40, 0.9, "#5a7a48") + ellipse(132, 38, 1.2, 0.8, "#f2d26a"),
  swamp: (L) =>
    Array.from({ length: 30 }, (_, i) => poly([[i * 5.5, 40], [i * 5.5 + 1.2, 40], [i * 5.5 + 0.6, 30 - (i % 3) * 2]], i % 2 ? "#6a8a3a" : "#5a7a2a")).join("") +
    [[40, 1], [118, 0.9]].map(([x, s]) =>
      rect(x - 8 * s, 30, 1.2, 10, "#4a3418") + rect(x + 7 * s, 30, 1.2, 10, "#4a3418") + rect(x - 9 * s, 29, 18 * s, 2, "#7a5a32") + house(x, 29, 12 * s, 8 * s, "#8a6a3e", "#5a4a2a", hex(L.lanterns?.[0] ?? 0xffe08a)),
    ).join("") +
    rect(56, 36, 50, 2, "#8a6a3e") + [62, 70, 78, 86, 94].map((x) => rect(x, 38, 1, 2, "#5a4020")).join("") +
    [[66, 22], [84, 18], [100, 25], [52, 27], [128, 16], [20, 20]].map(([x, y]) => circle(x, y, 1, hex(L.lanterns?.[1] ?? 0xfff176))).join(""),
  jungle: (L) => {
    const a = hex(L.tree.leafA);
    const b = hex(L.tree.leafB);
    let out = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => circle(i * 22 + 8, 34, 9, i % 2 ? a : b)).join("");
    for (const [x, c] of [[40, "#d8603a"], [120, "#4a8ac8"]] as const) {
      // The trunk stands under the platform only (running up past it, the trunk and the platform drew a cross).
      out += rect(x - 3, 21, 6, 19, "#6a4a2a") + circle(x - 6, 10, 9, b) + circle(x + 7, 9, 8, b) + circle(x, 4, 9, b);
      out += rect(x - 9, 21, 18, 2, "#9a6a3a") + house(x, 21, 12, 7, c, "#6a4426");
      out += rect(x + 7, 23, 3, 17, "#c8a060");
    }
    out += [0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => rect(48 + i * 7.4, 20 + 4 * Math.sin((i / 8) * Math.PI), 6, 1.6, "#b08048")).join("");
    out += rect(74, 24, 12, 16, "#9fd8ff") + rect(76, 26, 2, 14, "#e8f8ff");
    return out;
  },
  forge: () =>
    rect(0, 30, 160, 10, "#6a4a40") +
    [44, 116].map((x) => rect(x - 12, 28, 24, 12, "#8a5a44") + ellipse(x, 28, 12, 9, "#7a5040") + rect(x - 12.5, 27, 25, 1.6, "#4a3a34") + circle(x, 34, 4, "#ff8a3a") + rect(x + 13, 10, 4, 30, "#6a4434") + rect(x + 13.5, 9, 3, 1.4, "#ffa040")).join("") +
    [["#3b8fe0", 68], ["#3fc07a", 74], ["#f2a83a", 80], ["#e055a0", 86], ["#59d6c8", 92]].map(([c, x]) => rect(Number(x) - 1.6, 33, 3.2, 6, String(c)) + rect(Number(x) - 0.7, 31, 1.4, 2, String(c))).join("") +
    rect(64, 39, 32, 1.4, "#6a4426"),
  ice: () =>
    poly([[0, 40], [0, 26], [14, 22], [26, 30], [40, 24], [52, 32], [52, 40]], "#eef8ff") + poly([[108, 40], [118, 25], [134, 29], [146, 21], [160, 28], [160, 40]], "#b8dcf2") +
    ellipse(80, 40, 18, 15, "#f4faff") + ellipse(80, 40, 18, 15, "none", ' stroke="#c8dcee" stroke-width="0.6"') + rect(74, 33, 12, 7, "#f4faff") + ellipse(80, 37, 3.6, 3, "#2a4a6a") +
    [[52, 1], [60, 0.8], [106, 1.1], [114, 0.8], [124, 0.9]].map(([x, s]) =>
      ellipse(x, 36 - 3 * s, 3 * s, 4.4 * s, "#1e2430") + ellipse(x, 36 - 3 * s, 2 * s, 3.4 * s, "#f8fbff") + circle(x, 29 - 4 * s, 2.2 * s, "#1e2430") + poly([[x + 1.6 * s, 28.6 - 4 * s], [x + 3.6 * s, 29 - 4 * s], [x + 1.6 * s, 29.6 - 4 * s]], "#f2a020"),
    ).join(""),
  neon: (L) => {
    const toys = ["#e0455a", "#3b6fe0", "#f2c14e", "#59c8a0", "#b070e0"];
    const pink = hex(L.neon?.enemy ?? 0xff4fd8);
    let out = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => rect(i * 21 + 2, 32 - (i % 3) * 3, 14, 8 + (i % 3) * 3, toys[i % 5])).join("");
    for (const [x, dir] of [[44, 1], [116, -1]] as const) {
      out += rect(x - 1, 6, 2, 34, "#f2ece0");
      for (let r = 0; r < 4; r++) {
        const y = 10 + r * 7;
        const d = r % 2 ? dir : -dir;
        out += poly([[x, y], [x + d * 14, y + 3], [x + d * 14, y + 4.4], [x, y + 1.4]], toys[(r + 2) % 5]) + line(x, y - 0.4, x + d * 14, y + 2.6, r % 2 ? pink : "#59d6ff", 0.6);
        out += circle(x + d * (4 + r * 2), y + 0.2, 1.2, toys[(r + 4) % 5]);
      }
      out += poly([[x - 6, 3], [x + 6, 3], [x, 8]], x < 80 ? "#f2c14e" : "#59c8a0");
    }
    return out + [70, 76, 82, 88].map((x, i) => circle(x, 37, 2.6, toys[i])).join("");
  },
  snow: (L) =>
    ellipse(44, 40, 48, 20, "#f4f8fc") + ellipse(124, 40, 40, 15, "#f4f8fc") + poly([[30, 24], [36, 24], [56, 40], [50, 40]], "#c8dcee") +
    house(110, 40, 18, 10, "#8a5a32", "#f8fcff") +
    pine(16, 40, 0.9, hex(L.tree.leafA), hex(L.tree.leafB), true) + pine(146, 40, 1.0, hex(L.tree.leafA), hex(L.tree.leafB), true) + pine(88, 36, 0.7, hex(L.tree.leafA), hex(L.tree.leafB), true) +
    [[36, 4], [29.6, 3], [24.6, 2.2]].map(([y, r]) => circle(70, y, r, "#f8fcff", ' stroke="#a8bccc" stroke-width="0.5"')).join("") + rect(67, 27.4, 6, 1.4, "#d83a3a") + poly([[70.4, 24.4], [74, 24.8], [70.4, 25.2]], "#f28c28") +
    rect(126, 38, 10, 1, "#8a2a2a") + rect(127, 36.6, 8, 1.4, "#b8844a"),
  royal: () => {
    const c = ["#e0455a", "#3b6fe0", "#f2c14e", "#59b85a", "#b070e0", "#f28c28"];
    let out = "";
    for (let i = 0; i < 6; i++) {
      const x = 14 + i * 26;
      out += rect(x - 8, 30, 16, 10, "#f6f0e2") + poly([[x - 10, 30], [x + 10, 30], [x, 21]], c[i]) + line(x, 21, x, 17, "#5a3a20", 0.5) + poly([[x, 17], [x + 4, 18], [x, 19]], c[(i + 2) % 6]);
    }
    for (const [ax, kx, ky, i] of [[30, 22, 7, 0], [70, 66, 4, 1], [100, 108, 8, 2], [140, 146, 5, 4]] as const) out += line(ax, 30, kx, ky + 5, "#f6ecd6", 0.4) + kite(kx, ky, 0.8, c[i], c[(i + 2) % 6]);
    return out;
  },
  // --- The Golden Age: souk, garden, craft and water life ---
  courtyard: () =>
    rect(0, 28, 160, 12, "#e8dcc0") + [10, 30, 50, 110, 130, 150].map((x) => rect(x - 6, 30, 12, 10, "#d8c8a4")).join("") +
    rect(48, 34, 16, 6, "#3f7f3a") + rect(96, 34, 16, 6, "#3f7f3a") + ellipse(80, 37, 13, 3.4, "#1a8a84") + ellipse(80, 37, 11, 2.4, "#7fd8e0") +
    rect(78.6, 29, 2.8, 7, "#e8dcc0") + ellipse(80, 29, 5, 1.6, "#1a8a84") + ellipse(80, 29, 4, 1, "#7fd8e0") +
    [36, 124].map((x) => rect(x - 2.4, 34, 4.8, 6, "#b5623a") + circle(x, 31, 4, "#4a8f3c") + [[-2, -1], [2, 0], [0, -3]].map(([dx, dy]) => circle(x + dx, 31 + dy, 0.8, "#f2d23a")).join("")).join(""),
  oasis: (L) =>
    ellipse(80, 38, 30, 3.4, L.band.fill) + palm(36, 40, 1.1, hex(L.tree.leafA), hex(L.tree.leafB)) + palm(122, 40, 1.0, hex(L.tree.leafA), hex(L.tree.leafB)) + palm(58, 38, 0.7, hex(L.tree.leafA), hex(L.tree.leafB)) +
    rect(90, 33.4, 12, 5.6, "#b89a72") + ellipse(96, 33.4, 6, 1.4, "#1f4f5a") + rect(89.6, 25, 1.4, 9, "#7a5232") + rect(101, 25, 1.4, 9, "#7a5232") + rect(89, 24, 14, 1.4, "#7a5232") +
    [[109, "#b5623a"], [115, "#c27a4a"], [74, "#b5623a"]].map(([x, c]) => ellipse(Number(x), 37, 2.2, 2.8, String(c))).join(""),
  dunes: (L) =>
    `<path d="M0 40 Q24 22 52 34 Q84 24 112 36 Q138 20 160 30 V40 Z" fill="${hex(L.drift)}"/>` +
    rect(78.8, 20, 2.4, 18, "#c9a04a") + rect(66, 20, 28, 1.6, "#c9a04a") + rect(64, 30, 8, 1.4, "#c9a04a") + rect(88, 30, 8, 1.4, "#c9a04a") +
    line(68, 21, 66, 30, "#a8843e", 0.4) + line(68, 21, 72, 30, "#a8843e", 0.4) + line(92, 21, 88, 30, "#a8843e", 0.4) + line(92, 21, 96, 30, "#a8843e", 0.4) +
    rect(66.4, 27.4, 3.2, 2.6, "#8a7a6a") + poly([[89, 30], [95, 30], [92, 27]], "#e0a020") +
    rect(40, 32, 14, 8, "#2b3f8c") + rect(40, 34, 14, 1.4, "#e8dcc0") + rect(108, 32, 14, 8, "#d89a2a") + rect(108, 34, 14, 1.4, "#b3332b") + ellipse(128, 37, 3.4, 3, "#c8a878"),
  souk: (L) =>
    rect(0, 24, 160, 16, "#5a4a5a") + [20, 60, 100, 140].map((x, i) => poly([[x - 18, 24], [x + 18, 24], [x + 14, 30], [x - 14, 30]], i % 2 ? "#b02e22" : "#e8dcc0")).join("") +
    ellipse(80, 38, 16, 2.4, "#c9a04a") + poly([[73, 37], [87, 37], [80, 25]], "#e8b020") + poly([[60, 38], [70, 38], [65, 30]], "#c0392b") + poly([[90, 38], [100, 38], [95, 30]], "#e08a1e") +
    poly([[46, 39], [56, 39], [51, 32]], "#5a7a2a") + poly([[104, 39], [114, 39], [109, 32]], "#7a1f2b") +
    lantern(30, 18, 1.2, hex(L.lanterns?.[0] ?? 0xffc46b)) + lantern(130, 18, 1.2, hex(L.lanterns?.[1] ?? 0x5ad7c8)),
  copper: () =>
    rect(0, 30, 160, 10, "#4a3a34") + poly([[70, 35], [90, 35], [88, 39.6], [72, 39.6]], "#ff8a3a") + ellipse(80, 30, 13, 8, "#c8743a") + rect(66, 25, 28, 2, "#e0a060") + rect(66.5, 22, 27, 3.4, "#c8743a") +
    [0, 1, 2].map((i) => rect(36 + i, 37.4 - i * 1.6, 16 - i * 2, 1.4, i % 2 ? "#9a5a2a" : "#c8743a")).join("") +
    rect(108, 30, 6, 10, "#c8743a") + poly([[106, 30], [116, 30], [111, 25]], "#c8743a") + poly([[114, 30], [121, 26], [115, 32]], "#c8743a") + circle(111, 24.4, 0.8, "#e8c45f") +
    rect(126, 34, 12, 3, "#3a3a40") + rect(129, 37, 6, 3, "#2a2a30"),
  andalus: (L) =>
    [20, 140].map((x) => poly([[x - 4, 40], [x + 4, 40], [x, 12]], "#24502c")).join("") + [44, 116].map((x) => poly([[x - 3, 40], [x + 3, 40], [x, 18]], "#2f6a34")).join("") +
    rect(62, 33, 36, 7, "#2a6aa0") + rect(61, 32, 38, 1.6, "#f0ead8") + rect(79, 22, 2, 10, "#6a4a2a") + circle(80, 18, 9, hex(L.tree.leafA)) + circle(72, 22, 5, hex(L.tree.leafA)) + circle(88, 22, 5, hex(L.tree.leafA)) +
    [[74, 15], [84, 14], [80, 21], [70, 21], [90, 20], [77, 11], [86, 19]].map(([x, y]) => circle(x, y, 1.2, "#f08a1a")).join(""),
  artisans: () => {
    const dyes = ["#2b3f8c", "#e6a823", "#b3332b", "#3d8b3d", "#74398a", "#3b8fe0", "#d9702a"];
    let out = rect(0, 34, 160, 6, "#c8b89a");
    for (let i = 0; i < 7; i++) out += ellipse(32 + i * 16, 37, 7, 2.6, "#d8c8a8") + ellipse(32 + i * 16, 37, 5.4, 1.6, dyes[i]);
    for (const x of [20, 140]) {
      out += rect(x - 9, 12, 1.4, 24, "#6a4a2a") + rect(x + 8, 12, 1.4, 24, "#6a4a2a") + rect(x - 9, 12, 18.4, 1.4, "#6a4a2a");
      out += [0, 1, 2].map((k) => rect(x - 7 + k * 5.4, 13.4, 4.4, 14, dyes[(k * 2 + (x > 80 ? 1 : 0)) % dyes.length])).join("");
    }
    return out;
  },
  alhambra: () =>
    rect(0, 15, 160, 19, "#e2b896") + rect(0, 15, 160, 1.6, "#c8987a") + [16, 40, 64, 96, 120, 144].map((x) => rect(x - 6, 26, 12, 8, "#9a6a52") + ellipse(x, 26, 6, 5, "#9a6a52")).join("") + rect(0, 33, 160, 2, "#1aa3a0") +
    [28, 132].map((x) => poly([[x - 3.6, 40], [x + 3.6, 40], [x, 14]], "#24502c")).join("") +
    rect(56, 36, 48, 4, "#c89a8a") + [60, 66, 72, 78, 84, 90, 96, 100].map((x, i) => circle(x, 35.5, 3.2, "#2f6a34") + circle(x + 1, 34.5, 1.2, ["#d8324a", "#f2a0b8", "#fff2e6", "#e85a7a"][i % 4])).join(""),
  atlas: () =>
    poly([[0, 34], [24, 8], [44, 30], [64, 12], [90, 34], [112, 6], [136, 28], [160, 14], [160, 40], [0, 40]], "#c8d4e0") +
    poly([[18, 14], [24, 8], [30, 15]], "#f4f8fc") + poly([[58, 18], [64, 12], [70, 19]], "#f4f8fc") + poly([[105, 13], [112, 6], [119, 14]], "#f4f8fc") +
    rect(66, 22, 2, 18, "#6a4a2a") + rect(92, 22, 2, 18, "#6a4a2a") + rect(66, 21, 28, 2, "#6a4a2a") + rect(69, 24, 22, 12, "#a8322a") + rect(69, 27, 22, 1.4, "#e8dcc0") + rect(69, 33, 22, 1.4, "#e8dcc0") +
    [74, 80, 86].map((x, i) => poly([[x, 28.6], [x + 2, 30.4], [x, 32.2], [x - 2, 30.4]], i === 1 ? "#e8dcc0" : "#2b3f8c")).join("") +
    [[40, "#a8322a"], [46, "#2b3f8c"], [114, "#e8dcc0"], [120, "#c8782a"]].map(([x, c]) => ellipse(Number(x), 37.6, 3, 2.4, String(c))).join(""),
  ghouta: (L) => {
    const a = hex(L.tree.leafA);
    const b = hex(L.tree.leafB);
    let out = [10, 34, 126, 150].map((x, i) => tree(x, 40, 0.9, i % 2 ? a : b)).join("");
    out += rect(62, 30, 36, 3, "#8a5a2a") + ellipse(68, 36, 4.6, 4.6, "none", ' stroke="#5a3a1e" stroke-width="1"') + ellipse(92, 36, 4.6, 4.6, "none", ' stroke="#5a3a1e" stroke-width="1"') + rect(56, 31, 7, 1.2, "#8a5a2a");
    for (const [x, c] of [[68, "#f0a040"], [80, "#b8283a"], [92, "#6a3a6a"]] as const) out += rect(x - 4.4, 25.6, 8.8, 4.4, "#b8884a") + [-2.4, 0, 2.4].map((dx) => circle(x + dx, 25, 1.6, c)).join("");
    return out;
  },
  medina: (L) => {
    const cols = (L.lanterns ?? [0xffc46b, 0xffe08a, 0x9fd8ff, 0xff9ac0]).map(hex);
    let out = rect(0, 26, 160, 14, "#3a3254") + [10, 34, 126, 150].map((x) => rect(x - 9, 24, 18, 16, "#4a4266") + rect(x - 3, 30, 6, 6, "#ffd27a")).join("");
    out += rect(56, 32, 48, 2, "#5a3a24") + rect(58, 34, 2, 6, "#5a3a24") + rect(100, 34, 2, 6, "#5a3a24");
    out += lantern(80, 24, 2.2, cols[0]);
    [62, 70, 90, 98].forEach((x, i) => (out += lantern(x, 30, 1.1, cols[(i + 1) % cols.length])));
    return out;
  },
};

/**
 * The picture for an arena, as SVG markup: its own sky and far hills, the
 * place on the far bank, and the court with its river and bridges in front.
 * `golden` picks the Golden Age's place for that arena; `cls` is the
 * picture's class (the Trail's gate banners by default; What's new uses its
 * own, and its sky gets its own id, so two pages' pictures never share one).
 */
export function arenaPicture(arenaId: string, golden: boolean, cls = "rw-gate__pic"): string {
  const L = lookForArena(arenaId, golden);
  const id = `aa-${cls}-${golden ? "g" : "c"}-${arenaId}`;
  const sky = `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${hex(L.skyTop)}"/><stop offset="1" stop-color="${hex(L.skyHorizon)}"/></linearGradient>`;
  const floor = L.islamic ? L.islamic.plaster : L.floor.a;
  const hills = `<path d="M0 30 Q20 20 42 27 T86 25 T130 24 T160 26 V40 H0 Z" fill="${hex(L.far)}" opacity="0.85"/>`;
  const scene = (SCENES[L.id] ?? (() => ""))(L);
  const court =
    rect(0, 40, 160, 24, floor) + rect(0, 40, 160, 1.4, INK, ' opacity="0.25"') + rect(0, 49, 160, 6, L.band.fill) +
    rect(0, 49, 160, 0.8, "#ffffff", ' opacity="0.35"') +
    [28, 132].map((x) => rect(x - 7, 47.6, 14, 8.8, L.islamic ? "#c4b08e" : "#c48a3c") + rect(x - 7, 47.6, 14, 1, INK, ' opacity="0.3"')).join("");
  return (
    `<svg class="${cls}" viewBox="0 0 160 64" aria-hidden="true" focusable="false" preserveAspectRatio="xMidYMid slice">` +
    `<defs>${sky}</defs><rect width="160" height="64" fill="url(#${id})"/>${hills}${scene}${court}</svg>`
  );
}
