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
import type { Side } from "../../../game/arena";
import type { BattleEvent, BattleState, Entity } from "../../../game/battle";
import { getCard, type CardId } from "../../../game/cards";
import { deathStyle } from "../../deathfx";
import { SWARM_RADIUS, SwarmPuffGate, isSwarmCard, sandTeam, softTeam } from "../../swarmFx";
import { MODE_GROUND } from "../../particles";
import { FLETCH_CREAM, SHOT_TAIL, projectileStyle, type ProjectileForm, type ProjectileStyle } from "../../projectiles";
import { towerHitLabel, type DamageLabel } from "../../popups";
import { DROP_FALL, spawnRecipe } from "../../spawnfx";
import type { Battle3D } from "../../scene3d";
import { LOOK, LOOK_AT, PREV_POS, arabic, disposeDeep, toWorld, viewSide, type EntityView } from "../common";
import { addShake } from "../camera";
import { CELL } from "./atlas";
import { VfxPool } from "./pool";
import type { EmoteArt } from "../../../ui/emoteArt";
import { SPELL_MIN_PARTICLES, castAbility, castSpell, fxTeamColor, megaSlam as slamRecipe, spellRadius, type SpellContext, type TowerHit } from "./spells";
import { cometImpact, warmComets } from "./comet";
import { diggerEmerge } from "./burrow";
import { initMoods } from "../views/moods";
import { contactHeight, initHits, meleeContact, one, pieces, ribbonsOf, shotFlash, shotImpact, whoStands } from "./hits";
import { RIBBON_POINTS } from "./ribbons";
import { arrowShape, axeShape, ballShape, boneShape, bulletShape, crystalShape, falconShape, fireShape, kiteShape } from "./shotShapes";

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

/** Where the troops of the other side stood that this tick beat (the views still know them). */
function beatenBy(b: Battle3D, side: Side): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [];
  for (const e of b.byId.values()) if (e.kind === "troop" && e.side !== side && e.hp <= 0) out.push({ x: e.x, y: e.y });
  return out;
}

