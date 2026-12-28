/**
 * Particle presets for blows, shots and landings (spread into PRESETS,
 * presets.ts). Directional shapes are placed by hits.ts; what needs no
 * direction lives here as data. Same contract: nothing here is hot, puffs
 * wear the floor's dust, and nothing sprays rays out of a point.
 */
import { CELL, SMOKE_CELLS } from "./atlas";
import type { Layer } from "./presets";

/** Seconds a piece knocked loose lives, its one bounce included. */
export const PIECE_LIFE = 0.62;

export const HIT_PRESETS: Record<string, readonly Layer[]> = {
  // Dust rolling out from under a heavy blow.
  "hit-dust": [
    { pool: "alpha", cell: SMOKE_CELLS, count: 4, min: 3, life: [0.34, 0.5], dir: "out", speed: [1.4, 2.6], vy: [0.5, 1.2], area: 0.35, edge: true, height: 0.15, drag: 3.4, size0: [0.34, 0.5], size1: [0.62, 0.95], spin: [-1.2, 1.2], color0: 0xc9b99c, alpha0: 0.85, alpha1: 0, push: 0.4, floor: true, maxSize: 1.2 },
    { pool: "alpha", cell: SMOKE_CELLS, count: 4, life: [0.26, 0.4], dir: "out", speed: [3, 4.4], vy: [0.2, 0.6], area: 0.3, edge: true, height: 0.1, drag: 4.5, size0: [0.16, 0.24], size1: [0.3, 0.42], spin: [-2, 2], color0: 0xc9b99c, alpha0: 0.8, alpha1: 0, push: 0.4, floor: true, maxSize: 0.8 },
  ],
  // A flat hoop snapping out over the ground to `radius`.
  "hit-hoop": [
    { pool: "alpha", cell: CELL.HOOP, count: 1, life: 0.26, dir: "none", speed: 0, height: 0.06, size0: 0.5, size1: 2.2, ground: true, color0: 0xf0dcae, alpha0: 0.9, alpha1: 0 },
  ],
  // Flames licking up where a fire bolt burst.
  "shot-flames": [
    { pool: "alpha", cell: CELL.FLAME3, count: 4, min: 2, life: [0.24, 0.36], dir: "up", spread: 0.8, speed: [1.2, 2.2], area: 0.3, drag: 2.5, size0: [0.6, 0.78], size1: 0.2, spin: [-1.5, 1.5], color0: 0xffffff, alpha0: 1, alpha1: 0.2, push: 1.4, tint: false },
    { pool: "alpha", cell: SMOKE_CELLS, count: 2, life: [0.4, 0.55], delay: [0.05, 0.1], dir: "up", spread: 0.6, speed: [0.8, 1.3], area: 0.25, drag: 1.5, size0: 0.3, size1: [0.6, 0.75], spin: [-1, 1], color0: 0x8a7a6e, alpha0: 0.6, alpha1: 0, push: 0.8, tint: false },
  ],
  // Little zigzags crackling round where a spark hit (each its own way: no spray).
  "shot-zags": [
    { pool: "alpha", cell: CELL.ZAG, count: 4, min: 2, life: [0.12, 0.24], dir: "up", spread: 1.2, speed: [0.4, 1], area: 0.45, edge: true, height: [-0.3, 0.4], size0: [0.5, 0.62], size1: [0.3, 0.4], spin: [-6, 6], color0: 0xbdf0ff, alpha0: 1, alpha1: 0.3, push: 1.6 },
  ],
  // Round motes of magic drifting up.
  "shot-motes": [
    { pool: "alpha", cell: CELL.SPARK, count: 3, min: 2, life: [0.3, 0.45], dir: "up", spread: 1, speed: [1.2, 2.2], area: 0.3, drag: 2.5, gravity: -1, size0: [0.26, 0.34], size1: 0.1, color0: 0xb98bff, alpha0: 1, alpha1: 0.2, push: 1 },
  ],
  // Scraps of a kite or a feather or two.
  "shot-petals": [
    { pool: "alpha", cell: CELL.PETAL, count: 3, min: 1, life: [0.4, 0.6], dir: "out", speed: [0.8, 1.6], vy: [1, 1.8], area: 0.15, drag: 1.8, gravity: 5, size0: [0.3, 0.38], size1: [0.22, 0.28], spin: [-8, 8], color0: 0xb06ad8, alpha0: 1, alpha1: 0.3, push: 1 },
  ],
  // Smoke drifting off a barrel.
  "shot-smoke": [
    { pool: "alpha", cell: SMOKE_CELLS, count: 2, life: [0.35, 0.5], dir: "up", spread: 0.8, speed: [0.5, 1], area: 0.1, drag: 2, size0: [0.24, 0.3], size1: [0.5, 0.62], spin: [-1, 1], color0: 0xb4aca0, alpha0: 0.75, alpha1: 0, push: 0.8, tint: false, maxSize: 1 },
  ],
  // A number worth cheering (500 or more): gold beads tossed up over the blow.
  "big-hit": [
    { pool: "alpha", cell: CELL.SPARK, count: 5, min: 3, life: [0.42, 0.56], dir: "up", spread: 1, speed: [4, 5.6], area: 0.3, gravity: 13, size0: [0.34, 0.42], size1: 0.2, spin: [-9, 9], color0: 0xffd23f, alpha0: 1, alpha1: 0.4, push: 1, tint: false, scales: false },
  ],
  // A troop touches down: a crisp hoop in its team's colour snapping out to `radius`...
  "land-hoop": [
    { pool: "alpha", cell: CELL.SOFT, count: 1, life: 0.3, dir: "none", speed: 0, height: 0.05, size0: 1.6, size1: 2.2, ground: true, color0: 0x3b82f6, alpha0: 0.5, alpha1: 0 },
    { pool: "alpha", cell: CELL.HOOP, count: 1, life: 0.36, dir: "none", speed: 0, height: 0.07, size0: 0.55, size1: 2.2, ground: true, color0: 0x3b82f6, alpha0: 1, alpha1: 0 },
  ],
  // ...and the floor's dust thrown out from under its feet.
  "land-dust": [
    { pool: "alpha", cell: SMOKE_CELLS, count: 5, min: 3, life: [0.36, 0.55], dir: "out", speed: [1.2, 2.4], vy: [0.6, 1.4], area: 0.4, edge: true, height: 0.16, drag: 3, size0: [0.36, 0.54], size1: [0.66, 1.0], spin: [-1, 1], color0: 0xc9b99c, alpha0: 0.82, alpha1: 0, push: 0.5, floor: true, maxSize: 1.2 },
    { pool: "alpha", cell: SMOKE_CELLS, count: 5, min: 2, life: [0.28, 0.42], dir: "out", speed: [3, 4.8], vy: [0.2, 0.7], area: 0.35, edge: true, height: 0.1, drag: 4.4, size0: [0.16, 0.26], size1: [0.3, 0.46], spin: [-2, 2], color0: 0xc9b99c, alpha0: 0.8, alpha1: 0, push: 0.5, floor: true, maxSize: 0.8 },
  ],
  // Clods a heavy one kicks up.
  "land-clods": [
    { pool: "alpha", cell: CELL.CHIP, count: 5, min: 2, life: [0.5, 0.65], dir: "up", spread: 0.95, speed: [3.4, 5.2], area: 0.6, edge: true, height: 0.15, gravity: 15, size0: [0.24, 0.34], size1: [0.2, 0.26], spin: [-10, 10], color0: 0xa89a86, alpha0: 1, alpha1: 0.6, floor: true },
  ],
  // One of a swarm touches down: a small quick hoop, so the pack lands as a ripple.
  "swarm-hoop": [
    { pool: "alpha", cell: CELL.HOOP, count: 1, life: 0.26, dir: "none", speed: 0, height: 0.07, size0: 0.35, size1: 1.35, ground: true, color0: 0x3b82f6, alpha0: 0.9, alpha1: 0, scales: false },
  ],
};
