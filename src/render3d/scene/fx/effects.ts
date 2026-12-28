/**
 * The FX library the scene modules call: hit sparks, puffs, contact rings,
 * crowns, death scatter, deploy feedback and telegraphs, emotes, the sim
 * projectile meshes, and fxOnEvent, which turns battle events into these
 * effects and the spell recipes in spells.ts.
 *
 * Everything draws through the VfxPool that initFx() hangs on `b.fx`: after
 * init, none of these paths creates a geometry, a material or a canvas
 * (projectile meshes reuse cached geometry/materials and pooled objects).
 */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Side } from "../../../game/arena";
import type { BattleEvent, BattleState, Entity } from "../../../game/battle";
import { getCard, type CardId } from "../../../game/cards";
import { deathStyle } from "../../deathfx";
import { SWARM_RADIUS, SwarmPuffGate, isSwarmCard, sandTeam, softTeam } from "../../swarmFx";
import { MODE_GROUND, MODE_SEGMENT, clearSpec, type ParticleSpec } from "../../particles";
import { FLETCH_CREAM, SHOT_TAIL, projectileStyle, type ProjectileStyle } from "../../projectiles";
import { towerHitLabel, type DamageLabel } from "../../popups";
import { DROP_FALL, spawnRecipe } from "../../spawnfx";
import type { Battle3D } from "../../scene3d";
import { LOOK_AT, PREV_POS, arabic, disposeDeep, toWorld, viewSide, type EntityView } from "../common";
import { addShake } from "../camera";
import { CELL } from "./atlas";
import { VfxPool } from "./pool";
import type { EmoteArt } from "../../../ui/emoteArt";
import { RIBBON_MAX_STEPS, RIBBON_PUFF0, RIBBON_SPACING } from "./presets";
import { SPELL_MIN_PARTICLES, castAbility, castSpell, fxTeamColor, megaSlam as slamRecipe, spellRadius, type SpellContext, type TowerHit } from "./spells";
import { cometImpact } from "./comet";
import { diggerEmerge } from "./burrow";
import { contactHeight, initHits, meleeContact, ribbonsOf, shotFlash, shotImpact, whoStands } from "./hits";
import { RIBBON_POINTS } from "./ribbons";
import { arrowShape, axeShape, ballShape, boneShape, bulletShape, crystalShape, inked, quillShape, sparkShape } from "./shotShapes";

/** The pool behind b.fx (initFx always installs one). */
function V(b: Battle3D): VfxPool {
  return b.fx as VfxPool;
}

/** A crown tower's roof when the battle view has none to read (world units over its foot). */
const ROOF_FALLBACK = { princess: { deck: 2.45, top: 3.6, radius: 1.05 }, king: { deck: 3.0, top: 4.4, radius: 1.41 } };

/**
 * The crown towers of the side a spell at arena (x, y), cast by `side`, can
 * reach with radius `r`: where each stands and where its roof is. Read at
 * the cast, while a tower the spell is about to fell still stands.
 */
export function towerHits(b: Battle3D, side: Side, x: number, y: number, r: number): TowerHit[] {
  const out: TowerHit[] = [];
  for (const e of b.byId.values()) {
    if ((e.kind !== "princess-tower" && e.kind !== "king-tower") || e.side === side) continue;
    if (Math.hypot(e.x - x, e.y - y) > r + e.radius) continue;
    const roof = b.towerRoofOf(e.id) ?? ROOF_FALLBACK[e.kind === "king-tower" ? "king" : "princess"];
    out.push({ x: e.x, y: e.y, reach: e.radius, deck: roof.deck, top: roof.top, radius: roof.radius });
  }
  return out;
}

/** A spell event held until the frame's events are all in (see flushCasts). */
interface PendingCast {
  cardId: CardId;
  x: number;
  y: number;
  side: Side;
  ctx: SpellContext;
}

interface FxState {
  pending: PendingCast[];
  /** The last Electro Wizard drop this frame: its landing zap is smaller. */
  ewiz: { x: number; y: number; side: Side } | null;
  /** Pooled projectile objects by style key. */
  freeProj: Map<string, THREE.Object3D[]>;
  /** The flight of every shot in the air, by its id. */
  shots: Map<number, Shot>;
  /** Landed shots whose tails are still running out, and records to use again. */
  spent: Shot[];
  freeShots: Shot[];
  /** How many swarm members' puffs show at once (swarmFx.ts). */
  swarm: SwarmPuffGate;
}

/** One shot's flight as it is drawn: where it was last tick and is now, whom it flies at, and its tail. */
interface Shot {
  style: ProjectileStyle;
  side: Side;
  /** Launch height, and the battle time of the last tick read. */
  y0: number;
  tick: number;
  /** Arena spot at the last two ticks. */
  px: number;
  py: number;
  cx: number;
  cy: number;
  /** The target as last seen: arena spot, size and the height it is struck at. */
  tx: number;
  ty: number;
  tr: number;
  th: number;
  /** Ground direction of flight. */
  dx: number;
  dz: number;
  splash: number;
  /** Bodies a piercing shot has gone through. */
  pierced: number;
  /** The tail: world points and their times, the oldest first. */
  n: number;
  pts: Float32Array;
  at: Float32Array;
}

const newShot = (): Shot => ({
  style: projectileStyle(null, "princess-tower"), side: "player", y0: 1, tick: -1, px: 0, py: 0, cx: 0, cy: 0,
  tx: 0, ty: 0, tr: 0.5, th: 1, dx: 0, dz: 1, splash: 0, pierced: 0,
  n: 0, pts: new Float32Array(RIBBON_POINTS * 3), at: new Float32Array(RIBBON_POINTS),
});

const STATE = new WeakMap<Battle3D, FxState>();

function fxState(b: Battle3D): FxState {
  let s = STATE.get(b);
  if (!s) {
    s = { pending: [], ewiz: null, freeProj: new Map(), shots: new Map(), spent: [], freeShots: [], swarm: new SwarmPuffGate() };
    STATE.set(b, s);
  }
  return s;
}

/**
 * Build the effects engine and install it as `b.fx`. Called once from the
 * Battle3D constructor, after the camera exists.
 */
