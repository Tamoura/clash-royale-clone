/**
 * The arena stage: the painted playfield, edging, stands and crowd,
 * scenery, the living river band with its bridges, the stadium backdrop,
 * night light pools, ambient weather, and Arabic ornaments (domes,
 * finials, lanterns, arch gateways) shared with the towers. Everything
 * static is batched.
 */
import * as THREE from "three";
import { ARENA_HEIGHT, ARENA_WIDTH, BRIDGE_XS, RIVER_Y, towerSpots } from "../../../game/arena";
import type { BattleEvent } from "../../../game/battle";
import { toon } from "../../characters3d";
import { batchStatic } from "../../staticBatch";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { THEME } from "../../theme";
import type { QualityLevel } from "../../quality";
import { stagePalette } from "../../arenaLooks";
import type { Battle3D } from "../../scene3d";
import { LOOK, arabic, toWorld, unlitGlow, viewSide } from "../common";
import type { Side } from "../../../game/arena";
import { FESTIVE_DUSK, skyHorizon } from "../sky";
import { buildAmbient, disposeAmbient, updateAmbient, type Ambient } from "./ambient";
import { GUST_DRIFT, GUST_SEC, GUST_SWAY, flourishEnvelope } from "./flourish";
import { buildBackdrop, type Backdrop } from "./backdrop";
import { buildClassicBridges } from "./bridges";
import { BREEZE, buildTufts } from "./tufts";
import { makeCrowd, orientSeats, poseCrowd, type Crowd, type CrowdSeat, type SeatHome } from "./crowd";
import { bandGlow, driftClouds, groundLight } from "./fieldLight";
import { groundTexture, hashString } from "./groundPaint";
import { buildLife, updateLife, type Life } from "./life";
import { LightPools, poolRadius, type LightSpot } from "./lightPools";
import { Beams } from "./beams";
import { LAMP_UNIFORMS, WAKE_SEC, eveningAt, exportedLights, harvestLamps, lampsFrom, near } from "./lamplight";
import { buildRiver, type RiverHandle } from "./river";
import { buildClassicScenery, orientSurround } from "./scenery";
import { buildGoldenSurround } from "./golden";
import { buildLandmark } from "./landmarks";
import { warmShaders } from "../post";
import { emblemTones, floorColor } from "./classicLandmarks";
import { floorPrint } from "./floorPrint";
import { applyFestoons, orientFestoons } from "./festoons";
import { FIREBALL_FALL } from "../../spellTiming";
import { Sculpt, sculptMaterial, tone } from "../views/towerCraft";

/** Everything the arena art keeps per Battle3D between frames. */
interface ArenaArt {
  backdrop: Backdrop;
  river: RiverHandle;
  /** Every lamp's pool, halo and beam (lightArena, once the set is finished). */
  pools: LightPools | null;
  beams: Beams | null;
  ambient: Ambient | null;
  /** Pennants, butterflies and the passing flock (life.ts). */
  life: Life;
  /**
   * The court's surround (stands, pavilions or galleries, the forest or the
   * town, the neon cage): built in the host's view, it turns with the view
   * like the backdrop (scenery.ts orientSurround).
   */
  surround: THREE.Group;
  /** Every crowd seat's host-view place and facing (they turn with their stands). */
  homeSeats: SeatHome[];
  /** Crowd seats 0..kitSeats-1 belong to the backdrop stand. */
  kitSeats: number;
  /** The quality level the set was last dressed for. */
  level: QualityLevel | null;
  /** The instanced chibi crowd (null when there are no seats). */
  crowd: Crowd | null;
  /** Side strips (forest, outer ring) and where their inner edge sits. */
  sides: Array<{ obj: THREE.Object3D; innerX: number; allowed: boolean }>;
  /** Seconds of tower-hit wave left, and the clock it runs on. */
  wave: number;
  waveT: number;
  /** Whose fans jump for the crown that fell (null: everyone cheers), and seconds left of a gasp at a big spell. */
  fans: Side | null;
  gasp: number;
  /** The crowd stands at its rest pose (nothing to update while still). */
  posedStill?: boolean;
}
const ART = new WeakMap<Battle3D, ArenaArt>();

/** The long-side stands (terraces, galleries) start about this far out; in portrait they sit off-frame. */
const STAND_X = 11.25;
/** The stands' field-side face: past this the crowd is off-screen. */
const STAND_INNER_X = STAND_X - 0.8;

// Instanced-pose scratch (no per-frame allocation).
const SKY_TINT = new THREE.Color();

/**
 * A brass ball-and-spear finial: the top of every dome in the Golden Age,
 * on the towers and on the bridges alike (owner rule: no crescent is drawn
 * anywhere, and no religious sign is broken in play). It reaches exactly as
 * high as the crescent finial it replaced (1.75 s), so plates and framing
 * keep their measure, and costs fewer triangles (a ball, a bead and an
 * eight-sided spear: 132, against 200 for the old ball and crescent).
 */
export function brassFinial(s: number): THREE.Group {
  const g = new THREE.Group();
  g.name = "brass-finial";
  const ball = new THREE.Mesh(new THREE.SphereGeometry(s * 0.3, 8, 6), toon(THEME.gold));
  ball.castShadow = true;
  g.add(ball);
  const bead = new THREE.Mesh(new THREE.SphereGeometry(s * 0.14, 6, 4), toon(THEME.goldLight));
  bead.position.y = s * 0.38;
  g.add(bead);
  const spear = new THREE.Mesh(new THREE.ConeGeometry(s * 0.15, s * 1.25, 8), toon(THEME.goldLight));
  spear.position.y = s * 0.5 + s * 0.625;
  spear.castShadow = true;
  g.add(spear);
  return g;
}

/** Makes a finial `s` tall-units in size (brassFinial). */
export type FinialMaker = (s: number) => THREE.Group;

/**
 * An onion dome on a stone drum, crowned with a finial (the brass spear by
 * default: the bridge posts and the towers). Children: drum, bulb, tip,
 * finial group.
 */
export function onionDome(r: number, color: number, finial: FinialMaker = brassFinial): THREE.Group {
  const g = new THREE.Group();
  const drum = new THREE.Mesh(
    new THREE.CylinderGeometry(r * 0.92, r * 1.02, r * 0.5, 12),
    toon(THEME.sand),
  );
  drum.position.y = r * 0.25;
  drum.castShadow = true;
  g.add(drum);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), toon(color));
  bulb.scale.set(1, 1.3, 1);
  bulb.position.y = r * 0.5 + r * 0.72;
  bulb.castShadow = true;
  g.add(bulb);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(r * 0.34, r * 0.7, 12), toon(color));
  tip.position.y = r * 0.5 + r * 1.6;
  g.add(tip);
  const fin = finial(r * 0.9);
  fin.position.y = r * 0.5 + r * 1.95;
  g.add(fin);
  return g;
}

