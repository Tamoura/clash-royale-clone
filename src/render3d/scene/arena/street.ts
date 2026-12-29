/**
 * A whole street made from code (round 13). From a seed and a recipe (one
 * per edition, by night or by day) it lays rows of two and three storey
 * houses, wall to wall with an alley here and there: shops with awnings,
 * doors with a lamp, windows with somebody at home, balconies, picture signs,
 * washing, crates, a parked cart, cats. Golden Age: an evening souk of
 * plastered and striped-stone houses with netted windows, brass lamps, flat
 * roofs and domes. Classic: a toy town of brick and painted boards with bay
 * windows, tiled roofs and chimneys, marble runs winding between them.
 *
 * What the camera sees decides the plan. It stands in the south and looks
 * down at 49 degrees, never from the side, so a front that faces the court
 * would be a line on the screen: every house faces south, and the long sides
 * hold rows of them one behind the other, each with its own bit of street.
 *
 * One street is two draws: the walls (one merged mesh on the shared sheet,
 * streetAtlas.ts, all its light painted into the vertices, warm at the doors
 * and cool at the roofs, so a pixel costs one texture read) and the lights (instanced cards: windows, shops, signs,
 * lamps, and the glow they lay on wall and wet ground). Each card carries its
 * glow colour and whether it is on in one attribute, `iGlow` (r, g, b, on).
 *
 * Built in the host's view; it hangs in the backdrop or the surround, which
 * turn for the guest.
 */
import * as THREE from "three";
import type { ArenaLook } from "../../arenaLooks";
import { BLOOM_LUMA, litClamp } from "../../look/material";
import type { QualityLevel } from "../../quality";
import { LIGHT_RIG, rigAt, type RigState } from "../sky";
import { tone } from "../views/towerCraft";
import { hashString } from "./groundPaint";
import { LAMP_GLSL, LAMP_UNIFORMS } from "./lamplight";
import type { LightSpot } from "./lightPools";
import { SIGNS, SIGN_COLORS, cellUv, streetAtlas, type StreetCell } from "./streetAtlas";

type V3 = readonly [number, number, number];
const INK = 0x1c1430;

/** The street's own clock: signs breathe and marbles roll on it (seconds; it stands with reduced motion). */
export const STREET_CLOCK = { value: 0 };
/** One breath of a sign, in seconds, and how much light it takes. */
export const SIGN_BREATH_SEC = 5;
export const SIGN_BREATH = 0.14;
/** Gains over the card's own colour. The brightest heart of a lit card may pass the bloom line; nothing else does. */
export const STREET_GAIN = { value: 1 };

// --- The recipe ---------------------------------------------------------------

export interface StreetRecipe {
  golden: boolean;
  night: boolean;
  walls: readonly number[];
  trim: number;
  wood: number;
  roofs: readonly number[];
  domes: readonly number[];
  ground: number;
  water: number;
  /** Window light, picked per window. */
  glows: readonly number[];
  /** Light painted into the walls: at the doors, up at the roofs, and on what faces the sky. */
  low: V3;
  high: V3;
  sky: V3;
  /** What the arena's light rig gives a front and a roof as the battle starts (rigLight). */
  front: V3;
  up: V3;
}

/** The street a look builds. Night streets are lit from the first second. */
export function streetRecipe(look: ArenaLook): StreetRecipe {
  const golden = !!look.islamic;
  const night = !!look.street?.night;
  const t = look.islamic?.town;
  const snow = look.ambient === "snow";
  const base = golden
    ? {
        walls: night ? [0xe6bc88, 0xd59a6a, 0xeed4a6, 0xc88e82, 0xdcb2a2].map((c) => mix(t!.plaster, c, 0.82)) : snow ? KASBAH : [0xf6ecd8, 0xf4d490, 0xeeb898, 0xc2dcc6].map((c, i) => mix(mix(mix(t!.plaster, LIMEWASH, 0.72), paletteHex(t!.sand), 0.1), c, i ? 0.62 : 0.2)), // limewash, and its washes of honey, rose and mint
        trim: snow ? 0xf4f8fc : 0xe2c08a, wood: 0x7a4a2c, roofs: snow ? [0xf4f8fc, 0xe6eef6] : [0xc8a27c, 0xb8947c], domes: [0x1aa3a0, look.islamic!.dome, 0xd8b060],
        ground: night ? mix(look.apron, 0xa098b8, 0.5) : mix(t!.plaster, look.apron, 0.6), glows: [0xffbc66, 0xffc878, 0xffb860, 0xffd898, 0xffbc66, 0x86e0cc],
      }
    : {
        walls: night ? [0xb8785c, 0xb06a7a, 0x7fbfa8, 0xe2c27c, 0xa48fd0, 0xd8a48c] : [0xf4c878, 0xf8ecc8, 0x9cdcc4, 0xfaf0dc, 0xf4b48c, 0xc8c4ee],
        trim: 0xf4e6cc, wood: 0x6a4632, roofs: night ? [0x9a78a8, 0x5a9a90, 0xb87a78, 0xc09a5a] : snow ? [0xf4f8fc, 0xe6eef6] : [0xd0824a, 0x4f9c8c, 0xe0a850, 0x9a82c0], domes: [0x59c8a0],
        ground: night ? 0x8c86a8 : mix(look.apron, 0xe8dcc0, 0.35), glows: [0xffbe60, 0xffd488, 0xffba6a, 0xffe0a0, 0xffc870, 0xa8f0d0],
      };
  const rig = rigAt(look, 0);
  return {
    front: rigLight(rig, false), up: rigLight(rig, true),
    golden, night, ...base, water: look.band.kind === "lava" ? tone(mix(look.band.fill, look.band.glint, 0.3), 1.2) : tone(mix(look.band.fill, night ? 0x7fc0d8 : 0xffffff, night ? 0.36 : 0.2), night ? 1.3 : 0.84, night ? 0.75 : 0.9),
    low: night ? [1.3, 0.98, 0.7] : [0.84, 0.82, 0.86],
    high: night ? (golden ? [0.54, 0.45, 0.7] : [0.52, 0.46, 0.8]) : [1.0, 0.99, 0.96],
    sky: night ? (golden ? [0.44, 0.44, 0.76] : [0.46, 0.45, 0.78]) : [1.02, 1.0, 0.96],
  };
}

// The coloured toon ramp every arena prop is lit through (characters3d.ts gradientMap): shade, half-tone, light.
const SHADE: V3 = [0.36, 0.39, 0.62];
const HALF: V3 = [0.73, 0.73, 0.85];
const LIGHT: V3 = [1, 0.98, 0.92];
const RIM = new THREE.Color();

/**
 * The light the arena's rig throws on a front that faces the camera, or on
 * what faces the sky (`up`): what three's toon shader would work out for every
 * pixel (each lamp of LIGHT_RIG falls in one band of the ramp on either).
 */
export function rigLight(rig: RigState, up: boolean): [number, number, number] {
  RIM.set(LIGHT_RIG.rimColor);
  const t = up ? 1 : 0.5;
  return (["r", "g", "b"] as const).map(
    (c, k) =>
      ((rig.hemiGround[c] * (1 - t) + rig.hemiSky[c] * t) * rig.hemiIntensity +
        rig.sunColor[c] * rig.sunIntensity * (up ? LIGHT : HALF)[k] +
        RIM[c] * LIGHT_RIG.rimIntensity * (up ? LIGHT : SHADE)[k] +
        rig.fillColor[c] * rig.fillIntensity * (up ? HALF : LIGHT)[k]) /
      Math.PI,
  ) as [number, number, number];
}

