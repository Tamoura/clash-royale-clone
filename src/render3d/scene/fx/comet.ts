/**
 * The Comet's fall (render-only). While a delayed spell waits in
 * BattleState.pendingSpells, the ground it will hit darkens, warms and starts
 * to crack under a closing ring, and the rock streaks down from the sky in a
 * sheath of toon flame. Both are placed from the spell's own `ttl` every
 * frame (blended by the frame's tick alpha), so the rock touches the ground
 * on the very tick the sim lands it, whatever the frame rate, hit-stop or
 * game speed. The 'spell-land' event then plays the impact, the biggest
 * moment in the game: a dome of rolling fire, a shock ring, thrown earth and
 * a skirt of dust, light over everything near, and a crater whose cracks
 * glow and cool.
 *
 * One pooled view per comet in flight: built once, reused, never disposed
 * mid-battle (the battle reset keeps one and frees the rest).
 */
import * as THREE from "three";
import type { Side } from "../../../game/arena";
import type { BattleState, PendingSpell } from "../../../game/battle";
import { getCard, type CardId } from "../../../game/cards";
import { SIM_DT, clampAlpha } from "../../anim/interp";
import { buildCometRock } from "../../characters3d";
import { clearSpec, type ParticleSpec } from "../../particles";
import { teamColor } from "../../teamColors";
import type { Battle3D } from "../../scene3d";
import { arabic, cameraZForView, disposeDeep, toWorld, viewSide, CAM_HOME } from "../common";
import { CELL } from "./atlas";
import type { VfxPool } from "./pool";
import { FIRE_SMOKE, areaMark, blast, dustColor, dustSkirt } from "./spells";
import { clearBall, glsl, type BallSpec } from "./spellStage";
import { ON_TOWER_MARGIN, ROOF_PUSH, roofHit, towerUnder, towersStruck, type TowerHit } from "./roof";

/** The Comet's flash and shock ring over a roof it reaches. */
export const COMET_ROOF_TINT = 0xff8a3c;

/** World height the rock starts its fall from. */
export const COMET_SKY_HEIGHT = 10;
/**
 * How far beyond the target it starts, away from the camera (world z), and
 * sideways (world x, toward the caster's right). Falling away from the
 * camera keeps the flame tail across the screen instead of pointing at it.
 */
export const COMET_BACK = 3;
export const COMET_SIDE = 3.5;
/** Fall curve exponent: the rock accelerates into the ground. */
export const COMET_EASE = 1.6;

/** The fall's total length for a delayed spell (the card's landDelay). */
export function landDelayOf(cardId: CardId): number {
  const card = getCard(cardId);
  return card.kind === "spell" ? (card.landDelay ?? 0) : 0;
}

/**
 * How far through its fall a pending spell is drawn, 0 at the cast and 1 the
 * moment it lands. `alpha` (0..1) is the fraction of a sim tick elapsed
 * since the state was ticked: the frame shows the ttl that far ahead.
 */
export function cometProgress(ttl: number, total: number, alpha: number): number {
  if (total <= 0) return 1;
  const shown = ttl - clampAlpha(alpha) * SIM_DT;
  return Math.min(1, Math.max(0, 1 - shown / total));
}

/**
 * The rock's world position at fall progress `f`: from high in the sky,
 * beyond the target as the camera sees it (`camSign` is the sign of the
 * camera's world z: +1 for the host's view, -1 for an online guest's) and
 * off to its caster's right, down onto the target (world tx, tz), easing in.
 * At f = 1 it sits exactly on the target, at ground level. Writes `out`.
 */
export function cometPosition(
  tx: number,
  tz: number,
  side: Side,
  f: number,
  out: THREE.Vector3,
  camSign = 1,
): THREE.Vector3 {
  // World +z is the sim player's half; each side's right hand is its own +x / -x.
  const right = side === "player" ? 1 : -1;
  const k = 1 - Math.pow(Math.min(1, Math.max(0, f)), COMET_EASE);
  out.set(tx + right * COMET_SIDE * k, COMET_SKY_HEIGHT * k, tz - camSign * COMET_BACK * k);
  return out;
}

interface CometView {
  root: THREE.Group;
  sky: THREE.Group;
  rock: THREE.Group;
  /** The ground it will hit: x progress, y the ring's beat, z radius. */
  target: THREE.ShaderMaterial;
  /** The flame sheath, pointing back up the fall. */
  flame: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  /** How high the roof under the target is (0: open ground). */
  roof: number;
  /** Presentation time of the last ball of fire shed. */
  emberAt: number;
  spin: number;
}