/** The dome on a Golden Age tower (side towers and the king's): a brass top. */
export function towerDome(r: number, color: number): THREE.Group {
  return onionDome(r, color, brassFinial);
}

/**
 * An ornate fanoos lantern: gold cage around a warm glow, capped + ringed.
 * `lite`: the same lantern with fewer segments (about 190 triangles instead
 * of 340), for the many small ones of Ramadan's strings (festoons.ts);
 * `glass`: its glowing body's material (the bridges' warm amber by default).
 */
export function makeLantern(s = 1, lite = false, glass: THREE.Material = unlitGlow(0xffb347)): THREE.Group {
  const g = new THREE.Group();
  const glow = new THREE.Mesh(new THREE.CylinderGeometry(0.11 * s, 0.09 * s, 0.3 * s, lite ? 6 : 8), glass);
  glow.position.y = 0.2 * s;
  g.add(glow);
  for (const [ry, rr] of [[0.35, 0.12], [0.05, 0.1]] as const) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(rr * s, 0.02 * s, lite ? 4 : 6, lite ? 8 : 10), toon(THEME.gold));
    ring.rotation.x = Math.PI / 2;
    ring.position.y = ry * s;
    g.add(ring);
  }
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.1 * s, 0.16 * s, 6), toon(THEME.gold));
  cap.position.y = 0.44 * s;
  g.add(cap);
  const drop = new THREE.Mesh(new THREE.SphereGeometry(0.04 * s, lite ? 5 : 6, lite ? 4 : 5), toon(THEME.gold));
  drop.position.y = -0.02 * s;
  g.add(drop);
  return g;
}

/** Golden Age bridge deck: pale laid sandstone, and the darker brass of its lip. */
export const BRIDGE_SANDSTONE = 0xc4b08e;
export const BRIDGE_BRASS = 0xa8843e;

/** A horseshoe-arch gateway straddling a bridge, a brass top and a hanging lantern. */
export function archGateway(glass?: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const span = 1.0;
  const pierH = 1.1;
  const pierR = 0.16;
  for (const sx of [-1, 1]) {
    const pier = new THREE.Mesh(
      new THREE.CylinderGeometry(pierR, pierR * 1.1, pierH, 10),
      toon(THEME.sand),
    );
    pier.position.set(sx * span, pierH / 2, 0);
    pier.castShadow = true;
    g.add(pier);
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(pierR * 1.3, pierR * 1.45, 0.12, 10),
      toon(THEME.gold),
    );
    base.position.set(sx * span, 0.06, 0);
    g.add(base);
  }
  // Semicircular arch (half-torus in the x-y plane) bridging the piers.
  const arch = new THREE.Mesh(new THREE.TorusGeometry(span, pierR, 8, 20, Math.PI), toon(THEME.sand));
  arch.position.y = pierH;
  arch.castShadow = true;
  g.add(arch);
  const trim = new THREE.Mesh(
    new THREE.TorusGeometry(span + pierR * 0.55, pierR * 0.28, 6, 20, Math.PI),
    toon(THEME.gold),
  );
  trim.position.y = pierH;
  g.add(trim);
  const fin = brassFinial(0.42);
  fin.position.set(0, pierH + span + 0.04, 0);
  g.add(fin);
  // Lantern on a short chain hung from the keystone.
  const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.34, 4), toon(THEME.gold));
  chain.position.set(0, pierH + span - 0.32, 0);
  g.add(chain);
  const lantern = makeLantern(1.0, false, glass);
  lantern.position.set(0, pierH + span - 0.7, 0);
  g.add(lantern);
  return g;
}

/** Hand the crowd to the scene (2 draws) and keep its posing state. */
function installCrowd(b: Battle3D, seats: CrowdSeat[]): Crowd | null {
  const crowd = makeCrowd(seats, stagePalette(LOOK).crowdTeamShare);
  if (!crowd) return null;
  b.crowd = { bodies: crowd.bodies, heads: crowd.heads, seats: seats.map((s) => new THREE.Vector2(s.x, s.z)) };
  b.arenaGroup.add(crowd.bodies, crowd.heads);
  return crowd;
}

type Seat = CrowdSeat;

/**
 * The lantern strings (looks with `lanterns`): their posts stand between the
 * kerb and the stands, just outside the court's long sides.
 */
export const LANTERN_X = ARENA_WIDTH / 2 + 1.3;
/** The end festoon's posts and swag tops: low, along the front rail of the far stands (under their crowd). */
export const END_STRING_Y = 1.7;
/** Swags across an end (a lantern hangs between each pair). */
export const END_SWAGS = 8;
/** How far each swag dips under its ends (world units). */
export const END_SAG = 0.42;
/** The festoon rope's radius: about 2 px on a laptop, a rope rather than a hairline. */
const ROPE_R = 0.035;
/** The side lantern posts' height. */
export const SIDE_POST_H = 2.5;
/** The side lantern posts down each long side, by z (both sides alike). */
export const SIDE_POSTS: readonly number[] = Array.from({ length: 8 }, (_, i) => -14 + i * 4);

/** A rope through `pts` that dips `sag` between each pair (a parabola per swag). */
export class FestoonCurve extends THREE.Curve<THREE.Vector3> {
  constructor(private readonly pts: readonly THREE.Vector3[], private readonly sag: number) {
    super();
  }
  override getPoint(t: number, out = new THREE.Vector3()): THREE.Vector3 {
    const n = this.pts.length - 1;
    const f = Math.min(n, Math.max(0, t * n));
    const i = Math.min(n - 1, Math.floor(f));
    const u = f - i;
    out.lerpVectors(this.pts[i], this.pts[i + 1], u);
    out.y -= this.sag * 4 * u * (1 - u);
    return out;
  }
}

/**
 * Set dressing around the court: the apron, the surround into `surround`
 * (scenery.ts for Classic, golden.ts for the Golden Age: stands, crowd
 * seats, pavilions or souk awnings, the forest or the town), lantern strings
 * and the bridge torches or lanterns. Returns the crowd seats and appends
 * every light to `lights`. (The far band and the near band belong to the
 * backdrop.)
 */
