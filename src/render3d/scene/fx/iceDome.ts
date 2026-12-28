/**
 * The Freeze's ice: faceted crystals that shoot up out of the ground from the
 * middle outward, tallest in a broken ring along the true edge, and sink back
 * when it thaws. The middle holds only ankle-high shards, and the near side of
 * the ring stays low, so the frozen troops are always clear to see (it was a
 * milky shell over all of them).
 *
 * One merged shape, two casts at most, one draw for both; every crystal's
 * timing runs in the shader, so a cast allocates nothing.
 */
import * as THREE from "three";
import { makeRng } from "../../particles";
import { SpellLayer, glsl } from "./spellStage";

/** Seconds until the last crystal of the ring stands. */
export const DOME_GROW = 0.5;
/** Seconds the ice takes to sink away at the end. */
export const DOME_THAW = 0.7;
const DOMES = 2;
/** The tallest crystal, and the tallest inside the ring (world units; a troop stands about 1.4). */
export const ICE_TALL = 1.15;
export const ICE_INNER = 0.34;

/** How far a crystal has shot up, `t` seconds after its turn (a quick overshoot, then 1). */
export function domeGrow(t: number): number {
  const k = Math.max(0, Math.min(1, t / DOME_GROW));
  const c = 1.9;
  return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2);
}

/** How much of the ice still stands `t` seconds into a freeze of `seconds`. */
export function domeAlpha(t: number, seconds: number): number {
  return Math.max(0, Math.min(1, (seconds - t) / DOME_THAW));
}

/** Where each crystal stands: [x, z] on the unit circle, height, width, lean outward, its turn (0..1). */
export function iceCrystals(): number[][] {
  const rnd = makeRng(404);
  const out: number[][] = [];
  const ring = (n: number, r: number, h0: number, h1: number, w: number, lean: number, off = 0): void => {
    for (let i = 0; i < n; i++) {
      const a = ((i + off + (rnd() - 0.5) * 0.5) / n) * Math.PI * 2;
      const rr = r + (rnd() - 0.5) * 0.05;
      const h = h0 + (h1 - h0) * rnd();
      out.push([Math.cos(a) * rr, Math.sin(a) * rr, h, w * (0.75 + 0.5 * rnd()), lean * (0.6 + 0.8 * rnd()), Math.min(1, rr)]);
    }
  };
  ring(5, 0.3, 0.14, 0.24, 0.13, 0.35);
  ring(10, 0.62, 0.18, ICE_INNER, 0.14, 0.4);
  ring(24, 0.9, 0.55, ICE_TALL, 0.2, 0.32);
  ring(24, 0.955, 0.25, 0.6, 0.15, 0.5, 0.5);
  return out;
}

function iceShape(geo: THREE.InstancedBufferGeometry): void {
  const pos: number[] = [];
  const nor: number[] = [];
  const base: number[] = [];
  const A = new THREE.Vector3();
  const B = new THREE.Vector3();
  const C = new THREE.Vector3();
  const N = new THREE.Vector3();
  const rnd = makeRng(77);
  for (const [x, z, h, w, lean, turn] of iceCrystals()) {
    const SIDES = 5;
    const spin = rnd() * 6;
    const seed = rnd();
    const d = Math.hypot(x, z) || 1;
    // A point at height share `f` and width share `k`, leaning outward as it rises.
    const at = (i: number, f: number, k: number, v: THREE.Vector3): THREE.Vector3 => {
      const a = spin + (i / SIDES) * Math.PI * 2;
      return v.set((x / d) * lean * h * f + Math.cos(a) * w * k, h * f, (z / d) * lean * h * f + Math.sin(a) * w * k);
    };
    const tri = (): void => {
      N.subVectors(C, A).cross(B.clone().sub(A)).normalize();
      for (const v of [A, C, B]) {
        pos.push(v.x, v.y, v.z);
        nor.push(N.x, N.y, N.z);
        base.push(x, z, turn, seed);
      }
    };
    const off = (rnd() - 0.5) * w * 0.7;
    for (let i = 0; i < SIDES; i++) {
      at(i, 0, 0.85, A); at(i + 1, 0, 0.85, B); at(i, 0.62, 1, C);
      tri();
      at(i + 1, 0, 0.85, A); at(i + 1, 0.62, 1, B); at(i, 0.62, 1, C);
      tri();
      at(i, 0.62, 1, A); at(i + 1, 0.62, 1, B); at(0, 1, 0, C);
      C.x += off;
      tri();
    }
  }
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute("aBase", new THREE.Float32BufferAttribute(base, 4));
}

