/**
 * Pictures for Ramadan and Eid (S50), drawn here in SVG from the game's own
 * motifs: a rosette of round petals (ten of them, like the floor's inlay,
 * so it reads as a flower and never as a star), a band of diamonds, a kite
 * and a swallow-tailed banner; and for Ramadan, a string of the lanterns the
 * arenas already hang. No crescent, no star, no building, no writing:
 * ui/ornaments.test.ts reads every path here.
 *
 * Circles are drawn as <circle>, never as arcs in a path, and no two circles
 * of different colours overlap off-centre, so no shape can make a crescent.
 */

const GOLD = "#f2c14e";
const GOLD_DK = "#b8862a";
const CREAM = "#f6ecd6";
const TEAL = "#1f8f86";
const TEAL_DK = "#145c57";
const ROSE = "#e58a98";
const GLOW = "#ffcf7a";
const INK = 'stroke="#1a1030" stroke-linejoin="round"';

const r2 = (n: number): number => Math.round(n * 100) / 100;

/** The petal count: ten (not 5, 6, 8 or 9 points, which flags and signs use). */
export const CREST_PETALS = 10;

/** A rosette of round petals around a gold heart, centred at (cx, cy), `r` its petal ring's radius. */
export function rosetteArt(cx: number, cy: number, r: number, petal: string = CREAM, stroke = 0): string {
  const ink = stroke > 0 ? ` ${INK} stroke-width="${r2(stroke)}"` : "";
  let out = "";
  for (let i = 0; i < CREST_PETALS; i++) {
    const a = (i / CREST_PETALS) * Math.PI * 2 - Math.PI / 2;
    out += `<circle fill="${petal}"${ink} cx="${r2(cx + Math.cos(a) * r)}" cy="${r2(cy + Math.sin(a) * r)}" r="${r2(r * 0.42)}"/>`;
  }
  out += `<circle fill="${GOLD}"${ink} cx="${r2(cx)}" cy="${r2(cy)}" r="${r2(r * 0.62)}"/>`;
  out += `<circle fill="${CREAM}" cx="${r2(cx)}" cy="${r2(cy)}" r="${r2(r * 0.24)}"/>`;
  return out;
}

/** A diamond (a lozenge), `w` wide and `h` tall, centred at (cx, cy). */
function diamond(cx: number, cy: number, w: number, h: number, fill: string, stroke = 0): string {
  const ink = stroke > 0 ? ` ${INK} stroke-width="${r2(stroke)}"` : "";
  return `<path fill="${fill}"${ink} d="M${r2(cx)} ${r2(cy - h / 2)}L${r2(cx + w / 2)} ${r2(cy)}L${r2(cx)} ${r2(cy + h / 2)}L${r2(cx - w / 2)} ${r2(cy)}Z"/>`;
}

/**
 * The crest as a banner pattern (the Tower wardrobe's "Eid crest"), over the
 * team cloth: the rosette, and under it a band of three gold diamonds.
 * Centred at (cx, cy); `s` is the banner's scale (its width is 16 s).
 */
export function crestPatternArt(cx: number, cy: number, s: number): string {
  return (
    rosetteArt(cx, cy - 1.6 * s, 3.6 * s, CREAM, 0.5 * s) +
    [-1, 0, 1].map((i) => diamond(cx + i * 4.2 * s, cy + 5.6 * s, 3 * s, 3.4 * s, GOLD, 0.45 * s)).join("")
  );
}

/** A small kite on its string with three bows, its top at (x, y). */
function kiteArt(x: number, y: number, s: number): string {
  const w = 9 * s;
  const h = 12 * s;
  const kite =
    `<path fill="${ROSE}" ${INK} stroke-width="${r2(1.1 * s)}" d="M${r2(x)} ${r2(y)}L${r2(x + w / 2)} ${r2(y + h * 0.4)}L${r2(x)} ${r2(y + h)}L${r2(x - w / 2)} ${r2(y + h * 0.4)}Z"/>` +
    // A gold lozenge inside it, no crossed spars (they would draw a cross).
    `<path fill="${GOLD}" ${INK} stroke-width="${r2(0.7 * s)}" d="M${r2(x)} ${r2(y + h * 0.18)}L${r2(x + w * 0.27)} ${r2(y + h * 0.42)}L${r2(x)} ${r2(y + h * 0.76)}L${r2(x - w * 0.27)} ${r2(y + h * 0.42)}Z"/>`;
  const tail = `<path fill="none" stroke="#1a1030" stroke-width="${r2(0.9 * s)}" stroke-linecap="round" d="M${r2(x)} ${r2(y + h)}q${r2(3 * s)} ${r2(4 * s)} 0 ${r2(8 * s)}t0 ${r2(8 * s)}"/>`;
  const bows = [0.45, 1, 1.45]
    .map((t, i) => diamond(x + (i % 2 ? -1.2 : 1.2) * s, y + h + t * 8 * s, 3 * s, 2.2 * s, i % 2 ? GOLD : TEAL))
    .join("");
  return tail + kite + bows;
}