export function decorate(b: Battle3D, lights: LightSpot[], surround: THREE.Object3D): Seat[] {
  // Outer apron framing the arena.
  const apron = new THREE.Mesh(new THREE.BoxGeometry(ARENA_WIDTH + 46, 0.36, ARENA_HEIGHT + 10), groundLight(toon(LOOK.apron), 0.2, bandGlow(LOOK)));
  apron.position.y = -0.24;
  apron.receiveShadow = true;
  apron.userData.noBatch = true; // its own ground material (fieldLight.ts)
  b.arenaGroup.add(apron);

  const seats: Seat[] = arabic ? buildGoldenSurround(surround, LOOK, (c) => b.glow(c)) : buildClassicScenery(surround, LOOK);

  // Strings of glowing lanterns flanking the field (look-dependent).
  // Unlit glow material, so the bloom pass makes them softly radiate;
  // the living sky dims them by day and ignites them at night.
  if (LOOK.lanterns) {
    const lanternColors = LOOK.lanterns;
    const lanternMat = (color: number): THREE.MeshBasicMaterial => b.glow(color);
    const stringLantern = (x: number, y: number, z: number, i: number): void => {
      const body = new THREE.Mesh(
        new THREE.SphereGeometry(0.3, 10, 8),
        lanternMat(lanternColors[i % lanternColors.length]),
      );
      body.scale.set(1, 1.25, 1);
      body.position.set(x, y - 0.4, z);
      b.arenaGroup.add(body);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.1, 8), toon(LOOK.fencePost));
      cap.position.set(x, y - 0.02, z);
      b.arenaGroup.add(cap);
    };
    const wood = toon(LOOK.fencePost);
    // A slim wooden post with a round cap: the strings hang from these.
    const post = (x: number, h: number, z: number): void => {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, h, 6), wood);
      pole.position.set(x, h / 2 - 0.05, z);
      b.arenaGroup.add(pole);
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), toon(THEME.gold));
      knob.position.set(x, h, z);
      b.arenaGroup.add(knob);
    };
    // A rope through `pts` that swags `sag` between each pair (a lantern
    // hangs at every inner point): a festoon, not a taut wire.
    const ropeMat = new THREE.MeshBasicMaterial({ color: LOOK.fencePost, fog: false });
    const rope = (pts: THREE.Vector3[], sag: number): void => {
      const curve = new FestoonCurve(pts, sag);
      const r = new THREE.Mesh(new THREE.TubeGeometry(curve, (pts.length - 1) * 8, ROPE_R, 4, false), ropeMat);
      b.arenaGroup.add(r);
    };
    // A festoon across each end, between two posts just outside the court's
    // corners, low along the front of the far stands (under their crowd), a
    // lantern at every swag. Each end's string lives in its own group so the
    // one on the camera's side can hide: seen from above it would cross our
    // own king tower.
    for (const sz of [-1, 1]) {
      const dz = ARENA_HEIGHT / 2;
      const holder = b.arenaGroup;
      const endGroup = new THREE.Group();
      endGroup.userData.batchRoot = true; // toggled as a unit per viewpoint
      b.arenaGroup = endGroup;
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= END_SWAGS; i++) pts.push(new THREE.Vector3(-LANTERN_X + (2 * LANTERN_X * i) / END_SWAGS, END_STRING_Y, sz * dz));
      for (const sx of [-1, 1]) post(sx * LANTERN_X, END_STRING_Y + 0.1, sz * dz);
      rope(pts, END_SAG);
      for (let i = 1; i < END_SWAGS; i++) {
        const ci = i + (sz > 0 ? 1 : 0);
        stringLantern(pts[i].x, END_STRING_Y, sz * dz, ci);
        lights.push({
          x: pts[i].x, y: END_STRING_Y - 0.4, z: sz * dz, color: lanternColors[ci % lanternColors.length],
          radius: 1.7, end: sz > 0 ? "player" : "enemy",
        });
      }
      b.arenaGroup = holder;
      holder.add(endGroup);
      if (sz > 0) b.endStringPlayer = endGroup;
      else b.endStringEnemy = endGroup;
    }
    applyEndStrings(b);
    // Down the long sides (wider screens): a lantern on a post with a short
    // arm toward the court, between the kerb and the stands, so the lights
    // frame the court; no rope runs through the crowd.
    for (const sx of [-1, 1]) {
      for (let i = 0; i < SIDE_POSTS.length; i++) {
        const z = SIDE_POSTS[i];
        const ci = i + (sx > 0 ? 1 : 0);
        const x = sx * LANTERN_X;
        post(x, SIDE_POST_H, z);
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.05, 0.05), wood);
        arm.position.set(x - sx * 0.19, SIDE_POST_H - 0.16, z);
        b.arenaGroup.add(arm);
        stringLantern(x - sx * 0.36, SIDE_POST_H - 0.14, z, ci);
        lights.push({ x: x - sx * 0.36, y: SIDE_POST_H - 0.6, z, color: lanternColors[ci % lanternColors.length], radius: 1.6 });
      }
    }
  }

  // Lanterns (arabic) or torches (normal) flanking each bridge approach.
  const amber = arabic ? b.glow(0xffb347) : undefined;
  for (const bx of BRIDGE_XS) {
    const w = toWorld(bx, RIVER_Y);
    for (const sz of [-1, 1]) {
      if (arabic) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 1.1, 6), toon(THEME.stone));
        pole.position.set(w.x + 1.45, 0.55, sz * 2.2);
        pole.castShadow = true;
        b.arenaGroup.add(pole);
        const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.28, 4), toon(THEME.gold));
        arm.rotation.z = Math.PI / 2;
        arm.position.set(w.x + 1.32, 1.08, sz * 2.2);
        b.arenaGroup.add(arm);
        const lantern = makeLantern(0.95, false, amber);
        lantern.position.set(w.x + 1.2, 0.92, sz * 2.2);
        b.arenaGroup.add(lantern);
        lights.push({ x: w.x + 1.2, y: 1.12, z: sz * 2.2, color: 0xffb347, radius: 1.9 });
      } else {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 1.1, 6), toon(LOOK.fencePost));
        pole.position.set(w.x + 1.45, 0.55, sz * 2.2);
        pole.castShadow = true;
        b.arenaGroup.add(pole);
        const flame = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), b.glow(LOOK.torch));
        flame.position.set(w.x + 1.45, 1.2, sz * 2.2);
        b.arenaGroup.add(flame);
        lights.push({ x: w.x + 1.45, y: 1.2, z: sz * 2.2, color: LOOK.torch, radius: 2.0 });
      }
    }
  }

  return seats;
}

/** The floor medallion's colour: the look's emblem gold at this share over the floor plaster. */
export const EMBLEM_CONTRAST = 0.25;
/** The medallion's size against the old 2.5-unit inlay (its rim is 2.5 x this). */
export const EMBLEM_SCALE = 0.62;
/** Round beads in the medallion's ring (owner rule: no star of any number of points, so every piece is round). */
export const MEDALLION_BEADS = 10;
/** Sides of each round piece: the rim and inner ring, the heart, a bead (at this size each reads as a circle). */
const RING_SIDES = 18;
const HEART_SIDES = 12;
const BEAD_SIDES = 6;

/** A closed outline through `pts` ([radius, angle] pairs, in order). */
function polar(pts: readonly (readonly [number, number])[], into: THREE.Shape | THREE.Path): void {
  pts.forEach(([r, a], i) => {
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) into.moveTo(x, y);
    else into.lineTo(x, y);
  });
  into.closePath();
}

