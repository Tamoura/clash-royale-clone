/**
 * Ribbons: the sweep a weapon leaves in the air and the tail behind a shot.
 *
 * One mesh and one material draw them all (one draw call, no texture). Each
 * ribbon is a strip of up to RIBBON_POINTS cross-sections that always turns
 * its broad side to the camera, so a sword's sweep reads the same from the
 * host's end and the guest's. Everything is written into arrays made once:
 * nothing is allocated while a battle runs.
 *
 * - sweep(): a swing, kept in a slot and played on the pool's clock. Its
 *   head runs ahead along the weapon's path and its tail catches up, so it
 *   is gone in about a fifth of a second.
 * - strip(): a line of points drawn for this frame only (a shot's tail).
 *
 * The look is a brush stroke, not a glow: a cream body, a hint of the
 * side's colour at the tail, an ink line on both edges, and ragged bristle
 * lanes where a sweep dries out. Colours stay under the bloom threshold
 * (art bible 5). A stroke is open and lopsided, blunt at the blade and
 * pointed at the tail: never a crescent.
 */
import * as THREE from "three";
import { INK_COLOR } from "../../look/material";

export const RIBBON_POINTS = 12;
/** Ribbons drawn at once (swings and shot tails together). */
export const RIBBON_CAP = 72;
/** Swings kept at once; a new one past this takes the oldest one's place. */
export const SWEEP_CAP = 28;

/** How a swing travels: round a curve, or straight out (a thrust). */
export interface SweepSpec {
  /** The point the weapon turns about (world). */
  x: number;
  y: number;
  z: number;
  /** Where the blow goes: a unit vector on the ground. */
  fx: number;
  fz: number;
  /** The curve's other axis (world, about unit length); not read for a thrust. */
  ux: number;
  uy: number;
  uz: number;
  /** Reach of the weapon's tip from that point (tiles). */
  reach: number;
  /** Angles from the forward axis toward the other one (radians): start and end. */
  a0: number;
  a1: number;
  straight: boolean;
  /** Widest part of the stroke (tiles). */
  width: number;
  /** Seconds the head takes along the path, and how far the tail lags it. */
  time: number;
  lag: number;
  /** Seconds into the sweep it starts (a blow that came without a windup). */
  skip: number;
  /** Seconds before it starts. */
  delay: number;
  core: number;
  side: number;
  alpha: number;
  /** World units toward the camera (over the bodies beside it). */
  push: number;
  /** 1 = ragged bristles at the tail, 3 = three claw strokes side by side, 0 = smooth. */
  lanes: number;
}

export function blankSweep(): SweepSpec {
  return {
    x: 0, y: 0, z: 0, fx: 0, fz: 1, ux: 1, uy: 0, uz: 0, reach: 1, a0: 1.5, a1: -1.2, straight: false,
    width: 0.4, time: 0.12, lag: 0.07, skip: 0, delay: 0, core: 0xfff1c4, side: 0xfff1c4, alpha: 1, push: 1, lanes: 1,
  };
}

interface Slot extends SweepSpec {
  birth: number;
  live: boolean;
}

const VERT = /* glsl */ `
attribute vec4 aR; // along (0 tail, 1 head), across (-1, 1), alpha, lanes
attribute vec3 aC;
varying vec4 vR;
varying vec3 vC;
void main() {
  vR = aR;
  vC = aC;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
}`;

