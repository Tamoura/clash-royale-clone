/**
 * VfxPool: the battle's effects engine behind the FxApi.
 *
 * - Two InstancedMesh pools of camera-facing quads share one procedural
 *   atlas: an additive pool (hot, HDR colours that feed the bloom) and an
 *   alpha pool (smoke, chips, bones). Motion is evaluated in the vertex
 *   shader from `uTime`; the CPU only writes a particle's record when it is
 *   born, into a ring buffer, and uploads just the written ranges.
 * - Ground decals (decals.ts), damage numbers (glyphs.ts) and freeze domes
 *   (iceDome.ts) run on the same clock.
 * - A few pooled set pieces (crowns, emote bubbles) are built here once.
 *
 * Everything GPU-side is created in the constructor; after that, emitting
 * never constructs a geometry, a material or a canvas.
 */
import * as THREE from "three";
import type { Side } from "../../../game/arena";
import { toon } from "../../characters3d";
import { BOUNCE_KEEP, BOUNCE_REST, Ring, makeRng, type ParticleSpec } from "../../particles";
import { particleScale } from "../../quality";
import { reducedMotion } from "../../../ui/prefs";
import { LOOK, toWorld } from "../common";
import type { ArenaLook } from "../../arenaLooks";
import type { DecalKindName, FxApi } from "./api";
import { ATLAS_GRID, makeParticleAtlas } from "./atlas";
import { DecalLayer, SCORCH_ALPHA, scorchColor, type DecalOpts } from "./decals";
import { GlyphLayer, PHONE_POPUP_SCALE, PHONE_POPUP_WIDTH } from "./glyphs";
import { IceDomes } from "./iceDome";
import { SpellStage, type MarkKind, type MarkOpts } from "./spellStage";
import { WHIRL_LIFE, whirlLayer } from "./whirl";
import { emitPreset, type EmitOpts, type PoolKind, type Spawner } from "./presets";
import { INK_COLOR, SCREEN_FLASH_MAX } from "../../look/material";
import { drawEmote, isEmoteArt, type EmoteArt } from "../../../ui/emoteArt";

/** Bloom contract (art bible 5): a screen flash never asks for more than this. */
export const FX_MAX_FLASH = SCREEN_FLASH_MAX;

/** Pool capacities before the quality scale. */
export const ADD_CAP = 1024;
export const ALPHA_CAP = 512;

/** Whatever owns the scene the effects draw into (Battle3D, or a test stub). */
export interface VfxHost {
  scene: THREE.Scene;
  camera: THREE.OrthographicCamera;
  /** The canvas container (its CSS width converts pixels to world units). */
  container: { clientWidth: number };
  /** Camera trauma. */
  shake?(amount: number): void;
  /** Full-screen additive flash, 0..1 (post pass; may be absent). */
  setFlash?(a: number): void;
}

/** A layer that lives on the pool's clock (see VfxPool.parts). */
export interface VfxPart {
  flush(now: number): void;
  reset(): void;
}

