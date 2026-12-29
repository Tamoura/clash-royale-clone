/**
 * Light you can see in the air (round 13): soft cones under the lamps, light
 * falling out of windows and doors, shafts of low sun between the trees and
 * tents of a few day arenas, moonlight over the night ones, and the short
 * glow a big spell throws up. One draw for all of them: a quad per beam that
 * turns about its own axis toward the camera (the camera's angle never
 * changes, so a flat card is enough), added to the picture. No ray marching,
 * no texture, no depth read: the fade against the floor comes from the
 * beam's own height.
 *
 * The fight stays calm: over the court every beam drops to CALM of its
 * strength (`gx`, `gz` in the shader: the spot on the ground each pixel lies
 * over), and only the long sides and the far band get all of it. Haze and
 * lit dust drift slowly inside the beams at the top levels
 * (QualityLevel.beams), and stand still with reduced motion.
 */
import * as THREE from "three";
import type { ArenaLook } from "../../arenaLooks";
import type { QualityLevel } from "../../quality";
import { LAMP_GLSL, LAMP_UNIFORMS, duskRamp, momentOf, placeHash } from "./lamplight";
import type { LightSpot } from "./lightPools";
import { NOISE_GLSL } from "./fieldLight";
import type { Side } from "../../../game/arena";

/** Share of a beam's strength left over the lanes, where the troops are. */
export const CALM = 0.3;
/** The strongest any beam adds at its brightest (linear light; bloom starts at 0.92). */
export const BEAM_MAX = 0.42;
/** ...and a spell's own glow, at its landing. */
export const STRIKE_MAX = 0.75;
/** A spell's glow in the air: seconds, and the gap before the next one may begin. */
export const STRIKE_SEC = 0.9;
export const STRIKE_GAP = 0.45;
const STRIKES = 3;

/** Shafts from the sky: where they land (host view, x and z), how wide, and how far they lean from the upper left. */
interface Shafts {
  /** Sunbeams fade as the evening comes; moonbeams come with it. */
  light: "sun" | "moon";
  color: number;
  strength: number;
  feet: readonly (readonly [x: number, z: number, width: number])[];
}
const SUN_LEAN = [-10, 15, -2] as const;
const MOON_LEAN = [-7, 17, -4] as const;

/** The far band and the long sides; the middle of the court gets none. */
const SIDE_FEET = [[-9.4, -10.5, 2.4], [-5, -15.5, 2], [-10.2, 1, 2.2], [9.2, -13.6, 2.6], [4.6, -16.6, 1.8], [10, -3.6, 2.4], [-9.8, 11, 2.2], [10, 7, 2.2]] as const;
const FAR_FEET = [[-8.8, -13.4, 2.4], [-3.6, -16.4, 1.9], [5, -16.4, 2.1], [9.6, -12.6, 2.4], [-10, -3, 2.2], [10.2, 0.5, 2.2]] as const;

/** The looks with shafts of their own; the other night places share the moon's. */
export const SHAFTS: Readonly<Record<string, Shafts>> = {
  // Between the big trees, the workshops' gables, the palms and the lattice of the artisans' yard.
  jungle: { light: "sun", color: 0xfff0a8, strength: 0.15, feet: SIDE_FEET },
  workshop: { light: "sun", color: 0xffd890, strength: 0.15, feet: SIDE_FEET },
  oasis: { light: "sun", color: 0xfff0b8, strength: 0.12, feet: SIDE_FEET },
  artisans: { light: "sun", color: 0xffdc98, strength: 0.13, feet: SIDE_FEET },
  mystic: { light: "sun", color: 0xffd0a8, strength: 0.12, feet: FAR_FEET },
  souk: { light: "moon", color: 0x9cc4ff, strength: 0.095, feet: FAR_FEET },
  medina: { light: "moon", color: 0xa8bcff, strength: 0.095, feet: FAR_FEET },
  neon: { light: "moon", color: 0xa0b8ff, strength: 0.095, feet: FAR_FEET },
};

