/**
 * The living sky: the light rig, the sky dome, the per-frame day-to-night
 * grade of sky, lights and glow materials, the overtime lightning, and
 * ambient bird flyovers.
 *
 * The battle camera is orthographic and looks down at ~49 degrees, so a
 * world-anchored sky would only ever show its underside. The sky is a
 * painted plane carried in front of the camera instead, drawn first and
 * without depth: zenith at the top of the screen, the horizon just above
 * the backdrop's far wall, a fog-matched band below it, and slow toy clouds
 * between them. gradeSky retints it in place. Night-native looks (souk,
 * medina, copper) add a moon and stars, and every look gets them as the
 * living sky reaches night.
 */
import * as THREE from "three";
import { BRIDGE_XS, RIVER_Y } from "../../game/arena";
import * as quality from "../quality";
import type { Battle3D } from "../scene3d";
import type { ArenaLook } from "../arenaLooks";
import { LOOK, toWorld } from "./common";
import { startFlock } from "./arena/life";
import { duskRamp, lampsFrom } from "./arena/lamplight";
import { gradeFilm } from "./post";
import { LANTERN_FLARE_GAIN, LANTERN_FLARE_SEC, flourishEnvelope } from "./arena/flourish";

// gradeSky scratch colours (no per-frame allocation).
const SKY = new THREE.Color();
const NIGHT = new THREE.Color();
const MOON_HEMI = new THREE.Color(0x4a5a9a);
const MOON_GROUND = new THREE.Color(0x141a30);
const SUNSET = new THREE.Color(0xffb070);
const MOON = new THREE.Color(0x8fa8ff);
const WHITE = new THREE.Color(0xffffff);
const ZEN = new THREE.Color();
const HOR = new THREE.Color();
const FOG = new THREE.Color();
const NIGHT_ZEN = new THREE.Color();
const NIGHT_HOR = new THREE.Color();
const FWD = new THREE.Vector3();
const UPV = new THREE.Vector3();
const DUSK_TOP = new THREE.Color();
const DUSK_HOR = new THREE.Color();
const DUSK_HAZE = new THREE.Color();

/**
 * Ramadan's warm dusk (S50, Golden Age, while Battle3D.festive is on): the
 * sky, its haze and the far fog turn toward an evening of deep violet over
 * apricot, the lanterns are lit as at dusk, and the sun takes some of the
 * sunset's amber. The board's light keeps its daylight brightness: the sun's
 * colour turns, its luminance is kept (rigAt), the hemisphere and fill do
 * not change, so the court is exactly as bright and every team colour reads
 * as by day (arena.test.ts checks every Golden look). The living sky still
 * runs: the night comes over the dusk as the match goes on. It brings no
 * moon or stars of its own; the moon is round in both editions, so no
 * crescent ever hangs among the lanterns.
 */
export const FESTIVE_DUSK = {
  /** The zenith: a deep evening violet. */
  top: 0x3a3478,
  /** The horizon glow: apricot. */
  horizon: 0xf4a679,
  /** The haze and far fog: a dusky rose. */
  haze: 0xd59c8a,
  /** How far a day look's sky turns to dusk. */
  amount: 0.75,
  /** How far a night-native look's sky turns (souk, copper, medina: already evening). */
  nightNativeAmount: 0.3,
  /** The sun's colour as at this day phase (its brightness kept). */
  sunPhase: 0.3,
  /** The sky's fill turns this share toward an evening violet (its brightness kept): violet shade, amber light. */
  hemi: 0x9a86d8,
  hemiShare: 0.25,
  /** The strength of the lantern pools and lit windows, as at this day phase (lightPools.ts); every lamp burns (lamplight.ts eveningAt). */
  poolPhase: 0.55,
} as const;
const DUSK_HEMI = new THREE.Color(FESTIVE_DUSK.hemi);

/** How far the sky turns to dusk for this look while Ramadan's decorations are up. */
export function duskAmount(look: ArenaLook, festive: boolean): number {
  if (!festive) return 0;
  return look.nightPools ? FESTIVE_DUSK.nightNativeAmount : FESTIVE_DUSK.amount;
}

