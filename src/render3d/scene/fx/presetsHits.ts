/**
 * Particle presets for blows, shots and landings (spread into PRESETS,
 * presets.ts). Directional shapes are placed by hits.ts; what needs no
 * direction lives here as data. Same contract: nothing here is hot, puffs
 * wear the floor's dust, and nothing sprays rays out of a point.
 */
import { HOLD } from "../../particles";
import { CELL, SMOKE_CELLS } from "./atlas";
import type { Layer } from "./presets";

/** A puff of the floor's dust rolling out over the ground. */
const DUST: Layer = {
  pool: "alpha", cell: SMOKE_CELLS, count: 5, min: 3, life: [0.36, 0.55], dir: "out", speed: [1.2, 2.4], vy: [0.6, 1.4], area: 0.4, edge: true, height: 0.15,
  drag: 3, size0: [0.36, 0.54], size1: [0.66, 1], spin: [-1, 1], color0: 0xc9b99c, alpha1: HOLD, push: 0.5, floor: true, maxSize: 1.2,
};

export const HIT_PRESETS: Record<string, readonly Layer[]> = {
  // Dust thrown out from under a landing or a heavy blow: big slow puffs, small quick ones past them.
  "hit-dust": [DUST, { ...DUST, min: 2, life: [0.28, 0.42], speed: [3, 4.8], vy: [0.2, 0.7], drag: 4.4, size0: [0.16, 0.26], size1: [0.3, 0.46] }],
  // A flat hoop snapping out over the ground to `radius` (a landing's in its team's colour).
  "hit-hoop": [{ pool: "alpha", cell: CELL.HOOP, count: 1, life: 0.32, dir: "none", speed: 0, height: 0.07, size0: 0.5, size1: 2.2, ground: true, color0: 0xf0dcae }],
  // Flames licking up where a fire bolt burst.
  "shot-flames": [{ pool: "alpha", cell: CELL.FLAME3, count: 4, min: 2, life: [0.24, 0.36], dir: "up", spread: 0.8, speed: [1.2, 2.2], area: 0.3, drag: 2.5, size0: [0.6, 0.78], size1: 0.2, spin: [-1.5, 1.5], color0: 0xffffff, alpha1: 0.2, push: 2.4, tint: false }],
  // Smoke drifting off a barrel, or where a shot found nobody left to hit.
  "shot-smoke": [{ ...DUST, count: 2, min: 1, dir: "up", spread: 0.8, speed: [0.5, 1], vy: 0, area: 0.1, height: 0, size0: 0.27, size1: 0.56, color0: 0xcfc6b6, alpha0: 0.9, alpha1: 0, floor: undefined, push: 0.8 }],
};
