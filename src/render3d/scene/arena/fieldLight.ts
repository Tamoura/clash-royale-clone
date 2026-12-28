/**
 * The light on the ground (round 12): one small patch over three's toon
 * material for everything flat a battle stands on (the painted court, the
 * apron, the far ground), and the cloud shadows the river shares.
 *
 *  - Shade is cool and clear: where the sun's shadow falls the ground keeps
 *    its colour and leans blue, instead of turning grey.
 *  - Slow cloud shadows drift over the ground. They only take a share of the
 *    sun away, never touch troops or towers, and stop at the lowest quality
 *    level (uCloud.x = 0 skips their noise; no shader is rebuilt for it).
 *  - `mottle` paints plain ground (the apron, the fields around) in large
 *    soft patches, so it is not one flat colour; no texture, no extra draw.
 */
import * as THREE from "three";
import type { ArenaLook } from "../../arenaLooks";

/** How much of the sun a cloud takes at its middle, on the full levels. */
export const CLOUD_SHADE = 0.34;
/** Drift (world units a second), and with reduced motion. */
export const CLOUD_DRIFT = [0.42, 0.12] as const;
export const CLOUD_DRIFT_CALM = 0.3;

/** Shared by every ground material and the river: x strength, y and z the drift so far. */
export const CLOUD_UNIFORM = { value: new THREE.Vector3(CLOUD_SHADE, 0, 0) };

/** Where a crossing flock's three shadows lie (world xz; parked far out while none flies: life.ts). */
export const BIRD_UNIFORM = { value: [0, 1, 2].map(() => new THREE.Vector2(999, 999)) };

/** The value noise the ground, the clouds and the river share. */
export const NOISE_GLSL = /* glsl */ `
  float gHash(vec2 p) { p = fract(p * vec2(0.1031, 0.1173)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
  float gNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(gHash(i), gHash(i + vec2(1.0, 0.0)), f.x), mix(gHash(i + vec2(0.0, 1.0)), gHash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
`;
/** cloudAt(world xz): 0 in the open .. uCloud.x under a cloud's middle (after NOISE_GLSL). */
export const CLOUD_GLSL = /* glsl */ `
  uniform vec3 uCloud;
  float cloudAt(vec2 p) {
    if (uCloud.x <= 0.0) return 0.0;
    p -= uCloud.yz;
    return uCloud.x * smoothstep(0.5, 0.74, gNoise(p * 0.12) * 0.74 + gNoise(p * 0.37 + 7.0) * 0.26);
  }
`;

/**
 * Move the clouds (seconds of the arena's clock); `on` false clears the sky
 * (the lowest level). `day` 1 .. 0: under the moon they barely shade.
 */
export function driftClouds(time: number, on: boolean, reduced: boolean, day = 1): void {
  const k = reduced ? CLOUD_DRIFT_CALM : 1;
  // Folded far out, so the noise never loses its precision in a long session.
  CLOUD_UNIFORM.value.set(on ? CLOUD_SHADE * (0.25 + 0.75 * day) : 0, (time * CLOUD_DRIFT[0] * k) % 4096, (time * CLOUD_DRIFT[1] * k) % 4096);
}

/** Where three multiplies the sun (the one directional light with a shadow) by its shadow. */
const SUN_CALL = /directLight\.color \*= (\( directLight\.visible && receiveShadow \) \? getShadow\( directionalShadowMap[^;]*);/;

/** The light a glowing band (molten glass, the marble run's rails) lays on the ground beside it. */
export function bandGlow(look: ArenaLook): THREE.Color | null {
  if (look.band.kind === "lava") return new THREE.Color(look.band.fill).multiplyScalar(look.islamic ? 0.14 : 0.36); // the copper court is warm already
  if (look.band.kind === "neon") return new THREE.Color(look.band.glint).multiplyScalar(0.12);
  return null;
}

/**
 * Patch `mat` (a toon material) into sunlit ground; `mottle` 0 for painted
 * ground, else how strong its patches are; `glow` from a glowing band.
 */
export function groundLight<T extends THREE.MeshToonMaterial>(mat: T, mottle = 0, glow: THREE.Color | null = null): T {
  const before = mat.onBeforeCompile;
  mat.onBeforeCompile = (shader, renderer) => {
    before.call(mat, shader, renderer);
    shader.uniforms.uCloud = CLOUD_UNIFORM;
    shader.uniforms.uBirds = BIRD_UNIFORM;
    if (glow) shader.uniforms.uBandGlow = { value: glow };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vGround;")
      .replace("#include <fog_vertex>", "#include <fog_vertex>\nvGround = (modelMatrix * vec4(transformed, 1.0)).xz;");
    // The sun is the one light with a shadow: remember how much of it lands.
    const lights = THREE.ShaderChunk.lights_fragment_begin.replace(
      SUN_CALL,
      `gSun = $1;
      gSun = min(gSun, 1.0 - cloudAt(vGround));
      for (int b = 0; b < 3; b++) gSun = min(gSun, 0.5 + 0.5 * smoothstep(0.24, 0.56, length((vGround - uBirds[b]) * vec2(1.5, 0.6))));
      directLight.color *= gSun;`,
    );
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying vec2 vGround;\nfloat gSun = 1.0;\nuniform vec2 uBirds[3];${glow ? "\nuniform vec3 uBandGlow;" : ""}\n${NOISE_GLSL}${CLOUD_GLSL}`)
      .replace("#include <lights_fragment_begin>", lights)
      .replace(
        "#include <opaque_fragment>",
        `outgoingLight *= mix(vec3(1.0), vec3(0.9, 1.0, 1.18), 1.0 - gSun);
        ${glow ? "outgoingLight += diffuseColor.rgb * uBandGlow * (exp(-vGround.y * vGround.y * 0.14) + 0.06);" : ""}
        ${mottle > 0 ? `float gm = gNoise(vGround * 0.19) * 0.6 + gNoise(vGround * 0.57 + 3.0) * 0.28 + gNoise(vGround * 2.3) * 0.12;
        outgoingLight *= mix(vec3(${(1 - mottle * 0.62).toFixed(3)}, ${(1 - mottle * 0.5).toFixed(3)}, ${(1 - mottle * 0.3).toFixed(3)}), vec3(${(1 + mottle * 0.5).toFixed(3)}, ${(1 + mottle * 0.42).toFixed(3)}, ${(1 + mottle * 0.2).toFixed(3)}), smoothstep(0.3, 0.68, gm));` : ""}
        #include <opaque_fragment>`,
      );
  };
  mat.customProgramCacheKey = () => `ground${mottle}${glow ? "g" : ""}`;
  return mat;
}
