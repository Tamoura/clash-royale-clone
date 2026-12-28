/**
 * The living mid-band: one plane with a procedural ShaderMaterial (fog and
 * tone-mapping chunks included) instead of a scrolling canvas on a box.
 * look.band.kind picks the mode:
 *
 *  - water: deep in the middle, clear over the shallows, a slow net of
 *    light, streaks and glints, the sky and the far bank reflected, the
 *    bridges' and the island's shade, and foam that washes out from every
 *    shore, pier and the island;
 *  - lava:  plates of cooling crust round a hot current, with HDR cracks
 *    (toneMapped off, so the bloom pass makes them glow);
 *  - ice:   deep clear ice with cracks, bubbles, snow at the shores and a
 *    sheen sweeping across;
 *  - chasm: a dark drop with drifting mist and sparks;
 *  - neon:  dark metal with scanlines and light pulses racing down lanes.
 *
 * Stone bank lips edge both sides. The jungle's waterfall shares the noise.
 */
import * as THREE from "three";
import { ARENA_WIDTH, BRIDGE_XS, RIVER_HALF_WIDTH, RIVER_Y } from "../../../game/arena";
import type { ArenaLook, BandKind } from "../../arenaLooks";
import { toon } from "../../characters3d";
import { toWorld } from "../common";
import { Sculpt, sculptMaterial, tone } from "../views/towerCraft";
import { CLOUD_GLSL, CLOUD_UNIFORM } from "./fieldLight";
import { hashString, parseColor } from "./groundPaint";

const MODES: Record<BandKind, number> = { water: 0, lava: 1, ice: 2, chasm: 3, neon: 4 };
/** Bridge deck half-width (world units) where the water meets the piers. */
const PIER_HALF = 1.05;

const NOISE = /* glsl */ `
  float rHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float rNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(rHash(i), rHash(i + vec2(1.0, 0.0)), u.x),
               mix(rHash(i + vec2(0.0, 1.0)), rHash(i + vec2(1.0, 1.0)), u.x), u.y);
  }
  float rFbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 3; i++) { v += a * rNoise(p); p *= 2.03; a *= 0.5; }
    return v;
  }
  // x: distance to the nearest cell point, y: gap to the second (0 on edges).
  vec2 rVoronoi(vec2 p) {
    vec2 n = floor(p);
    vec2 f = fract(p);
    float d1 = 8.0;
    float d2 = 8.0;
    for (int j = -1; j <= 1; j++) {
      for (int i = -1; i <= 1; i++) {
        vec2 g = vec2(float(i), float(j));
        vec2 o = vec2(rHash(n + g), rHash(n + g + 19.19));
        vec2 r = g + o - f;
        float d = dot(r, r);
        if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) { d2 = d; }
      }
    }
    return vec2(sqrt(d1), sqrt(d2) - sqrt(d1));
  }
`;

const VERT = /* glsl */ `
  #include <common>
  #include <fog_pars_vertex>
  varying vec3 vWorld;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorld = wp.xyz;
    vec4 mvPosition = viewMatrix * wp;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`;

