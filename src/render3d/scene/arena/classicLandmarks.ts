/**
 * The Classic edition's landmarks (S06): each Classic place has one, in two
 * parts that every screen shows (on a phone the far set sits under the
 * scoreboard and the far King):
 *
 *  - a centrepiece on a small island in the middle of the river, between
 *    the bridges, built and checked like the Golden Age's (landmarks.ts,
 *    landmarkKit.ts: in the river, clear of the bridges, the lanes and
 *    every drop zone, low, still, within its triangle budget);
 *  - its floor emblem, the same picture flat in the middle of each half of
 *    the court (EMBLEM_Z), a quiet two-tone inlay a little lighter or darker
 *    than the floor: troops walk over it and nothing stands on it.
 *
 * Kites and pebbles, workshops and windmills, beehives and penguins: no
 * building of worship, no crescent, no star, no writing, no sign of any
 * faith. Kites are drawn as plain diamonds (no spars drawn), windmill
 * sails are set on a slant, each beside its stock, and every round shape is
 * a whole disc.
 */
import * as THREE from "three";
import type { ArenaLook } from "../../arenaLooks";
import { Sculpt, sculptMaterial, tone } from "../views/towerCraft";
import { TOP, ball, block, bush, cone, cyl, island, lamp, lit, type Kit, type LandmarkId } from "./landmarkKit";

// --- Shared pieces -----------------------------------------------------------

/** A flat diamond (a kite's face): `w` wide, `h` tall, standing in the x-y plane. */
function diamond(w: number, h: number, depth = 0.02): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(1, 1, depth);
  g.rotateZ(Math.PI / 4);
  g.scale(w / Math.SQRT2, h / Math.SQRT2, 1);
  return g;
}

/**
 * A diamond kite tipped back toward the camera: its face in one colour, a
 * smaller diamond of the second colour on it (no spars drawn), and a tail
 * of little bows.
 */
function kite(s: Sculpt, x: number, y: number, z: number, w: number, face: number, inner: number, tail: number, tilt = -0.6): void {
  const put = (g: THREE.BufferGeometry, c: number, dz: number): void => {
    g.rotateX(tilt);
    s.add(g, c, x, y, z + dz, 0, lit);
  };
  put(diamond(w, w * 1.35), face, 0);
  put(diamond(w * 0.5, w * 0.68, 0.024), inner, 0.004);
  for (let i = 0; i < 3; i++) {
    const g = new THREE.BoxGeometry(w * 0.2, w * 0.08, 0.02);
    g.rotateZ(0.7);
    g.rotateX(tilt);
    s.add(g, i % 2 ? face : tail, x + Math.sin(i * 1.3) * w * 0.08, y - w * (0.78 + i * 0.22) * Math.cos(tilt), z - w * (0.78 + i * 0.22) * Math.sin(tilt) + 0.01, 0, lit);
  }
}

/** A gabled roof: a three-sided prism along x. */
function roof(s: Sculpt, w: number, d: number, h: number, color: number, x: number, y0: number, z: number): void {
  const g = new THREE.CylinderGeometry(d * 0.62, d * 0.62, w, 3);
  g.rotateZ(Math.PI / 2);
  g.rotateX(Math.PI / 2);
  g.scale(1, h / (d * 0.93), 1);
  s.add(g, color, x, y0 + h * 0.33, z, 0, lit);
}

// --- The centrepieces --------------------------------------------------------

/** Snow on a landmark: a soft blue-white that holds its shape in daylight instead of glaring. */
const SNOW = 0xdfe8f0;

/** Kite Workshop: a kite maker's bench with a kite half made, spools, a box kite and paint pots. */
function kiteBench(k: Kit): void {
  const { s } = k;
  island(k, 0x8a7458);
  const wood = 0x9a6a38;
  const woodDk = 0x6a4626;
  // The bench: a long top on four legs.
  block(s, 1.5, 0.06, 0.46, wood, 0, TOP + 0.3, 0);
  for (const sx of [-0.66, 0.66]) for (const sz of [-0.18, 0.18]) block(s, 0.06, 0.3, 0.06, woodDk, sx, TOP, sz);
  // A kite lying on it, tipped up, and two spools of string.
  kite(s, -0.2, TOP + 0.46, 0.0, 0.5, 0xe0455a, 0xf2c14e, 0x3b6fe0, -1.1);
  for (const [x, c] of [[0.42, 0x3b6fe0], [0.6, 0x59b85a]] as const) {
    cyl(s, 0.06, 0.06, 0.08, c, x, TOP + 0.36, 0.08, 8);
    cyl(s, 0.075, 0.075, 0.015, woodDk, x, TOP + 0.44, 0.08, 8);
  }
  // A box kite on its end at one side: two open cells on corner sticks.
  for (const dy of [0.08, 0.38]) block(s, 0.24, 0.12, 0.24, 0x3b6fe0, -1.45, TOP + dy, 0, 0.5);
  block(s, 0.25, 0.5, 0.25, 0x6b4a2a, -1.45, TOP, 0, 0.5);
  block(s, 0.21, 0.52, 0.21, 0x3b6fe0, -1.45, TOP + 0.001, 0, 0.5);
  // Paint pots, a stack of sticks and a roll of kite cloth at the other side.
  [[1.3, 0.2, 0xe0455a], [1.5, -0.15, 0xf2c14e], [1.7, 0.18, 0x59b85a]].forEach(([x, z, c]) => {
    cyl(s, 0.08, 0.07, 0.12, 0xd8d0c0, x, TOP, z, 8);
    cyl(s, 0.07, 0.07, 0.01, c, x, TOP + 0.12, z, 8);
  });
  for (let i = 0; i < 4; i++) block(s, 0.7, 0.03, 0.03, 0xd8b070, 2.05, TOP + i * 0.03, -0.1 + (i % 2) * 0.03, 0.2);
  const roll = new THREE.CylinderGeometry(0.06, 0.06, 0.5, 8);
  roll.rotateX(Math.PI / 2);
  s.add(roll, 0xf28c28, 2.3, TOP + 0.06, 0.15, 0, lit);
  kite(s, -2.2, TOP + 0.3, 0, 0.28, 0x3b6fe0, 0xffffff, 0xe0455a, -0.7);
  block(s, 0.03, 0.25, 0.03, woodDk, -2.2, TOP, -0.12);
}

