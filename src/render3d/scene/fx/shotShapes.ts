/**
 * The shapes shots fly in (round 12): each one merged into a single draw
 * with its own ink shell, big enough to know at phone size (a tile is about
 * 20 px on a phone). The shell is the same shape grown along its normals
 * with its faces turned inside out, so only its far side shows: an outline
 * without a second draw or a second material. All of them fly along +z.
 */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { INK_COLOR } from "../../look/material";

const C = new THREE.Color();
const O = new THREE.Object3D();
type V3 = readonly [number, number, number];

/** Give every corner of `g` a colour, `k(i)` times `hex`. */
function paint(g: THREE.BufferGeometry, hex: number, k: (i: number) => number): THREE.BufferGeometry {
  C.setHex(hex);
  const n = g.getAttribute("position").count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) col.set([C.r * k(i), C.g * k(i), C.b * k(i)], i * 3);
  return g.setAttribute("color", new THREE.BufferAttribute(col, 3));
}

/** `geo` placed (position, turn, scale) and painted: faces looking down are darker by `shade` (a toon light without lights). */
export function part(geo: THREE.BufferGeometry, hex: number, at: V3 = [0, 0, 0], turn: V3 = [0, 0, 0], scale: V3 = [1, 1, 1], shade = 0.28): THREE.BufferGeometry {
  O.position.set(...at);
  O.rotation.set(...turn);
  O.scale.set(...scale);
  O.updateMatrix();
  const g = (geo.index ? geo.toNonIndexed() : geo).applyMatrix4(O.matrix);
  if (g !== geo) geo.dispose();
  g.deleteAttribute("uv");
  const up = g.getAttribute("normal");
  return paint(g, hex, (i) => 1 - shade * (up.getY(i) > 0.25 ? 0 : up.getY(i) > -0.35 ? 0.6 : 1));
}

/** The parts merged with an ink shell `grow` world units out. Takes the parts over. */
export function inked(parts: THREE.BufferGeometry[], grow = 0.045): THREE.BufferGeometry {
  const shells = parts.map((g) => {
    const shell = g.clone();
    shell.computeBoundingBox();
    const box = shell.boundingBox!;
    const mid = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    // Every part is a lump, a rod or a plate: stretched about its middle, it stands `grow` out on every side.
    shell.translate(-mid.x, -mid.y, -mid.z).scale(1 + (2 * grow) / size.x, 1 + (2 * grow) / size.y, 1 + (2 * grow) / size.z).translate(mid.x, mid.y, mid.z);
    // Turned inside out: two corners of every triangle change places.
    const p = shell.getAttribute("position").array;
    for (let i = 3; i < p.length; i += 9) for (let k = i; k < i + 3; k++) [p[k], p[k + 3]] = [p[k + 3], p[k]];
    return paint(shell, INK_COLOR, () => 1);
  });
  const all = [...shells, ...parts];
  const out = mergeGeometries(all, false)!;
  for (const g of all) g.dispose();
  return out;
}

const ball = (r: number): THREE.BufferGeometry => new THREE.SphereGeometry(r, 11, 8);
const rod = (r: number, long: number): THREE.BufferGeometry => new THREE.CylinderGeometry(r, r, long, 7).rotateX(Math.PI / 2);
/** A flat plate cut to `pts`, lying down: x stays x, the shape's y points along the flight. */
export function plate(pts: readonly (readonly [number, number])[], thick: number): THREE.BufferGeometry {
  return new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))), { depth: thick, bevelEnabled: false }).rotateX(Math.PI / 2);
}

/** A ball with a lit cap toward the sky and a shine `shine` of its size (a cannonball, a magic orb, a ball of lightning). */
export function ballShape(r: number, color: number, shine = 0.34): THREE.BufferGeometry {
  const pale = C.setHex(color).lerp(new THREE.Color(0xffffff), 0.62).getHex();
  return inked([part(ball(r), color, undefined, undefined, undefined, 0.42), part(ball(r * shine), pale, [0, r * (0.9 - shine * 0.6), r * 0.3], undefined, undefined, 0)]);
}

/** A stubby round-nosed bullet: a brass case and a pale nose. */
export const bulletShape = (r: number): THREE.BufferGeometry =>
  inked([part(rod(r, r * 2.2), 0xe0a23a, [0, 0, -r * 0.7]), part(ball(r), 0xffe6a8, [0, 0, r * 0.4], undefined, [1, 1, 1.5])], 0.05);

/** A double axe lying flat (it whirls about y): a haft, a brass band and two broad wedge blades. */
export function axeShape(s: number, steel: number): THREE.BufferGeometry {
  const blade = (side: number): THREE.BufferGeometry =>
    part(plate([[0.1, -0.13], [0.78, -0.52], [0.9, -0.2], [0.9, 0.2], [0.78, 0.52], [0.1, 0.13]].map(([x, y]) => [x * s * side, y * s * side] as const), 0.12 * s), steel, [0, 0.06 * s, 0.62 * s], undefined, undefined, 0.2);
  return inked([part(rod(0.09 * s, 2.1 * s), 0x8a5a34), part(rod(0.12 * s, 0.4 * s), 0xd8a03c, [0, 0, -0.72 * s]), blade(1), blade(-1)], 0.05);
}