/** What the town's limewash lifts its plaster toward, and kasbah earth for the snowbound Atlas (whitewash would vanish into the snow). */
const LIMEWASH = 0xf2e8d4;
const KASBAH = [0xc98a5c, 0xb87a52, 0xd59c6e];
/** "r,g,b" (the IslamicTiles format) as a hex number. */
const paletteHex = (c: string): number => c.split(",").reduce((n, v) => (n << 8) | +v, 0);
const mix = (a: string | number, b: number, t: number): number => new THREE.Color(a).lerp(new THREE.Color(b), t).getHex();

// --- Two builders ---------------------------------------------------------------

const C = new THREE.Color();

/** Where the pencil stands: a house is drawn round its own doorstep, then set down here at this size. */
interface Pencil {
  x: number;
  z: number;
  k: number;
}

/** Everything that is not a light: quads on the shared sheet, one merged mesh, its light painted in. */
class Walls {
  readonly pos: number[] = [];
  readonly uv: number[] = [];
  readonly col: number[] = [];

  constructor(private readonly r: StreetRecipe, private readonly at: Pencil) {}

  private vert(p: V3, n: V3, u: number, v: number): void {
    const { low, high, sky, front, up } = this.r;
    const { x, z, k: size } = this.at;
    const t = Math.min(1, Math.max(0, (p[1] * size - 0.2) / 3.4));
    const top = Math.max(0, n[1]) * 0.9;
    this.pos.push(x + p[0] * size, p[1] * size, z + p[2] * size);
    this.uv.push(u, v);
    const c = [C.r, C.g, C.b].map((v0, k) => {
      const wall = (low[k] + (high[k] - low[k]) * t) * front[k];
      return v0 * (wall + (sky[k] * up[k] - wall) * top);
    });
    // A white wall in full sun rolls off under the bloom line, as the troops do (look/material.ts).
    const l = c[0] * BLOOM_LUMA[0] + c[1] * BLOOM_LUMA[1] + c[2] * BLOOM_LUMA[2];
    const roll = l > 0 ? litClamp(l) / l : 1;
    this.col.push(c[0] * roll, c[1] * roll, c[2] * roll);
  }

  /** A quad from its lower left corner `o` along `u` and `v` (seen from the side u x v points to). */
  quad(o: V3, u: V3, v: V3, cell: StreetCell, hex: number, flip = false): void {
    const [cu, cv, cw, ch] = cellUv(cell);
    let n: V3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const l = Math.hypot(...n) || 1;
    n = [n[0] / l, n[1] / l, n[2] / l];
    C.set(hex);
    for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]] as const) {
      this.vert([o[0] + u[0] * a + v[0] * b, o[1] + u[1] * a + v[1] * b, o[2] + u[2] * a + v[2] * b], n, cu + (flip ? 1 - a : a) * cw, cv + b * ch);
    }
  }

  tri(a: V3, b: V3, c: V3, n: V3, hex: number, cell: StreetCell = "white"): void {
    const [cu, cv, cw, ch] = cellUv(cell);
    C.set(hex);
    this.vert(a, n, cu, cv);
    this.vert(b, n, cu + cw, cv);
    this.vert(c, n, cu + cw / 2, cv + ch);
  }
}

/** How a card is drawn: solid, or light only (added to what is behind it); a breathing sign. */
type CardMode = "solid" | "glow" | "breathe";

/** Everything that gives light: instanced cards. */
class Cards {
  constructor(private readonly at: Pencil) {}
  readonly data = { iP: [] as number[], iU: [] as number[], iV: [] as number[], iCell: [] as number[], iGlow: [] as number[] };

  add(p: V3, u: V3, v: V3, cell: StreetCell, hex: number, gain: number, on: boolean, mode: CardMode = "solid"): void {
    const d = this.data;
    C.set(hex).multiplyScalar(gain);
    const c = cellUv(cell);
    const { x, z, k } = this.at;
    d.iP.push(x + p[0] * k, p[1] * k, z + p[2] * k);
    d.iU.push(...u.map((q) => q * k));
    d.iV.push(...v.map((q) => q * k));
    // A negative width marks light only, a negative height a sign that breathes.
    d.iCell.push(c[0], c[1], mode === "glow" ? -c[2] : c[2], mode === "breathe" ? -c[3] : c[3]);
    d.iGlow.push(C.r, C.g, C.b, on ? 1 : 0);
  }
  get count(): number {
    return this.data.iP.length / 3;
  }
  append(o: Cards): void {
    for (const k of ["iP", "iU", "iV", "iCell", "iGlow"] as const) for (const v of o.data[k]) this.data[k].push(v);
  }
}

const CARD_VERT = /* glsl */ `
  attribute vec3 iP; attribute vec3 iU; attribute vec3 iV; attribute vec4 iCell; attribute vec4 iGlow;
  uniform float uClock; uniform float uGain; uniform float uDay;
  varying vec4 vGlow; varying float vAdd; varying vec3 vOff;
  ${LAMP_GLSL}
`;
const CARD_FRAG = /* glsl */ `
  vec4 sheet = texture2D( map, vMapUv );
  vec3 glow = vGlow.rgb * diffuse.r;
  if ( vAdd > 0.5 ) diffuseColor = vec4( glow * sheet.a * vGlow.a, 0.0 );
  else diffuseColor = vec4( sheet.rgb * mix( vOff, glow, vGlow.a ) * sheet.a, sheet.a );
`;

/** Turn the arena's glow material (Battle3D.glow) into the cards' material: they come on one after another as the evening's lamps do (lamplight.ts). */
function cardMaterial(mat: THREE.MeshBasicMaterial, map: THREE.Texture, night: boolean): THREE.MeshBasicMaterial {
  mat.map = map;
  mat.transparent = true;
  mat.depthWrite = false;
  mat.blending = THREE.CustomBlending;
  mat.blendSrc = THREE.OneFactor;
  mat.blendDst = THREE.OneMinusSrcAlphaFactor;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, LAMP_UNIFORMS);
    sh.uniforms.uClock = STREET_CLOCK;
    sh.uniforms.uGain = STREET_GAIN;
    sh.uniforms.uDay = { value: night ? 0 : 1 };
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", `#include <common>\n${CARD_VERT}`)
      .replace("#include <uv_vertex>", "vMapUv = iCell.xy + uv * abs( iCell.zw );")
      .replace(
        "#include <begin_vertex>",
        /* glsl */ `vec3 transformed = iP + iU * position.x + iV * position.y;
        vAdd = iCell.z < 0.0 ? 1.0 : 0.0;
        // Its light off: dark glass by night; by day pale panes, and signs as they are painted.
        vOff = mix( vec3( 0.16, 0.19, 0.34 ), iCell.w < 0.0 ? vec3( 0.86, 0.84, 0.8 ) : vec3( 0.52, 0.56, 0.62 ), uDay * iGlow.a );
        // Each house in its own moment, its lamps and the light they throw together.
        float home = fract( sin( floor( iP.x / 2.4 ) * 12.99 + floor( iP.z / 3.0 ) * 78.23 ) * 437.58 );
        vGlow = vec4( iGlow.rgb * uGain, iGlow.a * lampOn( vec2( 0.04 + home * 0.8, home ) ) );
        if ( iCell.w < 0.0 ) vGlow.rgb *= 1.0 - ${SIGN_BREATH.toFixed(2)} * ( 0.5 + 0.5 * sin( uClock * ${((Math.PI * 2) / SIGN_BREATH_SEC).toFixed(3)} + iP.x * 2.0 ) );`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec4 vGlow; varying float vAdd; varying vec3 vOff;")
      .replace("#include <map_fragment>", CARD_FRAG);
  };
  mat.customProgramCacheKey = () => "street-cards";
  return mat;
}

// --- The street under construction ----------------------------------------------

/** A marble rolling down a run: its card, its track and where it started. */
interface Roller {
  card: number;
  track: readonly THREE.Vector3[];
  phase: number;
}

