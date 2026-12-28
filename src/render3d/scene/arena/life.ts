/**
 * Small life round the court (round 12): team pennants that stream in the
 * breeze, butterflies over the flower looks, and now and then a flock that
 * crosses high over the field with its shadow gliding under it. Three
 * instanced draws at most; the pennants wave in the vertex shader, the handful of
 * wings is posed on the CPU into matrices that are never reallocated.
 *
 * Everything keeps to the edges or the air, is tiny next to a troop, and
 * sleeps at night. At the lowest quality level there are no wings and the
 * pennants hang still; with reduced motion they stir slowly and no flock flies.
 */
import * as THREE from "three";
import { ARENA_HEIGHT, ARENA_WIDTH } from "../../../game/arena";
import type { ArenaLook } from "../../arenaLooks";
import { toon } from "../../characters3d";
import { teamColor } from "../../teamColors";
import { SHADOW_SLOPE } from "../sky";
import { BIRD_UNIFORM } from "./fieldLight";

/** Butterflies per look (none on sand, snow, stone and the night sets), in their colours. */
const BUTTERFLIES: Readonly<Record<string, readonly number[]>> = {
  meadow: [0xf2c14e, 0xf4f0e2, 0x7ab8f0], royal: [0xf28ca0, 0xf2c14e, 0x8fb8f0], jungle: [0x4fc0e0, 0xf29a3e],
  mystic: [0xf0d8f8, 0xf2c86a], swamp: [0x5fd0c0, 0xb8e070],
  courtyard: [0xf4e2c0, 0xf29a6a], oasis: [0xf2c14e, 0x6fd0c8], andalus: [0xf4f0e2, 0x7ab8f0], alhambra: [0xf4e2c0, 0xf28c98], ghouta: [0xf4f0e2, 0xf2c14e],
};
/** The flock's own colour, where one flies: pale doves and gulls mostly, never a dark bird of night (the night sets have none). */
const FLOCK: Readonly<Record<string, number>> = {
  meadow: 0xf4f2ea, royal: 0xf4f2ea, jungle: 0xf2d06a, mystic: 0xf4eef8, swamp: 0xd8e6d0, bone: 0xf4f4f6, snow: 0x6f9ad0, ice: 0xf4f6fa, workshop: 0xf4ead8,
  courtyard: 0xf4f0e6, oasis: 0xf4f0e6, dunes: 0xf4e6d0, andalus: 0xf4f2ee, artisans: 0xf0e4cc, alhambra: 0xf6eee8, atlas: 0xe8eef6, ghouta: 0xf6eef2,
};
export const BUTTERFLY_COUNT = 6;
export const FLOCK_SIZE = 3;
const FLOCK_Y = 6.4;
/** Seconds a flock takes to cross. */
const CROSSING = 7;

export interface Life {
  group: THREE.Group;
  pennants: THREE.InstancedMesh;
  butterflies: THREE.InstancedMesh | null;
  birds: THREE.InstancedMesh | null;
  /** The pennants' clock and how strongly they stream (1 in the breeze, 0 still). */
  wind: { time: { value: number }; amount: { value: number } };
  /** Seconds of flight left for the flock, and where it flies. */
  flight: number;
  lane: number;
  dir: 1 | -1;
}

/** Where pennants stand (host view): the far stands' roof corners and the court's edging. */
function pennantSpots(golden: boolean): Array<[number, number, number, "enemy" | "player"]> {
  const out: Array<[number, number, number, "enemy" | "player"]> = [];
  for (const sx of [-1, 1]) {
    for (const x of [4.95, 9.3]) out.push([sx * x, 2.35, -17.9, "enemy"]);
    const ex = ARENA_WIDTH / 2 + 0.45;
    for (const z of golden ? [ARENA_HEIGHT / 2 + 0.15] : [8.2, ARENA_HEIGHT / 2 + 0.2]) {
      out.push([sx * ex, golden ? 0.5 : 0.95, -z, "enemy"], [sx * ex, golden ? 0.5 : 0.95, z, "player"]);
    }
  }
  return out;
}