/** A chunky bone (it tumbles): a shaft with two round knobs at each end. */
export const boneShape = (s: number, color: number): THREE.BufferGeometry =>
  inked([part(rod(s * 0.2, s * 1.5), color), ...[-1, 1].flatMap((z) => [-1, 1].map((x) => part(ball(s * 0.32), color, [x * s * 0.26, 0, z * s * 0.8])))]);

/** An arrow, big enough to follow on a phone: a stout shaft, a broad steel head and three swept feathers. */
export function arrowShape(shaft: number, fletch: number, length: number): THREE.BufferGeometry {
  return inked([
    part(rod(0.06, length), shaft),
    part(new THREE.OctahedronGeometry(0.18), 0xc3ccd8, [0, 0, length / 2 + 0.08], undefined, [0.95, 0.6, 1.8], 0.35),
    // Each feather long along the shaft and swept back to a slanted end; one lies to each side, one stands up.
    ...[0, 1, 2].map((i) => part(plate([[0.04, 0.2], [0.21, -0.14], [0.21, -0.3], [0.04, -0.2]], 0.03), fletch, [0, 0, 0.2 - length / 2], [0, 0, Math.PI / 2 + (i * Math.PI * 2) / 3], undefined, 0.15)),
  ], 0.04);
}

/** An ice crystal pointing along its flight, with a paler heart and two chips riding beside it. */
export function crystalShape(s: number, color: number): THREE.BufferGeometry {
  const gem = (r: number, hex: number, at: V3): THREE.BufferGeometry => part(new THREE.OctahedronGeometry(s * r), hex, [at[0] * s, at[1] * s, at[2] * s], undefined, [0.7, 0.7, 1.8], 0.32);
  return inked([gem(1, color, [0, 0, 0]), gem(0.5, 0xf4fcff, [0, 0.25, 0.35]), gem(0.4, color, [0.75, 0, -0.7]), gem(0.34, color, [-0.7, 0, -0.95])]);
}

/**
 * A toon ball of fire: a red-orange ball, a bright one showing through its
 * top, and three flame tongues of different lengths streaming back from it.
 */
export function fireShape(s: number): THREE.BufferGeometry {
  return inked([
    part(ball(s * 0.82), 0xe8501c),
    part(ball(s * 0.6), 0xffa836, [0, s * 0.4, s * 0.16], undefined, undefined, 0.05),
    ...[1.9, 1.35, 1.55].map((long, i) => {
      const a = (i / 3) * Math.PI * 2 + Math.PI / 2;
      return part(ball(s * 0.5), i ? 0xe8501c : 0xff8a26, [Math.cos(a) * s * 0.42, Math.sin(a) * s * 0.42, -s * (0.55 + long * 0.28)], undefined, [0.75, 0.75, long], 0.2);
    }),
  ], 0.05);
}

/** The Kite Flyer's swooping kite: a delta sail of three panels (no spars, never a cross) and a short tail of bows. */
export function kiteShape(s: number, color: number): THREE.BufferGeometry {
  const sail = (hex: number, ...pts: [number, number][]): THREE.BufferGeometry => part(plate(pts.map(([x, y]) => [x * s, y * s] as const), 0.03), hex);
  return inked([
    sail(color, [0, 1], [-1, -0.8], [-0.3, -0.8]),
    sail(0xf2d24a, [0, 1], [-0.3, -0.8], [0.3, -0.8]),
    sail(color, [0, 1], [0.3, -0.8], [1, -0.8]),
    ...[0, 1, 2].map((i) => part(ball(s * 0.16), i % 2 ? 0xf2d24a : 0x9ad8b8, [0, 0.01, -s * (1.05 + i * 0.35)])),
  ]);
}

/** The falconer's falcon diving: a brown body, cream breast, wings spread wide, gold beak forward. */
export function falconShape(s: number, color: number): THREE.BufferGeometry {
  const lump = (r: number, hex: number, at: V3, scale: V3 = [1, 1, 1], turn: V3 = [0, 0, 0]): THREE.BufferGeometry => part(ball(r * s), hex, [at[0] * s, at[1] * s, at[2] * s], turn, scale);
  return inked([
    lump(0.5, color, [0, 0, 0], [0.8, 0.7, 1.5]),
    lump(0.36, 0xe8dcc0, [0, -0.12, 0.15], [0.8, 0.6, 1.2]),
    lump(0.3, color, [0, 0.05, 0.75]),
    lump(0.14, 0xf2c14e, [0, 0, 1.05], [0.8, 0.8, 1.6]),
    // The wings: long rounded feathers swept back a little; then the tail.
    lump(0.5, 0x5c3c22, [0.85, 0.05, -0.1], [1.6, 0.14, 0.6], [0, 0.35, 0]),
    lump(0.5, 0x5c3c22, [-0.85, 0.05, -0.1], [1.6, 0.14, 0.6], [0, -0.35, 0]),
    lump(0.36, color, [0, 0, -0.85], [0.8, 0.3, 1]),
  ]);
}