/**
 * THE light rig (art bible section 5). Every package reads light from here;
 * nobody hard-codes a light direction.
 *
 * The sun comes from the player's left at about 50 degrees, warm, and stands
 * a little toward the camera (z > 0): the faces the camera sees (tower
 * walls, troop fronts) take the sun in the ramp's middle band instead of
 * falling into their own shadow, and shadows fall to the right, slightly up
 * the screen. The bible's "lower right" needs the sun behind the board,
 * which put every camera-facing wall in shade (measured at 45-52% of its
 * art/base brightness; notes/features/art-stage.md has the numbers).
 * A hemisphere (cool sky, look-tinted ground) fills, a cool back rim
 * separates troops from the floor, and a low fill from the camera side
 * lifts the camera-facing faces more than the floor.
 */
export const LIGHT_RIG = {
  /** Where the sun stands (world units from the origin; only the direction matters). */
  sunPosition: new THREE.Vector3(-12.6, 15.2, 3.5),
  /** Daylight sun strength (the living sky dims it toward night). */
  sunIntensity: 1.7,
  /** The warm daylight colour looks default to. */
  sunColor: 0xffedc8,
  rimColor: 0x9fc4ff,
  rimIntensity: 0.45,
  rimPosition: new THREE.Vector3(8, 10, -14),
  fillIntensity: 0.5,
  /** Low over the camera's shoulder: lights walls and fronts, grazes the floor. */
  fillPosition: new THREE.Vector3(2, 4, 14),
} as const;

/** Unit vector toward the sun (for blob-shadow offsets and painted shading). */
export const SUN_DIRECTION = LIGHT_RIG.sunPosition.clone().normalize();

/** Ground offset of a shadow per world unit of height (x, z): shadows fall away from the sun. */
export const SHADOW_SLOPE = new THREE.Vector2(-SUN_DIRECTION.x / SUN_DIRECTION.y, -SUN_DIRECTION.z / SUN_DIRECTION.y);

const SUN_INTENSITY = LIGHT_RIG.sunIntensity;

/**
 * Night-native sets (souk, medina, copper) light the court like the town
 * around it: a softer sun turned toward moonlight and a cooler sky fill,
 * from the first second (the court was graded like noon inside a dark
 * town). Their floors are painted about 30% darker too (arenaLooks), so
 * the lantern pools read and the units stay the brightest thing.
 */
export const NIGHT_NATIVE_LIGHT = {
  /** Share of the sun's daylight strength kept. */
  sun: 0.8,
  /** How far the sun's colour and the hemisphere start toward moonlight. */
  sunToMoon: 0.3,
  hemiToMoon: 0.3,
} as const;

/**
 * How the board's own light changes toward night (S01). The night's mood
 * lives in the sky, the fog, the far silhouettes, the moon and stars, the
 * lanterns and their pools. The board and the troops on it only cool
 * toward moonlight and lose a little light: the light's colour turns, its
 * brightness (luminance) is kept, then dimmed by the share below, so on
 * screen they keep at least three quarters of their day brightness
 * (arena.test.ts checks every look) and a child can still tell whose troops
 * are where in overtime. Before this the floor fell to about 40%.
 */
export const NIGHT_RIG = {
  /** Share of the way the hemisphere's colours turn to moonlight at full night. */
  hemiToMoon: 0.35,
  /** Share of the hemisphere's brightness lost at full night. */
  hemiDim: 0.3,
  /** Share of the way the sun turns from the sunset amber to moonlight. */
  sunToMoon: 0.4,
  /** Share of the sun's brightness lost at full night. */
  sunDim: 0.32,
  /** Share of the fill light lost at full night. */
  fillDim: 0.3,
} as const;

/** The board's light rig at a day phase (0 day .. 1 night), without the lightning. */
export interface RigState {
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemiIntensity: number;
  sunColor: THREE.Color;
  sunIntensity: number;
  fillColor: THREE.Color;
  fillIntensity: number;
}

// rigAt scratch (it runs every frame).
const DAY_HEMI = new THREE.Color();
const DAY_SUN = new THREE.Color();

/** The sun's colour at phase `p`: warm daylight -> amber sunset (mid) -> part of the way to moonlight. */
function sunColorAt(look: ArenaLook, p: number, out: THREE.Color): THREE.Color {
  if (p < 0.5) out.set(look.sun).lerp(SUNSET, p * 2);
  else out.copy(SUNSET).lerp(MOON, (p - 0.5) * 2 * NIGHT_RIG.sunToMoon);
  if (look.nightPools) out.lerp(MOON, NIGHT_NATIVE_LIGHT.sunToMoon * (1 - p));
  return out;
}