const VERT = /* glsl */ `
  attribute vec4 aFrom;   // the source, and the beam's half width there
  attribute vec4 aTo;     // where it lands, and its half width there
  attribute vec4 aTint;   // linear colour, strength
  attribute vec3 aLamp;   // its lamp's moment and phase (or a strike's birth), and what it is: 0 lamp, 1 sun, 2 moon, 3 strike
  uniform vec3 uSight;    // the camera's forward
  uniform vec3 uSky;      // sun, moon, seconds
  varying vec2 vB;
  varying vec4 vTint;
  varying vec3 vAt;       // the ground under the pixel (x, z), and the pixel's height
  varying float vSeed;
  varying vec2 vIs;       // x 1: a shaft from the sky; y 1: a spell's own glow, which the calm over the court leaves alone (it is over in a blink)
  ${LAMP_GLSL}
  void main() {
    vB = position.xy;
    vec3 along = aTo.xyz - aFrom.xyz;
    vec3 side = normalize(cross(along, uSight));
    vec3 p = mix(aFrom.xyz, aTo.xyz, position.y) + side * position.x * mix(aFrom.w, aTo.w, position.y);
    float k = aTint.w;
    if (aLamp.z < 0.5) k *= lampOn(aLamp.xy);
    else if (aLamp.z < 1.5) k *= uSky.x;
    else if (aLamp.z < 2.5) k *= uSky.y;
    else {
      float t = (uSky.z - aLamp.x) / ${STRIKE_SEC.toFixed(2)};
      k *= t < 0.0 || t > 1.0 ? 0.0 : smoothstep(0.0, 0.1, t) * (1.0 - t) * sqrt(1.0 - t);
    }
    // Seen end on a card would show its edge: it fades out first.
    k *= smoothstep(0.08, 0.4, length(cross(normalize(along), uSight)));
    vTint = vec4(aTint.rgb, k);
    vSeed = aLamp.y;
    vIs = vec2(step(0.5, aLamp.z) - step(2.5, aLamp.z), step(2.5, aLamp.z));
    vAt = vec3(p.x, p.z - p.y * uSight.z / uSight.y, p.y);
    gl_Position = k > 0.0005 ? projectionMatrix * viewMatrix * vec4(p, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
  }
`;
const FRAG = /* glsl */ `
  uniform float uFine;    // 1: drifting haze and lit dust
  uniform float uLampT;
  varying vec2 vB;
  varying vec4 vTint;
  varying vec3 vAt;
  varying float vSeed;
  varying vec2 vIs;
  ${NOISE_GLSL}
  void main() {
    float across = 1.0 - vB.x * vB.x;
    float v = vB.y;
    // Bright at its source and gone where it lands; a shaft from the sky comes out of nowhere. No edge anywhere, none on the floor.
    float along = mix(smoothstep(0.0, 0.08, v) * (1.0 - v) * (1.15 - 0.4 * v), smoothstep(0.0, 0.5, v) * smoothstep(1.0, 0.62, v), vIs.x);
    float a = across * across * along * smoothstep(-0.05, 0.9, vAt.z + 0.25);
    float calm = max(vIs.y, smoothstep(6.6, 9.6, abs(vAt.x)));
    calm = max(calm, smoothstep(12.5, 16.0, abs(vAt.y)));
    a *= mix(${CALM.toFixed(2)}, 1.0, calm);
    if (uFine > 0.5 && a > 0.002) {
      // Haze lies across a lamp's cone in slow folds; a shaft from the sky is a bundle of rays.
      vec2 q = vec2(vB.x * mix(2.5, 5.0, vIs.x) + vSeed * 17.0, v * mix(1.3, 0.35, vIs.x) - uLampT * 0.05);
      float haze = gNoise(q * vec2(2.0, 1.0));
      a *= 0.35 + 1.3 * haze * haze + 0.3 * haze;
      // Dust that crosses the light: a few specks, each drifting its own slow way.
      vec2 g = vec2(vAt.x, vAt.z * 0.9 - vAt.y * 0.35) * 1.9 + vec2(uLampT * 0.06, uLampT * 0.045);
      vec2 cell = floor(g);
      float r = gHash(cell + 3.7);
      vec2 d = fract(g) - 0.5 - 0.28 * vec2(sin(uLampT * (0.3 + r * 0.4) + r * 40.0), cos(uLampT * (0.25 + r * 0.3) + r * 70.0));
      a += a * step(0.62, r) * smoothstep(0.012, 0.0, dot(d, d)) * 5.0;
    }
    gl_FragColor = vec4(vTint.rgb * min(a * vTint.w, mix(${BEAM_MAX.toFixed(2)}, ${STRIKE_MAX.toFixed(2)}, vIs.y)), 1.0);
  }
`;