export function initFx(b: Battle3D): VfxPool {
  const v = new VfxPool(
    {
      scene: b.scene,
      get camera() {
        return b.camera;
      },
      container: b.container,
      shake: (a) => addShake(b, a),
      // The post pass may expose a flash uniform; feature-detect it.
      setFlash: (a) => (b as Battle3D & { setFlash?: (a: number) => void }).setFlash?.(a),
    },
    { arabic },
  );
  v.beforeUpdate = () => flushCasts(b);
  b.fx = v;
  initHits(b, v); // swing arcs and shot tails (ribbons.ts)
  const st = fxState(b);
  v.parts.push({
    flush: () => undefined,
    reset: () => {
      st.shots.clear();
      st.spent.length = 0;
      st.swarm.reset();
    },
  });
  return v;
}

/**
 * Spells raised this frame play once every event of the frame has been
 * seen, so a King's Salvo (whose 'ability' event follows its fireballs)
 * draws its smaller blasts at the sim's radius.
 */
function flushCasts(b: Battle3D): void {
  const st = fxState(b);
  const v = V(b);
  for (const c of st.pending) castSpell(v, c.cardId, c.x, c.y, c.side, c.ctx);
  st.pending.length = 0;
  st.ewiz = null;
}

const S = clearSpec({} as ParticleSpec);
const TMP = new THREE.Color();

/** Outlined puff of smoke/dust in `color`; `size` 0.5 is a footstep-ish puff, 1+ a burst (capped). */
export function puff(b: Battle3D, ax: number, ay: number, color: number, size = 0.5, lift = 0): void {
  V(b).emit("smoke", ax, ay, { z: lift, color, radius: Math.min(1.25, Math.max(0.35, size * 1.1)) });
}

/** Fast, low contact ring for melee readability without obscuring units. */
export function contactRing(b: Battle3D, ax: number, ay: number, radius: number, color: number): void {
  if (radius <= 0) return;
  V(b).emit("contact", ax, ay, { radius, color });
}

/** Whether `color` is a dull material (stone, dust) rather than something hot. */
function dull(color: number): boolean {
  TMP.setHex(color).getHSL(HSL);
  return HSL.s < 0.35 || HSL.l < 0.3;
}

/**
 * Throw a burst of glowing sparks at an arena point. A dull colour (masonry,
 * dust) throws ramp-shaded chips instead: stone never glows (bloom contract).
 */
export function emitSparks(
  b: Battle3D,
  ax: number,
  ay: number,
  height: number,
  count: number,
  speed: number,
  spread: number,
  color: number,
  size: number,
  life = 0.45,
): void {
  const v = V(b);
  const w = toWorld(ax, ay);
  const n = Math.max(1, Math.round(count * v.scale()));
  if (dull(color)) {
    v.emitWorld("chips", w.x, height, w.z, { color, count: Math.max(2, Math.round(count * 0.7)), radius: Math.max(0.5, size * 5) });
    return;
  }
  TMP.setHex(color);
  for (let i = 0; i < n; i++) {
    const s = clearSpec(S);
    const th = v.rand() * Math.PI * 2;
    const ph = v.rand() * spread;
    const sp = speed * (0.7 + v.rand() * 0.5);
    s.x = w.x;
    s.y = height;
    s.z = w.z;
    s.vx = Math.sin(ph) * Math.cos(th) * sp;
    s.vz = Math.sin(ph) * Math.sin(th) * sp;
    s.vy = Math.cos(ph) * sp;
    s.gravity = 7;
    s.drag = 0.6;
    s.life = life * (0.75 + v.rand() * 0.4);
    s.size0 = size * 2.4;
    s.size1 = size * 0.8;
    s.r0 = TMP.r * 1.8;
    s.g0 = TMP.g * 1.8;
    s.b0 = TMP.b * 1.8;
    s.r1 = TMP.r;
    s.g1 = TMP.g;
    s.b1 = TMP.b;
    s.a0 = 1;
    s.a1 = 0;
    // Round hot dots only (round 10 review: every third was a thin streak, and a
    // spray of them out of one point, a bolt's end or a tower's fall, read for
    // an instant as a small starburst).
    s.cell = CELL.EMBER;
    s.stretch = 0;
    v.spawn("add", s);
  }
}

/** How far in front of its shooter a shot is let go (tiles). */
const MUZZLE_OUT = 0.6;

/** The flash as a shot leaves the bow, barrel or hand, in its own kind; the shot itself is sim-driven. */
export function projectile(b: Battle3D, ev: Extract<BattleEvent, { type: "attack" }>): void {
  const style = projectileStyle(ev.cardId, ev.kind);
  const dx = ev.targetX - ev.x;
  const dz = ev.targetY - ev.y;
  const d = Math.max(1e-3, Math.hypot(dx, dz));
  const w = toWorld(ev.x, ev.y);
  const out = Math.min(MUZZLE_OUT, d * 0.4);
  shotFlash(b, V(b), style, w.x + (dx / d) * out, launchHeight(b, ev.kind, ev.x, ev.y), w.z + (dz / d) * out, dx / d, dz / d);
}

/** The height a shot starts from: a tower's archer on her roof, a flyer in the air, a hand or a bow. */
function launchHeight(b: Battle3D, kind: Entity["kind"], ax: number, ay: number): number {
  const from = whoStands(b, ax, ay, 0.7);
  if (kind === "princess-tower" || kind === "king-tower") {
    const roof = (from && b.towerRoofOf(from.id)) ?? ROOF_FALLBACK[kind === "king-tower" ? "king" : "princess"];
    return roof.deck + 0.75;
  }
  return from?.flying ? 1.85 : 1.05;
}

// --- sim projectiles: cached geometry/materials, pooled objects -----------

const GEO = new Map<string, THREE.BufferGeometry>();
const MAT = new Map<string, THREE.Material>();

