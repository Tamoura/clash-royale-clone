/**
 * Ribbons: the sweep a weapon leaves in the air and the tail behind a shot.
 *
 * One mesh and one material draw them all (one draw call, no texture). Each
 * ribbon is a strip of RIBBON_POINTS cross-sections that always turns its
 * broad side to the camera, so a sword's sweep reads the same from the
 * host's end and the guest's. Everything is written into arrays made once:
 * nothing is allocated while a battle runs.
 *
 * - sweep(): a swing, kept in a slot and played on the pool's clock. Its
 *   head runs ahead along the weapon's path and its tail catches up, so it
 *   is gone in about a fifth of a second.
 * - strip(): a line of points drawn for this frame only (a shot's tail).
 *
 * The look is a brush stroke, not a glow and not a thing: a pale tint of
 * the side's colour, thin and see-through, with a fine ink line on both edges
 * that dies away toward the tail, where the stroke dries out in ragged
 * bristles. It narrows fast at the blade and has no end of its own (a cut-off
 * end reads as a tusk or a pipe). Colours stay under the bloom threshold (art
 * bible 5). A stroke is open, thin and lopsided: never a crescent. In the
 * Golden Age, which has no crescents at all, a curved stroke does not come to
 * a point at its tail either (OPEN): it ends broad, in loose bristles.
 */
import * as THREE from "three";
import { INK_COLOR } from "../../look/material";

export const RIBBON_POINTS = 12;
/** Ribbons drawn at once (swings and shot tails together). */
export const RIBBON_CAP = 72;
/** Swings kept at once; a new one past this takes the oldest one's place. */
export const SWEEP_CAP = 28;
/** `lanes` of a curved stroke whose tail stays broad (the Golden Age's). */
export const OPEN = 2;

/** One swing: its path, its brush and its timing (world units, seconds). */
export interface Sweep {
  /** The point the weapon turns about. */
  x: number;
  y: number;
  z: number;
  /** Where the blow goes (a unit vector on the ground), and the curve's other axis. */
  fx: number;
  fz: number;
  ux: number;
  uy: number;
  uz: number;
  /** Reach of the weapon's tip, and its angles from the forward axis toward the other one, start and end. */
  reach: number;
  a0: number;
  a1: number;
  /** Widest part of the stroke, and its colours at the blade and the tail. */
  width: number;
  core: number;
  side: number;
  /** World units toward the camera (over the bodies beside it). */
  push: number;
  /** 0 = a straight, smooth thrust; 1 = a curve with ragged bristles; OPEN = the same with a broad tail; 3 = three claw strokes side by side. */
  lanes: number;
  /** Seconds the head takes along the path, how far the tail lags it, and how far in it starts. */
  time: number;
  lag: number;
  skip: number;
  /** Pool time it started (set by sweep(); -1 when the slot is free). */
  birth: number;
}

// aBand: along (0 tail, 1 head), across (-1, 1), alpha, lanes.
const VERT = /* glsl */ `attribute vec4 aBand;
attribute vec3 aHue;
varying vec4 vR;
varying vec3 vC;
void main() {
vR = aBand;
vC = aHue;
gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
}`;