export class Street {
  private readonly pencil: Pencil = { x: 0, z: 0, k: 1 };
  readonly walls: Walls;
  /** Windows, shops, lamps and signs... */
  private readonly cards = new Cards(this.pencil);
  /** ...then the light they lay on wall and ground (left out on the low graphics levels). */
  private readonly washes = new Cards(this.pencil);
  private readonly rollers: Roller[] = [];
  /** Where each house stands: its middle and half its width and depth (never two on one spot). */
  readonly plots: Array<{ x: number; z: number; hw: number; hd: number }> = [];
  /** The lamps that pool light on the ground (lightPools.ts). */
  readonly pools: LightSpot[] = [];
  readonly rand: () => number;
  /** Which picture hangs out next: neighbours never sell the same thing. */
  signs: number;

  constructor(readonly r: StreetRecipe, seed: string) {
    this.walls = new Walls(r, this.pencil);
    let a = hashString(seed) >>> 0;
    this.signs = a % SIGNS;
    this.rand = () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /** Draw `what` round its own doorstep at (x, z), `k` times the size. */
  put(x: number, z: number, k: number, what: () => void): void {
    Object.assign(this.pencil, { x, z, k });
    what();
    Object.assign(this.pencil, { x: 0, z: 0, k: 1 });
  }

  pick<T>(list: readonly T[]): T {
    return list[Math.floor(this.rand() * list.length) % list.length];
  }

  /** A front that faces south: centre x, foot y, plane z. */
  face(x: number, y: number, z: number, w: number, h: number, cell: StreetCell, hex = 0xffffff, flip = false, lean = 0): void {
    this.walls.quad([x - w / 2, y, z], [w, 0, 0], [0, h * Math.cos(lean), -h * Math.sin(lean)], cell, hex, flip);
  }

  /** What faces the sky: from z back to z - d. */
  flat(x: number, y: number, z: number, w: number, d: number, cell: StreetCell, hex: number, flip = false): void {
    this.walls.quad([x - w / 2, y, z], [w, 0, 0], [0, 0, -d], cell, hex, flip);
  }

  /** A block: its front, its top and its two ends (never seen from the back or below). */
  slab(x: number, y: number, z: number, w: number, h: number, d: number, hex: number, cell: StreetCell = "white", ends = true): void {
    this.face(x, y, z, w, h, cell, hex);
    this.flat(x, y + h, z, w, d, "white", hex);
    if (!ends) return;
    this.walls.quad([x - w / 2, y, z - d], [0, 0, d], [0, h, 0], cell, tone(hex, 0.8));
    this.walls.quad([x + w / 2, y, z], [0, 0, -d], [0, h, 0], cell, tone(hex, 0.8));
  }

  /** A lit card facing south; `lean` tips it back toward the camera. */
  card(x: number, y: number, z: number, w: number, h: number, cell: StreetCell, hex: number, gain: number, on = true, lean = 0, mode: CardMode = "solid"): void {
    this.cards.add([x, y, z], [w, 0, 0], [0, h * Math.cos(lean), -h * Math.sin(lean)], cell, hex, gain, on, mode);
  }

  /** Light on the wall round (x, y), and drawn out on the wet ground before it. */
  wash(x: number, y: number, z: number, w: number, h: number, hex: number, gain: number): void {
    this.washes.add([x, y, z], [w, 0, 0], [0, h, 0], "soft", hex, gain, true, "glow");
  }
  streak(x: number, z: number, w: number, len: number, hex: number, gain: number): void {
    if (this.r.night) this.washes.add([x, -0.035, z + len / 2], [w, 0, 0], [0, 0, -len], "streak", hex, gain, true, "glow");
  }

  /** A lamp's light on the ground round (x, z). */
  pool(x: number, y: number, z: number, color: number, radius: number): void {
    const { x: ox, z: oz, k } = this.pencil;
    this.pools.push({ x: ox + x * k, y: y * k, z: oz + z * k + 0.35, color, radius, backdrop: true });
  }

  /** Cobbles over (x0..x1, z0..z1), in stones of one size. */
  pave(x0: number, x1: number, z0: number, z1: number): void {
    const nx = Math.max(1, Math.round((x1 - x0) / 2.6));
    const nz = Math.max(1, Math.round((z1 - z0) / 1.5));
    const w = (x1 - x0) / nx;
    const d = (z1 - z0) / nz;
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) this.flat(x0 + (i + 0.5) * w, -0.045, z0 + (j + 1) * d, w, d, "cobble", this.r.ground, (i + j) % 2 === 1);
  }

  /** A marble run through `pts`: a coloured trough with two glowing rails, on posts; `marbles` roll down it. */
  run(pts: readonly V3[], hex: number, rail: number, marbles: number): void {
    const n = (pts.length - 1) * 8;
    const at = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))).getSpacedPoints(n);
    const W = 0.2;
    for (let i = 0; i < n; i++) {
      const a = at[i];
      const d = at[i + 1].clone().sub(a).multiplyScalar(1.04);
      const [sx, sz] = [-d.z, d.x].map((v) => (v * W) / Math.hypot(d.x, d.z));
      this.walls.quad([a.x - sx, a.y, a.z - sz], [sx * 2, 0, sz * 2], [d.x, d.y, d.z], "white", tone(hex, 0.8));
      for (const e of [-1, 1]) this.cards.add([a.x + sx * e + d.x / 2, a.y + 0.09 + d.y / 2, a.z + sz * e + d.z / 2], [d.x, d.y, d.z], [-sx * 0.45, 0, -sz * 0.45], "white", rail, 1.3, true);
      // The trough's outer wall, on the side the camera sees.
      const e = Math.sign(d.x) || 1;
      const p = e > 0 ? a : at[i + 1];
      this.walls.quad([p.x + sx * e, p.y - 0.12, p.z + sz * e], [d.x * e, d.y * e, d.z * e], [0, 0.24, 0], "white", hex);
      if (i % 8 === 3 && a.y > 0.8) this.slab(a.x, -0.05, a.z - 0.1, 0.1, a.y, 0.1, this.r.wood, "white", false);
    }
    // It ends in a basket of marbles.
    const { x, z } = at[n];
    this.face(x, -0.04, z + 0.25, 1, 1, "basket", 0xffffff, false, 0.25);
    for (let i = 0; i < 4; i++) this.card(x + (i - 1.5) * 0.2, 0.72 + (i % 2) * 0.1, z + 0.2, 0.3, 0.3, "marble", this.r.glows[i], 1, true, 0.5);
    for (let i = 0; i < marbles; i++) {
      this.rollers.push({ card: this.cards.count, track: at, phase: i / marbles });
      const p = at[Math.floor((i / marbles) * n)];
      this.card(p.x, p.y + 0.2, p.z, 0.46, 0.46, "marble", [0xffd060, 0x7ff0c0, 0xd0a0ff, 0xffa860][i % 4], 1.3, true, 0.7);
    }
  }

  /** The two meshes: the walls, with the light cards as their child (so they show, hide and turn together). */
  build(name: string, glow: (color: number) => THREE.MeshBasicMaterial): THREE.Mesh {
    const map = streetAtlas(this.r.golden);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.walls.pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.walls.uv, 2));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.walls.col, 3));
    g.computeBoundingSphere();
    const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map, vertexColors: true, alphaTest: 0.5 }));
    mesh.name = name;
    mesh.renderOrder = -2; // first, so the ground under it is never shaded
    mesh.userData.noBatch = true;

    const lit = this.cards.count;
    this.cards.append(this.washes);
    const q = new THREE.PlaneGeometry(1, 1);
    const ig = new THREE.InstancedBufferGeometry();
    ig.setIndex(q.getIndex());
    ig.setAttribute("position", q.getAttribute("position"));
    ig.setAttribute("uv", q.getAttribute("uv"));
    for (const [k, v] of Object.entries(this.cards.data)) {
      ig.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(v), k === "iCell" || k === "iGlow" ? 4 : 3));
    }
    ig.instanceCount = this.cards.count;
    ig.boundingSphere = g.boundingSphere!.clone();
    const cards = new THREE.Mesh(ig, cardMaterial(glow(0xffffff), map, this.r.night));
    cards.name = "street-lights";
    cards.renderOrder = -3; // under the light pools and everything a battle draws over its floor
    cards.userData.noBatch = true;
    cards.userData.street = { all: this.cards.count, lit, rollers: this.rollers, rolling: true, dawn: this.r.front } satisfies StreetCards;
    mesh.add(cards);
    return mesh;
  }
}

