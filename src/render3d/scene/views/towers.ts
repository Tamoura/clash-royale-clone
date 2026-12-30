/**
 * Crown towers: the keep (towerCraft.ts: one mesh, one draw, both
 * editions), its crew, HP plate and per-look dressing (towerStyles.ts);
 * per-frame aiming; blows (the struck roof jolts, chips fly from the struck
 * side: towerMotion.ts); shots (the crew and the cannon kick back behind a
 * small puff); three damage stages (towerStyles.ts DAMAGE_STAGES); and the
 * fall (towerCollapse.ts): the walls buckle and sink, the roofs tumble onto
 * a tidy heap in a low ring of dust, and the team's banner stands up on it.
 * A king's fall stops time and pulls the camera in.
 *
 * Team colours (roofs, domes, trim, banner, flag, HP bar, level shield)
 * follow the team the viewer sees, teamSide() from troops.ts, so an online
 * guest's own towers wear the player colours like their troops do, and
 * they repaint live when the colour-blind palette pref changes. Where
 * things sit and which way they face stays on the sim side.
 *
 * The crew comes from a provider when one is registered
 * (setTowerCrewProvider, shared rules 4), else the hand-built crew.
 *
 * Your own towers wear your wardrobe looks (setTowerLooks, S36): a trim, a
 * banner pattern and the crew's outfit. They are only drawn: what a tower
 * does is the sim's. The computer's towers keep the arena's decoration
 * (the flair tier, as before the wardrobe); a friend's towers wear the
 * default look, so in a friend game each player sees their own looks on
 * their side and nothing crosses the network.
 *
 * Your own towers also keep their silhouette on the screen plane, so your
 * troops standing behind them can show through (seeThrough.ts, S05): the
 * keep, its cannon and a provider's crew carry the window. Enemy towers
 * build none and never open one.
 */
import * as THREE from "three";
import type { BattleEvent, Entity } from "../../../game/battle";
import { ARENA_HEIGHT, ARENA_WIDTH } from "../../../game/arena";
import {
  animateTroop,
  articulate,
  buildTowerCannoneer,
  buildTowerDuchess,
  buildTowerKing,
  buildTowerPrincess,
  type TroopRig,
} from "../../characters3d";
import { applyTeam, teamColor, teamPalette } from "../../teamColors";
import { onPrefs, type TeamPalette } from "../../../ui/prefs";
import { bakeRig } from "../../rigBake";
import {
  FALL_BUCKLE,
  FALL_SINK,
  FALL_TIME,
  FALL_TIME_KING,
  fallPose,
  newFallPose,
  settleAt,
  wallPose,
  type FallPiece,
  type WallPose,
} from "../../towerCollapse";
import { ARABIC } from "../../theme";
import type { Battle3D } from "../../scene3d";
import type { Side } from "../../../game/arena";
import { LOOK, SPAWN_POP_TIME, arabic, disposeDeep, targetOf, toWorld, viewSide, type DyingView, type EntityView } from "../common";
import { HEAP, KEEP_STONE, PART, STAGE_FALL, STUMP_Y, craftKeep, craftRuin, keepUniformsOf, type KeepBuild, type KeepUniforms } from "./towerCraft";
import { TowerMotion, writeFall } from "./towerMotion";
import {
  PLATE_CLEAR_PX,
  clampPlate,
  platePlacement,
  screenUp,
  towerDamageStage,
  towerFlair,
  trimFlair,
  towerStyle,
  UP_Y,
  UP_Z,
  type PlateSpot,
  type TowerBanner,
  type TowerEdition,
  type TowerFlair,
  type TowerTrim,
} from "./towerStyles";
import type { CrewOutfit } from "../../cast/outfits";
import type { CrewPose } from "../../cast/poses";
import { crewMoment, type MomentCrew } from "../celebrate";
import { towerDome } from "../arena/build";
import { addShake, raiseShake, restingCamera, startKoZoom } from "../camera";
import { PLATE_GAP_PX } from "../fit";
import { markShadowsDirty, registerTroopCaster } from "../post";
import { campFold, contactRing, crownPop, emitSparks, kingWakeBurst } from "../fx/effects";
import { CELL } from "../fx/atlas";
import { floorDust, type VfxPool } from "../fx/pool";
import { dustSkirt } from "../fx/spells";
import { clearSpec, type ParticleSpec } from "../../particles";
import { isCamp } from "../../spawnfx";
import { TOWER_FLASH_TIME, attackSwing, isFrozen } from "./animate";
import {
  collectFlashMats,
  makeHpBar,
  makeLevelBadge,
  makeZzzSprite,
  setHpFillColor,
  teamSide,
  unitHpColor,
} from "./troops";
import { segmentStops, towerPlateKind, type HpNumberSpot, type PlateKind, type PxBox } from "../../towerHp";
import { clearSee, materialSee } from "../../seeThroughShader";
import { boxSoup, coverProfile, type SeeTower } from "./seeThrough";

/** The colours a crown tower wears, by the team the viewer sees it on. */
export interface TowerTeamColors {
  /** Viewer-relative team: "player" is always yours. */
  team: Side;
  /** Roofs, domes, trim, banner and flag cloth: the live team colour (colour-blind pair included). */
  cloth: number;
  /** HP bar fill (green/red, or the colour-blind pair). */
  hp: number;
}

/**
 * Blue before blue: a castle wears its team's colour this much deeper (a
 * share of its light) than its troops do, so your blue crowd stays clear of
 * your blue King's roofs, and theirs of theirs, wherever they stand and with
 * nothing changing on the way. Same hue, so whose castle it is reads as ever.
 */
export const CASTLE_SHADE = 0.58;
const ROOF = new THREE.Color();

/** The keep roof colour for a viewer team in a palette. */
export function roofColor(team: Side, palette: TeamPalette): number {
  return ROOF.setHex(teamColor(team, "main", palette)).multiplyScalar(CASTLE_SHADE).getHex();
}

/**
 * Team colours for a tower of sim side `side` under the current viewpoint,
 * in the team palette pref (colour-blind pair included).
 */
export function towerTeamColors(side: Side, palette: TeamPalette = teamPalette()): TowerTeamColors {
  const team = teamSide(side);
  return { team, cloth: roofColor(team, palette), hp: unitHpColor(team, palette) };
}

/**
 * Cosmetic tower flair tier, set from the player's trophy trail: 0 = plain,
 * 1 (600+) = gilded trim and finials, 2 (1200+) = a jeweled crest and gold
 * roof bands too. Applies at tower build time (each battle rebuilds its towers).
 */
let TOWER_FLAIR = 0;
export function setTowerFlair(tier: number): void {
  TOWER_FLAIR = Math.max(0, Math.min(2, Math.floor(tier)));
}

/** Your own towers' wardrobe looks (S36). */
export interface TowerLooks {
  trim: TowerTrim;
  banner: TowerBanner;
  outfit: CrewOutfit;
}

/** The looks set for your side, or null before the wardrobe sets any (the flair tier then). */
let OWN_LOOKS: TowerLooks | null = null;
/** The other side is a friend: their towers wear the default look, not the arena's flair. */
let FOE_PLAIN = false;

/**
 * Set the looks your own towers wear (the wardrobe sets them before each
 * battle and on Home), and whether the other side is a friend (`friend`:
 * their towers then wear the default look). They apply at tower build
 * time; null goes back to the flair tier on every tower, as before.
 */
export function setTowerLooks(looks: TowerLooks | null, friend = false): void {
  OWN_LOOKS = looks ? { ...looks } : null;
  FOE_PLAIN = looks !== null && friend;
}

/**
 * The looks a tower of viewer team `team` wears: on your side your
 * wardrobe's; on the other side the arena's flair tier (the computer), or
 * the default look (a friend). Banners and outfits are only ever yours.
 */
export function looksFor(team: Side): { flair: TowerFlair; banner: TowerBanner; outfit: CrewOutfit } {
  if (team !== "player") return { flair: towerFlair(FOE_PLAIN ? 0 : TOWER_FLAIR), banner: "usual", outfit: "usual" };
  if (!OWN_LOOKS) return { flair: towerFlair(TOWER_FLAIR), banner: "usual", outfit: "usual" };
  return { flair: trimFlair(OWN_LOOKS.trim), banner: OWN_LOOKS.banner, outfit: OWN_LOOKS.outfit };
}

/** Towers stand 1.1x (their true 3x3 / 4x4 footprints with a landmark bump). */
export const TOWER_SCALE = 1.1;

// ---- Crew seam (shared rules 4) ---------------------------------------------------------

