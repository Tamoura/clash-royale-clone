/**
 * Light you can see in the air (round 13): low sun falling between the trees,
 * the workshops and the palms of a few day arenas, and moonlight over the
 * roofs of the night streets. One draw for all of them: a quad per shaft that
 * turns about its own axis toward the camera (whose angle never changes, so a
 * flat card is enough), added to the picture.
 *
 * Never over the court: the fight there stays clear. Each pixel knows which
 * spot on the ground it lies over, and offCourt() leaves nothing on the
 * court, its kerb included; what is left stands over the street, the stands
 * and the band behind the far King.
 */
import * as THREE from "three";
import { ARENA_HEIGHT, ARENA_WIDTH } from "../../../game/arena";
import type { ArenaLook } from "../../arenaLooks";
import { duskRamp, lampsFrom } from "./lamplight";

/** The strongest a shaft adds at its brightest (linear light; bloom starts at 0.92). */
export const BEAM_MAX = 0.2;

/** Shafts from the sky: where they land (host view: x, z, half width). */
interface Shafts {
  /** Sunbeams fade as the evening comes; moonbeams come with it. */
  light: "sun" | "moon";
  color: number;
  feet: readonly (readonly [x: number, z: number, width: number])[];
}
/** From the viewer's upper left, and steep, so that one on the right does not cross the court on its way down. */
const LEAN = [-6, 14, -2] as const;

const SIDE_FEET = [[-13.6, -10, 0.5], [-12.6, -10.4, 0.28], [-14.6, 4.5, 0.55], [-13.2, 5, 0.3], [17, -8, 0.5], [18.2, -7.4, 0.3], [17.4, 3, 0.5]] as const;
const FAR_FEET = [[-3.4, -18.8, 0.34], [-2.5, -19, 0.2], [4.6, -18.8, 0.34], [5.5, -19, 0.2], ...SIDE_FEET] as const;

/** The looks with shafts of their own. */
export const SHAFTS: Readonly<Record<string, Shafts>> = {
  jungle: { light: "sun", color: 0xfff0a8, feet: SIDE_FEET },
  workshop: { light: "sun", color: 0xffd890, feet: SIDE_FEET },
  oasis: { light: "sun", color: 0xfff0b8, feet: SIDE_FEET },
  artisans: { light: "sun", color: 0xffdc98, feet: SIDE_FEET },
  mystic: { light: "sun", color: 0xffd0a8, feet: SIDE_FEET },
  souk: { light: "moon", color: 0x86a8ff, feet: FAR_FEET },
  medina: { light: "moon", color: 0x8ca4ff, feet: FAR_FEET },
  neon: { light: "moon", color: 0x8ca4ff, feet: FAR_FEET },
};

/** GLSL: 0 over the court out to `from` past its edge (less than 0: inside it), 1 from `soft` further out. Either end's view. */
export const offCourtGlsl = (from: number, soft: number): string => /* glsl */ `
  float offCourt(vec2 g) {
    vec2 d = (abs(g) - vec2(${(ARENA_WIDTH / 2 + from).toFixed(2)}, ${(ARENA_HEIGHT / 2 + from).toFixed(2)})) / ${soft.toFixed(2)};
    return clamp(max(d.x, d.y), 0.0, 1.0);
  }
`;

const VERT = /* glsl */ `
  attribute vec3 aFoot;
  uniform vec3 uSight;    // the camera's forward
  varying vec2 vB;
  varying vec3 vAt;       // the ground under the pixel (x, z), and the pixel's height
  void main() {
    vB = position.xy;
    // A guest looks from the other end: the feet follow his far end, and the light still comes from his upper left.
    vec3 turn = uSight.z < 0.0 ? vec3(1.0) : vec3(-1.0, 1.0, -1.0);
    vec3 lean = vec3(${LEAN.map((v) => v.toFixed(1)).join(", ")}) * turn;
    vec3 p = vec3(aFoot.x, 0.0, aFoot.y) * turn + lean * (1.0 - position.y) + normalize(cross(lean, uSight)) * position.x * aFoot.z;
    vAt = vec3(p.x, p.z - p.y * uSight.z / uSight.y, p.y);
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  }
`;
const FRAG = /* glsl */ `
  uniform vec3 uTint;
  varying vec2 vB;
  varying vec3 vAt;
  ${offCourtGlsl(0.6, 1.4)}
  void main() {
    // Out of nowhere above, gone where it lands, and no edge anywhere.
    float a = 1.0 - vB.x * vB.x;
    a *= a * smoothstep(0.0, 0.5, vB.y) * smoothstep(1.0, 0.62, vB.y) * smoothstep(0.0, 1.2, vAt.z) * offCourt(vAt.xy);
    gl_FragColor = vec4(uTint * a, 1.0);
  }
`;

const V = new THREE.Vector3();

/** How the sun's and the moon's shafts stand at a day phase: low sun is strongest as the evening nears, the moon comes with the night. */
export function skyBeams(look: ArenaLook, dayPhase: number): [sun: number, moon: number] {
  const sun = (0.7 + 0.3 * Math.min(1, dayPhase / 0.35)) * (1 - duskRamp(dayPhase * 1.12));
  return [Math.max(0, sun), lampsFrom(look) >= 1 ? 0.8 + 0.2 * dayPhase : duskRamp(dayPhase)];
}

/** The shafts of one set (see SHAFTS). */
export class Beams {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly color: THREE.Color;

  constructor(private readonly look: ArenaLook, private readonly shafts: Shafts) {
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    geo.setAttribute("aFoot", new THREE.InstancedBufferAttribute(new Float32Array(shafts.feet.flat()), 3));
    geo.instanceCount = shafts.feet.length;
    this.color = new THREE.Color(shafts.color).multiplyScalar(BEAM_MAX);
    const mat = new THREE.ShaderMaterial({
      uniforms: { uSight: { value: new THREE.Vector3(0, -0.756, -0.655) }, uTint: { value: new THREE.Color(0) } },
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
      blendSrcAlpha: THREE.ZeroFactor,
      blendDstAlpha: THREE.OneFactor,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.name = "beams";
    this.mesh.frustumCulled = false; // placed in the shader
    this.mesh.userData.noBatch = true;
  }

  /** Per frame: the sky's share and the camera's line of sight. Writes uniforms only. */
  update(camera: THREE.Camera, dayPhase: number): void {
    const u = this.mesh.material.uniforms;
    (u["uSight"].value as THREE.Vector3).copy(camera.getWorldDirection(V));
    const [sun, moon] = skyBeams(this.look, dayPhase);
    (u["uTint"].value as THREE.Color).copy(this.color).multiplyScalar(this.shafts.light === "sun" ? sun : moon);
  }
}
