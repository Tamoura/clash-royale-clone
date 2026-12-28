/**
 * The Tornado: a real funnel. Two nested shells of wind, cut into toon streaks
 * from the stage's noise and turning against each other, narrow at the foot
 * (so the troops it holds stay in view) and wide at the top, with scraps
 * drawn in from the edge and carried up round it.
 *
 * One merged shape, two casts at most, one draw for both.
 */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { makeRng } from "../../particles";
import { SpellLayer, glsl } from "./spellStage";

/** Seconds the funnel stands. */
export const WHIRL_LIFE = 1.3;
/** Its height, and its top radius as a share of the spell's (world units = tiles). */
export const WHIRL_TALL = 4.6;
const WHIRL_WIDE = 0.52;
/** The share of its height that must stay clear (a troop's own height and a bit), and how solid a streak may be there. */
export const WHIRL_CLEAR = 0.5;
export const WHIRL_VEIL = 0.3;
const SCRAPS = 14;

function whirlShape(geo: THREE.InstancedBufferGeometry): void {
  const rnd = makeRng(88);
  // The same four numbers on every vertex of a part.
  const tag = (g: THREE.BufferGeometry, ...k: number[]): THREE.BufferGeometry => {
    const n = g.getAttribute("position").count;
    g.setAttribute("aK", new THREE.BufferAttribute(Float32Array.from({ length: n * 4 }, (_, i) => k[i % 4]), 4));
    return g;
  };
  // Two shells (a tube each: the shader reads its uv, the turn and the height), then little tumbling pebbles.
  const parts = [0, 1].map((shell) => tag(new THREE.CylinderGeometry(1, 1, 1, 22, 9, true).toNonIndexed(), shell, 0, 0, 0));
  for (let k = 0; k < SCRAPS; k++) parts.push(tag(new THREE.TetrahedronGeometry(0.12 + rnd() * 0.1), 2 + (k / SCRAPS) * 0.99, rnd(), 0, 0));
  geo.copy(mergeGeometries(parts)! as THREE.InstancedBufferGeometry);
}

/*
 * It holds living troops for more than a second, so down where bodies stand
 * (WHIRL_CLEAR of its height) both sides are thin streaks; only over their heads
 * is it solid, with a strong rim. The side toward the camera (vT.z) is thinner
 * still, and the shells lie further back the higher they go.
 * aK.x: 0 and 1 the inner and outer shell (uv is the turn and the height), 2 and
 * up a scrap (its turn in the fraction), aK.y a number of its own. a1: place, radius.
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
    float h = uv.y;
    float a = uv.x * 6.28318;
    float rad = R * ${WHIRL_WIDE.toFixed(2)} * mix(0.13, 1.0, pow(h, 1.5)) * (0.62 + 0.38 * aK.x) * (0.5 + 0.5 * up);
    vec2 c = vec2(sin(h * 2.6 - age * 4.0 * uCalm), cos(h * 2.2 - age * 3.4 * uCalm)) * 0.2 * h;
    p = vec3(c.x + cos(a) * rad, h * ${WHIRL_TALL.toFixed(1)} * up, c.y + sin(a) * rad);
    vK = vec4(uv.x, h, aK.x, 0.0);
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
    vK = vec4(aK.y, 0.5 + 0.5 * normal.y, 2.0, 0.0);
  }
  vec4 mv = viewMatrix * vec4(p.x + a1.x, p.y, p.z + a1.y, 1.0);
  if (aK.x < 1.5) mv.z -= 1.3 * uv.y;
  gl_Position = projectionMatrix * mv;
}`;

/** The funnel's look (tests read it). */
export const WHIRL_FRAG = (golden: boolean): string => /* glsl */ `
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
    // high: over the heads; lip: the rim, torn like the rest (a whole one, thin toward us, would be a crescent).
    float high = smoothstep(${WHIRL_CLEAR.toFixed(2)}, 0.72, vK.y);
    float lip = smoothstep(0.84, 0.9, vK.y) * vK.z * smoothstep(0.44, 0.6, texture2D(uN, vec2(vK.x * 3.0 + vT.x * 0.9 * uCalm, 0.31)).r);
    float cut = mix(0.56, 0.4, high) + gone + 0.08 * vT.z - 0.12 * lip + 0.1 * smoothstep(0.84, 0.95, vK.y);
    float a = smoothstep(cut, cut + 0.03, s);
    if (a < 0.02) discard;
    float tone = texture2D(uN, q * vec2(2.0, 1.5) + 0.2).r + (s - cut) * 0.5;
    // Over a pale floor (snow, ice, marble) its shade is a clear blue, or it would melt into it.
    float pale = smoothstep(0.42, 0.62, dot(vC, vec3(0.2126, 0.7152, 0.0722)));
    vec3 c = mix(mix(vC * ${glsl(golden ? 0xa8907a : 0x8c9ab8)}, ${glsl(0x5f93cc)}, pale), vC, smoothstep(0.42, 0.46 + 0.14 * pale, tone));
    c = mix(c, min(vC * 1.22 + 0.03, vec3(0.9)), max(smoothstep(0.62, 0.66, tone), lip * 0.8));
    // A fine line of ink along each streak, up where it is solid.
    float ink = (1.0 - smoothstep(cut + 0.035, cut + 0.05, s)) * high;
    c = mix(c, vC * ${glsl(golden ? 0x6a4a34 : 0x4a5478)}, ink * 0.85);
    gl_FragColor = vec4(c, a * mix(mix(${WHIRL_VEIL.toFixed(2)}, 0.86, high), mix(${(WHIRL_VEIL * 0.7).toFixed(2)}, 0.5, high), vT.z) * smoothstep(0.0, 0.1, vK.y));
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
      fragmentShader: WHIRL_FRAG(golden),
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
    4.4,
    false,
    whirlShape,
  );
}