/** Hang one side's town in the surround, and leave its lamps where build.ts finds them (surround.userData.streets). */
export function addTown(surround: THREE.Object3D, s: Street, name: string, glow: (color: number) => THREE.MeshBasicMaterial, dressing = "forest"): void {
  const m = s.build(name, glow);
  m.userData.dressing = dressing; // "forest": on every graphics level, once the frame is wide enough to reach it
  surround.add(m);
  (surround.userData.streets ??= []).push({ pools: s.pools });
}

/** What the per-frame hook and the graphics ladder need from a street's lights. */
interface StreetCards {
  all: number;
  lit: number;
  rollers: Roller[];
  rolling: boolean;
  /** The light painted into the walls (StreetRecipe.front). */
  dawn: V3;
}

/** The graphics ladder: the low levels keep every house, window and sign, and leave out the light washed over them. */
export function dressStreets(root: THREE.Object3D, level: Pick<QualityLevel, "streetWash" | "crowdAnim">): void {
  root.traverse((o) => {
    const s = o.userData.street as StreetCards | undefined;
    if (!s) return;
    ((o as THREE.Mesh).geometry as THREE.InstancedBufferGeometry).instanceCount = level.streetWash ? s.all : s.lit;
    s.rolling = level.crowdAnim;
  });
}

/** Seconds a marble takes down its run. */
const ROLL_SEC = 26;
const MARBLE = new THREE.Vector3();

/**
 * Per frame: the walls follow the living sky (their painted light times how
 * the rig has changed since the start), the signs breathe and the marbles
 * roll; with reduced motion nothing in the street moves.
 */
export function updateStreets(streets: readonly THREE.Object3D[], hemi: THREE.HemisphereLight, sun: THREE.Light, fill: THREE.Light, dt: number, still: boolean): void {
  if (!streets.length) return;
  if (!still) STREET_CLOCK.value += Math.max(0, dt); // (a page back from sleep can hand in a step backwards)
  const light = rigLight({ hemiSky: hemi.color, hemiGround: hemi.groundColor, hemiIntensity: hemi.intensity, sunColor: sun.color, sunIntensity: sun.intensity, fillColor: fill.color, fillIntensity: fill.intensity }, false);
  for (const o of streets) {
    const s = o.userData.street as StreetCards;
    const walls = o.parent as THREE.Mesh;
    if (!walls.visible) continue;
    (walls.material as THREE.MeshBasicMaterial).color.setRGB(light[0] / s.dawn[0], light[1] / s.dawn[1], light[2] / s.dawn[2]);
    if (still || !s.rolling || !s.rollers.length) continue;
    const at = ((o as THREE.Mesh).geometry as THREE.BufferGeometry).getAttribute("iP") as THREE.InstancedBufferAttribute;
    at.clearUpdateRanges(); // of a frame that never drew it
    for (const m of s.rollers) {
      const f = ((STREET_CLOCK.value / ROLL_SEC + m.phase) % 1) * (m.track.length - 1);
      const i = Math.floor(f);
      const p = MARBLE.lerpVectors(m.track[i], m.track[i + 1], f - i);
      at.setXYZ(m.card, p.x, p.y + 0.2, p.z);
      at.addUpdateRange(m.card * 3, 3);
    }
    at.needsUpdate = true;
  }
}

// --- Things on a house ------------------------------------------------------------

/** One window at (x, y = its middle) on the plane z: lit or dark, now and then somebody at it. */
function windowAt(s: Street, x: number, y: number, z: number, k = 1): void {
  const { r } = s;
  const roll = s.rand();
  const on = r.night ? roll > 0.16 : true;
  const cell: StreetCell = roll > 0.9 ? "winWave" : roll > 0.82 ? "winCat" : roll > 0.72 ? "winPlant" : roll > 0.42 ? "win1" : "win0";
  const c = s.pick(r.glows);
  const w = 0.52 * k;
  const h = 0.66 * k;
  s.card(x, y, z + 0.015, w, h, cell, c, 1.5, on);
  s.slab(x, y - h / 2 - 0.05, z + 0.1, w + 0.12, 0.06, 0.1, r.trim, "white", false);
  if (!r.golden && s.rand() < 0.6) {
    const c2 = tone(s.pick(r.roofs), 1.15);
    for (const e of [-1, 1]) s.face(x + e * (w / 2 + 0.09), y - h / 2, z + 0.03, 0.15, h, "wall2", c2);
  }
}

/** A bay: a box of netted or curtained lights standing out from the wall on brackets. */
function bay(s: Street, x: number, y: number, z: number, w: number): void {
  const { r } = s;
  const h = 0.86;
  const d = 0.26;
  const c = s.pick(r.glows.slice(0, 4));
  s.slab(x, y - h / 2, z + d, w, h, d, r.wood);
  s.card(x, y, z + d + 0.012, w - 0.02, h - 0.02, "bay", c, 1.4);
  s.slab(x, y + h / 2, z + d + 0.06, w + 0.14, 0.09, d + 0.06, r.golden ? r.trim : tone(s.pick(r.roofs), 1.1));
  for (const e of [-1, 1]) s.slab(x + e * w * 0.32, y - h / 2 - 0.16, z + d * 0.7, 0.09, 0.16, d * 0.7, r.wood, "white", false);
  s.wash(x, y - 0.1, z + 0.03, w * 2.1, 1.9, c, 0.16);
}

/** A picture sign on an iron arm, turned to the street and tipped to be read from above. */
function signAt(s: Street, x: number, y: number, z: number, k = 1): void {
  const i = s.signs++ % SIGNS;
  const c = SIGN_COLORS[s.r.golden ? "golden" : "classic"][i];
  const w = 0.92 * k;
  s.slab(x, y + w * 0.62, z + 0.3, w * 0.8, 0.05, 0.05, INK, "white", false);
  for (const e of [-1, 1]) {
    s.flat(x + e * w * 0.3, y + w * 0.66, z + 0.3, 0.05, 0.3, "white", INK);
    s.face(x + e * w * 0.3, y + w * 0.4, z + 0.3, 0.035, w * 0.24, "white", INK);
  }
  s.wash(x, y, z + 0.02, w * 2.3, w * 2.2, c, 0.3);
  s.card(x, y, z + 0.34, w, w, `sign${i}` as StreetCell, 0xfff2dc, 1.06, true, 0.35, "breathe");
  s.streak(x, z + 0.1, w * 1.1, 1.25, c, 0.3);
}

/** A lamp on a bracket (or on its post), its light on the wall, the ground and the wet stones. */
function lampAt(s: Street, x: number, y: number, z: number, c: number, wall = true, pool = 1.5): void {
  if (wall) {
    s.slab(x, y + 0.27, z + 0.24, 0.05, 0.05, 0.24, INK, "white", false);
    s.wash(x, y - 0.1, z + 0.03, 1.8, 2.0, c, 0.42);
  } else {
    s.slab(x - 0.22, -0.05, z + 0.02, 0.09, y + 0.4, 0.09, INK);
    s.slab(x - 0.06, y + 0.29, z + 0.02, 0.4, 0.055, 0.06, INK, "white", false);
  }
  const zl = z + (wall ? 0.24 : 0.02);
  s.card(x, y, zl, 0.4, 0.52, "lantern", c, 1.6, true, 0.3);
  if (pool) s.pool(x, y, zl, c, pool);
  s.streak(x, z + (wall ? 0.25 : 0.1), 0.6, 1.5, c, 0.42);
}

