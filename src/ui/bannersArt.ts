/**
 * Four Banners pictures (S41), drawn by us as plain SVG: our own lane path
 * from our King's tower to the bridge, with a banner planted along it for
 * every win; each banner's cloth (its colour and a plain cream shape, so a
 * colour-blind child tells them apart by shape too); the tile's picture;
 * and a picture of each bot's theme.
 *
 * Plain shapes only: no writing, no number, no star, no crescent, no
 * building of worship, no face. The Golden Age draws a sand path with
 * palms and a domed tower; Classic a stone path through grass with round
 * trees and a cone roof.
 */
import type { FoeTheme } from "../content/bannerFoes";

const INK = "#1a1030";
const CREAM = "#f6ecd6";
const GOLD = "#f2c14e";
const POLE = "#8a5a30";
const TEAM = "#3b82f6";

/** Each banner's cloth: its colour, a darker edge and its cream shape. */
export const BANNER_LOOKS = [
  { color: "#f2b233", dark: "#a8700f", shape: "band" },
  { color: "#1fa39a", dark: "#0f5f5a", shape: "diamond" },
  { color: "#9a5bb5", dark: "#5c2f73", shape: "chevron" },
  { color: "#5fae3f", dark: "#336b1f", shape: "stripes" },
] as const;

const r1 = (n: number): number => Math.round(n * 10) / 10;

/** The cream shape on a cloth `w` wide and `h` tall with its top left at (x, y). */
function clothShape(i: number, x: number, y: number, w: number, h: number): string {
  const cx = x + w / 2;
  const cy = y + h * 0.42;
  switch (BANNER_LOOKS[i % 4].shape) {
    case "band":
      return `<rect fill="${CREAM}" x="${r1(x)}" y="${r1(cy - h * 0.09)}" width="${r1(w)}" height="${r1(h * 0.18)}"/>`;
    case "diamond":
      return `<path fill="${CREAM}" d="M${r1(cx)} ${r1(cy - h * 0.2)}l${r1(w * 0.26)} ${r1(h * 0.2)}-${r1(w * 0.26)} ${r1(h * 0.2)}-${r1(w * 0.26)}-${r1(h * 0.2)}z"/>`;
    case "chevron":
      return `<path fill="none" stroke="${CREAM}" stroke-width="${r1(w * 0.16)}" stroke-linejoin="round" d="M${r1(x + w * 0.18)} ${r1(cy - h * 0.12)}L${r1(cx)} ${r1(cy + h * 0.1)}L${r1(x + w * 0.82)} ${r1(cy - h * 0.12)}"/>`;
    default:
      return [0.3, 0.7]
        .map((f) => `<rect fill="${CREAM}" x="${r1(x + w * f - w * 0.08)}" y="${r1(y)}" width="${r1(w * 0.16)}" height="${r1(h * 0.8)}"/>`)
        .join("");
  }
}

/**
 * Banner `i` planted at (x, y) (the foot of its pole), `s` its scale: a
 * pole with a gold ball and a swallow-tailed cloth.
 */
export function plantedBanner(i: number, x: number, y: number, s = 1): string {
  const look = BANNER_LOOKS[i % 4];
  const pole = 34 * s;
  const w = 18 * s;
  const h = 20 * s;
  const top = y - pole;
  const cx = x + 1.5 * s;
  const cloth =
    `<path fill="${look.color}" stroke="${INK}" stroke-width="${r1(1.2 * s)}" stroke-linejoin="round" ` +
    `d="M${r1(cx)} ${r1(top + 2 * s)}h${r1(w)}v${r1(h)}l-${r1(w / 2)}-${r1(h * 0.24)}-${r1(w / 2)} ${r1(h * 0.24)}z"/>`;
  return (
    `<g class="fb-banner" data-banner="${i}">` +
    `<ellipse fill="rgba(0,0,0,0.28)" cx="${r1(x)}" cy="${r1(y)}" rx="${r1(7 * s)}" ry="${r1(2.6 * s)}"/>` +
    `<rect fill="${POLE}" stroke="${INK}" stroke-width="${r1(0.9 * s)}" x="${r1(x - 1.5 * s)}" y="${r1(top)}" width="${r1(3 * s)}" height="${r1(pole)}" rx="${r1(1 * s)}"/>` +
    cloth +
    `<g>${clothShape(i, cx, top + 2 * s, w, h)}</g>` +
    `<circle fill="${GOLD}" stroke="${INK}" stroke-width="${r1(0.9 * s)}" cx="${r1(x)}" cy="${r1(top - 1 * s)}" r="${r1(2.6 * s)}"/>` +
    `</g>`
  );
}