export type TowerCrewKind = "tower-princess" | "tower-king" | "cannoneer" | "duchess";

/** What the crew is doing this frame. */
export interface TowerCrewState {
  attacking: boolean;
  /** The tower's attack cooldown (seconds until the next shot) and its hit speed. */
  cooldown: number;
  hitSpeed: number;
  /** A king that has not woken yet. */
  asleep: boolean;
  frozen: boolean;
}

/** A crew a provider made: the group to mount (feet at its origin) and its head-top height, world units. */
export interface TowerCrewUnit {
  group: THREE.Group;
  height: number;
}

/**
 * Supplies tower crews (cast-kit's towerCrewProvider). `side` is the
 * VIEWER-relative team the crew wears; `make` may return null for a kind it
 * cannot build, and the tower then keeps the hand-built crew.
 */
export interface TowerCrewProvider {
  /** `outfit`: a wardrobe outfit for your own crews (left out: the usual clothes). */
  make(kind: TowerCrewKind, side: Side, edition: TowerEdition, outfit?: CrewOutfit): TowerCrewUnit | null;
  animate(unit: TowerCrewUnit, s: TowerCrewState, dt: number): void;
  dispose(unit: TowerCrewUnit): void;
  /** The celebration on the field (S16): a pose from the next animate on, or null to settle back. */
  pose?(unit: TowerCrewUnit, pose: CrewPose | null): void;
}

let crewProvider: TowerCrewProvider | null = null;

/** Register (or clear, with null) the tower crew provider. Towers built afterwards use it. */
export function setTowerCrewProvider(p: TowerCrewProvider | null): void {
  crewProvider = p;
}

/** The registered crew provider, if any. */
export function towerCrewProvider(): TowerCrewProvider | null {
  return crewProvider;
}

/**
 * `p`, making crews only while `active()` says so (the scene latches the
 * cast per battle) and handing every argument of `make` on as it came,
 * your outfit included: a gate that named its arguments once dropped the
 * outfit, and every crew went to battle in its usual clothes.
 */
export function gatedCrewProvider(p: TowerCrewProvider, active: () => boolean): TowerCrewProvider {
  return {
    ...p,
    make: (...args: Parameters<TowerCrewProvider["make"]>) => (active() ? p.make(...args) : null),
  };
}

/** The crew kind for a tower entity. */
export function crewKindOf(e: Pick<Entity, "kind" | "towerTroop">): TowerCrewKind {
  if (e.kind === "king-tower") return "tower-king";
  if (e.towerTroop === "cannoneer") return "cannoneer";
  if (e.towerTroop === "duchess") return "duchess";
  return "tower-princess";
}

/**
 * A hand-built crew's celebration (the cast's poses are in cast/poses.ts):
 * both arms up for the cheer, both out low for the shrug, the free arm
 * swinging overhead for the wave. Its arms hang from the shoulders, so a
 * turn about z swings them out to the side.
 */
function poseFallback(rig: TroopRig, pose: CrewPose, time: number): void {
  const out = (arm: THREE.Group | null | undefined, sign: number, angle: number): void => {
    if (!arm) return;
    arm.rotation.x = 0;
    arm.rotation.z = sign * angle;
  };
  if (pose === "cheer") {
    const pump = 2.5 + 0.25 * Math.sin(time * 13);
    out(rig.arm, 1, pump);
    out(rig.offArm, -1, pump);
  } else if (pose === "shrug") {
    out(rig.arm, 1, 0.9);
    out(rig.offArm, -1, 0.9);
  } else {
    out(rig.offArm, -1, 2.5 + 0.35 * Math.sin(time * 9));
  }
}

/**
 * A crew figure for the moment on the field (S16): your King climbing onto
 * his fallen tower's rubble after a loss. The same crew his tower had (the
 * cast's, in your wardrobe outfit, or the hand-built one), sized for the
 * open board (no tower scale over it).
 */
export function momentCrew(kind: "tower-king", team: Side = "player"): MomentCrew | null {
  const e = { kind: kind === "tower-king" ? "king-tower" : "princess-tower" } as Entity;
  const crew = buildCrew(e, team, looksFor(team).outfit);
  if (crew.kind === "provider") {
    const { unit, provider } = crew;
    unit.group.traverse((o) => (o.castShadow = false));
    let posed: CrewPose | null = null;
    return {
      group: unit.group,
      pose: (p) => {
        posed = p;
        provider.pose?.(unit, p);
      },
      animate: (dt) => provider.animate(unit, { attacking: false, cooldown: 1, hitSpeed: 1, asleep: false, frozen: false }, dt),
      dispose: () => {
        if (posed) provider.pose?.(unit, null);
        provider.dispose(unit);
        disposeDeep(unit.group);
      },
    };
  }
  const rig = crew.rig;
  rig.group.scale.multiplyScalar(TOWER_SCALE);
  let posed: CrewPose | null = null;
  let time = 0;
  return {
    group: rig.group,
    pose: (p) => {
      posed = p;
    },
    animate: (dt) => {
      time += dt;
      animateTroop(rig, { moving: false, swing: 0, time, phase: 0 });
      if (posed) poseFallback(rig, posed, time);
    },
    dispose: () => {
      rig.group.removeFromParent();
      disposeDeep(rig.group);
    },
  };
}

/** How far the King steps toward you for the moment on the field (local units: out from under his canopy). */
export const KING_STEP_OUT = 0.5;

/** Hand-built crew scale: about 0.75 of a field archer, inside the parapet. */
const FALLBACK_CREW_SCALE = { king: 0.85, crew: 0.8 };

type Crew =
  | { kind: "provider"; unit: TowerCrewUnit; provider: TowerCrewProvider; height: number }
  | { kind: "fallback"; rig: TroopRig; height: number };

/**
 * Build the crew for a tower: the provider's (in `outfit`), else the
 * hand-built one (baked like a field troop, in its usual clothes).
 */
function buildCrew(e: Entity, team: Side, outfit: CrewOutfit = "usual"): Crew {
  const kind = crewKindOf(e);
  const p = crewProvider;
  if (p) {
    const unit = outfit === "usual" ? p.make(kind, team, ARABIC ? "golden" : "classic") : p.make(kind, team, ARABIC ? "golden" : "classic", outfit);
    if (unit) return { kind: "provider", unit, provider: p, height: unit.height / TOWER_SCALE };
  }
  const king = kind === "tower-king";
  const rig =
    kind === "tower-king"
      ? buildTowerKing()
      : kind === "cannoneer"
        ? buildTowerCannoneer()
        : kind === "duchess"
          ? buildTowerDuchess()
          : buildTowerPrincess();
  if (king) shortenCrownPoints(rig);
  // The side's colour on its team parts (the Golden Age crews' head-cover
  // caps), as a field troop's: the bake keeps the colours painted here.
  applyTeam(rig.group, team, teamPalette());
  articulate(rig);
  const scale = king ? FALLBACK_CREW_SCALE.king : FALLBACK_CREW_SCALE.crew;
  rig.group.scale.setScalar(scale);
  if (rig.arm) rig.arm.rotation.x = rig.armRest;
  // Bake the crew like a field troop: one mesh and one ink hull per limb.
  bakeRig(rig, `tower-${king ? "king" : (e.towerTroop ?? "princess")}:${team}:${ARABIC ? "arabic" : "normal"}:default`);
  return { kind: "fallback", rig, height: rig.height * scale };
}

/**
 * The hand-built king's crown is a capped gold drum ringed by five tall
 * points: from the steep camera it reads as a gold disc with petals (the
 * "sunflower"). Open the drum into a band, so his hair shows inside, and
 * shorten the points.
 */
function shortenCrownPoints(rig: TroopRig): void {
  for (const o of rig.group.children) {
    const m = o as THREE.Mesh;
    if (!m.isMesh) continue;
    if (m.geometry instanceof THREE.ConeGeometry && Math.abs(m.position.y - 1.52) < 0.05) {
      m.scale.set(0.9, 0.62, 0.9);
      m.position.set(m.position.x * 1.08, 1.47, m.position.z * 1.08);
    } else if (m.geometry instanceof THREE.CylinderGeometry && Math.abs(m.position.y - 1.36) < 0.02) {
      const p = m.geometry.parameters;
      if (p.openEnded) continue;
      m.geometry = new THREE.CylinderGeometry(p.radiusTop, p.radiusBottom, p.height, 16, 1, true);
      (m.material as THREE.Material).side = THREE.DoubleSide;
    }
  }
}

// ---- Live team repaint -------------------------------------------------------------------

