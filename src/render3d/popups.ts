/** Floating combat-text recipe for one batched hit. */
export interface DamageLabel {
  text: string;
  /** Sprite scale multiplier. */
  scale: number;
  /** CSS fill color. */
  color: string;
  /** A huge hit: the number gets a star and a burst. */
  crit?: boolean;
}

/** Art bible 8: every damage number is gold, stroked dark (glyphs.ts). */
export const DAMAGE_GOLD = "#ffd23f";
/** Crits and tower hits print about this much larger than a normal hit. */
export const BIG_HIT_SCALE = 1.3;

/** A small hit's number (under 100, and under 200): quieter, so the blow itself is the star. */
export const SMALL_HIT_SCALE = 0.6;
export const PLAIN_HIT_SCALE = 0.72;
/** A solid hit's (200 and more). */
export const SOLID_HIT_SCALE = 0.95;

/**
 * Label for `dmg` HP lost since the last popup, or null for chip
 * damage not worth a number. Size, not colour, says how big the hit was.
 */
export function damageLabel(dmg: number): DamageLabel | null {
  if (dmg < 25) return null;
  const text = String(Math.round(dmg));
  if (dmg >= 500) return { text, scale: BIG_HIT_SCALE, color: DAMAGE_GOLD, crit: true };
  if (dmg >= 200) return { text, scale: SOLID_HIT_SCALE, color: DAMAGE_GOLD };
  return { text, scale: dmg >= 100 ? PLAIN_HIT_SCALE : SMALL_HIT_SCALE, color: DAMAGE_GOLD };
}

/**
 * The same label on a tower: a step larger than on a troop, since a tower's
 * health decides the battle. A real blow (200 or more) prints BIG_HIT_SCALE,
 * a crit a step larger still; the small shots stay quiet here too.
 */
export function towerHitLabel(label: DamageLabel): DamageLabel {
  if (label.crit) return { ...label, scale: BIG_HIT_SCALE * 1.12 };
  return { ...label, scale: label.scale >= SOLID_HIT_SCALE ? BIG_HIT_SCALE : label.scale * 1.2 };
}

/*
 * Popup timing over its life (t = age / POPUP_LIFE, 0..1). The glyph
 * vertex shader in scene/fx/glyphs.ts evaluates the same curves; keep the
 * two in step.
 */

/** Seconds a damage number stays up. */
export const POPUP_LIFE = 0.8;

/** Size multiplier: pops past full size, settles, holds. */
export function popupScale(t: number): number {
  if (t <= 0) return 0.3;
  if (t < 0.12) return 0.3 + (1.25 - 0.3) * (t / 0.12);
  if (t < 0.25) return 1.25 - 0.25 * ((t - 0.12) / 0.13);
  return 1;
}

/** World units risen: quick at first, easing off. */
export function popupRise(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 1.1 * (1 - (1 - c) * (1 - c));
}

/** Opacity: solid, then fading over the last 35%. */
export function popupAlpha(t: number): number {
  if (t < 0.65) return 1;
  return Math.max(0, 1 - (t - 0.65) / 0.35);
}
