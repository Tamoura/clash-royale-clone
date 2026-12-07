/**
 * Where the card at a battle's start goes (round 10): a Gatekeeper's
 * portrait and line, a puzzle's goal, a challenge's "survive" goal. Its
 * place in the CSS (a fifth of the way down, styles/hud.css .hud-goal) sat
 * right on the far side towers' health bars on a phone, so for its first
 * five seconds a child could not see them.
 *
 * Now the card moves up or down, never sideways, to the spot nearest its
 * own that covers no tower's bar or number and none of the top band's
 * chips. It also keeps off the 3-2-1 countdown when there is room for that,
 * and stays in the far half of the board when it can, away from your own
 * towers. Where nothing is free of the bars (no such phone was found), the
 * spot that covers fewest of them.
 *
 * Pure: the HUD measures the card, the bars, the chips and the countdown,
 * and sets the card's top (render3d/hud.ts placeGoalCard).
 */

/** A box in page px. */
export interface SpotBox {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

/** Room kept between the card and anything it keeps off (px). */
export const START_CARD_GAP = 3;

export interface StartCardScene {
  /** The card where its CSS puts it (the spot it would rather keep), page px. */
  card: SpotBox;
  /** Never covered: every tower's bar and number, the top band's chips. */
  hard: readonly SpotBox[];
  /** Kept off when there is room: the countdown. */
  soft: readonly SpotBox[];
  /** The highest the card's top may go and the lowest its bottom may reach (page px). */
  top: number;
  bottom: number;
  /** The board's middle (page px): a card above it stays in the far half. */
  middle: number;
}

function hits(a: SpotBox, list: readonly SpotBox[], gap: number): number {
  let n = 0;
  for (const b of list) {
    if (b.x0 < a.x1 && b.x1 > a.x0 && b.y0 < a.y1 + gap && b.y1 > a.y0 - gap) n++;
  }
  return n;
}

/**
 * The card's top (page px). Candidates are its own spot, the highest it may
 * go, and the spots just above and just below everything it keeps off;
 * the best is the one that covers the fewest bars and chips, then keeps
 * off the countdown, then stays in the far half, then moves least.
 */
export function startCardTop(s: StartCardScene): number {
  const h = s.card.y1 - s.card.y0;
  const want = s.card.y0;
  const lo = s.top;
  const hi = s.bottom - h;
  if (hi < lo) return want;
  const g = START_CARD_GAP;
  const tops = new Set<number>([want, lo]);
  for (const b of [...s.hard, ...s.soft]) {
    tops.add(b.y1 + g);
    tops.add(b.y0 - g - h);
  }
  let best = want;
  let bestKey: number[] | null = null;
  for (const t of tops) {
    if (t < lo || t > hi) continue;
    const box = { x0: s.card.x0, x1: s.card.x1, y0: t, y1: t + h };
    const key = [hits(box, s.hard, g), hits(box, s.soft, g), t + h <= s.middle ? 0 : 1, Math.abs(t - want)];
    if (!bestKey || lessThan(key, bestKey)) {
      best = t;
      bestKey = key;
    }
  }
  return best;
}

function lessThan(a: readonly number[], b: readonly number[]): boolean {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] < b[i];
  return false;
}

/**
 * Where the 3-2-1 countdown is drawn (page px), whatever it shows now: the
 * banner's own box (style.css #banner: 34% down its layer, the whole width)
 * and the countdown's line, clamp(60px, 16vw, 86px) times the display text
 * scale, about 1.25 lines tall. Its box is read from the banner's layout
 * (`bannerTop` and its sides, page px), never from what it shows now: it
 * may still hold the last battle's words, or nothing, before the first beat.
 */
export function countdownBox(o: { viewW: number; bannerTop: number; bannerLeft: number; bannerWidth: number; textScale: number }): SpotBox {
  const display = 1 + (o.textScale - 1) / 2;
  const font = Math.min(86, Math.max(60, 0.16 * o.viewW)) * display;
  return { x0: o.bannerLeft, x1: o.bannerLeft + o.bannerWidth, y0: o.bannerTop, y1: o.bannerTop + font * 1.25 };
}
