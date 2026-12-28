/**
 * The spell stage (round 12): three pooled layers every spell is built from,
 * on the VfxPool's clock. Each is one draw while something in it is alive and
 * none at all when idle; nothing is made per cast.
 *
 * - marks: living ground marks (a burnt edge, growing frost, glowing cracks,
 *   crawling sparks, licking rage light, healing ripples, wind). The area's
 *   edge is part of the picture, and carries a thin line in the caster's team
 *   colour at the exact radius the battle used.
 * - lights: soft pools of light. The blend multiplies what is already drawn
 *   (floor * (1 + light)), so ground AND bodies warm up or turn blue and dark
 *   things stay dark: a light, not a fog, and never a white-out.
 * - blasts: rolling toon balls (hot core, orange body, smoke edge with an ink
 *   rim) cut from noise in the shader. A ball opens in a tenth of a second and
 *   is eaten away from inside, so it never sits on a troop.
 *
 * All three read one small tileable noise texture made here in code.
 *
 * Bloom contract: a mark or a ball never draws a colour over 1, so only the
 * small additive cores of the particle pool bloom.
 */
import * as THREE from "three";
import { makeRng } from "../../particles";
import { reducedMotion } from "../../../ui/prefs";
import { pickDecalSlot } from "./decals";

export const NOISE_SIZE = 128;

/**
 * Tileable noise, one byte a channel: red soft billows, green finer ones,
 * blue the distance to the nearest edge between ice or crack cells, alpha a
 * number of the cell's own.
 */
export function noiseData(size = NOISE_SIZE): Uint8Array {
  const out = new Uint8Array(size * size * 4);
  const rnd = makeRng(1212);
  const lattice = (p: number): Float32Array => Float32Array.from({ length: p * p }, rnd);
  const L = [4, 8, 16, 7, 14, 28].map((p) => ({ p, v: lattice(p) }));
  const smooth = (t: number): number => t * t * (3 - 2 * t);
  const at = (o: { p: number; v: Float32Array }, u: number, w: number): number => {
    const x = u * o.p;
    const y = w * o.p;
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const fx = smooth(x - x0);
    const fy = smooth(y - y0);
    const g = (i: number, j: number): number => o.v[((y0 + j) % o.p) * o.p + ((x0 + i) % o.p)];
    return (g(0, 0) * (1 - fx) + g(1, 0) * fx) * (1 - fy) + (g(0, 1) * (1 - fx) + g(1, 1) * fx) * fy;
  };
  const C = 7;
  const cells = Array.from({ length: C * C }, () => [0.15 + rnd() * 0.7, 0.15 + rnd() * 0.7, rnd()]);
  const byte = (v: number): number => Math.round(255 * Math.min(1, Math.max(0, v)));
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const u = i / size;
      const w = j / size;
      const fbm = (k: number): number => (at(L[k], u, w) * 0.55 + at(L[k + 1], u, w) * 0.3 + at(L[k + 2], u, w) * 0.15 - 0.5) * 1.6 + 0.5;
      let d1 = 9;
      let d2 = 9;
      let id = 0;
      const cx = Math.floor(u * C);
      const cy = Math.floor(w * C);
      for (let q = -1; q <= 1; q++) {
        for (let p = -1; p <= 1; p++) {
          const c = cells[((cy + q + C) % C) * C + ((cx + p + C) % C)];
          const d = Math.hypot(cx + p + c[0] - u * C, cy + q + c[1] - w * C);
          if (d < d1) {
            d2 = d1;
            d1 = d;
            id = c[2];
          } else if (d < d2) d2 = d;
        }
      }
      const o = (j * size + i) * 4;
      out[o] = byte(fbm(0));
      out[o + 1] = byte(fbm(3));
      out[o + 2] = byte(d2 - d1);
      out[o + 3] = byte(id);
    }
  }
  return out;
}

function noiseTexture(): THREE.DataTexture {
  const t = new THREE.DataTexture(noiseData(), NOISE_SIZE, NOISE_SIZE);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  // No mip levels: the ground marks read it round an angle, whose seam would show in the smaller ones.
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  t.userData.shared = true;
  return t;
}

/** A hex colour as linear GLSL (`k` times), never over 1 a channel. */
export function glsl(hex: number, k = 1): string {
  const c = new THREE.Color(hex);
  return `vec3(${[c.r, c.g, c.b].map((v) => Math.min(1, v * k).toFixed(3)).join(",")})`;
}

const TMP = new THREE.Color();