/**
 * The look's light rig at day phase `p`, written into `out` (gradeSky and the
 * night tests share it). `festive`: Ramadan's dusk (S50) warms the sun's
 * colour as at FESTIVE_DUSK.sunPhase; its brightness stays the day's.
 */
export function rigAt(look: ArenaLook, p: number, out: RigState = newRig(), festive = false): RigState {
  const nn = look.nightPools;
  // Hemisphere: cools toward a moonlit blue at the day's brightness, then dims a little.
  const base = nn ? NIGHT_NATIVE_LIGHT.hemiToMoon : 0;
  DAY_HEMI.set(look.hemiSky).lerp(MOON_HEMI, base);
  const hemiMoon = base + (1 - base) * p * NIGHT_RIG.hemiToMoon;
  out.hemiSky.set(look.hemiSky);
  if (festive) out.hemiSky.lerp(DUSK_HEMI, FESTIVE_DUSK.hemiShare * (1 - p));
  out.hemiSky.lerp(MOON_HEMI, hemiMoon);
  out.hemiGround.set(look.hemiGround).lerp(MOON_GROUND, hemiMoon);
  out.hemiIntensity = look.hemiIntensity * keepLum(DAY_HEMI, out.hemiSky) * (1 - NIGHT_RIG.hemiDim * p);
  // Sun: turns amber at sunset, then toward moonlight, at the day's brightness, then dims.
  sunColorAt(look, 0, DAY_SUN);
  sunColorAt(look, festive ? Math.max(p, FESTIVE_DUSK.sunPhase) : p, out.sunColor);
  out.sunIntensity = SUN_INTENSITY * (nn ? NIGHT_NATIVE_LIGHT.sun : 1) * keepLum(DAY_SUN, out.sunColor) * (1 - NIGHT_RIG.sunDim * p);
  out.fillColor.set(look.fill);
  out.fillIntensity = LIGHT_RIG.fillIntensity * (1 - NIGHT_RIG.fillDim * p);
  return out;
}

/** The intensity factor that gives colour `now` the luminance of colour `day`. */
function keepLum(day: THREE.Color, now: THREE.Color): number {
  return lum(day) / Math.max(1e-3, lum(now));
}

function newRig(): RigState {
  return {
    hemiSky: new THREE.Color(),
    hemiGround: new THREE.Color(),
    hemiIntensity: 0,
    sunColor: new THREE.Color(),
    sunIntensity: 0,
    fillColor: new THREE.Color(),
    fillIntensity: 0,
  };
}

const RIG_NOW = newRig();
const RIM_COLOR = new THREE.Color(LIGHT_RIG.rimColor);
const DIR = new THREE.Vector3();

/** Linear luminance of a colour (Rec. 709 weights; three's colours are linear). */
function lum(c: THREE.Color): number {
  return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
}

/** three's toon ramp without a gradient map (the floor's): 0.7 in shade, 1 lit. */
export function floorRamp(dotNL: number): number {
  return dotNL * 0.5 + 0.5 < 0.7 ? 0.7 : 1;
}

/**
 * The light (linear luminance) a surface facing `normal` gets from a rig:
 * the hemisphere, plus the sun, back rim and fill through a toon `ramp`
 * (no shadow). The number the lit albedo is multiplied by (before 1/pi).
 */
export function rigIrradiance(rig: RigState, normal: THREE.Vector3, ramp: (dotNL: number) => number): number {
  const up = normal.y * 0.5 + 0.5;
  const hemi =
    (lum(rig.hemiGround) + (lum(rig.hemiSky) - lum(rig.hemiGround)) * up) * rig.hemiIntensity;
  const sun = ramp(normal.dot(DIR.copy(LIGHT_RIG.sunPosition).normalize())) * lum(rig.sunColor) * rig.sunIntensity;
  const rim = ramp(normal.dot(DIR.copy(LIGHT_RIG.rimPosition).normalize())) * lum(RIM_COLOR) * LIGHT_RIG.rimIntensity;
  const fill = ramp(normal.dot(DIR.copy(LIGHT_RIG.fillPosition).normalize())) * lum(rig.fillColor) * rig.fillIntensity;
  return hemi + sun + rim + fill;
}