// Mode 3 is a bouncing piece (particles.ts bounceY): it falls, hops once, lies still.
// (A negative end alpha is HOLD, particles.ts: solid to the last fifth of its life.)
const PARTICLE_VERT = /* glsl */ `
uniform float uTime;
attribute vec3 aPos;
attribute vec3 aVel;
attribute vec4 aPhys;  // gravity, drag, birth, life
attribute vec4 aSize;  // size0, size1, rot, spin
attribute vec4 aCol0;
attribute vec4 aCol1;
attribute vec4 aMisc;  // cell, stretch, mode, push (>= 0: in sizes; < 0: minus world units)
varying vec2 vUv;
varying vec4 vCol;
void main() {
  float age = uTime - aPhys.z;
  float life = aPhys.w;
  if (age < 0.0 || age > life) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    vUv = vec2(0.0);
    vCol = vec4(0.0);
    return;
  }
  float t = age / life;
  float k = aPhys.y;
  float travel = k > 1e-4 ? (1.0 - exp(-k * age)) / k : age;
  vec3 wpos = aPos + aVel * travel;
  wpos.y -= 0.5 * aPhys.x * age * age;
  vec3 vel = aVel * exp(-k * age);
  vel.y -= aPhys.x * age;
  float ts = 1.0 - (1.0 - t) * (1.0 - t);
  float size = mix(aSize.x, aSize.y, ts);
  float spun = age;
  if (aMisc.z > 2.5) {
    float g = max(aPhys.x, 1e-3);
    float fall = sqrt(aVel.y * aVel.y + 2.0 * g * max(0.0, aPos.y - ${BOUNCE_REST}));
    float hit = (aVel.y + fall) / g;
    float up = ${BOUNCE_KEEP} * fall;
    spun = min(age, hit + 2.0 * up / g);
    wpos.xz = aPos.xz + aVel.xz * (1.0 - exp(-k * spun)) / max(k, 1e-3);
    float a2 = spun - hit;
    if (a2 > 0.0) wpos.y = ${BOUNCE_REST} + up * a2 - 0.5 * g * a2 * a2;
    else wpos.y = aPos.y + aVel.y * age - 0.5 * g * age * age;
  }
  float rot = aSize.z + aSize.w * spun;
  vCol = mix(aCol0, aCol1, t);
  if (aCol1.a < 0.0) vCol.a = aCol0.a * min(1.0, (1.0 - t) / 0.2);
  vCol.a *= min(1.0, t / 0.04);
  float cell = aMisc.x;
  vec2 cxy = vec2(mod(cell, ${ATLAS_GRID}.0), floor(cell / ${ATLAS_GRID}.0));
  vUv = (vec2(cxy.x, ${ATLAS_GRID - 1}.0 - cxy.y) + uv) / ${ATLAS_GRID}.0;
  vec2 c = position.xy;
  float mode = aMisc.z;
  // Depth nudge toward the camera: in sizes, or (negative) in world units,
  // which keeps a burst over a tower's roof in front of its turrets.
  float push = aMisc.w >= 0.0 ? aMisc.w * size : -aMisc.w;
  vec4 mv;
  if (mode > 0.5 && mode < 1.5) {
    // Flat on the ground (or a roof).
    float cr = cos(rot);
    float sr = sin(rot);
    vec2 r = vec2(c.x * cr - c.y * sr, c.x * sr + c.y * cr) * size;
    mv = viewMatrix * vec4(wpos + vec3(r.x, 0.0, r.y), 1.0);
    mv.z += push;
  } else {
    vec2 axis = vec2(cos(rot), sin(rot));
    float len = size;
    float shift = 0.0;
    if (mode > 1.5 && mode < 2.5) {
      // Static segment: aVel is the segment vector, aPos its midpoint.
      mv = viewMatrix * vec4(aPos, 1.0);
      vec2 sv = (viewMatrix * vec4(aVel, 0.0)).xy;
      float l = length(sv);
      axis = l > 1e-5 ? sv / l : vec2(1.0, 0.0);
      len = l + size * 0.5;
    } else {
      mv = viewMatrix * vec4(wpos, 1.0);
      if (aMisc.y > 0.0) {
        // Velocity streak: stretch along screen-space motion, head in front.
        vec2 sv = (viewMatrix * vec4(vel, 0.0)).xy;
        float l = length(sv);
        if (l > 1e-4) {
          axis = sv / l;
          len = size * (1.0 + aMisc.y * l);
          shift = -(len - size) * 0.5;
        }
      }
    }
    vec2 perp = vec2(-axis.y, axis.x);
    mv.xy += axis * (c.x * len + shift) + perp * (c.y * size);
    mv.z += push;
  }
  gl_Position = projectionMatrix * mv;
}`;