const plantAt = (s: Street, x: number, y: number, z: number, k = 0.52): void => s.face(x, y, z, k, k * 1.1, "plant", 0xffffff, s.rand() < 0.5, 0.25);
const basketAt = (s: Street, x: number, y: number, z: number, k = 0.5): void => s.face(x, y, z, k, k, "basket", 0xffffff, s.rand() < 0.5, 0.25);
const crateAt = (s: Street, x: number, z: number, k: number, y = -0.04): void => s.slab(x, y, z, k, k * 0.9, k, 0xa8743e, "wall2");

/** Neighbours out for the evening, two or three together. */
function folkAt(s: Street, x: number, z: number): void {
  const n = 2 + Math.floor(s.rand() * 2);
  const first = Math.floor(s.rand() * 4);
  for (let i = 0; i < n; i++) s.face(x + (i - (n - 1) / 2) * 0.44, -0.04, z + (i % 2) * 0.16, 0.62, 0.62, `folk${(first + i) % 4}` as StreetCell, 0xffffff, i % 2 === 1, 0.2);
}

/** A cart parked by the wall: two wheels, a bed of boards, what it brought. */
export function cartAt(s: Street, x: number, z: number): void {
  s.slab(x, 0.26, z, 1.3, 0.26, 0.62, s.r.golden ? 0xb07a3c : 0x5fae92, "wall1");
  for (const dx of [-0.36, 0, 0.36]) basketAt(s, x + dx, 0.48, z - 0.2, 0.46);
  s.slab(x + 0.95, 0.4, z - 0.24, 0.7, 0.06, 0.06, s.r.wood, "white", false);
  for (const dx of [-0.36, 0.36]) s.face(x + dx, -0.04, z + 0.03, 0.56, 0.62, "wheel");
}

// --- Roofs ----------------------------------------------------------------------

/** A ribbed dome: gores in two tones, lighter toward the top. */
function dome(s: Street, x: number, y: number, z: number, q: number, hex: number): void {
  const n = 12;
  const at = (i: number, j: number): V3 => {
    const a = (i / n) * Math.PI * 2;
    const b = (j / 4) * (Math.PI / 2);
    return [x + Math.sin(a) * Math.cos(b) * q, y + Math.sin(b) * q * 1.12, z + Math.cos(a) * Math.cos(b) * q];
  };
  for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) {
    const mid = ((i + 0.5) / n) * Math.PI * 2;
    const up = Math.sin(((j + 0.5) / 4) * (Math.PI / 2));
    const nrm: V3 = [Math.sin(mid) * (1 - up * 0.8), up, Math.cos(mid) * (1 - up * 0.8)];
    const c = tone(hex, (i % 2 ? 0.78 : 1.06) * (1 + j * 0.12));
    s.walls.tri(at(i, j), at(i + 1, j), at(i + 1, j + 1), nrm, c);
    if (j < 3) s.walls.tri(at(i, j), at(i + 1, j + 1), at(i, j + 1), nrm, c);
  }
}

/** Golden Age: a flat roof behind a low wall, with whatever lives up there. */
function flatRoof(s: Street, x: number, z: number, w: number, d: number, H: number, wall: number, what = s.rand()): void {
  const { r } = s;
  s.flat(x, H, z, w, d, "roof", s.pick(r.roofs));
  const lip = tone(wall, 1.08);
  s.slab(x, H, z + 0.05, w + 0.1, 0.2, 0.13, lip, "white", false);
  s.slab(x, H, z - d + 0.13, w + 0.1, 0.2, 0.13, lip, "white", false);
  for (const e of [-1, 1]) s.slab(x + e * (w / 2 - 0.02), H, z - 0.08, 0.13, 0.2, d - 0.21, lip);
  if (s.rand() < 0.4) for (let i = 0; i < 4; i++) s.slab(x + (i - 1.5) * (w / 4), H + 0.2, z + 0.05, w / 8, 0.14, 0.13, lip, "white", false);
  if (what < 0.3) {
    const q = Math.min(w, d) * 0.34;
    s.slab(x, H, z - d / 2 + q * 1.05, q * 2.1, 0.22, q * 2.1, wall);
    dome(s, x, H + 0.22, z - d / 2, q, s.pick(r.domes));
    s.walls.tri([x - 0.06, H + 0.2 + q, z - d / 2], [x + 0.06, H + 0.2 + q, z - d / 2], [x, H + 0.6 + q, z - d / 2], [0, 0, 1], 0xe8b850);
  } else if (what < 0.55) {
    // A stair head with its own lit door.
    const e = s.rand() < 0.5 ? -1 : 1;
    s.slab(x + e * w * 0.22, H, z - d * 0.4, 0.8, 0.8, 0.7, wall, "wall0");
    s.slab(x + e * w * 0.22, H + 0.8, z - d * 0.4 + 0.05, 0.9, 0.08, 0.8, lip, "white", false);
    s.card(x + e * w * 0.22, H + 0.36, z - d * 0.4 + 0.012, 0.42, 0.62, "win0", s.pick(r.glows), 1.4, r.night);
    plantAt(s, x - e * w * 0.24, H, z - d * 0.35);
  } else if (what < 0.8) {
    s.face(x, H + 0.32, z - d * 0.42, w * 0.86, 0.7, "washing", 0xffffff, s.rand() < 0.5, 0.2);
    for (const e of [-1, 1]) s.face(x + e * w * 0.43, H, z - d * 0.42, 0.06, 1.05, "white", r.wood);
  } else {
    s.flat(x + w * 0.1, H + 0.02, z - 0.35, w * 0.5, d * 0.5, "rug", 0xffffff);
    plantAt(s, x - w * 0.32, H, z - 0.3);
    basketAt(s, x + w * 0.38, H, z - d * 0.5);
  }
  if (s.rand() < 0.3) s.face(x + (s.rand() - 0.5) * w * 0.6, H + 0.18, z + 0.01, 0.56, 0.56, s.pick(["cat0", "cat1"] as const), 0xffffff, s.rand() < 0.5, 0.2);
}

