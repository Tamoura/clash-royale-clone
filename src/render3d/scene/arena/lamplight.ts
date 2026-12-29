/**
 * Lamplight (round 13): what makes a lamp, a lit window or a picture sign
 * look lit, and which of them burn right now.
 *
 *  - lampGlass() turns the dimmable glow material (Battle3D.glow) into lit
 *    glass: a small hot core over the bloom threshold, facing the viewer,
 *    and the lamp's own colour toward its rim. By day the same glass is
 *    plain and dull.
 *  - harvestLamps() finds every lamp in the finished set by itself (each
 *    clump of glow geometry is one lamp), gives it its moment in the evening
 *    and hands it to the pools, halos and beams, so nothing that glows is
 *    left without its light on the wall and the floor.
 *  - eveningAt() says how much of the evening's lamps burn: they come on one
 *    after another as the sky falls, homes first, then the street from the
 *    far end. A night place starts nearly dark and wakes in the first seconds.
 *
 * Nothing flickers: a lamp fades up once, and breathes by a few percent over
 * four seconds or more (never with reduced motion).
 */
import * as THREE from "three";
import type { ArenaLook } from "../../arenaLooks";

/** What kind of light it is: it decides its halo, its pool and its beam. */
export type LightKind = "lamp" | "window" | "sign" | "door" | "strip";

/** A light the set exports (arenaGroup.userData.lights, or on any group in it): host-view world units. */
export interface StreetLight {
  x: number;
  y: number;
  z: number;
  color: number;
  /** About the lamp's own size (world units; a hand lantern 0.3). */
  size: number;
  kind: Exclude<LightKind, "strip">;
}

/** Shared by every lamp glass, halo, pool and beam. */
export const LAMP_UNIFORMS = {
  /** How far the evening has come, 0..1: a lamp burns once this passes its own moment. */
  uEve: { value: 1 },
  /** The lamps' slow clock (seconds; stands still with reduced motion). */
  uLampT: { value: 0 },
  /** The unlit glass's brightness by day (a share of its colour). */
  uGlass: { value: 0.35 },
};

/** A lamp's core, as bloom luminance (over BLOOM.threshold, 0.92), and its rim as a share of its colour. */
export const LAMP_CORE = 1.7;
export const LAMP_RIM = 0.95;
/** Share of the evening one lamp takes to come up. */
export const LAMP_RISE = 0.022;
/** The breath: its size and its slowest and quickest turn (radians a second: 4.5 s a breath at the quickest). */
export const LAMP_BREATH = 0.06;
export const LAMP_BREATH_RATE = [0.8, 1.4] as const;

/** GLSL: lampOn(moment, phase), 0 out .. about 1 burning (needs LAMP_UNIFORMS). */
export const LAMP_GLSL = /* glsl */ `
  uniform float uEve;
  uniform float uLampT;
  float lampOn(vec2 l) {
    float on = smoothstep(l.x, l.x + ${LAMP_RISE.toFixed(3)}, uEve * ${(1 + LAMP_RISE).toFixed(3)});
    return on * (1.0 + ${LAMP_BREATH.toFixed(3)} * sin(uLampT * mix(${LAMP_BREATH_RATE[0].toFixed(2)}, ${LAMP_BREATH_RATE[1].toFixed(2)}, fract(l.y * 7.31)) + l.y * 6.283));
  }
`;

/** Share of the evening's lamps burning when the battle opens. */
export function lampsFrom(look: ArenaLook): number {
  return look.nightPools ? 1 : (look.lampsLit ?? 0);
}

/** Dusk's ramp over the day phase: nothing before a third of the arc, full from 85%. */
export function duskRamp(dayPhase: number): number {
  const t = Math.min(1, Math.max(0, (dayPhase - 0.3) / 0.55));
  return t * t * (3 - 2 * t);
}

/** Seconds a night place takes to wake, and the share of its lamps already burning. */
export const WAKE_SEC = 3.2;
export const WAKE_FROM = 0.5;

/**
 * How far the evening has come (0..1). `time` is the battle's clock in
 * seconds: a night place's last lamps come on in its first seconds. Null
 * (menus, the home diorama, reduced motion): all that burn, burn.
 */
export function eveningAt(look: ArenaLook, dayPhase: number, festive: boolean, time: number | null): number {
  const from = festive ? 1 : lampsFrom(look);
  const wake = time === null || from === 0 ? 1 : WAKE_FROM + (1 - WAKE_FROM) * Math.min(1, Math.max(0, time) / WAKE_SEC);
  return Math.max(from * wake, duskRamp(dayPhase));
}