/** The flat quad (-1..1) most layers draw. */
function quad(geo: THREE.InstancedBufferGeometry): void {
  geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
}

/**
 * A fixed set of instances of one shape (a quad unless `shape` gives another),
 * fed from vec4 records that are written once, when born, and animated in the
 * shader. The first record is always (birth, life, ...).
 */
export class SpellLayer {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly recs: THREE.InstancedBufferAttribute[] = [];
  private readonly births: Float32Array;
  private readonly lives: Float32Array;
  private head = 0;
  private used = 0;
  private dirty = false;
  private until = -1;

  /** `ordered` layers hand out slots in turn (later ones draw over earlier ones). */
  constructor(
    readonly cap: number,
    vecs: number,
    mat: THREE.ShaderMaterial,
    order: number,
    private readonly ordered = false,
    shape: (geo: THREE.InstancedBufferGeometry) => void = quad,
  ) {
    const geo = new THREE.InstancedBufferGeometry();
    shape(geo);
    for (let i = 0; i < vecs; i++) {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
      a.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute(`a${i}`, a);
      this.recs.push(a);
    }
    geo.instanceCount = 0;
    this.births = new Float32Array(cap).fill(-1e6);
    this.lives = new Float32Array(cap);
    mat.userData.shared = true;
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false; // positions live in the shader
    this.mesh.matrixAutoUpdate = false;
    this.mesh.renderOrder = order;
    this.mesh.visible = false;
  }

  /** Take a slot for something born `delay` after `now` that lives `life` seconds. */
  slot(now: number, delay: number, life: number, c: number, d: number): number {
    const i = this.ordered ? this.head : pickDecalSlot(this.births, this.lives, now);
    this.head = (i + 1) % this.cap;
    this.used = Math.max(this.used, i + 1);
    this.births[i] = now + delay;
    this.lives[i] = life;
    this.put(0, i, now + delay, life, c, d);
    this.until = Math.max(this.until, now + delay + life);
    this.dirty = true;
    return i;
  }

  put(rec: number, i: number, x: number, y: number, z: number, w: number): void {
    this.recs[rec].setXYZW(i, x, y, z, w);
  }

  /** A colour record: `hex` in linear light times `k`, and one more number. */
  tint(rec: number, i: number, hex: number, k: number, w: number): void {
    TMP.setHex(hex).multiplyScalar(k);
    this.put(rec, i, TMP.r, TMP.g, TMP.b, w);
  }

  /** How many are alive or waiting at `now` (tests). */
  live(now: number): number {
    let n = 0;
    for (let i = 0; i < this.cap; i++) if (now <= this.births[i] + this.lives[i]) n++;
    return n;
  }

  flush(now: number): void {
    if (this.dirty) {
      for (const a of this.recs) a.needsUpdate = true; // a few hundred numbers: upload them whole
      this.mesh.geometry.instanceCount = this.used;
      this.dirty = false;
    }
    this.mesh.visible = now <= this.until;
  }

  reset(): void {
    this.births.fill(-1e6);
    for (let i = 0; i < this.cap; i++) this.recs[0].setXYZW(i, -1e6, 0, 0, 0);
    this.head = this.used = 0;
    this.until = -1;
    this.dirty = true;
    this.mesh.visible = false;
  }
}

// ---------------------------------------------------------------------------
// Ground marks
// ---------------------------------------------------------------------------

/** What a ground mark draws. */
export const MARK = { burn: 0, comet: 1, frost: 2, zap: 3, rage: 4, heal: 5, wind: 6, rain: 7, quake: 8, wave: 9, target: 10 } as const;
export type MarkKind = keyof typeof MARK;
export const MARK_CAP = 14;
/** How fast the marks and the funnel move on their own when the player asked for less motion. */
export const CALM = 0.35;
/** The team line's width (tiles): about 2 px on a phone, and its reach never leaves the true radius. */
export const TEAM_LINE = 0.1;
/** Seconds the team line shows on a one-shot spell (lasting spells keep it for their life). */
export const TEAM_LINE_LIFE = 0.9;

export interface MarkOpts {
  life: number;
  delay?: number;
  /** The caster's colour, as the viewer sees it. Without it the mark has no team line. */
  team?: number;
  /** Seconds the team line shows (default TEAM_LINE_LIFE). */
  teamLife?: number;
  /** The effect's own colour where a kind takes one (dust, frost). */
  color?: number;
}