/** A small flag for a deck's label: the banner's cloth alone, in a 24 x 24 box. */
export function bannerSwatch(i: number): string {
  const look = BANNER_LOOKS[i % 4];
  return (
    `<svg class="fb-swatch" viewBox="0 0 24 24" aria-hidden="true" focusable="false">` +
    `<rect fill="${POLE}" x="3" y="1.5" width="2.6" height="21" rx="1"/>` +
    `<path fill="${look.color}" stroke="${INK}" stroke-width="1.3" stroke-linejoin="round" d="M5.6 3h15v16l-7.5-3.6-7.5 3.6z"/>` +
    clothShape(i, 5.6, 3, 15, 16) +
    `</svg>`
  );
}

/** The lane path, a cubic curve from the tower to the bridge. */
const PATH = { p0: [62, 118], p1: [150, 150], p2: [168, 22], p3: [278, 44] } as const;

function pathPoint(t: number): [number, number] {
  const u = 1 - t;
  const a = u * u * u;
  const b = 3 * u * u * t;
  const c = 3 * u * t * t;
  const d = t * t * t;
  return [
    a * PATH.p0[0] + b * PATH.p1[0] + c * PATH.p2[0] + d * PATH.p3[0],
    a * PATH.p0[1] + b * PATH.p1[1] + c * PATH.p2[1] + d * PATH.p3[1],
  ];
}

/** Where each banner of a run of `size` stands along the path (0..1). */
export function spotsAlong(size: number): number[] {
  return Array.from({ length: size }, (_, i) => (i + 1) / (size + 1));
}

export interface LanePictureOpts {
  /** 2 or 4 banners along the path. */
  size: number;
  /** Banners planted so far. */
  planted: number;
  /** Mark the next spot (a run still going). */
  next: boolean;
  /** The banner just planted (the results screen): it is drawn last, for its drop. */
  fresh?: number;
  golden: boolean;
  /** The picture's name for a screen reader. */
  label: string;
}

/** Trees (Classic) or palms (the Golden Age) beside the path. */
function plant(golden: boolean, x: number, y: number, s: number): string {
  if (golden) {
    const fronds = [-70, -35, 0, 35, 70]
      .map((a) => {
        const rad = (a * Math.PI) / 180;
        return `<path fill="none" stroke="#3f8a3c" stroke-width="${r1(3 * s)}" stroke-linecap="round" d="M${r1(x)} ${r1(y - 24 * s)}q${r1(Math.sin(rad) * 6 * s)} -${r1(5 * s)} ${r1(Math.sin(rad) * 13 * s)} ${r1(-Math.cos(rad) * 7 * s + 5 * s)}"/>`;
      })
      .join("");
    return (
      `<path fill="none" stroke="#9a6b3c" stroke-width="${r1(3 * s)}" stroke-linecap="round" d="M${r1(x)} ${r1(y)}q${r1(2 * s)} -${r1(12 * s)} 0 -${r1(24 * s)}"/>` +
      fronds
    );
  }
  return (
    `<rect fill="#7a4f2a" x="${r1(x - 1.6 * s)}" y="${r1(y - 9 * s)}" width="${r1(3.2 * s)}" height="${r1(9 * s)}"/>` +
    `<circle fill="#3f9a45" stroke="${INK}" stroke-width="1" cx="${r1(x)}" cy="${r1(y - 15 * s)}" r="${r1(9 * s)}"/>` +
    `<circle fill="#6cc25a" cx="${r1(x - 3 * s)}" cy="${r1(y - 18 * s)}" r="${r1(3.5 * s)}"/>`
  );
}

/**
 * Our lane path with the run's banners: the King's tower at the start, the
 * river and bridge at the end, a banner on each spot already won and a
 * waiting ring on the next.
 */