/** Classic: a tiled roof along the street, a gable to it, or a shop's stepped front with a row of bulbs. */
function toyRoof(s: Street, x: number, z: number, w: number, d: number, H: number, wall: number, cell: StreetCell): void {
  const { r } = s;
  const c = s.pick(r.roofs);
  const kind = s.rand();
  const half = w / 2 + 0.1;
  if (kind < 0.5) {
    const rise = 0.95;
    s.walls.quad([x - half, H - 0.06, z + 0.2], [half * 2, 0, 0], [0, rise, -d / 2 - 0.2], "roof", c);
    s.slab(x, H - 0.12, z + 0.22, half * 2, 0.09, 0.08, r.trim, "white", false);
    s.slab(x, H + rise - 0.1, z - d / 2 + 0.06, half * 2, 0.1, 0.12, tone(c, 0.8), "white", false);
    for (const e of [-1, 1]) s.walls.tri([x + (e * w) / 2, H, z - (e < 0 ? d : 0)], [x + (e * w) / 2, H, z - (e < 0 ? 0 : d)], [x + (e * w) / 2, H + rise, z - d / 2], [e, 0, 0], wall);
    if (s.rand() < 0.65) {
      // A dormer with its light on.
      const dx = x + (s.rand() - 0.5) * w * 0.4;
      s.slab(dx, H + 0.1, z - 0.02, 0.7, 0.56, 0.6, wall, "white");
      s.card(dx, H + 0.38, z, 0.42, 0.42, "winSmall", s.pick(r.glows), 1.5, r.night);
      for (const e of [-1, 1]) s.walls.quad([dx + (e < 0 ? -0.46 : 0), H + (e < 0 ? 0.6 : 0.92), z + 0.08], [0.46, -e * 0.32, 0], [0, 0, -0.75], "white", tone(c, 0.9));
    }
  } else if (kind < 0.8) {
    const rise = w * 0.42;
    s.walls.tri([x - w / 2, H, z], [x + w / 2, H, z], [x, H + rise, z], [0, 0, 1], wall, cell);
    for (const e of [-1, 1]) {
      s.walls.quad([x + (e < 0 ? -half : 0), H + (e < 0 ? -0.08 : rise), z + 0.16], [half, e < 0 ? rise + 0.08 : -rise - 0.08, 0], [0, 0, -d - 0.16], "roof", c);
      s.walls.quad([x + (e < 0 ? -half : 0), H + (e < 0 ? -0.18 : rise - 0.1), z + 0.17], [half, e < 0 ? rise + 0.08 : -rise - 0.08, 0], [0, 0.1, 0], "white", r.trim);
    }
    s.card(x, H + rise * 0.36, z + 0.015, 0.46, 0.46, "winSmall", s.pick(r.glows), 1.5, r.night);
  } else {
    s.flat(x, H, z, w, d, "wall1", tone(c, 0.9));
    s.flat(x - w * 0.12, H + 0.02, z - 0.5, w * 0.42, d * 0.45, "rug", 0xffffff);
    plantAt(s, x + w * 0.3, H, z - 0.9);
    s.slab(x, H - 0.05, z + 0.1, w + 0.12, 0.16, 0.2, r.trim, "white", false);
    s.slab(x, H + 0.1, z + 0.04, w * 0.62, 0.42, 0.16, wall, cell);
    s.slab(x, H + 0.52, z + 0.07, w * 0.68, 0.08, 0.2, r.trim, "white", false);
    for (let i = 0; i < 6; i++) s.card(x + (i - 2.5) * (w / 6), H + 0.02, z + 0.13, 0.17, 0.17, "winSmall", r.glows[i % 4], 1.8, r.night);
    if (s.rand() < 0.6) s.face(x - w * 0.38, H + 0.1, z - 0.2, 0.6, 0.6, s.pick(["cat0", "cat1"] as const), 0xffffff, s.rand() < 0.5, 0.2);
  }
  if (kind < 0.8 && s.rand() < 0.75) {
    const cx = x + (s.rand() < 0.5 ? -1 : 1) * w * 0.32;
    s.slab(cx, H + 0.3, z - d * 0.5, 0.32, 1.0, 0.3, 0xb87060, "wall0");
    s.slab(cx, H + 1.3, z - d * 0.5 + 0.05, 0.42, 0.09, 0.4, r.trim, "white", false);
  }
}

// --- A house, a row ---------------------------------------------------------------

const GROUND_FLOOR = 1.24;
const STOREY = 1.08;
const DEPTH = 1.7;

interface HouseOptions {
  /** Storeys (2 or 3). */
  n: number;
  /** A shop or a home on the ground floor (else by chance). */
  shop?: boolean;
  d?: number;
  /** What stands on a flat roof, 0..1 (flatRoof). */
  roof?: number;
  /** Upper floors only (the ground floor is behind the stands). */
  hidden?: boolean;
}

/** One house, its front on z, `wide` round x, at `k` times the drawing's size. */
export function house(s: Street, x: number, z: number, wide: number, o: HouseOptions, k = 1.2): void {
  const hd = ((o.d ?? DEPTH) * k) / 2;
  s.plots.push({ x, z: z - hd, hw: wide / 2, hd });
  s.put(x, z, k, () => drawHouse(s, 0, 0, wide / k, o));
}

function drawHouse(s: Street, x: number, z: number, w: number, o: HouseOptions): void {
  const { r } = s;
  const d = o.d ?? DEPTH;
  const wall = s.pick(r.walls);
  const cell = s.pick(["wall0", "wall1", "wall2", "wall0"] as const);
  const H = GROUND_FLOOR + (o.n - 1) * STOREY;
  const bays = Math.max(2, Math.round(w / 0.92));
  const bw = w / bays;
  const out = r.golden ? 0 : 0.1; // the toy town's upper floors stand out over the street
  for (let i = 0; i < o.n; i++) {
    const y = i ? GROUND_FLOOR + (i - 1) * STOREY : 0;
    const zf = z + (i ? out : 0);
    const base = i === 0 && (r.golden ? s.rand() < 0.4 : cell !== "wall0");
    s.face(x, y, zf, w, i ? STOREY : GROUND_FLOOR, base ? (r.golden ? "wall2" : "wall0") : cell, base && !r.golden ? 0xb87868 : wall, (i + bays) % 2 === 1);
    if (i) s.slab(x, y - 0.05, zf + 0.06, w + 0.04, 0.1, 0.08, i === 1 ? r.trim : tone(wall, 1.1), "white", false);
  }
  const top = z + out;
  for (const e of [-1, 1]) s.walls.quad([x + (e * w) / 2, 0, e < 0 ? z - d : z], [0, 0, e < 0 ? d : -d], [0, H, 0], cell, tone(wall, 0.75));
  s.face(x - w / 2 + 0.025, 0, top + 0.012, 0.05, H, "white", INK);

  const left = x - w / 2;
  const at = (b: number): number => left + (b + 0.5) * bw;
  const doorBay = s.rand() < 0.5 ? 0 : bays - 1;
  if (!o.hidden) {
    const dx = at(doorBay);
    s.face(dx, 0, z + 0.012, 0.72, 0.94, s.pick(["door0", "door1"] as const));
    s.slab(dx, -0.05, z + 0.24, 0.84, 0.1, 0.24, tone(r.trim, 0.8), "white", false);
    const shopX = left + (doorBay ? (bays - 1) * bw : (bays + 1) * bw) / 2;
    const shopW = (bays - 1) * bw - 0.12;
    if (o.shop ?? s.rand() < 0.55) {
      const c = r.glows[0];
      s.card(shopX, 0.52, z + 0.015, shopW, 0.86, "shop", c, 1.35, true);
      if (r.night) s.pool(shopX, 0.5, z + 0.1, c, 1.7);
      s.streak(shopX, z + 0.08, shopW * 1.1, 1.3, c, 0.36);
      s.wash(shopX, 0.6, z + 0.03, shopW * 1.7, 1.7, c, 0.14);
      s.walls.quad([shopX - shopW / 2 - 0.08, 0.86, z + 0.68], [shopW + 0.16, 0, 0], [0, 0.4, -0.66], s.pick(["awning0", "awning1", "awning2"] as const), 0xffffff);
      signAt(s, dx, 1.42, z + out, 1);
      for (let i = 0; i < 2 + s.rand() * 2; i++) basketAt(s, shopX - shopW * 0.4 + i * 0.44, 0, z + 0.36 + (i % 2) * 0.12, 0.46);
      if (s.rand() < 0.6) crateAt(s, shopX + shopW * 0.42, z + 0.5, 0.36);
    } else {
      for (let b = 0; b < bays; b++) if (b !== doorBay) windowAt(s, at(b), 0.66, z);
      lampAt(s, dx + (doorBay ? -1 : 1) * 0.5, 1.12, z, r.golden ? 0xffb850 : 0xffc868);
      plantAt(s, dx + (doorBay ? 1 : -1) * 0.34, 0, z + 0.3);
      if (s.rand() < 0.4) plantAt(s, at(doorBay ? 0 : bays - 1), 0, z + 0.26, 0.44);
    }
  }
  // Upstairs: a window to each bay, one floor with a bay or a balcony.
  const special = s.rand();
  for (let i = 1; i < o.n; i++) {
    const y = GROUND_FLOOR + (i - 1) * STOREY + 0.56;
    const zf = z + out;
    if (special < 0.5 && i === (o.n > 2 ? 2 : 1) && w > 1.8) {
      const wide = Math.min(w * 0.56, 1.35);
      bay(s, x + (doorBay ? -1 : 1) * (w / 2 - wide / 2 - 0.14), y, zf, wide);
      windowAt(s, at(doorBay), y, zf, 0.92);
      continue;
    }
    for (let b = 0; b < bays; b++) windowAt(s, at(b), y + (i === 1 && b === doorBay ? 0.1 : 0), zf); // over a sign, a little higher
    if (special > 0.72 && i === 1) {
      // A balcony: a shelf, a rail, pots on it.
      const bx = x + (doorBay ? -1 : 1) * w * 0.14;
      s.slab(bx, y - 0.5, zf + 0.36, w * 0.62, 0.07, 0.36, r.wood);
      s.slab(bx, y - 0.2, zf + 0.36, w * 0.62, 0.05, 0.05, r.trim, "white", false);
      for (let k = 0; k < 5; k++) s.face(bx + (k - 2) * w * 0.145, y - 0.44, zf + 0.35, 0.045, 0.26, "white", r.trim);
      plantAt(s, bx - w * 0.2, y - 0.43, zf + 0.3, 0.4);
    }
  }
  if (r.golden) flatRoof(s, x, z, w, d, H, wall, o.roof);
  else toyRoof(s, x, top, w, d, H, wall, cell);
}