const MARK_VERT = /* glsl */ `
uniform float uTime;
attribute vec4 a0;
attribute vec4 a1;
attribute vec4 a2;
attribute vec4 a3;
varying vec2 vP;
varying vec4 vA;
varying vec4 vB;
varying vec4 vTeam;
varying vec3 vC;
void main() {
  float age = uTime - a0.x;
  if (age < 0.0 || age > a0.y) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vP = position.xy * (a0.z > 9.5 ? 1.95 : 1.25);
  vA = vec4(age, a0.y, a0.z, a1.z);
  vB = vec4(a1.w, a0.w, 0.0, 0.0);
  vTeam = a2;
  vC = a3.rgb;
  gl_Position = projectionMatrix * viewMatrix * vec4(a1.x + vP.x * a1.z, 0.02, a1.y + vP.y * a1.z, 1.0);
}`;

/*
 * vA: age, life, kind, radius; vB: seed, seconds the team line shows.
 * `d` is 1 at the true radius; `w` is in tiles, so the grain is the same size
 * under every spell; `ang` runs -0.5..0.5 round the circle (noise read at a
 * whole number of turns has no seam). `add()` lays a colour over the rest.
 */
const MARK_FRAG = (golden: boolean): string => /* glsl */ `
uniform sampler2D uN;
uniform float uCalm;
varying vec2 vP;
varying vec4 vA;
varying vec4 vB;
varying vec4 vTeam;
varying vec3 vC;
vec4 acc;
void add(vec3 c, float a) { a = clamp(a, 0.0, 1.0); acc = vec4(c * a, a) + acc * (1.0 - a); }
float line(float x, float h, float f) { return 1.0 - smoothstep(h, h + f, abs(x)); }
vec3 ember(float h) {
  vec3 c = mix(${glsl(0x2a1a18)}, ${glsl(0xa32a10)}, smoothstep(0.02, 0.3, h));
  c = mix(c, ${glsl(golden ? 0xff8a1c : 0xff6d14)}, smoothstep(0.25, 0.55, h));
  return mix(c, ${glsl(0xffd66a)}, smoothstep(0.55, 0.95, h));
}
void main() {
  acc = vec4(0.0);
  float age = vA.x, life = vA.y, kind = vA.z, R = vA.w, seed = vB.x;
  float d = length(vP);
  vec2 w = vP * R;
  float px = fwidth(d) * R + 0.004;
  float ang = atan(vP.y, vP.x) / 6.28318;
  float t = age / life;
  float end = 1.0 - smoothstep(0.7, 1.0, t);
  vec4 n = texture2D(uN, w * 0.16 + seed);
  float rn = texture2D(uN, vec2(ang * 3.0, seed + 0.3)).g;
  float in1 = 1.0 - smoothstep(1.0 - px / R, 1.0, d);
  if (kind < 1.5) {
    bool big = kind > 0.5;
    float front = 1.0 - pow(1.0 - min(age / (big ? 0.42 : 0.3), 1.0), 2.4);
    float wave = 1.0 - front;
    float heat = exp(-age * (big ? 0.95 : 2.6));
    float lump = d + (n.r - 0.5) * 0.36;
    float stain = 1.0 - smoothstep(0.62, 0.98, lump);
    add(${glsl(0x2c1d1c)}, stain * (big ? 0.62 : 0.24) * end * step(d, front + 0.1));
    if (big) {
      vec4 c = texture2D(uN, w * 0.21 + seed + (n.rg - 0.5) * 0.05);
      float reach = 1.0 - smoothstep(0.25, 0.95, d + (n.g - 0.5) * 0.5);
      float wide = 0.05 + 0.2 * reach;
      float crack = (1.0 - smoothstep(wide * 0.45, wide, c.b)) * step(0.02, reach);
      float h = heat * (0.55 + 0.6 * reach) + 0.08 * sin(age * 4.0 * uCalm + c.a * 6.0) * heat;
      add(ember(h * 0.75), (1.0 - smoothstep(0.0, 0.5, c.b)) * reach * heat * 0.6);
      add(ember(h * 1.15), crack * end);
    }
    float rim = d + (rn - 0.5) * 0.12;
    float glow = line((rim - 0.88) * R, 0.05 + 0.1 * heat, 0.1);
    add(ember(heat * 1.25 * (0.6 + 0.8 * n.g)), glow * smoothstep(0.06, 0.5, heat) * step(d, front + 0.04));
    float fw = (big ? 0.34 : 0.24) * (0.4 + wave);
    float edge = (d - front) * R + (rn - 0.5) * 0.3;
    add(${glsl(golden ? 0xffb14a : 0xffa03c)}, (1.0 - smoothstep(0.0, fw * 3.6, -edge)) * step(edge, 0.0) * wave * 0.75);
    add(${glsl(0xffe9b8)}, line(edge + fw * 0.5, fw * 0.5, 0.06) * smoothstep(0.0, 0.3, wave));
  } else if (kind < 2.5) {
    float front = 1.0 - pow(1.0 - min(age / 0.45, 1.0), 3.0);
    float j = (texture2D(uN, w * 0.3 + seed).r - 0.5) * 0.16;
    vec4 c = texture2D(uN, w * 0.13 + seed);
    float k = smoothstep(life - 1.0, life - 0.05, age);
    float keep = smoothstep(k * 1.3 - 0.25, k * 1.3 - 0.1, c.a * 0.6 + d * 0.4) * in1 * step(d + j, front);
    vec3 ice = mix(${glsl(golden ? 0x2fb0c8 : 0x3d9df0)}, ${glsl(golden ? 0x8fe4e4 : 0x9ad8ff)}, c.a);
    add(ice, keep * (0.5 + 0.16 * c.a + 0.2 * smoothstep(0.55, 1.0, d)));
    add(${glsl(0xd6eeff)}, keep * line(c.b, 0.02, 0.05) * (0.45 + 0.35 * d));
    add(${glsl(0xd0ecff)}, keep * smoothstep(0.85, 0.95, d + j) * 0.8);
    add(${glsl(0xbfe0ff)}, line((d + j - front) * R + 0.12, 0.1, 0.08) * (1.0 - smoothstep(0.7, 1.0, front)) * in1);
  } else if (kind < 3.5) {
    float f = 1.0 - smoothstep(0.35, 1.0, t);
    float front = 1.0 - pow(1.0 - min(age / 0.12, 1.0), 2.0);
    vec2 q = w * 0.17 + seed + vec2(age * 0.25, -age * 0.2) * uCalm;
    float v1 = texture2D(uN, q).r;
    float v2 = texture2D(uN, q.yx * 1.6 + 0.37).g;
    float a1x = abs(v1 - 0.5) * px / (length(vec2(dFdx(v1), dFdy(v1))) + 0.002);
    float a2x = abs(v2 - 0.5) * px / (length(vec2(dFdx(v2), dFdy(v2))) + 0.002);
    float arc = max(line(a1x, 0.035, 0.04), line(a2x, 0.02, 0.03));
    float halo = max(1.0 - smoothstep(0.0, 0.3, a1x), 1.0 - smoothstep(0.0, 0.2, a2x));
    float on = step(d, front) * f * (1.0 - smoothstep(0.8, 1.0, d) * 0.6);
    add(${glsl(0x2348c8)}, halo * 0.75 * on);
    add(${glsl(0xb4e2ff)}, arc * on);
    float ring = (d - 0.93 * front + (texture2D(uN, vec2(ang * 5.0, age * 0.7 * uCalm)).g - 0.5) * 0.13) * R;
    add(${glsl(0x2f7dff)}, line(ring, 0.07, 0.14) * f * 0.8);
    add(${glsl(0xd4f1ff)}, line(ring, 0.03, 0.04) * f);
  } else if (kind < 4.5) {
    float on = min(1.0, age / 0.25) * min(1.0, (life - age) / 0.6);
    float beat = 0.5 + 0.5 * sin(age * 7.5 * uCalm);
    // Sixteen round tongues leaning in from the edge, each at its own height, breathing.
    float a = ang * 16.0 + (1.0 - d) * 0.9 + 0.4 * sin(age * 1.7 * uCalm);
    float id = mod(floor(a), 16.0) * 2.4;
    float x = abs(fract(a) - 0.5) * 2.0;
    float tall = (0.21 + 0.07 * sin(age * 3.3 * uCalm + id) + 0.05 * sin(id * 3.7)) * pow(max(0.0, 1.0 - x * x), 0.7);
    float up = (1.0 - d) / max(tall, 0.02), w1 = px / R / max(tall, 0.02);
    add(${glsl(golden ? 0x7d2ab8 : 0x9a2ad8)}, on * in1 * (0.03 + 0.04 * beat + 0.3 * smoothstep(0.6, 1.0, d)));
    add(${glsl(golden ? 0x8a2cc0 : 0xa726e0)}, on * in1 * (1.0 - smoothstep(1.0 - w1, 1.0 + w1, up)) * 0.8);
    add(${glsl(golden ? 0xc66af0 : 0xff4fc8)}, on * in1 * (1.0 - smoothstep(0.66 - w1, 0.66 + w1, up)) * 0.92);
    add(${glsl(golden ? 0xffcf80 : 0xffd0f4)}, on * in1 * (1.0 - smoothstep(0.34 - w1, 0.34 + w1, up)));
  } else if (kind < 5.5) {
    float on = min(1.0, age / 0.2) * min(1.0, (life - age) / 0.7);
    add(${glsl(golden ? 0x12b886 : 0x1fc95a)}, on * in1 * (0.08 + 0.5 * smoothstep(0.45, 1.05, d + (n.r - 0.5) * 0.35)));
    float leaf = 9.0;
    for (int i = 0; i < 2; i++) {
      float q = fract(age * 0.62 + float(i) * 0.5);
      float r = (d - q * 0.86) * R;
      float a = on * sin(q * 3.1416) * smoothstep(0.1, 0.35, q);
      add(${glsl(0x8dffa6)}, a * (1.0 - smoothstep(0.0, 0.9, -r + n.g * 0.3)) * step(r, 0.0) * 0.4);
      float c = fract((ang + float(i) * 0.5 / leaf + q * 0.06) * leaf) - 0.5;
      vec2 b = vec2(c * 6.28318 * d * R / leaf, r + 0.1);
      float s = ${golden ? "length(b)" : "length(b * vec2(0.8, 1.6))"} - 0.13 * sin(q * 3.1416);
      add(${glsl(golden ? 0xffe9a8 : 0xe2ffb0)}, a * (1.0 - smoothstep(0.0, 0.05, s)));
    }
    // ${golden ? "Petals" : "Leaves"} drifting outward to the edge, each in its own time.
    float cnt = 13.0;
    float at = ang * cnt + 0.25 * sin(age * 1.3 * uCalm + d * 5.0);
    float id = mod(floor(at), cnt);
    float q = fract(age * 0.4 * (0.4 + 0.6 * uCalm) + id * 0.618);
    vec2 b = vec2((fract(at) - 0.5) * 6.28318 * d * R / cnt, (d - mix(0.62, 0.95, q)) * R);
    b.x += b.y * 0.5 * sin(id * 2.4);
    float s = length(b * ${golden ? "vec2(1.25, 0.9)" : "vec2(1.7, 0.75)"}) - 0.17;
    float leafy = on * sin(q * 3.1416);
    add(${glsl(golden ? 0xb8742c : 0x2f9a4a)}, leafy * (1.0 - smoothstep(0.04, 0.08, s)));
    add(${glsl(golden ? 0xffdf90 : 0xc8f58a)}, leafy * (1.0 - smoothstep(0.0, 0.04, s)));
  } else if (kind < 6.5) {
    float on = min(1.0, age / 0.15) * min(1.0, (life - age) / 0.45);
    float a = ang * 3.0 + log(d + 0.06) * 1.1 + age * 1.5 * uCalm;
    float s = texture2D(uN, vec2(a, d * 0.45 + age * 0.35 * uCalm)).g;
    float s2 = texture2D(uN, vec2(a * 2.0, d * 0.8 + 0.4)).r;
    float body = in1 * smoothstep(0.04, 0.3, d);
    float k = s * 0.7 + s2 * 0.3 + smoothstep(0.82, 0.97, d) * 0.22;
    add(vC * 0.62, on * body * smoothstep(0.52, 0.6, k) * 0.3);
    add(min(vC * 1.3 + 0.06, vec3(1.0)), on * body * smoothstep(0.63, 0.7, k) * 0.45);
  } else if (kind < 7.5) {
    float f = 1.0 - smoothstep(0.25, 1.0, t);
    float sh = 1.0 - smoothstep(0.0, 0.2, age);
    add(${glsl(0x2a2233)}, sh * 0.3 * (1.0 - smoothstep(0.5, 1.0, d)));
    float dash = smoothstep(0.42, 0.5, rn * 0.6 + texture2D(uN, vec2(ang * 9.0, seed)).r * 0.4);
    add(vC * 0.55, f * line((d - 0.93) * R, 0.09, 0.05) * dash * 0.7);
    add(${glsl(0xfff0d0)}, f * line((d - 0.945) * R, 0.035, 0.04) * dash);
  } else if (kind > 9.5) {
    float hot = smoothstep(0.2, 1.0, t) * (1.0 - smoothstep(0.2, 0.55 + 0.4 * t, d));
    add(${glsl(0x2a1420)}, (1.0 - smoothstep(0.35, 0.35 + 0.5 * t, d)) * (0.12 + 0.3 * t));
    add(${glsl(0xff5a1c)}, hot * (0.2 + 0.25 * t) * (0.7 + 0.6 * n.r));
    add(ember(0.45 + 0.5 * hot * t), (1.0 - smoothstep(0.03, 0.05 + 0.1 * hot, texture2D(uN, w * 0.21 + seed).b)) * hot * 1.3);
    add(${glsl(0xffb648)}, line((d - mix(1.85, 1.0, t)) * R, 0.05, px) * (0.35 + 0.6 * t));
    float beat = 0.5 + 0.5 * sin(age * (6.3 + 4.4 * t));
    add(vTeam.rgb, line((d - 0.965) * R, 0.045 + 0.02 * beat, px) * (0.7 + 0.3 * beat));
  } else {
    float front = 1.0 - pow(1.0 - min(age / 0.4, 1.0), 2.4);
    vec4 c = texture2D(uN, w * 0.24 + seed);
    float reach = 1.0 - smoothstep(0.2, 0.85, d + (n.g - 0.5) * 0.5);
    if (kind < 8.5) add(vC * 0.1, (1.0 - smoothstep(0.03, 0.05 + 0.13 * reach, c.b)) * step(0.05, reach) * 0.8 * end * step(d, front));
    float edge = (d - front) * R + (rn - 0.5) * 0.35;
    add(min(vC * 1.4 + 0.12, vec3(1.0)), (1.0 - smoothstep(0.0, 0.9, -edge)) * step(edge, 0.0) * (1.0 - front) * 0.9);
    add(${glsl(0xffe9b8)}, line(edge + 0.08, 0.05, 0.05) * smoothstep(0.0, 0.35, 1.0 - front));
  }
  if (vTeam.a * vB.y > 0.0) {
    float on = min(1.0, age / 0.08) * (1.0 - smoothstep(vB.y * 0.7, vB.y, age));
    // (Rage lies over a crowd for seconds and has a strong colour of its own: twice the line.)
    float half1 = kind > 3.5 && kind < 4.5 ? ${TEAM_LINE.toFixed(3)} : ${(TEAM_LINE / 2).toFixed(3)};
    float tl = line((d - 1.0) * R + half1, half1 - px * 0.5, px);
    add(vTeam.rgb, tl * on * vTeam.a);
  }
  if (acc.a < 0.004) discard;
  gl_FragColor = acc;
  #include <colorspace_fragment>
}`;