const PARTICLE_FRAG = /* glsl */ `
uniform sampler2D uMap;
varying vec2 vUv;
varying vec4 vCol;
void main() {
  vec4 tex = texture2D(uMap, vUv);
  float a = tex.a * vCol.a;
  if (a < 0.004) discard;
  gl_FragColor = vec4(vCol.rgb * tex.rgb, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** One InstancedMesh of particles plus its ring of slots. */
export class ParticlePool {
  readonly mesh: THREE.InstancedMesh;
  readonly ring: Ring;
  private readonly pos: THREE.InstancedBufferAttribute;
  private readonly vel: THREE.InstancedBufferAttribute;
  private readonly phys: THREE.InstancedBufferAttribute;
  private readonly size: THREE.InstancedBufferAttribute;
  private readonly col0: THREE.InstancedBufferAttribute;
  private readonly col1: THREE.InstancedBufferAttribute;
  private readonly misc: THREE.InstancedBufferAttribute;
  private readonly attrs: THREE.InstancedBufferAttribute[];
  private readonly ranges: number[] = [];
  /** Pool time when the last live particle dies (the mesh hides after). */
  private liveUntil = -1;

  constructor(readonly capacity: number, material: THREE.ShaderMaterial, renderOrder: number) {
    this.ring = new Ring(capacity);
    const geo = new THREE.PlaneGeometry(1, 1);
    const attr = (size: number): THREE.InstancedBufferAttribute => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(capacity * size), size);
      a.setUsage(THREE.DynamicDrawUsage);
      return a;
    };
    this.pos = attr(3);
    this.vel = attr(3);
    this.phys = attr(4);
    this.size = attr(4);
    this.col0 = attr(4);
    this.col1 = attr(4);
    this.misc = attr(4);
    // Every slot starts dead (life 0, born in the far past).
    for (let i = 0; i < capacity; i++) this.phys.array[i * 4 + 2] = -1e6;
    geo.setAttribute("aPos", this.pos);
    geo.setAttribute("aVel", this.vel);
    geo.setAttribute("aPhys", this.phys);
    geo.setAttribute("aSize", this.size);
    geo.setAttribute("aCol0", this.col0);
    geo.setAttribute("aCol1", this.col1);
    geo.setAttribute("aMisc", this.misc);
    this.attrs = [this.pos, this.vel, this.phys, this.size, this.col0, this.col1, this.misc];
    this.mesh = new THREE.InstancedMesh(geo, material, capacity);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false; // positions live in the shader
    this.mesh.renderOrder = renderOrder;
    this.mesh.visible = false;
    this.mesh.matrixAutoUpdate = false;
  }

  /** Live slots (the ring never holds more than its cap). */
  get count(): number {
    return this.ring.count;
  }

  /** Write one particle born at pool time `now` (+ its delay). */
  write(s: ParticleSpec, now: number): void {
    const i = this.ring.alloc();
    const birth = now + s.delay;
    const p3 = i * 3;
    const p4 = i * 4;
    const pos = this.pos.array as Float32Array;
    pos[p3] = s.x;
    pos[p3 + 1] = s.y;
    pos[p3 + 2] = s.z;
    const vel = this.vel.array as Float32Array;
    vel[p3] = s.vx;
    vel[p3 + 1] = s.vy;
    vel[p3 + 2] = s.vz;
    const phys = this.phys.array as Float32Array;
    phys[p4] = s.gravity;
    phys[p4 + 1] = s.drag;
    phys[p4 + 2] = birth;
    phys[p4 + 3] = Math.max(1e-3, s.life);
    const size = this.size.array as Float32Array;
    size[p4] = s.size0;
    size[p4 + 1] = s.size1;
    size[p4 + 2] = s.rot;
    size[p4 + 3] = s.spin;
    const c0 = this.col0.array as Float32Array;
    c0[p4] = s.r0;
    c0[p4 + 1] = s.g0;
    c0[p4 + 2] = s.b0;
    c0[p4 + 3] = s.a0;
    const c1 = this.col1.array as Float32Array;
    c1[p4] = s.r1;
    c1[p4 + 1] = s.g1;
    c1[p4 + 2] = s.b1;
    c1[p4 + 3] = s.a1;
    const misc = this.misc.array as Float32Array;
    misc[p4] = s.cell;
    misc[p4 + 1] = s.stretch;
    misc[p4 + 2] = s.mode;
    misc[p4 + 3] = s.push;
    this.liveUntil = Math.max(this.liveUntil, birth + s.life);
  }

  /** Upload what was written this frame and decide whether to draw. */
  flush(now: number): void {
    const r = this.ring.flush(this.ranges);
    if (r.length > 0) {
      for (const a of this.attrs) {
        a.clearUpdateRanges();
        for (let j = 0; j < r.length; j += 2) a.addUpdateRange(r[j] * a.itemSize, r[j + 1] * a.itemSize);
        a.needsUpdate = true;
      }
    }
    this.mesh.count = this.ring.count;
    this.mesh.visible = now <= this.liveUntil && this.mesh.count > 0;
  }

  setScale(q: number): void {
    const before = this.ring.cap;
    this.ring.setCap(Math.round(this.capacity * q));
    if (this.ring.cap !== before) {
      // Slots past the new cap must not resurface later: kill them all.
      const phys = this.phys.array as Float32Array;
      for (let i = 0; i < this.capacity; i++) phys[i * 4 + 2] = -1e6;
      this.ring.reset();
      this.liveUntil = -1;
      this.phys.clearUpdateRanges();
      this.phys.needsUpdate = true;
    }
  }

  reset(): void {
    const phys = this.phys.array as Float32Array;
    for (let i = 0; i < this.capacity; i++) phys[i * 4 + 2] = -1e6;
    this.phys.clearUpdateRanges();
    this.phys.needsUpdate = true;
    this.ring.reset();
    this.liveUntil = -1;
    this.mesh.count = 0;
    this.mesh.visible = false;
  }
}

export function particleMaterial(map: THREE.Texture, uTime: { value: number }, additive: boolean): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime, uMap: { value: map } },
    vertexShader: PARTICLE_VERT,
    fragmentShader: PARTICLE_FRAG,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    // Ground-mode quads face up; seen from either end of the arena (host
    // or flipped guest view) their winding differs, so draw both faces.
    side: THREE.DoubleSide,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
  mat.toneMapped = !additive; // hot colours stay hot
  mat.userData.shared = true;
  return mat;
}

const CROWN_POOL = 3;
const CROWN_LIFE = 1.2;
const EMOTE_LIFE = 2.4;
/**
 * Emote bubbles: an off-white card with the ink rim, never opaque white (it
 * bloomed over the enemy king's face, 0.94-0.97 linear), hung beside the king
 * and his plate instead of over his head, at 0.7 of the old size.
 */
export const EMOTE_BUBBLE = {
  fill: "#f2ebdd",
  ink: `#${INK_COLOR.toString(16).padStart(6, "0")}`,
  /** World offset from the king tower's centre: to his right, at canopy height. */
  x: 2.9,
  y: 4.4,
  scale: 1.55,
} as const;
const SCHEDULE_CAP = 16;

