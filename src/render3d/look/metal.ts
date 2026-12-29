/**
 * Metal that shines: helmets, armour, shields and blades reflect a small
 * drawn sky in their own colour: a dark skyline, a bright sky and one bank of
 * cloud up and to the left, sliding over them as the figure turns. Smooth
 * shapes only, so a helmet is clean at phone size; no texture, no cube
 * camera, nothing that moves by itself. It ends under the bloom line, before
 * the cast's own roll-off (look/material.ts).
 *
 * Who gets it: `metal` in quality.ts, the top three levels. The lowest two
 * compile the old shaders, to the letter.
 */
import * as THREE from "three";
import { currentQuality } from "../quality";

/** 1 on, 0 off (a battle that stepped down to L3 or L4 keeps its shaders and pays for one multiply). */
export const METAL_ON = { value: 1 };

/** Whether the shaders carry the shine (null: none has been built yet). See metalShaders. */
let shines: boolean | null = null;

/**
 * Whether a material compiles the shine. The first one to ask settles it by
 * the level in force, and after that only a battle's start turns it on
 * (startMetal), so a change of level never has a second set of shaders built
 * in the middle of a fight: a step down switches the shine off by a uniform
 * (syncMetal), and after a step up (Auto's one try, from L3 to L2) the
 * troops stay plain until the next battle.
 */
export function metalShaders(): boolean {
  return (shines ??= currentQuality().metal);
}

/** A battle starts (Battle3D.reset, when every troop and tower is built anew): metal shines from here on if this level has it. It never goes back while the page is open. */
export function startMetal(): void {
  shines ||= currentQuality().metal;
}

/** For tests: forget what was built. */
export function resetMetalShaders(): void {
  shines = null;
}

/** Follow the live quality level (every frame, by syncRim). */
export function syncMetal(on: boolean): void {
  METAL_ON.value = on ? 1 : 0;
}

const C = new THREE.Color();
const HSL = { h: 0, s: 0, l: 0 };

/** Whether a colour is a troop's steel or brass, which shine; cloth, skin, hair, bone and leather do not. */
export function isMetal(hex: number): boolean {
  C.set(hex).getHSL(HSL, THREE.SRGBColorSpace);
  const deg = HSL.h * 360;
  if (deg >= 190 && deg <= 250) return HSL.s >= 0.04 && HSL.s <= 0.36 && HSL.l >= 0.34 && HSL.l <= 0.88;
  return deg >= 36 && deg <= 48 && HSL.s > 0.45 && HSL.l >= 0.38 && HSL.l <= 0.645;
}

/**
 * GLSL (vertex): the metal of a baked creature or building, read off its
 * linear vertex colour `c`: bright blue-grey steel, or brass. Grey hide and
 * stone are darker, cream and bone are not blue.
 */
export const COLOR_METAL = /* glsl */ `((color.b > color.r * 1.04 && color.b < color.r * 1.7 && color.g > 0.4 && color.g < 0.85) || (color.r > 0.5 && color.g > color.r * 0.42 && color.g < color.r * 0.72 && color.b < color.r * 0.3) ? 1.0 : 0.0)`;

type Shader = { vertexShader: string; fragmentShader: string; uniforms: Record<string, { value: unknown }> };

/** Teach a toon shader (in onBeforeCompile) to shine where `metal` (a vertex expression, 0..1) says so. */
export function installMetal(sh: Shader, metal = "metal"): void {
  if (!metalShaders()) return;
  sh.uniforms.uMetalOn = METAL_ON;
  sh.vertexShader = sh.vertexShader
    .replace("#include <common>", `#include <common>\n${metal === "metal" ? "attribute float metal;\n" : ""}uniform float uMetalOn;\nvarying float vMetal;`)
    .replace("#include <begin_vertex>", `#include <begin_vertex>\nvMetal = uMetalOn * ${metal};`);
  sh.fragmentShader = sh.fragmentShader
    .replace("#include <common>", "#include <common>\nvarying float vMetal;")
    .replace(
      "#include <dithering_fragment>",
      /* glsl */ `if (vMetal > 0.01) {
  vec3 sr = reflect(-geometryViewDir, normal);
  float up = dot(sr, viewMatrix[1].xyz);
  float at = dot(sr, vec3(-0.5, 0.62, 0.6));
  gl_FragColor.rgb *= mix(1.0, 0.6 + 0.12 * smoothstep(-0.9, -0.5, -up) + 0.38 * smoothstep(-0.3, 0.1, up) + 0.24 * smoothstep(0.35, 0.5, at) + 0.4 * smoothstep(0.8, 0.9, at), vMetal);
}
#include <dithering_fragment>`,
    );
}