/** Pebble Lighthouse: a striped lighthouse on a heap of round pebbles, a rowing boat and lobster pots. */
function lighthouse(k: Kit): void {
  const { s } = k;
  island(k, 0x8a8478);
  const pebbles = [0xb8b0a0, 0x9a968e, 0xd0c8b4, 0x8a8e96, 0xa89c88];
  // The pebble heap the lighthouse stands on.
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const r = i % 2 ? 0.34 : 0.4;
    ball(s, 0.1 + (i % 3) * 0.02, pebbles[i % pebbles.length], Math.cos(a) * r, TOP + 0.06, Math.sin(a) * r * 0.7, 0.7, 6, 4);
  }
  cyl(s, 0.32, 0.38, 0.06, 0x9a968e, 0, TOP, 0, 12);
  // The tower: broad red and white bands, a dark gallery, the lamp and a red cap.
  cyl(s, 0.15, 0.22, 0.37, 0xf2ede2, 0, TOP + 0.06, 0, 12);
  for (const [y, r] of [[0.06, 0.218], [0.2, 0.19], [0.32, 0.165]] as const) cyl(s, r - 0.008, r + 0.004, 0.07, 0xd02a32, 0, TOP + y, 0, 12);
  cyl(s, 0.2, 0.2, 0.03, 0x2a2a34, 0, TOP + 0.43, 0, 12);
  lamp(k, 0, TOP + 0.5, 0, 0xfff2b0, 0.07);
  cone(s, 0.15, 0.08, 0xd02a32, 0, TOP + 0.565, 0, 10);
  // A rowing boat drawn up at one end, lobster pots and a coil of rope at the other.
  block(s, 0.7, 0.12, 0.3, 0x3b6fa0, -1.5, TOP, 0.05, 0.15);
  block(s, 0.6, 0.02, 0.24, 0xd8b070, -1.5, TOP + 0.1, 0.05, 0.15);
  block(s, 0.05, 0.04, 0.3, 0x8a5a2a, -1.5, TOP + 0.12, 0.05, 0.15);
  for (const [x, z] of [[1.35, 0.15], [1.65, -0.12], [1.95, 0.12]] as const) {
    block(s, 0.24, 0.16, 0.2, 0x8a6a42, x, TOP, z);
    block(s, 0.25, 0.03, 0.21, 0x5a4028, x, TOP + 0.16, z);
  }
  s.add(new THREE.TorusGeometry(0.1, 0.03, 4, 12).rotateX(Math.PI / 2), 0xd8c08a, 2.3, TOP + 0.03, 0, 0, lit);
  for (const x of [-2.3, -2.0, 2.45]) ball(s, 0.08, pebbles[Math.abs(Math.round(x * 10)) % pebbles.length], x, TOP + 0.05, -0.2, 0.7, 6, 4);
}

/** Windmill Gate: a little windmill, its four sails set on a slant, flour sacks and a hay bale. */
function windmill(k: Kit): void {
  const { s } = k;
  island(k, 0x6a8a48);
  // The mill: a white tower, a brown cap, a hub on the camera's side.
  cyl(s, 0.15, 0.22, 0.36, 0xf2ece0, 0, TOP, -0.05, 12);
  block(s, 0.1, 0.14, 0.02, 0x5a3a20, 0, TOP, 0.14);
  cone(s, 0.19, 0.14, 0x6a4228, 0, TOP + 0.36, -0.05, 12);
  const hubY = TOP + 0.37;
  const hubZ = 0.16;
  cyl(s, 0.03, 0.03, 0.04, 0x3a2a1a, 0, hubY - 0.02, hubZ, 8);
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    const len = 0.34;
    const cx = Math.sin(a) * len * 0.55;
    const cy = hubY + Math.cos(a) * len * 0.55;
    const stock = new THREE.BoxGeometry(0.02, len, 0.015);
    stock.rotateZ(-a);
    s.add(stock, 0x5a3a28, cx, cy, hubZ + 0.02, 0, lit);
    // The sail sits beside its stock, so the four read as sails, not a cross.
    const sail = new THREE.BoxGeometry(0.08, len * 0.82, 0.01);
    sail.rotateZ(-a);
    s.add(sail, i % 2 ? 0xf4ead8 : 0xe8dcc4, cx + Math.cos(a) * 0.05, cy - Math.sin(a) * 0.05, hubZ + 0.03, 0, lit);
  }
  // Flour sacks and a hay bale at each side, a wheelbarrow.
  for (const sx of [-1, 1]) {
    for (const [dx, dz] of [[0.75, 0.15], [0.95, -0.15], [1.1, 0.18]] as const) {
      ball(s, 0.12, 0xf0e8d8, sx * dx, TOP + 0.11, dz, 1.1, 6, 5);
      cone(s, 0.04, 0.06, 0xd8c8a8, sx * dx, TOP + 0.24, dz, 5);
    }
    const bale = new THREE.CylinderGeometry(0.16, 0.16, 0.3, 10);
    bale.rotateZ(Math.PI / 2);
    s.add(bale, 0xe0be5a, sx * 1.75, TOP + 0.16, 0, 0, lit);
    for (let i = 0; i < 4; i++) ball(s, 0.04, [0xfff176, 0xf48fb1, 0xffffff, 0xb39ddb][i], sx * (2.2 + (i % 2) * 0.15), TOP + 0.05, -0.25 + i * 0.16, 1, 5, 3);
  }
  block(s, 0.36, 0.08, 0.22, 0x8a5a2a, 0.45, TOP + 0.06, 0.32, 0.3);
}

