/**
 * Where it is wet (round 13): which looks are a street after rain, which have
 * polished or frozen floors, and where the puddles lie. Plain numbers, shared
 * by the painted floor (groundPaint.ts) and the mirror (mirror.ts), so both
 * draw the same shores.
 */
import type { ArenaLook } from "../../arenaLooks";

/** How a look's floor mirrors: a street after rain, or a polish of this strength (0 none). */
export interface Wetness {
  street: boolean;
  polish: number;
  /** A street's evening sky in a puddle: overhead, and in its lit clouds. */
  sky: readonly [number, number];
  /** A street's paving: a stone's width, height and shift from row to row (tiles; groundPaint.ts lays it). */
  lay: readonly [number, number, number];
}
const polished = (polish: number): Wetness => ({ street: false, polish, sky: [0, 0], lay: [1, 1, 0] });
const DRY = polished(0);
const WET: Readonly<Record<string, Wetness>> = {
  souk: { street: true, polish: 0, sky: [0x141c3c, 0x4a5288], lay: [0.9, 0.5, 0.5] },
  neon: { street: true, polish: 0, sky: [0x17184a, 0x6a50a8], lay: [1, 1, 0] },
  // The penguins' ice, the snow, the high peaks; then the palaces' marble and the medina's tiles.
  ice: polished(0.42),
  snow: polished(0.16),
  atlas: polished(0.3),
  alhambra: polished(0.36),
  andalus: polished(0.24),
  courtyard: polished(0.2),
  medina: polished(0.36),
};
export const wetness = (look: ArenaLook): Wetness => WET[look.id] ?? DRY;

/**
 * Puddles of the far half [x, z, half-width, half-length] (world units); the
 * near half is the same turned round, so both players look across the same
 * street. The big one lies before the King, where his whole castle fits;
 * others lie beside the side towers and along the bank. The lanes only cut
 * the edges of them. Broad and round on purpose: no thin curved ones.
 */
export const PUDDLES: ReadonlyArray<readonly [number, number, number, number]> = [
  [-0.9, -8.8, 2.3, 1.5], [1.5, -8.2, 1.5, 1.05], [-0.3, -7.2, 1.2, 0.7], // before the King
  [-7.7, -6.2, 0.95, 1.7], [-7.0, -4.9, 0.8, 0.7], // outside the left tower
  [3.6, -5.6, 1.15, 0.75], [2.6, -5.2, 0.7, 0.45], // by the right lane
  [8.0, -7.2, 0.8, 1.2],
  [-1.6, -2.8, 1.7, 0.62], [-0.4, -3.4, 0.9, 0.5], // along the bank
  [7.8, -3.0, 0.85, 0.7],
  [-7.6, -14.0, 1.2, 0.95], [7.2, -14.2, 1.5, 0.8], [2.9, -15.0, 0.9, 0.55],
];
/** A blob counts out to this many of its half-widths, and is exactly SHORE at one. */
const REACH = 1.848;
export const SHORE = 0.5;

/** How deep a spot (world units) lies in a puddle: under SHORE dry, 1 the middle of a big one. */
export function puddleAt(look: ArenaLook, x: number, z: number): number {
  const flip = look.islamic ? 1 : -1;
  let v = 0;
  for (const [px, pz, rx, rz] of PUDDLES) {
    for (const s of [1, -1]) {
      const dx = (x - px * flip * s) / (rx * REACH);
      const dz = (z - pz * s) / (rz * REACH);
      const d = dx * dx + dz * dz;
      if (d < 1) v += (1 - d) * (1 - d);
    }
  }
  return Math.min(1, v);
}
