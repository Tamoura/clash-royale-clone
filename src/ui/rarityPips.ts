/**
 * Rarity you can read without colour (S09): 1 to 4 small gems in the
 * bottom corner of a card's picture, at the end of the reading line (bottom
 * right in Classic, bottom left in the Golden Age). Common 1, rare 2, epic
 * 3, legendary 4. The gems wear the rarity's colour too, but their count is
 * the cue, so a child who can't tell the colours apart can still tell the
 * rarities apart.
 *
 * Two ways to draw the same gems:
 * - rarityPips(): a small inline SVG for tiles that have a positioned
 *   picture box (.v2-tile-art, card info's .v2-ci-art, a battle hand card).
 *   CSS (styles/rarity.css) sizes and places it, crisp at any size.
 * - drawRarityPips(): painted into a card picture canvas (makeCardCanvas's
 *   `pips` option) for the tiles whose picture is the canvas itself (the
 *   chest reveal, its summary, the pass picker, the deck swap, rewards,
 *   the new cards sheet, the trial challenges, card info's small cards).
 *
 * The gems sit at the foot of the picture, the corner nothing else uses:
 * the Sparks cost is at the top start corner, the upgrade arrow and the
 * deck tick at the top end, the name and level under the picture, and in
 * the battle hand the cost droplet is at the bottom middle and the level
 * chip at the top.
 *
 * Rarity never changes a card's strength in battle (cards.ts: it is meta
 * only). The words around it say "special", never "stronger".
 */
import type { Rarity } from "../game/cards";

/**
 * What a rarity means, in a child's words: how often a card turns up, and
 * that the rarer ones are special. Never "stronger": rarity changes nothing
 * in battle, and a younger child's common cards are as good to play.
 * Shown under the rarity badge in card info.
 */
export const RARITY_LINE: Readonly<Record<Rarity, readonly [string, string]>> = {
  common: ["Found often.", "تجدها كثيرًا."],
  rare: ["Special: found less often.", "مميزة: تجدها أقل."],
  epic: ["Special: found rarely.", "مميزة: تجدها نادرًا."],
  legendary: ["Very special: hardest to find.", "مميزة جدًا: الأصعب في إيجادها."],
};

/** How many gems each rarity shows. */
export const PIP_COUNT: Readonly<Record<Rarity, number>> = {
  common: 1,
  rare: 2,
  epic: 3,
  legendary: 4,
};

/** One gem in the strip's own units: 6 wide, 9 tall, 1.5 apart. */
export const PIP_W = 6;
export const PIP_H = 9;
export const PIP_GAP = 1.5;

/** Width of a strip of `n` gems, in gem units (a gem is PIP_W wide). */
export function pipStripWidth(n: number): number {
  return n * PIP_W + Math.max(0, n - 1) * PIP_GAP;
}

/** Room round the gems for their outline, in strip units. */
const PAD = 1;

/** Top-left corner of gem i in strip units: in a row, or stacked (a column grows upwards from the bottom). */
function gemAt(i: number, n: number, vertical: boolean): [number, number] {
  if (!vertical) return [PAD + i * (PIP_W + PIP_GAP), PAD];
  return [PAD, PAD + (n - 1 - i) * (PIP_H + PIP_GAP)];
}

/** The outline of a gem (a tall diamond) whose box starts at x, y. */
function gemPath(x: number, y: number): string {
  const cx = x + PIP_W / 2;
  return `M${cx} ${y}L${x + PIP_W} ${y + PIP_H / 2}L${cx} ${y + PIP_H}L${x} ${y + PIP_H / 2}Z`;
}

/** The lit facet on a gem: its upper left quarter. */
function facetPath(x: number, y: number): string {
  const cx = x + PIP_W / 2;
  return `M${cx} ${y}L${x} ${y + PIP_H / 2}L${cx} ${y + PIP_H / 2}Z`;
}

/** Strip size in units, outline padding included: [width, height]. */
export function pipStripSize(n: number, vertical = false): [number, number] {
  if (!vertical) return [pipStripWidth(n) + PAD * 2, PIP_H + PAD * 2];
  return [PIP_W + PAD * 2, n * PIP_H + Math.max(0, n - 1) * PIP_GAP + PAD * 2];
}

/**
 * The strip's SVG markup: n gems with a dark outline and a lit facet; the
 * fill is currentColor. `vertical` stacks them (the battle hand, where the
 * cost droplet takes the bottom middle).
 */