/** Lavender Fields: three beehives on a stand among lavender bushes, and pots of honey. */
function beehives(k: Kit): void {
  const { s } = k;
  island(k, 0x8a7a6a);
  block(s, 1.3, 0.06, 0.34, 0x7a5a3a, 0, TOP + 0.08, 0);
  for (const sx of [-0.55, 0.55]) block(s, 0.06, 0.08, 0.3, 0x5a3a20, sx, TOP, 0);
  for (const x of [-0.42, 0, 0.42]) {
    for (let t = 0; t < 3; t++) block(s, 0.3, 0.1, 0.26, t % 2 ? 0xf2d26a : 0xf6f0e0, x, TOP + 0.14 + t * 0.1, 0);
    block(s, 0.36, 0.04, 0.32, 0x8a6a4a, x, TOP + 0.44, 0);
    block(s, 0.08, 0.02, 0.01, 0x3a2a1a, x, TOP + 0.16, 0.135);
  }
  // Lavender bushes toward each end, honey pots between.
  for (const sx of [-1, 1]) {
    for (const [dx, dz] of [[1.05, 0.15], [1.4, -0.15], [1.75, 0.18], [2.1, -0.1]] as const) {
      bush(s, 0.15, 0x6a8a52, sx * dx, TOP + 0.1, dz, 0.8);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        cone(s, 0.025, 0.12, i % 2 ? 0x8a6ad0 : 0x9a7ae0, sx * dx + Math.cos(a) * 0.08, TOP + 0.18, dz + Math.sin(a) * 0.06, 4);
      }
    }
    cyl(s, 0.06, 0.07, 0.1, 0xe8a020, sx * 0.85, TOP, -0.25, 8);
    cyl(s, 0.065, 0.065, 0.02, 0xf6f0e0, sx * 0.85, TOP + 0.1, -0.25, 8);
  }
}

/** Firefly Marsh: a duck house on its post, two ducks, cattails, lily pads, stepping stones and fireflies. */
function duckPond(k: Kit): void {
  const { s, look } = k;
  island(k, 0x5a6a3a);
  // The duck house on a post.
  cyl(s, 0.03, 0.04, 0.32, 0x5a4020, 0, TOP, 0, 6);
  block(s, 0.3, 0.18, 0.22, 0xb07a40, 0, TOP + 0.32, 0);
  roof(s, 0.36, 0.28, 0.12, 0x5a6a8a, 0, TOP + 0.5, 0);
  cyl(s, 0.05, 0.05, 0.01, 0x2a1a10, 0, TOP + 0.38, 0.112, 8);
  // Two ducks on the island.
  for (const [x, z, turn] of [[0.55, 0.25, -0.4], [-0.6, 0.2, 0.5]] as const) {
    ball(s, 0.1, 0xf6f0e0, x, TOP + 0.08, z, 0.75, 8, 6);
    ball(s, 0.06, 0x3a8a4a, x + Math.sin(turn) * 0.08, TOP + 0.18, z + Math.cos(turn) * 0.08, 1, 6, 5);
    const beak = new THREE.ConeGeometry(0.025, 0.06, 4);
    beak.rotateX(Math.PI / 2);
    beak.rotateY(turn);
    s.add(beak, 0xf2a020, x + Math.sin(turn) * 0.14, TOP + 0.17, z + Math.cos(turn) * 0.14, 0, lit);
  }
  // Cattails and reeds toward the ends, lily pads and stepping stones.
  for (const sx of [-1, 1]) {
    for (const [dx, dz] of [[1.2, -0.2], [1.35, 0.05], [1.5, -0.25], [2.2, 0.1], [2.35, -0.15]] as const) {
      cyl(s, 0.01, 0.012, 0.42, 0x5a7a2a, sx * dx, TOP, dz, 4);
      cyl(s, 0.03, 0.03, 0.1, 0x6a4022, sx * dx, TOP + 0.36, dz, 6);
    }
    for (const [dx, dz] of [[0.95, 0.38], [1.8, 0.42]] as const) cyl(s, 0.13, 0.13, 0.015, 0x3f8a3a, sx * dx, TOP, dz, 10);
    for (const dx of [0.95, 1.4, 1.85]) cyl(s, 0.09, 0.1, 0.03, 0xa8a090, sx * dx, TOP, -0.4, 8);
  }
  // Fireflies hovering low over the reeds.
  for (const [x, y, z] of [[-1.3, 0.62, 0], [1.4, 0.58, -0.1], [-2.0, 0.5, 0.15], [2.1, 0.55, 0.05], [0.3, 0.72, -0.15]] as const) {
    k.g.add(new THREE.SphereGeometry(0.03, 5, 4), look.lanterns?.[1] ?? 0xfff176, x, y, z);
    k.lamps.push({ x, y, z, color: look.lanterns?.[1] ?? 0xfff176 });
  }
}

/** Treehouse Woods: a little tree holding a treehouse, its rope ladder, a tyre swing and mushrooms. */
function treehouse(k: Kit): void {
  const { s, look } = k;
  island(k, 0x6a7a48);
  // The tree: a trunk, a deck, the little house and a crown behind it.
  cyl(s, 0.07, 0.11, 0.42, 0x6a4a2a, 0, TOP, -0.12, 7);
  bush(s, 0.16, look.tree.leafA, -0.2, TOP + 0.36, -0.28, 0.75);
  bush(s, 0.14, look.tree.leafB, 0.18, TOP + 0.34, -0.28, 0.75);
  bush(s, 0.13, look.tree.leafA, 0.0, TOP + 0.46, -0.24, 0.75);
  block(s, 0.48, 0.03, 0.36, 0x9a6a3a, 0, TOP + 0.28, 0.04);
  block(s, 0.3, 0.18, 0.22, 0xd8603a, 0, TOP + 0.31, 0.06);
  roof(s, 0.36, 0.3, 0.12, 0x6a4426, 0, TOP + 0.49, 0.06);
  block(s, 0.08, 0.08, 0.01, 0xffe08a, 0.06, TOP + 0.37, 0.175);
  block(s, 0.07, 0.12, 0.01, 0x5a3418, -0.07, TOP + 0.31, 0.175);
  // The rope ladder down the front.
  block(s, 0.12, 0.28, 0.01, 0xc8a060, 0.2, TOP, 0.23);
  for (let r = 0; r < 4; r++) block(s, 0.14, 0.015, 0.02, 0x8a5a2a, 0.2, TOP + 0.04 + r * 0.065, 0.235);
  // A tyre swing from a little frame at one end, mushrooms and bushes at the other.
  for (const dx of [-0.22, 0.22]) block(s, 0.04, 0.5, 0.04, 0x6a4426, -1.6 + dx, TOP, 0);
  block(s, 0.5, 0.04, 0.04, 0x6a4426, -1.6, TOP + 0.5, 0);
  for (const dx of [-0.05, 0.05]) block(s, 0.01, 0.26, 0.01, 0xd8b880, -1.6 + dx, TOP + 0.24, 0);
  s.add(new THREE.TorusGeometry(0.1, 0.035, 5, 12), 0x2a2a2a, -1.6, TOP + 0.2, 0, 0, lit);
  for (const [x, z, r] of [[1.2, 0.2, 0.06], [1.4, -0.1, 0.08], [1.65, 0.15, 0.05]] as const) {
    cyl(s, r * 0.4, r * 0.5, r * 1.2, 0xf0e8d8, x, TOP, z, 6);
    s.add(new THREE.SphereGeometry(r, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), 0xd83a3a, x, TOP + r * 1.1, z, 0, lit);
  }
  for (const sx of [-1, 1]) bush(s, 0.16, look.tree.leafB, sx * 2.2, TOP + 0.1, 0, 0.8);
}