export function lanePicture(o: LanePictureOpts): string {
  const g = o.golden;
  const ground = g ? "#d9b77a" : "#7cc25c";
  const groundDark = g ? "#c49a5c" : "#5ea845";
  const pathFill = g ? "#f1dcae" : "#d8cdb6";
  const pathEdge = g ? "#b8894c" : "#9c917c";
  const d = `M${PATH.p0.join(" ")}C${PATH.p1.join(" ")} ${PATH.p2.join(" ")} ${PATH.p3.join(" ")}`;
  const parts: string[] = [];
  parts.push(`<rect fill="${ground}" x="0" y="0" width="320" height="160" rx="14"/>`);
  for (const [x, y, rx] of [
    [40, 30, 34],
    [220, 128, 40],
    [130, 70, 22],
  ] as const) {
    parts.push(`<ellipse fill="${groundDark}" opacity="0.55" cx="${x}" cy="${y}" rx="${rx}" ry="${rx * 0.45}"/>`);
  }
  // The river along the far end, and the bridge the path reaches.
  parts.push(`<path fill="#3a9be0" d="M290 0h30v160h-30q-8 -40 0 -80t0 -80z"/>`);
  parts.push(`<path fill="none" stroke="#a9dcff" stroke-width="2" stroke-linecap="round" d="M300 22q4 4 8 0M298 104q4 4 8 0M302 138q4 4 8 0"/>`);
  parts.push(
    `<rect fill="#9a6b3c" stroke="${INK}" stroke-width="1.4" x="276" y="32" width="44" height="24" rx="3"/>` +
      `<path stroke="#6b4423" stroke-width="1.4" d="M287 32v24M298 32v24M309 32v24"/>`,
  );
  // The path: a dark edge under a light middle, and a few stones.
  parts.push(`<path fill="none" stroke="${pathEdge}" stroke-width="26" stroke-linecap="round" d="${d}"/>`);
  parts.push(`<path fill="none" stroke="${pathFill}" stroke-width="20" stroke-linecap="round" d="${d}"/>`);
  for (const t of [0.12, 0.3, 0.48, 0.66, 0.84]) {
    const [x, y] = pathPoint(t + 0.05);
    parts.push(`<ellipse fill="${pathEdge}" opacity="0.5" cx="${r1(x + 4)}" cy="${r1(y + 3)}" rx="3" ry="1.8"/>`);
  }
  for (const [x, y, s] of [
    [112, 54, 1],
    [196, 150, 1.1],
    [252, 112, 0.9],
    [22, 150, 0.8],
  ] as const) {
    parts.push(plant(g, x, y, s));
  }
  // Our King's tower at the start of the path. The Golden Age's is a fort,
  // as in battle: a battlemented top and a small team pennant (a single
  // dome on a white cube read as a shrine).
  const roof = g
    ? `<path fill="${INK}" d="M41.2 73V51h1.6v22z"/>` +
      `<path fill="${TEAM}" stroke="${INK}" stroke-width="1.2" stroke-linejoin="round" d="M42.8 51.5h12l-3 4 3 4h-12z"/>` +
      `<path class="fb-battlements" fill="#d8ccb4" stroke="${INK}" stroke-width="1.4" stroke-linejoin="round" d="M26 82V72h5v4h4v-4h5v4h4v-4h5v4h4v-4h5v10z"/>`
    : `<path fill="${TEAM}" stroke="${INK}" stroke-width="1.4" stroke-linejoin="round" d="M25 82l17 -28 17 28z"/><circle fill="${GOLD}" stroke="${INK}" stroke-width="1" cx="42" cy="53" r="3"/>`;
  parts.push(
    `<rect fill="#c9c0b0" stroke="${INK}" stroke-width="1.4" x="28" y="82" width="28" height="40" rx="2"/>` +
      `<path fill="#6b4423" stroke="${INK}" stroke-width="1.2" d="M36 122v-10a6 6 0 0 1 12 0v10z"/>` +
      `<rect fill="${TEAM}" stroke="${INK}" stroke-width="1" x="35" y="88" width="14" height="12" rx="1"/>` +
      roof,
  );
  // The spots: a socket each; a banner on the planted ones; a ring on the next.
  const spots = spotsAlong(o.size).map(pathPoint);
  spots.forEach(([x, y], i) => {
    parts.push(`<ellipse fill="${pathEdge}" stroke="${INK}" stroke-width="1" cx="${r1(x)}" cy="${r1(y)}" rx="6" ry="3"/>`);
    if (o.next && i === o.planted) {
      // The next banner's place: a breathing ring and its banner drawn in dashes.
      parts.push(
        `<g class="fb-next-ring">` +
          `<ellipse fill="rgba(242,193,78,0.25)" stroke="${GOLD}" stroke-width="2.4" stroke-dasharray="4 3" cx="${r1(x)}" cy="${r1(y)}" rx="13" ry="6.5"/>` +
          `<path fill="rgba(255,255,255,0.3)" stroke="#fff6c9" stroke-width="1.6" stroke-dasharray="3 2.4" stroke-linejoin="round" d="M${r1(x)} ${r1(y - 2)}V${r1(y - 34)}h18v20l-9 -4.8 -9 4.8"/>` +
          `</g>`,
      );
    }
  });
  const fresh = o.fresh !== undefined && o.fresh < o.planted ? o.fresh : -1;
  spots.forEach(([x, y], i) => {
    if (i < o.planted && i !== fresh) parts.push(plantedBanner(i, x, y));
  });
  if (fresh >= 0) {
    const [x, y] = spots[fresh];
    parts.push(`<g class="fb-fresh">${plantedBanner(fresh, x, y)}</g>`);
  }
  return (
    `<svg class="fb-lane" viewBox="0 0 320 160" role="img" focusable="false" aria-label="${escapeAttr(o.label)}">` +
    parts.join("") +
    `</svg>`
  );
}