/** The marks' shaders (tests read them). */
export const MARK_VERT_FRAG = [MARK_VERT, MARK_FRAG(false)] as const;

// ---------------------------------------------------------------------------
// Pools of light
// ---------------------------------------------------------------------------

export const LIGHT_CAP = 12;
/** The most a pool of light may add, as a share of what is under it (keeps a pale floor under the bloom). */
export const LIGHT_MAX = 0.95;

const LIGHT_VERT = /* glsl */ `
uniform float uTime;
attribute vec4 a0;
attribute vec4 a1;
attribute vec4 a2;
varying vec2 vP;
varying vec3 vC;
void main() {
  float age = uTime - a0.x;
  if (age < 0.0 || age > a0.y) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float e = min(1.0, age / a0.z) * min(1.0, (a0.y - age) / a0.w);
  vP = position.xy;
  vC = a2.rgb * e * e;
  gl_Position = projectionMatrix * viewMatrix * vec4(a1.x + vP.x * a1.w, a1.y, a1.z + vP.y * a1.w, 1.0);
}`;

const LIGHT_FRAG = /* glsl */ `
varying vec2 vP;
varying vec3 vC;
void main() {
  float f = max(0.0, 1.0 - dot(vP, vP));
  gl_FragColor = vec4(vC * f * f, 1.0);
}`;

