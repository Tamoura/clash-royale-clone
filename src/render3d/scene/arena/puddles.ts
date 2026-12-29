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
  /** What the damp takes from a street's stone it gives back where it has dried, so no court gets darker. */
  dry: number;
}
const polished = (polish: number): Wetness => ({ street: false, polish, sky: [0, 0], lay: [1, 1, 0], dry: 1 });
const DRY = polished(0);
const WET: Readonly<Record<string, Wetness>> = {
  souk: { street: true, polish: 0, sky: [0x1a2240, 0x6a6686], lay: [0.9, 0.5, 0.5], dry: 1.02 },
  neon: { street: true, polish: 0, sky: [0x2a2a4c, 0x8683b0], lay: [1, 1, 0], dry: 1.17 },
  // The penguins' ice and the high peaks' frost; then the palaces' marble and the medina's tiles.
  ice: polished(0.55),
  atlas: polished(0.36),
  alhambra: polished(0.48),
  andalus: polished(0.3),
  courtyard: polished(0.28),
  medina: polished(0.5),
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
  [-1.0, -8.9, 2.3, 1.5], [1.5, -8.3, 1.6, 1.15], [-0.4, -7.2, 1.3, 0.75], // before the King
  [-7.7, -6.1, 1.0, 1.7], [-6.9, -4.6, 0.8, 0.7], // outside the left tower
  [3.5, -5.5, 1.3, 0.8], [2.2, -4.9, 0.8, 0.5], // by the right lane
  [-1.9, -2.9, 1.7, 0.65], [-0.3, -3.5, 1.1, 0.6], // along the bank
  [-7.6, -14.0, 1.2, 0.95], [7.3, -14.1, 1.5, 0.9], // the far corners
];
/** A blob counts out to this many of its half-widths, and is exactly SHORE at one. */
const REACH = 1.848;
export const SHORE = 0.5;

/** Both halves' blobs, ready to add up: x, z and one over the reach either way, for the Golden Age (Classic mirrors x). */
const BLOBS = Float64Array.from(PUDDLES.flatMap(([x, z, rx, rz]) => [1, -1].flatMap((s) => [x * s, z * s, 1 / (rx * REACH), 1 / (rz * REACH)])));

/** How deep a spot (world units) lies in a puddle: under SHORE dry, 1 the middle of a big one. */
export function puddleAt(look: ArenaLook, x: number, z: number): number {
  const at = look.islamic ? x : -x;
  let v = 0;
  for (let i = 0; i < BLOBS.length; i += 4) {
    const dx = (at - BLOBS[i]) * BLOBS[i + 2];
    const dz = (z - BLOBS[i + 1]) * BLOBS[i + 3];
    const d = 1 - dx * dx - dz * dz;
    if (d > 0) v += d * d;
  }
  // Lobes and bays, not eggs.
  if (v > 0) v += Math.sin(x * 1.5 + Math.sin(z * 1.7) * 1.3) * Math.sin(z * 2.3 + x * 0.6 + 1) * 0.16 * Math.min(1, v * 2);
  return Math.min(1, Math.max(0, v));
}

/**
 * Garlands of lights strung high over the street, above the frame: a child
 * sees them only in the water and as soft streaks on the stones. Rows [z,
 * sag] over the whole width, a bulb every GARLAND_STEP; none over the lanes,
 * where the fight is. GARLAND: each bulb's image on the floor [x, z].
 */
const ROWS = [[-14.6, 0.8], [-9.4, 1.5], [-5.9, 0.9], [-3.6, 0.8], [-0.5, 0.4], [2.6, 0.8], [5, 0.9], [7.6, 1.5], [13.4, 0.8]] as const;
const GARLAND_STEP = 1.45;
export const GARLAND: ReadonlyArray<readonly [number, number]> = ROWS.flatMap(([z, sag], r) =>
  Array.from({ length: 13 }, (_, i) => (i - 6) * GARLAND_STEP + (r % 2) * 0.5)
    .filter((x) => Math.abs(Math.abs(x) - 5.5) > 1)
    .map((x) => [x, z + sag * (1 - ((x / 3.2) % 1) ** 2)] as const),
);