const FRAG = /* glsl */ `
uniform vec3 uInk;
varying vec4 vR;
varying vec3 vC;
void main() {
  float u = vR.x;
  float v = vR.y;
  float e = abs(v);
  float px = max(fwidth(v), 1e-3);
  float a = vR.z;
  float ink = smoothstep(0.8 - px, 0.8 + px, e) * 0.92;
  // A light heart down the stroke, a deeper band beside it: painted, not flat.
  float band = 1.0 - 0.2 * smoothstep(0.42 - px, 0.42 + px, e);
  if (vR.w > 2.5) {
    // Three claw strokes side by side.
    float l = (v * 0.5 + 0.5) * 3.0;
    float f = abs(fract(l) - 0.5) * 2.0;
    float p3 = px * 1.6;
    a *= 1.0 - smoothstep(0.82 - p3, 0.82 + p3, f);
    ink = smoothstep(0.5 - p3, 0.5 + p3, f) * 0.85;
  } else if (vR.w > 0.5) {
    // Bristles: each lane of the brush starts a little later than its neighbour.
    float lane = floor((v * 0.5 + 0.5) * 6.0);
    float s = fract(sin(lane * 12.9898 + 4.1) * 43758.5453);
    a *= smoothstep(s * 0.6, s * 0.6 + 0.16, u + 0.05);
    // The blade's own edge is inked too: the stroke ends clean, like cut paper.
    float pu = max(fwidth(u), 1e-3);
    ink = max(ink, smoothstep(0.965 - pu, 0.965 + pu, u) * 0.92);
  }
  a *= 1.0 - smoothstep(1.0 - px * 1.5, 1.0, e);
  vec3 c = mix(vC * vec3(band, band * band, band * band * band), uInk, ink);
  if (a < 0.01) discard;
  gl_FragColor = vec4(c, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const CORE = new THREE.Color();
const SIDE = new THREE.Color();

/** Ease of a swing's head: quick off the mark, settling at the end. */
export function sweepEase(t: number): number {
  const c = t <= 0 ? 0 : t >= 1 ? 1 : t;
  return 1 - (1 - c) * (1 - c);
}

/** Seconds a swing is on screen. */
export function sweepLife(s: Pick<SweepSpec, "time" | "lag" | "skip">): number {
  return s.time + s.lag - s.skip;
}

/** The share of a stroke's width at `u` along it: a point at the tail, fattest at three quarters, blunt at the blade. */
export function strokeWidth(u: number): number {
  return u < 0.78 ? Math.pow(u / 0.78, 0.8) : 1 - 0.42 * ((u - 0.78) / 0.22) ** 2;
}

export class RibbonLayer {
  readonly mesh: THREE.Mesh;
  private readonly pos = new Float32Array(RIBBON_CAP * RIBBON_POINTS * 2 * 3);
  private readonly rib = new Float32Array(RIBBON_CAP * RIBBON_POINTS * 2 * 4);
  private readonly col = new Float32Array(RIBBON_CAP * RIBBON_POINTS * 2 * 3);
  private readonly aPos: THREE.BufferAttribute;
  private readonly aRib: THREE.BufferAttribute;
  private readonly aCol: THREE.BufferAttribute;
  private readonly slots: Slot[] = [];
  private readonly line = new Float32Array(RIBBON_POINTS * 3);
  /** Ribbons written this frame. */
  private used = 0;
  /** Points per swing (fewer on the lowest graphics level). */
  points = RIBBON_POINTS;

  constructor(private readonly camera: () => THREE.Camera) {
    const geo = new THREE.BufferGeometry();
    const attr = (name: string, a: Float32Array, size: number): THREE.BufferAttribute => {
      const b = new THREE.BufferAttribute(a, size);
      b.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute(name, b);
      return b;
    };
    this.aPos = attr("position", this.pos, 3);
    this.aRib = attr("aR", this.rib, 4);
    this.aCol = attr("aC", this.col, 3);
    const index = new Uint16Array(RIBBON_CAP * (RIBBON_POINTS - 1) * 6);
    let k = 0;
    for (let r = 0; r < RIBBON_CAP; r++) {
      for (let i = 0; i < RIBBON_POINTS - 1; i++) {
        const v = (r * RIBBON_POINTS + i) * 2;
        index[k++] = v;
        index[k++] = v + 1;
        index[k++] = v + 2;
        index[k++] = v + 1;
        index[k++] = v + 3;
        index[k++] = v + 2;
      }
    }
    geo.setIndex(new THREE.BufferAttribute(index, 1));
    geo.setDrawRange(0, 0);
    const ink = new THREE.Color(INK_COLOR);
    const mat = new THREE.ShaderMaterial({
      uniforms: { uInk: { value: new THREE.Vector3(ink.r, ink.g, ink.b) } },
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.name = "ribbons";
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = false;
    this.mesh.renderOrder = 4; // under the particles, the bars and the numbers
    this.mesh.visible = false;
    for (let i = 0; i < SWEEP_CAP; i++) this.slots.push({ ...blankSweep(), birth: 0, live: false });
  }

  /** Swings still playing (tests). */
  get sweeps(): number {
    let n = 0;
    for (const s of this.slots) if (s.live) n++;
    return n;
  }

  /** Start a swing at pool time `now`; the spec is copied. */
  sweep(spec: SweepSpec, now: number): void {
    let slot = this.slots[0];
    for (const s of this.slots) {
      if (!s.live) {
        slot = s;
        break;
      }
      if (s.birth < slot.birth) slot = s;
    }
    Object.assign(slot, spec);
    slot.birth = now + spec.delay;
    slot.live = true;
  }

  /**
   * Draw one ribbon this frame through the first `n` points of `pts`
   * (world x, y, z; the tail first). `core` is its colour at the head and
   * `side` at the tail; `head` closes the head to a point's width share.
   */
  strip(pts: Float32Array, n: number, width: number, core: number, side: number, alpha: number, push: number, lanes = 0): void {
    CORE.setHex(core);
    SIDE.setHex(side);
    this.write(pts, n, width, alpha, push, lanes, false);
  }

  private write(pts: Float32Array, n: number, width: number, alpha: number, push: number, lanes: number, stroke: boolean): void {
    if (n < 2 || this.used >= RIBBON_CAP || alpha <= 0.01) return;
    // Toward the camera: its backward axis.
    const e = this.camera().matrixWorld.elements;
    const cx = e[8];
    const cy = e[9];
    const cz = e[10];
    const base = this.used * RIBBON_POINTS;
    this.used++;
    let px = 0;
    let py = 0;
    let pz = 0;
    for (let i = 0; i < RIBBON_POINTS; i++) {
      const j = Math.min(i, n - 1);
      const a = Math.max(0, j - 1) * 3;
      const b = Math.min(n - 1, j + 1) * 3;
      const tx = pts[b] - pts[a];
      const ty = pts[b + 1] - pts[a + 1];
      const tz = pts[b + 2] - pts[a + 2];
      // Across the stroke, square to the view.
      const qx = ty * cz - tz * cy;
      const qy = tz * cx - tx * cz;
      const qz = tx * cy - ty * cx;
      const l = Math.sqrt(qx * qx + qy * qy + qz * qz);
      if (l > 1e-5) {
        px = qx / l;
        py = qy / l;
        pz = qz / l;
      }
      const u = j / (n - 1);
      const w = 0.5 * width * (stroke ? strokeWidth(u) : Math.pow(u, 0.75));
      const o = j * 3;
      const x = pts[o] + cx * push;
      const y = pts[o + 1] + cy * push;
      const z = pts[o + 2] + cz * push;
      // From the side's colour at the tail to the core's by three quarters along.
      const k = u <= 0.2 ? 0 : u >= 0.74 ? 1 : (u - 0.2) / 0.54;
      const r = SIDE.r + (CORE.r - SIDE.r) * k;
      const g = SIDE.g + (CORE.g - SIDE.g) * k;
      const bl = SIDE.b + (CORE.b - SIDE.b) * k;
      for (let s = 0; s < 2; s++) {
        const v = (base + i) * 2 + s;
        const q = s === 0 ? -w : w;
        this.pos[v * 3] = x + px * q;
        this.pos[v * 3 + 1] = y + py * q;
        this.pos[v * 3 + 2] = z + pz * q;
        this.rib[v * 4] = u;
        this.rib[v * 4 + 1] = s === 0 ? -1 : 1;
        this.rib[v * 4 + 2] = alpha;
        this.rib[v * 4 + 3] = lanes;
        this.col[v * 3] = r;
        this.col[v * 3 + 1] = g;
        this.col[v * 3 + 2] = bl;
      }
    }
  }

  private writeSweep(s: Slot, age: number): void {
    const t = age + s.skip;
    const head = sweepEase(t / s.time);
    const tail = sweepEase((t - s.lag) / s.time);
    // The first sliver of a stroke is a stray blot: wait until it is one.
    if (head - tail < 0.12 && age < s.lag) return;
    if (head - tail < 0.01) return;
    const n = this.points;
    const p = this.line;
    for (let i = 0; i < n; i++) {
      const b = tail + ((head - tail) * i) / (n - 1);
      const o = i * 3;
      if (s.straight) {
        const d = s.reach * (s.a0 + (s.a1 - s.a0) * b);
        p[o] = s.x + s.fx * d;
        p[o + 1] = s.y;
        p[o + 2] = s.z + s.fz * d;
        continue;
      }
      const a = s.a0 + (s.a1 - s.a0) * b;
      const c = Math.cos(a) * s.reach;
      const q = Math.sin(a) * s.reach;
      p[o] = s.x + s.fx * c + s.ux * q;
      p[o + 1] = s.y + s.uy * q;
      p[o + 2] = s.z + s.fz * c + s.uz * q;
    }
    const left = 1 - t / (s.time + s.lag);
    CORE.setHex(s.core);
    SIDE.setHex(s.side);
    this.write(p, n, s.width, s.alpha * Math.min(1, left / 0.3), s.push, s.lanes, true);
  }

  /** Upload this frame's ribbons (the swings are written here) and start the next frame's list. */
  flush(now: number): void {
    for (const s of this.slots) {
      if (!s.live) continue;
      const age = now - s.birth;
      if (age < 0) continue;
      if (age >= sweepLife(s)) s.live = false;
      else this.writeSweep(s, age);
    }
    const n = this.used;
    this.used = 0;
    this.mesh.visible = n > 0;
    if (n === 0) return;
    this.mesh.geometry.setDrawRange(0, n * (RIBBON_POINTS - 1) * 6);
    const verts = n * RIBBON_POINTS * 2;
    for (const a of [this.aPos, this.aRib, this.aCol]) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, verts * a.itemSize);
      a.needsUpdate = true;
    }
  }

  reset(): void {
    for (const s of this.slots) s.live = false;
    this.used = 0;
    this.mesh.visible = false;
  }
}