interface Crown {
  group: THREE.Group;
  mat: THREE.MeshToonMaterial;
  t: number;
  x: number;
  z: number;
}

interface Bubble {
  sprite: THREE.Sprite;
  ctx: CanvasRenderingContext2D | null;
  tex: THREE.CanvasTexture;
  t: number;
}

interface Scheduled {
  at: number;
  kind: 0 | 1; // 0 shake, 1 flash
  value: number;
  frames: number;
}

/** "#rrggbb" or "rgb(a)(r,g,b,...)" to a hex number (no alpha warnings from THREE.Color). */
export function cssHex(css: string, fallback: number): number {
  const hex = /^#([0-9a-f]{6})$/i.exec(css.trim());
  if (hex) return parseInt(hex[1], 16);
  const rgb = /rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i.exec(css);
  if (rgb) return (Number(rgb[1]) << 16) | (Number(rgb[2]) << 8) | Number(rgb[3]);
  return fallback;
}

const DUST_HSL = { h: 0, s: 0, l: 0 };

/**
 * Dust for a look: 90% lane, 10% floor, held to a mid lightness and a
 * muted saturation, so footsteps and landings read as the floor stirred up
 * and never as white blobs (a snow look's dust is a soft blue-grey).
 */
export function floorDust(look: ArenaLook): number {
  // The Golden Age court keeps its own plaster and lane dirt ("r,g,b").
  const base = look.islamic ? cssHex(look.islamic.plaster, 0xd8c8a0) : cssHex(look.floor.a, 0x9a8a6a);
  const lane = look.islamic ? cssHex(`rgb(${look.islamic.lane})`, 0xd6b25e) : cssHex(look.floor.lane, 0xc9b99c);
  const c = new THREE.Color(base).lerp(new THREE.Color(lane), 0.9);
  c.getHSL(DUST_HSL, THREE.SRGBColorSpace);
  c.setHSL(DUST_HSL.h, Math.min(DUST_HSL.s, 0.42), Math.min(0.66, Math.max(0.36, DUST_HSL.l * 0.92)), THREE.SRGBColorSpace);
  return c.getHex();
}