/** A round disc of radius `r` at (cx, cy) with `sides` corners (counter-clockwise). */
function roundDisc(r: number, sides: number, cx = 0, cy = 0): THREE.Shape {
  const s = new THREE.Shape();
  for (let i = 0; i < sides; i++) {
    const a = Math.PI / 2 + (i / sides) * Math.PI * 2;
    if (i === 0) s.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    else s.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
  }
  s.closePath();
  return s;
}

/** An even round band from radius `r0` to `r1`. */
function roundBand(r0: number, r1: number, sides: number): THREE.Shape {
  const step = (Math.PI * 2) / sides;
  const band = new THREE.Shape();
  polar(Array.from({ length: sides }, (_, i) => [r1, Math.PI / 2 + i * step] as const), band);
  const hole = new THREE.Path();
  polar(Array.from({ length: sides }, (_, i) => [r0, Math.PI / 2 - i * step] as const), hole);
  band.holes.push(hole);
  return band;
}

/**
 * The floor medallion's outlines in the floor plane (shape units are world
 * units; +y runs down the board's long axis once laid flat): a round gold
 * heart, an inner ring, a ring of ten round beads and an even round rim,
 * every piece a circle (owner rule: no star of any number of points; it was
 * a ten-point star with kite petals). About 110 triangles, near the
 * crescent's 95. Outer contours run counter-clockwise, holes clockwise.
 * Several shapes, so one ShapeGeometry (one mesh, one draw) holds them all.
 */
export function rosetteShapes(): THREE.Shape[] {
  const k = (2.5 * EMBLEM_SCALE) / 1.55; // the radii below are for a 1.55 rim
  const shapes: THREE.Shape[] = [roundDisc(0.34 * k, HEART_SIDES), roundBand(0.58 * k, 0.7 * k, RING_SIDES)];
  // The beads sit evenly round the ring, one on the board's long axis, so
  // the guest's view shows the same medallion.
  for (let i = 0; i < MEDALLION_BEADS; i++) {
    const a = Math.PI / 2 + (i / MEDALLION_BEADS) * Math.PI * 2;
    shapes.push(roundDisc(0.15 * k, BEAD_SIDES, Math.cos(a) * 1.04 * k, Math.sin(a) * 1.04 * k));
  }
  shapes.push(roundBand(1.41 * k, 1.55 * k, RING_SIDES));
  return shapes;
}

/**
 * A flat round medallion inlaid in the Golden Age floor, where the crescent
 * used to be: troops walk here, so the floor carries ornament, not a
 * religious symbol (the towers' domes carry brass tops for the same reason),
 * and no star either. Small and at a quarter of the emblem's contrast (art
 * bible section 3), a hint in the paving that never competes with the units.
 * One flat toon mesh, so it merges into the static batch like before.
 */
export function makeRosetteEmblem(z: number): THREE.Group {
  const g = new THREE.Group();
  const floor = new THREE.Color(LOOK.islamic?.plaster ?? "#efe7cf");
  const inlay = floor.lerp(new THREE.Color(LOOK.islamic?.emblem ?? 0xe8b948), EMBLEM_CONTRAST);
  const rosette = new THREE.Mesh(new THREE.ShapeGeometry(rosetteShapes()), toon(inlay.getHex()));
  rosette.rotation.x = -Math.PI / 2;
  rosette.position.set(0, 0.03, z);
  rosette.receiveShadow = true;
  g.add(rosette);
  return g;
}

/** A lumpy mound edging the field (snow drift / sand dune by theme). */
export function makeSnowDrift(x: number, z: number, scale: number): THREE.Mesh {
  const drift = new THREE.Mesh(
    new THREE.SphereGeometry(1, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2),
    toon(LOOK.drift),
  );
  drift.scale.set(scale, scale * 0.45, scale);
  drift.position.set(x, -0.05, z);
  drift.castShadow = true;
  drift.receiveShadow = true;
  return drift;
}

export function buildArena(b: Battle3D): void {
  b.arenaGroup.userData.lights = undefined; // the last set's exported lights went with it
  const prev = ART.get(b);
  if (prev) {
    // Points and instance buffers are not freed by disposeDeep.
    if (prev.ambient) disposeAmbient(prev.ambient);
    prev.pools?.dispose();
    for (const m of [prev.life.pennants, prev.life.butterflies, prev.life.birds]) m?.dispose();
  }
  // The painted playfield slab: a cached floor paint on its top face.
  const maxAniso = (b as unknown as { maxAniso?: number }).maxAniso ?? 4;
  const aniso = Math.min(maxAniso, b.renderer.capabilities.getMaxAnisotropy?.() ?? maxAniso);
  const fieldMat = groundLight(new THREE.MeshToonMaterial({ map: groundTexture(LOOK, arabic, aniso) }), 0, bandGlow(LOOK));
  const field = fieldSlab(fieldMat, toon(LOOK.fieldSide));
  field.position.set(0, -0.2, 0);
  field.receiveShadow = true;
  b.arenaGroup.add(field);

  // Edging around the playfield, post at each corner.
  // The surround: everything dressed in the host's view with team colours by
  // half (red far, blue near) or faces toward his camera; it turns as a unit
  // for the online guest (applyEndStrings).
  const surround = new THREE.Group();
  surround.name = "surround";
  surround.userData.batchRoot = true;
  b.arenaGroup.add(surround);

  const hw = ARENA_WIDTH / 2 + 0.45;
  const hd = ARENA_HEIGHT / 2 + 0.15;
  const stone = LOOK.edging;
  for (const side of arabic ? [-1, 1] : []) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.34, ARENA_HEIGHT + 0.9), toon(stone));
    rail.position.set(side * hw, 0.05, 0);
    rail.castShadow = true;
    rail.receiveShadow = true;
    b.arenaGroup.add(rail);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(ARENA_WIDTH + 1.4, 0.34, 0.5), toon(stone));
    cap.position.set(0, 0.05, side * hd);
    cap.castShadow = true;
    cap.receiveShadow = true;
    b.arenaGroup.add(cap);
  }
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const post = new THREE.Mesh(
        new THREE.BoxGeometry(0.7, 0.7, 0.7),
        toon(LOOK.cornerPost),
      );
      post.position.set(sx * hw, 0.18, sz * hd);
      post.castShadow = true;
      if (arabic) b.arenaGroup.add(post);
      if (LOOK.neon) {
        // Neon cap on each corner post, picked up by the bloom pass.
        const neon = new THREE.Mesh(
          new THREE.BoxGeometry(0.74, 0.08, 0.74),
          b.glow(sz < 0 ? LOOK.neon.enemy : LOOK.neon.player),
        );
        neon.position.set(sx * hw, 0.56, sz * hd);
        surround.add(neon);
      }
    }
  }
  if (LOOK.neon) {
    // Thin neon strips along the end caps complete the cage glow.
    for (const sz of [-1, 1]) {
      const strip = new THREE.Mesh(
        new THREE.BoxGeometry(ARENA_WIDTH + 1.4, 0.05, 0.1),
        b.glow(sz < 0 ? LOOK.neon.enemy : LOOK.neon.player),
      );
      strip.position.set(0, 0.24, sz * hd);
      surround.add(strip);
    }
  }
  const tufts = buildTufts(LOOK);
  if (tufts) b.arenaGroup.add(tufts);
  const lights: LightSpot[] = [];
  const seats = decorate(b, lights, surround);
  placeLandmark(b, surround, lights);

  // The stadium backdrop behind the enemy king, with its own crowd stand
  // (seated first, so cheering can skip the off-screen side stands).
  const backdrop = buildBackdrop(LOOK, (c) => b.glow(c));
  b.arenaGroup.add(backdrop.group);
  const kitSeats: CrowdSeat[] = backdrop.seats.map((st) => ({ x: st.x, z: st.z, y: st.y, face: 0, side: "enemy" }));
  const crowd = installCrowd(b, [...kitSeats, ...seats]);
  for (const l of backdrop.lights) lights.push({ ...l, backdrop: true });

  // The Islamic lane strips are baked into the floor paint now.
  const river = finishArena(b);
  const life = buildLife(LOOK, b);
  surround.add(life.group);
  for (const m of [life.butterflies, life.birds]) if (m) b.arenaGroup.add(m);

  ART.set(b, {
    backdrop,
    river,
    pools: null,
    beams: null,
    ambient: null,
    life,
    surround,
    homeSeats: [...kitSeats, ...seats].map((st) => ({ x: st.x, z: st.z, face: st.face })),
    kitSeats: kitSeats.length,
    level: null,
    crowd,
    sides: [],
    wave: 0,
    waveT: 0,
    fans: null,
    gasp: 0,
  });
  applyArenaQuality(b, b.quality.level);
  // Ramadan's extra lantern strings (S50), when they are up: their own batch.
  applyFestoons(b);
  applyEndStrings(b);
  // Hundreds of static props -> a handful of draws: every lit toon prop
  // merges into one vertex-coloured mesh per shadow setting (the colour moves
  // to the vertices), so the per-frame shadow pass draws a few casters, not
  // dozens. The dimmable glow materials (the living sky retints them) stay
  // out of it and merge per colour in the second pass.
  const notToon = (o: THREE.Object3D): boolean =>
    o.userData.noBatch === true ||
    ((o as THREE.Mesh).isMesh === true && !((o as THREE.Mesh).material as THREE.Material & { isMeshToonMaterial?: boolean }).isMeshToonMaterial);
  if (arabic) shareGoldenShadows(b.arenaGroup);
  batchStatic(b.arenaGroup, notToon, { tint: true });
  batchGlow(b.arenaGroup, b.glowMats);
  batchStatic(b.arenaGroup, (o) => o.userData.noBatch === true);
  lightArena(b, lights);
  // Warm the new arena's shaders now (during the versus splash), not on the first frame.
  warmShaders(b);
}

