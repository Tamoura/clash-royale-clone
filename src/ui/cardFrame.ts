/**
 * Shared card-art canvas renderer.
 *
 * Consolidates the duplicate implementations in hud.ts (80 px radial-backdrop)
 * and main.ts (128 px flat-color tile) so both the battle hand and deck-builder
 * tiles receive identical portrait framing and lighting.
 */
import "./styles/rarity.css";
import { getCard, type CardId, type Rarity } from "../game/cards";
import { CARD_COLOR } from "../render/cardcolors";
import { drawCardArt } from "../render/characters";
import { cardPortrait } from "../render3d/cardportraits";
import { ARABIC } from "../render3d/theme";
import { drawRarityPips } from "./rarityPips";

// ---- Legendary frame ------------------------------------------------------------
//
// The frames are CSS (styles/rarity.css, keyed on the rarity class every
// tile already carries: .rarity-legendary, .rw-card--legendary...): a
// kite-tail ribbon in Classic, a zellige tile border in the Golden Age,
// both still. The canvas adds what must survive anywhere a card is drawn,
// even with motion off: a warm halo behind the portrait, a gold inner rim
// and a few round gold beads, kept off the bottom corners where the rarity
// gems go (owner rule: no four-point sparkle or any other star; they were
// four-point twinkles).

export function isLegendaryRarity(r: Rarity): boolean {
  return r === "legendary";
}

export interface Bead {
  /** Centre, 0..1 of the tile. */
  x: number;
  y: number;
  /** Size, 0..1 of the tile: the bead's soft halo reaches 1.5 x this from its centre. */
  r: number;
}

/**
 * Where the gold beads sit on a legendary tile: near the corners and edges,
 * clear of the portrait's face, the same every time for a card (seeded by
 * its id) so a redraw never jumps.
 */
export function legendaryBeads(id: string, count = 4): Bead[] {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  const next = (): number => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
  // Four bands round the edge: top-left, top-right, right and left, above
  // the bottom corners (the rarity gems sit in one of them).
  const anchors: [number, number][] = [
    [0.16, 0.14],
    [0.84, 0.16],
    [0.87, 0.5],
    [0.13, 0.6],
  ];
  const out: Bead[] = [];
  for (let i = 0; i < count; i++) {
    const [ax, ay] = anchors[i % anchors.length];
    out.push({ x: ax + (next() - 0.5) * 0.1, y: ay + (next() - 0.5) * 0.1, r: 0.05 + next() * 0.035 });
  }
  return out;
}

/** A round disc. */
function dot(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
}

/** A gold bead: a soft warm halo, a gold body with a darker edge, and a white glint (round all over). */
function bead(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  dot(ctx, x, y, r * 1.5, "rgba(255, 245, 200, 0.3)");
  dot(ctx, x, y, r * 0.66, ARABIC ? "#b8862a" : "#c8901e");
  dot(ctx, x, y, r * 0.54, ARABIC ? "#f2c649" : "#ffd54a");
  dot(ctx, x - r * 0.18, y - r * 0.2, r * 0.2, "#fffbe6");
}

/** Legendary backdrop: a warm halo where the portrait stands (drawn before it). */
function legendaryHalo(ctx: CanvasRenderingContext2D, S: number): void {
  const halo = ctx.createRadialGradient(S * 0.5, S * 0.46, S * 0.04, S * 0.5, S * 0.5, S * 0.6);
  halo.addColorStop(0, ARABIC ? "rgba(255, 236, 180, 0.75)" : "rgba(255, 240, 170, 0.75)");
  halo.addColorStop(0.45, ARABIC ? "rgba(31, 194, 184, 0.28)" : "rgba(255, 196, 64, 0.3)");
  halo.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = halo;
  ctx.fill();
}

/** Legendary finish over the portrait: gold inner rim and gold beads (exported for the ornament guard). */
export function legendaryFinish(ctx: CanvasRenderingContext2D, id: CardId, S: number): void {
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(1.5, 1.5, S - 3, S - 3, S * 0.12);
  ctx.strokeStyle = ARABIC ? "rgba(242, 198, 73, 0.95)" : "rgba(255, 213, 74, 0.95)";
  ctx.lineWidth = Math.max(1.5, S * 0.025);
  ctx.stroke();
  for (const t of legendaryBeads(id)) bead(ctx, t.x * S, t.y * S, t.r * S);
  ctx.restore();
}