/**
 * Dust in the air over a look, whatever raised it (a landing, a blow, a spell,
 * a falling tower): the floor's own hue with the light in it, pale enough to
 * read as a cloud and never as clods. Snow throws up pale blue, sand a sandy
 * cream.
 */
export function airDust(look: ArenaLook): number {
  const c = new THREE.Color(floorDust(look));
  c.getHSL(DUST_HSL, THREE.SRGBColorSpace);
  return c.setHSL(DUST_HSL.h, Math.min(0.62, DUST_HSL.s * 1.5), 0.82, THREE.SRGBColorSpace).getHex();
}

/** Where the picture sits in the bubble's 128 px canvas: centred on the disc, inside its rim. */
export const EMOTE_ART = { cx: 66, cy: 56, size: 62 } as const;

/**
 * Draw an emote bubble into its (reused) canvas: the inked disc, then the
 * emote's own drawn picture (ui/emoteArt.ts, never the tablet's emoji), in
 * the edition's tints.
 */
export function paintBubble(ctx: CanvasRenderingContext2D, art: EmoteArt, golden: boolean): void {
  ctx.clearRect(0, 0, 128, 128);
  // One outline round the disc and its tail (pointing down-left, at the king).
  const outline = (): void => {
    ctx.beginPath();
    ctx.arc(66, 56, 44, Math.PI * 0.62, Math.PI * 0.62 + Math.PI * 2 - 0.42);
    ctx.lineTo(22, 118);
    ctx.closePath();
  };
  ctx.lineJoin = "round";
  ctx.lineWidth = 9;
  ctx.strokeStyle = EMOTE_BUBBLE.ink;
  outline();
  ctx.stroke();
  ctx.fillStyle = EMOTE_BUBBLE.fill;
  outline();
  ctx.fill();
  const { cx, cy, size } = EMOTE_ART;
  // Bold: the hands deeper and the outline heavier, so they read at bubble size on a phone.
  drawEmote(ctx, art, golden, cx - size / 2, cy - size / 2, size, true);
}

export class VfxPool implements FxApi, Spawner {
  /** Pool clock (seconds of presented time); every shader reads it. */
  readonly uTime = { value: 0 };
  readonly add: ParticlePool;
  readonly alpha: ParticlePool;
  readonly decals: DecalLayer;
  readonly glyphs: GlyphLayer;
  readonly domes: IceDomes;
  /** The spells' living ground marks, pools of light and toon blasts (spellStage.ts). */
  readonly stage: SpellStage;
  /** The Tornado's funnel (whirl.ts). */
  readonly whirls: ReturnType<typeof whirlLayer>;
  readonly atlas: THREE.Texture;
  private readonly rng = makeRng(0x5eed);
  private quality = -1;
  private readonly crowns: Crown[] = [];
  private readonly bubbles: Record<Side, Bubble>;
  private readonly schedule: Scheduled[] = [];
  private flashFrames = 0;
  private flashLevel = 0;
  private flashOn = false;
  /** Runs at the start of every update, before uploads (effects.ts flushes queued casts). */
  beforeUpdate: (() => void) | null = null;
  /** More layers on this clock (the swing arcs and shot tails, ribbons.ts): flushed and reset with the pool. */
  readonly parts: VfxPart[] = [];

  /** The Golden Age's tints for the emote pictures. */
  private readonly golden: boolean;