interface TeamLive {
  root: THREE.Object3D;
  team: Side;
  uniforms: KeepUniforms[];
  hpFill?: THREE.Mesh;
}
const teamLive = new Set<TeamLive>();
let livePalette: TeamPalette | null = null;

/** Repaint every live tower and ruin for a palette (roofs, trim, banner, flag, HP fill). */
export function repaintTowers(palette: TeamPalette): void {
  for (const t of teamLive) {
    if (!t.root.parent) continue; // not on stage (yet, or any more)
    for (const u of t.uniforms) u.uTeam.value.setHex(roofColor(t.team, palette));
    if (t.hpFill) setHpFillColor(t.hpFill, unitHpColor(t.team, palette));
  }
}

function trackTeam(entry: TeamLive): void {
  if (livePalette === null) {
    livePalette = teamPalette();
    onPrefs((p) => {
      if (p.teamPalette === livePalette) return;
      livePalette = p.teamPalette;
      repaintTowers(p.teamPalette);
    });
  }
  if (teamLive.size > 48) for (const t of teamLive) if (!t.root.parent) teamLive.delete(t);
  teamLive.add(entry);
}

// ---- Tower rig -----------------------------------------------------------------------

/** Everything about a crown tower's mesh the damage, plate and collapse code needs. */
interface TowerRig {
  id: number;
  king: boolean;
  keep: KeepBuild;
  /** The cannon's own mesh (aims at the target; rises when a king wakes). */
  gun: THREE.Object3D | null;
  crew: Crew;
  mount: THREE.Group;
  camSide: number;
  /** Sim side "player" towers sit at the bottom for the host. */
  far: boolean;
  /** HP plate and sleep bubble: hidden once the tower falls. */
  plate: THREE.Object3D[];
  bar: THREE.Group;
  /** The bar's height (local units). */
  barH: number;
  /** A number over the bar (towerHp.ts draws it over the canvas), or a segmented bar alone. */
  kind: PlateKind;
  /** Health as the number shows it (rounded up). */
  hp: number;
  /** Silhouette extremes (screen-up, local units) for the plate maths. */
  top: number;
  foot: number;
  spot: PlateSpot | null;
  /** The king's slump (1 asleep, eases to 0 when he wakes). */
  slump: number;
  /** The scene this tower lives in (set every frame it stands). */
  b: Battle3D | null;
  falling: boolean;
  /** Which way the crew faced as the fall began. */
  crewYaw: number;
  /** Your own tower's silhouette and windows (seeThrough.ts); null for an enemy tower. */
  see: SeeTower | null;
  /** The springs behind its shakes, sways and tilts. */
  motion: TowerMotion;
  /** What a blow and a shot need to know since the last frame. */
  lastHp: number;
  lastCooldown: number;
  /** Seconds since the last chips, the last flash allowed to show, and the last shot. */
  chipT: number;
  flashT: number;
  shotT: number;
  shotX: number;
  shotZ: number;
  /** Smoke wisps so far (they take turns between the roof and the wall). */
  puffs: number;
  /** The stone's colour (what its chips are made of). */
  stone: number;
}

const rigs = new WeakMap<THREE.Object3D, TowerRig>();

/** True for a crown tower's view (its rig is known here). */
export function isTowerView(view: Pick<EntityView, "root">): boolean {
  return rigs.has(view.root);
}

/** Plate half-height (local units): the level shield is its tallest part. */
export const PLATE_HALF = 0.3;
/** How far in front of the tower (toward the camera) the plate floats, local units. */
const PLATE_LIFT = 6;
/** A plate's bar height (local units). */
const PLATE_BAR_H = 0.36;
/** A far side tower's thicker, segmented bar (local units): still inside the plate's half-height. */
export const SEGMENT_BAR_H = 0.5;
/** A segment tick's width (local units). */
const TICK_W = 0.07;
/** The ticks: the bar trough's ink, so a segment reads as a gap. */
const TICK_COLOR = 0x10141c;

/**
 * The dark ticks that cut a bar into segments (towerHp.ts HP_SEGMENTS), in
 * one mesh: they sit over the fill, at fixed places along the trough, so
 * the fill drains past them and a child counts what is left.
 */
export function segmentTicks(width: number, height: number): THREE.Mesh {
  const span = width - 0.06; // the fill's full width (makeHpBar)
  const h = height * 0.7;
  const stops = segmentStops();
  const pos = new Float32Array(stops.length * 12);
  const idx: number[] = [];
  stops.forEach((f, i) => {
    const x = -span / 2 + span * f;
    const q = [x - TICK_W / 2, -h / 2, x + TICK_W / 2, -h / 2, x + TICK_W / 2, h / 2, x - TICK_W / 2, h / 2];
    for (let k = 0; k < 4; k++) pos.set([q[k * 2], q[k * 2 + 1], 0], i * 12 + k * 3);
    idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setIndex(idx);
  const ticks = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: TICK_COLOR }));
  ticks.name = "segmentTicks";
  ticks.position.z = 0.02; // over the fill and its gloss
  return ticks;
}

/** Keep radii (local units, before TOWER_SCALE). */
const KING_RADIUS = 1.28;
const PRINCESS_RADIUS = 0.95;

export function buildTowerMesh(e: Entity): EntityView {
  const root = new THREE.Group();
  const king = e.kind === "king-tower";
  const radius = king ? KING_RADIUS : PRINCESS_RADIUS;
  const height = king ? 2.7 : 2.15; // the same massing in both editions
  const colors = towerTeamColors(e.side);
  const camSide = viewSide === "player" ? 1 : -1;
  // The cannon aims toward the opposing side.
  const facing = e.side === "player" ? -1 : 1;
  const edition: TowerEdition = arabic ? "golden" : "classic";
  const style = towerStyle(LOOK, edition);
  // Your wardrobe looks on your side; the default on the other (S36).
  const looks = looksFor(colors.team);
  const crew = buildCrew(e, colors.team, looks.outfit);

  const keep = craftKeep({
    king,
    radius,
    height,
    team: colors.cloth,
    enemyTeam: colors.team === "enemy",
    camSide,
    facing,
    gun: king || e.towerTroop === "cannoneer",
    flair: looks.flair,
    banner: looks.banner,
    style,
    dome: towerDome,
    crewHeight: crew.height,
  });
  root.add(keep.mesh);
  const gun = keep.gunMesh;
  if (gun) root.add(gun);

  const view: Partial<EntityView> & { root: THREE.Group } = { root, rig: null };

  // Crew stands on the deck (or the king's dais), inside the crenellations.
  const mount = new THREE.Group();
  mount.name = "defenderMount";
  mount.userData.noBatch = true;
  mount.position.copy(keep.crew);
  root.add(mount);
  if (crew.kind === "provider") {
    // Provider crews are sized in world units: undo the tower's scale.
    crew.unit.group.scale.multiplyScalar(1 / TOWER_SCALE);
    mount.add(crew.unit.group);
  } else {
    mount.add(crew.rig.group);
    view.defender = crew.rig;
  }
  // A provider's crew is one skinned draw: it casts like a field troop, one
  // registered caster that follows the live level (post.ts), so the static
  // map of the lower levels never freezes a crew's pose. The hand-built crew
  // is many limbs: tiny on the roof, not worth a shadow pass.
  mount.traverse((o) => (o.castShadow = false));
  const caster = crew.kind === "provider" ? crew.unit.group.getObjectByProperty("isMesh", true) : undefined;
  if (caster) registerTroopCaster(caster);
  view.defenderMount = mount;

  const plate: THREE.Object3D[] = [];
  if (king) {
    const zzz = makeZzzSprite();
    zzz.position.set(keep.crew.x + 0.55, keep.crew.y + crew.height * 0.95, keep.crew.z);
    root.add(zzz);
    view.zzz = zzz;
    plate.push(zzz);
  }

  // HP plate: a chunky pill with a level shield riding its left end, placed
  // every frame (placePlate). Kings and your own side towers carry their
  // number over it, on a plate of its own over the canvas (towerHp.ts); the
  // far side towers, with less room, a thicker bar cut into segments.
  const far = e.side !== viewSide;
  const kind = towerPlateKind(king, far);
  const barWidth = king ? 2.8 : 2.3;
  const barH = kind === "segments" ? SEGMENT_BAR_H : PLATE_BAR_H;
  const bar = makeHpBar(barWidth, colors.hp, 0, barH);
  bar.group.userData.noBatch = true;
  if (kind === "segments") bar.group.add(segmentTicks(barWidth, barH));
  root.add(bar.group);
  view.hpGroup = bar.group;
  view.hpFill = bar.fill;
  const badge = makeLevelBadge(e.side);
  badge.scale.set(0.7, 0.7, 1);
  badge.position.set(-barWidth / 2 - 0.12, 0, 0.06);
  bar.group.add(badge);
  plate.push(bar.group);

  view.flashMats = collectFlashMats(root);
  view.lastHp = e.hp;
  view.flashT = 0;
  view.spawnT = SPAWN_POP_TIME; // towers don't pop in
  view.isTroop = false;
  view.baseScale = TOWER_SCALE;
  root.scale.setScalar(TOWER_SCALE);

  // Silhouette extremes on screen (local screen-up units from the tower's foot).
  let top = -Infinity;
  for (const p of keep.tops) top = Math.max(top, screenUp(p.y, p.z, camSide));
  top = Math.max(top, screenUp(keep.crew.y + crew.height, keep.crew.z, camSide));
  let foot = Infinity;
  for (const p of keep.feet) foot = Math.min(foot, screenUp(p.y, p.z, camSide));

  const rig: TowerRig = {
    id: e.id,
    king,
    keep,
    gun,
    crew,
    mount,
    camSide,
    far,
    plate,
    bar: bar.group,
    barH,
    kind,
    hp: Math.max(0, Math.ceil(e.hp)),
    top,
    foot,
    spot: null,
    slump: king && !e.active ? 1 : 0,
    b: null,
    falling: false,
    crewYaw: 0,
    see: far ? null : towerSee(root, keep, crew, camSide, king),
    motion: new TowerMotion(keep.uniforms.uPose.value, keep.pivots, camSide, e.id * 1.7),
    lastHp: e.hp,
    lastCooldown: e.cooldown ?? 0,
    chipT: 9,
    flashT: 9,
    shotT: 9,
    shotX: 0,
    shotZ: 0,
    puffs: 0,
    stone: KEEP_STONE[colors.team === "enemy" ? style.wall.enemy : style.wall.player],
  };
  placePlate(rig, platePlacement(top, foot, PLATE_HALF, 0.2, far));
  rigs.set(root, rig);
  trackTeam({ root, team: colors.team, uniforms: [keep.uniforms], hpFill: bar.fill });
  return view as EntityView;
}