/** A row of houses wall to wall from |x| = x0 to x1 on side `sx`, fronts on z; an alley now and then. */
export function row(s: Street, sx: number, x0: number, x1: number, z: number, storeys: (i: number) => number, o: Partial<HouseOptions> = {}): void {
  let x = x0;
  for (let i = 0; x1 - x > 1.8; i++) {
    const room = x1 - x;
    let w = 2.3 + s.rand() * 0.9;
    if (room - w < 1.9) w = room > 3.9 ? room / 2 : room;
    house(s, sx * (x + w / 2), z - s.rand() * 0.12, w, { n: storeys(i), ...o });
    if (!o.hidden && s.rand() < 0.45) s.put(sx * (x + w * 0.7), z + 0.9 + s.rand() * 0.3, 1.15, () => folkAt(s, 0, 0));
    x += w;
    if (!o.hidden && x1 - x > 3 && s.rand() < 0.3) {
      // An alley: dark, a lamp at its end, washing across it.
      s.put(sx * (x + 0.5), z, 1.2, () => {
        s.face(0, 0, -1.4, 0.95, 2.2, "wall1", tone(s.r.walls[0], 0.4));
        lampAt(s, 0, 1.3, -1.4, s.r.glows[0], true, 1);
        s.face(0, 1.9, -0.5, 0.95, 0.5, "washing", 0xffffff);
      });
      x += 1;
    }
  }
}

// --- The two places a street stands ---------------------------------------------------

/** The far band's ground meets the sky here (kits.ts). */
const FAR_Z = -20.1;
/** How far out the streets go: past both edges of the widest frame, a phone held sideways. */
const EDGE_X = 33;

/**
 * The street behind the far King: tall houses close on either side of him,
 * a gate between them, the backs of the stands filled with lit upper floors,
 * and the row going on past the corners for wide screens.
 */
export function farStreet(look: ArenaLook): Street {
  const s = new Street(streetRecipe(look), `street:${look.id}`);
  const { r } = s;
  s.pave(-4.9, 4.9, -20.4, -16.35);
  for (const sx of [-1, 1]) {
    s.pave(sx < 0 ? -EDGE_X : 9.7, sx < 0 ? -9.7 : EDGE_X, -17.8, -16.35);
    house(s, sx * 3.68, -18.3, 2.4, { n: sx < 0 || r.golden ? 3 : 2, shop: sx < 0 || r.golden, roof: sx < 0 ? 0.1 : 0.6 }, 1.24);
    row(s, sx, 4.9, 9.7, FAR_Z, () => 3, { hidden: true });
    row(s, sx, 9.7, EDGE_X, -17.75, (i) => (i % 3 === 1 ? 3 : 2));
    crateAt(s, sx * 2.62, -17.5, 0.42);
    crateAt(s, sx * 2.7, -17.55, 0.3, 0.34);
    lampAt(s, sx * 5.15, 1.75, -17.0, r.glows[0], false, 1.8);
  }
  // The gate the street goes on through, and what rises over it.
  tower(s, r.golden ? -1.05 : -0.25, -20.8);
  s.card(0, 1.08, -20.15, 2.2, 2.2, "gate", 0xffe0b0, 0.95);
  if (r.golden) {
    s.slab(0, 0, -20.2, 5.0, 2.7, 0.9, r.walls[2], "wall2");
    for (let i = -3; i <= 3; i++) s.slab(i * 0.7, 2.7, -20.15, 0.42, 0.26, 0.3, r.trim, "white", false);
  } else {
    s.face(0, 0, -20.2, 5.0, 2.2, "wall0", r.walls[0]);
    s.walls.quad([-2.6, 2.1, -20.0], [5.2, 0, 0], [0, 0.9, -1.0], "roof", r.roofs[1]);
    s.slab(0, 2.06, -19.98, 5.2, 0.1, 0.1, r.trim, "white", false);
    // A run comes over the roofs, crosses the street under the clock and zigzags down a house front.
    s.run([[-9.6, 7.0, -20.8], [-6.6, 6.6, -20.4], [-3.4, 6.2, -19.6], [0, 5.5, -19.2], [3.2, 5.0, -19.0], [5.3, 4.2, -18.0], [4.4, 3.4, -17.3], [2.7, 2.6, -17.25], [3.0, 1.8, -17.1], [4.6, 1.0, -17.2]], 0xb48ae8, 0xe0c0ff, 7);
  }
  for (const sx of [-1, 1]) lampAt(s, sx * 1.7, 1.7, -20.15, r.glows[0], true, 1.6);
  return s;
}

/** One house behind the far King: where its front stands, how wide it is, its storeys, a shop or a home. */
type FarPlot = readonly [x: number, z: number, wide: number, storeys: number, shop?: boolean];
/**
 * Where no whole street runs behind the far King, a few houses stand between
 * the set's own landmarks: in the two gaps a phone sees, between him and the
 * stands, and looking over the stands' awnings.
 */
const FAR_HOUSES: Readonly<Record<string, readonly FarPlot[]>> = {
  meadow: [[-2.85, -18.9, 1.7, 1], [3.05, -18.9, 1.9, 1, true]],
  bone: [[3.75, -18.7, 2.2, 2, true]],
  snow: [[-4.05, -18.8, 1.9, 1], [3.7, -18.6, 2.3, 2, true]],
  mystic: [[-3.75, -18.5, 2.3, 2, true], [3.9, -19.3, 2.1, 2]],
  royal: [[3.7, -18.5, 2.3, 2, true]],
  ice: [[3.1, -18.8, 1.9, 1, true]],
  jungle: [[-2.7, -18.9, 1.6, 1], [2.7, -18.9, 1.6, 1]],
  oasis: [[-3.95, -19, 2.1, 2, true], [4.05, -18.9, 1.9, 2]],
  ghouta: [[-3.9, -18.9, 2.1, 2], [4.05, -19, 1.9, 2, true]],
  dunes: [[-3.5, -19.1, 2.1, 2], [4.4, -18.9, 1.9, 2, true]],
  copper: [[-3.75, -18.8, 2.3, 2, true], [3.75, -18.8, 2.3, 2]],
  andalus: [[3.7, -18.8, 2.3, 2, true]],
  alhambra: [[-3.7, -18.8, 2.3, 2, true]],
  atlas: [[-4.0, -18.8, 2.1, 2], [3.75, -18.7, 2.2, 2, true]],
  workshop: [], forge: [], // (their workshops and kilns fill the gaps: only the roofs over the stands)
};
export function farHouses(look: ArenaLook): Street | null {
  const plots = FAR_HOUSES[look.id];
  if (!plots) return null;
  const s = new Street(streetRecipe(look), `far:${look.id}`);
  for (const [x, z, wide, n, shop = false] of plots) {
    s.pave(x - wide / 2 - 0.2, x + wide / 2 + 0.2, z - 0.2, z + 1.4);
    house(s, x, z, wide, { n, shop }, 1.15);
  }
  for (const sx of [-1, 1]) row(s, sx, 5.9, 9.7, FAR_Z, () => 2, { hidden: true });
  return s;
}