const RIVER_FRAG = /* glsl */ `
  #include <common>
  #include <fog_pars_fragment>
  uniform float uTime;
  uniform float uMode;
  uniform float uHalf;
  uniform float uFoamA;
  uniform float uNight;
  uniform vec3 uDeep;
  uniform vec3 uShallow;
  uniform vec3 uFoam;
  uniform vec3 uGlint;
  uniform vec3 uSky;
  uniform vec2 uPiers[2];
  uniform float uView;
  varying vec3 vWorld;
  ${NOISE}
  ${CLOUD_GLSL}
  void main() {
    vec2 p = vWorld.xz;
    float t = uTime;
    float across = clamp(abs(p.y) / uHalf, 0.0, 1.0);
    float pier = 1e3;
    for (int i = 0; i < 2; i++) pier = min(pier, abs(abs(p.x - uPiers[i].x) - uPiers[i].y));
    vec3 col;
    // The island in the middle (landmarkKit.ts): distance from its kerb.
    float isle = length(vec2(max(abs(p.x) - 2.02, 0.0), p.y)) - 0.7;
    // z toward the camera, whichever end it looks from.
    float near = p.y * uView;
    if (uMode < 0.5) {
      float n1 = rNoise(vec2(p.x * 0.8 - t * 0.35, p.y * 2.4)) * 0.62 + rNoise(vec2(p.x * 1.9 - t * 0.6, p.y * 4.6 + 3.0)) * 0.38;
      float n2 = rNoise(vec2(p.x * 2.6 - t * 0.95, p.y * 5.5 - t * 0.12));
      // Deep in the middle of the channel, clear and light over the shallows.
      float bank = 1.0 - across;
      float shore = min(bank, min(pier, max(isle, 0.0)) * 0.9);
      float shallow = 1.0 - smoothstep(0.04, 0.46, shore + (n1 - 0.5) * 0.3);
      col = mix(uDeep * vec3(0.72, 0.86, 1.0), uShallow, 0.1 + 0.42 * n1);
      col = mix(col, uShallow * 1.12 + vec3(0.0, 0.05, 0.035), shallow * 0.8);
      // Light through the ripples: a slow net of bright lines over the shallows.
      float net = abs(sin(p.x * 2.7 + n2 * 5.0 - t * 0.7) * sin(p.y * 5.4 + n1 * 5.0 + t * 0.45));
      col += uGlint * pow(1.0 - net, 12.0) * (0.03 + 0.12 * shallow) * (1.0 - uNight * 0.6);
      // The sky lies on the far half of the water, the bank under it upside down.
      col = mix(col, uSky, 0.03 + 0.08 * smoothstep(0.2, -0.7, near));
      float ripple = (n2 - 0.5) * 0.3;
      col *= 1.0 - 0.5 * smoothstep(-uHalf * 0.12, -uHalf * 0.72, near + ripple * 0.7);
      // Under the bridges and on their right, where the sun stands behind them: cool shade.
      for (int i = 0; i < 2; i++) {
        float bx = p.x - uPiers[i].x;
        float shade = smoothstep(uPiers[i].y + 0.62, uPiers[i].y + 0.4, bx + ripple) * step(0.0, bx);
        float mirror = smoothstep(uPiers[i].y + 0.3, uPiers[i].y + 0.05, abs(bx) + ripple);
        col *= 1.0 - 0.42 * max(shade, mirror);
      }
      // The island stands on its own reflection.
      col *= 1.0 - 0.4 * smoothstep(0.34, 0.0, isle + ripple * 0.6) * smoothstep(-0.1, 0.4, near);
      // Long streaks of light slide downstream, small glints open and close.
      float streak = smoothstep(0.7, 0.8, rNoise(vec2(p.x * 0.5 - t * 0.5, p.y * 8.0)));
      col = mix(col, uGlint, streak * 0.22 * (1.0 - shallow));
      vec2 gp = vec2(p.x * 2.2 - t * 0.5, p.y * 5.0);
      float gh = rHash(floor(gp));
      vec2 gf = abs(fract(gp) - 0.5) * vec2(1.0, 2.2);
      float open = smoothstep(0.55, 1.0, sin(t * 1.4 + gh * 40.0));
      col = mix(col, vec3(1.0), step(0.72, gh) * open * smoothstep(0.42, 0.1, gf.x + gf.y) * 0.8 * (1.0 - uNight * 0.5));
      // Foam: a bright wavering line on every shore and a thinner one that washes out from it.
      float wob = rNoise(vec2(p.x * 2.6 - t * 0.5, p.y * 3.0)) * 0.12 + rNoise(vec2(p.x * 7.0 - t * 0.9, p.y * 7.0)) * 0.05;
      float edge = min(across > 0.0 ? bank : 1.0, min(pier - 0.02, isle));
      float foam = smoothstep(0.17, 0.09, edge - wob * 0.7 + 0.04);
      float wash = fract(t * 0.16 + floor(p.x * 0.35) * 0.37);
      foam = max(foam, smoothstep(0.05, 0.0, abs(edge - wob - 0.1 - wash * 0.26)) * (1.0 - wash) * 0.75);
      foam *= 0.72 + 0.28 * n2;
      col = mix(col, uFoam, clamp(foam * (0.55 + uFoamA * 0.75), 0.0, 1.0));
      col *= 1.0 - cloudAt(vWorld.xz) * 0.6;
      // The far bank's earth wall shows above the waterline: the river sits below the grass.
      float wall = smoothstep(-uHalf * 0.8, -uHalf * 0.84, near);
      vec3 earth = mix(vec3(0.085, 0.055, 0.03), vec3(0.24, 0.16, 0.085), smoothstep(-uHalf * 0.84, -uHalf, near));
      earth *= 0.8 + 0.36 * rNoise(vec2(p.x * 5.0, p.y * 11.0));
      col = mix(col, earth, wall);
    } else if (uMode < 1.5) {
      // Slow plates of cooling crust, thick at the shores, a hot current down
      // the middle: only the cracks and the current glow.
      vec2 q = vec2(p.x * 0.8 - t * 0.12, p.y * 1.5);
      vec2 v = rVoronoi(q * 1.4 + rNoise(q * 1.6) * 0.5);
      float crustN = rFbm(q * 1.1 + t * 0.04);
      float shore = min(1.0 - across, min(pier * 0.8, max(isle, 0.0)));
      float flow = smoothstep(0.12, 0.62, shore + (crustN - 0.5) * 0.35);
      float cool = smoothstep(0.03, 0.2 - 0.1 * flow, v.y);
      float pulse = 0.75 + 0.25 * sin(t * 1.1 + crustN * 9.0);
      vec3 hot = uShallow * (1.5 + 1.0 * pulse) + vec3(0.25, 0.16, 0.0) * flow;
      vec3 crust = mix(uDeep * 0.35, uShallow * vec3(0.62, 0.42, 0.3), flow * (0.35 + 0.65 * crustN));
      crust *= 1.0 + 0.5 * smoothstep(0.5, 0.05, v.x);
      col = mix(hot, crust, cool);
      col += uShallow * smoothstep(0.1, 0.0, abs(shore - 0.07)) * 0.55;
    } else if (uMode < 2.5) {
      // Clear ice, deep blue in the middle, with long cracks, frost and
      // blown snow at the shores and a soft sheen crossing it.
      vec2 v = rVoronoi(p * vec2(0.8, 1.3) + 3.7 + rNoise(p * 1.7) * 0.35);
      float crack = 1.0 - smoothstep(0.0, 0.035, v.y);
      float fr = rFbm(p * 2.2);
      float shore = min(1.0 - across, min(pier, max(isle, 0.0)));
      col = mix(uDeep * vec3(0.5, 0.68, 0.85), uShallow, clamp(0.02 + fr * 0.4 + 0.6 * smoothstep(0.6, 0.05, shore), 0.0, 1.0));
      col = mix(col, uSky, 0.12);
      col *= 1.0 - 0.3 * smoothstep(-uHalf * 0.1, -uHalf * 0.8, near);
      col *= 1.0 + 0.1 * (1.0 - smoothstep(0.03, 0.12, v.y)) - 0.12 * smoothstep(0.1, 0.0, abs(v.y - 0.07));
      col = mix(col, vec3(1.0), crack * 0.55);
      float bubble = smoothstep(0.16, 0.1, length(fract(p * 3.0) - 0.5 - (rHash(floor(p * 3.0)) - 0.5) * 0.5)) * step(0.8, rHash(floor(p * 3.0) + 5.0));
      col = mix(col, vec3(1.0), bubble * 0.35);
      float sweep = fract(p.x * 0.05 + p.y * 0.06 - t * 0.05);
      col += vec3(0.85, 0.93, 1.0) * smoothstep(0.0, 0.07, sweep) * (1.0 - smoothstep(0.07, 0.2, sweep)) * 0.22;
      col = mix(col, vec3(0.74, 0.82, 0.9), smoothstep(0.24, 0.1, shore + (fr - 0.5) * 0.3) * 0.85);
      col *= 1.0 - cloudAt(vWorld.xz) * 0.6;
    } else if (uMode < 3.5) {
      float depth = 1.0 - across;
      col = mix(uShallow * 0.55, uDeep * 0.1, smoothstep(0.0, 0.75, depth));
      float mist = rFbm(vec2(p.x * 0.5 - t * 0.12, p.y * 1.6 + t * 0.05));
      col += uGlint * smoothstep(0.45, 0.85, mist) * 0.5 * depth;
      float spark = step(0.988, rHash(floor(p * vec2(6.0, 10.0)) + floor(t * 2.0)));
      col += uGlint * spark * depth;
      col = mix(col, uShallow, smoothstep(0.85, 1.0, across) * 0.6);
    } else {
      col = uDeep * (0.8 + 0.25 * rFbm(p * 1.5));
      col *= 0.86 + 0.14 * (0.5 + 0.5 * sin(p.y * 36.0));
      float lane = abs(fract(p.y * 1.5) - 0.5);
      float pulse = fract(p.x * 0.08 - t * 0.25 + floor(p.y * 1.5) * 0.37);
      float line = 1.0 - smoothstep(0.0, 0.035, abs(lane - 0.45));
      col += uGlint * line * (0.25 + 1.8 * smoothstep(0.85, 1.0, pulse));
      col += uFoam * smoothstep(0.86, 1.0, across) * 1.3;
      col += uFoam * (1.0 - smoothstep(0.0, 0.12, pier)) * 1.2;
    }
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`;

