/**
 * The Sparks colour (the battle resource; the code still calls it elixir):
 * a bright spring mint, the game's own, in both editions. It replaced the
 * pink-purple the game first borrowed.
 *
 * Chosen to stay clear of everything else that carries meaning on screen,
 * also for colour-blind eyes (src/ui/sparksColors.test.ts measures it): the
 * team colours in both palettes (your blue, their red or orange, the blues
 * tuned per arena look), the four rarity colours (copper rare included), the
 * gold, and both editions' battle trays. Numbers on it keep the game's dark
 * outline, so they read on the bright mint as well as on the deep end.
 *
 * tokens.css holds the same values as CSS custom properties (--cr-elixir*);
 * the test keeps the two in step. Canvas and 3D art (the Sparks icon, the
 * Spark Well, the "not yet" placement pip) read them from here.
 */
export const SPARKS = Object.freeze({
  /** The Sparks colour itself: the bar, the droplets, the Spark Well's glow. */
  main: 0x3df0b8,
  /** Highlights: the top of the bar, a droplet's lit side, the Sparks hint ring. */
  light: 0xb9ffe6,
  /** The bar's middle. */
  mid: 0x22d69a,
  /** The deep end: a droplet's shaded side, the bottom of the bar. */
  dark: 0x0a845f,
  /** Deeper still, for a dark badge that carries white text. */
  deep: 0x086448,
  /** Rims round the droplets and the glint on a card's cost. */
  rim: 0xdcfff2,
  /** Mint words and numbers on a dark box (a card's cost in its info box, "x2 Sparks"). */
  text: 0x7ff0c8,
  /** The brighter mint of the last minute, when Sparks come twice as fast. */
  bright: 0x6ff7cd,
});

export type SparksShade = keyof typeof SPARKS;

/** CSS "#rrggbb" of a Sparks shade, for canvas and SVG art. */
export function sparksCss(shade: SparksShade): string {
  return "#" + SPARKS[shade].toString(16).padStart(6, "0");
}