/** Patch an unlit glow material into lamp glass (see above). Its colour stays the lamp's own. */
export function lampGlass<T extends THREE.MeshBasicMaterial>(mat: T): T {
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, LAMP_UNIFORMS);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec2 aLamp;\nvarying vec2 vLamp;\n" + LAMP_GLSL)
      .replace("#include <fog_vertex>", "#include <fog_vertex>\nvLamp = vec2(lampOn(aLamp), abs(normalize(normalMatrix * normal).z));");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vLamp;\nuniform float uGlass;")
      .replace(
        "#include <opaque_fragment>",
        /* glsl */ `float lampL = max(0.06, dot(outgoingLight, vec3(0.299, 0.587, 0.114)));
        vec3 lampC = outgoingLight / lampL;
        float lampF = smoothstep(0.25, 1.0, vLamp.y);
        vec3 lampHot = mix(outgoingLight * ${LAMP_RIM.toFixed(2)}, mix(lampC, vec3(1.0), 0.08) * ${LAMP_CORE.toFixed(2)}, lampF * lampF * lampF);
        outgoingLight = mix(outgoingLight * uGlass, lampHot, vLamp.x);
        #include <opaque_fragment>`,
      );
  };
  mat.customProgramCacheKey = () => "lamp";
  return mat;
}

/** One lamp found in the set (see harvestLamps). */
export interface FoundLamp {
  x: number;
  y: number;
  z: number;
  /** Linear colour. */
  color: THREE.Color;
  /** Its reach across (world units). */
  size: number;
  kind: LightKind;
  /** Its moment in the evening, and a phase for its breath (both 0..1). */
  on: number;
  phase: number;
  /** Turns with the set for the guest's view (in the backdrop or the surround). */
  backdrop: boolean;
  /** Hangs on the end string at that end, and is hidden with it. */
  end?: "player" | "enemy";
  /** In the outer ring (hidden at the lower dressing tiers). */
  outer: boolean;
}

/** Small glowing pieces this close, in a clump no wider than CLUMP_MAX, are one lamp. */
const CLUMP_GAP = 0.24;
const CLUMP_MAX = 1;
/** Smaller than this, a glint has its own glow and no more. */
const TINY = 0.12;
/** A strip of light gives a halo every so many units along it. */
const STRIP_STEP = 1.5;
const P = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];

/** A steady 0..1 from a place. */
export function placeHash(x: number, z: number): number {
  const h = Math.sin(Math.round(x * 4) * 12.9898 + Math.round(z * 4) * 78.233) * 43758.5453;
  return h - Math.floor(h);
}

/** When a light comes on: windows and doors first, in no order; then signs; then the street's lamps from the far end down. */
export function momentOf(kind: LightKind, x: number, z: number): number {
  const h = placeHash(x, z);
  if (kind === "window" || kind === "door") return 0.02 + 0.5 * h;
  if (kind === "sign" || kind === "strip") return 0.2 + 0.45 * h;
  return 0.1 + 0.82 * Math.min(1, Math.max(0, (z + 20) / 40)) + 0.05 * h;
}

/** A light someone else already placed (a LightSpot). */
interface Known {
  x: number;
  y: number;
  z: number;
  kind?: LightKind;
  on?: number;
  phase?: number;
}
/** Two lights this close are one lamp. */
export function near(a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }): boolean {
  return Math.abs(a.x - b.x) < 0.7 && Math.abs(a.y - b.y) < 0.7 && Math.abs(a.z - b.z) < 1;
}

/**
 * Every lamp in the glow meshes under `root` (materials in `glow`): clumps
 * of glowing geometry, with their colour, size and kind. Writes each
 * vertex's `aLamp` (its lamp's moment and phase), so a lamp and its light
 * come on together. `ends` are the end strings' groups. A clump by a light
 * already `known` belongs to that one: it takes its moment and is not listed.
 */