/** Where `side`'s own troops within `r` of arena (x, y) stand. */
function friendsIn(b: Battle3D, side: Side, x: number, y: number, r: number): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [];
  for (const e of b.byId.values()) if (e.kind === "troop" && e.side === side && e.hp > 0 && Math.hypot(e.x - x, e.y - y) <= r) out.push({ x: e.x, y: e.y });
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
  v.beforeUpdate = () => {
    v.night = Math.max(b.dayPhase, LOOK.nightPools ? 0.4 : 0);
    flushCasts(b);
  };
  b.fx = v;
  warmComets(b, v);
  initHits(b, v); // swing arcs and shot tails (ribbons.ts)
  initMoods(b, v, arabic); // the eyes and the ice a spell leaves (views/moods.ts)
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
  for (let i = 0; i < n; i++) {
    const th = v.rand() * Math.PI * 2;
    const ph = v.rand() * spread;
    const sp = speed * (0.7 + v.rand() * 0.5);
    const across = Math.sin(ph) * sp;
    // Round hot dots only (round 10 review: every third was a thin streak, and a
    // spray of them out of one point, a bolt's end or a tower's fall, read for
    // an instant as a small starburst).
    one(v, "add", color, 1.8, {
      x: w.x, y: height, z: w.z, vx: across * Math.cos(th), vz: across * Math.sin(th), vy: Math.cos(ph) * sp, gravity: 7, drag: 0.6,
      life: life * (0.75 + v.rand() * 0.4), size0: size * 2.4, size1: size * 0.8, a0: 1, a1: 0, cell: CELL.EMBER,
    });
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

/** A troop of yours shoots away from you: its shot leaves over its shoulder, where you see it, and not out of the middle of its back. */
const OVER_SHOULDER = 1.05;
/** The height a shot starts from: a tower's archer on her roof, a flyer in the air, a hand or a bow. */
function launchHeight(b: Battle3D, kind: Entity["kind"], ax: number, ay: number): number {
  const from = whoStands(b, ax, ay, 0.7);
  if (kind === "princess-tower" || kind === "king-tower") {
    const roof = (from && b.towerRoofOf(from.id)) ?? ROOF_FALLBACK[kind === "king-tower" ? "king" : "princess"];
    return roof.deck + 0.75;
  }
  if (from?.flying) return 1.85;
  return 1.05 + (from?.kind === "troop" && from.side === viewSide ? OVER_SHOULDER : 0);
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
  return `${s.form}|${s.color}|${s.size}|${s.glow}|${s.fletch}`;
}

const HSL = { h: 0, s: 0, l: 0 };

/** The one material of every modelled shot: its colours and ink are in its corners. */
const shotMat = (): THREE.Material => sharedMat("shot", () => new THREE.MeshBasicMaterial({ vertexColors: true }));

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

/** Each form's shape (shotShapes.ts). */
const FORMS: Record<ProjectileForm, (s: ProjectileStyle) => THREE.BufferGeometry> = {
  arrow: (s) => arrowShape(s.color, s.fletch ?? FLETCH_CREAM, 1.1),
  tracer: (s) => bulletShape(s.size),
  bolt: (s) => ballShape(s.size, s.color, 0.62),
  shard: (s) => crystalShape(s.size, s.color),
  axe: (s) => axeShape(s.size, s.color),
  bone: (s) => boneShape(s.size, s.color),
  kite: (s) => kiteShape(s.size, s.color),
  falcon: (s) => falconShape(s.size, s.color),
  fireball: (s) => fireShape(s.size * FIREBALL_SCALE),
  orb: (s) => ballShape(s.size, s.color),
};
/** The forms that turn as they fly: about which axis of their own, and how fast (radians a second). An axe whirls flat, a bone tumbles. */
const FORM_TURN: Partial<Record<ProjectileForm, { axis: "x" | "y" | "z"; rate: number }>> = {
  bolt: { axis: "z", rate: 14 }, shard: { axis: "z", rate: 7 }, axe: { axis: "y", rate: -20 }, bone: { axis: "x", rate: 17 },
};

/**
 * A shot's view: one inked draw inside a frame that points along its flight;
 * a glowing arrow or fireball adds a small hot core. (The battle pools them
 * in syncProjectiles; tools and tests build one here.)
 */
export function buildProjectileView(style: ProjectileStyle): THREE.Object3D {
  const { form, size } = style;
  const key = styleKey(style);
  const g = new THREE.Group();
  const body = new THREE.Mesh(sharedGeo(key, () => FORMS[form](style)), shotMat());
  body.name = "petals";
  g.add(body);
  const hot = form === "fireball" ? size * FIREBALL_SCALE * FIREBALL_CORE : form === "arrow" && style.glow ? 0.13 : 0;
  if (hot) {
    const core = new THREE.Mesh(
      sharedGeo(`core|${hot}`, () => new THREE.SphereGeometry(hot, 12, 9)),
      sharedMat(`core|${key}`, () => new THREE.MeshBasicMaterial({ color: form === "arrow" ? coreColor(style.fletch!, new THREE.Color()) : fireballCoreColor(new THREE.Color()), toneMapped: false })),
    );
    core.name = "core";
    if (form === "arrow") core.position.z = 0.66;
    else core.position.set(0, hot * 2, hot * 0.8);
    g.add(core);
  }
  return g;
}

/** Start the record of a shot first seen this frame. */
function beginShot(b: Battle3D, st: FxState, p: BattleState["projectiles"][number], style: ProjectileStyle): Shot {
  return Object.assign(st.freeShots.pop() ?? { pts: new Float32Array(RIBBON_POINTS * 3), at: new Float32Array(RIBBON_POINTS) }, {
    style, side: p.side, y0: launchHeight(b, p.sourceKind, p.sx, p.sy), tick: -1, px: p.sx, py: p.sy, cx: p.sx, cy: p.sy,
    tx: p.x, ty: p.y, tr: 0.5, th: 1, dx: p.dirX ?? 0, dz: p.dirY ?? 1, splash: p.splashRadius, pierced: 0, n: 0,
  });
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

/** Draw a shot's tail as it stands at `now`; false once it has run out. */
function drawTail(b: Battle3D, shot: Shot, now: number): boolean {
  const [seconds, width, core, end] = SHOT_TAIL[shot.style.kind];
  let from = 0;
  while (from < shot.n && now - shot.at[from] > seconds) from++;
  const n = shot.n - from;
  if (n < 2) return false;
  ribbonsOf(b)?.strip(shot.pts, n, width, core, end ?? fxTeamColor(shot.side), 0.9, -0.5, from);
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
        view = st.freeProj.get(key)?.pop() ?? buildProjectileView(style);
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
    // A piercing shot flies level down its line, whatever it was aimed at.
    const to = p.pierce ? shot.y0 : shot.th;
    view.position.set(w.x, shot.y0 + (to - shot.y0) * frac + Math.sin(frac * Math.PI) * style.arc, w.z);
    if (PREV_POS.lengthSq() > 0 && PREV_POS.distanceToSquared(view.position) > 1e-6) {
      LOOK_AT.copy(view.position).multiplyScalar(2).sub(PREV_POS);
      view.lookAt(LOOK_AT);
    } else if (PREV_POS.lengthSq() === 0) {
      view.lookAt(view.position.x + shot.dx, view.position.y, view.position.z + shot.dz);
    }
    const turn = FORM_TURN[style.form];
    if (turn) view.children[0].rotation[turn.axis] = v.now * turn.rate;
    // A lick of flame off a fire bolt; the quality's particle scale thins it like every preset.
    if (style.flames && v.rand() < 0.4 * v.scale()) v.emitWorld("flame-lick", view.position.x, view.position.y, view.position.z, { radius: style.size / 0.3, count: 1 });
    pushTail(shot, view.position.x, view.position.y, view.position.z, v.now, SHOT_TAIL[style.kind][0] / (RIBBON_POINTS - 3));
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
  v.decal("ring", ax, ay, r, { color: fxTeamColor(side), r0: r * 1.45, grow: DROP_FALL + 0.05, life: falls ? DROP_FALL + 0.35 : 1.3, alpha: 0.95 });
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
  // A number worth cheering tosses up a few gold beads.
  if (label.crit) pieces(v, 5, CELL.SPARK, x, y * 0.5, z, 0, 0, 0.36, [0xffd23f], 1.3);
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
  const w = toWorld(ax, ay);
  one(V(b), "alpha", fxTeamColor(viewSide), 1, { x: w.x, y: 0.05, z: w.z, mode: MODE_GROUND, life: 0.3, size0: 1.6, size1: 3.6, cell: CELL.SOFT, a0: 0.45, a1: 0 });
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
      ctx.beaten = beatenBy(b, ev.side);
      if (ev.cardId === "heal") ctx.helped = friendsIn(b, ev.side, ev.x, ev.y, spellRadius(ev.cardId, ctx));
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
      v.atLeast(SPELL_MIN_PARTICLES, () => cometImpact(v, ev.x, ev.y, r, towers, ev.side));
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