/**
 * Light the finished set (round 13): the lamps the builders named (`named`),
 * those the set exports as data (userData.lights, lamplight.ts), and every
 * other thing that glows, found in the glow meshes themselves. Each gets its
 * moment in the evening, its pool and halo (lightPools.ts) and its beam
 * (beams.ts); the fireflies gather round them.
 */
function lightArena(b: Battle3D, named: LightSpot[]): void {
  const art = ART.get(b);
  if (!art) return;
  const exported = exportedLights(b.arenaGroup).filter((l) => !named.some((n) => near(n, l)));
  for (const l of exported) named.push({ ...l, radius: poolRadius(l.kind, l.y, l.size) });
  const glow = new Set<THREE.Material>(b.glowMats.map((g) => g.mat));
  const found = harvestLamps(b.arenaGroup, glow, { player: b.endStringPlayer, enemy: b.endStringEnemy }, named)
    // Tube light over the crossings glows by itself: no halo over the fight.
    .filter((l) => l.kind !== "strip" || Math.abs(l.x) > ARENA_WIDTH / 2 || Math.abs(l.z) > ARENA_HEIGHT / 2 - 1);
  const spots = [...named, ...found.map((l) => ({ ...l, radius: poolRadius(l.kind, l.y, l.size) }))];
  art.pools = new LightPools(spots, LOOK.nightPools);
  art.beams = new Beams(LOOK, spots);
  b.arenaGroup.add(art.pools.group, art.beams.mesh);
  art.ambient = buildAmbient(LOOK, hashString(`ambient:${LOOK.id}`), spots);
  if (art.ambient) b.arenaGroup.add(art.ambient.points);
  orientLights(b, art);
  dressLights(art);
}

/** The lamps' light follows the view: the set's lamps turn with it, a hidden string's go out. */
function orientLights(b: Battle3D, art: ArenaArt): void {
  const ends = { player: !b.endStringPlayer || b.endStringPlayer.visible, enemy: !b.endStringEnemy || b.endStringEnemy.visible };
  art.pools?.orient(viewSide, ends);
  art.beams?.orient(viewSide, ends);
}

/** ...and the quality level: no light from an outer ring that is not drawn, no beams where the level has none. */
function dressLights(art: ArenaArt): void {
  if (!art.level) return;
  const outer = art.level.dressing === "full";
  art.pools?.showOuter(outer);
  art.pools?.setBloom(art.level.bloom > 0);
  art.beams?.showOuter(outer);
  art.beams?.setQuality(art.level);
}

/**
 * The painted playfield slab: the floor paint on its top face and one stone
 * material on its sides, two draws (a material per face drew six; S10). The
 * bottom face, never seen, is left out.
 */
export function fieldSlab(paint: THREE.Material, stone: THREE.Material): THREE.Mesh {
  const geo = new THREE.BoxGeometry(ARENA_WIDTH + 0.6, 0.4, ARENA_HEIGHT);
  // The paint's row 0 is the enemy back line; the box's top face runs
  // v = 1 there, so flip that face's v (vertices 8-11).
  const uv = geo.getAttribute("uv");
  for (let i = 8; i < 12; i++) uv.setY(i, 1 - uv.getY(i));
  // A box's faces run +x, -x, +y (top), -y, +z, -z, six indices each:
  // the top first, then the four sides as one group.
  const src = Array.from(geo.getIndex()!.array);
  geo.setIndex([...src.slice(12, 18), ...src.slice(0, 12), ...src.slice(24, 36)]);
  geo.clearGroups();
  geo.addGroup(0, 6, 0);
  geo.addGroup(6, 24, 1);
  return new THREE.Mesh(geo, [paint, stone]);
}

/**
 * Golden Age set (S10): every static lit prop outside the surround, the
 * backdrop and the end strings receives shadows, so the props that cast
 * merge into one draw (and one shadow-pass draw) and those that do not into
 * one more, instead of a draw per shadow setting.
 */