/** Glass Kilns: a little round kiln glowing at the mouth, tables of coloured glass and a great glass marble. */
function glassKiln(k: Kit): void {
  const { s } = k;
  island(k, 0x4a4044);
  const brick = 0x9a4a32;
  cyl(s, 0.3, 0.32, 0.2, brick, 0, TOP, -0.05, 12);
  s.add(new THREE.SphereGeometry(0.3, 12, 5, 0, Math.PI * 2, 0, Math.PI / 2), tone(brick, 0.9), 0, TOP + 0.2, -0.05, 0, lit);
  cyl(s, 0.05, 0.06, 0.16, tone(brick, 0.75), 0.12, TOP + 0.42, -0.12, 6);
  // The glowing mouth on the camera's side, in the glow mesh.
  const mouth = new THREE.CylinderGeometry(0.13, 0.13, 0.02, 10);
  mouth.rotateX(Math.PI / 2);
  k.g.add(mouth, 0xff8a3a, 0, TOP + 0.13, 0.27);
  k.g.add(new THREE.CylinderGeometry(0.045, 0.045, 0.01, 8), 0xffa040, 0.12, TOP + 0.585, -0.12);
  k.lamps.push({ x: 0, y: TOP + 0.13, z: 0.3, color: 0xff8a3a });
  // Two little tables of glass: bottles, bowls and vases in clear bright colours.
  const glass = [0x3b8fe0, 0x3fc07a, 0xf2a83a, 0xe055a0, 0x59d6c8, 0xb070e0];
  for (const sx of [-1, 1]) {
    const x0 = sx * 1.25;
    block(s, 0.8, 0.04, 0.36, 0x6a4426, x0, TOP + 0.2, 0);
    for (const dx of [-0.34, 0.34]) block(s, 0.04, 0.2, 0.3, 0x5a3a20, x0 + dx, TOP, 0);
    for (let i = 0; i < 4; i++) {
      const c = glass[(i + (sx > 0 ? 2 : 0)) % glass.length];
      const x = x0 - 0.27 + i * 0.18;
      if (i % 2) cyl(s, 0.035, 0.05, 0.14, c, x, TOP + 0.24, 0.04, 6);
      else ball(s, 0.055, c, x, TOP + 0.29, 0.04, 1, 6, 5);
    }
  }
  // The great glass marble on its stand at one end, sand sacks at the other.
  cyl(s, 0.1, 0.13, 0.12, 0x3a3234, 2.15, TOP, 0, 8);
  ball(s, 0.15, 0x59d6c8, 2.15, TOP + 0.27, 0, 1, 10, 8);
  for (const [x, z] of [[-2.1, 0.1], [-2.3, -0.12]] as const) ball(s, 0.12, 0xd8c8a0, x, TOP + 0.09, z, 0.8, 6, 5);
}

/** Penguin Bay: an igloo with its doorway, penguins, a fishing hole and a fish. */
function igloo(k: Kit): void {
  const { s } = k;
  island(k, 0x7a8898);
  // A cap of snow on the island stone.
  cyl(s, 0.6, 0.62, 0.02, SNOW, 0, TOP, 0, 12);
  s.add(new THREE.SphereGeometry(0.36, 12, 5, 0, Math.PI * 2, 0, Math.PI / 2), SNOW, 0, TOP, -0.08, 0, lit);
  for (const y of [0.1, 0.2]) s.add(new THREE.TorusGeometry(Math.sqrt(0.36 * 0.36 - y * y), 0.01, 3, 12).rotateX(Math.PI / 2), 0xa8bccc, 0, TOP + y, -0.08, 0, lit);
  // The doorway tunnel toward the camera: a round tube half sunk in the snow.
  const tunnel = new THREE.CylinderGeometry(0.12, 0.12, 0.2, 10);
  tunnel.rotateX(Math.PI / 2);
  s.add(tunnel, SNOW, 0, TOP, 0.32, 0, lit);
  const door = new THREE.CylinderGeometry(0.085, 0.085, 0.01, 10);
  door.rotateX(Math.PI / 2);
  s.add(door, 0x2a4a6a, 0, TOP + 0.02, 0.425, 0, lit);
  // Penguins: black backs, white fronts, orange beaks, facing the court.
  const penguin = (x: number, z: number, sc: number, turn: number): void => {
    ball(s, 0.075 * sc, 0x1e2430, x, TOP + 0.1 * sc, z, 1.4, 7, 5);
    ball(s, 0.06 * sc, 0xf8fbff, x + Math.sin(turn) * 0.025 * sc, TOP + 0.09 * sc, z + Math.cos(turn) * 0.025 * sc, 1.3, 6, 4);
    ball(s, 0.05 * sc, 0x1e2430, x, TOP + 0.22 * sc, z, 1, 6, 5);
    const beak = new THREE.ConeGeometry(0.015 * sc, 0.045 * sc, 4);
    beak.rotateX(Math.PI / 2);
    beak.rotateY(turn);
    s.add(beak, 0xf2a020, x + Math.sin(turn) * 0.055 * sc, TOP + 0.21 * sc, z + Math.cos(turn) * 0.055 * sc, 0, lit);
  };
  for (const [x, z, sc, turn] of [[0.8, 0.12, 1.3, -0.3], [1.1, -0.1, 1.0, 0.2], [-0.85, 0.1, 1.25, 0.3], [-1.15, -0.12, 0.9, -0.2]] as const) {
    penguin(x, z, sc, turn);
  }
  // A fishing hole with a fish beside it, and snow mounds at the ends.
  cyl(s, 0.16, 0.16, 0.012, 0x1a3a5a, 1.85, TOP + 0.005, 0, 10);
  ball(s, 0.05, 0x8aa0b8, 2.1, TOP + 0.03, 0.12, 0.5, 6, 4);
  for (const sx of [-1, 1]) bush(s, 0.2, SNOW, sx * 2.25, TOP + 0.02, -0.05, 0.6);
  bush(s, 0.14, SNOW, -1.75, TOP + 0.02, 0.15, 0.6);
}