/** Crew box half-width (local units): a crew's body and bow inside the parapet. */
const CREW_HALF = 0.38;

/** A geometry's body triangles (no ink hulls), moved by (dx, dy, dz): tower-local positions. */
function bodySoup(g: THREE.BufferGeometry, dx = 0, dy = 0, dz = 0): Float32Array {
  const pos = g.getAttribute("position").array as ArrayLike<number>;
  const body = Math.min(pos.length / 3, (g.userData.bodyCount as number | undefined) ?? Infinity);
  const out = new Float32Array(body * 3);
  for (let i = 0; i < body; i++) {
    out[i * 3] = pos[i * 3] + dx;
    out[i * 3 + 1] = pos[i * 3 + 1] + dy;
    out[i * 3 + 2] = pos[i * 3 + 2] + dz;
  }
  return out;
}

/**
 * Your own tower's see-through parts: its silhouette (keep, cannon at rest,
 * a box where the crew stands) and the windows of the keep's material (the
 * cannon shares it) and of a provider's crew.
 */
function towerSee(root: THREE.Group, keep: KeepBuild, crew: Crew, camSide: number, king: boolean): SeeTower {
  const soups = [bodySoup(keep.mesh.geometry)];
  if (keep.gunMesh) soups.push(bodySoup(keep.gunMesh.geometry, keep.gunAt.x, keep.gunAt.y, keep.gunAt.z));
  soups.push(boxSoup(keep.crew.x, keep.crew.y, keep.crew.z, CREW_HALF, crew.height, CREW_HALF));
  const windows = [keep.see];
  // (Your King's own figure stays whole: his face is worth more than a pair of boots behind it.)
  if (crew.kind === "provider" && !king) {
    crew.unit.group.traverse((o) => {
      const w = (o as THREE.Mesh).isMesh ? materialSee((o as THREE.Mesh).material) : null;
      if (w && !windows.includes(w)) windows.push(w);
    });
  }
  return { key: root, place: { x: 0, z: 0, scale: TOWER_SCALE, camSide }, profile: coverProfile(soups, camSide), windows };
}

/**
 * Your own standing tower's see-through record, placed where it stands this
 * frame; null for an enemy tower, a falling one, or a view that is not a
 * crown tower.
 */
export function seeTowerOf(view: EntityView): SeeTower | null {
  const rig = rigs.get(view.root);
  if (!rig?.see || rig.falling) return null;
  rig.see.place.x = view.root.position.x;
  rig.see.place.z = view.root.position.z;
  return rig.see;
}

/**
 * A tower's plate layout (for tests and tools): the silhouette's top and
 * foot and the plate's spot, in screen-up local units from the tower's foot.
 */
export function towerPlateInfo(view: EntityView): { top: number; foot: number; spot: PlateSpot; camSide: number; far: boolean } | null {
  const rig = rigs.get(view.root);
  return rig && rig.spot ? { top: rig.top, foot: rig.foot, spot: rig.spot, camSide: rig.camSide, far: rig.far } : null;
}

/** A tower's roof in world units over its foot (spell hits draw above it). */
export interface TowerRoof {
  /** The deck the crew stands on, inside the parapet. */
  deck: number;
  /** The highest point: a turret cone, dome, canopy or flag tip. */
  top: number;
  /** The keep's radius. */
  radius: number;
}

/** Where a tower view's roof is (null: not a tower). The same for every viewpoint. */
export function towerRoof(view: EntityView): TowerRoof | null {
  const rig = rigs.get(view.root);
  if (!rig) return null;
  const deck = rig.keep.crew.y * TOWER_SCALE;
  let top = deck;
  for (const p of rig.keep.tops) top = Math.max(top, p.y * TOWER_SCALE);
  return { deck, top, radius: (rig.king ? KING_RADIUS : PRINCESS_RADIUS) * TOWER_SCALE };
}

/** The keep's uniforms (team colour, damage stage) for a tower view. */
export function towerKeepUniforms(view: EntityView): KeepUniforms | null {
  return rigs.get(view.root)?.keep.uniforms ?? null;
}

const SPOT = new THREE.Vector3();
/** The level shield's reach past a bar's left end (local units: it is 0.7 across, 0.12 out). */
export const SHIELD_REACH = 0.47;

/** Project a point of a bar group (its local units) to CSS px on a `w` x `h` canvas. */
function barPoint(bar: THREE.Object3D, camera: THREE.Camera, x: number, y: number, w: number, h: number): THREE.Vector3 {
  bar.localToWorld(SPOT.set(x, y, 0)).project(camera);
  return SPOT.set(((SPOT.x + 1) / 2) * w, ((1 - SPOT.y) / 2) * h, 0);
}

/**
 * Where each tower number goes this frame (towerHp.ts): every standing
 * tower's bar that carries one among `views`, in CSS px from the top left
 * of a `w` x `h` canvas seen by `camera` (its centre line, top, middle and
 * ends, shield included), with the health it shows. Call it after the
 * frame's render, so the bars and the camera are where that frame drew
 * them. Reuses `out` and its entries.
 */
export function towerHpSpots(views: Iterable<EntityView>, camera: THREE.Camera, w: number, h: number, out: HpNumberSpot[] = []): HpNumberSpot[] {
  let n = 0;
  for (const view of views) {
    const rig = rigs.get(view.root);
    // A tower at 0 is falling: its plate goes with it rather than read 0 for a frame.
    if (!rig || rig.kind !== "number" || rig.falling || !rig.bar.visible || rig.hp <= 0) continue;
    const half = (rig.bar.userData.barW as number) / 2;
    const s = out[n] ?? (out[n] = { id: 0, x: 0, top: 0, mid: 0, left: 0, right: 0, value: 0 });
    n++;
    s.id = rig.id;
    s.value = rig.hp;
    const c = barPoint(rig.bar, camera, 0, 0, w, h);
    s.x = c.x;
    s.mid = c.y;
    s.top = barPoint(rig.bar, camera, 0, rig.barH / 2, w, h).y;
    // The shield sits at the bar's local left; the guest's bar is turned, so take the ends as they land.
    const a = barPoint(rig.bar, camera, -half - SHIELD_REACH, 0, w, h).x;
    const b = barPoint(rig.bar, camera, half, 0, w, h).x;
    s.left = Math.min(a, b);
    s.right = Math.max(a, b);
  }
  out.length = n;
  return out;
}