function sharedGeo(key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry {
  let g = GEO.get(key);
  if (!g) {
    g = make();
    g.userData.shared = true;
    GEO.set(key, g);
  }
  return g;
}

function sharedMat(key: string, make: () => THREE.Material): THREE.Material {
  let m = MAT.get(key);
  if (!m) {
    m = make();
    m.userData.shared = true;
    MAT.set(key, m);
  }
  return m;
}

function styleKey(s: ProjectileStyle): string {
  return `${s.form}|${s.color}|${s.size}|${s.glow ? 1 : 0}|${s.trail}|${s.fletch ?? 0}`;
}

const HSL = { h: 0, s: 0, l: 0 };

/** A copy of `g` (non-indexed) with every vertex coloured `hex` times `k`. */
function paint(g: THREE.BufferGeometry, hex: number, k = 1, m?: THREE.Matrix4): THREE.BufferGeometry {
  const out = g.index ? g.toNonIndexed() : g.clone();
  g.dispose();
  if (m) out.applyMatrix4(m);
  out.deleteAttribute("uv");
  const n = out.getAttribute("position").count;
  const col = new Float32Array(n * 3);
  TMP.setHex(hex);
  for (let i = 0; i < n; i++) {
    col[i * 3] = TMP.r * k;
    col[i * 3 + 1] = TMP.g * k;
    col[i * 3 + 2] = TMP.b * k;
  }
  out.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return out;
}

const M4 = new THREE.Matrix4();
const Q = new THREE.Quaternion();
const E = new THREE.Euler();
const S3 = new THREE.Vector3();
const P3 = new THREE.Vector3();

function xform(x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1): THREE.Matrix4 {
  return M4.compose(P3.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), S3.set(sx, sy, sz)).clone();
}

/** Unlit vertex-coloured material; `hot` keeps HDR colours (cores) and adds light. */
function vcMat(key: string, hot: boolean, additive = false): THREE.Material {
  return sharedMat(`vc|${key}`, () => {
    const m = new THREE.MeshBasicMaterial({ vertexColors: true });
    if (hot) m.toneMapped = false;
    if (additive) {
      m.transparent = true;
      m.depthWrite = false;
      m.blending = THREE.AdditiveBlending;
    }
    return m;
  });
}

/** The core colour of a hot shot: its own hue, lifted above the bloom threshold. */
function coreColor(hex: number, out: THREE.Color): THREE.Color {
  out.setHex(hex).getHSL(HSL);
  out.setHSL(HSL.h, Math.min(1, HSL.s), 0.72);
  return out.multiplyScalar(2.3);
}

/** A fireball's petals and core are drawn this much larger than the style's orb size. */
export const FIREBALL_SCALE = 1.4;
/** The fireball core's radius as a share of its size: small, so the three petals read round it. */
export const FIREBALL_CORE = 0.38;
/** Scales the fireball core's colour to linear luminance about 1.16 (it was 1.74, a white bloom star). */
export const FIREBALL_CORE_HDR = 1.85;
/**
 * The fireball core's colour: a warm orange-gold at linear luminance about
 * 1.16, over the bloom threshold (it is a core) but only just, so it glows
 * orange instead of blooming into a white star over its petals.
 */
export function fireballCoreColor(out: THREE.Color): THREE.Color {
  out.setHex(0xffb347).getHSL(HSL);
  out.setHSL(HSL.h, 1, 0.62);
  return out.multiplyScalar(FIREBALL_CORE_HDR);
}

/** Three-tone toon flame petals (red-orange shell, orange body) round a core, pointing back. */
function fireballGeometry(size: number): THREE.BufferGeometry {
  return sharedGeo(`fireball-petals|${size}`, () => {
    const parts: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const ox = Math.cos(a) * size * 0.42;
      const oy = Math.sin(a) * size * 0.42;
      // Each petal tilts outward from the flight axis (-z is behind the shot).
      const tilt = 0.42;
      parts.push(paint(new THREE.SphereGeometry(size * 0.62, 10, 8), 0xe2471b, 1, xform(ox, oy, -size * 0.75, Math.sin(a) * tilt, -Math.cos(a) * tilt, 0, 0.72, 0.72, 1.9)));
      parts.push(paint(new THREE.SphereGeometry(size * 0.48, 10, 8), 0xff9a2e, 1, xform(ox * 0.8, oy * 0.8, -size * 0.45, Math.sin(a) * tilt, -Math.cos(a) * tilt, 0, 0.72, 0.72, 1.6)));
    }
    return inked(parts);
  });
}

/** The Lamp Keeper's beam: a hot streak (additive, fading to nothing at its tail). */
function tracerGeometry(color: number): THREE.BufferGeometry {
  return sharedGeo(`tracer|${color}`, () => {
    const len = 1.3;
    const g = new THREE.CylinderGeometry(0.1, 0.02, len, 6, 1).toNonIndexed();
    g.applyMatrix4(xform(0, 0, -len / 2, Math.PI / 2));
    g.deleteAttribute("uv");
    const pos = g.getAttribute("position");
    const col = new Float32Array(pos.count * 3);
    const c = coreColor(color, new THREE.Color());
    for (let i = 0; i < pos.count; i++) {
      const f = Math.min(1, Math.max(0, 1 + pos.getZ(i) / len)); // 1 at the head, 0 at the tail
      col[i * 3] = c.r * f * f;
      col[i * 3 + 1] = c.g * f * f;
      col[i * 3 + 2] = c.b * f * f;
    }
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    const ball = paint(new THREE.SphereGeometry(0.13, 8, 6), 0xffffff, 0, undefined);
    const bc = ball.getAttribute("color");
    for (let i = 0; i < bc.count; i++) bc.setXYZ(i, c.r, c.g, c.b);
    const out = mergeGeometries([g, ball], false)!;
    g.dispose();
    ball.dispose();
    return out;
  });
}

/**
 * The Kite Flyer's swooping kite (round 11): a delta sail pointing along its
 * flight, three panels (no spars, never a cross) and a short tail of bows.
 */
function kiteGeometry(size: number, color: number): THREE.BufferGeometry {
  return sharedGeo(`kite|${size}|${color}`, () => {
    const tri = (pts: [number, number][], hex: number): THREE.BufferGeometry => {
      const shape = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x * size, y * size)));
      // Lying flat, nose forward along +z (the flight).
      return paint(new THREE.ExtrudeGeometry(shape, { depth: 0.03, bevelEnabled: false }), hex, 1, xform(0, 0, 0, -Math.PI / 2));
    };
    return inked([
      tri([[0, 1], [-1, -0.8], [-0.3, -0.8]], color),
      tri([[0, 1], [-0.3, -0.8], [0.3, -0.8]], 0xf2d24a),
      tri([[0, 1], [0.3, -0.8], [1, -0.8]], color),
      ...[0, 1, 2].map((i) => paint(new THREE.SphereGeometry(size * 0.16, 6, 5), i % 2 ? 0xf2d24a : 0x9ad8b8, 1, xform(0, 0.01, -size * (1.05 + i * 0.35)))),
    ]);
  });
}