/** Marble Run: a little toy marble run, its ramps zigzagging down three posts, marbles and blocks. */
function marbleRun(k: Kit): void {
  const { s, look } = k;
  island(k, 0x4a4478);
  const toys = [0xe0455a, 0x3b6fe0, 0xf2c14e, 0x59c8a0, 0xb070e0];
  const pink = look.neon?.enemy ?? 0xff4fd8;
  const cyan = 0x59d6ff;
  // Three posts stepping down, ramps between them.
  const posts: Array<[number, number]> = [[-0.55, 0.5], [0, 0.38], [0.55, 0.26]];
  for (const [x, h] of posts) block(s, 0.08, h, 0.08, 0xf2ece0, x, TOP, -0.08);
  for (let i = 0; i < 2; i++) {
    const [x0, h0] = posts[i];
    const [x1, h1] = posts[i + 1];
    const len = Math.hypot(x1 - x0, h1 - h0) + 0.08;
    const g = new THREE.BoxGeometry(len, 0.025, 0.12);
    g.rotateZ(Math.atan2(h1 - h0, x1 - x0));
    s.add(g, toys[i], (x0 + x1) / 2, TOP + (h0 + h1) / 2, 0.02, 0, lit);
    const rail = new THREE.BoxGeometry(len, 0.015, 0.015);
    rail.rotateZ(Math.atan2(h1 - h0, x1 - x0));
    k.g.add(rail, i ? cyan : pink, (x0 + x1) / 2, TOP + (h0 + h1) / 2 + 0.03, 0.085);
    ball(s, 0.04, toys[(i + 2) % toys.length], (x0 + x1) / 2, TOP + (h0 + h1) / 2 + 0.05, 0.02, 1, 8, 6);
  }
  // A funnel on the top post, a cup at the foot.
  s.add(new THREE.ConeGeometry(0.12, 0.12, 10).rotateX(Math.PI), 0xf2c14e, -0.55, TOP + 0.56, -0.08, 0, lit);
  cyl(s, 0.09, 0.07, 0.08, 0x59c8a0, 0.85, TOP, 0.05, 10);
  k.lamps.push({ x: 0, y: TOP + 0.5, z: 0.08, color: cyan });
  // Heaps of marbles and stacked building blocks toward the ends.
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 5; i++) ball(s, 0.07, toys[(i + (sx > 0 ? 1 : 0)) % toys.length], sx * (1.3 + (i % 3) * 0.14), TOP + 0.07 + (i > 2 ? 0.1 : 0), (i % 2 ? 0.1 : -0.08), 1, 8, 6);
    let y = TOP;
    for (let t = 0; t < 3; t++) {
      const sz = 0.26 - t * 0.05;
      block(s, sz, sz * 0.8, sz, toys[(t + (sx > 0 ? 2 : 0)) % toys.length], sx * 2.05 + (t % 2 ? 0.03 : -0.02), y, 0, t * 0.4);
      y += sz * 0.8;
    }
  }
}

/** Sledge Hill: a snowman in a scarf, a wooden sledge with a box kite on it, snowballs and small snowy pines. */
function snowman(k: Kit): void {
  const { s, look } = k;
  island(k, 0x7a8494);
  cyl(s, 0.62, 0.64, 0.02, SNOW, 0, TOP, 0, 12);
  // The snowman.
  ball(s, 0.17, SNOW, 0, TOP + 0.15, 0, 1, 10, 8);
  ball(s, 0.125, SNOW, 0, TOP + 0.4, 0, 1, 10, 8);
  ball(s, 0.09, SNOW, 0, TOP + 0.58, 0, 1, 10, 8);
  const nose = new THREE.ConeGeometry(0.018, 0.08, 5);
  nose.rotateX(Math.PI / 2);
  s.add(nose, 0xf28c28, 0, TOP + 0.58, 0.12, 0, lit);
  for (const e of [-1, 1]) ball(s, 0.012, 0x1a1a1a, e * 0.03, TOP + 0.61, 0.08, 1, 4, 3);
  for (let i = 0; i < 3; i++) ball(s, 0.012, 0x1a1a1a, 0, TOP + 0.32 + i * 0.06, 0.12, 1, 4, 3);
  cyl(s, 0.1, 0.1, 0.04, 0xd83a3a, 0, TOP + 0.48, 0, 10);
  block(s, 0.04, 0.12, 0.015, 0xd83a3a, 0.05, TOP + 0.38, 0.09);
  for (const e of [-1, 1]) {
    const arm = new THREE.CylinderGeometry(0.008, 0.008, 0.22, 3);
    arm.rotateZ(-e * 1.0);
    s.add(arm, 0x5a3a20, e * 0.2, TOP + 0.45, 0, 0, lit);
  }
  // A wooden sledge with a little box kite tied on.
  for (const e of [-0.08, 0.08]) block(s, 0.5, 0.02, 0.02, 0x8a2a2a, 0.85, TOP, e + 0.1);
  block(s, 0.4, 0.03, 0.2, 0xb8844a, 0.85, TOP + 0.05, 0.1);
  for (const dy of [0.0, 0.14]) block(s, 0.12, 0.06, 0.12, 0x3b6fe0, 0.85, TOP + 0.08 + dy, 0.1, 0.4);
  // A heap of snowballs, small snowy pines toward the ends.
  for (let i = 0; i < 5; i++) ball(s, 0.06, SNOW, -0.85 + (i % 3) * 0.12, TOP + 0.06 + (i > 2 ? 0.09 : 0), 0.12 - (i % 2) * 0.1, 1, 6, 5);
  for (const [x, sc] of [[-1.6, 1.0], [-2.15, 0.8], [1.65, 0.9], [2.2, 1.1]] as const) {
    cyl(s, 0.03, 0.04, 0.08, look.tree.trunk, x, TOP, 0, 5);
    cone(s, 0.17 * sc, 0.26 * sc, look.tree.leafB, x, TOP + 0.06, 0, 7);
    cone(s, 0.12 * sc, 0.2 * sc, look.tree.leafA, x, TOP + 0.06 + 0.16 * sc, 0, 7);
    cone(s, 0.07 * sc, 0.1 * sc, SNOW, x, TOP + 0.06 + 0.3 * sc, 0, 7);
  }
}