/** The Trail tile's picture: four little banners on a hill, in a 24 x 24 box. */
export function bannersTileArt(size: number): string {
  const n = size >= 4 ? 4 : 2;
  const xs = n === 4 ? [4.5, 9.5, 14.5, 19.5] : [8, 16];
  const flags = xs
    .map((x, i) => {
      const look = BANNER_LOOKS[i];
      const y = 20 - Math.abs(x - 12) * 0.35;
      return (
        `<rect fill="${POLE}" x="${r1(x - 0.6)}" y="${r1(y - 13)}" width="1.2" height="13"/>` +
        `<path fill="${look.color}" stroke="${INK}" stroke-width="0.8" stroke-linejoin="round" d="M${r1(x + 0.6)} ${r1(y - 12.5)}h4.4v6l-2.2-1.2-2.2 1.2z"/>`
      );
    })
    .join("");
  return (
    `<svg class="ui-icon fb-tile-art" viewBox="0 0 24 24" aria-hidden="true" focusable="false">` +
    `<path fill="#6cc25a" stroke="${INK}" stroke-width="1" d="M1 22q11 -6 22 0z"/>` +
    flags +
    `</svg>`
  );
}

/** A picture of each bot's theme, in a round badge (no face): walls, speed, wings, a boulder. */
export function foeArt(theme: FoeTheme): string {
  const bg: Record<FoeTheme, string> = { walls: "#8a7b68", swift: "#2f8f6f", sky: "#4a86c8", giants: "#7a5a3a" };
  let body = "";
  switch (theme) {
    case "walls":
      body =
        `<path fill="#d8cdb6" stroke="${INK}" stroke-width="1.6" d="M12 44V26h6v4h6v-4h6v4h6v-4h6v4h6v-4h4v18z"/>` +
        `<path fill="none" stroke="${INK}" stroke-width="1.2" d="M12 36h40M22 30v6M38 30v6M30 36v8M46 36v8M18 36v8"/>`;
      break;
    case "swift":
      body =
        `<path fill="none" stroke="${CREAM}" stroke-width="3.4" stroke-linecap="round" d="M12 24h16M8 32h20M12 40h16"/>` +
        `<path fill="${GOLD}" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round" d="M30 20l18 12-18 12 5-12z"/>`;
      break;
    case "sky":
      body =
        `<path fill="${CREAM}" stroke="${INK}" stroke-width="1.6" d="M10 22c9 0 20 3 27 10 4 4 7 9 13 12-8 3-18 2-25-2-8-5-13-12-15-20z"/>` +
        `<path fill="none" stroke="#9aa7b8" stroke-width="1.4" stroke-linecap="round" d="M19 27c5 2 10 4 13 7M22 34c4 1 8 3 11 5"/>`;
      break;
    case "giants":
      body =
        `<path fill="#9a948a" stroke="${INK}" stroke-width="1.6" d="M14 44c-3-9 2-20 12-23 9-3 20 1 24 9 3 6 1 12-2 14z"/>` +
        `<path fill="none" stroke="${INK}" stroke-width="1.2" stroke-linecap="round" d="M26 28l4 6-3 4M40 30l-2 5"/>` +
        `<path fill="#c9c2b4" d="M22 26c3-2 7-2 9-1-3 1-6 2-8 4z"/>`;
      break;
  }
  return (
    `<svg class="fb-foe-art" viewBox="0 0 64 64" aria-hidden="true" focusable="false">` +
    `<circle fill="${bg[theme]}" stroke="${INK}" stroke-width="2" cx="32" cy="32" r="30"/>` +
    body +
    `</svg>`
  );
}

/** Three tries as round tokens: gold while left, hollow once used. */
export function triesArt(left: number, total: number): string {
  const dots = Array.from({ length: total }, (_, i) => {
    const x = 10 + i * 22;
    return i < left
      ? `<circle fill="${GOLD}" stroke="${INK}" stroke-width="1.6" cx="${x}" cy="10" r="7.5"/><circle fill="#fff6c9" cx="${x - 2.4}" cy="7.6" r="2"/>`
      : `<circle fill="none" stroke="#9aa7b8" stroke-width="2" stroke-dasharray="3 2.4" cx="${x}" cy="10" r="7"/>`;
  }).join("");
  return `<svg class="fb-tries-art" viewBox="0 0 ${total * 22} 20" aria-hidden="true" focusable="false">${dots}</svg>`;
}

function escapeAttr(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
}