export type CardFrameStyle =
  /** Flat base-colour fill; used for deck-builder collection tiles. */
  | "tile"
  /** Radial gradient jewel backdrop; used for battle hand cards. */
  | "hud";

export interface CardFrameOptions {
  /**
   * Canvas resolution in pixels (width = height).
   * Defaults to 128 for "tile", 80 for "hud".
   */
  size?: number;
  /**
   * Visual style:
   * - "tile" – solid colour fill with rounded clip (deck builder).
   * - "hud"  – radial gradient backdrop centred on the portrait (battle HUD).
   */
  style?: CardFrameStyle;
  /**
   * Paint the rarity gems (rarityPips.ts) into the picture's bottom end
   * corner. For tiles whose picture is this canvas alone; tiles with a
   * picture box (.v2-tile-art, .v2-ci-art) add the DOM gems instead.
   */
  pips?: boolean;
}

/**
 * Renders a card-portrait canvas:
 *   1. Coloured/gradient backdrop clipped to a rounded rectangle.
 *   2. Subtle inner highlight rim.
 *   3. Pre-rendered 3-D portrait (troops, buildings and spells); 2-D art
 *      only when no 3-D picture can be made (no WebGL).
 *
 * The returned canvas is a fresh element every call — callers own its lifetime.
 */
export function makeCardCanvas(id: CardId, opts: CardFrameOptions = {}): HTMLCanvasElement {
  const style = opts.style ?? "tile";
  const S = opts.size ?? (style === "hud" ? 80 : 128);

  const canvas = document.createElement("canvas");
  // Supersample for retina: the canvas is CSS-sized by its container, so
  // doubling the backing store just makes the art crisp on phones.
  const dpr = Math.min(2, (typeof devicePixelRatio !== "undefined" ? devicePixelRatio : 1) || 1);
  canvas.width = canvas.height = Math.round(S * dpr);
  const ctx = canvas.getContext("2d")!;
  ctx.scale(dpr, dpr);
  const base = CARD_COLOR[id];

  const legendary = isLegendaryRarity(getCard(id).rarity);

  // Clip path shared by fill and rim stroke.
  ctx.beginPath();
  ctx.roundRect(1, 1, S - 2, S - 2, S * 0.12);

  if (style === "hud") {
    const cx = S * 0.5;
    const cy = S * 0.55;
    const g = ctx.createRadialGradient(cx, cy * 0.55, S * 0.06, cx, cy, S * 0.65);
    g.addColorStop(0, "#ffffff33");
    g.addColorStop(0.25, base);
    g.addColorStop(1, "#0a0e16");
    ctx.fillStyle = g;
  } else {
    ctx.fillStyle = base;
  }
  ctx.fill();
  if (legendary) legendaryHalo(ctx, S);

  // Subtle inner highlight rim so cards pop from dark backgrounds.
  ctx.strokeStyle = "rgba(255,255,255,0.18)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const portrait = cardPortrait(id);
  if (portrait) {
    // Inside the tile's rounded edge: a picture that reaches its corners
    // (the Comet's tail, a spell's sparks) never pokes past the frame.
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(1, 1, S - 2, S - 2, S * 0.12);
    ctx.clip();
    if (style === "hud") {
      // Bleed portrait slightly outside the tile for a dynamic crop.
      ctx.drawImage(portrait, -6, -2, S + 12, S + 12);
    } else {
      const m = S * 0.04;
      ctx.drawImage(portrait, m, 0, S - m * 2, S - m * 2);
    }
    ctx.restore();
  } else {
    drawCardArt(ctx, id, S / 2, S * 0.54, S * 0.5);
  }
  if (legendary) legendaryFinish(ctx, id, S);
  if (opts.pips) drawRarityPips(ctx, getCard(id).rarity, S, S, ARABIC);

  return canvas;
}