/**
 * What rises over the gate. Golden Age: a wind tower, a square shaft that
 * catches the breeze for the rooms below. Classic: the toy town's clock
 * tower, a lit face under a pointed roof.
 */
function tower(s: Street, x: number, z: number): void {
  const { golden, walls, trim, domes, roofs, glows } = s.r;
  const w = golden ? 1.25 : 1.5;
  s.slab(x, 0, z, w, 6.3, w, walls[golden ? 0 : 2], golden ? "wall0" : "wall1");
  for (const y of golden ? [4.9, 6.3] : [2.4, 4.3]) s.slab(x, y, z + 0.06, w + 0.14, 0.13, w + 0.12, y === 4.9 ? domes[0] : trim, "white", false);
  s.card(x, golden ? 4.2 : 3.4, z + 0.015, 0.56, 0.7, "win1", glows[0], 1.5);
  if (golden) {
    for (let i = 0; i < 4; i++) s.card(x + (i - 1.5) * 0.28, 5.62, z + 0.015, 0.17, 0.95, "win0", glows[1], 1.1);
    return;
  }
  s.card(x, 5.25, z + 0.015, 1.2, 1.3, "clock", 0xffe2a8, 1.35);
  s.walls.tri([x - 0.95, 6.25, z + 0.12], [x + 0.95, 6.25, z + 0.12], [x, 8, z - 0.7], [0, 0.45, 0.89], roofs[1], "roof");
  for (const e of [-1, 1]) s.walls.tri([x + e * 0.95, 6.25, z + (e < 0 ? -1.5 : 0.12)], [x + e * 0.95, 6.25, z + (e < 0 ? 0.12 : -1.5)], [x, 8, z - 0.7], [e * 0.89, 0.45, 0], tone(roofs[1], 0.8));
}

/** Rows of a side town: the z of each front. A street's width between a roof and the next door, and the river kept clear. */
export const SIDE_ROWS: readonly number[] = [-11.8, -5.8, 7.0, 12.9];
/** Half the width of the water that runs on past the court. */
const CANAL = 1.3;
/** Just outside the court's kerb: the cobbles start here and run under the stands. */
const KERB_X = 9.75;

/** One long side's town, from |x| = `inner` outward to `outer`. */
export function sideStreet(look: ArenaLook, sx: number, inner: number, outer = EDGE_X): Street {
  const s = new Street(streetRecipe(look), `street:${look.id}:${sx}`);
  const [a, b] = sx < 0 ? [-outer, -KERB_X] : [KERB_X, outer];
  const far = look.street?.far;
  s.pave(a, b, far ? -16.4 : -17.8, -CANAL - 0.2);
  s.pave(a, b, CANAL + 0.2, 16.6);
  if (!far) row(s, sx, inner - 1.6, outer, -17.75, (k) => (k % 3 === 1 ? 3 : 2)); // else the street behind the King comes round the corner
  SIDE_ROWS.forEach((z, i) => {
    row(s, sx, inner + s.rand() * 0.3, outer, z, (k) => (k === (i + 1) % 3 ? 3 : 2));
    s.put(sx * (inner - 0.45), z + 1.2, 1.2, () => lampAt(s, 0, 1.6, 0, s.r.glows[0], false, 2.1));
  });
  s.put(sx * (inner + 1.9), SIDE_ROWS[1] + 1.7, 1.2, () => cartAt(s, 0, 0));
  s.put(sx * (inner + 3.2), SIDE_ROWS[2] + 1.5, 1.2, () => cartAt(s, 0, 0));
  s.put(sx * (inner + (s.r.golden ? -0.2 : 2.9)), SIDE_ROWS[1] + 3.1, 1.2, () => folkAt(s, 0, 0));
  if (s.r.golden) canal(s, sx, inner, outer, look.band.kind !== "lava");
  else if (s.r.night) runs(s, sx, inner);
  return s;
}

/** Houses one by one in the clearings of a wood, at `spots` (|x|, z on the right side; the left is its turned twin). */
export function village(look: ArenaLook, sx: number, spots: ReadonlyArray<readonly [number, number]>): Street {
  const s = new Street(streetRecipe(look), `village:${look.id}:${sx}`);
  spots.forEach(([x, z], i) => {
    s.pave(sx * x - 1.5, sx * x + 1.5, z * sx - 0.6, z * sx + 1.7);
    house(s, sx * x, z * sx + 0.6, 2.2 + (i % 3) * 0.2, { n: 1 + (i % 2), shop: i % 4 === 1 });
  });
  return s;
}

/** The river goes on through the town between two quays: lamps in the water, a boat home for the night (none on molten copper). */
function canal(s: Street, sx: number, inner: number, outer: number, boat: boolean): void {
  for (let x = KERB_X; x < outer; x += 2.7) s.flat(sx * (x + 1.35), -0.045, CANAL, 2.7, CANAL * 2, "water", s.r.water);
  const mid = (sx * (KERB_X + outer)) / 2;
  for (const z of [CANAL + 0.24, -CANAL]) s.slab(mid, -0.05, z, outer - KERB_X, 0.18, 0.28, s.r.trim, "wall2", false);
  if (boat) s.put(sx * (inner + 2.1), 0.45, 1.3, () => {
    s.face(0, -0.1, 0, 1.7, 0.85, "boat", 0xffffff, false, 0.3);
    s.card(0.62, 0.66, 0.05, 0.3, 0.4, "lantern", s.r.glows[0], 1.6, true, 0.3);
    s.pool(0.62, 0.66, 0.05, s.r.glows[0], 1.3);
    s.streak(0.62, 0.05, 0.7, 0.8, s.r.glows[0], 0.6);
  });
  // The quay's lamps, drawn out on the water.
  for (let i = 0; i < 5; i++) s.streak(sx * (inner - 0.6 + i * 2.4), -CANAL, 0.7, CANAL * 1.8, s.r.glows[i], 0.5);
}

/** The Marble Run's own runs, winding down between the roofs of one side of the town. */
function runs(s: Street, sx: number, inner: number): void {
  const down = (z0: number, hex: number, rail: number): void =>
    s.run(
      [[4.4, 6.4, -4.2], [1.6, 5.9, -2.6], [0.4, 5.4, -0.6], [2.9, 5.0, 1.4], [3.1, 4.6, 3.6], [0.6, 4.2, 5.4], [1.0, 3.2, 7.2], [2.6, 2.0, 8.0], [0.6, 0.7, 8.5]].map(([x, y, z]) => [sx * (inner + x), y, z0 + z] as const),
      hex, rail, 5,
    );
  down(-11.8, 0xf2b84a, 0xffe08a);
  down(7.0, 0x59c8a0, 0x9cf0d0);
}