const FALLS_FRAG = /* glsl */ `
  #include <common>
  #include <fog_pars_fragment>
  uniform float uTime;
  uniform vec3 uShallow;
  uniform vec3 uFoam;
  varying vec2 vUv;
  ${NOISE}
  void main() {
    float n = rFbm(vec2(vUv.x * 7.0, vUv.y * 2.0 + uTime * 1.6));
    float streak = smoothstep(0.45, 0.75, rNoise(vec2(vUv.x * 18.0, vUv.y * 3.0 + uTime * 2.4)));
    vec3 col = mix(uShallow, uFoam, clamp(n * 0.6 + streak * 0.5, 0.0, 1.0));
    col = mix(col, uFoam, smoothstep(0.15, 0.0, vUv.y) * 0.9);
    float edge = smoothstep(0.0, 0.12, vUv.x) * smoothstep(1.0, 0.88, vUv.x);
    gl_FragColor = vec4(col, 0.92 * edge);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`;

const colorOf = (css: string): THREE.Color => {
  const c = parseColor(css);
  return new THREE.Color().setRGB(c[0], c[1], c[2], THREE.SRGBColorSpace);
};

export interface RiverHandle {
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
}

/** The band plane and its bank lips, added to `parent`. */
export function buildRiver(parent: THREE.Object3D, look: ArenaLook): RiverHandle {
  const kind = look.band.kind;
  const fill = colorOf(look.band.fill);
  const deep = fill.clone().multiplyScalar(kind === "lava" ? 0.18 : kind === "ice" ? 0.42 : kind === "water" ? 0.42 : 0.55);
  const shallow = fill.clone().lerp(new THREE.Color(1, 1, 1), kind === "lava" || kind === "neon" ? 0 : kind === "water" ? 0.1 : 0.18);
  const piers = BRIDGE_XS.map((bx) => new THREE.Vector2(toWorld(bx, RIVER_Y).x, PIER_HALF));
  const material = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([
      THREE.UniformsLib.fog,
      {
        uTime: { value: 0 },
        uMode: { value: MODES[kind] },
        uHalf: { value: RIVER_HALF_WIDTH },
        uFoamA: { value: look.band.foamOpacity },
        uNight: { value: 0 },
        uDeep: { value: deep },
        uShallow: { value: shallow },
        uFoam: { value: new THREE.Color(look.band.foam) },
        uGlint: { value: new THREE.Color(look.band.glint) },
        uSky: { value: new THREE.Color(look.skyHorizon) },
        uPiers: { value: piers },
        uView: { value: 1 },
      },
    ]),
    vertexShader: VERT,
    fragmentShader: RIVER_FRAG,
    fog: true,
  });
  material.uniforms.uCloud = CLOUD_UNIFORM; // shared with the ground (fieldLight.ts)
  // Lava's cracks are HDR: skip tone mapping so the bloom pass catches them.
  material.toneMapped = kind !== "lava" && kind !== "neon";
  // Classic looks: the stream runs on past the kerb, out through the trees.
  const span = ARENA_WIDTH + (look.islamic ? 0.6 : 46);
  const geo = new THREE.PlaneGeometry(span, RIVER_HALF_WIDTH * 2 + 0.3, 1, 1);
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, material);
  mesh.name = "river";
  mesh.position.set(0, 0.03, 0);
  mesh.userData.noBatch = true;
  parent.add(mesh);

  // Bank lips by band kind (the floor paint bakes their banks and AO):
  // dressed stone over water, basalt over lava, snow over ice, a rocky cliff
  // edge over a chasm and a chrome kerb over neon.
  // Golden Age canals: a glazed turquoise tile coping.
  const lipColor = look.islamic && kind === "water" ? 0x1aa3a0 : (LIP_COLOR[kind] ?? look.edging);
  for (const side of [-1, 1]) {
    const lip = new THREE.Mesh(new THREE.BoxGeometry(span, 0.16, 0.22), toon(lipColor));
    lip.position.set(0, 0.05, side * (RIVER_HALF_WIDTH + 0.1));
    lip.receiveShadow = true;
    lip.name = "bank lip";
    parent.add(lip);
  }
  buildRiverDecor(parent, look);
  return { mesh, material };
}