/** Kite Festival: the prize kite on a three-step podium, ribbons, small kites on sticks and bunting. */
function prizeKite(k: Kit): void {
  const { s } = k;
  island(k, 0xb8a888);
  // The podium: three steps, the middle one highest.
  block(s, 0.3, 0.16, 0.3, 0xd8d0c0, -0.3, TOP, 0.05);
  block(s, 0.3, 0.24, 0.3, 0xf2ece0, 0, TOP, 0.05);
  block(s, 0.3, 0.1, 0.3, 0xc8bca8, 0.3, TOP, 0.05);
  for (const [x, y, c] of [[-0.3, 0.16, 0xc0c4cc], [0, 0.24, 0xf2c14e], [0.3, 0.1, 0xd88a3a]] as const) block(s, 0.12, 0.012, 0.012, c, x, TOP + y - 0.05, 0.2);
  // The prize kite on its stand, tipped back toward the camera.
  block(s, 0.025, 0.16, 0.025, 0x6b4a2a, 0, TOP + 0.24, -0.02);
  kite(s, 0, TOP + 0.5, -0.04, 0.24, 0xe0455a, 0xf2c14e, 0x3b6fe0, -0.5);
  // Small kites on sticks and prize ribbons toward each end.
  const colors = [0x3b6fe0, 0x59b85a, 0xb070e0, 0xf28c28];
  for (const sx of [-1, 1]) {
    for (const [dx, i] of [[1.0, 0], [1.6, 1]] as const) {
      block(s, 0.02, 0.3, 0.02, 0x6b4a2a, sx * dx, TOP, 0);
      kite(s, sx * dx, TOP + 0.38, 0.0, 0.16, colors[i + (sx > 0 ? 2 : 0)], 0xffffff, 0xf2c14e, -0.6);
    }
    // A rosette ribbon: a scalloped disc and two tails, lying on the stone.
    const x = sx * 2.2;
    cyl(s, 0.12, 0.12, 0.015, sx < 0 ? 0x3b6fe0 : 0xe0455a, x, TOP, 0.1, 12);
    cyl(s, 0.06, 0.06, 0.02, 0xf2c14e, x, TOP, 0.1, 10);
    for (const e of [-1, 1]) block(s, 0.05, 0.012, 0.18, sx < 0 ? 0x3b6fe0 : 0xe0455a, x + e * 0.04, TOP, 0.3, e * 0.2);
  }
}

// --- The floor emblems ----------------------------------------------------------

/**
 * Where each half's emblem sits: the open court between the river's banks
 * and the king, nearer the river, so that on a phone the near king's canopy
 * (which reaches up the screen to about z = 7) never covers it, from either
 * end of the board (landmarkScreen.test.ts).
 */
export const EMBLEM_Z = 4.5;
/** The emblem pictures below are drawn within 1.4 of their middle, and laid on the floor this much bigger. */
export const EMBLEM_SCALE = 1.4;
/** No emblem reaches further than this from its centre (world units). */
export const EMBLEM_R = 1.4 * EMBLEM_SCALE;
/** The emblem's two tones: this far from the floor's own colour, and its details twice as far. */
export const EMBLEM_CONTRAST = 0.2;

/** One part of an emblem: its outline (shape units are world units, +y toward the far end) and its tone. */
interface EmblemPart {
  shape: THREE.Shape;
  accent: boolean;
}

/** A closed polygon through `pts`. */
function poly(pts: ReadonlyArray<readonly [number, number]>): THREE.Shape {
  const sh = new THREE.Shape();
  pts.forEach(([x, y], i) => (i === 0 ? sh.moveTo(x, y) : sh.lineTo(x, y)));
  sh.closePath();
  return sh;
}
/** A whole ellipse as a polygon (never a part arc). */
function oval(cx: number, cy: number, rx: number, ry: number, rot = 0, seg = 24): THREE.Shape {
  const pts: Array<[number, number]> = [];
  for (let i = 0; i < seg; i++) {
    const a = (i / seg) * Math.PI * 2;
    const x = Math.cos(a) * rx;
    const y = Math.sin(a) * ry;
    pts.push([cx + x * Math.cos(rot) - y * Math.sin(rot), cy + x * Math.sin(rot) + y * Math.cos(rot)]);
  }
  return poly(pts);
}
const disc = (cx: number, cy: number, r: number, seg = 24): THREE.Shape => oval(cx, cy, r, r, 0, seg);
/** A rectangle centred at (cx, cy), turned `rot`. */
function rect(cx: number, cy: number, w: number, h: number, rot = 0): THREE.Shape {
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  const p = (x: number, y: number): [number, number] => [cx + x * c - y * s, cy + x * s + y * c];
  return poly([p(-w / 2, -h / 2), p(w / 2, -h / 2), p(w / 2, h / 2), p(-w / 2, h / 2)]);
}
const main = (shape: THREE.Shape): EmblemPart => ({ shape, accent: false });
const accent = (shape: THREE.Shape): EmblemPart => ({ shape, accent: true });