// aBase: where it stands on the unit circle, its turn, a number of its own.
const VERT = /* glsl */ `
uniform float uTime;
attribute vec4 a0;
attribute vec4 a1;
attribute vec4 aBase;
varying vec3 vN;
varying vec3 vK;
void main() {
  float age = uTime - a0.x;
  if (age < 0.0 || age > a0.y) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float k = clamp((age - aBase.z * ${(DOME_GROW * 0.6).toFixed(2)}) / ${(DOME_GROW * 0.4).toFixed(2)}, 0.0, 1.0) - 1.0;
  float g = 1.0 + 2.9 * k * k * k + 1.9 * k * k;
  g *= clamp((a0.y - age - aBase.w * 0.25) / ${(DOME_THAW - 0.25).toFixed(2)}, 0.0, 1.0);
  float far = -aBase.y * sign(cameraPosition.z);
  float tall = mix(0.5, 1.0, smoothstep(-0.75, 0.35, far));
  vec3 p = position * vec3(0.45 + 0.55 * g, g * tall, 0.45 + 0.55 * g) * step(0.01, g);
  p.xz += aBase.xy * a1.z;
  p.xz += a1.xy;
  vN = normal;
  vK = vec3(position.y * tall, aBase.w, age);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;

const FRAG = (golden: boolean): string => /* glsl */ `
varying vec3 vN;
varying vec3 vK;
void main() {
  float l = dot(vN, vec3(-0.5, 0.66, 0.36 * sign(cameraPosition.z))) + (vK.y - 0.5) * 0.24;
  vec3 c = l > 0.5 ? ${glsl(golden ? 0xdaf6f4 : 0xdaf0ff)} : l > 0.12 ? ${glsl(golden ? 0x7fdce0 : 0x86ccff)} : l > -0.3 ? ${glsl(golden ? 0x35a4c0 : 0x3f98ee)} : ${glsl(golden ? 0x1c6c96 : 0x2463c0)};
  c = mix(c * ${glsl(golden ? 0x7fc3d4 : 0x86b8ea)}, c, smoothstep(0.0, 0.42, vK.x));
  float glint = smoothstep(0.93, 1.0, sin(vK.z * 1.7 + vK.y * 20.0 + vK.x * 2.0));
  gl_FragColor = vec4(min(c + glint * 0.16, vec3(0.9)), 0.94);
  #include <colorspace_fragment>
}`;

export class IceDomes {
  private readonly layer: SpellLayer;

  constructor(private readonly uTime: { value: number }, golden = false) {
    this.layer = new SpellLayer(
      DOMES,
      2,
      new THREE.ShaderMaterial({ uniforms: { uTime }, vertexShader: VERT, fragmentShader: FRAG(golden), transparent: true }),
      4,
      false,
      iceShape,
    );
    this.reset();
  }

  get meshes(): THREE.Mesh[] {
    return [this.layer.mesh];
  }

  /** Raise the ice over radius `r` at world (wx, wz) for `seconds`. */
  start(wx: number, wz: number, r: number, seconds: number): void {
    const i = this.layer.slot(this.uTime.value, 0, Math.max(DOME_GROW + DOME_THAW, seconds), 0, 0);
    this.layer.put(1, i, wx, wz, r, 0);
  }

  flush(now: number): void {
    this.layer.flush(now);
  }

  /** Casts whose ice still stands. */
  get active(): number {
    return this.layer.live(this.uTime.value);
  }

  reset(): void {
    this.layer.reset();
  }
}