/** The falconer's falcon diving (round 11): a brown body, cream breast, wings spread wide, gold beak forward. */
function falconGeometry(size: number, color: number): THREE.BufferGeometry {
  return sharedGeo(`falcon|${size}|${color}`, () => inked([
    paint(new THREE.SphereGeometry(size * 0.5, 10, 8), color, 1, xform(0, 0, 0, 0, 0, 0, 0.8, 0.7, 1.5)),
    paint(new THREE.SphereGeometry(size * 0.36, 8, 6), 0xe8dcc0, 1, xform(0, -size * 0.12, size * 0.15, 0, 0, 0, 0.8, 0.6, 1.2)),
    paint(new THREE.SphereGeometry(size * 0.3, 8, 6), color, 1, xform(0, size * 0.05, size * 0.75)),
    paint(new THREE.ConeGeometry(size * 0.1, size * 0.3, 6), 0xf2c14e, 1, xform(0, 0, size * 1.05, Math.PI / 2)),
    // The wings: long rounded feathers swept back a little.
    paint(new THREE.SphereGeometry(size * 0.5, 10, 6), 0x5c3c22, 1, xform(size * 0.85, size * 0.05, -size * 0.1, 0, 0.35, 0, 1.6, 0.14, 0.6)),
    paint(new THREE.SphereGeometry(size * 0.5, 10, 6), 0x5c3c22, 1, xform(-size * 0.85, size * 0.05, -size * 0.1, 0, -0.35, 0, 1.6, 0.14, 0.6)),
    paint(new THREE.ConeGeometry(size * 0.3, size * 0.5, 6), color, 1, xform(0, 0, -size * 0.85, -Math.PI / 2, 0, 0, 1, 1, 0.35)),
  ]));
}

/** An arrow-shaped missile oriented along its flight path (one draw). */
export function makeArrow(color: number, length = 1.1, fletch = FLETCH_CREAM): THREE.Group {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(sharedGeo(`arrow|${color}|${fletch}|${length}`, () => arrowShape(color, fletch, length)), vcMat("plain", false)));
  return g;
}

/** A shape that turns as it flies, inside a frame that points along its flight. */
function turning(geo: THREE.BufferGeometry, axis: "x" | "y" | "z", rate: number): THREE.Group {
  const g = new THREE.Group();
  const m = new THREE.Mesh(geo, vcMat("plain", false));
  g.add(m);
  g.userData.spin = m;
  g.userData.spinAxis = axis;
  g.userData.spinRate = rate;
  return g;
}

function buildProjectile(style: ProjectileStyle): THREE.Object3D {
  const key = `${style.size}|${style.color}`;
  switch (style.form) {
    case "arrow": {
      const g = makeArrow(style.color, 1.1, style.fletch ?? FLETCH_CREAM);
      if (style.glow) {
        // A magic or flaming arrow carries a small hot tip.
        const tip = new THREE.Mesh(
          sharedGeo("arrow-glow", () => new THREE.SphereGeometry(0.13, 8, 6)),
          sharedMat(`core|${style.fletch}`, () => new THREE.MeshBasicMaterial({ color: coreColor(style.fletch ?? style.color, new THREE.Color()), toneMapped: false })),
        );
        tip.position.z = 0.66;
        g.add(tip);
      }
      return g;
    }
    case "fireball": {
      const g = new THREE.Group();
      // Shots read at phone size: the fireball flies a size up from the old orb.
      const size = style.size * FIREBALL_SCALE;
      const core = new THREE.Mesh(
        sharedGeo(`core|${size}`, () => new THREE.SphereGeometry(size * FIREBALL_CORE, 12, 9)),
        sharedMat(`fire-core|${style.color}`, () => new THREE.MeshBasicMaterial({ color: fireballCoreColor(new THREE.Color()), toneMapped: false })),
      );
      core.name = "core";
      const petals = new THREE.Mesh(fireballGeometry(size), vcMat("plain", false));
      petals.name = "petals";
      g.add(petals, core);
      g.userData.spin = petals;
      return g;
    }
    case "tracer":
      if (style.kind === "bullet") return new THREE.Mesh(sharedGeo(`bullet|${key}`, () => bulletShape(style.size)), vcMat("plain", false));
      return new THREE.Mesh(tracerGeometry(style.color), vcMat("hot-add", true, true));
    case "bolt":
      return turning(sharedGeo(`bolt|${key}`, () => sparkShape(style.size, style.color)), "z", 14);
    case "shard":
      return turning(sharedGeo(`shard|${key}`, () => crystalShape(style.size, style.color)), "z", 7);
    case "axe":
      return turning(sharedGeo(`axe|${key}`, () => axeShape(style.size, style.color)), "y", -20);
    case "bone":
      return turning(sharedGeo(`bone|${key}`, () => boneShape(style.size, style.color)), "x", 17);
    case "quill":
      return new THREE.Mesh(sharedGeo(`quill|${key}`, () => quillShape(style.size, style.color)), vcMat("plain", false));
    case "kite":
      return new THREE.Mesh(kiteGeometry(style.size, style.color), vcMat("plain", false));
    case "falcon":
      return new THREE.Mesh(falconGeometry(style.size, style.color), vcMat("plain", false));
    default:
      // A cannonball or a magic orb: its own hue with a lit cap, never a white blob.
      return new THREE.Mesh(sharedGeo(`orb|${key}`, () => ballShape(style.size, style.color)), vcMat("plain", false));
  }
}

/**
 * A smoke ribbon from `prev` to (x, y, z): puffs at most RIBBON_SPACING of
 * their birth size apart whatever the frame rate, so the trail reads as one
 * ribbon and never as a dotted chain of beads. A lower quality sheds fewer,
 * each born bigger, so the ribbon stays whole.
 */
function shedRibbon(v: VfxPool, preset: string, x: number, y: number, z: number, prev: THREE.Vector3, color: number, radius: number): void {
  if (prev.lengthSq() === 0) {
    v.emitWorld(preset, x, y, z, { color, radius });
    return;
  }
  const d = Math.hypot(x - prev.x, y - prev.y, z - prev.z);
  const want = Math.max(1, Math.ceil(d / (RIBBON_PUFF0 * radius * RIBBON_SPACING)));
  const n = Math.min(RIBBON_MAX_STEPS, Math.max(1, Math.round(want * Math.max(0.05, v.scale()))));
  const r = radius * Math.min(2, want / n);
  for (let i = 1; i <= n; i++) {
    const f = i / n;
    v.emitWorld(preset, prev.x + (x - prev.x) * f, prev.y + (y - prev.y) * f, prev.z + (z - prev.z) * f, { color, radius: r });
  }
}