/**
 * Every standing tower's bar on screen, both kinds (the far side towers'
 * segmented bars too), level shield included, as boxes in CSS px from the
 * top left of a `w` x `h` canvas seen by `camera`. What the phase chip
 * keeps clear of (render3d/chipFit.ts). Reuses `out` and its entries.
 */
export function towerBarBoxes(views: Iterable<EntityView>, camera: THREE.Camera, w: number, h: number, out: PxBox[] = []): PxBox[] {
  let n = 0;
  for (const view of views) {
    const rig = rigs.get(view.root);
    if (!rig || rig.falling || !rig.bar.visible || rig.hp <= 0) continue;
    const half = (rig.bar.userData.barW as number) / 2;
    const box = out[n] ?? (out[n] = { x0: 0, x1: 0, y0: 0, y1: 0 });
    n++;
    box.x0 = box.y0 = Infinity;
    box.x1 = box.y1 = -Infinity;
    for (const x of [-half - SHIELD_REACH, half]) {
      for (const y of [-rig.barH / 2, rig.barH / 2]) {
        const p = barPoint(rig.bar, camera, x, y, w, h);
        box.x0 = Math.min(box.x0, p.x);
        box.x1 = Math.max(box.x1, p.x);
        box.y0 = Math.min(box.y0, p.y);
        box.y1 = Math.max(box.y1, p.y);
      }
    }
  }
  out.length = n;
  return out;
}

/** What a tower's plate shows (tests and tools): a number over the bar, or a segmented bar. */
export function towerPlateKindOf(view: EntityView): PlateKind | null {
  return rigs.get(view.root)?.kind ?? null;
}

/** Put the plate's centre at screen-up `spot.s`, floated toward the camera so nothing hides it. */
function placePlate(rig: TowerRig, spot: PlateSpot): void {
  rig.spot = spot;
  const y0 = spot.s / UP_Y;
  const y = y0 + PLATE_LIFT * UP_Z;
  const z = PLATE_LIFT * UP_Y * rig.camSide;
  rig.bar.position.set(0, y, z);
  // Damage numbers start at the plate (animate.ts), then step aside off it
  // (fx/glyphs.ts): the height over the tower's foot at which the floated
  // plate shows on screen, world units.
  rig.bar.userData.popupY = y0 * TOWER_SCALE;
}

const V = new THREE.Vector3();

/**
 * Keep the plate on screen and clear of the roofs and crew: the clearance is
 * held in screen px (at least PLATE_CLEAR_PX), and a plate that would leave
 * the screen, or slide under the HUD, flips to the tower's other side. The
 * frame (fit.ts) leaves room for both kings' plates where they belong; the
 * far king's only has to clear the chips over his own column (crownTop), a
 * near plate the tray's ornament (plateFloor).
 */
function updatePlate(b: Battle3D, rig: TowerRig, root: THREE.Object3D): void {
  // The camera at rest: a shake used to push the King's plate off a tablet's edge and flip it over his roof for one frame.
  const cam = restingCamera(b);
  const h = b.renderer.domElement.clientHeight || 1;
  const viewH = (cam.top - cam.bottom) / cam.zoom;
  const ppu = (h / viewH) * TOWER_SCALE; // CSS px per local unit
  const clear = Math.max(0.12, PLATE_GAP_PX / ppu);
  const ins = b.framing?.insets;
  root.getWorldPosition(V);
  V.applyMatrix4(cam.matrixWorldInverse);
  const footUp = V.y; // camera-up of the tower's foot
  const topInset = (rig.king && rig.far ? ins?.crownTop : undefined) ?? ins?.top ?? 0;
  const screenTop = (cam.top / cam.zoom - topInset / (ppu / TOWER_SCALE) - footUp) / TOWER_SCALE;
  const floor = (ins?.bottom ?? 0) + (b.framing?.plateFloor ?? 0);
  const screenBottom = (cam.bottom / cam.zoom + floor / (ppu / TOWER_SCALE) - footUp) / TOWER_SCALE;
  const want = platePlacement(rig.top, rig.foot, PLATE_HALF, clear, rig.far);
  const minClear = PLATE_CLEAR_PX / ppu; // the art bible's floor; `clear` adds 2 px of margin
  const spot = clampPlate(want, rig.top, rig.foot, PLATE_HALF, clear, screenTop, screenBottom, minClear);
  if (!rig.spot || Math.abs(rig.spot.s - spot.s) > 1e-3) placePlate(rig, spot);
}

/**
 * The sleeping king's forward slump (the crew mount's rotation.x) for a
 * slump of 1 (asleep) easing to 0 (awake). The tilt turns about the
 * tower's X axis after the mount's yaw (Euler XYZ), so its sign picks the
 * world z it leans toward: always the camera's side, so the guest (camera
 * at -z) also sees the king nod toward them, face and crown out from under
 * the canopy, never leaning back under it. A provider's crew nods less.
 */
export function kingSlumpTilt(slump: number, camSide: number, provider: boolean): number {
  const k = Math.max(0, Math.min(1, slump));
  return camSide * (provider ? 0.3 : 0.45) * k * k * (3 - 2 * k);
}

/**
 * Per-frame tower and building work after the shared unit update: aim the
 * cannon and the tower crew, place the HP plate, refresh the HP number and
 * the king's sleep bubble, and degrade wounded crown towers.
 */
export function updateTower(b: Battle3D, view: EntityView, e: Entity, dt: number): void {
  const w = toWorld(e.x, e.y);
  // A new tower or building changes what casts shadows.
  if (!view.root.userData.shadowsMarked) {
    view.root.userData.shadowsMarked = true;
    markShadowsDirty(b);
  }
  const rig = rigs.get(view.root);
  if (rig) {
    rig.b = b;
    const target = targetOf(b, e);
    const asleep = e.kind === "king-tower" && !e.active;
    feelBlowsAndShots(b, view, rig, e, target, dt);
    // The cannon swings to its target; a sleeping king's lies low and rises as he wakes.
    rig.slump = asleep ? 1 : Math.max(0, rig.slump - dt / 0.35);
    if (rig.gun) {
      const rest = e.side === "player" ? Math.PI : 0;
      let yaw = rest;
      if (target) {
        const tw = toWorld(target.x, target.y);
        yaw = Math.atan2(tw.x - w.x, tw.z - w.z);
      }
      rig.gun.rotation.y = yaw;
      const k = rig.king ? rig.slump * rig.slump * (3 - 2 * rig.slump) : 0;
      const kick = kickBack(rig.shotT, 0.34) * 0.3;
      rig.gun.position.set(rig.keep.gunAt.x - rig.shotX * kick, rig.keep.gunAt.y - 0.3 * k, rig.keep.gunAt.z - rig.shotZ * kick);
      rig.gun.rotation.x = 0.35 * k;
    }
    // Crew: aim at the target, fire on the tower's attack beat; the
    // sleeping king slumps over his dais and stands when he wakes. Idle,
    // the king faces the camera, the others the opposing side.
    const mount = rig.mount;
    if (target) {
      const tw = toWorld(target.x, target.y);
      mount.rotation.y = Math.atan2(tw.x - w.x, tw.z - w.z);
    } else {
      mount.rotation.y = rig.king ? (rig.camSide > 0 ? 0 : Math.PI) : e.side === "player" ? Math.PI : 0;
    }
    mount.rotation.x = kingSlumpTilt(rig.slump, rig.camSide, rig.crew.kind === "provider");
    // The moment on the field before the results card (S16, celebrate.ts):
    // the crew turns to you and cheers, shrugs or waves, hopping when it cheers.
    const moment = crewMoment(b, e);
    if (moment?.faceCamera) mount.rotation.y = rig.camSide > 0 ? 0 : Math.PI;
    mount.position.y = rig.keep.crew.y + (moment?.hop ?? 0) / TOWER_SCALE;
    // Each shot rocks the archer back on their heels for a blink.
    const kick = rig.gun ? 0 : kickBack(rig.shotT, 0.26) * 0.2;
    mount.position.x = rig.keep.crew.x - rig.shotX * kick;
    // The King steps out from under his canopy to the front of his dais, where you see him.
    mount.position.z = rig.keep.crew.z - rig.shotZ * kick + (moment && rig.king ? rig.camSide * KING_STEP_OUT : 0);
    mount.scale.setScalar(moment?.grow ?? 1);
    if (rig.crew.kind === "fallback") {
      const swing = moment ? 0 : attackSwing(e, target !== undefined);
      animateTroop(rig.crew.rig, { moving: false, swing, time: b.syncState.time, phase: e.id * 1.7 });
      if (moment) poseFallback(rig.crew.rig, moment.pose, b.syncState.time);
    } else {
      rig.crew.provider.pose?.(rig.crew.unit, moment?.pose ?? null);
      rig.crew.provider.animate(
        rig.crew.unit,
        {
          attacking: target !== undefined && !asleep && !moment,
          cooldown: e.cooldown,
          hitSpeed: e.hitSpeed,
          asleep,
          frozen: isFrozen(b, e) && !moment,
        },
        dt,
      );
    }
    updatePlate(b, rig, view.root);
    rig.hp = Math.max(0, Math.ceil(e.hp));
  }

  if (view.zzz) view.zzz.visible = !e.active;

  // Wounded crown towers show it in three stages that follow the health bar
  // (see the file header); masonry and tiles burst off as each threshold is
  // crossed. From stage 2 a wisp of smoke curls off the open roof, from
  // stage 3 another out of the wall, with a few small embers.
  if (rig && (e.kind === "princess-tower" || e.kind === "king-tower")) {
    const stage = towerDamageStage(e.hp, e.maxHp);
    const first = view.dmgStage === undefined;
    const was = view.dmgStage ?? 0;
    // A healed tower keeps its scars (nothing heals one today).
    if (stage > was || first) {
      view.dmgStage = stage;
      rig.keep.uniforms.uStage.value = stage;
      // A battle that starts with a hurt tower (a puzzle, a head start) shows it so, without the burst.
      rig.motion.setStage(stage, first);
      if (!first) showDamage(b, rig, e, was, stage);
    }
    if (view.dmgStage! >= 2) smoulder(b, view, rig, e, dt);
    rig.motion.update(dt, b.still);
  }
}