export function shareGoldenShadows(root: THREE.Object3D): void {
  const visit = (o: THREE.Object3D): void => {
    for (const c of o.children) {
      if (c.userData.noBatch || c.userData.batchRoot) continue;
      const m = c as THREE.Mesh;
      if (m.isMesh && !Array.isArray(m.material) && (m.material as THREE.MeshToonMaterial).isMeshToonMaterial) m.receiveShadow = true;
      visit(c);
    }
  };
  visit(root);
}

/** A glow material the living sky dims and brightens (Battle3D.glow). */
export interface DimGlow {
  mat: THREE.MeshBasicMaterial;
  base: THREE.Color;
}

/**
 * Merge the dimmable glow (lanterns, torches, neon caps) under `root` across
 * colours (S10): each colour moves into the vertices, so a set's lanterns
 * draw once per batch root, not once per colour. The merged material is
 * registered in `glowMats` with a white base, so the sky still dims it
 * exactly as it dimmed each colour; the materials merged away leave the list.
 */
export function batchGlow(root: THREE.Object3D, glowMats: DimGlow[]): number {
  const dim = new Map(glowMats.map((g) => [g.mat as THREE.Material, g]));
  // Bake the base colours, whatever the sky did to them since.
  for (const g of glowMats) g.mat.color.copy(g.base);
  const removed = batchStatic(
    root,
    (o) => o.userData.noBatch === true || ((o as THREE.Mesh).isMesh === true && !dim.has((o as THREE.Mesh).material as THREE.Material)),
    { tint: true, onTint: (mat) => glowMats.push({ mat: mat as THREE.MeshBasicMaterial, base: new THREE.Color(1, 1, 1) }) },
  );
  if (removed > 0) {
    const used = new Set<THREE.Material>();
    root.traverse((o) => {
      const m = (o as THREE.Mesh).material;
      if (m) for (const x of Array.isArray(m) ? m : [m]) used.add(x);
    });
    for (let i = glowMats.length - 1; i >= 0; i--) {
      if (dim.has(glowMats[i].mat) && !used.has(glowMats[i].mat)) glowMats.splice(i, 1);
    }
  }
  return removed;
}

/**
 * Join a sculpted mesh's geometry into another sculpted mesh (both
 * vertex-painted, same material settings), for one draw instead of two;
 * false when there is nothing to join into. The Golden bridge decks ride in
 * the galleries' mesh this way (S10): they look the same from either end,
 * so turning with the surround for the guest changes nothing.
 */
export function joinSculpt(into: THREE.Object3D | undefined, part: THREE.Mesh): boolean {
  const host = into as THREE.Mesh | undefined;
  if (!host?.isMesh) return false;
  const merged = mergeGeometries([host.geometry, part.geometry], false);
  if (!merged) return false;
  merged.computeBoundingSphere();
  host.geometry.dispose();
  part.geometry.dispose();
  // The part's own material was never drawn; it goes with its geometry.
  for (const m of Array.isArray(part.material) ? part.material : [part.material]) m.dispose();
  host.geometry = merged;
  return true;
}

/**
 * The look's landmark (S06, landmarks.ts and classicLandmarks.ts): an island
 * in the middle of the river, and in Classic its floor emblem in the middle
 * of each half. It lives in the surround, which turns for the online guest;
 * its lit mesh rides in the galleries' (Golden) or the scenery's (Classic)
 * draw (S10), the emblem is printed into the floor (floorPrint.ts), its lamps (if any) are one glow draw, and their halos turn
 * with it.
 */
function placeLandmark(b: Battle3D, surround: THREE.Group, lights: LightSpot[]): void {
  const mark = buildLandmark(LOOK, (c) => b.glow(c));
  if (!mark) return;
  const host = surround.getObjectByName(arabic ? "golden-galleries" : "classic-scenery");
  if (joinSculpt(host, mark.solid)) host!.userData.landmark = mark.id;
  else surround.add(mark.solid);
  if (mark.emblem) surround.add(floorPrint([mark.emblem], new THREE.Color(emblemTones(LOOK).main), floorColor(LOOK)));
  if (mark.glow) surround.add(mark.glow);
  surround.userData.landmark = mark.id;
  for (const l of mark.lamps) lights.push({ ...l, radius: 1.2, backdrop: true });
}

/** The arena art handles for this scene (tests and debugging). */
export function arenaArt(b: Battle3D): Readonly<ArenaArt> | undefined {
  return ART.get(b);
}