/** What a shot sheds this frame at world point (x, y, z), moving from `prev`. */
function shedTrail(v: VfxPool, style: ProjectileStyle, x: number, y: number, z: number, prev: THREE.Vector3): void {
  // Trails shed per frame: the quality's particle scale thins them like every preset.
  const roll = v.rand() / Math.max(0.05, v.scale());
  switch (style.trail) {
    case "embers": {
      // The smoke ribbon, with a lick of flame and the odd ember.
      shedRibbon(v, "ribbon-puff", x, y, z, prev, 0x8a7a6e, style.size / 0.22); // warm grey: lighter than the shot
      if (roll < 0.35) v.emitWorld("flame-lick", x, y, z, { radius: style.size / 0.3, count: 1 });
      if (roll > 0.7 && roll < 1) {
        const s = clearSpec(S);
        s.x = x;
        s.y = y;
        s.z = z;
        s.vx = (v.rand() - 0.5) * 0.8;
        s.vy = 0.3 + v.rand() * 0.6;
        s.vz = (v.rand() - 0.5) * 0.8;
        s.drag = 2;
        s.life = 0.22 + v.rand() * 0.15;
        s.size0 = 0.16;
        s.size1 = 0.03;
        TMP.setHex(0xff9a3c);
        s.r0 = TMP.r * 1.8;
        s.g0 = TMP.g * 1.8;
        s.b0 = TMP.b * 1.8;
        s.r1 = TMP.r;
        s.g1 = TMP.g;
        s.b1 = TMP.b;
        s.cell = CELL.EMBER;
        v.spawn("add", s);
      }
      return;
    }
    case "smoke":
      shedRibbon(v, "ribbon-puff", x, y, z, prev, 0x6f6a64, 0.9);
      return;
    case "frost":
      shedRibbon(v, "ribbon-puff", x, y, z, prev, 0xbfe6fb, 0.7);
      return;
    case "sparkle": {
      if (roll > 0.55) return;
      const s = clearSpec(S);
      s.x = x;
      s.y = y;
      s.z = z;
      s.vx = (v.rand() - 0.5) * 0.6;
      s.vy = 0.2 + v.rand() * 0.4;
      s.vz = (v.rand() - 0.5) * 0.6;
      s.drag = 2;
      s.life = 0.3;
      s.size0 = 0.2;
      s.size1 = 0.05;
      s.spin = 6;
      TMP.setHex(style.impactColor);
      s.r0 = s.r1 = TMP.r * 1.3;
      s.g0 = s.g1 = TMP.g * 1.3;
      s.b0 = s.b1 = TMP.b * 1.3;
      s.a1 = 0;
      s.cell = CELL.GLINT;
      v.spawn("add", s);
      return;
    }
    case "electric": {
      if (prev.lengthSq() === 0) return;
      // A jagged crackle from where the bolt was to where it is.
      const s = clearSpec(S);
      s.x = (x + prev.x) / 2 + (v.rand() - 0.5) * 0.18;
      s.y = (y + prev.y) / 2 + (v.rand() - 0.5) * 0.18;
      s.z = (z + prev.z) / 2 + (v.rand() - 0.5) * 0.18;
      s.vx = (x - prev.x) * 1.6;
      s.vy = (y - prev.y) * 1.6 + (v.rand() - 0.5) * 0.3;
      s.vz = (z - prev.z) * 1.6;
      s.mode = MODE_SEGMENT;
      s.life = 0.14;
      s.size0 = s.size1 = 0.16;
      s.cell = CELL.BOLT;
      TMP.setHex(style.color);
      s.r0 = TMP.r * 1.8;
      s.g0 = TMP.g * 1.8;
      s.b0 = TMP.b * 1.8;
      s.r1 = TMP.r;
      s.g1 = TMP.g;
      s.b1 = TMP.b;
      s.a1 = 0;
      v.spawn("add", s);
      return;
    }
    default:
      return;
  }
}

/** A projectile's view for `style` (tools and tests; the battle pools them in syncProjectiles). */
export function buildProjectileView(style: ProjectileStyle): THREE.Object3D {
  return buildProjectile(style);
}

/** What a shot of `style` sheds at world (x, y, z), having come from `prev` (tools and tests). */
export function shedProjectileTrail(b: Battle3D, style: ProjectileStyle, x: number, y: number, z: number, prev: THREE.Vector3): void {
  shedTrail(V(b), style, x, y, z, prev);
}

const TRAIL_PREV = new THREE.Vector3();

/** Start the record of a shot first seen this frame. */
function beginShot(b: Battle3D, st: FxState, p: BattleState["projectiles"][number], style: ProjectileStyle): Shot {
  const shot = st.freeShots.pop() ?? newShot();
  shot.style = style;
  shot.side = p.side;
  shot.y0 = launchHeight(b, p.sourceKind, p.sx, p.sy);
  shot.tick = -1;
  shot.px = shot.cx = p.sx;
  shot.py = shot.cy = p.sy;
  shot.tx = p.x;
  shot.ty = p.y;
  shot.tr = 0.5;
  shot.th = 1;
  shot.dx = p.dirX ?? 0;
  shot.dz = p.dirY ?? 1;
  shot.splash = p.splashRadius;
  shot.pierced = 0;
  shot.n = 0;
  return shot;
}

/** Add the shot's spot to its tail; the head follows every frame, the older points stand a step apart. */
function pushTail(shot: Shot, x: number, y: number, z: number, now: number, step: number): void {
  const { pts, at } = shot;
  if (shot.n < 2 || now - at[shot.n - 2] >= step) {
    if (shot.n === RIBBON_POINTS) {
      pts.copyWithin(0, 3);
      at.copyWithin(0, 1);
      shot.n--;
    }
    shot.n++;
  }
  const i = shot.n - 1;
  pts[i * 3] = x;
  pts[i * 3 + 1] = y;
  pts[i * 3 + 2] = z;
  at[i] = now;
}

const TAIL_PTS = new Float32Array(RIBBON_POINTS * 3);

