/**
 * The see-through window (S05, scene/views/seeThrough.ts decides where): a
 * material that carries it drops a Bayer-ordered share of its pixels inside
 * up to SEE_SLOTS screen capsules, each the shape of one of your troops
 * standing behind it, and only where the surface is nearer the camera than
 * that troop. The troop, drawn as usual, then shows through in its own
 * colours. Discarded pixels write no depth, so the order of draws does not
 * matter, and every layer of the tower (front wall, inner faces, crew) drops
 * the same pixels: one clean pattern, no extra draw.
 *
 * With no troop to show (uSeeN 0, every material but your own towers' and
 * their crews') the shader returns at once.
 */
import * as THREE from "three";

/** Troops one material can show through it at once. */
export const SEE_SLOTS = 4;

/** One material's windows: A = foot.xy, head.xy (CSS px from the canvas centre); B = radius px, view z, strength 0..1, the radius up to which the window is fully open. */
export interface SeeUniforms {
  uSeeA: { value: THREE.Vector4[] };
  uSeeB: { value: THREE.Vector4[] };
  uSeeN: { value: number };
}

/** The canvas half-size in CSS px (shared by every material, set each frame). */
export const SEE_SHARED = { uSeeHalf: { value: new THREE.Vector2(195, 422) } };

export function makeSeeUniforms(): SeeUniforms {
  const slots = (): THREE.Vector4[] => Array.from({ length: SEE_SLOTS }, () => new THREE.Vector4());
  return { uSeeA: { value: slots() }, uSeeB: { value: slots() }, uSeeN: { value: 0 } };
}

/** Where a material keeps its windows (material.userData). */
export const SEE_KEY = "see";

/** A material's see-through windows, if it carries them (the cast's do). */
export function materialSee(mat: THREE.Material | THREE.Material[] | null | undefined): SeeUniforms | null {
  if (!mat || Array.isArray(mat)) return null;
  return (mat.userData[SEE_KEY] as SeeUniforms | undefined) ?? null;
}

/** Clear a material's windows (a fallen tower, a battle reset). */
export function clearSee(u: SeeUniforms): void {
  u.uSeeN.value = 0;
}

const VERT_PARS = /* glsl */ `
varying vec3 vSeeP;`;

/** After the last change to gl_Position: the vertex's NDC and its view-space depth. */
const VERT_MAIN = /* glsl */ `
vSeeP = vec3(gl_Position.xy / gl_Position.w, mvPosition.z);`;

// (seeCut answers in quarters: each has one even weave of its own, where every step between them is a scatter of specks.)
const FRAG_PARS = /* glsl */ `
#define SEE_SLOTS ${SEE_SLOTS}
uniform vec4 uSeeA[SEE_SLOTS];
uniform vec4 uSeeB[SEE_SLOTS];
uniform int uSeeN;
uniform vec2 uSeeHalf;
varying vec3 vSeeP;
float seeM2(vec2 q) { return 2.0 * abs(q.x - q.y) + q.y; }
// The 4x4 ordered-dither threshold of this device pixel, in (0, 1).
float seeBayer(vec2 fc) {
  vec2 p = mod(floor(fc), 4.0);
  return (4.0 * seeM2(mod(p, 2.0)) + seeM2(floor(p * 0.5)) + 0.5) / 16.0;
}
// How much of this pixel to drop: the strongest window it falls in.
float seeCut() {
  if (uSeeN == 0) return 0.0;
  vec2 p = vSeeP.xy * uSeeHalf;
  float f = 0.0;
  for (int i = 0; i < SEE_SLOTS; i++) {
    if (i >= uSeeN) break;
    vec4 a = uSeeA[i];
    vec4 b = uSeeB[i];
    if (vSeeP.z < b.y) continue; // this part is behind the troop: it hides nothing
    vec2 ab = a.zw - a.xy;
    float t = clamp(dot(p - a.xy, ab) / max(dot(ab, ab), 1e-3), 0.0, 1.0);
    float d = length(p - a.xy - ab * t);
    f = max(f, b.z * (1.0 - smoothstep(b.w, b.x, d)));
  }
  return floor(f * 4.0 + 0.5) * 0.25;
}`;

/**
 * The drop itself. Ink hulls drop too: a hull is a whole offset surface
 * pushed behind the body, so keeping it would fill the window with ink.
 */
const FRAG_MAIN = /* glsl */ `
if (seeCut() > seeBayer(gl_FragCoord.xy)) discard;`;
/** The same, with the ink (0..1 in the GLSL float `ink`) gone almost whole: dark specks over a troop are what hid it. */
const fragInk = (ink: string): string => /* glsl */ `
if (seeCut() > seeBayer(gl_FragCoord.xy) * (1.0 - 0.9 * ${ink})) discard;`;

/**
 * Teach a three.js shader (in onBeforeCompile) the see-through window, with
 * this material's own windows `u`. The vertex part goes after the vertex
 * shader's last chunk (`fog_vertex`), so any earlier change to gl_Position
 * (an ink hull's push) is the one it reads. `ink`: a float varying that is 1
 * on the material's ink.
 */
export function installSee(shader: { vertexShader: string; fragmentShader: string; uniforms: Record<string, { value: unknown }> }, u: SeeUniforms, ink?: string): void {
  Object.assign(shader.uniforms, SEE_SHARED, u);
  shader.vertexShader = shader.vertexShader
    .replace("#include <common>", `#include <common>${VERT_PARS}`)
    .replace("#include <fog_vertex>", `#include <fog_vertex>${VERT_MAIN}`);
  shader.fragmentShader = shader.fragmentShader
    .replace("#include <common>", `#include <common>${FRAG_PARS}`)
    .replace("#include <clipping_planes_fragment>", `#include <clipping_planes_fragment>${ink ? fragInk(ink) : FRAG_MAIN}`);
}

/** The same 4x4 threshold on the CPU (tests): pixel (x, y) → (0, 1). */
export function seeBayer(x: number, y: number): number {
  const m2 = (a: number, b: number): number => 2 * Math.abs(a - b) + b;
  const px = ((Math.floor(x) % 4) + 4) % 4;
  const py = ((Math.floor(y) % 4) + 4) % 4;
  return (4 * m2(px % 2, py % 2) + m2(Math.floor(px / 2), Math.floor(py / 2)) + 0.5) / 16;
}
