/**
 * A floor emblem printed into the floor instead of lying on it (round 12
 * review: flat one-colour shapes over the painted floors read as stickers).
 *
 * The emblem's shapes stay geometry (they turn upright for the online guest),
 * but they are blended as `floor * tone / floor colour`: every crack, joint,
 * ripple, blade and shadow of the floor shows through, and a little of the
 * paint has worn off in patches. One draw, no texture.
 */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { NOISE_GLSL } from "./fieldLight";
import { MIRROR_UNIFORMS, UNDER_WATER_GLSL } from "./mirror";

/** How much of the print is left where it is not worn. */
export const PRINT_STRENGTH = 0.85;

const VERT = /* glsl */ `
varying vec2 vG;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vG = w.xz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

// The blend doubles (2 * source * floor), so a half leaves the floor as it is.
const FRAG = /* glsl */ `
uniform vec3 uTone;
varying vec2 vG;
${NOISE_GLSL}${UNDER_WATER_GLSL}
void main() {
  float worn = smoothstep(0.16, 0.42, gNoise(vG * 1.7 + 5.0) * 0.55 + gNoise(vG * 5.3) * 0.45);
  worn *= 1.0 - 0.8 * underWater(vG);
  gl_FragColor = vec4(mix(vec3(1.0), uTone, worn * ${PRINT_STRENGTH.toFixed(2)}) * 0.5, 1.0);
}`;

/**
 * `parts` (flat shapes at their places) as one print of `tone` on a floor of
 * colour `floor`. Where two shapes overlap the tone counts twice, so a detail
 * drawn over a body stands off it.
 */
export function floorPrint(parts: readonly THREE.Mesh[], tone: THREE.Color, floor: THREE.Color): THREE.Mesh {
  const geos = parts.map((m) => {
    m.updateMatrix();
    const src = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", (src.getAttribute("position").clone() as THREE.BufferAttribute).applyMatrix4(m.matrix));
    return g;
  });
  const ratio = (a: number, b: number): number => Math.min(2, a / Math.max(1e-3, b));
  const mesh = new THREE.Mesh(
    mergeGeometries(geos)!,
    new THREE.ShaderMaterial({
      uniforms: { uTone: { value: new THREE.Color(ratio(tone.r, floor.r), ratio(tone.g, floor.g), ratio(tone.b, floor.b)) }, tPuddle: MIRROR_UNIFORMS.tPuddle, uWet: MIRROR_UNIFORMS.uWet },
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.CustomBlending,
      blendSrc: THREE.DstColorFactor,
      blendDst: THREE.SrcColorFactor,
      blendSrcAlpha: THREE.ZeroFactor,
      blendDstAlpha: THREE.OneFactor,
    }),
  );
  mesh.name = "floor-print";
  mesh.renderOrder = -4; // under every spell mark, shadow disc and light
  mesh.userData.noBatch = true;
  for (const m of parts) {
    m.geometry.dispose();
    (m.material as THREE.Material).dispose();
  }
  return mesh;
}