/** Draw a shot's tail as it stands at `now`; false once it has run out. */
function drawTail(b: Battle3D, shot: Shot, now: number): boolean {
  const tail = SHOT_TAIL[shot.style.kind];
  let from = 0;
  while (from < shot.n && now - shot.at[from] > tail.seconds) from++;
  const n = shot.n - from;
  if (n < 2) return false;
  TAIL_PTS.set(shot.pts.subarray(from * 3, shot.n * 3));
  ribbonsOf(b)?.strip(TAIL_PTS, n, tail.width, tail.core, tail.end ?? fxTeamColor(shot.side), tail.alpha, 0.2);
  return true;
}

/** A shot that is gone from the battle: its hit where it struck, or a small puff when its target fell first. */
function endShot(b: Battle3D, v: VfxPool, shot: Shot, last: THREE.Vector3): void {
  const w = toWorld(shot.tx, shot.ty);
  const near = Math.hypot(shot.tx - shot.cx, shot.ty - shot.cy) <= shot.tr + 0.7;
  if (!near || shot.pierced > 0) {
    if (shot.pierced === 0) v.emitWorld("shot-smoke", last.x, last.y, last.z, { radius: 0.8 });
    return;
  }
  const back = shot.tr * 0.7;
  const x = w.x - shot.dx * back;
  const z = w.z - shot.dz * back;
  pushTail(shot, x, shot.th, z, v.now, 0);
  shotImpact(b, v, shot.style, x, shot.th, z, shot.dx, shot.dz, shot.splash);
}

/**
 * Mirror the sim's in-flight projectiles as meshes, each with a tail and a
 * hit of its own kind. `alpha` is the fraction of a tick since `state`: a
 * shot is drawn between its last two spots, so it glides at any frame rate.
 */
export function syncProjectiles(b: Battle3D, state: BattleState, alpha = 1): void {
  const st = fxState(b);
  const v = V(b);
  const seen = b.projSeen;
  seen.clear();
  for (const p of state.projectiles) {
    seen.add(p.id);
    let view = b.projViews.get(p.id);
    let shot = st.shots.get(p.id);
    if (!view || !shot) {
      const style = projectileStyle(p.cardId, p.sourceKind, p.towerTroop ?? null);
      const key = styleKey(style);
      if (!view) {
        view = st.freeProj.get(key)?.pop() ?? buildProjectile(style);
        view.userData.projKey = key;
        view.position.set(0, 0, 0);
        b.scene.add(view);
        b.projViews.set(p.id, view);
      }
      shot = beginShot(b, st, p, style);
      st.shots.set(p.id, shot);
    }
    const style = shot.style;
    if (shot.tick !== state.time) {
      shot.tick = state.time;
      shot.px = shot.cx;
      shot.py = shot.cy;
      shot.cx = p.x;
      shot.cy = p.y;
      const mx = shot.cx - shot.px;
      const my = shot.cy - shot.py;
      const m = Math.hypot(mx, my);
      if (m > 1e-4) {
        shot.dx = mx / m;
        shot.dz = my / m;
      }
    }
    // Arc by flight progress: launch point -> current target leg.
    const target = b.byId.get(p.targetId);
    if (target) {
      shot.tx = target.x;
      shot.ty = target.y;
      shot.tr = target.radius;
      shot.th = contactHeight(target);
    }
    const a = Math.min(1, Math.max(0, alpha));
    const ax = shot.px + (shot.cx - shot.px) * a;
    const ay = shot.py + (shot.cy - shot.py) * a;
    const traveled = Math.hypot(ax - p.sx, ay - p.sy);
    const remaining = target ? Math.hypot(target.x - ax, target.y - ay) : 0;
    const frac = traveled / Math.max(0.001, traveled + remaining);
    const w = toWorld(ax, ay);
    // Scratch vectors: no allocation in the render loop.
    PREV_POS.copy(view.position);
    TRAIL_PREV.copy(view.position);
    // A piercing shot flies level down its line, whatever it was aimed at.
    const to = p.pierce ? shot.y0 : shot.th;
    view.position.set(w.x, shot.y0 + (to - shot.y0) * frac + Math.sin(frac * Math.PI) * style.arc, w.z);
    if (PREV_POS.lengthSq() > 0 && PREV_POS.distanceToSquared(view.position) > 1e-6) {
      LOOK_AT.copy(view.position).multiplyScalar(2).sub(PREV_POS);
      view.lookAt(LOOK_AT);
    } else if (PREV_POS.lengthSq() === 0) {
      view.lookAt(view.position.x + shot.dx, view.position.y, view.position.z + shot.dz);
    }
    // Petals and crystals spin about the flight axis, an axe whirls flat, a bone tumbles.
    const spin = view.userData.spin as THREE.Object3D | undefined;
    if (spin) spin.rotation[(view.userData.spinAxis as "x" | "y" | "z" | undefined) ?? "z"] = v.now * ((view.userData.spinRate as number | undefined) ?? 11);
    shedTrail(v, style, view.position.x, view.position.y, view.position.z, TRAIL_PREV);
    pushTail(shot, view.position.x, view.position.y, view.position.z, v.now, SHOT_TAIL[style.kind].seconds / (RIBBON_POINTS - 3));
    drawTail(b, shot, v.now);
    // A piercing shot bursts on every body it goes through.
    if (p.hitIds && p.hitIds.length > shot.pierced) {
      for (let i = shot.pierced; i < p.hitIds.length; i++) {
        const hit = b.byId.get(p.hitIds[i]);
        if (!hit) continue;
        const h = toWorld(hit.x, hit.y);
        shotImpact(b, v, style, h.x, contactHeight(hit), h.z, shot.dx, shot.dz, 0);
      }
      shot.pierced = p.hitIds.length;
    }
  }
  for (const [id, view] of b.projViews) {
    if (seen.has(id)) continue;
    const shot = st.shots.get(id);
    if (shot) {
      endShot(b, v, shot, view.position);
      st.shots.delete(id);
      st.spent.push(shot);
    }
    b.scene.remove(view);
    const key = view.userData.projKey as string;
    let free = st.freeProj.get(key);
    if (!free) st.freeProj.set(key, (free = []));
    free.push(view);
    b.projViews.delete(id);
  }
  // Tails of landed shots run out into the hit.
  for (let i = st.spent.length - 1; i >= 0; i--) {
    if (drawTail(b, st.spent[i], v.now)) continue;
    st.freeShots.push(st.spent[i]);
    st.spent[i] = st.spent[st.spent.length - 1];
    st.spent.pop();
  }
}