/** Sky layout in camera-up units: where the fog band ends, the horizon, the zenith. */

const DOME_CENTRE_U = 14.8;
const HORIZON_AT = 1.6;
const ZENITH_AT = 6;
const DOME_HEIGHT = 24;
const DOME_WIDTH = 84;
const DOME_DISTANCE = 70;
/** How fast the near clouds slide by (camera units a second); the far ones at half that. */
export const SKY_DRIFT = 0.16;

interface SkyRig {
  group: THREE.Group;
  dome: THREE.ShaderMaterial;
  stars: THREE.ShaderMaterial;
  moon: THREE.ShaderMaterial;
  starPoints: THREE.Points;
  moonMesh: THREE.Mesh;
  /** Last graded state (phase, flash), to skip unchanged frames. */
  key: number;
  time: number;
  bridgeLights: THREE.PointLight[];
}
const RIGS = new WeakMap<Battle3D, SkyRig>();

const DOME_VERT = /* glsl */ `
  varying vec2 vP;
  void main() {
    vP = position.xy;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
/**
 * The sky, painted per pixel: a clean ramp from the haze over the far wall
 * through the horizon to the zenith, a warm glow where the sun stands, and
 * two layers of round toy clouds (five balls on a flat base) with a lit rim
 * toward the sun and a cool belly. Only the sky's own strip is drawn; below
 * it the clear colour is the same haze.
 */
const DOME_FRAG = /* glsl */ `
  uniform vec3 uFog;
  uniform vec3 uHor;
  uniform vec3 uZen;
  uniform vec3 uLit;
  uniform vec3 uBelly;
  uniform vec4 uGlow;
  uniform float uDrift;
  uniform float uFar;
  varying vec2 vP;
  float h1(float n) { return fract(sin(n * 91.3458) * 47453.5453); }
  float puffs(vec2 p) {
    float d = length(p - vec2(0.02, 0.34)) - 0.5;
    d = min(d, length(p - vec2(-0.56, 0.2)) - 0.36);
    d = min(d, length(p - vec2(0.6, 0.22)) - 0.38);
    d = min(d, length(p - vec2(-1.02, 0.08)) - 0.22);
    d = min(d, length(p - vec2(1.06, 0.09)) - 0.24);
    return max(d, -p.y);
  }
  void clouds(inout vec3 col, float cell, float size, float low, float high, float seed, float speed, float alpha) {
    float x = vP.x - uDrift * speed;
    float i = floor(x / cell);
    float a = h1(i + seed);
    if (a < 0.22) return;
    vec2 c = vec2((i + 0.5 + (h1(i + seed + 3.1) - 0.5) * 0.4) * cell, mix(low, high, h1(i + seed + 7.7)));
    float s = size * (0.65 + 0.6 * a);
    vec2 q = (vec2(x, vP.y) - c) / (s * vec2(1.0, 0.82));
    float px = 0.06 / s;
    float d = puffs(q);
    float cover = smoothstep(px, -px, d);
    if (cover <= 0.0) return;
    float rim = smoothstep(-px, px * 2.0, puffs(q + vec2(-0.1, 0.13)));
    vec3 c3 = mix(uBelly, uLit, clamp(0.25 + q.y * 0.8 + rim * 0.55, 0.0, 1.0));
    col = mix(col, c3, cover * alpha * smoothstep(0.0, 0.16, q.y + 0.04));
  }
  void main() {
    float u = vP.y;
    vec3 col = mix(uFog, uHor, smoothstep(0.0, ${HORIZON_AT.toFixed(1)}, u));
    float z = clamp((u - ${HORIZON_AT.toFixed(1)}) / ${(ZENITH_AT - HORIZON_AT).toFixed(1)}, 0.0, 1.0);
    col = mix(col, uZen, pow(z, 0.8));
    vec2 g = (vP - vec2(-5.0, 2.6)) * vec2(0.16, 0.3);
    col += uGlow.rgb * uGlow.a * exp(-dot(g, g) * 1.6);
    if (uFar > 0.0) clouds(col, 4.6, 0.62, 1.5, 2.6, 11.0, 0.5, 0.6);
    clouds(col, 7.4, 1.25, 2.4, 4.9, 37.0, 1.0, 0.92);
    gl_FragColor = vec4(col, 1.0);
  }