/** River band, bank lips, emblems and bridges — both editions. */
export function finishArena(b: Battle3D): RiverHandle {
  // The mid-band: water, lava, ice or neon (see river.ts).
  const river = buildRiver(b.arenaGroup, LOOK);
  // A gold rosette emblem on each half (Golden Age). Classic's floor
  // emblems belong to each place's landmark (classicLandmarks.ts).
  if (arabic) {
    const marks = [-1, 1].map((sz) => makeRosetteEmblem(sz * (ARENA_HEIGHT / 4 + 0.5)).children[0] as THREE.Mesh);
    b.arenaGroup.add(floorPrint(marks, (marks[0].material as THREE.MeshToonMaterial).color, new THREE.Color(LOOK.islamic?.plaster ?? "#efe7cf")));
  }

  if (arabic) {
    // Ornate sandstone bridges with a horseshoe-arch gateway, parapets,
    // gold rim, and teal cupola finials at each end.
    const amber = b.glow(0xffb347);
    for (const bx of BRIDGE_XS) {
      const w = toWorld(bx, RIVER_Y);
      const rim = new THREE.Mesh(new THREE.BoxGeometry(2.06, 0.06, 2.66), toon(BRIDGE_BRASS));
      rim.position.set(w.x, 0.17, 0);
      b.arenaGroup.add(rim);
      const gate = archGateway(amber);
      gate.position.set(w.x, 0.2, 0);
      b.arenaGroup.add(gate);
      for (const side of [-1, 1]) {
        const wall = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.34, 2.6), toon(THEME.stone));
        wall.position.set(w.x + side * 0.92, 0.34, 0);
        wall.castShadow = true;
        b.arenaGroup.add(wall);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.07, 2.66), toon(THEME.gold));
        cap.position.set(w.x + side * 0.92, 0.53, 0);
        b.arenaGroup.add(cap);
        for (const ez of [-1.2, 1.2]) {
          const post = onionDome(0.16, THEME.teal);
          post.position.set(w.x + side * 0.92, 0.4, ez);
          b.arenaGroup.add(post);
        }
      }
    }
    const decks = goldenBridgeDecks();
    if (decks && !joinSculpt(b.arenaGroup.getObjectByName("golden-galleries"), decks)) {
      decks.castShadow = decks.receiveShadow = true;
      b.arenaGroup.add(decks);
    }
  } else if (LOOK.band.bridge === "timber") {
    // Hand-built timber crossings: uneven planks over dark bearers, stone
    // abutments at both ends, and post-and-rope rails with capped posts.
    const sc = new Sculpt((_x, y, _z, ny) => (0.74 + 0.26 * Math.min(1, Math.max(0, y / 0.5))) * (ny > 0.7 ? 1.05 : ny < -0.4 ? 0.7 : 1));
    const WOODS = [0xc48a3c, 0xb47a30, 0xd29a48, 0xbb8236];
    const BEARER = 0x6b4520;
    const ABUT = tone(LOOK.cornerPost, 1.02, 0.5);
    let seed = 77;
    const rnd = (): number => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (const bx of BRIDGE_XS) {
      const w = toWorld(bx, RIVER_Y);
      sc.box(2.0, 0.2, 2.5, BEARER, w.x, 0.08, 0);
      const planks = 10;
      const pd = 2.56 / planks;
      for (let i = 0; i < planks; i++) {
        const z = -1.28 + pd * (i + 0.5);
        sc.box(1.96 + (rnd() - 0.5) * 0.1, 0.06, pd - 0.035, WOODS[Math.floor(rnd() * WOODS.length)], w.x + (rnd() - 0.5) * 0.04, 0.21, z, (rnd() - 0.5) * 0.03);
        for (const sx of [-1, 1]) sc.box(0.04, 0.02, 0.04, 0x3b2a1a, w.x + sx * 0.78, 0.245, z, 0, () => 1);
      }
      for (const sz of [-1, 1]) {
        sc.box(2.5, 0.34, 0.34, ABUT, w.x, 0.1, sz * 1.42);
        sc.box(2.56, 0.06, 0.4, tone(ABUT, 1.12), w.x, 0.29, sz * 1.42);
      }
      for (const side of [-1, 1]) {
        const x = w.x + side * 0.98;
        sc.box(0.16, 0.14, 2.7, BEARER, x, 0.26, 0);
        const rope = new THREE.CylinderGeometry(0.035, 0.035, 2.5, 6);
        rope.rotateX(Math.PI / 2);
        sc.add(rope, 0xe2c48a, x, 0.66, 0);
        for (const ez of [-1.2, -0.4, 0.4, 1.2]) {
          sc.box(0.2, 0.62, 0.2, 0x8a5a2a, x, 0.5, ez);
          sc.box(0.26, 0.07, 0.26, 0xe8c15a, x, 0.84, ez);
        }
      }
    }
    const bridges = sc.mesh(sculptMaterial(), "timber-bridges");
    if (bridges) b.arenaGroup.add(bridges);
  } else {
    buildClassicBridges(b.arenaGroup, LOOK, (c) => b.glow(c));
  }

  return river;
}

/**
 * The Golden Age bridge decks, one sculpted mesh for both: laid sandstone
 * (pale, desaturated, with grout joints and a shaded skirt) under a brass
 * lip; a flat saturated yellow slab read as a UI block, not a bridge. They
 * look the same from either end of the board (arena.test.ts checks), so
 * they can ride in the surround that turns for the guest (joinSculpt).
 */
export function goldenBridgeDecks(): THREE.Mesh | null {
  const deckSc = new Sculpt((_x, _y, _z, ny) => (ny > 0.7 ? 1.04 : ny < -0.4 ? 0.7 : 0.8));
  for (const bx of BRIDGE_XS) {
    const w = toWorld(bx, RIVER_Y);
    deckSc.box(2.0, 0.2, 2.6, BRIDGE_SANDSTONE, w.x, 0.1, 0);
    for (let i = 1; i < 6; i++) deckSc.box(1.78, 0.012, 0.035, tone(BRIDGE_SANDSTONE, 0.78, 0.9), w.x, 0.206, -1.3 + i * (2.6 / 6), 0, () => 1);
    for (const jx of [-0.45, 0.45]) deckSc.box(0.035, 0.012, 2.5, tone(BRIDGE_SANDSTONE, 0.8, 0.9), w.x + jx, 0.205, 0, 0, () => 1);
  }
  return deckSc.mesh(sculptMaterial(), "golden-bridge-decks");
}

/**
 * Viewpoint-dependent dressing: hide the lantern string nearest the camera
 * (it would cross our king), turn the backdrop, its crowd and its lights to
 * stand behind whichever king is at the far end, and turn the surround with
 * its crowd, so the viewer's opponent's colours are always at the far end.
 */
export function applyEndStrings(b: Battle3D): void {
  if (b.endStringPlayer) b.endStringPlayer.visible = viewSide !== "player";
  if (b.endStringEnemy) b.endStringEnemy.visible = viewSide !== "enemy";
  const art = ART.get(b);
  if (!art) return;
  art.backdrop.orient(viewSide);
  // The surround casts (the stands): re-render the shadow map once it turns.
  if (orientSurround(art.surround, viewSide)) b.renderer.shadowMap.needsUpdate = true;
  orientLights(b, art);
  orientFestoons(b);
  if (art.crowd) {
    // Every spectator turns with his stand to face the court.
    orientSeats(art.crowd.seats, art.homeSeats, viewSide);
    art.crowd.seats.forEach((seat, i) => b.crowd?.seats[i]?.set(seat.x, seat.z));
    poseCrowd(art.crowd, -1, 0, 0);
  }
}

/**
 * Per frame: the river and the waterfall flow, the weather and the clouds drift,
 * and the night lights follow the living sky.
 */
export function updateRiver(b: Battle3D, dt: number): void {
  b.waterTime += dt;
  const art = ART.get(b);
  if (art) {
    regionCull(b);
    const t = b.waterTime;
    BREEZE.value += dt * (b.still ? 0.25 : 1);
    const day = LOOK.nightPools ? 0 : 1 - b.dayPhase;
    driftClouds(t, (art.level?.shadowSize ?? 1) > 0, b.still, day);
    const u = art.river.material.uniforms;
    u["uTime"].value = t;
    u["uNight"].value = b.dayPhase;
    u["uView"].value = viewSide === "player" ? 1 : -1;
    (u["uSky"].value as THREE.Color).copy(skyHorizon(SKY_TINT));
    if (art.backdrop.waterfall) art.backdrop.waterfall.material.uniforms["uTime"].value = t;
    // A phase's gust (Classic, flourish.ts): the weather streams sideways
    // and the far lantern string tugs, then both settle.
    const gust = flourishEnvelope(b.gustT, GUST_SEC);
    b.gustT = Math.max(0, b.gustT - dt);
    if (art.ambient) {
      const h = b.renderer.domElement.height || 1;
      updateAmbient(art.ambient, t, h / Math.max(1e-3, b.camera.top - b.camera.bottom), b.still, gust * GUST_DRIFT);
    }
    updateLife(art.life, t, dt, day, (art.level?.shadowSize ?? 1) > 0, b.still, gust);
    for (const end of [b.endStringEnemy, b.endStringPlayer]) {
      if (end) end.position.x = gust > 0 ? Math.sin(t * 13) * GUST_SWAY * gust : 0;
    }
    // Lamps and windows come on one after another as the evening falls; a night place wakes in the battle's first seconds.
    const asleep = !b.still && !b.showcase && b.syncState && b.syncState.time < WAKE_SEC;
    const eve = eveningAt(LOOK, b.dayPhase, b.festive, asleep ? b.syncState.time : null);
    LAMP_UNIFORMS.uEve.value = eve;
    LAMP_UNIFORMS.uGlass.value = lampsFrom(LOOK) > 0 ? 0.6 : 0.35;
    if (!b.still) LAMP_UNIFORMS.uLampT.value += dt;
    // Ramadan's dusk (S50): the lanterns' pools and the lit windows show as at dusk.
    art.pools?.update(b.festive ? Math.max(b.dayPhase, FESTIVE_DUSK.poolPhase) : b.dayPhase, b.syncState, eve);
    art.beams?.update(b.camera, b.dayPhase, dt);
    // Far silhouettes sink into the night with the sky.
    art.backdrop.silhouettes.color.setScalar(1 - 0.55 * b.dayPhase);
  }
}