/** Kite Workshop: a diamond kite with a smaller diamond on it and a tail of bows. */
function emblemKite(): EmblemPart[] {
  const out = [main(poly([[0, 1.25], [0.62, 0.35], [0, -0.55], [-0.62, 0.35]])), accent(poly([[0, 0.82], [0.3, 0.38], [0, -0.06], [-0.3, 0.38]]))];
  for (let i = 0; i < 3; i++) {
    const x = 0.12 * Math.sin(i * 1.4);
    const y = -0.8 - i * 0.24;
    out.push(accent(poly([[x - 0.18, y + 0.08], [x, y], [x - 0.18, y - 0.08]])), accent(poly([[x + 0.18, y + 0.08], [x + 0.18, y - 0.08], [x, y]])));
  }
  return out;
}
/** Pebble Lighthouse: a striped tower on its rock, a lamp room and a cap. */
function emblemLighthouse(): EmblemPart[] {
  return [
    main(oval(0, -1.0, 0.85, 0.3)),
    main(poly([[-0.42, -0.95], [0.42, -0.95], [0.28, 0.55], [-0.28, 0.55]])),
    accent(poly([[-0.39, -0.62], [0.39, -0.62], [0.36, -0.36], [-0.36, -0.36]])),
    accent(poly([[-0.34, -0.1], [0.34, -0.1], [0.31, 0.16], [-0.31, 0.16]])),
    main(rect(0, 0.62, 0.72, 0.1)),
    accent(rect(0, 0.82, 0.4, 0.3)),
    main(poly([[-0.34, 0.97], [0.34, 0.97], [0, 1.3]])),
  ];
}
/** Windmill Gate: a windmill, its four sails set on a slant, each beside its stock. */
function emblemWindmill(): EmblemPart[] {
  const out = [main(poly([[-0.36, -1.25], [0.36, -1.25], [0.22, 0.2], [-0.22, 0.2]])), accent(rect(0, -1.05, 0.22, 0.36))];
  const hy = 0.22;
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    const dx = Math.sin(a);
    const dy = Math.cos(a);
    const cx = dx * 0.62;
    const cy = hy + dy * 0.62;
    out.push(main(rect(cx + dy * 0.12, cy - dx * 0.12, 0.26, 0.92, -a)));
  }
  out.push(accent(disc(0, hy, 0.12, 12)));
  return out;
}
/** Lavender Fields: a bee, its striped body, two wings and a head. */
function emblemBee(): EmblemPart[] {
  return [
    main(oval(-0.42, 0.45, 0.42, 0.26, 0.5)),
    main(oval(0.42, 0.45, 0.42, 0.26, -0.5)),
    main(oval(0, -0.15, 0.48, 0.78)),
    accent(rect(0, 0.05, 0.86, 0.14)),
    accent(rect(0, -0.32, 0.8, 0.14)),
    accent(disc(0, 0.86, 0.26, 16)),
    accent(poly([[-0.07, -0.9], [0.07, -0.9], [0, -1.15]])),
  ];
}
/** Firefly Marsh: a swimming duck, its head, beak and tail. */
function emblemDuck(): EmblemPart[] {
  return [
    main(oval(0, -0.45, 1.0, 0.58)),
    main(poly([[0.85, -0.3], [1.3, 0.2], [1.05, -0.6]])),
    main(rect(-0.52, 0.05, 0.36, 0.5)),
    main(disc(-0.55, 0.55, 0.38, 20)),
    accent(poly([[-0.88, 0.6], [-1.3, 0.48], [-0.88, 0.38]])),
    accent(disc(-0.6, 0.65, 0.07, 10)),
    accent(oval(0.1, -0.4, 0.48, 0.22, 0.15)),
  ];
}
/** Treehouse Woods: a round tree and the little house in it. */
function emblemTreehouse(): EmblemPart[] {
  return [
    main(rect(0, -0.85, 0.32, 0.8)),
    main(disc(-0.45, 0.25, 0.6, 20)),
    main(disc(0.48, 0.2, 0.55, 20)),
    main(disc(0, 0.62, 0.62, 20)),
    accent(rect(0, -0.02, 0.62, 0.48)),
    accent(poly([[-0.42, 0.2], [0.42, 0.2], [0, 0.56]])),
    accent(rect(-0.32, -0.55, 0.06, 0.6)),
  ];
}
/** Glass Kilns: a round glass vase with a long neck and a lip. */
function emblemVase(): EmblemPart[] {
  return [
    main(oval(0, -0.45, 0.78, 0.72, 0, 28)),
    main(rect(0, 0.5, 0.36, 0.7)),
    main(rect(0, 0.92, 0.6, 0.16)),
    accent(oval(-0.32, -0.3, 0.12, 0.34, 0.25, 14)),
    accent(rect(0, -1.12, 0.64, 0.08)),
  ];
}
/** Penguin Bay: a penguin, its white front, beak and feet. */
function emblemPenguin(): EmblemPart[] {
  return [
    main(oval(0, -0.35, 0.62, 0.9)),
    main(disc(0, 0.78, 0.38, 20)),
    accent(oval(0, -0.4, 0.42, 0.7)),
    accent(poly([[0.15, 0.78], [0.62, 0.68], [0.15, 0.6]])),
    accent(oval(-0.28, -1.17, 0.22, 0.1)),
    accent(oval(0.28, -1.17, 0.22, 0.1)),
    main(oval(-0.66, -0.2, 0.14, 0.5, -0.3, 14)),
    main(oval(0.66, -0.2, 0.14, 0.5, 0.3, 14)),
  ];
}
/** Marble Run: three marbles in a heap, a shine on each. */
function emblemMarbles(): EmblemPart[] {
  const out: EmblemPart[] = [];
  for (const [x, y] of [[-0.62, -0.5], [0.62, -0.5], [0, 0.55]] as const) {
    out.push(main(disc(x, y, 0.58, 24)));
    out.push(accent(disc(x - 0.2, y + 0.2, 0.13, 12)));
  }
  return out;
}
/** Sledge Hill: a snowman in a scarf, three snowballs high. */
function emblemSnowman(): EmblemPart[] {
  return [
    main(disc(0, -0.72, 0.6, 24)),
    main(disc(0, 0.2, 0.44, 22)),
    main(disc(0, 0.93, 0.32, 20)),
    accent(rect(0, 0.6, 0.7, 0.14)),
    accent(rect(0.22, 0.42, 0.14, 0.34, 0.2)),
    accent(poly([[0, 0.92], [0.4, 0.86], [0, 0.82]])),
  ];
}
/** Kite Festival: a prize rosette, its scalloped edge, its middle and two ribbon tails. */
function emblemRosette(): EmblemPart[] {
  const scallops = 14;
  const pts: Array<[number, number]> = [];
  for (let i = 0; i < scallops * 4; i++) {
    const a = (i / (scallops * 4)) * Math.PI * 2;
    const r = 0.78 + 0.1 * Math.cos(a * scallops);
    pts.push([Math.cos(a) * r, 0.35 + Math.sin(a) * r]);
  }
  return [
    main(poly([[-0.4, -0.1], [-0.05, -0.1], [-0.22, -1.18], [-0.38, -1.0], [-0.55, -1.18]])),
    main(poly([[0.05, -0.1], [0.4, -0.1], [0.55, -1.18], [0.38, -1.0], [0.22, -1.18]])),
    main(poly(pts)),
    accent(disc(0, 0.35, 0.42, 22)),
  ];
}

