/**
 * SWARM MATES: fifteen little friends, not one lump. A packed swarm is one
 * card fifteen times over, so from the battle camera it was one flat patch
 * of team colour. Each member now differs a little from its neighbours, by
 * its place in the pack (never by chance, so a replay looks the same):
 *
 * - cloth in one of three close shades of its team's colour;
 * - one of three caps (rules.ts SWARM RULE; the caps share the card's one
 *   geometry, and the shader leaves out the two it does not wear);
 * - a size a little under or at the card's own;
 * - one of MATE_BEATS beats, so the pack bobs one after another (units of
 *   one beat share one pose, animate.ts swarmLeader).
 *
 * The shader also paints a dark edge round each mate (bake.ts), where a
 * lone troop has its light one, so heads side by side stay apart. Drawing
 * only: every mate stands, walks and fights exactly where the battle says.
 */
import type { Vector4 } from "three";
import type { KitUnit } from "./unit";

/** The three shades: a lighter one (over 0: each channel 1.7 times it toward its square root, then a third of it toward white, so it stays a strong colour and never goes chalky) or a darker one (under 0). */
export const MATE_SHADES: readonly number[] = [0, 0.3, -0.24];
/** The three sizes, as a share of the card's own: packed bodies leave a little air between them. */
export const MATE_SIZES: readonly number[] = [0.96, 0.9, 1.0];
/** Caps a swarm card's geometry holds (Extra.mate 1 to MATE_CAPS). */
export const MATE_CAPS = 3;
/** Beats in a swarm. */
export const MATE_BEATS = 3;

export interface Mate {
  shade: number;
  /** 1 to MATE_CAPS. */
  cap: number;
  beat: number;
  size: number;
}

/** How the `n`th member of the field looks: neighbours (one or three apart) never match in both shade and cap. */
export function mateOf(n: number): Mate {
  const a = ((n % 3) + 3) % 3;
  const b = ((Math.floor(n / 3) % 3) + 3) % 3;
  const c = ((Math.floor(n / 9) % 3) + 3) % 3;
  return { shade: MATE_SHADES[(a + b) % 3], cap: 1 + ((a + 2 * b + c) % 3), beat: (a + c) % MATE_BEATS, size: MATE_SIZES[(b + 2 * a + c) % 3] };
}

/** How much higher or lower than its card a flyer of a swarm hovers (world units): wings beat over and under each other. */
export const MATE_HOVER: readonly number[] = [0, 0.26, -0.18];

/** Where a cast material keeps its mate uniform: x the shade, y the cap, z 1 for the dark edge of a swarm mate. */
export const MATE_KEY = "mate";

/** Dress a unit fresh from makeKitTroop as the `n`th mate of its swarm. */
export function dressMate(u: KitUnit, n: number): void {
  const m = mateOf(n);
  const look = (u.mesh.material as { userData: Record<string, unknown> }).userData[MATE_KEY] as { value: Vector4 } | undefined;
  look?.value.set(m.shade, m.cap, 1, 0);
  u.beat = m.beat;
  u.scale *= m.size;
  u.height *= m.size;
  u.group.scale.setScalar(u.scale);
  const walk = u.actions.walk;
  walk.time = (m.beat / MATE_BEATS) * walk.getClip().duration;
}
