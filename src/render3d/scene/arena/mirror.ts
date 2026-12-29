/**
 * Reflections (round 13): a street after rain in the two night arenas, and
 * rivers, ice and polished marble that show what stands beside them.
 *
 * The battle camera is orthographic and never turns in a battle: it only
 * slides (the shake) and zooms (the final blow). So the ray that bounces off
 * the floor has the same direction everywhere, and what a spot of floor
 * mirrors depends on that spot alone, not on where the camera is. The mirror
 * is therefore a map of the FLOOR, not of the screen:
 *
 *  - `still` holds everything that stands still (towers, bridges, lamps, the
 *    far band). It is drawn when something in it changes (a tower cracks or
 *    falls, night comes on), like the shadow map, and costs nothing between;
 *  - `glow` is the same picture dragged out toward the viewer, as wet stone
 *    does, with a long streak under every lamp, window and door. Below L1
 *    only the streaks are drawn, from the list of lights: no scene pass;
 *  - `live` holds what moves (troops close to a puddle, without their ink, and
 *    shots in flight), drawn every frame at L0 and every other one at L1.
 *
 * A point P of the world lands on the floor spot P.z + SLOPE * P.y (toward
 * the viewer): that shear is the whole projection. Depth is the height over
 * the floor, so what lies under it is clipped by the near plane.
 *
 * Reflections are never a light: they stay under the bloom line, they are
 * weaker along the lanes, and strong reds and blues are toned down in them,
 * so a tower's picture is not taken for a team mark or a spell.
 */
import * as THREE from "three";
import { ARENA_HEIGHT, ARENA_WIDTH, BRIDGE_XS, towerSpots } from "../../../game/arena";
import type { ArenaLook } from "../../arenaLooks";
import type { Battle3D } from "../../scene3d";
import type { QualityLevel } from "../../quality";
import { setOutlinesVisible } from "../../outlineMaterial";
import { outlinesEnabled } from "../../quality";
import { SEE_SHARED } from "../../seeThroughShader";
import { LOOK, toWorld, viewSide, type EntityView } from "../common";
import { GARLAND, PUDDLES, puddleAt, wetness, type Wetness } from "./puddles";

/** Floor (tiles) the maps cover, centred on the court: the court, its kerbs and the strip before the far band. */
export const MIRROR_W = 26;
export const MIRROR_H = 38;
/**
 * How far toward the viewer a point's image lies, per unit of its height. A
 * true mirror under our camera has 0.87 (z / y of CAM_HOME) and shows mostly
 * soles and the undersides of roofs; a little lower we see walls, windows and
 * faces, and wet ground draws reflections long anyway. Feet still meet feet.
 */
export const SLOPE = 1.2;
/** Nothing taller than this is mirrored. */
const TALL = 16;
/** Layers of the two mirror cameras (the battle camera sees layer 0, where everything stays). */
const STILL_LAYER = 5;
const LIVE_LAYER = 6;

/** Triangles and draws the moving things may add to a frame (tools/perf-budget.mjs counts them). */
export const LIVE_TRIANGLES = 45_000;
export const LIVE_DRAWS = 16;

/** One light of the street: a lamp, a lit window, a sign or an open door (world units, the host's view). */
export interface MirrorLight {
  x: number;
  y: number;
  z: number;
  color: THREE.ColorRepresentation;
  /** About how wide it is; a lantern's when left out. */
  size?: number;
  kind?: "lamp" | "window" | "sign" | "door";
  /** Stands by the backdrop or the stands: turns with them for the guest. */
  backdrop?: boolean;
  end?: "player" | "enemy";
}

// ---- The puddle map ------------------------------------------------------------

/** Whether the look's river shows reflections (molten glass does not). */
const wetBand = (look: ArenaLook): boolean => look.band.kind !== "lava";

/**
 * The puddle map: red how deep the water lies, green a noise that tiles (the
 * floor's shader reads it at two sizes; working it out there cost every pixel
 * of the court eight hashes). PUDDLE_PX texels to a tile: the shore is a smooth
 * line between them. NOISE_CELLS over the map: 2.3 to a tile.
 */