/** 1 at the shot, easing out to 0 over `time` seconds (a kick back and a slower return). */
function kickBack(since: number, time: number): number {
  if (since >= time || since < 0) return 0;
  const k = 1 - since / time;
  return k * k * (3 - 2 * k);
}

/** The least time between two hit flashes on one tower, seconds: under three a second, however many blows land. */
export const TOWER_FLASH_GAP = 0.36;
/** The least time between two bursts of chips off one tower, seconds. */
const CHIP_GAP = 0.13;

const FROM = { x: 0, z: 0, height: 1, ranged: false };

/**
 * Where a blow on tower `e` came from, into FROM: a unit vector from the
 * tower toward the attacker that struck last (the one furthest from its next
 * swing), and how high it hits. (0, 0) when nobody has the tower as their
 * target: a spell, from above.
 */
function blowFrom(b: Battle3D, e: Entity): typeof FROM {
  FROM.x = FROM.z = 0;
  FROM.height = 1.6;
  FROM.ranged = false;
  let best = -1;
  for (const o of b.syncState.entities) {
    if (o.targetId !== e.id || o.side === e.side || o.hp <= 0) continue;
    const d = Math.hypot(o.x - e.x, o.y - e.y);
    if (d < 1e-3 || d > o.attackRange + e.radius + o.radius + 1.5) continue;
    const fresh = o.hitSpeed > 0 ? o.cooldown / o.hitSpeed : 0;
    if (fresh <= best) continue;
    best = fresh;
    FROM.x = (o.x - e.x) / d;
    FROM.z = (o.y - e.y) / d;
    FROM.ranged = o.attackRange > 2.2;
    FROM.height = o.flying || FROM.ranged ? 1.75 : 1.05;
  }
  return FROM;
}

/** What a tower feels this frame: health lost since the last one (a blow), and a shot of its own. */
function feelBlowsAndShots(b: Battle3D, view: EntityView, rig: TowerRig, e: Entity, target: Entity | undefined, dt: number): void {
  rig.chipT += dt;
  rig.flashT += dt;
  rig.shotT += dt;
  const lost = rig.lastHp - e.hp;
  rig.lastHp = e.hp;
  const still = b.still;
  const hit = rig.keep.uniforms.uHit.value;
  if (lost > 0.5) {
    const from = blowFrom(b, e);
    // A tap jolts it a little, a heavy blow a lot (a tenth of its health is a full jolt).
    const k = Math.min(1, 0.4 + (lost / Math.max(1, e.maxHp)) * 6);
    if (!still) rig.motion.hit(from.x, from.z, k);
    const r = rig.keep.crew.x + (rig.king ? KING_RADIUS : PRINCESS_RADIUS) * 0.98;
    const y = from.height * (rig.king ? 1.15 : 1);
    if (rig.flashT >= TOWER_FLASH_GAP) {
      rig.flashT = 0;
      hit.set(from.x * r, from.x || from.z ? y : rig.top * 0.7, from.z * r, 1);
    }
    if (rig.chipT >= CHIP_GAP) {
      rig.chipT = 0;
      flyChips(b, rig, e, from.x, from.z, y, r, k);
    }
  }
  // A flash stays by its blow. Blows inside the gap show none: animate.ts
  // starts the flash again for each, so its light is put out of reach.
  hit.w = view.flashT > 0 ? 1 : 0;
  if (hit.w && rig.flashT > TOWER_FLASH_TIME) hit.y = 1e3;

  // A shot: the sim sets the cooldown back to the full hit speed as it fires.
  const cd = e.cooldown;
  if (target && cd > rig.lastCooldown + 0.05) {
    const l = Math.hypot(target.x - e.x, target.y - e.y) || 1;
    rig.shotX = (target.x - e.x) / l;
    rig.shotZ = (target.y - e.y) / l;
    rig.shotT = still ? 9 : 0;
    shotPuff(b, rig, e);
    if (!still) rig.motion.push(PART.body, -rig.shotX, -rig.shotZ, rig.gun ? 0.5 : 0.2);
  }
  rig.lastCooldown = cd;
}

const SPEC = clearSpec({} as ParticleSpec);
const TINT = new THREE.Color();

/**
 * Throw `n` drawn pieces (an atlas cell) from tower-local (x, y, z), fanned
 * about the ground direction (dx, dz), tinted `color`: masonry off a struck
 * wall, tiles off a roof. (0, 0) throws them all round.
 */
function throwPieces(b: Battle3D, e: { x: number; y: number }, cell: number, n: number, x: number, y: number, z: number, dx: number, dz: number, fan: number, speed: number, color: number, size: number): void {
  const v = b.fx as VfxPool;
  if (!v.spawn) return; // a test's stand-in effects
  const w = toWorld(e.x, e.y);
  const count = Math.max(2, Math.round(n * v.scale()));
  const heading = dx || dz ? Math.atan2(dz, dx) : 0;
  const spread = dx || dz ? fan : Math.PI;
  for (let i = 0; i < count; i++) {
    const s = clearSpec(SPEC);
    const a = heading + (v.rand() * 2 - 1) * spread;
    const sp = speed * (0.6 + v.rand() * 0.6);
    s.x = w.x + (x + (v.rand() - 0.5) * 0.3) * TOWER_SCALE;
    s.y = (y + (v.rand() - 0.5) * 0.3) * TOWER_SCALE;
    s.z = w.z + (z + (v.rand() - 0.5) * 0.3) * TOWER_SCALE;
    s.vx = Math.cos(a) * sp;
    s.vz = Math.sin(a) * sp;
    s.vy = 2.4 + v.rand() * 3;
    s.gravity = 13;
    s.drag = 0.4;
    s.life = 0.5 + v.rand() * 0.28;
    s.size0 = size * (0.8 + v.rand() * 0.5);
    // They shrink away as they land; a see-through brick would read as jelly.
    s.size1 = s.size0 * 0.4;
    s.rot = v.rand() * Math.PI * 2;
    s.spin = (v.rand() * 2 - 1) * 11;
    const shade = 0.82 + v.rand() * 0.26;
    TINT.setHex(color).multiplyScalar(shade);
    s.r0 = s.r1 = TINT.r;
    s.g0 = s.g1 = TINT.g;
    s.b0 = s.b1 = TINT.b;
    s.a0 = 1;
    s.a1 = 0.95;
    s.cell = cell;
    s.push = 0.5;
    v.spawn("alpha", s);
  }
}

/** Broken tiles in the live team colour, a touch of clay in them; big and square-cut, so they read as tiles. */
function tileTint(u: KeepUniforms): number {
  return TINT.copy(u.uTeam.value).lerp(CLAY, 0.14).getHex();
}
const CLAY = new THREE.Color(0xf6dfc4);