// ---------------------------------------------------------------------------
// Toon blast balls
// ---------------------------------------------------------------------------

export const BLAST_CAP = 72;
/** A ball is whole until this share of its life, and eaten away by that one: nothing stays hidden behind it. */
export const BLAST_EATEN = [0.15, 0.82] as const;

/** How much lighter dust is on its lit side (a pale dust stays under the bloom line: fx.test.ts). */
export const DUST_LIT = 1.18;

/** One rolling ball of fire, smoke or dust (seconds, world units). */
export interface BallSpec {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  drag: number;
  delay: number;
  life: number;
  size0: number;
  size1: number;
  /** 0 is plain smoke or dust; 1 is fire from its hot core down to smoke. */
  heat: number;
  /** The smoke (or dust) colour. */
  color: number;
  /** World units nudged toward the camera (keeps it off the ground or in front of a roof). */
  push: number;
}

export function clearBall(b: BallSpec): BallSpec {
  b.x = b.y = b.z = b.vx = b.vy = b.vz = b.delay = b.heat = 0;
  b.drag = 3;
  b.life = 0.5;
  b.size0 = 0.4;
  b.size1 = 1;
  b.color = 0x5b4a48;
  b.push = 0.6;
  return b;
}

const BLAST_VERT = /* glsl */ `
uniform float uTime;
attribute vec4 a0;
attribute vec4 a1;
attribute vec4 a2;
attribute vec4 a3;
varying vec2 vP;
varying vec4 vA;
varying vec4 vC;
void main() {
  float age = uTime - a0.x;
  if (age < 0.0 || age > a0.y) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float t = age / a0.y;
  float open = (1.0 - exp(-age * 15.0)) * (0.88 + 0.12 * t);
  vP = position.xy * 1.3;
  vA = vec4(t, age, a1.w, 0.0);
  vC = a3;
  float drag = floor(a2.w);
  float push = fract(a2.w) * 10.0;
  vec3 p = a1.xyz + a2.xyz * (1.0 - exp(-drag * age)) / drag;
  vec4 mv = viewMatrix * vec4(p, 1.0);
  mv.xy += vP * mix(a0.z, a0.w, open);
  mv.z += push;
  gl_Position = projectionMatrix * mv;
}`;