const COL = new THREE.Color();
const V = new THREE.Vector3();

/** How the sun's and the moon's shafts stand at a day phase: low sun is strongest as the evening nears, the moon comes with the night. */
export function skyBeams(look: ArenaLook, dayPhase: number): [sun: number, moon: number] {
  const sun = (0.7 + 0.5 * Math.min(1, dayPhase / 0.35)) * (1 - duskRamp(dayPhase * 1.12));
  const night = look.nightPools || (look.lampsLit ?? 0) >= 1 ? 0.8 + 0.2 * dayPhase : duskRamp(dayPhase);
  return [Math.max(0, sun), night];
}

/** Every beam of one set. */
export class Beams {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly from: THREE.InstancedBufferAttribute;
  private readonly to: THREE.InstancedBufferAttribute;
  private readonly tint: THREE.InstancedBufferAttribute;
  private readonly lamp: THREE.InstancedBufferAttribute;
  private readonly shafts: Shafts | undefined;
  private readonly spots: readonly LightSpot[];
  /** Beams before the strikes' slots. */
  private readonly fixed: number;
  private view: Side = "player";
  private ends = { player: true, enemy: true };
  private outer = true;
  private struck = -10;
  private next = 0;
  private time = 0;
  private phase = 0;

  constructor(private readonly look: ArenaLook, spots: readonly LightSpot[]) {
    // Every lamp near enough the ground, window, door and sign; tube light has its halo only.
    this.spots = spots.filter((s) => s.kind !== "strip" && s.y > 0.5);
    this.shafts = SHAFTS[look.id];
    this.fixed = this.spots.length + (this.shafts?.feet.length ?? 0);
    const n = this.fixed + STRIKES;
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    const attr = (name: string, k: number): THREE.InstancedBufferAttribute => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(n * k), k);
      geo.setAttribute(name, a);
      return a;
    };
    this.from = attr("aFrom", 4);
    this.to = attr("aTo", 4);
    this.tint = attr("aTint", 4);
    this.lamp = attr("aLamp", 3);
    geo.instanceCount = n;
    const mat = new THREE.ShaderMaterial({
      uniforms: { ...LAMP_UNIFORMS, uSight: { value: new THREE.Vector3(0, -0.756, -0.655) }, uSky: { value: new THREE.Vector3() }, uFine: { value: 1 } },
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
    this.mesh.renderOrder = 1; // over the troops and their marks, under bars and numbers
    this.mesh.userData.noBatch = true;
    for (let i = this.fixed; i < n; i++) this.lamp.setXYZ(i, -100, 0, 3);
    this.layout();
  }

  /** Host-view beams turned for the camera's side; those of a hidden string or ring go out. */
  private layout(): void {
    const turn = this.view === "enemy" ? -1 : 1;
    this.spots.forEach((s, i) => {
      const f = s.backdrop ? turn : 1;
      const [x, z] = [s.x * f, s.z * f];
      const size = s.size ?? 0.5;
      const flat = s.kind === "window" || s.kind === "door" || s.kind === "sign";
      const shown = (!s.end || this.ends[s.end]) && (!s.outer || this.outer);
      // A lamp's cone stands under it and leans a little into the court; a window's light falls out toward the viewer.
      const lean = flat ? 0 : -Math.sign(x) * Math.min(1, Math.max(0, Math.abs(x) - 8.5)) * (Math.abs(x) < 11 ? 2.2 : 0.6);
      const w = flat ? size * 0.55 : 0.12 + size * 0.2;
      this.from.setXYZW(i, x, s.y - (flat ? 0 : 0.1), z, w);
      this.to.setXYZW(i, x + lean, 0, z + turn * (flat ? 0.35 + s.y * 0.75 : 0.55), flat ? w * 1.5 + s.y * 0.22 : Math.max(0.8, Math.min(1.9, s.radius * 0.62)));
      COL.set(s.color);
      this.tint.setXYZW(i, COL.r, COL.g, COL.b, shown ? (flat ? 0.3 : 0.4) * (s.y > 2.7 ? 0.45 : 1) : 0);
      this.lamp.setXYZ(i, s.on ?? momentOf(s.kind ?? "lamp", s.x, s.z), s.phase ?? placeHash(s.z + 3, s.x), 0);
    });
    const sh = this.shafts;
    sh?.feet.forEach(([x, z, w], j) => {
      const i = this.spots.length + j;
      const [lx, ly, lz] = sh.light === "sun" ? SUN_LEAN : MOON_LEAN;
      // The feet follow the far end; the light itself always comes from the viewer's upper left.
      this.to.setXYZW(i, x * turn, 0, z * turn, w);
      this.from.setXYZW(i, (x + lx) * turn, ly, (z + lz) * turn, w * 0.8);
      COL.set(sh.color);
      this.tint.setXYZW(i, COL.r, COL.g, COL.b, sh.strength);
      this.lamp.setXYZ(i, 0, placeHash(x, z), sh.light === "sun" ? 1 : 2);
    });
    for (const a of [this.from, this.to, this.tint, this.lamp]) a.needsUpdate = true;
  }

  orient(view: Side, ends: { player: boolean; enemy: boolean }): void {
    this.view = view;
    this.ends = ends;
    this.layout();
  }

  /** As the quality level draws: no beams from an outer ring that is not there, none at all where the level has none. */
  dress(level: Pick<QualityLevel, "beams" | "dressing">): void {
    this.mesh.visible = level.beams !== "none";
    this.mesh.material.uniforms["uFine"].value = level.beams === "full" ? 1 : 0;
    const outer = level.dressing === "full";
    if (outer === this.outer) return;
    this.outer = outer;
    this.layout();
  }

  /**
   * A big spell's bright core throws a short glow into the evening air over
   * (x, z). None by day, and none within STRIKE_GAP of the last (so however many
   * spells land, the air never blinks). `delay`: until the spell lands.
   */
  strike(x: number, z: number, color: number, width: number, delay = 0): boolean {
    const night = skyBeams(this.look, this.phase)[1];
    const at = this.time + delay;
    if (night < 0.3 || at - this.struck < STRIKE_GAP) return false;
    this.struck = at;
    const i = this.fixed + this.next;
    this.next = (this.next + 1) % STRIKES;
    this.from.setXYZW(i, x, 0.15, z, width * 0.6);
    this.to.setXYZW(i, x, 8, z, width * 1.25);
    COL.set(color);
    this.tint.setXYZW(i, COL.r, COL.g, COL.b, 2.6 * night);
    this.lamp.setXYZ(i, at, 0, 3);
    for (const a of [this.from, this.to, this.tint, this.lamp]) a.needsUpdate = true;
    return true;
  }

  /** Per frame: the sky's share, the camera's line of sight and the strikes' clock. Writes uniforms only. */
  update(camera: THREE.Camera, dayPhase: number, dt: number): void {
    this.time += dt;
    this.phase = dayPhase;
    const u = this.mesh.material.uniforms;
    (u["uSight"].value as THREE.Vector3).copy(camera.getWorldDirection(V));
    const [sun, moon] = skyBeams(this.look, dayPhase);
    (u["uSky"].value as THREE.Vector3).set(sun, moon, this.time);
  }
}