/**
 * The Eid keepsake, whole: a round shield with a band of diamonds round its
 * rim and the rosette at its heart, on a swallow-tailed banner, with a kite
 * flying over it. 96 x 96.
 */
export function eidCrestArt(className = "v2-crest-art"): string {
  const cx = 48;
  const cy = 46;
  const band = Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
    return diamond(cx + Math.cos(a) * 24.5, cy + Math.sin(a) * 24.5, 4.2, 4.2, i % 2 ? CREAM : ROSE);
  }).join("");
  return (
    `<svg class="${className}" viewBox="0 0 96 96" aria-hidden="true" focusable="false">` +
    // The banner behind: a cloth with swallow tails, hung from a gold rod.
    `<rect fill="${GOLD}" ${INK} stroke-width="1.2" x="22" y="56" width="52" height="4" rx="2"/>` +
    `<path fill="${TEAL}" ${INK} stroke-width="1.4" d="M26 60H70V90L59 83L48 90L37 83L26 90Z"/>` +
    `<path fill="none" stroke="${GOLD}" stroke-width="1.6" d="M30 68H66M30 76H66"/>` +
    // The shield: gold rim, the band of diamonds, the teal field, the rosette.
    `<circle fill="${GOLD}" ${INK} stroke-width="1.6" cx="${cx}" cy="${cy}" r="30"/>` +
    `<circle fill="${TEAL_DK}" cx="${cx}" cy="${cy}" r="27.6"/>` +
    band +
    `<circle fill="${TEAL}" ${INK} stroke-width="1.2" cx="${cx}" cy="${cy}" r="21"/>` +
    rosetteArt(cx, cy, 10.5, CREAM, 0.9) +
    kiteArt(82, 2, 1.05) +
    `<circle fill="${GOLD_DK}" cx="22" cy="58" r="2.6"/><circle fill="${GOLD_DK}" cx="74" cy="58" r="2.6"/>` +
    `</svg>`
  );
}

/** One lantern of the string: a brass ball top, a cap, a glowing body in a gold cage and a drop. */
function lanternArt(x: number, y: number, s: number, glow: string): string {
  const w = 10 * s;
  const h = 14 * s;
  return (
    `<circle fill="${GOLD}" ${INK} stroke-width="${r2(0.8 * s)}" cx="${r2(x)}" cy="${r2(y + 1.4 * s)}" r="${r2(1.5 * s)}"/>` +
    `<path fill="${GOLD}" ${INK} stroke-width="${r2(1 * s)}" d="M${r2(x - w * 0.42)} ${r2(y + 6 * s)}L${r2(x)} ${r2(y + 2.6 * s)}L${r2(x + w * 0.42)} ${r2(y + 6 * s)}Z"/>` +
    `<rect fill="${glow}" ${INK} stroke-width="${r2(1.1 * s)}" x="${r2(x - w / 2)}" y="${r2(y + 6 * s)}" width="${r2(w)}" height="${r2(h)}" rx="${r2(3.4 * s)}"/>` +
    // Two upright ribs on the glass (a level rib across them drew a cross).
    `<path fill="none" stroke="${GOLD_DK}" stroke-width="${r2(1.1 * s)}" d="M${r2(x - w * 0.18)} ${r2(y + 6 * s)}V${r2(y + 6 * s + h)}M${r2(x + w * 0.18)} ${r2(y + 6 * s)}V${r2(y + 6 * s + h)}"/>` +
    `<rect fill="${GOLD}" ${INK} stroke-width="${r2(0.9 * s)}" x="${r2(x - w * 0.36)}" y="${r2(y + 5.4 * s + h)}" width="${r2(w * 0.72)}" height="${r2(2.6 * s)}" rx="${r2(1 * s)}"/>` +
    `<circle fill="${GOLD}" cx="${r2(x)}" cy="${r2(y + 10.4 * s + h)}" r="${r2(1.3 * s)}"/>`
  );
}

/**
 * Ramadan's picture: a string of lanterns swagging between two posts, the
 * lanterns the arenas hang (in the look's warm and cool glows). 160 x 72.
 */
export function lanternStringArt(className = "v2-lanterns-art"): string {
  const xs = [32, 64, 96, 128];
  const glows = [GLOW, "#8fe0c8", GLOW, "#ffb38a"];
  const rope = `<path fill="none" stroke="#6b4a2b" stroke-width="2.2" stroke-linecap="round" d="M8 10Q20 22 32 12Q48 24 64 12Q80 24 96 12Q112 24 128 12Q140 22 152 10"/>`;
  const posts = [8, 152].map((x) => `<rect fill="#8a6a3e" ${INK} stroke-width="1" x="${x - 2}" y="8" width="4" height="62" rx="1.5"/><circle fill="${GOLD}" ${INK} stroke-width="1" cx="${x}" cy="8" r="3.2"/>`).join("");
  const hung = xs.map((x, i) => lanternArt(x, 10 + (i % 2) * 3, 1.55, glows[i])).join("");
  return `<svg class="${className}" viewBox="0 0 160 72" aria-hidden="true" focusable="false">${posts}${rope}${hung}</svg>`;
}