/** Team colour for telegraphs: viewer-relative, in the player's palette. */
function teamColor(side: Side): number {
  return fxTeamColor(side);
}

/**
 * Deploy telegraph, for both sides: a team-coloured ring at the drop point
 * and a falling shadow that shrinks onto it as the troop falls.
 */
export function deployTelegraph(b: Battle3D, side: Side, cardId: CardId, ax: number, ay: number): void {
  const v = V(b);
  const card = getCard(cardId);
  const r = card.kind === "building" ? 1.35 : card.kind === "troop" && card.count > 3 ? 1.5 : 1.05;
  // The mark of a troop falling in gives way to its landing's own hoop (animate.ts dropLanded); anything else keeps it.
  const falls = card.kind === "troop" && !card.deployAnywhere && spawnRecipe(cardId).kind === "drop";
  v.decal("ring", ax, ay, r, { color: teamColor(side), r0: r * 1.45, grow: DROP_FALL + 0.05, life: falls ? DROP_FALL + 0.35 : 1.3, alpha: 0.95 });
  // A tunneller arrives from below, not from the sky: no falling shadow.
  if (card.kind === "troop" && card.deployAnywhere) return;
  v.decal("shadow", ax, ay, r * 0.5, { r0: r * 1.5, grow: DROP_FALL, life: DROP_FALL + 0.08, alpha: 0.6 });
}

/**
 * A rock creature crumbling: big stone chunks, grit and a rolling dust
 * ring (the body's own baked parts shatter on top, see deathfx).
 */
export function crumble(b: Battle3D, ax: number, ay: number, color: number, scale: number): void {
  const v = V(b);
  v.emit("debris", ax, ay, { color, radius: 0.9 * scale, count: Math.round(12 * scale) });
  v.emit("chips", ax, ay, { color, radius: 0.8 * scale, z: 0.6 * scale });
  v.emit("deployPuff", ax, ay, { radius: 1.4 * scale });
  if (scale >= 1) v.shake(0.3);
}

/**
 * A swarm member lands or falls (swarmFx.ts): a small, quick puff in a soft
 * version of its team's colour (in the Golden Age a sand puff tinted toward
 * it, and never bones), plus three quick bones for a Classic skeleton. At
 * most SWARM_PUFF_CAP show at once: past that the body lands or falls alone
 * (returns false).
 */
export function swarmPuff(b: Battle3D, ax: number, ay: number, side: Side, bones: boolean): boolean {
  const v = V(b);
  if (!fxState(b).swarm.admit(v.now)) return false;
  const team = fxTeamColor(side);
  v.emit("swarm-puff", ax, ay, { color: arabic ? sandTeam(team) : softTeam(team) });
  if (bones && !arabic) v.emit("swarm-bones", ax, ay);
  return true;
}

/** Whether a troop is swarm-sized (one of many small ones). */
export function swarmSized(e: Pick<Entity, "kind" | "radius">): boolean {
  return e.kind === "troop" && e.radius <= SWARM_RADIUS;
}

/** Bone shards scattering from a fallen skeleton. */
export function boneScatter(b: Battle3D, ax: number, ay: number, color: number): void {
  V(b).emit("boneShards", ax, ay, { color });
}

/** Electric burst for a broken war machine. */
export function sparkBurst(b: Battle3D, ax: number, ay: number, color: number): void {
  V(b).emit("spark-burst", ax, ay, { color });
}

/** The balloon envelope tears and vents as it falls. */
export function deflate(b: Battle3D, ax: number, ay: number, color: number): void {
  V(b).emit("deflate", ax, ay, { color });
}

/** A camp's canvas: the Classic Bone Camp's patched cream, the Golden Age tent's. */
export function campCanvas(golden = arabic): number {
  return golden ? 0xf0e4c8 : 0xeadcbc;
}

/**
 * The cloth sewn on a camp's canvas: the Bone Camp's green patches, the
 * Golden Age tent's turquoise band (characters3d.ts builds both tents).
 */
export function campAccent(golden = arabic): number {
  return golden ? 0x1aa3a0 : 0x6f9a52;
}

/** How many of a camp's flying scraps are its accent cloth, against its canvas (presets.ts "camp-scraps"). */
export const CAMP_ACCENT_SCRAPS = 3;

/**
 * A camp (the Tombstone card: the Bone Camp, the Golden Age المعسكر) folds
 * up: a low puff of its dust and big scraps of its canvas, each with an ink
 * rim, fluttering down and lying a moment where it stood; a few are its
 * accent cloth. Never a tower's collapse. The ink rims read on the pale
 * sand courts, where the plain cream scraps used to vanish.
 */
export function campFold(b: Battle3D, ax: number, ay: number): void {
  puff(b, ax, ay, 0x8b7c69, 1.2);
  V(b).emit("camp-scraps", ax, ay, { color: campCanvas() });
  V(b).emit("camp-scraps", ax, ay, { color: campAccent(), count: CAMP_ACCENT_SCRAPS });
}

/** Whether world (x, z) is on a tower's footprint (its hits print larger). */
function onTower(b: Battle3D, x: number, z: number): boolean {
  for (const e of b.byId.values()) {
    if (e.kind !== "princess-tower" && e.kind !== "king-tower") continue;
    const w = toWorld(e.x, e.y);
    if (Math.abs(w.x - x) < 1.3 && Math.abs(w.z - z) < 1.3) return true;
  }
  return false;
}

/**
 * Floating combat text that rises and fades (pooled glyph quads). `target`
 * (the entity's id) makes hits merge only on the same target; without it,
 * numbers on the same spot merge.
 */
export function damagePopup(b: Battle3D, x: number, y: number, z: number, label: DamageLabel, target?: number): void {
  const v = V(b);
  if (onTower(b, x, z)) label = towerHitLabel(label);
  v.popup(x, y, z, label.text, label.scale, label.color, label.crit === true, target);
  if (label.crit) v.emitWorld("big-hit", x, y * 0.5, z);
}

/** A golden crown rises, spins, and fades over a fallen tower. */
export function crownPop(b: Battle3D, ax: number, ay: number): void {
  const v = V(b);
  v.crown(ax, ay);
  v.emit("crit", ax, ay, { z: 1.2, color: 0xfbbf24, radius: 1.2 });
}