// The body has a light heart and a deeper band of its own hue beside it; ink
// runs along both edges. Lanes 3: three strokes side by side. Lanes 1: each
// bristle starts later than its neighbour. A swing is see-through all along,
// most of all at its tail.
const FRAG = /* glsl */ `uniform vec3 uInk;
varying vec4 vR;
varying vec3 vC;
float cut(float k, float x) {
float p = max(fwidth(x), 1e-3);
return smoothstep(k - p, k + p, x);
}
void main() {
float e = abs(vR.y), a = vR.z, ink = cut(0.8, e), l = vR.y * 0.5 + 0.5, f = abs(fract(l * 3.0) - 0.5) * 2.0;
if (vR.w > 2.5) {
a *= 1.0 - cut(0.8, f);
ink = cut(0.5, f);
} else if (vR.w > 0.5) {
float s = fract(sin(floor(l * 6.0) * 12.9898 + 4.1) * 43758.5453) * 0.62;
a *= smoothstep(s, s + 0.12, vR.x + 0.03);
}
if (vR.w > 0.5) a *= mix(0.5, 0.88, vR.x);
a *= 1.0 - smoothstep(0.97, 1.0, e);
if (a < 0.01) discard;
gl_FragColor = vec4(mix(mix(vC, vC * vC * 0.9, cut(0.42, e)), uInk, ink * mix(0.35, 0.9, smoothstep(0.1, 0.7, vR.x))), a);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;

const CORE = new THREE.Color();
const SIDE = new THREE.Color();

const clamp01 = (t: number): number => Math.min(1, Math.max(0, t));
/** Ease of a swing's head: quick off the mark, settling at the end. */
const ease = (t: number): number => 1 - (1 - clamp01(t)) ** 2;

/** Seconds a swing is on screen. */
export const sweepLife = (s: Pick<Sweep, "time" | "lag" | "skip">): number => s.time + s.lag - s.skip;

/** The share of a stroke's width at `u` along it: a point at the tail (an open one stays broad), fattest at three quarters, narrowing fast to a sliver at the blade. */
export const strokeWidth = (u: number, open = false): number => (u < 0.76 ? (open ? 1 : (u / 0.76) ** 0.9) : 1 - 14.2 * (u - 0.76) ** 2);

export class RibbonLayer {
  readonly mesh: THREE.Mesh;
  /** Position, aBand and aHue of every cross-section's two ends. */
  private readonly attrs: THREE.BufferAttribute[];
  private readonly slots = Array.from({ length: SWEEP_CAP }, () => ({ birth: -1 }) as Sweep);
  private readonly line = new Float32Array(RIBBON_POINTS * 3);
  /** Ribbons written this frame. */
  private used = 0;

  constructor(private readonly camera: () => THREE.Camera) {
    const geo = new THREE.BufferGeometry();
    this.attrs = ([["position", 3], ["aBand", 4], ["aHue", 3]] as const).map(([name, size]) => {
      const a = new THREE.BufferAttribute(new Float32Array(RIBBON_CAP * RIBBON_POINTS * 2 * size), size);
      a.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute(name, a);
      return a;
    });
    const index: number[] = [];
    for (let r = 0; r < RIBBON_CAP; r++) {
      for (let i = 0; i < RIBBON_POINTS - 1; i++) {
        const v = (r * RIBBON_POINTS + i) * 2;
        index.push(v, v + 1, v + 2, v + 1, v + 3, v + 2);
      }
    }
    geo.setIndex(index);
    this.mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      uniforms: { uInk: { value: new THREE.Color(INK_COLOR) } },
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    }));
    this.mesh.name = "ribbons";
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4; // under the particles, the bars and the numbers
    this.mesh.visible = false;
  }

  /** Swings still playing (tests). */
  get sweeps(): number {
    return this.slots.filter((s) => s.birth >= 0).length;
  }

  /** Start a swing at pool time `now`; the spec is copied into the slot that has been free, or playing, the longest. */
  sweep(spec: Sweep, now: number): void {
    let slot = this.slots[0];
    for (const s of this.slots) if (s.birth < slot.birth) slot = s;
    Object.assign(slot, spec).birth = now;
  }

  /**
   * Draw one ribbon this frame through `n` points of `pts` (world x, y, z;
   * the tail first) from point `from` on. `core` is its colour at the head
   * and `side` at the tail. `lanes` as in Sweep; a swing's stroke (`blade`)
   * is blunt at its head, a shot's tail is widest there.
   */
  strip(pts: Float32Array, n: number, width: number, core: number, side: number, alpha: number, push: number, from = 0, lanes = 0, blade = false): void {
    if (n < 2 || this.used >= RIBBON_CAP) return;
    CORE.setHex(core);
    SIDE.setHex(side);
    // Toward the camera: its backward axis.
    const e = this.camera().matrixWorld.elements;
    const cx = e[8];
    const cy = e[9];
    const cz = e[10];
    const [pos, rib, col] = this.attrs;
    let v = this.used++ * RIBBON_POINTS * 2;
    let px = 0;
    let py = 0;
    let pz = 0;
    for (let i = 0; i < RIBBON_POINTS; i++) {
      const j = Math.min(i, n - 1);
      const a = (from + Math.max(0, j - 1)) * 3;
      const b = (from + Math.min(n - 1, j + 1)) * 3;
      const tx = pts[b] - pts[a];
      const ty = pts[b + 1] - pts[a + 1];
      const tz = pts[b + 2] - pts[a + 2];
      // Across the stroke, square to the view.
      const qx = ty * cz - tz * cy;
      const qy = tz * cx - tx * cz;
      const qz = tx * cy - ty * cx;
      const l = Math.hypot(qx, qy, qz);
      if (l > 1e-5) {
        px = qx / l;
        py = qy / l;
        pz = qz / l;
      }
      const u = j / (n - 1);
      const w = 0.5 * width * (blade ? strokeWidth(u, lanes === OPEN) : u ** 0.75);
      // From the side's colour at the tail to the core's by three quarters along.
      const k = clamp01((u - 0.2) / 0.54);
      const o = (from + j) * 3;
      for (let s = -1; s < 2; s += 2, v++) {
        pos.setXYZ(v, pts[o] + cx * push + px * w * s, pts[o + 1] + cy * push + py * w * s, pts[o + 2] + cz * push + pz * w * s);
        rib.setXYZW(v, u, s, alpha, lanes);
        col.setXYZ(v, SIDE.r + (CORE.r - SIDE.r) * k, SIDE.g + (CORE.g - SIDE.g) * k, SIDE.b + (CORE.b - SIDE.b) * k);
      }
    }
  }

  private drawSweep(s: Sweep, t: number): void {
    const head = ease(t / s.time);
    const tail = ease((t - s.lag) / s.time);
    // The first sliver of a stroke is a stray blot: wait until it is one.
    if (head - tail < (t < s.lag ? 0.12 : 0.01)) return;
    const p = this.line;
    for (let i = 0; i < RIBBON_POINTS; i++) {
      const a = s.a0 + (s.a1 - s.a0) * (tail + ((head - tail) * i) / (RIBBON_POINTS - 1));
      const c = (s.lanes ? Math.cos(a) : a) * s.reach;
      const q = s.lanes ? Math.sin(a) * s.reach : 0;
      p[i * 3] = s.x + s.fx * c + s.ux * q;
      p[i * 3 + 1] = s.y + s.uy * q;
      p[i * 3 + 2] = s.z + s.fz * c + s.uz * q;
    }
    this.strip(p, RIBBON_POINTS, s.width, s.core, s.side, clamp01((1 - t / (s.time + s.lag)) / 0.3), s.push, 0, s.lanes, true);
  }

  /** Upload this frame's ribbons (the swings are written here) and start the next frame's list. */
  flush(now: number): void {
    for (const s of this.slots) {
      if (s.birth < 0) continue;
      if (now - s.birth >= sweepLife(s)) s.birth = -1;
      else this.drawSweep(s, now - s.birth + s.skip);
    }
    const n = this.used;
    this.used = 0;
    this.mesh.visible = n > 0;
    this.mesh.geometry.setDrawRange(0, n * (RIBBON_POINTS - 1) * 6);
    if (n > 0) {
      for (const a of this.attrs) {
        a.clearUpdateRanges();
        a.addUpdateRange(0, n * RIBBON_POINTS * 2 * a.itemSize);
        a.needsUpdate = true;
      }
    }
  }

  reset(): void {
    for (const s of this.slots) s.birth = -1;
    this.used = 0;
    this.mesh.visible = false;
  }
}