  constructor(private readonly host: VfxHost, opts: { arabic?: boolean } = {}) {
    this.golden = opts.arabic ?? false;
    this.atlas = makeParticleAtlas(this.golden);
    this.alpha = new ParticlePool(ALPHA_CAP, particleMaterial(this.atlas, this.uTime, false), 5);
    this.add = new ParticlePool(ADD_CAP, particleMaterial(this.atlas, this.uTime, true), 6);
    this.decals = new DecalLayer(this.uTime);
    this.glyphs = new GlyphLayer(this.uTime);
    this.domes = new IceDomes(this.uTime, this.golden);
    this.stage = new SpellStage(this.uTime, this.golden);
    this.whirls = whirlLayer(this.uTime, { value: this.stage.noise }, this.stage.calm, this.golden);
    host.scene.add(this.decals.mesh, this.alpha.mesh, this.add.mesh, this.glyphs.mesh, ...this.domes.meshes, ...this.stage.meshes, this.whirls.mesh);

    // Crowns for fallen towers: shared geometry, one material each (fades).
    const band = new THREE.CylinderGeometry(0.5, 0.6, 0.3, 10);
    const spike = new THREE.ConeGeometry(0.1, 0.28, 6);
    band.userData.shared = spike.userData.shared = true;
    for (let c = 0; c < CROWN_POOL; c++) {
      const mat = toon(0xfbbf24);
      mat.transparent = true;
      mat.userData.shared = true;
      const group = new THREE.Group();
      group.add(new THREE.Mesh(band, mat));
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const m = new THREE.Mesh(spike, mat);
        m.position.set(Math.cos(a) * 0.45, 0.26, Math.sin(a) * 0.45);
        group.add(m);
      }
      group.visible = false;
      host.scene.add(group);
      this.crowns.push({ group, mat, t: -1, x: 0, z: 0 });
    }