/**
 * Crowd cheering: spectators hop while the cheer lasts. The side stands
 * only join in when the frame is wide enough to show them.
 */
export function updateCrowd(b: Battle3D, dt: number): void {
  const art = ART.get(b);
  const crowd = art?.crowd;
  const live = art?.level?.crowdAnim ?? false;
  const cheering = b.cheer > 0;
  if (cheering) b.cheer = Math.max(0, b.cheer - dt);
  if (art && art.wave > 0) art.wave = Math.max(0, art.wave - dt);
  if (art && art.gasp > 0) art.gasp = Math.max(0, art.gasp - dt);
  if (art && !cheering) art.fans = null;
  if (!crowd || !art) return;
  // A crown always gets its jump; the idle bob and the tower-hit wave only
  // animate on the levels that keep the crowd alive.
  const wave = live ? Math.min(1, art.wave / 0.4) : 0;
  const jump = cheering ? Math.min(1, b.cheer / 0.3) : 0;
  if (!live && !cheering && !art.posedStill) {
    poseCrowd(crowd, -1, 0, 0);
    art.posedStill = true;
    return;
  }
  if (!live && !cheering) return;
  art.posedStill = false;
  const sidesOnScreen = b.showcase || Math.max(-b.camera.left, b.camera.right) > STAND_INNER_X;
  const n = sidesOnScreen ? Infinity : art.kitSeats;
  const gasp = live ? Math.sin(Math.PI * Math.min(1, art.gasp / GASP_SEC)) : 0;
  poseCrowd(crowd, b.waterTime, jump, wave, live ? 1 : 0, n, art.fans, gasp);
}

/** The spells the stands rise for (the rest land later: "spell-land"), and how long they stand. */
const BIG_SPELLS: ReadonlySet<string> = new Set(["fireball", "freeze", "tornado"]);
const GASP_SEC = 0.9;

/** The spells that light the evening air (beams.ts strike): their core's colour, how wide, and when they land. */
const SPELL_GLOW: Partial<Record<string, { on: "spell" | "spell-land"; color: number; width: number; delay: number }>> = {
  comet: { on: "spell-land", color: 0xff9a50, width: 2.6, delay: 0 },
  fireball: { on: "spell", color: 0xffa050, width: 1.7, delay: FIREBALL_FALL },
  zap: { on: "spell", color: 0xbfe0ff, width: 1.2, delay: 0 },
};

/** Squared distance (tiles) within which an attack counts as a tower hit. */
const TOWER_HIT_R2 = 2.2 * 2.2;

/**
 * Arena reactions to battle events: the crowd waves when a tower is hit,
 * rises all together at a big spell, and jumps at a crown (towers.ts sets
 * b.cheer), the fans of the side that won it highest.
 */
export function arenaOnEvent(b: Battle3D, ev: BattleEvent): void {
  const art = ART.get(b);
  if (!art) return;
  if (ev.type === "crown") art.fans = viewSide === "player" ? ev.winner : ev.winner === "player" ? "enemy" : "player"; // the seats wear the viewer's colours
  else if (ev.type === "spell-land" || (ev.type === "spell" && BIG_SPELLS.has(ev.cardId))) art.gasp = GASP_SEC;
  // In the evening air a spell with a bright core throws a short glow upward, as it lands.
  const core = ev.type === "spell-land" || ev.type === "spell" ? SPELL_GLOW[ev.cardId] : undefined;
  if (core && ev.type === core.on && !b.still && "x" in ev) {
    const w = toWorld(ev.x, ev.y);
    art.beams?.strike(w.x, w.z, core.color, core.width, core.delay);
  }
  if (ev.type !== "attack" || art.wave > 0.3) return;
  for (const side of ["player", "enemy"] as const) {
    for (const t of towerSpots(side)) {
      const dx = ev.targetX - t.x;
      const dy = ev.targetY - t.y;
      if (dx * dx + dy * dy < TOWER_HIT_R2) {
        art.wave = 0.9;
        return;
      }
    }
  }
}

/**
 * Apply a quality level to the set: the dressing tier, tufts and whether the
 * crowd animates. Called by post.applyQuality on every level change.
 */
export function applyArenaQuality(b: Battle3D, level: QualityLevel): void {
  const art = ART.get(b);
  if (!art) return;
  art.level = level;
  // Tufts on the top three levels; the outer dressing (forest, town) from
  // 'full' and 'inner' down to nothing at 'min' is kept: L4 must still look
  // finished, and those meshes cast no shadow.
  art.sides = [];
  b.arenaGroup.traverse((o) => {
    if (o.userData.dressing === "tufts") o.visible = level.tufts;
    const mesh = o as THREE.Mesh;
    if ((o.userData.dressing === "outer" || o.userData.dressing === "forest") && mesh.isMesh) {
      // Region culling: a long strip's bounding sphere reaches the middle of
      // the court, so the frustum never culls it; the frame's half-width
      // against the strip's inner edge does (a portrait phone sees neither).
      mesh.geometry.computeBoundingBox();
      const box = mesh.geometry.boundingBox!;
      const innerX = box.min.x > 0 ? box.min.x : box.max.x < 0 ? -box.max.x : 0;
      art.sides.push({ obj: o, innerX, allowed: o.userData.dressing === "forest" || level.dressing === "full" });
    }
  });
  dressLights(art);
  regionCull(b);
}

/** Show each side strip only while the frame is wide enough to reach it. */
function regionCull(b: Battle3D): void {
  const art = ART.get(b);
  if (!art) return;
  const half = b.showcase ? Infinity : Math.max(-b.camera.left, b.camera.right);
  for (const s of art.sides) s.obj.visible = s.allowed && half > s.innerX;
  orientFestoons(b);
}