/*
 * vA: life share, age, seed; vC: smoke colour, heat. The ball's lumps come
 * from noise scrolling up and in, so it seems to roll; heat falls with age
 * and from the middle out, stepped into toon tones; from a third of its life
 * the noise eats it away from inside.
 */
const BLAST_FRAG = (golden: boolean): string => /* glsl */ `
uniform sampler2D uN;
varying vec2 vP;
varying vec4 vA;
varying vec4 vC;
void main() {
  float t = vA.x, seed = vA.z;
  float r = length(vP);
  vec2 q = vP * (0.2 - 0.05 * t) + seed;
  float a = texture2D(uN, q - vec2(0.0, vA.y * 0.16)).r;
  float b = texture2D(uN, q * 2.1 + vec2(0.31, -vA.y * 0.3)).g;
  float h = a * 0.6 + b * 0.4;
  float edge = 1.0 - r + (h - 0.62) * 0.75;
  float aa = fwidth(edge) + 0.01;
  float body = smoothstep(0.0, aa, edge);
  float eat = smoothstep(${BLAST_EATEN.map((v) => v.toFixed(2)).join(", ")}, t) * 1.05;
  // Fire is eaten from the middle out, so what stands in it shows; dust crumbles from its rim in.
  float hole = h * 0.75 + (vC.a > 0.0 ? r : 0.8 - r) * 0.35 + 0.04;
  body *= smoothstep(eat - 0.02, eat + aa * 0.5 + 0.02, hole);
  if (body < 0.01) discard;
  float up = vP.y * 0.5 - vP.x * 0.32 + (a - 0.5) * 0.9;
  vec3 smoke = vC.rgb * (up > 0.12 ? (vC.a > 0.0 ? 1.35 : ${DUST_LIT.toFixed(2)}) : up > -0.18 ? 1.0 : 0.66);
  float heat = vC.a > 0.0 ? vC.a * (1.3 - t * 2.1) + (h - 0.5) * 0.95 - r * 0.42 + edge * 0.12 : -1.0;
  float s = 0.03;
  vec3 c = smoke;
  c = mix(c, ${glsl(golden ? 0xc8501c : 0xcc4416)}, smoothstep(0.1, 0.1 + s, heat));
  c = mix(c, ${glsl(golden ? 0xf2681c : 0xf45a1a)}, smoothstep(0.26, 0.26 + s, heat));
  c = mix(c, ${glsl(golden ? 0xffa024 : 0xff8c1a)}, smoothstep(0.44, 0.44 + s, heat));
  c = mix(c, ${glsl(golden ? 0xffd45a : 0xffce48)}, smoothstep(0.64, 0.64 + s, heat));
  c = mix(c, ${glsl(0xffeba0)}, smoothstep(1.0, 1.0 + s, heat));
  float ink = 1.0 - smoothstep(0.05, 0.05 + aa, edge);
  vec3 rim = mix(smoke * (vC.a > 0.0 ? 0.42 : 0.8), ${glsl(0x7a2a10)}, step(0.2, heat));
  c = mix(c, rim, ink * 0.85);
  gl_FragColor = vec4(min(c, vec3(1.0)), body);
  #include <colorspace_fragment>
}`;