    // One emote bubble per side, each with its own reused canvas.
    const bubble = (): Bubble => {
      const c = document.createElement("canvas");
      c.width = c.height = 128;
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.userData.shared = true;
      const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
      mat.userData.shared = true;
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      sprite.renderOrder = 21;
      host.scene.add(sprite);
      return { sprite, ctx: c.getContext("2d"), tex, t: -1 };
    };
    this.bubbles = { player: bubble(), enemy: bubble() };
    for (let i = 0; i < SCHEDULE_CAP; i++) this.schedule.push({ at: Infinity, kind: 0, value: 0, frames: 0 });
    this.applyQuality();
  }

  /** Presented seconds since the pool started (the shaders' clock). */
  get now(): number {
    return this.uTime.value;
  }

  rand = (): number => this.rng();

  private dustLook: ArenaLook | null = null;
  private earth = 0xc9b99c;
  private dust = 0xe6d9bf;

  /** The current arena's earth: the lanes' dirt, a touch of the floor (clods, a digger's hole). */
  floorColor(): number {
    if (this.dustLook !== LOOK) {
      this.dustLook = LOOK;
      this.earth = floorDust(LOOK);
      this.dust = airDust(LOOK);
    }
    return this.earth;
  }

  /** The one colour every cloud of dust has in this arena (airDust). */
  dustColor(): number {
    this.floorColor();
    return this.dust;
  }

  /** A floor under the particle scale while a spell hit draws (see atLeast). */
  private floor = 0;

  scale(): number {
    return Math.max(particleScale(), this.floor);
  }

  /**
   * Run `draw` with particle counts held at `floor` of full or more: a
   * spell's hit keeps enough pieces to read on the lowest graphics levels
   * (which cut everything else to a half and a third).
   */
  atLeast(floor: number, draw: () => void): void {
    const was = this.floor;
    this.floor = Math.max(was, floor);
    try {
      draw();
    } finally {
      this.floor = was;
    }
  }

  spawn(kind: PoolKind, s: ParticleSpec): void {
    (kind === "add" ? this.add : this.alpha).write(s, this.uTime.value);
  }

  /** FxApi: preset at arena tile (x, y), `opts.z` metres up. */
  emit(
    preset: string,
    x: number,
    y: number,
    opts?: { z?: number; color?: number; radius?: number; count?: number; side?: Side; delay?: number },
  ): void {
    const w = toWorld(x, y);
    this.emitWorld(preset, w.x, opts?.z ?? 0, w.z, opts);
  }

  /** Preset at a world point (x, height, z). Unknown names fall back to a ring flash. */
  emitWorld(preset: string, wx: number, wy: number, wz: number, opts?: EmitOpts): void {
    if (!emitPreset(this, preset, wx, wy, wz, opts)) {
      emitPreset(this, "flash", wx, wy, wz, opts);
      emitPreset(this, "ring", wx, wy, wz, opts);
    }
  }

  /** FxApi: a ground mark of radius `r` tiles at arena (x, y). */
  decal(kind: DecalKindName, x: number, y: number, r: number, opts?: DecalOpts): void {
    const w = toWorld(x, y);
    // A scorch takes a warm brown leaning toward this floor's earth unless the caller picks; a crater is dug in the floor itself.
    let o = opts;
    if (opts?.color === undefined) {
      if (kind === "scorch") o = { alpha: SCORCH_ALPHA, ...opts, color: scorchColor(this.floorColor()) };
      else if (kind === "crater") o = { ...opts, color: this.dustColor() };
    }
    this.decals.add(kind, w.x, w.z, r, this.uTime.value, o);
  }

  /** Floating damage number at a world point (`target`: the entity hit, so merges go by it). */
  popup(wx: number, wy: number, wz: number, text: string, scale: number, color: string, crit = false, target?: number): void {
    this.glyphs.sizeK = this.host.container.clientWidth < PHONE_POPUP_WIDTH ? PHONE_POPUP_SCALE : 1;
    this.glyphs.popup(wx, wy, wz, text, scale, color, crit, this.uTime.value, this.host.camera.matrixWorldInverse, target);
  }

  /** Freeze dome over arena (x, y). */
  dome(x: number, y: number, r: number, seconds: number): void {
    const w = toWorld(x, y);
    this.domes.start(w.x, w.z, r, seconds);
  }

  /** A spell's living ground mark of true radius `r` tiles at arena (x, y). */
  mark(kind: MarkKind, x: number, y: number, r: number, o: MarkOpts): void {
    const w = toWorld(x, y);
    this.stage.mark(kind, w.x, w.z, r, o);
  }

  /** A Tornado's funnel over arena (x, y), pulling from radius `r`, in the arena's dust. */
  whirl(x: number, y: number, r: number, color: number): void {
    const w = toWorld(x, y);
    const i = this.whirls.slot(this.uTime.value, 0, WHIRL_LIFE, 0, 0);
    this.whirls.put(1, i, w.x, w.z, r, 0);
    this.whirls.tint(2, i, color, 1, 0);
  }

  /** World units per CSS pixel at the current framing. */
  worldPerPixel(): number {
    const cam = this.host.camera;
    const w = Math.max(1, this.host.container.clientWidth);
    return (cam.right - cam.left) / (cam.zoom || 1) / w;
  }

  /** Camera trauma now or after `delay` seconds. */
  shake(amount: number, delay = 0): void {
    if (delay <= 0) this.host.shake?.(amount);
    else this.later(delay, 0, amount, 0);
  }

  /**
   * A full-screen flash for `frames` rendered frames. Skipped entirely when
   * the player asked for reduced motion, or when the post pass has no flash.
   */
  flash(level: number, frames = 2, delay = 0): void {
    if (reducedMotion() || !this.host.setFlash) return;
    if (delay > 0) {
      this.later(delay, 1, level, frames);
      return;
    }
    this.flashLevel = Math.max(this.flashLevel, Math.min(FX_MAX_FLASH, level));
    this.flashFrames = Math.max(this.flashFrames, frames);
  }

  private later(delay: number, kind: 0 | 1, value: number, frames: number): void {
    let slot = this.schedule[0];
    for (const s of this.schedule) {
      if (s.at === Infinity) {
        slot = s;
        break;
      }
      if (s.at < slot.at) slot = s;
    }
    slot.at = this.uTime.value + delay;
    slot.kind = kind;
    slot.value = value;
    slot.frames = frames;
  }

  /** A golden crown rises, spins and fades over a fallen tower. */
  crown(x: number, y: number): void {
    let c = this.crowns[0];
    for (const k of this.crowns) {
      if (k.t < 0) {
        c = k;
        break;
      }
      if (k.t > c.t) c = k;
    }
    const w = toWorld(x, y);
    c.t = 0;
    c.x = w.x;
    c.z = w.z;
    c.group.visible = true;
    this.updateCrown(c);
  }

  private updateCrown(c: Crown): void {
    const t = c.t / CROWN_LIFE;
    c.group.position.set(c.x, 0.6 + t * 2.4, c.z);
    c.group.rotation.y = t * Math.PI * 3;
    c.group.scale.setScalar(1 + t * 0.4);
    c.mat.opacity = Math.min(1, (1 - t) * 2.5);
  }

  /**
   * An emote bubble over `side`'s king tower (replaces that side's last
   * one). A name with no picture shows nothing.
   */
  emote(side: Side, art: EmoteArt, kingZ: number): void {
    if (!isEmoteArt(art)) return;
    const b = this.bubbles[side];
    if (b.ctx) paintBubble(b.ctx, art, this.golden);
    b.tex.needsUpdate = true;
    b.t = 0;
    b.sprite.visible = true;
    b.sprite.position.set(EMOTE_BUBBLE.x, EMOTE_BUBBLE.y, kingZ);
    b.sprite.scale.setScalar(0.1);
  }

  private applyQuality(): void {
    const q = particleScale();
    if (q === this.quality) return;
    this.quality = q;
    this.add.setScale(q);
    this.alpha.setScale(q);
  }

  update(dt: number): void {
    this.beforeUpdate?.();
    this.applyQuality();
    const now = (this.uTime.value += Math.max(0, dt));
    for (const s of this.schedule) {
      if (s.at > now) continue;
      if (s.kind === 0) this.host.shake?.(s.value);
      else this.flash(s.value, s.frames);
      s.at = Infinity;
    }
    this.add.flush(now);
    this.alpha.flush(now);
    this.decals.flush(now);
    this.glyphs.flush(now);
    this.domes.flush(now);
    this.stage.flush(now);
    this.whirls.flush(now);
    for (const p of this.parts) p.flush(now);
    for (const c of this.crowns) {
      if (c.t < 0) continue;
      c.t += dt;
      if (c.t >= CROWN_LIFE) {
        c.t = -1;
        c.group.visible = false;
      } else this.updateCrown(c);
    }
    for (const side of ["player", "enemy"] as const) {
      const b = this.bubbles[side];
      if (b.t < 0) continue;
      b.t += dt;
      const frac = 1 - b.t / EMOTE_LIFE;
      if (frac <= 0) {
        b.t = -1;
        b.sprite.visible = false;
        continue;
      }
      const pop = Math.min(1, b.t * 6);
      b.sprite.scale.setScalar(EMOTE_BUBBLE.scale * (0.2 + 0.8 * pop));
      b.sprite.position.y = EMOTE_BUBBLE.y + b.t * 0.5 / EMOTE_LIFE;
      b.sprite.material.opacity = frac < 0.15 ? frac / 0.15 : 1;
    }
    // Screen flash: hold for its frames, then clear exactly once.
    if (this.flashFrames > 0) {
      this.host.setFlash?.(this.flashLevel);
      this.flashOn = true;
      this.flashFrames--;
      if (this.flashFrames === 0) this.flashLevel = 0;
    } else if (this.flashOn) {
      this.host.setFlash?.(0);
      this.flashOn = false;
    }
  }

  reset(): void {
    this.add.reset();
    this.alpha.reset();
    this.decals.reset();
    this.glyphs.reset();
    this.domes.reset();
    this.stage.reset();
    this.whirls.reset();
    for (const p of this.parts) p.reset();
    for (const c of this.crowns) {
      c.t = -1;
      c.group.visible = false;
    }
    for (const b of Object.values(this.bubbles)) {
      b.t = -1;
      b.sprite.visible = false;
    }
    for (const s of this.schedule) s.at = Infinity;
    this.flashFrames = 0;
    this.flashLevel = 0;
    if (this.flashOn) this.host.setFlash?.(0);
    this.flashOn = false;
  }
}