export function pipsSvg(n: number, vertical = false): string {
  const [w, h] = pipStripSize(n, vertical);
  let gems = "";
  let facets = "";
  for (let i = 0; i < n; i++) {
    const [x, y] = gemAt(i, n, vertical);
    gems += gemPath(x, y);
    facets += facetPath(x, y);
  }
  return (
    `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true" focusable="false">` +
    `<path d="${gems}" fill="currentColor" stroke="#140c26" stroke-width="1.2" stroke-linejoin="round"/>` +
    `<path d="${facets}" fill="#fff" fill-opacity="0.5"/>` +
    `</svg>`
  );
}

/**
 * The gems as a DOM strip: `<span class="rarity-pips rarity-pips--{rarity}" data-pips>`.
 * Decorative for screen readers (the tile's label or the card info badge
 * names the rarity); CSS places it in the picture's bottom end corner.
 */
export function rarityPips(rarity: Rarity, opts: { vertical?: boolean; doc?: Document } = {}): HTMLSpanElement {
  const n = PIP_COUNT[rarity] ?? 1;
  const s = (opts.doc ?? document).createElement("span");
  s.className = `rarity-pips rarity-pips--${rarity}` + (opts.vertical ? " rarity-pips--column" : "");
  s.dataset.pips = String(n);
  s.setAttribute("aria-hidden", "true");
  s.innerHTML = pipsSvg(n, opts.vertical);
  return s;
}

/** The fill of each rarity's gems (the canvas can't read CSS tokens). Kept equal to tokens.css. */
export const PIP_FILL: Readonly<Record<Rarity, string>> = {
  common: "#AAB7C4",
  rare: "#DF5320",
  epic: "#B950E8",
  legendary: "#FFD54A",
};

export interface PipBox {
  /** Left edge of the strip in canvas px. */
  x: number;
  /** Top edge of the strip in canvas px. */
  y: number;
  /** Size of one strip unit in canvas px. */
  unit: number;
  /** Strip width and height in canvas px. */
  w: number;
  h: number;
}

/**
 * A gem's height as a share of the picture's width. Small pictures are
 * shown small (a chest summary's 96 px canvas fills a 64 px cell, card
 * info's 64 px cards about 44 px), so their gems take a bigger share: 13%,
 * a gem of 6 px or more on screen. The big chest reveal card (200 px) uses
 * 9%, about 14 px.
 */
export function gemShare(w: number): number {
  return w >= 160 ? 0.09 : 0.13;
}

/**
 * Where the strip goes on a `w` x `h` picture: the bottom end corner (the
 * bottom right, or the bottom left when the edition reads right to left).
 */
export function pipBox(rarity: Rarity, w: number, h: number, rtl: boolean): PipBox {
  const n = PIP_COUNT[rarity] ?? 1;
  const unit = (w * gemShare(w)) / PIP_H;
  const [uw, uh] = pipStripSize(n);
  const sw = uw * unit;
  const sh = uh * unit;
  const inset = w * 0.045;
  return { x: rtl ? inset : w - inset - sw, y: h - inset - sh, unit, w: sw, h: sh };
}

/** Paint the gems into a card picture (the canvas twin of rarityPips()). */
export function drawRarityPips(ctx: CanvasRenderingContext2D, rarity: Rarity, w: number, h: number, rtl: boolean): PipBox {
  const box = pipBox(rarity, w, h, rtl);
  const n = PIP_COUNT[rarity] ?? 1;
  ctx.save();
  ctx.translate(box.x, box.y);
  ctx.scale(box.unit, box.unit);
  ctx.lineJoin = "round";
  for (let i = 0; i < n; i++) {
    const [x, y] = gemAt(i, n, false);
    const cx = x + PIP_W / 2;
    ctx.beginPath();
    ctx.moveTo(cx, y);
    ctx.lineTo(x + PIP_W, y + PIP_H / 2);
    ctx.lineTo(cx, y + PIP_H);
    ctx.lineTo(x, y + PIP_H / 2);
    ctx.closePath();
    ctx.fillStyle = PIP_FILL[rarity];
    ctx.fill();
    ctx.strokeStyle = "#140c26";
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx, y);
    ctx.lineTo(x, y + PIP_H / 2);
    ctx.lineTo(cx, y + PIP_H / 2);
    ctx.closePath();
    ctx.fillStyle = "rgba(255,255,255,0.5)";
    ctx.fill();
  }
  ctx.restore();
  return box;
}