export function harvestLamps(
  root: THREE.Object3D,
  glow: ReadonlySet<THREE.Material>,
  ends: { player: THREE.Object3D | null; enemy: THREE.Object3D | null },
  known: readonly Known[] = [],
): FoundLamp[] {
  interface Clump { n: number; box: THREE.Box3; long: boolean; col: THREE.Color; area: number; verts: number[] }
  const out: FoundLamp[] = [];
  const tri = new THREE.Box3();
  const size = new THREE.Vector3();
  const mid = new THREE.Vector3();
  const joined = new THREE.Box3();
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || (mesh as THREE.InstancedMesh).isInstancedMesh || Array.isArray(mesh.material) || !glow.has(mesh.material)) return;
    let turner: THREE.Object3D | null = null;
    let end: "player" | "enemy" | undefined;
    for (let p: THREE.Object3D | null = mesh; p && p !== root; p = p.parent) {
      if (p.name === "festoons") return; // Ramadan's extra lanterns come and go with their switch, and always burn
      if (p.name === "surround" || p.name === "backdrop") turner = p;
      if (p === ends.player) end = "player";
      if (p === ends.enemy) end = "enemy";
    }
    // Host-view places: a turned group's own space.
    const m = (turner ?? root).matrixWorld.clone().invert().multiply(mesh.matrixWorld);
    const { position: pos, color: col } = mesh.geometry.attributes;
    const index = mesh.geometry.getIndex();
    const base = (mesh.material as THREE.MeshBasicMaterial).color;
    const clumps: Clump[] = [];
    const holds = (c: Clump, long: boolean): boolean => {
      if (long && !c.long) return false;
      const g = c.long ? 0.06 : CLUMP_GAP; // (a strip's own end caps are short)
      if (tri.min.x > c.box.max.x + g || tri.max.x < c.box.min.x - g || tri.min.y > c.box.max.y + g || tri.max.y < c.box.min.y - g || tri.min.z > c.box.max.z + g || tri.max.z < c.box.min.z - g) return false;
      if (c.long) return true;
      joined.copy(c.box).union(tri).getSize(size);
      return Math.max(size.x, size.y, size.z) <= CLUMP_MAX;
    };
    let last: Clump | undefined;
    const count = index ? index.count : pos.count;
    for (let t = 0; t + 2 < count; t += 3) {
      tri.makeEmpty();
      for (let k = 0; k < 3; k++) tri.expandByPoint(P[k].fromBufferAttribute(pos, index ? index.getX(t + k) : t + k).applyMatrix4(m));
      const area = P[1].sub(P[0]).cross(P[2].sub(P[0])).length() / 2;
      tri.getSize(size);
      const long = Math.max(size.x, size.y, size.z) > CLUMP_MAX;
      if (!last || !holds(last, long)) last = clumps.find((c) => holds(c, long));
      if (!last) clumps.push((last = { n: 0, box: new THREE.Box3(), long, col: new THREE.Color(0, 0, 0), area: 0, verts: [] }));
      last.box.union(tri);
      last.area += area;
      for (let k = 0; k < 3; k++) {
        const i = index ? index.getX(t + k) : t + k;
        last.n++;
        last.verts.push(i);
        last.col.r += base.r * (col ? col.getX(i) : 1);
        last.col.g += base.g * (col ? col.getY(i) : 1);
        last.col.b += base.b * (col ? col.getZ(i) : 1);
      }
    }
    // Pieces that grew toward each other are one lamp after all.
    for (let i = clumps.length - 1; i > 0; i--) {
      const c = clumps[i];
      tri.copy(c.box);
      const host = clumps.find((d, j) => j < i && holds(d, c.long));
      if (!host) continue;
      host.box.union(c.box);
      host.col.add(c.col);
      host.n += c.n;
      host.area += c.area;
      for (const v of c.verts) host.verts.push(v);
      clumps.splice(i, 1);
    }
    const lamp = new Float32Array(pos.count * 2);
    for (const c of clumps) {
      c.box.getSize(size);
      c.box.getCenter(mid);
      // Flat toward the court: a window or a lit doorway. Long and thin: a strip of tube light. Else a lamp.
      const across = Math.max(size.x, size.y, size.z);
      const kind: LightKind = c.long && c.area < 0.3 * across * across ? "strip" : size.z < 0.16 || c.long ? (size.y > 0.6 ? "door" : "window") : "lamp";
      const own = known.find((l) => near(l, mid)) ?? { x: mid.x, y: mid.y, z: mid.z, kind };
      const [on, phase] = [own.on ?? momentOf(own.kind ?? "lamp", own.x, own.z), own.phase ?? placeHash(own.z + 3, own.x)];
      const steps = known.includes(own) || across < TINY ? 0 : kind === "strip" ? Math.max(1, Math.round(Math.max(size.x, size.z) / STRIP_STEP)) : 1;
      c.col.multiplyScalar(1 / c.n);
      for (let i = 0; i < steps; i++) {
        const u = (i + 0.5) / steps - 0.5;
        out.push({
          x: mid.x + (size.x >= size.z ? u * size.x : 0), y: mid.y, z: mid.z + (size.x < size.z ? u * size.z : 0),
          color: c.col, size: kind === "strip" ? 0.5 : Math.max(size.x, size.y), kind, on, phase,
          backdrop: turner !== null, end, outer: mesh.userData.dressing === "outer",
        });
      }
      for (const i of c.verts) {
        lamp[i * 2] = on;
        lamp[i * 2 + 1] = phase;
      }
    }
    mesh.geometry.setAttribute("aLamp", new THREE.BufferAttribute(lamp, 2));
  });
  return out;
}

/** Lights the set exports as data (StreetLight), wherever they hang under `root`. Missing or odd entries are skipped. */
export function exportedLights(root: THREE.Object3D): FoundLamp[] {
  const out: FoundLamp[] = [];
  root.traverse((o) => {
    const list: unknown = o.userData.lights;
    if (!Array.isArray(list)) return;
    for (const l of list as Partial<StreetLight>[]) {
      if (![l.x, l.y, l.z, l.color].every((v) => typeof v === "number" && Number.isFinite(v))) continue;
      const kind = l.kind ?? "lamp";
      out.push({
        x: l.x!, y: l.y!, z: l.z!, color: new THREE.Color(l.color), size: l.size ?? 0.3, kind,
        on: momentOf(kind, l.x!, l.z!), phase: placeHash(l.z! + 3, l.x!), backdrop: true, outer: false,
      });
    }
  });
  return out;
}