interface CometState {
  live: Map<PendingSpell, CometView>;
  free: CometView[];
  seen: Set<PendingSpell>;
  clock: number;
}

const STATES = new WeakMap<Battle3D, CometState>();

function cometState(b: Battle3D): CometState {
  let s = STATES.get(b);
  if (!s) {
    s = { live: new Map(), free: [], seen: new Set(), clock: 0 };
    STATES.set(b, s);
  }
  return s;
}

/** The most the target ring's beat may quicken to (turns a second): under three, for light-sensitive children. */
export const TARGET_BEAT_MAX = 2.4;

const FLAT_VERT = /* glsl */ `
varying vec2 vP;
void main() {
  vP = position.xy * 2.0;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

/*
 * vP is 1 at the true radius (the quad reaches 1.9). uF: fall progress, the
 * ring's beat 0..1, the radius in tiles. A shadow gathers, the ground warms
 * from the middle and starts to crack, and a thin bright ring closes in onto
 * the caster's team line.
 */
const TARGET_FRAG = /* glsl */ `
uniform sampler2D uN;
uniform vec3 uF;
uniform vec3 uTeam;
varying vec2 vP;
void main() {
  float d = length(vP), f = uF.x, R = uF.z;
  float px = fwidth(d) * R + 0.004;
  vec4 acc = vec4(0.0);
  #define ADD(c, a) { float _a = clamp(a, 0.0, 1.0); acc = vec4((c) * _a, _a) + acc * (1.0 - _a); }
  float sh = 1.0 - smoothstep(0.35, 0.35 + 0.5 * f, d);
  ADD(${glsl(0x2a1420)}, sh * (0.12 + 0.3 * f));
  vec4 n = texture2D(uN, vP * R * 0.21 + 0.4);
  float hot = smoothstep(0.2, 1.0, f) * (1.0 - smoothstep(0.2, 0.55 + 0.4 * f, d));
  ADD(${glsl(0xff5a1c)}, hot * (0.2 + 0.25 * f) * (0.7 + 0.6 * n.r));
  ADD(mix(${glsl(0xe8481a)}, ${glsl(0xffc95a)}, hot * f), (1.0 - smoothstep(0.03, 0.05 + 0.1 * hot, n.b)) * hot * 1.3);
  float close = mix(1.85, 1.0, f);
  float cl = abs(d - close) * R;
  ADD(${glsl(0xffb648)}, (1.0 - smoothstep(0.05, 0.05 + px, cl)) * (0.35 + 0.6 * f));
  float tl = abs(d - 0.965) * R;
  float w = 0.045 + 0.02 * uF.y;
  ADD(uTeam, (1.0 - smoothstep(w, w + px, tl)) * (0.7 + 0.3 * uF.y));
  if (acc.a < 0.004) discard;
  gl_FragColor = acc;
  #include <colorspace_fragment>
}`;

/** The flame sheath is a flat ribbon turned to the camera, along the fall on screen (the group's +y). */
const FLAME_VERT = /* glsl */ `
varying vec2 vP;
void main() {
  vP = position.xy;
  vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  vec3 up = (modelViewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz;
  vec2 ax = normalize(up.xy + vec2(1e-5));
  float k = length(up);
  mv.xy += (ax * position.y * 4.6 + vec2(-ax.y, ax.x) * position.x * 1.25) * k;
  mv.z += 1.1; // clear of the ground; the shader leaves the rock's own disc open
  gl_Position = projectionMatrix * mv;
}`;

const FLAME_FRAG = /* glsl */ `
uniform sampler2D uN;
uniform float uT;
varying vec2 vP;
void main() {
  float v = vP.y;
  if (length(vP * vec2(1.25, 4.6)) < 0.68) discard;
  float wide = v < 0.0 ? sqrt(max(0.0, 1.0 - v * v / 0.05)) : pow(max(0.0, 1.0 - v), 0.75);
  float n = texture2D(uN, vec2(vP.x * 0.22, v * 0.55 - uT * 1.5)).r;
  float n2 = texture2D(uN, vec2(vP.x * 0.5 + 0.3, v * 1.1 - uT * 2.3)).g;
  float s = wide - abs(vP.x + (n - 0.5) * 0.7 * smoothstep(0.0, 0.5, v)) + (n2 - 0.55) * 0.55 * smoothstep(-0.1, 0.4, v);
  float a = smoothstep(0.0, 0.03 + fwidth(s), s);
  if (a < 0.02) discard;
  float h = s * 1.25 - v * 0.35 + (n - 0.5) * 0.4;
  vec3 c = ${glsl(0xd6361a)};
  c = mix(c, ${glsl(arabic ? 0xff9420 : 0xff7d18)}, smoothstep(0.16, 0.2, h));
  c = mix(c, ${glsl(0xffc23e)}, smoothstep(0.42, 0.46, h));
  c = mix(c, ${glsl(0xfff0b4)}, smoothstep(0.72, 0.76, h));
  gl_FragColor = vec4(c, a * (1.0 - smoothstep(0.75, 1.0, v)));
  #include <colorspace_fragment>
}`;

let GEO: { flat: THREE.PlaneGeometry; flame: THREE.PlaneGeometry } | null = null;

function geos(): NonNullable<typeof GEO> {
  if (!GEO) {
    // (The ground quad reaches 1.9 radii; the ribbon runs from just before the rock to the flame's tip.)
    GEO = { flat: new THREE.PlaneGeometry(1.9, 1.9), flame: new THREE.PlaneGeometry(2.4, 1.25) };
    GEO.flame.translate(0, 0.375, 0);
    for (const g of Object.values(GEO)) g.userData.shared = true;
  }
  return GEO;
}

function buildView(noise: THREE.Texture): CometView {
  const G = geos();
  const root = new THREE.Group();
  root.name = "comet-fall";
  const target = new THREE.ShaderMaterial({
    uniforms: { uN: { value: noise }, uF: { value: new THREE.Vector3() }, uTeam: { value: new THREE.Color() } },
    vertexShader: FLAT_VERT,
    fragmentShader: TARGET_FRAG,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
  });
  const ground = new THREE.Mesh(G.flat, target);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = 0.05;
  ground.renderOrder = 3;
  ground.name = "comet-target";
  root.add(ground);

  const sky = new THREE.Group();
  const rock = buildCometRock(0.8);
  const flame = new THREE.Mesh(
    G.flame,
    new THREE.ShaderMaterial({
      uniforms: { uN: { value: noise }, uT: { value: 0 } },
      vertexShader: FLAME_VERT,
      fragmentShader: FLAME_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  flame.name = "comet-flame";
  flame.frustumCulled = false; // it is turned to the camera in the shader
  flame.renderOrder = 6;
  sky.add(flame, rock);
  root.add(sky);
  return { root, sky, rock, target, flame, roof: 0, emberAt: -Infinity, spin: 0 };
}

const NO_SPELLS: readonly PendingSpell[] = Object.freeze([]);
const POS = new THREE.Vector3();
const NEXT = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
const DIR = new THREE.Vector3();
const S = clearSpec({} as ParticleSpec);
const TMP = new THREE.Color();

/** The caster's colour as the viewer sees it (yours blue, theirs red/orange). */
function casterColor(side: Side): number {
  return teamColor(side === viewSide ? "player" : "enemy");
}

const BALL = clearBall({} as BallSpec);
/** Toward the resting camera, from the host's side (an orthographic view: a step along it does not move a thing on screen). */
const TO_CAMERA = CAM_HOME.clone().normalize();

/** Fire and an ember or two torn off the rock as it falls: they burn out to smoke behind it. */
function shed(v: VfxPool, at: THREE.Vector3, heading: THREE.Vector3): void {
  const b = clearBall(BALL);
  b.x = at.x - heading.x * 0.9 + (v.rand() - 0.5) * 0.4;
  b.y = at.y - heading.y * 0.9 + (v.rand() - 0.5) * 0.4;
  b.z = at.z - heading.z * 0.9 + (v.rand() - 0.5) * 0.4;
  b.vx = -heading.x * 3 + (v.rand() - 0.5);
  b.vy = -heading.y * 3 + v.rand() * 0.8;
  b.vz = -heading.z * 3 + (v.rand() - 0.5);
  b.drag = 3;
  b.life = 0.42 + v.rand() * 0.14;
  b.size0 = 0.42;
  b.size1 = 0.74 + v.rand() * 0.2;
  b.heat = 0.85;
  b.color = FIRE_SMOKE;
  b.push = 0;
  v.stage.ball(b);
  const n = Math.max(1, Math.round(2 * v.scale()));
  for (let i = 0; i < n; i++) {
    const s = clearSpec(S);
    s.x = at.x + (v.rand() - 0.5) * 0.6;
    s.y = at.y + (v.rand() - 0.5) * 0.6;
    s.z = at.z + (v.rand() - 0.5) * 0.6;
    s.vx = -heading.x * 3 + (v.rand() - 0.5) * 3;
    s.vy = -heading.y * 3 + v.rand() * 1.6;
    s.vz = -heading.z * 3 + (v.rand() - 0.5) * 3;
    s.drag = 2;
    s.life = 0.4 + v.rand() * 0.3;
    s.size0 = 0.24 + v.rand() * 0.12;
    s.size1 = 0.04;
    TMP.setHex(0xffc061);
    s.r0 = TMP.r * 2;
    s.g0 = TMP.g * 2;
    s.b0 = TMP.b * 2;
    s.r1 = TMP.r;
    s.g1 = TMP.g * 0.5;
    s.b1 = TMP.b * 0.3;
    s.cell = CELL.EMBER;
    v.spawn("add", s);
  }
}

/** Place one comet view for fall progress `f` at arena (x, y), radius r. */
function poseView(view: CometView, p: PendingSpell, f: number, r: number, dt: number, now: number, v: VfxPool): void {
  const w = toWorld(p.x, p.y);
  view.root.position.set(w.x, 0, w.z);
  view.spin += dt * Math.min(TARGET_BEAT_MAX, 1 + 1.6 * f);
  const u = view.target.uniforms;
  (u["uF"].value as THREE.Vector3).set(f, 0.5 + 0.5 * Math.sin(view.spin * Math.PI * 2), r);
  (u["uTeam"].value as THREE.Color).setHex(casterColor(p.side));
  view.root.children[0].scale.setScalar(r * 2);

  // The rock, in root-local space (the root sits on the target). Over a tower
  // it comes down onto the roof, in front of it.
  const cam = cameraZForView() >= 0 ? 1 : -1;
  cometPosition(0, 0, p.side, f, POS, cam);
  cometPosition(0, 0, p.side, Math.min(1, f + 0.02), NEXT, cam);
  DIR.subVectors(POS, NEXT);
  if (DIR.lengthSq() < 1e-8) cometPosition(0, 0, p.side, 0, DIR, cam);
  DIR.normalize();
  POS.y += view.roof * f;
  if (view.roof > 0) {
    POS.addScaledVector(TO_CAMERA, ROOF_PUSH * 1.4);
    if (cam < 0) POS.z -= 2 * TO_CAMERA.z * ROOF_PUSH * 1.4;
  }
  view.sky.position.copy(POS);
  view.flame.quaternion.setFromUnitVectors(UP, DIR);
  view.flame.material.uniforms["uT"].value = now;
  view.rock.rotation.x += dt * 5;
  view.rock.rotation.z += dt * 3;
  view.sky.scale.setScalar(0.8 + 0.3 * f);
  if (now - view.emberAt >= 0.05) {
    view.emberAt = now;
    POS.add(view.root.position);
    shed(v, POS, DIR.negate());
  }
}

/** The height of a standing tower's roof that a comet at arena (x, y) lands on (0: open ground). */
function roofUnder(b: Battle3D, x: number, y: number): number {
  for (const e of b.byId?.values() ?? []) {
    if ((e.kind === "princess-tower" || e.kind === "king-tower") && Math.hypot(e.x - x, e.y - y) <= e.radius + ON_TOWER_MARGIN) return b.towerRoofOf(e.id)?.deck ?? 2.4;
  }
  return 0;
}

/**
 * Mirror the state's pending delayed spells: create, pose and retire the
 * fall views. Call once per frame after the state was ticked. Once the
 * match has a result the sim stops ticking, so a rock still in the air
 * would hang there through the KO moment: a finished match draws none.
 */
export function syncComets(b: Battle3D, state: BattleState, dt: number, alpha: number): void {
  const st = cometState(b);
  st.clock += dt;
  const v = b.fx as VfxPool;
  st.seen.clear();
  for (const p of state.result ? NO_SPELLS : state.pendingSpells) {
    const total = landDelayOf(p.cardId);
    if (total <= 0) continue;
    st.seen.add(p);
    let view = st.live.get(p);
    if (!view) {
      view = st.free.pop() ?? buildView(v.stage.noise);
      view.spin = 0;
      view.emberAt = -Infinity;
      view.roof = roofUnder(b, p.x, p.y);
      view.root.visible = true;
      b.scene.add(view.root);
      st.live.set(p, view);
      // Its light grows over the ground and the troops as it falls, and is gone the moment it lands.
      const w = toWorld(p.x, p.y);
      v.stage.light(w.x, view.roof, w.z, p.radius * 2.3, 0xff7a2a, 0.75, p.ttl + 0.05, 0, p.ttl, 0.05);
    }
    poseView(view, p, cometProgress(p.ttl, total, alpha), p.radius, dt, st.clock, v);
  }
  for (const [p, view] of st.live) {
    if (st.seen.has(p)) continue;
    view.root.visible = false;
    b.scene.remove(view.root);
    st.live.delete(p);
    st.free.push(view);
  }
}

/** How many comets are drawn falling right now (tests, dev tools). */
export function cometsInFlight(b: Battle3D): number {
  return cometState(b).live.size;
}

/**
 * Build one fall view ahead of time, hidden in the scene, so its shaders are
 * made with the arena's (the first comet of a session never hitches).
 */
export function warmComets(b: Battle3D, v: VfxPool): void {
  const view = buildView(v.stage.noise);
  view.root.visible = false;
  b.scene.add(view.root);
  cometState(b).free.push(view);
}

/** Take every comet out of the sky (battle restart / teardown): one hidden view is kept for the next, the rest are freed. */
export function resetComets(b: Battle3D): void {
  const st = cometState(b);
  const all = [...st.live.values(), ...st.free];
  st.live.clear();
  st.free.length = 0;
  all.forEach((view, i) => {
    if (i === 0) {
      view.root.visible = false;
      b.scene.add(view.root);
      st.free.push(view);
      return;
    }
    b.scene.remove(view.root);
    disposeDeep(view.root);
  });
}

/** The cast: a bright ring pops at the target so the drop point reads at once. */
export function cometCast(v: VfxPool, x: number, y: number, r: number): void {
  const w = toWorld(x, y);
  v.emitWorld("ring", w.x, 0, w.z, { radius: r, color: 0xffb347 });
}

/** How long the crater's cracks take to glow, cool and fade (seconds). */
export const COMET_COOL = 5;

/**
 * The landing: a dome of rolling fire with a small white-hot heart, a shock
 * ring and a skirt of dust racing out past the true edge, clods and burning
 * rock thrown wide, light over everything near that dies to a red glow, and
 * a crater whose cracks shine and cool; with a heavy camera kick and a
 * two-frame flash.
 */
export function cometImpact(v: VfxPool, x: number, y: number, r: number, towers: readonly TowerHit[] = [], side?: Side): void {
  const w = toWorld(x, y);
  // Some of the blast sits up off the ground, so it still reads when the
  // target is a tower (whose body hides anything at its foot). Landing on a
  // tower, the flash, the flames, the chunks and the embers burst over its
  // roof, in front of its turrets; every tower it reaches flashes there too.
  const ctx = { towers };
  const on = towerUnder(ctx, x, y);
  const up = on ? on.deck : 0;
  const push = on ? ROOF_PUSH : undefined;
  for (const t of towersStruck(ctx, x, y, r)) roofHit(v, t, COMET_ROOF_TINT);
  areaMark(v, "comet", x, y, r, side, { life: COMET_COOL, teamLife: 1.2 });
  v.mark("wave", x, y, r * 1.9, { life: 0.6, color: dustColor(v) });
  v.stage.light(w.x, up + 0.2, w.z, r * 3.4, 0xff8030, 0.85, 0.95);
  v.stage.light(w.x, 0.2, w.z, r * 1.5, 0xff4a18, 0.55, COMET_COOL * 0.6);
  // The dust first, then the dome over it: a wide roll of fire, and a second,
  // taller one bursting up through it.
  dustSkirt(v, w.x, w.z, r * 0.7, r * 1.75, 0.04, dustColor(v), 14);
  blast(v, w.x, up + 0.15, w.z, r * 1.12, { push: on ? ROOF_PUSH + 1 : undefined, life: 0.78 });
  blast(v, w.x, up + 0.6, w.z, r * 0.66, { delay: 0.06, push: on ? ROOF_PUSH + 1 : 1.6, life: 0.85, tall: 1.9 });
  if (on) for (let i = 0; i < 4; i++) v.emitWorld("flame-lick", w.x, up, w.z, { delay: 0.3 + i * 0.25, radius: 1.8, count: 3, push });
  v.emitWorld("flash", w.x, up + 0.8, w.z, { radius: 1, color: 0xffa860, push });
  v.emitWorld("fire-core", w.x, up + 0.5, w.z, { radius: 1.3, push });
  v.emitWorld("earth-burst", w.x, up, w.z, { radius: 1.1, push });
  v.emitWorld("embers", w.x, up + 1, w.z, { radius: 1.6, count: 20, push });
  v.emitWorld("embers", w.x, 0.4, w.z, { radius: 1.2, count: 14, delay: 0.14 });
  v.decal("crater", x, y, r * 0.62, { life: 8 });
  v.decal("scorch", x, y, r * 1.05, { life: 8 });
  v.shake(0.8);
  v.flash(0.12, 2);
}