/** A pole with a tapering pennant streaming to +x: the cloth's `aFly` runs 0 at the pole to 1 at its tip. */
function pennantGeometry(): THREE.BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  const fly: number[] = [];
  const quad = (p: number[][], f: number[], c: number): void => {
    for (const i of [0, 1, 2, 0, 2, 3]) {
      pos.push(p[i][0], p[i][1], p[i][2] ?? 0);
      col.push(c, c, c);
      fly.push(f[i]);
    }
  };
  const H = 1.25;
  quad([[-0.03, 0], [0.03, 0], [0.03, H], [-0.03, H]], [0, 0, 0, 0], 0.22);
  quad([[0, 0, -0.03], [0, 0, 0.03], [0, H, 0.03], [0, H, -0.03]], [0, 0, 0, 0], 0.3);
  const n = 6;
  for (let i = 0; i < n; i++) {
    const [a, b] = [i / n, (i + 1) / n];
    const half = (t: number): number => 0.23 * (1 - t * 0.8);
    const y = H - 0.27;
    quad([[a * 0.95, y - half(a)], [b * 0.95, y - half(b)], [b * 0.95, y + half(b)], [a * 0.95, y + half(a)]], [a, b, b, a], 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute("aFly", new THREE.Float32BufferAttribute(fly, 1));
  const nor = new Float32Array(pos.length);
  for (let i = 2; i < nor.length; i += 3) nor[i] = 1;
  g.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  return g;
}

/** Right halves seen from above ([x out from the body, z back from the nose]): the left is the mirror image. */
const BIRD_HALF = [[0, -0.42], [0.07, -0.32], [0.09, -0.14], [0.46, -0.3], [1, 0.1], [0.5, -0.02], [0.28, 0.1], [0.08, 0.12], [0.06, 0.3], [0.13, 0.54], [0, 0.46]] as const;
const BUTTERFLY_HALF = [[0, -0.12], [0.3, -0.5], [0.78, -0.56], [0.9, -0.24], [0.56, 0.02], [0.7, 0.3], [0.46, 0.52], [0.16, 0.36], [0, 0.14]] as const;

function halfGeometry(half: ReadonlyArray<readonly [number, number]>): THREE.BufferGeometry {
  const s = new THREE.Shape(half.map(([x, z]) => new THREE.Vector2(x, -z)));
  return new THREE.ShapeGeometry(s, 1).rotateX(-Math.PI / 2);
}

/** `n` flyers of two halves each, in `colors` (null without any). */
function flyers(name: string, half: ReadonlyArray<readonly [number, number]>, n: number, colors: readonly number[] | undefined): THREE.InstancedMesh | null {
  if (!colors) return null;
  const mesh = new THREE.InstancedMesh(halfGeometry(half), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, fog: false }), n * 2);
  mesh.name = name;
  mesh.userData.noBatch = true;
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const c = new THREE.Color();
  for (let i = 0; i < n * 2; i++) mesh.setColorAt(i, c.set(colors[(i >> 1) % colors.length]).multiplyScalar(i & 1 ? 0.7 : 0.85));
  return mesh;
}

/** The life of each scene (Battle3D), for sky.ts's flock timer. */
const LIVES = new WeakMap<object, Life>();