export class SpellStage {
  readonly marks: SpellLayer;
  readonly lights: SpellLayer;
  readonly blasts: SpellLayer;
  readonly noise: THREE.DataTexture;
  /** Slows the marks' own motion for players who asked for less of it. */
  readonly calm = { value: 1 };
  private seed = 0;

  constructor(readonly uTime: { value: number }, golden: boolean) {
    this.noise = noiseTexture();
    const uniforms = { uTime, uN: { value: this.noise }, uCalm: this.calm };
    const base = { uniforms, transparent: true, depthWrite: false };
    this.marks = new SpellLayer(
      MARK_CAP,
      4,
      new THREE.ShaderMaterial({
        ...base,
        vertexShader: MARK_VERT,
        fragmentShader: MARK_FRAG(golden),
        side: THREE.DoubleSide, // the guest's flipped camera sees the other winding
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -3,
      }),
      -1,
    );
    this.lights = new SpellLayer(
      LIGHT_CAP,
      3,
      new THREE.ShaderMaterial({
        ...base,
        vertexShader: LIGHT_VERT,
        fragmentShader: LIGHT_FRAG,
        side: THREE.DoubleSide,
        depthTest: false, // it lights the bodies standing in it too
        blending: THREE.CustomBlending,
        blendSrc: THREE.DstColorFactor,
        blendDst: THREE.OneFactor,
        blendSrcAlpha: THREE.ZeroFactor,
        blendDstAlpha: THREE.OneFactor,
      }),
      -3,
    );
    this.blasts = new SpellLayer(
      BLAST_CAP,
      4,
      new THREE.ShaderMaterial({ ...base, vertexShader: BLAST_VERT, fragmentShader: BLAST_FRAG(golden) }),
      4.6,
      true,
    );
    this.reset();
  }

