/**
 * The Tornado: a real funnel. Two nested shells of wind, cut into toon streaks
 * from the stage's noise and turning against each other, narrow at the foot
 * (so the troops it holds stay in view) and wide at the top, with scraps
 * drawn in from the edge and carried up round it.
 *
 * One merged shape, two casts at most, one draw for both.
 */
import * as THREE from "three";
import { makeRng } from "../../particles";
import { SpellLayer, glsl } from "./spellStage";

/** Seconds the funnel stands. */
export const WHIRL_LIFE = 1.3;
/** Its height, and its top radius as a share of the spell's (world units = tiles). */
export const WHIRL_TALL = 4.6;
const WHIRL_WIDE = 0.52;
const SCRAPS = 14;

function whirlShape(geo: THREE.InstancedBufferGeometry): void {
  const pos: number[] = [];
  const kind: number[] = [];
  const put = (x: number, y: number, z: number, a: number, b: number, c: number, d: number): void => {
    pos.push(x, y, z);
    kind.push(a, b, c, d);
  };
  const ROWS = 9;
  const SIDES = 22;
  for (const shell of [0, 1]) {
    for (let j = 0; j < ROWS; j++) {
      for (let i = 0; i < SIDES; i++) {
        const [u0, u1, h0, h1] = [i / SIDES, (i + 1) / SIDES, j / ROWS, (j + 1) / ROWS];
        for (const [u, h] of [[u0, h0], [u1, h0], [u1, h1], [u0, h0], [u1, h1], [u0, h1]]) put(u, h, 0, shell, 0, 0, 0);
      }
    }
  }
  // Scraps: little tumbling chips (a four-sided pebble each), shaded per face.
  const rnd = makeRng(88);
  const P = [[0, 1, 0], [0.9, -0.4, 0.3], [-0.7, -0.4, 0.6], [0, -0.5, -0.9]];
  for (let k = 0; k < SCRAPS; k++) {
    const turn = rnd();
    const s = 0.12 + rnd() * 0.1;
    [[0, 1, 2], [0, 2, 3], [0, 3, 1], [1, 3, 2]].forEach((f, face) => {
      for (const v of f) put(P[v][0] * s, P[v][1] * s * 0.8, P[v][2] * s, 2 + k / SCRAPS / 1.01, turn, face / 4, s);
    });
  }
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("aK", new THREE.Float32BufferAttribute(kind, 4));
}

/*
 * The side toward the camera is thin and see-through (vT.z), the far side solid:
 * a troop in the eye stands in front of the funnel, never behind it.
 * aK.x: 0 and 1 the inner and outer shell (position is the turn and the height,
 * both 0..1), 2 and up a scrap (its turn in the fraction). a1: place, radius.
 */
const VERT = /* glsl */ `
uniform float uTime;
uniform float uCalm;
attribute vec4 a0;
attribute vec4 a1;
attribute vec4 a2;
attribute vec4 aK;
varying vec4 vK;
varying vec3 vC;
varying vec3 vT;
void main() {
  float age = uTime - a0.x;
  if (age < 0.0 || age > a0.y) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float R = a1.z;
  float up = 1.0 - pow(1.0 - min(age / 0.22, 1.0), 3.0);
  vT = vec3(age, a0.y - age, 0.0);
  vC = a2.rgb;
  vec3 p;
  if (aK.x < 1.5) {
    float h = position.y;
    float a = position.x * 6.28318;
    float rad = R * ${WHIRL_WIDE.toFixed(2)} * mix(0.13, 1.0, pow(h, 1.5)) * (0.62 + 0.38 * aK.x) * (0.5 + 0.5 * up);
    vec2 c = vec2(sin(h * 2.6 - age * 4.0 * uCalm), cos(h * 2.2 - age * 3.4 * uCalm)) * 0.2 * h;
    p = vec3(c.x + cos(a) * rad, h * ${WHIRL_TALL.toFixed(1)} * up, c.y + sin(a) * rad);
    vK = vec4(position.x, h, aK.x, 0.0);
    vT.z = smoothstep(-0.35, 0.45, sin(a) * sign(cameraPosition.z));
  } else {
    float k = fract(aK.x);
    float f = clamp((age - aK.y * 0.35) / 0.8, 0.0, 1.0);
    float a = k * 6.28318 - f * (5.0 + 4.0 * aK.y) * (0.4 + 0.6 * uCalm);
    float rad = R * mix(0.95, 0.2, 1.0 - (1.0 - f) * (1.0 - f));
    float s = sin(f * 3.1416);
    float q = age * 9.0 * uCalm + k * 20.0;
    vec3 v = position * smoothstep(0.0, 0.25, s);
    v.xy = mat2(cos(q), sin(q), -sin(q), cos(q)) * v.xy;
    p = vec3(cos(a) * rad, 0.2 + f * f * 2.6, sin(a) * rad) + v;
    vK = vec4(aK.y, aK.z, 2.0, 0.0);
  }
  vec4 mv = viewMatrix * vec4(p.x + a1.x, p.y, p.z + a1.y, 1.0);
  if (aK.x < 1.5) mv.z -= 1.3 * position.y; // the higher, the further back: heads show in front of it
  gl_Position = projectionMatrix * mv;
}`;

const FRAG = (golden: boolean): string => /* glsl */ `
uniform sampler2D uN;
uniform float uCalm;
varying vec4 vK;
varying vec3 vC;
varying vec3 vT;
void main() {
  if (vK.z > 1.5) {
    vec3 c = vK.x < 0.5 ? vC * 0.5 : vK.x < 0.8 ? ${glsl(golden ? 0xc9a24e : 0x7aa04a)} : ${glsl(0x8a5a34)};
    gl_FragColor = vec4(c * (0.65 + 0.6 * vK.y), 1.0);
  } else {
    float dir = vK.z > 0.5 ? 1.0 : 1.5;
    vec2 q = vec2(vK.x + vK.y * 0.5 + vT.x * dir * 1.15 * uCalm, vK.y * 1.7 - vT.x * 0.35 + vK.z * 0.37);
    float s = texture2D(uN, q).g * 0.7 + texture2D(uN, q * vec2(2.0, 2.3)).r * 0.3;
    float gone = smoothstep(0.4, 0.0, vT.y) * 0.5 + smoothstep(0.12, 0.0, vT.x) * 0.3;
    float cut = mix(0.52, 0.38, smoothstep(0.1, 0.6, vK.y)) + gone + 0.1 * vT.z + 0.3 * smoothstep(0.8, 1.0, vK.y);
    float a = smoothstep(cut, cut + 0.03, s);
    if (a < 0.02) discard;
    float tone = texture2D(uN, q * vec2(2.0, 1.5) + 0.2).r + (s - cut) * 0.5;
    vec3 c = mix(vC * ${glsl(golden ? 0xa8907a : 0x8c9ab8)}, vC, smoothstep(0.42, 0.46, tone));
    c = mix(c, min(vC * 1.3 + 0.08, vec3(0.95)), smoothstep(0.62, 0.66, tone));
    gl_FragColor = vec4(c, a * mix(0.92, 0.46, vT.z) * smoothstep(0.0, 0.1, vK.y));
  }
  #include <colorspace_fragment>
}`;

export function whirlLayer(uTime: { value: number }, uN: { value: THREE.Texture }, uCalm: { value: number }, golden: boolean): SpellLayer {
  return new SpellLayer(
    2,
    3,
    new THREE.ShaderMaterial({
      uniforms: { uTime, uN, uCalm },
      vertexShader: VERT,
      fragmentShader: FRAG(golden),
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
    4.4,
    false,
    whirlShape,
  );
}