const LIP_COLOR: Partial<Record<BandKind, number>> = {
  ice: 0xeef6fb,
  neon: 0xaab4cc,
  lava: 0x2c2426,
  chasm: 0x4a3f6a,
};

/**
 * River dressing: reeds on both banks and lily pads in the shallows (green
 * water looks), snow lumps (winter), basalt boulders (lava), crystal shards
 * at a chasm's lip. One sculpted mesh; nothing sits on the bridges.
 */
function buildRiverDecor(parent: THREE.Object3D, look: ArenaLook): void {
  const kind = look.band.kind;
  const s = new Sculpt((_x, _y, _z, ny) => (ny > 0.7 ? 1.05 : ny < -0.4 ? 0.72 : 1));
  let seed = hashString(`river:${look.id}`);
  const rand = (): number => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const clearOfBridges = (x: number): boolean => BRIDGE_XS.every((bx) => Math.abs(x - toWorld(bx, RIVER_Y).x) > 1.6);
  const half = ARENA_WIDTH / 2 + (look.islamic ? 0 : 6);
  const green = look.band.kind === "water" && (look.tree.leafA & 0x00ff00) > 0x006000 && !["snow", "ice", "atlas"].includes(look.id);
  if (kind === "water" && green && !look.islamic) {
    const reed = tone(look.tree.leafA, 0.9, 0.9);
    const reedLt = tone(look.tree.leafB, 1.1, 0.9);
    for (let i = 0; i < 22; i++) {
      const x = (rand() * 2 - 1) * half;
      if (!clearOfBridges(x)) continue;
      const z = (rand() < 0.5 ? -1 : 1) * (RIVER_HALF_WIDTH + 0.3 + rand() * 0.3);
      for (let k = 0; k < 5; k++) {
        const h = 0.35 + rand() * 0.3;
        const g = new THREE.ConeGeometry(0.035, h, 4);
        g.rotateZ((rand() - 0.5) * 0.5);
        s.add(g, k % 2 ? reed : reedLt, x + (rand() - 0.5) * 0.3, h / 2, z + (rand() - 0.5) * 0.15, 0, (_x, y) => 0.75 + 0.35 * Math.min(1, y / 0.5));
        if (k === 0 && rand() < 0.6) {
          const head = new THREE.CylinderGeometry(0.04, 0.04, 0.14, 5);
          s.add(head, 0x6b4a2a, x, h + 0.02, z, 0);
        }
      }
    }
    // Lily pads in the shallows, some with a flower.
    for (let i = 0; i < 12; i++) {
      const x = (rand() * 2 - 1) * (ARENA_WIDTH / 2 + 4);
      if (!clearOfBridges(x)) continue;
      const z = (rand() < 0.5 ? -1 : 1) * (RIVER_HALF_WIDTH - 0.22 - rand() * 0.25);
      const r = 0.16 + rand() * 0.1;
      const pad = new THREE.CylinderGeometry(r, r, 0.02, 12, 1, false, 0.4, Math.PI * 2 - 0.5);
      s.add(pad, tone(0x3f8f45, 0.9 + rand() * 0.2), x, 0.045, z, rand() * 6, () => 1);
      if (rand() < 0.35) s.add(new THREE.SphereGeometry(0.06, 6, 4), rand() < 0.5 ? 0xf8b8d0 : 0xfff6e0, x + 0.04, 0.08, z, 0);
    }
  } else if (kind === "lava" || kind === "chasm" || (kind === "ice" && !look.islamic) || (kind === "water" && !green && !look.islamic)) {
    const snowy = kind === "ice" || ["snow", "ice"].includes(look.id);
    const col = kind === "lava" ? 0x2a2224 : snowy ? 0xf2f8fc : kind === "chasm" ? 0x5a4a8a : tone(look.rock, 1, 0.8);
    for (let i = 0; i < 16; i++) {
      const x = (rand() * 2 - 1) * half;
      if (!clearOfBridges(x)) continue;
      const z = (rand() < 0.5 ? -1 : 1) * (RIVER_HALF_WIDTH + 0.28 + rand() * 0.2);
      const r = 0.14 + rand() * 0.14;
      const g = snowy ? new THREE.SphereGeometry(r * 1.3, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2) : new THREE.IcosahedronGeometry(r, 0);
      g.scale(1.3, snowy ? 0.55 : 0.7, 1);
      s.add(g, tone(col, 0.92 + rand() * 0.16), x, snowy ? 0.02 : r * 0.35, z, rand() * 3);
      if (kind === "chasm" && rand() < 0.5) {
        const shard = new THREE.OctahedronGeometry(0.12);
        shard.scale(0.6, 1.8, 0.6);
        s.add(shard, 0xc8a8ff, x + 0.15, 0.2, z, rand());
      }
    }
  }
  const mesh = s.mesh(sculptMaterial(), "river-decor");
  if (mesh) {
    mesh.castShadow = false;
    parent.add(mesh);
  }
}

export interface WaterfallHandle {
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
}

/** A vertical sheet of falling water (jungle kit). */
export function makeWaterfall(look: ArenaLook, w: number, h: number): WaterfallHandle {
  const material = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([
      THREE.UniformsLib.fog,
      {
        uTime: { value: 0 },
        uShallow: { value: colorOf(look.band.fill).lerp(new THREE.Color(1, 1, 1), 0.2) },
        uFoam: { value: new THREE.Color(look.band.foam) },
      },
    ]),
    vertexShader: VERT,
    fragmentShader: FALLS_FRAG,
    fog: true,
    transparent: true,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
  mesh.name = "waterfall";
  mesh.userData.noBatch = true;
  return { mesh, material };
}