export function buildLife(look: ArenaLook, owner?: object): Life {
  const group = new THREE.Group();
  group.name = "life";
  group.userData.batchRoot = true;
  const spots = pennantSpots(!!look.islamic);
  const wind = { time: { value: 0 }, amount: { value: 1 } };
  const cloth = toon(0xffffff);
  cloth.vertexColors = true;
  cloth.side = THREE.DoubleSide;
  const rim = cloth.onBeforeCompile;
  cloth.onBeforeCompile = (sh, r) => {
    rim.call(cloth, sh, r);
    sh.uniforms.uWind = wind.time;
    sh.uniforms.uStream = wind.amount;
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float uWind;\nuniform float uStream;\nattribute float aFly;\nvarying float vFold;")
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        float ph = instanceMatrix[3].x * 1.7 + instanceMatrix[3].z;
        float wv = uWind * 4.2 - aFly * 6.5 + ph;
        transformed.z += sin(wv) * aFly * 0.16;
        transformed.y += (sin(wv * 0.7 + 1.0) * 0.07 - 0.3 * (1.0 - uStream) - 0.05) * aFly;
        transformed.x *= 1.0 - aFly * 0.12 * (1.0 - uStream);
        vFold = cos(wv) * min(1.0, aFly * 3.0);`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vFold;")
      .replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb *= 1.0 + 0.2 * vFold;");
  };
  cloth.customProgramCacheKey = () => "pennant";
  const pennants = new THREE.InstancedMesh(pennantGeometry(), cloth, spots.length);
  pennants.name = "pennants";
  pennants.userData.noBatch = true;
  pennants.frustumCulled = false;
  const m = new THREE.Matrix4();
  spots.forEach(([x, y, z, side], i) => {
    pennants.setMatrixAt(i, m.makeTranslation(x, y, z));
    pennants.setColorAt(i, new THREE.Color(teamColor(side)));
  });
  group.add(pennants);

  const flock = FLOCK[look.id];
  const butterflies = flyers("butterflies", BUTTERFLY_HALF, BUTTERFLY_COUNT, BUTTERFLIES[look.id]);
  const birds = flyers("flock", BIRD_HALF, FLOCK_SIZE, flock === undefined ? undefined : [flock]);
  const life: Life = { group, pennants, butterflies, birds, wind, flight: 0, lane: 0, dir: 1 };
  if (owner) LIVES.set(owner, life);
  return life;
}

const M = new THREE.Matrix4();
const Q = new THREE.Quaternion();
const ROLL = new THREE.Quaternion();
const E = new THREE.Euler();
const P = new THREE.Vector3();
const S = new THREE.Vector3();

/** Both wings of one flyer at P, facing `yaw`, wings raised by `flap` (radians). */
function poseWings(w: THREE.InstancedMesh, i: number, yaw: number, flap: number, span: number, chord: number): void {
  Q.setFromEuler(E.set(0, yaw, 0));
  for (const side of [0, 1]) {
    // The left wing is the right one mirrored; a flap is a roll about the body.
    ROLL.setFromEuler(E.set(0, 0, side ? -flap : flap)).premultiply(Q);
    S.set(side ? -span : span, 1, chord);
    w.setMatrixAt(i * 2 + side, M.compose(P, ROLL, S));
  }
}

/** Send the next flock across `owner`'s field, left to right or back (sky.ts times it). */
export function startFlock(owner: object, seed: number): void {
  const l = LIVES.get(owner);
  if (!l?.birds) return;
  l.flight = CROSSING;
  l.dir = seed % 2 < 1 ? 1 : -1;
  l.lane = -9 + ((seed * 5.3) % 17);
}

/**
 * Per frame. `t` the arena's clock, `day` 1 by day down to 0 at night, `on`
 * false at the lowest level, `reduced` for reduced motion. No allocations.
 */
export function updateLife(l: Life, t: number, dt: number, day: number, on: boolean, reduced: boolean, gust: number): void {
  l.wind.amount.value = on ? 1 : 0;
  if (on) l.wind.time.value += dt * (reduced ? 0.25 : 1 + gust * 1.5);
  const awake = on && day > 0.45;
  const { butterflies, birds } = l;
  if (butterflies) butterflies.visible = awake;
  for (let i = 0; awake && butterflies && i < BUTTERFLY_COUNT; i++) {
    // Home flowers down both sides of the court, off the lanes; slow loops round them.
    const k = t * (reduced ? 0.25 : 1);
    const ph = i * 2.399;
    const hx = (i % 2 ? 1 : -1) * (6.9 + (i % 3) * 0.7);
    const hz = -11 + i * 4.3 + (i > 2 ? 1.2 : 0);
    const a = k * 0.37 + ph;
    const b = k * 0.91 + ph * 2;
    P.set(hx + Math.sin(a) * 1.1 + Math.sin(b) * 0.4, 0.75 + Math.sin(k * 1.3 + ph) * 0.25 + Math.sin(k * 0.4 + ph) * 0.2, hz + Math.cos(a * 0.8) * 1.2 + Math.cos(b) * 0.3);
    const vx = Math.cos(a) * 0.41 + Math.cos(b) * 0.36;
    const vz = -Math.sin(a * 0.8) * 0.36 - Math.sin(b) * 0.27;
    poseWings(butterflies, i, Math.atan2(-vx, -vz), 0.2 + 0.95 * Math.abs(Math.sin(k * 6.3 + ph)), 0.26, 0.3);
  }
  if (butterflies && awake) butterflies.instanceMatrix.needsUpdate = true;

  l.flight = reduced || !awake ? 0 : Math.max(0, l.flight - dt);
  const flying = birds !== null && l.flight > 0;
  if (birds) birds.visible = flying;
  const shades = BIRD_UNIFORM.value;
  if (!flying) {
    for (const s of shades) s.set(999, 999);
    return;
  }
  const f = 1 - l.flight / CROSSING;
  for (let i = 0; i < FLOCK_SIZE; i++) {
    // A loose arrowhead, sinking a little across the field.
    const x = l.dir * (-17 + 34 * f - (i === 0 ? 0 : 1.2 + i * 0.15));
    const z = l.lane + (i === 0 ? 0 : i === 1 ? -1.2 : 1.35) - f * 1.4;
    P.set(x, FLOCK_Y + Math.sin(t * 1.1 + i) * 0.2, z);
    // A few beats, then a glide.
    const beat = Math.min(1, Math.max(0, Math.sin(t * 0.9 + i * 0.7) * 1.4 + 0.5));
    poseWings(birds, i, (l.dir > 0 ? -Math.PI / 2 : Math.PI / 2) + 0.2 * l.dir, 0.16 + Math.sin(t * 8.5 + i * 1.3) * 0.5 * beat, 0.95, 0.95);
    shades[i].set(x + SHADOW_SLOPE.x * FLOCK_Y, z + SHADOW_SLOPE.y * FLOCK_Y);
  }
  birds.instanceMatrix.needsUpdate = true;
}