/** Chips and a breath of dust off the side a blow landed on. */
function flyChips(b: Battle3D, rig: TowerRig, e: Entity, dx: number, dz: number, y: number, r: number, k: number): void {
  const above = dx === 0 && dz === 0;
  const h = above ? rig.keep.crew.y + 0.4 : y;
  throwPieces(b, e, CELL.BRICK, 3 + Math.round(6 * k), dx * r, h, dz * r, dx, dz, 1.35, 2.8 + 1.6 * k, rig.stone, 0.26 + 0.16 * k);
  b.fx.emit("tower-dust", e.x + dx * r * TOWER_SCALE, e.y + dz * r * TOWER_SCALE, { z: h * TOWER_SCALE, radius: 0.7 + 0.5 * k });
}

/** The puff a shot leaves: a small one by the archer's bow, a round cloud at the cannon's mouth. */
function shotPuff(b: Battle3D, rig: TowerRig, e: Entity): void {
  const v = b.fx as VfxPool;
  if (!v.emitWorld) return; // a test's stand-in effects
  const at = rig.gun ? rig.keep.gunAt : rig.keep.crew;
  const reach = (rig.gun ? 0.85 : 0.5) * TOWER_SCALE;
  const w = toWorld(e.x, e.y);
  // Nudged toward the camera, so it shows over the archer who shoots away from you.
  v.emitWorld("tower-puff", w.x + at.x * TOWER_SCALE + rig.shotX * reach, (at.y + (rig.gun ? 0.42 : rig.crew.height * 0.5)) * TOWER_SCALE, w.z + at.z * TOWER_SCALE + rig.shotZ * reach, {
    radius: rig.gun ? 1.9 : 1.15,
    count: rig.gun ? 5 : 3,
    push: 1.4,
  });
}

/** Smoke wisps (and embers near the end) off a badly hurt tower: slow, thin and few. */
function smoulder(b: Battle3D, view: EntityView, rig: TowerRig, e: Entity, dt: number): void {
  view.smokeT = (view.smokeT ?? 0) - dt;
  if (view.smokeT > 0) return;
  const last = view.dmgStage === 3;
  view.smokeT = last ? 0.42 : 0.6;
  rig.puffs++;
  const p = rig.keep.smoke[last && rig.puffs % 2 ? 1 : 0];
  b.fx.emit("tower-wisp", e.x + p.x * TOWER_SCALE, e.y + p.z * TOWER_SCALE, { z: p.y * TOWER_SCALE, radius: rig.king ? 1.25 : 1 });
  if (last && rig.puffs % 2) {
    const m = rig.keep.ember;
    b.fx.emit("tower-ember", e.x + m.x * TOWER_SCALE, e.y + m.z * TOWER_SCALE, { z: m.y * TOWER_SCALE });
  }
}

/** The burst as a tower crosses into damage stage `stage`: what breaks flies off, and it staggers. */
function showDamage(b: Battle3D, rig: TowerRig, e: Entity, from: number, stage: number): void {
  for (let k = from + 1; k <= stage; k++) {
    for (const p of rig.keep.chips[k] ?? []) {
      throwPieces(b, e, CELL.BRICK, 6, p.x, p.y, p.z, 0, rig.camSide, 1.2, 3, rig.stone, 0.34);
      b.fx.emit("tower-dust", e.x + p.x * TOWER_SCALE, e.y + p.z * TOWER_SCALE, { z: p.y * TOWER_SCALE, radius: 0.9 });
    }
  }
  // Tiles slide off the roof that tips at this stage.
  const roof = rig.keep.pivots[stage === 2 ? PART.capFR : PART.capFL];
  throwPieces(b, e, CELL.TILE, 4, roof.x, roof.y + 0.35, roof.z, roof.x, roof.z, 0.9, 2.6, tileTint(rig.keep.uniforms), 0.55);
  if (!b.still) rig.motion.hit(0, 0, 1);
  addShake(b, 0.18);
  markShadowsDirty(b);
}

// ---- The fall -----------------------------------------------------------------

const WALLS: WallPose = { leanX: 0, leanZ: 0, tall: 1, wide: 1 };
/** How long a fallen tower's own view lives: its walls are gone well before the end, its crew has hopped off. */
const GONE_AT = FALL_BUCKLE + FALL_SINK;
/** The crew's hop off the falling tower: up and back toward its own side, gone in a puff. */
const CREW_HOP = 0.62;

/** The first frame of the fall: the plate goes, the keep stays solid (it falls, it never fades), the crew jumps. */
function startFall(d: DyingView, rig: TowerRig): void {
  rig.falling = true;
  rig.crewYaw = rig.mount.rotation.y;
  d.duration = GONE_AT + 0.05;
  // Fade nothing, and keep the materials opaque (a see-through switch would build a new shader mid-battle).
  for (const m of d.fadeMats) {
    m.opacity = 1;
    m.transparent = false;
  }
  d.fadeMats = [];
  for (const o of rig.plate) o.visible = false;
  // A falling tower shows nothing through it.
  for (const w of rig.see?.windows ?? []) clearSee(w);
  // Hand the roofs' lean over to the heap's own, so they leave as they hung.
  const heap = rig.b ? fallAt(rig.b, d.view.root.position) : null;
  if (heap) for (const f of heap.flights) if (f.part >= HEAP.caps && f.part < HEAP.caps + 4) f.piece.tilt0 = rig.motion.roofTilt(f.part - HEAP.caps);
}

/**
 * A crown tower comes down (towerCollapse.ts): its walls buckle, then sink
 * into the stump while the heap's pieces fly (updateHeap), and its crew hops
 * off. Card buildings lean a touch and sink into the ground.
 */
export function updateTowerDeath(d: DyingView, f: number): void {
  const rig = rigs.get(d.view.root);
  if (!rig) {
    const ease = f * f;
    d.view.root.rotation.z = d.topple * ease;
    d.view.root.position.y = -1.6 * ease;
    return;
  }
  if (!rig.falling) startFall(d, rig);
  const t = d.t;
  const side = rig.id % 2 ? 1 : -1;
  const w = wallPose(t, side, WALLS);
  rig.motion.fall(w);
  // From the end of the buckle the roofs belong to the heap.
  if (t >= FALL_BUCKLE) rig.keep.uniforms.uStage.value = STAGE_FALL;
  if (w.tall <= 0.02) rig.keep.mesh.visible = false;
  if (rig.gun) {
    rig.gun.position.y = STUMP_Y + (rig.keep.gunAt.y - STUMP_Y) * w.tall;
    rig.gun.rotation.z = side * (1 - w.tall) * 0.8;
    rig.gun.visible = w.tall > 0.3;
  }
  // The crew: up, back toward their own side, and away in a puff.
  const k = Math.min(1, Math.max(0, (t - 0.1) / (CREW_HOP - 0.1)));
  const crew = rig.keep.crew;
  const home = rig.far ? -rig.camSide : rig.camSide;
  rig.mount.position.set(crew.x + side * 0.7 * k, crew.y + 3.4 * k - 3.6 * k * k, crew.z + home * 1.1 * k);
  rig.mount.rotation.x = 0;
  rig.mount.rotation.y = rig.crewYaw + side * 4.4 * k * k;
  rig.mount.scale.setScalar(k < 0.7 ? 1 : Math.max(0.01, 1 - (k - 0.7) / 0.3));
  if (k >= 1 && rig.mount.visible) {
    rig.mount.visible = false;
    if (rig.b) puffAt(rig.b, d.view.root.position, rig.mount.position, 0.8);
  }
}

/** A puff of floor dust at tower-local `at` of the tower standing at world `root`. */
function puffAt(b: Battle3D, root: THREE.Vector3, at: { x: number; y: number; z: number }, radius: number): void {
  b.fx.emit("tower-dust", root.x + ARENA_WIDTH / 2 + at.x * TOWER_SCALE, root.z + ARENA_HEIGHT / 2 + at.z * TOWER_SCALE, { z: Math.max(0.1, at.y * TOWER_SCALE), radius });
}

/** A heap whose pieces are flying, or lying where they came to rest. */
interface Heap {
  flights: { part: number; piece: FallPiece }[];
  bounces: number[];
  pose: Float32Array;
}
const heaps = new WeakMap<THREE.Object3D, Heap>();

/** The heap of a tower that stood at world `at`, if one is in the scene. */
function fallAt(b: Battle3D, at: THREE.Vector3): Heap | null {
  for (const r of b.rubble) if (Math.hypot(r.position.x - at.x, r.position.z - at.z) < 0.5) return heaps.get(r) ?? null;
  return null;
}

const POSE = newFallPose();