  get meshes(): THREE.Mesh[] {
    return [this.lights.mesh, this.marks.mesh, this.blasts.mesh];
  }

  private nextSeed(): number {
    this.seed = (this.seed + 0.618) % 1;
    return this.seed;
  }

  /** A living ground mark of true radius `r` at world (wx, wz). */
  mark(kind: MarkKind, wx: number, wz: number, r: number, o: MarkOpts): void {
    // (Read when a mark is laid, not every frame: the preference may ask the browser.)
    this.calm.value = reducedMotion() ? CALM : 1;
    const L = this.marks;
    const i = L.slot(this.uTime.value, o.delay ?? 0, o.life, MARK[kind], o.teamLife ?? TEAM_LINE_LIFE);
    L.put(1, i, wx, wz, r, this.nextSeed());
    L.tint(2, i, o.team ?? 0, 1, o.team === undefined ? 0 : 0.95);
    L.tint(3, i, o.color ?? 0xffffff, 1, 0);
  }

  /**
   * A pool of light of radius `r` over world (wx, wy, wz): it comes up over
   * `rise` seconds and goes down over the last `fall` (default: its whole life).
   */
  light(wx: number, wy: number, wz: number, r: number, hex: number, k: number, life: number, delay = 0, rise = 0.03, fall = life): void {
    const L = this.lights;
    const i = L.slot(this.uTime.value, delay, life, rise, fall);
    L.put(1, i, wx, wy, wz, r);
    L.tint(2, i, hex, Math.min(LIGHT_MAX, k), 0);
  }

  /** One rolling toon ball. */
  ball(b: BallSpec): void {
    const L = this.blasts;
    const i = L.slot(this.uTime.value, b.delay, b.life, b.size0, b.size1);
    L.put(1, i, b.x, b.y, b.z, this.nextSeed());
    // Drag (a whole number) and the nudge (0..9.9) share one number.
    L.put(2, i, b.vx, b.vy, b.vz, Math.max(1, Math.round(b.drag)) + Math.min(0.99, Math.max(0, b.push / 10)));
    L.tint(3, i, b.color, 1, b.heat);
  }

  flush(now: number): void {
    this.lights.flush(now);
    this.marks.flush(now);
    this.blasts.flush(now);
  }

  reset(): void {
    for (const L of [this.lights, this.marks, this.blasts]) L.reset();
  }
}
