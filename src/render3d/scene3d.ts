import * as THREE from "three";
import { ARENA_HEIGHT, ARENA_WIDTH, type Side } from "../game/arena";
import {
  distance,
  type BattleEvent,
  type BattleState,
  type Entity,
} from "../game/battle";
import type { Card, CardId } from "../game/cards";
import { ShakeController } from "./shake";
import { HitStopController } from "./hitstop";
import { QualityGovernor, qualityPinFromUrl } from "./quality";
import { startMetal } from "./look/metal";
import { lookForArena } from "./arenaLooks";
import { setTeamLook } from "./teamColors";
import type { TroopRig } from "./characters3d";
import { prewarmBakes } from "./rigBake";
import type { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import type { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import type { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import {
  CAM_HOME,
  LOOK,
  arabic,
  cameraZForView,
  disposeDeep,
  setLook,
  setViewSide,
  toWorld,
  viewSide,
  type DyingView,
  type EffectView,
  type EntityView,
} from "./scene/common";
import { applyEndStrings, arenaOnEvent, buildArena, updateCrowd, updateRiver } from "./scene/arena/build";
import { applyFestoons } from "./scene/arena/festoons";
import { lampGlass } from "./scene/arena/lamplight";
import { applyLookSky, buildLights, gradeSky, initSky, updateBirds } from "./scene/sky";
import {
  applyLookFog,
  applyFraming,
  applyShake,
  frameOrtho,
  initFog,
  koZoomActive,
  restingCamera,
  showcase,
  updateShowcase,
  type Framing,
} from "./scene/camera";
import {
  applyGrade,
  applyQuality,
  buildComposer,
  createRenderer,
  markShadowsDirty,
  maxAnisotropy,
  sampleQuality,
  setFlash,
} from "./scene/post";
import {
  deployFlash,
  emote,
  fxOnEvent,
  initFx,
  spawnFlourish,
  syncProjectiles,
  updateEffects,
} from "./scene/fx/effects";
import type { FxApi } from "./scene/fx/api";
import { resetComets, syncComets } from "./scene/fx/comet";
import { resetBurrows, syncBurrows } from "./scene/fx/burrow";
import { resetLaneWalls, syncLaneWalls } from "./scene/fx/laneWall";
import {
  buildBuildingMesh,
  buildGhost,
  buildTroopMesh,
  hasGhost,
  loadGlbModels,
  isSwarmSized,
  makeLevelBadge,
  refreshTeamColors,
} from "./scene/views/troops";
import {
  buildTowerMesh,
  gatedCrewProvider,
  isTowerView,
  momentCrew,
  setTowerCrewProvider,
  towerBarBoxes,
  towerHpSpots,
  towerRoof,
  towersOnEvent,
  updateTower,
  updateTowerDeath,
  type TowerCrewProvider,
  type TowerRoof,
} from "./scene/views/towers";
import { beginDeath, updateTroop, updateTroopDeath, viewsOnEvent } from "./scene/views/animate";
import { FIELD_MOMENT_SEC, fieldMomentActive, startFieldMoment, stopFieldMoment, updateFieldMoment, type FieldMoment } from "./scene/celebrate";
import { makeSeeFrame, seeFrame } from "./scene/views/seeCollect";
import { castActiveForBattle, setLeanCamera } from "./cast/index";
import { towerCrewProvider as castCrewProvider } from "./cast/crew";
import { DeployOverlay, type LaneCallout, type RefuseReason, type ZoneParts } from "./scene/deployOverlay";
import { zoneModeFor } from "./deployZone";
import { getPrefs, reducedMotion } from "../ui/prefs";
import type { EmoteArt } from "../ui/emoteArt";
import { CLAP_SEC, GUST_SEC, LANTERN_FLARE_SEC } from "./scene/arena/flourish";
import { TowerHpLayer, type HpNumberSpot, type PxBox } from "./towerHp";
import { barKeepOuts, headBoxes, troopBoxes } from "./scene/views/barKeepOut";

/** How often the health numbers re-read the HUD chips they keep clear of (ms): the chips change rarely. */
const HP_OBSTACLE_MS = 250;

// The scene's building blocks live in ./scene/ (arena, sky, camera, post,
// views, fx); Battle3D wires them together behind the same public API.
export { GAME_FONT, disposeDeep } from "./scene/common";
export { setTowerFlair, setTowerLooks, type TowerLooks } from "./scene/views/towers";
export { deploysAnywhere } from "./deployZone";

/** The canvas's page rect, as getBoundingClientRect gives it (only what the conversions read). */
export type CanvasRect = Pick<DOMRectReadOnly, "left" | "top" | "width" | "height">;

/**
 * Tower crews from the cast (cast/crew.ts, shared rules 4). Towers build
 * on the first sync after the battle latched its roster, so `make` asks
 * castActiveForBattle(): a battle that started on the procedural roster
 * keeps the hand-built crews too, even if the pack lands a moment later
 * (no mixing). Each battle rebuilds its towers. The gate hands `make` all
 * its arguments, your wardrobe outfit included.
 */
const castTowerCrews: TowerCrewProvider = gatedCrewProvider(castCrewProvider, castActiveForBattle);

/** Readable spell telegraph colours. */
const SPELL_TINT: Partial<Record<CardId, number>> = {
  fireball: 0xff8c1a,
  zap: 0xffe566,
  arrows: 0x6ee7a0,
  rage: 0xff4db8,
  freeze: 0x7dd3fc,
  heal: 0x6ee7a0,
  tornado: 0x9aa3ad,
  "skeleton-barrel": 0xc9954a,
};

/** How long the refused-drop ring pulses (seconds). */
export const BAD_SPOT_SECONDS = 1.2;
/** A ghost on a "no" spot fades to this fraction of its opacity. */
export const GHOST_DIM = 0.4;

/*
 * Fields marked @internal are shared with the ./scene/ modules, which take
 * the Battle3D instance as their first argument; they are not public API.
 */
export class Battle3D {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  readonly camera: THREE.OrthographicCamera;
  /** Particles, decals, damage numbers and spell set pieces (a VfxPool, see fx/pool.ts). */
  fx!: FxApi;
  private readonly raycaster = new THREE.Raycaster();
  private readonly groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private readonly views = new Map<number, EntityView>();
  /** @internal Timed effects aged by the render loop (see addEffect). */
  effects: EffectView[] = [];
  /** @internal Views playing their death animation. */
  dying: DyingView[] = [];
  /** @internal The battle state being synced this frame. */
  syncState!: BattleState;
  /** @internal Entities by id for the frame being synced. */
  readonly byId = new Map<number, Entity>();
  /** Entity / projectile ids seen this sync (reused every frame). */
  private readonly seen = new Set<number>();
  /** @internal */
  readonly projSeen = new Set<number>();
  /** @internal The hover disc and ring under the finger (read by dev tools and the staging script). */
  readonly hoverDisc: THREE.Mesh;
  /** @internal */
  readonly hoverRing: THREE.Mesh;
  /** @internal Everything that belongs to the arena stage (rebuilt per look). */
  arenaGroup = new THREE.Group();
  /** @internal Living sky: 0 = daylight, 1 = deep night (driven by match time). */
  dayPhase = 0;
  /** @internal */
  lightningT = 0;
  private wasOvertime = false;
  /** @internal Seconds left of a phase's lantern flare (Golden Age) and gust (Classic): arena/flourish.ts. */
  flareT = 0;
  /** @internal */
  gustT = 0;
  /** @internal Lantern strings at each end of the field (see applyEndStrings). */
  endStringPlayer: THREE.Object3D | null = null;
  /** @internal */
  endStringEnemy: THREE.Object3D | null = null;
  /** @internal What the battle frame keeps clear of the HUD (null: the whole board, no insets). */
  framing: Framing | null = null;
  /** @internal Fog-immune glow materials (lanterns, neon, torches) with base colors. */
  glowMats: Array<{ mat: THREE.MeshBasicMaterial; base: THREE.Color }> = [];
  /**
   * @internal Ramadan's decorations are up (S50, Golden Age only): the extra
   * lantern strings (arena/festoons.ts) and the warm dusk sky (sky.ts).
   */
  festive = false;
  /** @internal The light rig (rebuilt with the look; graded by the living sky). */
  lightGroup = new THREE.Group();
  private hoverPulse = 0;
  /** Reduced motion, read once per sync (under "auto" every read asks matchMedia) and reused by render. */
  still = reducedMotion();
  private ghost: {
    id: CardId;
    rig: TroopRig;
    mats: { mat: THREE.Material; base: number }[];
    dim: boolean;
  } | null = null;
  /** @internal Trauma-based camera shake; big impacts punch harder than small ones. */
  readonly shakeCtl = new ShakeController();
  /** @internal */
  shakeTime = 0;
  /** Render-only hit-stop (does not touch the sim clock). */
  readonly hitStop = new HitStopController();
  /** @internal Rubble piles left by fallen towers; cleared on reset. */
  rubble: THREE.Object3D[] = [];
  /** @internal Sim projectile meshes by projectile id. */
  projViews = new Map<number, THREE.Object3D>();
  /** @internal Spectator bodies/heads; they jump when a crown falls. */
  crowd: { bodies: THREE.InstancedMesh; heads: THREE.InstancedMesh; seats: THREE.Vector2[] } | null =
    null;
  /** @internal Seconds of crowd cheering left. */
  cheer = 0;
  /** @internal Seconds until the next ambient bird flyover. */
  birdTimer = 20;
  /** @internal The arena's clock (seconds): the river, the weather and the clouds run on it. */
  waterTime = 0;
  /** @internal Post-processing: render, thresholded bloom, then one fused final pass. */
  readonly composer: EffectComposer;
  /** @internal Steps resolution/bloom down on devices that can't hold the frame rate. */
  readonly quality = new QualityGovernor(qualityPinFromUrl(location.search));
  /** @internal */
  lastFrameAt = 0;
  /** @internal */
  readonly bloom: UnrealBloomPass;
  /** @internal Tone mapping, sRGB, per-arena grade, FXAA and flash in one pass. */
  finalPass!: ShaderPass;
  /** @internal Board width (CSS px) the edge shade fades out before; 0 = no shade (setEdgeShade). */
  edgeFieldW = 0;
  /** Shadow-map renders so far: shadows are static and re-render only when marked dirty. */
  shadowRenders = 0;
  /**
   * The placement map (scene/deployOverlay.ts): one plane whose shader draws
   * where the held card may go, and lights a lane's pocket the moment its
   * tower falls. A child of the scene, not the arena group, so a look rebuild
   * never disposes it.
   */
  readonly zone: DeployOverlay;
  /** @internal */
  readonly container: HTMLElement;
  /** The towers' health numbers, over the canvas (towerHp.ts). */
  private readonly hpLayer: TowerHpLayer;
  private readonly hpSpots: HpNumberSpot[] = [];
  /** Troops on screen, for the plates over them to thin (reused every frame). */
  private readonly underPlates: PxBox[] = [];
  /**
   * @internal Your troops behind your own towers show through them
   * (scene/views/seeThrough.ts). Staging and tests can switch it off.
   */
  readonly seeThrough = { on: true };
  private readonly see = makeSeeFrame();
  /** Drawn time (ms): a plate waits this clock out before it changes side (towerHp.ts PLATE_SIDE_SETTLE_MS). */
  private hpClockMs = 0;
  /** Whether the health numbers show: in a battle, not on the home diorama (setHpNumbers). */
  private hpNumbersOn = false;
  /** What the numbers keep clear of (the scoreboard's chips), CSS px over the canvas; read every HP_OBSTACLE_MS. */
  private hpObstacleSource: (() => PxBox[]) | null = null;
  private hpObstacles: PxBox[] = [];
  private hpObstaclesAt = -Infinity;
  private readonly onResize = (): void => this.resize();
  /** Follows the container itself, so CSS-only size changes (a layout flip) re-fit too. */
  private resizeObserver: ResizeObserver | null = null;

  constructor(container: HTMLElement) {
    this.container = container;
    loadGlbModels(); // the modelled cast (KayKit pack, lazy chunk); battles latch it in main.ts afterCastGate
    setTowerCrewProvider(castTowerCrews);
    setTeamLook(LOOK.id);
    this.renderer = createRenderer(container);
    this.hpLayer = new TowerHpLayer(container);

    this.scene = new THREE.Scene();
    initSky(this);
    initFog(this);
    this.scene.add(this.arenaGroup);
    this.scene.add(this.lightGroup);

    // Orthographic = no perspective convergence, so the arena reads
    // as a perfectly straight board (not a trapezoid). Angled from
    // the player's elevated side, not straight down from the sky.
    this.camera = new THREE.OrthographicCamera(-10, 10, 18, -18, -50, 120);
    this.camera.position.copy(CAM_HOME);
    this.camera.lookAt(0, 0, 0);
    frameOrtho(this);
    const fx = initFx(this); // pooled particles, decals, damage numbers (fx/pool.ts)
    // Damage numbers step aside off every health bar and tower number (fx/glyphs.ts).
    fx.glyphs.keepOutSource = (out, heads) => {
      const c = this.renderer.domElement;
      headBoxes(this.views.values(), this.camera, heads);
      return barKeepOuts(this.views.values(), this.hpLayer.boxes(), this.camera, c.clientWidth, c.clientHeight, out);
    };

    buildLights(this);
    buildArena(this);

    this.hoverDisc = new THREE.Mesh(
      new THREE.CircleGeometry(0.6, 32),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.28 }),
    );
    this.hoverDisc.rotation.x = -Math.PI / 2;
    this.hoverDisc.position.y = 0.03;
    this.hoverDisc.visible = false;
    this.scene.add(this.hoverDisc);

    // Outer telegraph ring (spells / buildings / troop feet) — pulses in render().
    this.hoverRing = new THREE.Mesh(
      new THREE.RingGeometry(0.52, 0.62, 48),
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    this.hoverRing.rotation.x = -Math.PI / 2;
    this.hoverRing.position.y = 0.04;
    this.hoverRing.visible = false;
    this.scene.add(this.hoverRing);

    this.zone = new DeployOverlay({ golden: arabic });
    this.zone.setView(viewSide);
    this.zone.setLook(LOOK);
    this.scene.add(this.zone.mesh);

    const post = buildComposer(this);
    this.composer = post.composer;
    this.bloom = post.bloom;

    this.resize();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", this.onResize);
    } else {
      // setSize(w, h, false) never touches the container's own size: no loop.
      this.resizeObserver = new ResizeObserver(this.onResize);
      this.resizeObserver.observe(container);
    }
  }

  /** @internal Light rig handles, re-graded every frame by the living sky. */
  hemi!: THREE.HemisphereLight;
  /** @internal */
  sun!: THREE.DirectionalLight;
  /** @internal */
  fillLight!: THREE.DirectionalLight;

  /**
   * Stage the arena for a trophy-road arena id (normal edition only — the
   * Arabic bazaar is a single fixed look). Rebuilds the set and light rig
   * when the look actually changes; call before reset() for a new battle.
   */
  setArenaLook(arenaId: string, force = false): void {
    const next = lookForArena(arenaId, arabic);
    if (next.id === LOOK.id && !force) return;
    setLook(next);
    // Your team's blue may be tuned for this look (S01): set it before the
    // set and its crowd are built, and repaint the cast's shared colours.
    setTeamLook(next.id);
    refreshTeamColors();
    for (const g of [this.arenaGroup, this.lightGroup]) {
      for (const child of [...g.children]) {
        g.remove(child);
        disposeDeep(child);
      }
    }
    this.crowd = null;
    this.glowMats = [];
    applyLookSky(this);
    applyLookFog(this);
    buildLights(this);
    buildArena(this);
    applyGrade(this);
    this.zone.setLook(LOOK);
  }

  /**
   * Ramadan's decorations on or off (S50; ui/festiveWire.ts decides from the
   * tablet's calendar and the "Seasonal decorations" switch). Takes effect at
   * once: the lantern strings show or hide, the sky re-grades next frame.
   * Classic ignores it. Looks only: nothing in a battle changes.
   */
  setFestive(on: boolean): void {
    const next = on && arabic;
    if (next === this.festive) return;
    this.festive = next;
    applyFestoons(this);
  }

  /** @internal An unlit, fog-immune, bloom-ready glow material the living sky can dim. */
  glow(color: number): THREE.MeshBasicMaterial {
    const mat = lampGlass(new THREE.MeshBasicMaterial({ color, fog: false }));
    mat.toneMapped = false;
    this.glowMats.push({ mat, base: new THREE.Color(color) });
    return mat;
  }

  /** Anisotropic filtering for ground textures (capped at 4x). */
  get maxAniso(): number {
    return maxAnisotropy(this.renderer);
  }

  /** Additive white over the whole frame, 0..1 (for spell impacts). */
  setFlash(a: number): void {
    setFlash(this, a);
  }

  /** Current look id (for tests / debugging). */
  get arenaLookId(): string {
    return LOOK.id;
  }

  /** @internal Whether the home diorama framing is on. */
  showcase = false;
  /** @internal */
  showcaseT = 0;
  /** @internal Fraction of the canvas height (from the top) the home window covers. */
  showcaseWindow = 0.5;

  /**
   * Home-screen diorama: frame the arena small inside the top window of
   * the home screen and let the camera sway slowly around it. Any battle
   * start (setViewpoint) turns it off again.
   */
  setShowcase(on: boolean, windowFrac = 0.5): void {
    showcase(this, on, windowFrac);
  }

  /**
   * Keep the board clear of the HUD: its insets around the canvas and the
   * content box to fit (see ui/layoutWire.ts). Re-fits only on a change.
   */
  setFraming(f: Framing): void {
    applyFraming(this, f);
  }

  resize(): void {
    applyQuality(this);
    frameOrtho(this);
  }

  /**
   * Choose which side sits at the bottom of the screen. The host views as
   * "player" (default); an online guest views as "enemy" so they too look at
   * their own towers from below. Call before a match builds its entities.
   */
  setViewpoint(side: Side): void {
    setViewSide(side);
    if (this.showcase) this.setShowcase(false);
    applyEndStrings(this);
    this.camera.position.set(CAM_HOME.x, CAM_HOME.y, cameraZForView());
    this.camera.lookAt(0, 0, 0);
    this.zone.setView(side);
  }

  /**
   * The canvas's page rect. Callers that convert many points in one frame
   * read it once and pass it to arenaToClient / pick: each read after a DOM
   * style write forces a layout.
   */
  canvasRect(): CanvasRect {
    return this.renderer.domElement.getBoundingClientRect();
  }

  /** Arena point (tiles) at height `h` → page coordinates, for DOM effects. */
  arenaToClient(ax: number, ay: number, h = 0, rect: CanvasRect = this.canvasRect()): { x: number; y: number } {
    const w = toWorld(ax, ay);
    const v = new THREE.Vector3(w.x, h, w.z).project(this.camera);
    return {
      x: rect.left + ((v.x + 1) / 2) * rect.width,
      y: rect.top + ((1 - v.y) / 2) * rect.height,
    };
  }

  /** Convert a pointer position to arena tile coordinates, if on the field. */
  pick(clientX: number, clientY: number, rect: CanvasRect = this.canvasRect()): { x: number; y: number } | null {
    if (koZoomActive(this)) return null; // the frame is moving under the finger
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(ndc, this.camera);
    const hit = new THREE.Vector3();
    if (!this.raycaster.ray.intersectPlane(this.groundPlane, hit)) return null;
    const ax = hit.x + ARENA_WIDTH / 2;
    const ay = hit.z + ARENA_HEIGHT / 2;
    if (ax < 0 || ax > ARENA_WIDTH || ay < 0 || ay > ARENA_HEIGHT) return null;
    return { x: ax, y: ay };
  }

  setHover(
    pos: { x: number; y: number } | null,
    radiusTiles: number,
    spell: boolean,
    valid = true,
    cardId: CardId | null = null,
  ): void {
    if (!pos) {
      this.hoverDisc.visible = false;
      this.hoverRing.visible = false;
      return;
    }
    const w = toWorld(pos.x, pos.y);
    this.hoverDisc.visible = true;
    this.hoverRing.visible = true;
    this.hoverDisc.position.set(w.x, 0.03, w.z);
    this.hoverRing.position.set(w.x, 0.04, w.z);
    const scale = Math.max(0.35, radiusTiles / 0.6);
    this.hoverDisc.scale.setScalar(scale);
    this.hoverRing.scale.setScalar(scale);

    let tint = !valid ? 0xef4444 : spell ? 0xff8c1a : 0x4ade80;
    if (valid && spell && cardId && SPELL_TINT[cardId] !== undefined) {
      tint = SPELL_TINT[cardId]!;
    }
    (this.hoverDisc.material as THREE.MeshBasicMaterial).color.set(tint);
    (this.hoverRing.material as THREE.MeshBasicMaterial).color.set(tint);
    (this.hoverDisc.material as THREE.MeshBasicMaterial).opacity = spell
      ? valid
        ? 0.22
        : 0.32
      : valid
        ? 0.18
        : 0.3;
  }

  /** Brief white flash at a deploy point (drop feedback). */
  deployFlash(ax: number, ay: number): void {
    deployFlash(this, ax, ay);
  }

  /**
   * Translucent preview of the selected troop under the cursor.
   * Pass null to clear; the rig is rebuilt only when the card changes.
   * `dim` (a "no" spot) fades it to GHOST_DIM of its usual see-through.
   * Only troops have a ghost (hasGhost): a building or spell clears it, and
   * never reaches buildTroop, which has no rig for them and would throw.
   */
  setGhost(cardId: CardId | null, pos: { x: number; y: number } | null, dim = false): void {
    if (!cardId || !pos || !hasGhost(cardId)) {
      if (this.ghost) this.ghost.rig.group.visible = false;
      return;
    }
    if (this.ghost?.id !== cardId) {
      if (this.ghost) {
        this.scene.remove(this.ghost.rig.group);
        disposeDeep(this.ghost.rig.group);
      }
      const rig = buildGhost(cardId);
      this.scene.add(rig.group);
      const mats: { mat: THREE.Material; base: number }[] = [];
      rig.group.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        for (const mat of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
          if (mat.transparent && !mats.some((m) => m.mat === mat)) mats.push({ mat, base: mat.opacity });
        }
      });
      this.ghost = { id: cardId, rig, mats, dim: false };
    }
    if (this.ghost.dim !== dim) {
      this.ghost.dim = dim;
      for (const m of this.ghost.mats) m.mat.opacity = m.base * (dim ? GHOST_DIM : 1);
    }
    const w = toWorld(pos.x, pos.y);
    this.ghost.rig.group.visible = true;
    this.ghost.rig.group.position.set(w.x, this.ghost.rig.hover ?? 0, w.z);
  }

  /**
   * Show or hide the placement map for the selected card (pass the card it
   * plays as: the Mirror's copy). Troops and buildings show the lane map, the
   * Digger (`deployAnywhere`) its dig map, spells none.
   */
  setZoneVisible(visible: boolean, card: Card | null = null): void {
    this.zone.hold(visible ? zoneModeFor(card) : null);
  }

  /** What the placement map is showing (tests, dev tools and the staging script). */
  get zoneParts(): ZoneParts {
    return this.zone.parts;
  }

  /** Whether the placement map is up for a held card (a troop or building is selected). */
  get zoneVisible(): boolean {
    return this.zone.held !== null;
  }

  /** The pointer rests on a "no" spot: the map's outline thickens, calling the finger back inside. */
  zoneCallBack(on: boolean): void {
    this.zone.callBack(on);
  }

  /** A refused drop: the outline thickens and the region the words are about flashes. */
  zoneRefuse(reason: RefuseReason, ax: number, ay: number): void {
    this.zone.refuse(reason, ax, ay);
  }

  /** The "Drop troops here now!" label for a lane that just opened, or null. */
  laneCallout(): LaneCallout | null {
    return this.zone.callout();
  }

  /** Hide that label early (the kid just played a card). */
  dismissLaneCallout(): void {
    this.zone.dismissCallout();
  }

  /** Leaving the battle for a menu: the placement map and any reveal vanish now. */
  leaveZone(): void {
    this.zone.leave();
  }

  /** The drawn map's signed distance at an arena point, as the GPU reads it (+ = allowed). */
  zoneSample(ax: number, ay: number): number {
    return this.zone.sample(ax, ay);
  }

  /** Which side sits at the bottom of the screen. */
  get viewpoint(): Side {
    return viewSide;
  }

  /** The final-blow zoom is moving the frame (nothing may be pinned to the board). */
  get koZooming(): boolean {
    return koZoomActive(this);
  }

  /**
   * A refused drop: a red ring pulses twice at the spot for 1.2 s, so the
   * "no" lands where the finger is, not only on the hand.
   */
  badSpotPulse(ax: number, ay: number): void {
    const w = toWorld(ax, ay);
    const group = new THREE.Group();
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xff3b3b,
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
      depthWrite: false,
      fog: false,
    });
    ringMat.toneMapped = false;
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.72, 40), ringMat);
    ring.rotation.x = -Math.PI / 2;
    const discMat = new THREE.MeshBasicMaterial({ color: 0xff3b3b, transparent: true, opacity: 0.3, depthWrite: false, fog: false });
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.5, 32), discMat);
    disc.rotation.x = -Math.PI / 2;
    group.add(disc, ring);
    group.position.set(w.x, 0.08, w.z);
    group.renderOrder = 5;
    const still = reducedMotion();
    this.addEffect(group, BAD_SPOT_SECONDS, (frac) => {
      if (still) {
        // Reduced motion: one still ring that fades, no beats.
        ring.scale.setScalar(1);
        ringMat.opacity = 0.95 * frac;
        discMat.opacity = 0.3 * frac;
        return;
      }
      // Two beats over the effect's life: grow and fade, then again.
      const beat = ((1 - frac) * 2) % 1;
      ring.scale.setScalar(0.8 + beat * 1.1);
      ringMat.opacity = 0.95 * (1 - beat) * Math.min(1, frac * 4);
      discMat.opacity = 0.3 * frac;
    });
  }

  /** @internal Add a timed effect; `update` gets the remaining life fraction (1 -> 0). */
  addEffect(
    obj: THREE.Object3D,
    ttl: number,
    update: (frac: number) => void,
    delay = 0,
  ): void {
    if (delay > 0) obj.visible = false;
    this.scene.add(obj);
    this.effects.push({ obj, ttl, ttl0: ttl, delay, update });
  }

  /** An emote bubble floating above a side's king tower: its drawn picture (ui/emoteArt.ts). */
  showEmote(side: Side, art: EmoteArt): void {
    emote(this, side, art);
  }

  /**
   * A match phase begins (the last minute, overtime): the set's flourish,
   * one per edition. The Golden Age's lanterns flare and its crowd claps;
   * in Classic a gust streams the weather sideways and tugs the far lantern
   * string. With reduced motion (`still`) nothing moves.
   */
  phaseFlourish(_kind: "double" | "overtime", still: boolean): void {
    if (still || this.showcase) return;
    if (arabic) {
      this.flareT = LANTERN_FLARE_SEC;
      this.cheer = Math.max(this.cheer, CLAP_SEC);
    } else {
      this.gustT = GUST_SEC;
    }
  }

  /** A standing tower's roof (world units over its foot), for spell hits that draw over it. */
  towerRoofOf(id: number): TowerRoof | null {
    const view = this.views.get(id);
    return view ? towerRoof(view) : null;
  }

  /**
   * The moment on the field before the results card (S16, scene/celebrate.ts):
   * a cheer with team confetti, a kind shrug, or a friendly wave. Never on
   * the home diorama or with reduced motion; returns whether it plays.
   */
  fieldMoment(moment: FieldMoment): boolean {
    if (this.showcase || reducedMotion()) return false;
    startFieldMoment(this, moment);
    // The stands cheer along with a win.
    if (moment === "win") this.cheer = Math.max(this.cheer, FIELD_MOMENT_SEC);
    return true;
  }

  /** True while the moment on the field plays. */
  get fieldMomentPlaying(): boolean {
    return fieldMomentActive(this);
  }

  /** Visual reactions to gameplay events. */
  onEvent(ev: BattleEvent): void {
    fxOnEvent(this, ev);
    viewsOnEvent(this, ev);
    towersOnEvent(this, ev);
    arenaOnEvent(this, ev);
  }

  /**
   * Drive the living sky from match time: full daylight for the opening
   * minute, sunset through the middle, night by the final seconds, and a
   * lightning strike the instant overtime begins.
   */
  /** Dev/preview: pin the day phase (null = follow the match clock). */
  /** @internal */
  phaseOverride: number | null = null;
  forceDayPhase(p: number | null): void {
    this.phaseOverride = p;
  }

  setMatchPhase(time: number, overtime: boolean): void {
    if (this.showcase) return; // the home diorama keeps its golden hour
    if (this.phaseOverride !== null) {
      this.dayPhase = this.phaseOverride;
      return;
    }
    const t = Math.max(0, Math.min(1, (time - 45) / 130));
    this.dayPhase = overtime ? 1 : t * t * (3 - 2 * t);
    // The overtime lightning flickers: never with reduced motion.
    if (overtime && !this.wasOvertime && !reducedMotion()) this.lightningT = 0.55;
    this.wasOvertime = overtime;
  }

  /**
   * Create/update/remove meshes to mirror the battle state. `alpha` is the
   * fraction of a sim tick elapsed since `state` (1 = draw it as is); it is
   * passed through to the view animation, which does not interpolate yet.
   */
  sync(state: BattleState, dt: number, alpha = 1): void {
    // Asked once a frame for everything that draws (each ask may go to the browser).
    this.still = reducedMotion();
    if (state !== this.syncState) {
      // A new battle: bake both decks' troop rigs now, while the countdown runs.
      // A team game's second player (S44) brings their own deck.
      const mate = state.player.mate;
      prewarmBakes([
        ...state.player.hand.cards,
        ...state.player.hand.queue,
        ...state.enemy.hand.cards,
        ...state.enemy.hand.queue,
        ...(mate ? [...mate.hand.cards, ...mate.hand.queue] : []),
      ]);
    }
    this.syncState = state;
    // A battle that has its result takes no more steps: drawn as it stands, not swinging to and fro within its last one.
    if (state.result) alpha = 1;
    // The cast leans toward THIS frame's camera (the guest's flipped view
    // included) before any unit or tower crew is built or posed.
    setLeanCamera(this.camera);
    this.byId.clear();
    for (const e of state.entities) this.byId.set(e.id, e);
    this.setMatchPhase(state.time, state.overtime);
    syncProjectiles(this, state, alpha);
    // Render-only telegraphs read straight off the sim: falling comets and digging Diggers.
    syncComets(this, state, dt, alpha);
    syncBurrows(this, state, dt, alpha);
    // A standing lane shield (S44, Rookie battles) as its wall.
    syncLaneWalls(this, state, dt);
    // The placement map follows opened lanes (a tower falling widens where
    // you can deploy, and lights that pocket up the moment it happens).
    this.zone.sync(state, viewSide, dt, this.still);
    const seen = this.seen;
    seen.clear();
    for (const e of state.entities) {
      seen.add(e.id);
      let view = this.views.get(e.id);
      if (!view) {
        // The lowest-id living unit of a card nearby leads its pack: a
        // swarm shows one level shield, not one per member.
        const packLead =
          e.kind === "troop" &&
          !state.entities.some(
            (o) =>
              o.id < e.id &&
              o.hp > 0 &&
              o.side === e.side &&
              o.cardId === e.cardId &&
              o.kind === "troop" &&
              distance(o, e) < 4,
          );
        view =
          e.kind === "troop"
            ? buildTroopMesh(e)
            : e.kind === "building"
              ? buildBuildingMesh(e)
              : buildTowerMesh(e);
        if (e.kind === "troop" && e.cardId) {
          // Level shield on the (damage-only) HP bar. Swarm-sized
          // members past the first go without: one shield names the pack's
          // level and saves a draw per unit.
          if (packLead || !isSwarmSized(e)) {
            const lvl = (e.side === "player" ? state.player : state.enemy).levels[e.cardId] ?? 1;
            const shield = makeLevelBadge(e.side, lvl);
            shield.scale.set(0.34, 0.34, 1);
            shield.position.set(-0.6, 0, 0.05);
            view.hpGroup.add(shield);
          }
        }
        this.views.set(e.id, view);
        this.scene.add(view.root);
        spawnFlourish(this, view, e);
      }
      updateTroop(this, view, e, dt, alpha);
      if (!view.isTroop) updateTower(this, view, e, dt);
    }
    updateFieldMoment(this, dt, momentCrew);
    for (const [id, view] of this.views) {
      if (!seen.has(id)) {
        this.views.delete(id);
        beginDeath(this, view);
      }
    }
  }

  /** True between webglcontextlost and webglcontextrestored. */
  private contextLost = false;

  /**
   * Survive a lost WebGL context (a backgrounded tab, a GPU reset): cancel the
   * default so the browser may restore it, stop drawing while it is gone, and
   * on restore rebuild the arena (`arenaId` is the one in play), drop every
   * entity view and re-fit the post stack. The next sync() recreates the
   * views from the battle state, so play continues without a reload.
   */
  recoverFromContextLoss(arenaId: () => string): void {
    const canvas = this.renderer.domElement;
    canvas.addEventListener("webglcontextlost", (ev) => {
      ev.preventDefault();
      this.contextLost = true;
    });
    canvas.addEventListener("webglcontextrestored", () => {
      this.contextLost = false;
      this.setArenaLook(arenaId(), true);
      this.reset();
      markShadowsDirty(this);
      this.resize();
    });
  }

  render(dt: number): void {
    if (this.contextLost) return;
    gradeSky(this, dt);
    updateRiver(this, dt);
    updateCrowd(this, dt);
    updateBirds(this, dt);
    applyShake(this, dt);
    updateShowcase(this, dt);

    // Spell / deploy telegraph ring pulse (dashed feel via opacity + scale);
    // held still under reduced motion.
    const still = this.still;
    if (this.hoverRing.visible) {
      const base = this.hoverDisc.scale.x;
      const ringMat = this.hoverRing.material as THREE.MeshBasicMaterial;
      if (still) {
        this.hoverRing.scale.setScalar(base);
        ringMat.opacity = 0.85;
      } else {
        this.hoverPulse += dt;
        const pulse = 0.92 + Math.sin(this.hoverPulse * 9) * 0.08;
        this.hoverRing.scale.setScalar(base * pulse);
        ringMat.opacity = 0.55 + Math.sin(this.hoverPulse * 11) * 0.3;
      }
    }

    this.zone.render(this.dayPhase, this.renderer.getPixelRatio(), still);
    updateEffects(this, dt);
    this.fx.update(dt);

    this.dying = this.dying.filter((d) => {
      d.t += dt;
      const f = Math.min(1, d.t / d.duration);
      if (f >= 1) {
        this.scene.remove(d.view.root);
        disposeDeep(d.view.root);
        return false;
      }
      if (d.view.isTroop) updateTroopDeath(d, f, dt);
      else updateTowerDeath(d, f);
      for (const mat of d.fadeMats) mat.opacity = 1 - f;
      return true;
    });

    this.updateSee(dt);
    this.composer.render();
    this.hpClockMs += Math.max(0, dt) * 1000;
    this.placeHpNumbers();
    sampleQuality(this);
  }

  /**
   * Windows for your troops standing behind your own towers: only YOUR
   * standing towers and YOUR troops are passed (viewSide, so the online
   * guest's own side too); the opponent's never are.
   */
  private updateSee(dt: number): void {
    // The troops are left out on the home diorama or when switched off, so every window shuts.
    const c = this.renderer.domElement;
    seeFrame(this.see, this.views, this.byId, viewSide, this.seeThrough.on && !this.showcase, this.camera, c.clientWidth || 1, c.clientHeight || 1, dt, this.still);
  }

  /** Show the towers' health numbers (a battle) or not (menus, the home diorama). */
  setHpNumbers(on: boolean): void {
    this.hpNumbersOn = on;
    this.hpObstaclesAt = -Infinity;
    if (!on) this.hpLayer.clear();
  }

  /** What the health numbers keep clear of: boxes in CSS px over the canvas (the HUD's chips). */
  setHpObstacles(source: (() => PxBox[]) | null): void {
    this.hpObstacleSource = source;
    this.hpObstaclesAt = -Infinity;
  }

  /**
   * Every standing tower's health bar on screen, in page px (the phase
   * chip keeps clear of them: render3d/chipFit.ts). Empty outside a battle.
   */
  hpBarBoxes(): PxBox[] {
    if (!this.hpNumbersOn || this.showcase) return [];
    const c = this.renderer.domElement;
    const r = c.getBoundingClientRect();
    return towerBarBoxes(this.views.values(), restingCamera(this), c.clientWidth, c.clientHeight).map((b) => ({
      x0: b.x0 + r.left,
      x1: b.x1 + r.left,
      y0: b.y0 + r.top,
      y1: b.y1 + r.top,
    }));
  }

  /** Move each health number to its bar as this frame drew it (but for a shake: restingCamera). */
  private placeHpNumbers(): void {
    if (!this.hpNumbersOn || this.showcase) {
      this.hpLayer.clear();
      return;
    }
    const now = performance.now();
    if (this.hpObstacleSource && now - this.hpObstaclesAt > HP_OBSTACLE_MS) {
      this.hpObstaclesAt = now;
      this.hpObstacles = this.hpObstacleSource();
    }
    const c = this.renderer.domElement;
    this.hpLayer.update(
      towerHpSpots(this.views.values(), restingCamera(this), c.clientWidth, c.clientHeight, this.hpSpots),
      this.hpObstacles,
      getPrefs().textScale,
      this.hpClockMs,
    );
    this.hpLayer.thin(this.underPlates, troopBoxes(this.views.values(), restingCamera(this), c.clientWidth, c.clientHeight, this.underPlates));
  }

  /**
   * Build the standing crown towers again on the next sync (the wardrobe
   * changed your looks while the Home arena shows them). Menus only: a
   * battle builds its towers once, with the looks set at its start.
   */
  refreshTowerLooks(): void {
    for (const [id, view] of this.views) {
      if (!isTowerView(view)) continue;
      this.scene.remove(view.root);
      disposeDeep(view.root);
      this.views.delete(id);
    }
    markShadowsDirty(this);
  }

  /** Remove every entity mesh (used on battle restart). */
  reset(): void {
    startMetal(); // what is built from here on may shine: never decided in the middle of a fight
    this.hitStop.reset();
    stopFieldMoment(this);
    this.flareT = 0;
    this.gustT = 0;
    this.hpLayer.clear();
    for (const view of this.views.values()) {
      this.scene.remove(view.root);
      disposeDeep(view.root);
    }
    this.views.clear();
    for (const f of this.effects) {
      this.scene.remove(f.obj);
      disposeDeep(f.obj);
    }
    this.effects = [];
    this.fx.reset();
    resetComets(this);
    resetBurrows(this);
    resetLaneWalls(this);
    for (const d of this.dying) {
      this.scene.remove(d.view.root);
      disposeDeep(d.view.root);
    }
    this.dying = [];
    if (this.ghost) {
      this.scene.remove(this.ghost.rig.group);
      disposeDeep(this.ghost.rig.group);
      this.ghost = null;
    }
    for (const pile of this.rubble) {
      this.scene.remove(pile);
      disposeDeep(pile);
    }
    this.rubble = [];
    for (const view of this.projViews.values()) {
      this.scene.remove(view);
      disposeDeep(view);
    }
    this.projViews.clear();
    this.shakeCtl.update(999, 1); // drain trauma to rest
    this.camera.position.set(CAM_HOME.x, CAM_HOME.y, cameraZForView());
    this.camera.lookAt(0, 0, 0);
    this.zone.reset(); // the next sync seeds quietly: no reveal for lanes already open
  }

  /** Release renderer-owned resources when the battle view is permanently removed. */
  dispose(): void {
    window.removeEventListener("resize", this.onResize);
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.reset();
    this.scene.remove(this.zone.mesh);
    this.zone.dispose();
    disposeDeep(this.scene);
    this.scene.clear();
    this.bloom.dispose();
    this.finalPass.dispose();
    this.composer.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
    this.hpLayer.dispose();
  }
}
