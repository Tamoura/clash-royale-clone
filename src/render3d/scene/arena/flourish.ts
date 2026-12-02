/**
 * The set's small flourish as a match phase begins (the last minute,
 * overtime), one per edition: in the Golden Age the lanterns flare and the
 * crowd claps; in Classic a gust blows through, streaming the weather
 * sideways and tugging the far lantern string. Timings and the envelope
 * are pure (tested); scene3d.phaseFlourish starts them, sky.ts and
 * build.ts apply them. Nothing moves with reduced motion.
 */

/** How long the lanterns flare (seconds). */
export const LANTERN_FLARE_SEC = 1.4;
/**
 * How much brighter the lanterns get at the flare's peak (x1.3). Only the
 * lantern glow rises; the bloom pass, its threshold and the screen-flash
 * cap are untouched.
 */
export const LANTERN_FLARE_GAIN = 0.3;
/** How long the crowd claps (it cheers, arms up). */
export const CLAP_SEC = 1.3;
/** How long the gust blows. */
export const GUST_SEC = 1.6;
/** How far (world units) the gust carries the weather sideways at its peak, before each particle's own share. */
export const GUST_DRIFT = 1.6;
/** How far the far lantern string sways at the gust's peak (world units). */
export const GUST_SWAY = 0.12;

/**
 * 0..1 over an effect's life, from the seconds `left` of `total`: a quick
 * rise over the first 15%, then a slow fall to 0. One swell, never a pulse.
 */
export function flourishEnvelope(left: number, total: number): number {
  if (!(left > 0) || !(total > 0)) return 0;
  const k = 1 - Math.min(1, left / total);
  return k < 0.15 ? k / 0.15 : Math.pow((1 - k) / 0.85, 1.5);
}