// --- The table -----------------------------------------------------------------

export interface ClassicLandmarkSpec {
  id: LandmarkId;
  what: string;
  build: (k: Kit) => void;
  /** What the floor emblem shows, and its parts. */
  emblemWhat: string;
  emblem: () => EmblemPart[];
}

/** Each Classic place's landmark, by look id (render3d/arenaLooks.ts LOOKS; see ARENA_TO_LOOK for the trail order). */
export const CLASSIC_LANDMARKS: Readonly<Record<string, ClassicLandmarkSpec>> = {
  workshop: { id: "kite-bench", what: "a kite maker's bench with a kite half made, spools, a box kite and paint pots", build: kiteBench, emblemWhat: "a diamond kite with a tail of bows", emblem: emblemKite },
  bone: { id: "lighthouse", what: "a striped lighthouse on a heap of pebbles, a rowing boat and lobster pots", build: lighthouse, emblemWhat: "a lighthouse on its rock", emblem: emblemLighthouse },
  meadow: { id: "windmill", what: "a little windmill with its four sails set on a slant, flour sacks and hay", build: windmill, emblemWhat: "a windmill", emblem: emblemWindmill },
  mystic: { id: "beehives", what: "three beehives among lavender bushes, pots of honey", build: beehives, emblemWhat: "a bee", emblem: emblemBee },
  swamp: { id: "duck-pond", what: "a duck house on a post, two ducks, cattails, lily pads and fireflies", build: duckPond, emblemWhat: "a duck", emblem: emblemDuck },
  jungle: { id: "treehouse", what: "a little tree holding a treehouse, a rope ladder and a tyre swing", build: treehouse, emblemWhat: "a tree with a little house in it", emblem: emblemTreehouse },
  forge: { id: "glass-kiln", what: "a little round kiln glowing at the mouth, tables of coloured glass", build: glassKiln, emblemWhat: "a glass vase", emblem: emblemVase },
  ice: { id: "igloo", what: "an igloo, penguins, a fishing hole and a fish", build: igloo, emblemWhat: "a penguin", emblem: emblemPenguin },
  neon: { id: "marble-run", what: "a toy marble run down three posts, marbles and building blocks", build: marbleRun, emblemWhat: "three marbles", emblem: emblemMarbles },
  snow: { id: "snowman", what: "a snowman in a scarf, a sledge with a box kite, snowballs and small pines", build: snowman, emblemWhat: "a snowman", emblem: emblemSnowman },
  royal: { id: "prize-kite", what: "the prize kite on a podium, small kites on sticks and prize rosettes", build: prizeKite, emblemWhat: "a prize rosette", emblem: emblemRosette },
};

/** The floor's own colour under the emblem (its two floor tones, mixed). */
export function floorColor(look: ArenaLook): THREE.Color {
  return new THREE.Color(look.floor.a).lerp(new THREE.Color(look.floor.b), 0.5);
}

/**
 * The emblem's two tones: a little lighter than the floor on dark and mid
 * floors, a little darker on pale ones (snow, ice), its details twice as far.
 */
export function emblemTones(look: ArenaLook): { main: number; accent: number } {
  const floor = floorColor(look);
  const luma = 0.2126 * floor.r + 0.7152 * floor.g + 0.0722 * floor.b;
  const toward = luma > 0.42 ? new THREE.Color(0x101828) : new THREE.Color(0xfff8ec);
  const k = luma > 0.42 ? EMBLEM_CONTRAST * 0.8 : EMBLEM_CONTRAST;
  return {
    main: floor.clone().lerp(toward, k).getHex(),
    accent: floor.clone().lerp(toward, k * 2).getHex(),
  };
}

/**
 * The look's floor emblem: one flat mesh holding it twice, upright for the
 * host in the middle of each half (z = -EMBLEM_Z and +EMBLEM_Z), just over
 * the floor. build.ts puts it in the surround, which turns for the online
 * guest, so the guest sees both upright too. Null for a look without one.
 */
export function buildClassicEmblem(look: ArenaLook): THREE.Mesh | null {
  const spec = look.islamic ? undefined : CLASSIC_LANDMARKS[look.id];
  if (!spec) return null;
  const tones = emblemTones(look);
  const s = new Sculpt(() => 1);
  for (const z of [-EMBLEM_Z, EMBLEM_Z]) {
    for (const part of spec.emblem()) {
      const g = new THREE.ShapeGeometry(part.shape);
      g.scale(EMBLEM_SCALE, EMBLEM_SCALE, 1);
      // Shape +y runs toward the far end (world -z) once laid flat.
      g.rotateX(-Math.PI / 2);
      s.add(g, part.accent ? tones.accent : tones.main, 0, part.accent ? 0.016 : 0.012, z);
    }
  }
  const mesh = s.mesh(sculptMaterial(), `emblem-${spec.id}`);
  if (!mesh) return null;
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  mesh.userData.emblem = spec.id;
  return mesh;
}