/** Pose every heap piece `t` seconds into the fall; `b`: puffs where they land (left out, it only poses them). */
function updateHeap(heap: Heap, pile: THREE.Object3D, t: number, b: Battle3D | null): void {
  for (let i = 0; i < heap.flights.length; i++) {
    const { part, piece } = heap.flights[i];
    const p = fallPose(piece, t, POSE);
    // Until the walls give, the roofs are still the tower's own.
    if (t < FALL_BUCKLE) p.scale = 0;
    writeFall(heap.pose, part, p, piece.dx, piece.dz);
    if (p.bounces > heap.bounces[i]) {
      heap.bounces[i] = p.bounces;
      if (b && p.bounces === 1 && part < HEAP.blocks) {
        puffAt(b, pile.position, p, 0.9);
      }
      if (b && p.resting) markShadowsDirty(b);
    }
  }
  // The mound swells as the walls go down.
  const k = Math.min(1, Math.max(0, (t - FALL_BUCKLE) / 0.6));
  const s = Math.max(1e-3, k * k * (3 - 2 * k));
  heap.pose[HEAP.mound * 16 + 5] = s;
}

// ---- The ruin -------------------------------------------------------------------------

/**
 * What a fallen tower leaves where it stood (towerCraft.ts craftRuin): the
 * stump, and the heap with its roofs, blocks and banner at rest (the fall
 * flies them there: towersOnEvent). It wears the tower's team colour
 * (repainted live).
 */
export function dropRubble(b: Battle3D, ax: number, ay: number, king: boolean, side: Side = ay < ARENA_HEIGHT / 2 ? "enemy" : "player", seed = Math.round(ax * 31 + ay * 17)): THREE.Group {
  const w = toWorld(ax, ay);
  const team = teamSide(side);
  const { stump, heap, flights } = craftRuin({
    king,
    radius: king ? KING_RADIUS : PRINCESS_RADIUS,
    team: roofColor(team, teamPalette()),
    enemyTeam: team === "enemy",
    camSide: viewSide === "player" ? 1 : -1,
    style: towerStyle(LOOK, arabic ? "golden" : "classic"),
    seed,
    dome: towerDome,
  });
  const pile = new THREE.Group();
  pile.name = "ruin";
  pile.add(stump, heap);
  pile.position.set(w.x, 0, w.z);
  pile.scale.setScalar(TOWER_SCALE);
  b.scene.add(pile);
  b.rubble.push(pile);
  const uniforms = [stump, heap].map((m) => keepUniformsOf(m)).filter((u): u is KeepUniforms => u !== null);
  trackTeam({ root: pile, team, uniforms });
  const h: Heap = { flights, bounces: flights.map(() => 0), pose: keepUniformsOf(heap)!.uPose.value };
  heaps.set(pile, h);
  updateHeap(h, pile, 99, null);
  setRuin(pile, 1);
  return pile;
}

/** Seconds a fresh heap takes to go dull, once the crown has popped out of it. */
const DULL_TIME = 0.5;
const RUIN_TINT = new THREE.Color();

/** How far a ruin has gone dull and dusty (0 its tower's own colours, 1 for good), in this arena's dust. */
function setRuin(pile: THREE.Object3D, k: number): void {
  RUIN_TINT.setHex(floorDust(LOOK));
  for (const m of pile.children) keepUniformsOf(m)?.uRuin.value.set(RUIN_TINT.r, RUIN_TINT.g, RUIN_TINT.b, k);
}

/** A ruin's scorched ground: a soft decal tinted toward the floor, at most 0.6 opaque. */
export const RUIN_SCORCH_ALPHA = 0.45;

/**
 * The dust of a falling tower: the same rolling skirt every spell throws up
 * (spells.ts), out along the ground from its walls and gone in about 0.6 s,
 * and a low bank of it over the sinking walls. All of it draws at its own
 * depth, so troops in front of the tower stand in front of the dust.
 */
function fallDust(v: VfxPool, ax: number, ay: number, r: number): void {
  if (!v.stage) return;
  const w = toWorld(ax, ay);
  dustSkirt(v, w.x, w.z, r, r * 2, 0, 18, 0);
  dustSkirt(v, w.x, w.z, r * 0.5, r * 1.15, 0.06, 9, 0);
}

/** When the won crown pops up out of the heap, seconds into the fall. */
const CROWN_AT = 0.8;

/** A crown tower falls: the heap flies in, and low dust rolls out and clears. */
function fellTower(b: Battle3D, ax: number, ay: number, king: boolean, side: Side): void {
  const pile = dropRubble(b, ax, ay, king, side);
  const heap = heaps.get(pile)!;
  const [stump] = pile.children;
  // The standing keep hides the stump until its walls sink into it.
  stump.visible = false;
  heap.bounces.fill(0);
  setRuin(pile, 0);
  updateHeap(heap, pile, 0, null);
  const end = Math.max(king ? FALL_TIME_KING : FALL_TIME, ...heap.flights.map((f) => settleAt(f.piece)));
  // Longer than a frame can ever be past the end, so the last call always finds everything at rest.
  const life = end + 0.4;
  let rolled = false;
  let crowned = false;
  b.addEffect(new THREE.Group(), life, (frac) => {
    const t = (1 - frac) * life;
    updateHeap(heap, pile, t, b);
    const dull = Math.min(1, Math.max(0, (t - CROWN_AT) / DULL_TIME));
    setRuin(pile, dull * dull * (3 - 2 * dull));
    // The crown comes up out of the settling heap, not in front of the tumble.
    if (t >= CROWN_AT && !crowned) {
      crowned = true;
      crownPop(b, ax, ay);
    }
    if (t >= FALL_BUCKLE && !rolled) {
      rolled = true;
      stump.visible = true;
      fallDust(b.fx as VfxPool, ax, ay, (king ? KING_RADIUS : PRINCESS_RADIUS) * 1.25 * TOWER_SCALE);
      // Tiles burst off each roof as it leaves, masonry off the walls all round.
      const at = { x: ax, y: ay };
      const team = tileTint(keepUniformsOf(stump)!);
      const style = towerStyle(LOOK, arabic ? "golden" : "classic");
      const stone = KEEP_STONE[teamSide(side) === "enemy" ? style.wall.enemy : style.wall.player];
      for (const { part, piece } of heap.flights) {
        if (part < HEAP.caps || part >= HEAP.caps + 4) continue;
        throwPieces(b, at, CELL.TILE, king ? 4 : 3, piece.x0, piece.y0 - 0.2, piece.z0, piece.dx, piece.dz, 1.1, king ? 4.6 : 3.8, team, 0.5);
        throwPieces(b, at, CELL.BRICK, king ? 4 : 3, piece.x0, piece.y0 * 0.5, piece.z0, piece.dx, piece.dz, 1.3, king ? 4.8 : 4, stone, 0.42);
      }
      // One kick, as the walls give (two towers at once shake like one; the slams that follow are for the eye only).
      raiseShake(b, king ? 0.8 : 0.5);
      markShadowsDirty(b);
    }
  });
}

/** A tower or building destroyed, or a king woken. */
export function towersOnEvent(b: Battle3D, ev: BattleEvent): void {
  switch (ev.type) {
    case "death": {
      if (ev.kind === "troop") break;
      // A camp folds up in a puff of canvas scraps; any other building or a tower falls in dust.
      if (ev.kind === "building" && isCamp(ev.cardId)) {
        campFold(b, ev.x, ev.y);
        break;
      }
      if (ev.kind === "building") {
        // It breaks up as a tower does: pieces of it, and a small roll of the same dust.
        b.fx.emit("debris", ev.x, ev.y, { radius: 0.75, count: 9 });
        const w = toWorld(ev.x, ev.y);
        if ((b.fx as VfxPool).stage) dustSkirt(b.fx as VfxPool, w.x, w.z, 0.45, 1.5, 0, 10, 0.3);
        break;
      }
      const king = ev.kind === "king-tower";
      b.cheer = 1.8; // the stands go wild
      // A soft scorch stays (its colour leans toward the floor's dust: no black pit).
      b.fx.decal("scorch", ev.x, ev.y, king ? 2.3 : 1.8, { life: 600, alpha: RUIN_SCORCH_ALPHA });
      fellTower(b, ev.x, ev.y, king, ev.side);
      emitSparks(b, ev.x, ev.y, 1.3, king ? 18 : 12, 6, 1.55, 0xf6c14e, 0.12, 0.7);
      contactRing(b, ev.x, ev.y, king ? 2.8 : 2.1, 0xf6c14e);
      if (king) {
        // The match-winning blow: time stops, then the camera leans in.
        b.hitStop.punch(0.25);
        startKoZoom(b, ev.x, ev.y);
      } else {
        b.hitStop.punch(0.07);
      }
      break;
    }
    case "king-wake":
      kingWakeBurst(b, ev.side);
      b.hitStop.punch(0.06);
      break;
    default:
      break;
  }
}