const PUDDLE_PX = 8;
const NOISE_CELLS = [60, 88] as const;
function puddleTexture(look: ArenaLook): THREE.DataTexture {
  const w = MIRROR_W * PUDDLE_PX;
  const h = MIRROR_H * PUDDLE_PX;
  const data = new Uint8Array(w * h * 2);
  const [nx, ny] = NOISE_CELLS;
  const dot = Float32Array.from({ length: nx * ny }, (_, i) => Math.abs(Math.sin(i * 127.1 + 3) * 43758.5) % 1);
  const ease = (f: number): number => f * f * (3 - 2 * f);
  for (let y = 0; y < h; y++) {
    const v = ((y + 0.5) / h) * ny;
    const j = Math.floor(v) * nx;
    const j1 = ((Math.floor(v) + 1) % ny) * nx;
    const fv = ease(v % 1);
    for (let x = 0; x < w; x++) {
      const u = ((x + 0.5) / w) * nx;
      const i = Math.floor(u);
      const i1 = (i + 1) % nx;
      const fu = ease(u % 1);
      const o = (y * w + x) * 2;
      data[o] = puddleAt(look, (x + 0.5) / PUDDLE_PX - MIRROR_W / 2, (y + 0.5) / PUDDLE_PX - MIRROR_H / 2) * 255;
      data[o + 1] = ((dot[j + i] * (1 - fu) + dot[j + i1] * fu) * (1 - fv) + (dot[j1 + i] * (1 - fu) + dot[j1 + i1] * fu) * fv) * 255;
    }
  }
  const t = new THREE.DataTexture(data, w, h, THREE.RGFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

// ---- The shaders' side --------------------------------------------------------

const none = new THREE.DataTexture(new Uint8Array(4), 1, 1);
none.userData.shared = true;
none.needsUpdate = true;

/** Rings that open in the puddles at once, and how long one lasts (seconds). */
const RINGS = 3;
const RING_SEC = 1.7;

/** Shared by the floor, the apron and the river, as the clouds are (fieldLight.ts). */
export const MIRROR_UNIFORMS = {
  tStill: { value: none as THREE.Texture },
  tGlow: { value: none as THREE.Texture },
  tLive: { value: none as THREE.Texture },
  tPuddle: { value: none as THREE.Texture },
  /** x the still map is on, y the glow map, z the live one, w seconds (ripples). */
  uWet: { value: new THREE.Vector4() },
  /** The way we look (1 host, -1 guest). */
  uTurn: { value: 1 },
  uWetLow: { value: new THREE.Color() },
  uWetHigh: { value: new THREE.Color() },
  /** Rings in the puddles: x, z, age (seconds), strength. */
  uRing: { value: Array.from({ length: RINGS }, () => new THREE.Vector4()) },
};

/** Before NOISE_GLSL's users: the maps and one look into them. */
export const MIRROR_GLSL = /* glsl */ `
  uniform sampler2D tStill, tGlow, tLive, tPuddle;
  uniform vec4 uWet;
  uniform float uTurn;
  uniform vec3 uWetLow, uWetHigh;
  uniform vec4 uRing[${RINGS}];
  const vec2 WET_SIZE = vec2(${MIRROR_W}.0, ${MIRROR_H}.0);
  vec2 wetUv(vec2 p) { return p * uTurn / WET_SIZE + 0.5; }
  // What floor spot p mirrors (alpha: how much of it is a thing, not sky), "soft" mip levels blurred.
  vec4 wetAt(vec2 p, float soft) {
    vec2 uv = wetUv(p);
    vec4 a = textureLod(tStill, uv, soft);
    if (uWet.z > 0.0) { vec4 l = textureLod(tLive, uv, soft); a = a * (1.0 - l.a) + l; }
    // Team colours are the board's: in a reflection they are quieter.
    float y = dot(a.rgb, vec3(0.3, 0.59, 0.11));
    a.rgb = mix(vec3(y), a.rgb, 0.7);
    vec2 e = smoothstep(0.5, 0.46, abs(uv - 0.5));
    return a * e.x * e.y;
  }
  float wetNoise(vec2 p) { return texture2D(tPuddle, p / WET_SIZE + 0.5).g; }
  // The lamps' streaks at p; where a whole street of windows adds up they level off and keep their colours.
  vec3 wetGlow(vec2 p) {
    vec3 g = texture2D(tGlow, wetUv(p)).rgb;
    return g / (1.0 + 1.6 * max(0.0, max(g.r, max(g.g, g.b)) - 0.3));
  }
`;

/** underWater(world xz): 1 where a puddle covers what is printed on the floor (floorPrint.ts). */
export const UNDER_WATER_GLSL = /* glsl */ `
  uniform sampler2D tPuddle;
  float underWater(vec2 p) { return smoothstep(0.45, 0.6, texture2D(tPuddle, p / vec2(${MIRROR_W}.0, ${MIRROR_H}.0) + 0.5).r); }
`;

/** laneAt(world xz): 1 in the middle of a lane, 0 off it. Fights happen there, so it shines least. */
const LANE_GLSL = /* glsl */ `
  float laneAt(vec2 q) { return (1.0 - smoothstep(0.45, 1.0, abs(abs(q.x) - ${toWorld(BRIDGE_XS[1], 0).x.toFixed(1)}))) * smoothstep(9.2, 8.4, abs(q.y)); }
`;

/** The street's floor: outgoingLight in, wet stone and puddles out. */
const streetGlsl = ({ lay: [sw, sh, shift], dry }: Wetness): string => /* glsl */ `
  if (uWet.y > 0.0) {
    const vec3 W = vec3(0.3, 0.59, 0.11);
    vec2 q = vGround;
    float t = uWet.w;
    // How far this spot stands out of its paving (joints under 0, lit lips over it), and its stone's own tilt.
    float mean = dot(textureLod(map, vMapUv, 4.5).rgb, W);
    float rel = clamp(dot(diffuseColor.rgb, W) / max(mean, 0.01) - 1.0, -1.0, 1.0);
    float row = floor((q.y + ${(ARENA_HEIGHT / 2).toFixed(1)}) / ${sh.toFixed(2)});
    vec2 id = vec2(floor((q.x + ${(ARENA_WIDTH / 2).toFixed(1)}) / ${sw.toFixed(2)} + fract(row * ${shift.toFixed(2)})), row);
    float h1 = gHash(id + 3.0);
    float h2 = gHash(id + 71.0);
    vec2 spot = texture2D(tPuddle, q / WET_SIZE + 0.5).rg;
    float pool = spot.r;
    float n1 = spot.g;
    float n2 = wetNoise(q * 3.04 + 2.2);
    // Water stands in the joints first and leaves the high stones dry.
    float d = pool + (n1 - 0.5) * 0.1 + (n2 - 0.5) * 0.06 - rel * 0.2;
    float lane = laneAt(q);
    // The thin film between the puddles: deeper colour, and every stone catches the lights its own way.
    float calm = (1.0 - 0.6 * lane) * (0.74 + 0.26 * smoothstep(3.0, 11.0, abs(q.y)));
    float face = smoothstep(-0.4, 0.0, rel);
    float lip = smoothstep(0.05, 0.25, rel);
    vec3 glow = wetGlow(q + vec2((h1 - 0.5) * 0.4 + (n2 - 0.5) * 0.3, (h2 - 0.5) * 1.1 + (n1 - 0.5) * 0.5));
    // Damp round the water, drying to pale stone further off.
    float damp = calm * (0.45 + 0.55 * smoothstep(0.0, 0.4, pool + (n1 - 0.5) * 0.25));
    vec3 wet = outgoingLight * (${dry.toFixed(2)} - 0.42 * damp * (0.75 + 0.5 * h2)) + glow * (0.95 + 0.6 * h1 * n2 + 1.5 * lip) * face * damp;
    if (d > 0.4) {
      // The water hardly moves: a slow swell, and now and then a ring.
      vec2 rip = vec2(sin(q.y * 2.3 + n1 * 5.0 + t * 0.6), cos(q.x * 1.9 + n1 * 6.0 - t * 0.5)) * 0.04;
      float crest = 0.0;
      for (int i = 0; i < ${RINGS}; i++) {
        if (uRing[i].w <= 0.0) continue;
        vec2 v = q - uRing[i].xy;
        float r = length(v);
        float w = (r - uRing[i].z * 0.75) * 9.0;
        float a = uRing[i].w * exp(-w * w * 0.35);
        rip += v / max(r, 0.05) * a * cos(w * 1.6) * 0.16;
        crest += a * smoothstep(0.0, 1.0, cos(w * 1.6));
      }
      float pud = smoothstep(0.475, 0.525, d);
      float deep = smoothstep(0.5, 0.75, d);
      // Flat and dark, so it reads as glass and not as a stone: the evening sky, a slow cloud in it.
      float cloud = smoothstep(0.4, 0.8, wetNoise((q + rip * 1.5) * vec2(0.15, 0.35) + vec2(t * 0.017, 1.3)) * 0.75 + n1 * 0.25);
      vec3 mir = mix(uWetLow, uWetHigh, cloud * 0.6 + 0.4 * (0.5 - q.y * uTurn / 32.0));
      mir += wetGlow(q + rip) * 0.9;
      if (uWet.x > 0.0) {
        vec4 m = wetAt(q + rip, mix(1.4, 0.0, deep));
        mir = mir * (1.0 - m.a * 0.9) + m.rgb;
      }
      // Shallow water shows the stones under it.
      vec3 water = mix(outgoingLight * vec3(0.32, 0.34, 0.5) + mir * 0.5, mir, 0.25 + 0.7 * deep);
      water += (uWetHigh * 0.5 + glow) * crest * 0.7;
      wet *= 1.0 - 0.4 * smoothstep(0.4, 0.47, d); // the stone at the water's edge is darkest
      wet = mix(wet, water, pud * (1.0 - 0.4 * lane));
      // Drawn light on the water: the rim of its far side, and a few long glints.
      float up = texture2D(tPuddle, (q + vec2(0.0, 0.5 * uTurn)) / WET_SIZE + 0.5).r - d;
      wet += (uWetHigh + 0.16 + glow) * smoothstep(0.03, 0.0, abs(d - 0.53)) * smoothstep(0.0, 0.2, up) * calm;
      float glint = smoothstep(0.77, 0.85, wetNoise(vec2(q.x * 0.39 + t * 0.026, q.y * 3.7) + rip * 1.74)) * smoothstep(0.56, 0.7, d);
      wet += (uWetHigh * 0.6 + 0.1) * glint * calm;
    }
    outgoingLight = min(wet, vec3(0.88));
  }
`;

/** Bare ground beside the street: damp, and the lamps' light on it. */
const APRON_GLSL = /* glsl */ `
  if (uWet.y > 0.0) outgoingLight = min(outgoingLight * 0.93 + wetGlow(vGround) * 0.5, vec3(0.88));
`;

/** Polished stone and ice: only things show, softly, and never the sky. */
const polishGlsl = (k: number): string => /* glsl */ `
  if (uWet.x > 0.0) {
    vec4 m = wetAt(vGround, 1.0);
    float face = smoothstep(0.02, 0.12, dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))) * (1.0 - 0.7 * laneAt(vGround));
    outgoingLight = mix(outgoingLight, m.rgb / max(m.a, 0.01) * 0.92, m.a * ${k.toFixed(3)} * face);
  }
`;

/**
 * What groundLight (fieldLight.ts) adds to a floor of this look; null for a
 * dry one. `paved` false: the bare ground round the court (nothing but damp).
 */
export function mirrorPatch(look: ArenaLook, paved = true): { key: string; pars: string; end: string; uniforms: Record<string, THREE.IUniform> } | null {
  const w = wetness(look);
  if (!w.street && (w.polish <= 0 || !paved)) return null;
  const [key, end] = !w.street ? [`gloss${w.polish}`, polishGlsl(w.polish)] : paved ? ["wet", streetGlsl(w)] : ["damp", APRON_GLSL];
  return { key, pars: MIRROR_GLSL + LANE_GLSL, end, uniforms: MIRROR_UNIFORMS };
}

// ---- Drawing the maps -----------------------------------------------------------

/** World to clip space of the floor map seen from `turn` (1 host, -1 guest). */
export function mirrorMatrix(turn: number, out = new THREE.Matrix4()): THREE.Matrix4 {
  const x = (2 * turn) / MIRROR_W;
  const z = 2 / MIRROR_H;
  return out.set(x, 0, 0, 0, 0, SLOPE * z, turn * z, 0, 0, 2 / TALL, 0, -1, 0, 0, 0, 1);
}

/** A camera under the floor, looking up along the mirrored ray, whose picture is the floor map. */
class FloorCamera extends THREE.OrthographicCamera {
  constructor(layer: number) {
    super();
    this.layers.set(layer);
    this.matrixAutoUpdate = this.matrixWorldAutoUpdate = false;
  }

  look(turn: number): void {
    this.position.set(0, -1, SLOPE * turn);
    this.up.set(0, 1, 0);
    this.lookAt(0, 0, 0);
    this.updateMatrix();
    this.matrixWorld.copy(this.matrix);
    this.matrixWorldInverse.copy(this.matrixWorld).invert();
    this.projectionMatrix.multiplyMatrices(mirrorMatrix(turn), this.matrixWorld);
    this.projectionMatrixInverse.copy(this.projectionMatrix).invert();
  }
}

/** The composer's own pixel format: a graphics driver finishes a shader once per format, and the battle's are finished for this one. */
const target = (w: number, depth: boolean, mips: boolean): THREE.WebGLRenderTarget =>
  new THREE.WebGLRenderTarget(w, Math.round((w * MIRROR_H) / MIRROR_W), {
    type: THREE.HalfFloatType,
    depthBuffer: depth,
    generateMipmaps: mips,
    minFilter: mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
  });

const STREAK_VERT = /* glsl */ `
  uniform float uHalo;
  varying vec2 vAt;
  varying vec3 vC;
  varying float vBulb;
  void main() {
    vAt = position.xy;
    vC = instanceColor;
    vBulb = instanceMatrix[2].z;
    vec4 i = instanceMatrix[3];
    vec2 s = uHalo > 0.5 ? vec2(instanceMatrix[0].x * 1.5) : vec2(instanceMatrix[0].x, instanceMatrix[1].y);
    // Drawn for either end: the list is already in the viewer's frame.
    gl_Position = vec4((i.xy + position.xy * s + vec2(0.0, uHalo > 0.5 ? 0.0 : s.y * 0.3)) * 2.0 / vec2(${MIRROR_W}.0, ${MIRROR_H}.0), 0.0, 1.0);
  }
`;
/** A halo (round the lamp in the still map) or a streak: bright at the lamp's image, long toward the viewer, ragged from the stones. */
const STREAK_FRAG = /* glsl */ `
  uniform float uHalo;
  varying vec2 vAt;
  varying vec3 vC;
  varying float vBulb;
  void main() {
    float a;
    float r = length(vAt);
    if (uHalo > 0.5) a = pow(max(0.0, 1.0 - r), 2.0) * 0.5 + vBulb * 1.6 * smoothstep(0.24, 0.18, r);
    else {
      float v = vAt.y + 0.3;
      float w = 1.0 + 0.3 * sin(vAt.y * 17.0 + vC.g * 9.0) * step(0.1, abs(v));
      a = exp(-vAt.x * vAt.x * 7.0 * w) * exp(-abs(v) * (v > 0.0 ? 5.0 : 2.6)) * (1.0 - smoothstep(0.7, 1.0, abs(vAt.y))) * smoothstep(1.0, 0.7, abs(vAt.x));
    }
    gl_FragColor = vec4(vC * a, 0.0);
  }
`;
/** The still map dragged out along the view: nine taps, bright spots counting for more. */
const SMEAR_FRAG = /* glsl */ `
  uniform sampler2D tStill;
  varying vec2 vUv;
  void main() {
    vec3 c = vec3(0.0);
    float n = 0.0;
    for (int i = -3; i <= 5; i++) {
      float k = float(i);
      float w = exp(-k * k * (i < 0 ? 0.3 : 0.1));
      vec4 s = textureLod(tStill, vUv + vec2(sin(k * 2.4) * 0.006, k * 0.013), 3.0);
      c += s.rgb * w * (0.45 + 1.4 * dot(s.rgb, vec3(0.3333)));
      n += w;
    }
    gl_FragColor = vec4(c / n * 0.9, 1.0);
  }
`;

const M4 = new THREE.Matrix4();
const COL = new THREE.Color();
const HUE = new THREE.Color();
const WHITE = new THREE.Color(0xffffff);

interface TroopParts {
  meshes: THREE.Mesh[];
  triangles: number;
  /** In the live mirror now, and how well it would show there. */
  on: boolean;
  score: number;
}

class Mirror {
  private still: THREE.WebGLRenderTarget | null = null;
  private glow: THREE.WebGLRenderTarget | null = null;
  private live: THREE.WebGLRenderTarget | null = null;
  private puddle: THREE.DataTexture | null = null;
  private readonly stillCam = new FloorCamera(STILL_LAYER);
  private readonly liveCam = new FloorCamera(LIVE_LAYER);
  private readonly paint = new THREE.Scene();
  private readonly paintCam = new THREE.OrthographicCamera();
  private readonly smear: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private streaks: THREE.InstancedMesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly wet: Wetness;
  private readonly troops = new WeakMap<THREE.Object3D, TroopParts>();
  private mode: QualityLevel["mirror"] | null = null;
  private turn = 0;
  private day = -1;
  private tagged = false;
  /** Seconds of redraws left after a change, and until the next one (a falling tower is followed, five times a second). */
  private stir = 0;
  private wait = 0;
  private frame = 0;
  private time = 0;
  private nextRing = 2;
  /** Drops falling from the lamps at the edges: seconds each has fallen, and from which lamp. */
  private drops: THREE.InstancedMesh | null = null;
  private readonly falling: Array<{ t: number; from: MirrorLight | null }> = [{ t: 0, from: null }, { t: 0, from: null }];

  constructor(private readonly b: Battle3D, private readonly lights: readonly MirrorLight[]) {
    this.wet = wetness(LOOK);
    const quad = new THREE.PlaneGeometry(2, 2);
    this.smear = new THREE.Mesh(
      quad,
      new THREE.ShaderMaterial({
        uniforms: { tStill: { value: none } },
        vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
        fragmentShader: SMEAR_FRAG,
        depthTest: false,
        depthWrite: false,
      }),
    );
    this.streaks = new THREE.InstancedMesh(
      quad,
      new THREE.ShaderMaterial({
        uniforms: { uHalo: { value: 0 } },
        vertexShader: STREAK_VERT,
        fragmentShader: STREAK_FRAG,
        blending: THREE.AdditiveBlending,
        premultipliedAlpha: true, // (light only: a halo hides nothing behind it)
        transparent: true,
        depthTest: false,
        depthWrite: false,
      }),
      lights.length + 6 * 3 + GARLAND.length,
    );
    this.streaks.setColorAt(0, COL.set(0));
    this.smear.frustumCulled = this.streaks.frustumCulled = false;
    this.paint.add(this.smear, this.streaks);
    if (this.wet.street) {
      this.puddle = puddleTexture(LOOK);
      const drops = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.05), new THREE.MeshBasicMaterial({ color: 0xcfe0ff }), this.falling.length);
      drops.name = "drips";
      drops.visible = drops.frustumCulled = false;
      this.drops = drops;
      b.arenaGroup.add(drops);
    }
    const u = MIRROR_UNIFORMS;
    u.tPuddle.value = this.puddle ?? none;
    u.uWetLow.value.set(this.wet.sky[0]);
    u.uWetHigh.value.set(this.wet.sky[1]);
    for (const r of u.uRing.value) r.set(0, 0, 0, 0);
  }

  /** Something that stands in the mirror changed: draw it again, and follow it for a moment. */
  dirty(): void {
    this.stir = Math.max(this.stir, 1.4);
  }

  /** The level's maps; the ones it does not draw are freed and read as nothing. */
  private setMode(mode: QualityLevel["mirror"]): void {
    if (mode === this.mode) return;
    this.mode = mode;
    const { street } = this.wet;
    const mirrors = mode === "full" || mode === "half";
    for (const t of [this.still, this.glow, this.live]) t?.dispose();
    const wanted = street || this.wet.polish > 0 || wetBand(LOOK);
    this.still = mirrors && wanted ? target(mode === "full" ? 640 : 416, true, true) : null;
    this.live = mirrors && (street || this.wet.polish > 0) ? target(mode === "full" ? 416 : 288, true, true) : null;
    this.glow = mode !== "paint" && street ? target(128, false, false) : null;
    const u = MIRROR_UNIFORMS;
    u.tStill.value = u.tGlow.value = u.tLive.value = none;
    u.uWet.value.set(0, 0, 0, this.time);
    this.tagged = false;
    this.day = -1; // draw afresh
  }

  /**
   * Everything still that is worth seeing twice: lit or glowing, solid (or
   * light laid over what is behind it), not flat on the ground. A mesh may ask
   * for itself with userData.mirror true or false.
   */
  private tag(): void {
    const mark = (root: THREE.Object3D): void =>
      root.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh || Array.isArray(m.material)) return;
        const mat = m.material as THREE.MeshToonMaterial & THREE.MeshBasicMaterial;
        const solid = !mat.transparent || (mat.blending === THREE.CustomBlending && mat.blendSrc === THREE.OneFactor && mat.blendDst === THREE.OneMinusSrcAlphaFactor);
        if (o.userData.mirror ?? ((mat.isMeshToonMaterial || mat.isMeshBasicMaterial) && solid && !mat.userData.ground)) m.layers.enable(STILL_LAYER);
      });
    if (!this.tagged) {
      this.tagged = true;
      mark(this.b.arenaGroup);
    }
    this.b.scene.traverse((o) => {
      // (The light state must be the battle's own, or every program would be built again.)
      if ((o as THREE.Light).isLight) o.layers.mask |= (1 << STILL_LAYER) | (1 << LIVE_LAYER);
    });
    for (const v of this.views) if (!v.isTroop) mark(v.root);
    for (const d of this.b.dying) if (!d.view.isTroop) mark(d.view.root);
    for (const o of this.b.rubble) mark(o);
  }

  /** This frame's entities, and its troops by how well they would show (kept arrays: the render loop allocates nothing). */
  private readonly views: EntityView[] = [];
  private readonly queue: TroopParts[] = [];

  /** One light's image at its spot: `w` wide and `l` long (tiles); `bulb`: the lamp itself is drawn too. */
  private place(i: number, x: number, y: number, z: number, w: number, l: number, color: THREE.ColorRepresentation, gain: number, bulb = 0): void {
    M4.makeScale(w, l, bulb).setPosition(x * this.turn, z * this.turn + SLOPE * y, 0);
    this.streaks.setMatrixAt(i, M4);
    this.streaks.setColorAt(i, COL.set(color).multiply(HUE.set(color).lerp(WHITE, 0.4)).multiplyScalar(gain));
  }

  /** The street's lights and the standing towers' lit windows and doors, in the viewer's frame. */
  private layLights(): number {
    const dim = LOOK.nightPools ? 1 : 0.75 + 0.25 * this.b.dayPhase; // the lamps burn up as night falls
    let n = 0;
    for (const l of this.lights) {
      if (l.end === viewSide) continue;
      const f = l.backdrop ? this.turn : 1;
      const s = Math.min(1.6, 0.6 + (l.size ?? 0.4)); // (a small window still draws a streak one can see)
      const wide = l.kind === "sign" ? 0.75 : l.kind === "window" ? 0.42 : l.kind === "door" ? 0.6 : 0.5;
      this.place(n++, l.x * f, l.y, l.z * f, wide * s, 3.4 * s, l.color, 0.85 * dim);
    }
    for (const { x, z, half, y, dx } of this.towers()) {
      if (!this.b.syncState || !this.standing(x, z)) continue;
      const front = z + this.turn * half;
      for (const s of [-1, 1]) this.place(n++, x + s * dx, y, front, 0.34, 2.6, 0xffc46b, 0.6 * dim);
      this.place(n++, x, 0.35, front, 0.6, 3, 0xffb85a, 0.6 * dim);
    }
    const colors = LOOK.lanterns ?? [LOOK.torch];
    GARLAND.forEach(([x, z], i) => this.place(n++, x, 0, z, 0.5, 3.2, colors[i % colors.length], 0.8 * dim, 1));
    return n;
  }

  private towers(): Array<{ x: number; z: number; half: number; y: number; dx: number }> {
    return (["enemy", "player"] as const).flatMap((side) =>
      towerSpots(side).map((t) => ({ ...toWorld(t.x, t.y), ...(t.kind === "king" ? { half: 1.5, y: 1.62, dx: 0.66 } : { half: 1.1, y: 1.32, dx: 0.5 }) })),
    );
  }

  private standing(x: number, z: number): boolean {
    return this.b.syncState.entities.some((e) => (e.kind === "princess-tower" || e.kind === "king-tower") && Math.abs(e.x - ARENA_WIDTH / 2 - x) < 0.5 && Math.abs(e.y - ARENA_HEIGHT / 2 - z) < 0.5);
  }

  /** Draw `scene` into a map, leaving the renderer as it was. */
  private into(t: THREE.WebGLRenderTarget, scene: THREE.Scene, cam: THREE.Camera, clear = true): void {
    const r = this.b.renderer;
    r.autoClear = clear;
    r.setRenderTarget(t);
    r.render(scene, cam);
  }

  private drawStill(): void {
    if (this.still) {
      this.tag();
      this.stillCam.look(this.turn);
      // No troop's window is open in a tower's reflection.
      const half = SEE_SHARED.uSeeHalf.value;
      const { x, y } = half;
      half.set(1e7, 1e7);
      this.into(this.still, this.b.scene, this.stillCam);
      half.set(x, y);
    }
    if (!this.wet.street) return;
    const n = this.layLights();
    this.streaks.count = n;
    this.streaks.instanceMatrix.needsUpdate = true;
    this.streaks.instanceColor!.needsUpdate = true;
    const halo = this.streaks.material.uniforms.uHalo;
    if (this.still) {
      this.smear.visible = false;
      halo.value = 1;
      this.into(this.still, this.paint, this.paintCam, false);
    }
    if (this.glow) {
      this.smear.visible = this.still !== null;
      this.smear.material.uniforms.tStill.value = this.still?.texture ?? none;
      halo.value = 0;
      this.into(this.glow, this.paint, this.paintCam);
    }
  }

  /** The body meshes of a troop (its ink shares them; it is left out as they are drawn). */
  private parts(root: THREE.Object3D): TroopParts {
    let p = this.troops.get(root);
    if (p) return p;
    p = { meshes: [], triangles: 0, on: false, score: 0 };
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || Array.isArray(m.material) || !(m.material as THREE.MeshToonMaterial).isMeshToonMaterial) return;
      p!.meshes.push(m);
      const g = m.geometry;
      const all = g.index ? g.index.count : g.getAttribute("position").count;
      p!.triangles += Math.min(all, g.drawRange.count) / 3;
    });
    this.troops.set(root, p);
    return p;
  }

  /** How much a troop's reflection would be seen: the wettest spot under it. */
  private wetUnder(v: EntityView): number {
    if (!this.wet.street) return 1;
    const { x, y, z } = v.root.position;
    let best = 0;
    for (const h of [0, 0.7, 1.5]) best = Math.max(best, puddleAt(LOOK, x, z + this.turn * SLOPE * (y + h)));
    return best;
  }

  private drawLive(): void {
    if (!this.live) return;
    // The troops nearest to water, as many as the frame can afford. One already showing goes first, so none flickers.
    const list = this.queue;
    list.length = 0;
    for (const v of this.views) {
      if (!v.isTroop) continue;
      const p = this.parts(v.root);
      p.score = this.wetUnder(v) + (p.on ? 0.2 : 0);
      list.push(p);
    }
    list.sort((a, c) => c.score - a.score);
    let tri = 0;
    let calls = 0;
    for (const p of list) {
      const on = p.score > 0.3 && tri + p.triangles <= LIVE_TRIANGLES && calls + p.meshes.length <= LIVE_DRAWS;
      if (on) {
        tri += p.triangles;
        calls += p.meshes.length;
      }
      if (on !== p.on) for (const m of p.meshes) (on ? m.layers.enable(LIVE_LAYER) : m.layers.disable(LIVE_LAYER));
      p.on = on;
    }
    for (const o of this.b.projViews.values()) {
      if (o.layers.isEnabled(LIVE_LAYER)) continue;
      o.traverse((c) => c.layers.enable(LIVE_LAYER));
    }
    this.liveCam.look(this.turn);
    this.into(this.live, this.b.scene, this.liveCam);
  }

  /** After the rain: now and then a drop falls from a lamp at the edge, and a ring opens in a puddle. None with reduced motion. */
  private drip(drops: THREE.InstancedMesh, dt: number): void {
    const rings = MIRROR_UNIFORMS.uRing.value;
    for (const r of rings) {
      r.z += dt;
      r.w = r.z < RING_SEC && !this.b.still ? (1 - r.z / RING_SEC) * Math.min(1, r.z * 8) : 0;
    }
    let shown = false;
    this.falling.forEach((d, i) => {
      d.t += dt;
      const y = d.from ? d.from.y - 0.35 - 4.9 * d.t * d.t : -1;
      if (y <= 0 || this.b.still) d.from = null;
      else shown = true;
      const f = d.from?.backdrop ? this.turn : 1;
      M4.makeScale(0.8, 2, 0.8).setPosition((d.from?.x ?? 0) * f, d.from ? y : -50, (d.from?.z ?? 0) * f);
      drops.setMatrixAt(i, M4);
    });
    if (shown) drops.instanceMatrix.needsUpdate = true;
    drops.visible = shown;
    this.nextRing -= dt;
    if (this.nextRing > 0 || this.b.still) return;
    const roll = (k: number): number => (Math.sin(this.time * 91.7 + k * 47.3) * 43758.5) % 1;
    const pick = (k: number, n: number): number => Math.floor(Math.abs(roll(k)) * n) % n;
    this.nextRing = 1.6 + Math.abs(roll(1)) * 2.4;
    const p = PUDDLES[pick(2, PUDDLES.length)];
    const s = (LOOK.islamic ? 1 : -1) * (roll(3) < 0 ? -1 : 1);
    rings[pick(4, RINGS)].set((p[0] + roll(5) * p[2] * 0.5) * s, p[1] * (roll(3) < 0 ? -1 : 1), 0, 0);
    const edge = this.lights.filter((l) => l.end !== viewSide && l.y < 6 && (Math.abs(l.x) > 9 || Math.abs(l.z) > 15));
    const d = this.falling.find((f) => !f.from);
    if (d && edge.length > 0) Object.assign(d, { t: 0, from: edge[pick(6, edge.length)] });
  }

  /** Before each battle frame is drawn. */
  draw(views: Iterable<EntityView>, dt: number): void {
    const { b } = this;
    this.setMode(b.quality.level.mirror);
    const u = MIRROR_UNIFORMS;
    this.time += dt * (b.still ? 0 : 1);
    u.uWet.value.w = this.time % 512;
    if (this.drops && this.glow) this.drip(this.drops, dt);
    if (!this.still && !this.glow) return;
    this.frame++;
    const turn = viewSide === "player" ? 1 : -1;
    this.stir = Math.max(0, this.stir - dt);
    this.wait -= dt;
    const fresh = this.day < 0 || turn !== this.turn;
    // No shadow map yet (the first frame, a new arena, a new map size): this frame draws one, the next the mirror.
    if (b.renderer.shadowMap.enabled && !b.sun?.shadow.map) return;
    const still = fresh || Math.abs(b.dayPhase - this.day) > 0.04 || (this.stir > 0 && this.wait <= 0);
    const every = this.mode === "full" ? 1 : 2;
    const live = this.live !== null && !b.showcase && this.frame % every === 0;
    u.uWet.value.z = this.live && !b.showcase ? 1 : 0;
    if (!still && !live) return;
    this.views.length = 0;
    for (const v of views) this.views.push(v);
    const r = b.renderer;
    const was = r.getRenderTarget();
    const { autoClear } = r;
    const { background } = b.scene;
    const sm = r.shadowMap;
    const { needsUpdate } = sm;
    const alpha = r.getClearAlpha();
    r.getClearColor(COL);
    const clear = COL.getHex();
    try {
      sm.needsUpdate = false; // the battle frame draws it, through its own camera
      b.scene.background = null;
      r.setClearColor(0, 0);
      setOutlinesVisible(false);
      if (still) {
        this.turn = turn;
        this.day = b.dayPhase;
        this.wait = 0.2;
        this.drawStill();
        u.tStill.value = this.still?.texture ?? none;
        u.tGlow.value = this.glow?.texture ?? none;
        u.uTurn.value = turn;
        u.uWet.value.x = this.still ? 1 : 0;
        u.uWet.value.y = this.glow ? 1 : 0;
      }
      if (live && this.turn) {
        this.drawLive();
        u.tLive.value = this.live!.texture;
      }
    } finally {
      setOutlinesVisible(outlinesEnabled());
      b.scene.background = background;
      r.setClearColor(clear, alpha);
      sm.needsUpdate = needsUpdate;
      r.autoClear = autoClear;
      r.setRenderTarget(was);
    }
  }

  dispose(): void {
    for (const t of [this.still, this.glow, this.live, this.puddle]) t?.dispose();
    this.streaks.dispose();
    this.drops?.dispose(); // (its geometry and material go with the arena group)
    this.streaks.geometry.dispose();
    this.streaks.material.dispose();
    this.smear.material.dispose();
    const u = MIRROR_UNIFORMS;
    u.tStill.value = u.tGlow.value = u.tLive.value = u.tPuddle.value = none;
    u.uWet.value.set(0, 0, 0, 0);
  }
}