`;
const STAR_VERT = /* glsl */ `
  uniform float uTime;
  uniform float uIntensity;
  uniform float uPx;
  attribute vec2 aStar;
  varying float vA;
  void main() {
    vA = uIntensity * (0.45 + 0.55 * (0.5 + 0.5 * sin(uTime * (0.8 + aStar.y * 2.2) + aStar.x * 40.0)));
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = max(1.0, (0.05 + aStar.y * 0.07) * uPx);
  }
`;
const STAR_FRAG = /* glsl */ `
  varying float vA;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    float a = pow(max(0.0, 1.0 - d), 2.0) * vA;
    gl_FragColor = vec4(vec3(1.0, 0.97, 0.88) * a * 1.4, a);
  }
`;
const MOON_VERT = /* glsl */ `
  varying vec2 vP;
  void main() {
    vP = position.xy;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
/**
 * The moon's grey seas: x, y, how far out each fades and where it is full,
 * and how dark. Small, round and scattered over the whole face, so it always
 * reads as a full moon (ornaments.test.ts: no side of it is ever in shadow).
 */
export const MOON_SEAS: readonly (readonly [x: number, y: number, from: number, to: number, dark: number])[] = [
  [-0.24, 0.2, 0.3, 0.12, 1],
  [0.14, 0.3, 0.24, 0.08, 1],
  [0.22, -0.16, 0.24, 0.08, 0.8],
  [-0.26, -0.26, 0.2, 0.06, 0.7],
];
const MOON_FRAG = /* glsl */ `
  uniform float uIntensity;
  uniform vec3 uColor;
  varying vec2 vP;
  void main() {
    float r = 0.8;
    float d = length(vP);
    float moon = smoothstep(r, r - 0.04, d);
    // Grey seas on a pale face, a soft limb: a moon, not a small sun (it stays under the bloom line).
    float seas = ${MOON_SEAS.map(([x, y, from, to, k]) => `${k.toFixed(2)} * smoothstep(${from.toFixed(2)}, ${to.toFixed(2)}, length(vP - vec2(${x.toFixed(2)}, ${y.toFixed(2)})))`).join(" + ")};
    float face = 0.86 - 0.2 * min(1.0, seas) - 0.16 * smoothstep(0.45, 1.0, d / r);
    float halo = exp(-max(0.0, d - r * 0.6) * 2.2) * 0.4;
    vec3 col = uColor * moon * face + uColor * vec3(0.7, 0.82, 1.1) * halo * 0.6 * (1.0 - moon);
    float a = max(moon, halo) * uIntensity;
    gl_FragColor = vec4(col * uIntensity, a);
  }
`;

function buildSkyRig(b: Battle3D): SkyRig {
  const group = new THREE.Group();
  group.name = "sky";
  // One plane across the top of the view; below it the clear colour goes on.
  const geo = new THREE.PlaneGeometry(DOME_WIDTH, DOME_HEIGHT);
  geo.translate(0, DOME_HEIGHT / 2, 0);
  const domeMat = new THREE.ShaderMaterial({
    uniforms: {
      uFog: { value: new THREE.Color() },
      uHor: { value: new THREE.Color() },
      uZen: { value: new THREE.Color() },
      uLit: { value: new THREE.Color() },
      uBelly: { value: new THREE.Color() },
      uGlow: { value: new THREE.Vector4() },
      uDrift: { value: 0 },
      uFar: { value: 1 },
    },
    vertexShader: DOME_VERT,
    fragmentShader: DOME_FRAG,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  const dome = new THREE.Mesh(geo, domeMat);
  dome.renderOrder = -1000;
  dome.frustumCulled = false;
  dome.name = "sky dome";
  group.add(dome);

  // Stars across the top band (camera-aligned, so always "up").
  const count = 70;
  const sp = new Float32Array(count * 3);
  const sa = new Float32Array(count * 2);
  let s = 1234567;
  const rand = (): number => {
    s = (Math.imul(s, 1103515245) + 12345) >>> 0;
    return s / 4294967296;
  };
  for (let i = 0; i < count; i++) {
    sp[i * 3] = (rand() - 0.5) * 30;
    sp[i * 3 + 1] = 1.2 + rand() * 10;
    sp[i * 3 + 2] = 40;
    sa[i * 2] = rand();
    sa[i * 2 + 1] = rand();
  }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute("position", new THREE.BufferAttribute(sp, 3));
  sg.setAttribute("aStar", new THREE.BufferAttribute(sa, 2));
  const stars = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uIntensity: { value: 0 }, uPx: { value: 20 } },
    vertexShader: STAR_VERT,
    fragmentShader: STAR_FRAG,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
  const starPoints = new THREE.Points(sg, stars);
  starPoints.renderOrder = -999;
  starPoints.frustumCulled = false;
  group.add(starPoints);

  // The moon: a full moon in both editions (owner rule: no crescent is
  // drawn anywhere, so the Golden Age sky shows a round moon too).
  const moon = new THREE.ShaderMaterial({
    uniforms: {
      uIntensity: { value: 0 },
      uColor: { value: new THREE.Color(0xf4f1e6) },
    },
    vertexShader: MOON_VERT,
    fragmentShader: MOON_FRAG,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
  const moonMesh = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.2), moon);
  moonMesh.position.set(0.3, 19.0 - DOME_CENTRE_U, 41);
  moonMesh.renderOrder = -998;
  moonMesh.frustumCulled = false;
  group.add(moonMesh);

  b.scene.add(group);
  return { group, dome: domeMat, stars, moon, starPoints, moonMesh, key: -1, time: 0, bridgeLights: [] };
}

/** The sky colour as the clear colour (fog follows it in camera.ts), plus the dome. */
export function initSky(b: Battle3D): void {
  b.scene.background = new THREE.Color(LOOK.sky);
  RIGS.set(b, buildSkyRig(b));
}

/** Re-sky a new arena look. */
export function applyLookSky(b: Battle3D): void {
  (b.scene.background as THREE.Color).set(LOOK.sky);
  const rig = RIGS.get(b);
  if (rig) rig.key = -1;
}

/** The quality level index, from the quality module when it exports one. */
function qualityIndex(b: Battle3D): number {
  const q = quality as unknown as { qualityIndex?: () => number; currentQualityIndex?: () => number };
  const f = q.qualityIndex ?? q.currentQualityIndex;
  return typeof f === "function" ? f() : b.quality.index;
}

export function buildLights(b: Battle3D): void {
  b.hemi = new THREE.HemisphereLight(LOOK.hemiSky, LOOK.hemiGround, LOOK.hemiIntensity);
  b.lightGroup.add(b.hemi);
  const sun = new THREE.DirectionalLight(LOOK.sun, SUN_INTENSITY);
  b.sun = sun;
  // The sun over the board's left, a little toward the camera: tops and left
  // faces lit, camera-facing faces in the middle band, right-hand faces in
  // cool shade, and every tower and troop throws a soft shadow to the right.
  sun.position.copy(LIGHT_RIG.sunPosition);
  sun.castShadow = true;
  const mobile =
    b.container.clientWidth < 720 || window.matchMedia("(pointer: coarse)").matches;
  const shadowSize = mobile ? 1024 : 2048;
  sun.shadow.mapSize.set(shadowSize, shadowSize);
  // The shadow frustum's vertical axis lies along the board's length, so the
  // map's texels are spent on the court instead of its diagonal.
  sun.shadow.camera.up.set(0, 0, -1);
  sun.shadow.camera.left = -15;
  sun.shadow.camera.right = 15;
  sun.shadow.camera.top = 23;
  sun.shadow.camera.bottom = -21;
  sun.shadow.camera.near = 2;
  sun.shadow.camera.far = 60;
  sun.shadow.radius = 1.5; // a clear edge with a hair of softness: a shape, not a smudge
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.02;
  b.lightGroup.add(sun);
  // Cool back-rim light to separate troops from the ground and pair
  // with the material rim highlight.
  const backRim = new THREE.DirectionalLight(LIGHT_RIG.rimColor, LIGHT_RIG.rimIntensity);
  backRim.position.copy(LIGHT_RIG.rimPosition);
  b.lightGroup.add(backRim);
  // Low fill from the player's side: camera-facing faces keep their colour.
  const fill = new THREE.DirectionalLight(LOOK.fill, LIGHT_RIG.fillIntensity);
  fill.position.copy(LIGHT_RIG.fillPosition);
  b.fillLight = fill;
  b.lightGroup.add(fill);
  // Top quality only: two short-range lamps warm the bridges at night.
  // They stay in the rig (intensity 0 when off) so no shader recompiles.
  const rig = RIGS.get(b);
  if (rig) {
    rig.bridgeLights = [];
    if (qualityIndex(b) === 0) {
      for (const bx of BRIDGE_XS) {
        const w = toWorld(bx, RIVER_Y);
        const lamp = new THREE.PointLight(LOOK.torch, 0, 5.5, 1.6);
        lamp.position.set(w.x + 1.3, 1.5, 0);
        b.lightGroup.add(lamp);
        rig.bridgeLights.push(lamp);
      }
    }
  }
}

/** Keep the dome in front of the camera, pole along its up axis. */
function followCamera(b: Battle3D, rig: SkyRig): void {
  const cam = b.camera;
  FWD.set(0, 0, -1).applyQuaternion(cam.quaternion);
  UPV.set(0, 1, 0).applyQuaternion(cam.quaternion);
  rig.group.position.copy(cam.position).addScaledVector(FWD, DOME_DISTANCE).addScaledVector(UPV, DOME_CENTRE_U);
  rig.group.quaternion.copy(cam.quaternion);
  // Drawing-buffer pixels per world unit, for star sizes.
  const h = b.renderer.domElement.height || 1;
  rig.stars.uniforms["uPx"].value = h / Math.max(1e-3, cam.top - cam.bottom);
}

/** Night sky colours for the look: a deep zenith and a dim, cool horizon. */
function nightColors(): void {
  NIGHT_ZEN.set(LOOK.nightSky).multiplyScalar(0.6);
  NIGHT_HOR.set(LOOK.nightSky).lerp(HOR.set(LOOK.skyHorizon), 0.22);
}

/** How long the overtime lightning lights the sky (seconds; scene3d.ts starts it). */
export const LIGHTNING_SEC = 0.55;
/** Its light, 0..1, with `left` seconds to go: up quickly, down slowly, once. */
export function lightningSwell(left: number): number {
  return flourishEnvelope(left, LIGHTNING_SEC);
}

/** Per-frame sky/light/lantern grade for the current day phase. */
export function gradeSky(b: Battle3D, dt: number): void {
  const p = b.dayPhase;
  // Ramadan's dusk (S50): the day sky turns toward evening first; night still comes over it.
  const dusk = duskAmount(LOOK, b.festive);
  const sky = SKY.set(LOOK.sky).lerp(DUSK_HAZE.set(FESTIVE_DUSK.haze), dusk).lerp(NIGHT.set(LOOK.nightSky), p);
  (b.scene.background as THREE.Color).copy(sky);
  (b.scene.fog as THREE.Fog).color.copy(sky);
  // The board's lights (rigAt): cooler and a little dimmer toward night,
  // never more than NIGHT_RIG lets them.
  const rig = rigAt(LOOK, p, RIG_NOW, b.festive);
  b.hemi.color.copy(rig.hemiSky);
  b.hemi.groundColor.copy(rig.hemiGround);
  b.hemi.intensity = rig.hemiIntensity;
  b.sun.color.copy(rig.sunColor);
  b.sun.intensity = rig.sunIntensity;
  b.fillLight.intensity = rig.fillIntensity;
  // The film's grade follows the evening (post.ts).
  gradeFilm(b);
  // Lanterns and neon: which burn, and how bright, is the lamp glass's own
  // business (arena/lamplight.ts); here only a phase's lantern flare (Golden Age, arena/flourish.ts): one swell.
  const flare = 1 + LANTERN_FLARE_GAIN * flourishEnvelope(b.flareT, LANTERN_FLARE_SEC);
  b.flareT = Math.max(0, b.flareT - dt);
  for (const g of b.glowMats) g.mat.color.copy(g.base).multiplyScalar(flare);
  // Sheet lightning as overtime begins: one soft swell of light far off,
  // never a flicker (it used to strobe the whole board; light-sensitive
  // children play this).
  const flash = lightningSwell(b.lightningT);
  if (b.lightningT > 0) {
    b.lightningT -= dt;
    (b.scene.background as THREE.Color).lerp(WHITE, 0.45 * flash);
    b.sun.intensity *= 1 + 0.45 * flash;
    b.hemi.intensity *= 1 + 0.35 * flash;
  }

  const sky3 = RIGS.get(b);
  if (!sky3) return;
  sky3.time += dt;
  // The clouds slide by, slower with reduced motion, and rest at the lowest level.
  if (b.quality.level.shadowSize > 0) sky3.dome.uniforms["uDrift"].value += dt * SKY_DRIFT * (b.still ? 0.3 : 1);
  // The small far clouds are left out where every pixel counts (they pay there for the lamps' light).
  sky3.dome.uniforms["uFar"].value = b.quality.level.beams === "none" ? 0 : 1;
  followCamera(b, sky3);
  const nightPlace = lampsFrom(LOOK) >= 1;
  const lit = nightPlace ? 0.7 + 0.3 * duskRamp(p) : duskRamp(p);
  for (const lamp of sky3.bridgeLights) lamp.intensity = qualityIndex(b) === 0 ? (LOOK.band.kind === "neon" ? 1.4 : 3) * lit : 0;
  // Moon and stars: always over the night places, otherwise from dusk.
  const night = nightPlace ? 1 : lit;
  sky3.stars.uniforms["uTime"].value = sky3.time;
  sky3.stars.uniforms["uIntensity"].value = night * (1 - flash);
  sky3.moon.uniforms["uIntensity"].value = night;
  sky3.starPoints.visible = night > 0.01;
  sky3.moonMesh.visible = night > 0.01;

  // Retint the dome only when the phase (or a flash) changed.
  const key = Math.round(p * 1000) + Math.round(flash * 50) * 100000 + (dusk > 0 ? 20000 + Math.round(dusk * 100) : 0);
  if (key === sky3.key) return;
  sky3.key = key;
  nightColors();
  ZEN.set(LOOK.skyTop).lerp(DUSK_TOP.set(FESTIVE_DUSK.top), dusk).lerp(NIGHT_ZEN, p);
  HOR.set(LOOK.skyHorizon).lerp(DUSK_HOR.set(FESTIVE_DUSK.horizon), dusk).lerp(NIGHT_HOR, p);
  FOG.copy(b.scene.background as THREE.Color); // the clear colour under the painted sky: no seam between them
  if (flash) {
    ZEN.lerp(WHITE, 0.4 * flash);
    HOR.lerp(WHITE, 0.45 * flash);
  }
  const u = sky3.dome.uniforms;
  (u["uFog"].value as THREE.Color).copy(FOG);
  (u["uHor"].value as THREE.Color).copy(HOR);
  (u["uZen"].value as THREE.Color).copy(ZEN);
  // Clouds: near white by day, a shade lighter than the sky by night.
  const white = 0.82 - 0.62 * Math.max(p, LOOK.nightPools ? 1 : 0) - 0.3 * dusk;
  (u["uLit"].value as THREE.Color).copy(HOR).lerp(WHITE, Math.max(0.12, white));
  (u["uBelly"].value as THREE.Color).copy(ZEN).lerp(HOR, 0.72);
  // The sun's glow fades with the day.
  const sun = b.sun.color;
  (u["uGlow"].value as THREE.Vector4).set(sun.r, sun.g, sun.b, LOOK.nightPools ? 0 : 0.2 * (1 - p));
}

/** The sky's current horizon colour (for the river's sky tint). */
export function skyHorizon(target: THREE.Color): THREE.Color {
  return target.copy(HOR);
}

/** Ambient bird flyovers keep the sky alive: a small flock now and then, down one side of the field, never in the first moments (arena/life.ts poses it). */
export function updateBirds(b: Battle3D, dt: number): void {
  b.birdTimer -= dt;
  if (b.birdTimer > 0) return;
  // Not over a crowded fight: pale wings there are one more thing to follow.
  if (b.byId.size > 14) {
    b.birdTimer = 3;
    return;
  }
  b.birdTimer = 22 + ((b.waterTime * 7) % 14);
  startFlock(b, b.waterTime);
}