/** Dark necromantic disc that summoned skeletons rise through. */
export function summonPortal(b: Battle3D, ax: number, ay: number, accent = 0x76ff03): void {
  V(b).emit("portal", ax, ay, { color: accent });
}

/** Mega Knight sky-slam, timed to land as he hits the ground. */
export function megaSlam(b: Battle3D, ax: number, ay: number): void {
  slamRecipe(V(b), ax, ay);
}

/** Roaring red shockwave + steam when a sleeping king wakes up. */
export function kingWakeBurst(b: Battle3D, side: Side): void {
  const v = V(b);
  const z = side === "player" ? 14.5 : -14.5; // king tower rows
  v.emitWorld("shockwave", 0, 0.1, z, { radius: 4.5, color: 0xff5252 });
  v.emitWorld("steam", 0, 0, z);
  v.shake(0.35);
}

/** Drop feedback at your deploy point: a soft glow in your team colour on the ground (never white). */
export function deployFlash(b: Battle3D, ax: number, ay: number): void {
  const v = V(b);
  const w = toWorld(ax, ay);
  const s = clearSpec(S);
  s.x = w.x;
  s.y = 0.05;
  s.z = w.z;
  s.mode = MODE_GROUND;
  s.life = 0.3;
  s.size0 = 1.6;
  s.size1 = 3.6;
  s.cell = CELL.SOFT;
  TMP.setHex(fxTeamColor(viewSide));
  s.r0 = s.r1 = TMP.r;
  s.g0 = s.g1 = TMP.g;
  s.b0 = s.b1 = TMP.b;
  s.a0 = 0.45;
  s.a1 = 0;
  v.spawn("alpha", s);
}

/** An emote bubble floating above a side's king tower. */
export function emote(b: Battle3D, side: Side, art: EmoteArt): void {
  V(b).emote(side, art, side === "player" ? 13.5 : -13.5); // just above each king tower
}

/**
 * Entry flourish for a freshly built view: a dark portal for risers, a
 * sky-slam shockwave for the Mega Knight. A troop that drops in raises its
 * dust when it lands, not while it falls.
 */
export function spawnFlourish(b: Battle3D, view: EntityView, e: Entity): void {
  // A tunneller is still underground: its entrance is the emerge burst.
  if (e.burrowTimer > 0) return;
  const swarm = view.isTroop && swarmSized(e);
  if (view.spawnStyle === "rise") {
    // A swarm rising together: at most SWARM_PUFF_CAP portals at once.
    if (!swarm || fxState(b).swarm.admit(V(b).now)) summonPortal(b, e.x, e.y, view.spawnColor);
  } else if (view.spawnStyle === "slam") megaSlam(b, e.x, e.y);
  // Everyone else is still in the air: the dust and the hoop come as it lands (animate.ts dropLanded).
}

/** Age every timed effect; expired ones leave the scene and free the GPU. */
export function updateEffects(b: Battle3D, dt: number): void {
  if (b.effects.length === 0) return;
  b.effects = b.effects.filter((f) => {
    if (f.delay > 0) {
      f.delay -= dt;
      if (f.delay > 0) return true;
      f.obj.visible = true;
    }
    f.ttl -= dt;
    if (f.ttl <= 0) {
      b.scene.remove(f.obj);
      disposeDeep(f.obj);
      return false;
    }
    f.update(f.ttl / f.ttl0);
    return true;
  });
}

/** Spell, ability, attack, deploy and troop-death effects for a battle event. */
export function fxOnEvent(b: Battle3D, ev: BattleEvent): void {
  const v = V(b);
  const st = fxState(b);
  switch (ev.type) {
    case "deploy":
      deployTelegraph(b, ev.side, ev.cardId, ev.x, ev.y);
      if (ev.cardId === "electro-wizard") st.ewiz = { x: ev.x, y: ev.y, side: ev.side };
      break;
    case "spell": {
      const ctx: SpellContext = {};
      if (ev.cardId === "zap" && st.ewiz && st.ewiz.side === ev.side && st.ewiz.x === ev.x && st.ewiz.y === ev.y) {
        ctx.ewiz = true;
      }
      // The towers it reaches, read now (the widest radius this card can have).
      ctx.towers = towerHits(b, ev.side, ev.x, ev.y, spellRadius(ev.cardId, ctx));
      st.pending.push({ cardId: ev.cardId, x: ev.x, y: ev.y, side: ev.side, ctx });
      break;
    }
    case "ability":
      if (ev.ability === "salvo") {
        for (const c of st.pending) if (c.cardId === "fireball" && c.side === ev.side) c.ctx.salvo = true;
      }
      castAbility(v, ev.ability, ev.x, ev.y, ev.side);
      break;
    case "attack":
      if (ev.ranged) {
        projectile(b, ev);
      } else {
        // Melee landed: a pop shaped like the blow, on the near side of its
        // target (the camera kick and hit-stop follow in viewsOnEvent; the
        // swing itself is drawn with the body, animate.ts).
        meleeContact(b, v, ev);
      }
      break;
    case "emerge":
      diggerEmerge(v, ev.x, ev.y);
      break;
    case "spell-land": {
      const r = spellRadius(ev.cardId);
      const towers = towerHits(b, ev.side, ev.x, ev.y, r);
      v.atLeast(SPELL_MIN_PARTICLES, () => cometImpact(v, ev.x, ev.y, r, towers));
      b.hitStop.punch(0.06);
      break;
    }
    case "death":
      if (ev.kind === "troop") {
        const style = deathStyle(ev.cardId);
        if (isSwarmCard(ev.cardId)) {
          swarmPuff(b, ev.x, ev.y, ev.side, style.kind === "bones");
          break;
        }
        if (style.kind === "crumble") crumble(b, ev.x, ev.y, style.color, style.scale);
        else if (style.kind === "bones") boneScatter(b, ev.x, ev.y, style.color);
        else if (style.kind === "sparks") sparkBurst(b, ev.x, ev.y, style.color);
        else if (style.kind === "deflate") deflate(b, ev.x, ev.y, style.color);
        else puff(b, ev.x, ev.y, style.color, style.scale);
        if (style.kind !== "puff") emitSparks(b, ev.x, ev.y, 0.6, style.particles, 3.5, 1.5, style.color, 0.09 * style.scale, 0.5);
      }
      break;
    default:
      break;
  }
}