const MIRRORS = new WeakMap<Battle3D, Mirror>();

/**
 * The arena's mirror, made with the set: `spots` are the lights build.ts
 * placed; a street's own (arenaGroup.userData.lights) join them.
 */
export function buildMirror(b: Battle3D, spots: readonly MirrorLight[]): void {
  MIRRORS.get(b)?.dispose();
  const street = (b.arenaGroup.userData.lights ?? []) as readonly MirrorLight[];
  const extra = street.filter((l) => !spots.some((s) => Math.abs(s.x - l.x) + Math.abs(s.y - l.y) + Math.abs(s.z - l.z) < 0.5));
  MIRRORS.set(b, new Mirror(b, [...spots, ...extra.map((l) => ({ ...l, backdrop: true }))]));
}

/** Redraw what stands still (a tower cracked, fell or came up; the lights changed). */
export function mirrorDirty(b: Battle3D): void {
  MIRRORS.get(b)?.dirty();
}

/** Before each battle frame (scene3d.ts render). */
export function drawMirror(b: Battle3D, views: Iterable<EntityView>, dt: number): void {
  MIRRORS.get(b)?.draw(views, dt);
}

export function disposeMirror(b: Battle3D): void {
  MIRRORS.get(b)?.dispose();
  MIRRORS.delete(b);
}
