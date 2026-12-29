/**
 * The stadium backdrop: what fills the band above the enemy king and the
 * strip below your own. It owns
 *
 *  - the far ground, which stops at the kit's back wall so the sky dome
 *    shows above it;
 *  - the kit (kits.ts) behind the enemy king, as two vertex-coloured
 *    meshes (lit + glow), plus Treehouse Woods' animated waterfall;
 *  - three flat far silhouette layers (hills, peaks, domes, skyline, and a
 *    near line of trees) between z -25 and -36, placed by where they land on
 *    screen, hazed toward the horizon colour, each with a sunlit crest;
 *  - a low foreground lip at z +17..+19 that stays under your king.
 *
 * Everything sits in one group that turns 180 degrees for the online
 * guest, whose camera looks from the other end.
 */
import * as THREE from "three";
import type { Side } from "../../../game/arena";
import type { ArenaLook, BackdropKind } from "../../arenaLooks";
import { toon } from "../../characters3d";
import { CAM_HOME } from "../common";
import { teamColor as liveTeamColor } from "../../teamColors";
import { withSurfaces } from "../../look/surface";
import { groundLight } from "./fieldLight";
import { hashString } from "./groundPaint";
import { GROUND_EDGE_Z, buildKit, type Kit, type KitLight, type KitSeat } from "./kits";
import { makeWaterfall, type WaterfallHandle } from "./river";
import { farStreet, type StreetLight } from "./street";

/** Camera "up" on screen for the host view: a world point's screen height is p·UP. */
const UP = new THREE.Vector3(0, CAM_HOME.z, -CAM_HOME.y).normalize();

/** World y that puts a point at depth z on screen height u (host view). */
export function yForScreen(u: number, z: number): number {
  return (u - UP.z * z) / UP.y;
}

/** Screen height (host view, camera-up units through the origin) of a world point. */
export function screenU(y: number, z: number): number {
  return UP.y * y + UP.z * z;
}

export interface Backdrop {
  group: THREE.Group;
  kit: Kit;
  /** Lights placed by the kit and the street (host-view positions; they turn with the group). */
  lights: KitLight[];
  /** Every lamp, window and sign of the street behind the far King (none in most places). */
  streetLights: StreetLight[];
  seats: KitSeat[];
  silhouettes: THREE.MeshBasicMaterial;
  waterfall: WaterfallHandle | null;
  solid: THREE.Mesh | null;
  /** Point the set at the side whose king it stands behind. */
  orient(view: Side): void;
}

const TMP = new THREE.Color();
const HSL = { h: 0, s: 0, l: 0 };

type Profile = (x: number, r: (i: number) => number) => number;

/** Smooth hills from three sines. */
const hills = (amp: number, ph: number): Profile => (x) =>
  amp * (0.55 * Math.sin(x * 0.21 + ph) + 0.3 * Math.sin(x * 0.47 + ph * 2.1) + 0.15 * Math.sin(x * 1.1 + ph * 3.7));

/** Saw-tooth peaks between seeded summits. */
const peaks = (amp: number, every: number): Profile => (x, r) => {
  const i = Math.floor(x / every);
  const f = x / every - i;
  const a = r(i) * amp;
  const b = r(i + 1) * amp;
  const peak = 0.35 + r(i + 101) * 0.3;
  return f < peak ? a * (1 - f / peak) + Math.max(a, b) * 1.15 * (f / peak) : Math.max(a, b) * 1.15 * (1 - (f - peak) / (1 - peak)) + b * ((f - peak) / (1 - peak));
};

/**
 * Domes and square wind towers along a town skyline (the towers took the
 * place of minaret spikes: no tower of worship anywhere, S06). A tower is
 * wide enough for two samples, so it reads flat-topped, not as a spike.
 */
const domesProfile = (amp: number): Profile => (x, r) => {
  const i = Math.floor(x / 3);
  const f = x / 3 - i;
  const kind = r(i);
  const base = 0.35 * amp + r(i + 50) * 0.25 * amp;
  if (kind < 0.45) {
    const d = (f - 0.5) / 0.42;
    return Math.abs(d) < 1 ? base + Math.sqrt(1 - d * d) * amp * 0.75 : base;
  }
  if (kind < 0.7) return Math.abs(f - 0.5) < 0.2 ? base + amp * 1.0 : base;
  return base + (Math.abs(f - 0.5) < 0.3 ? amp * 0.25 : 0);
};

/** Blocky towers with a thin spike here and there (the kilns' workshop town, the Marble Run's toy town). */
const city = (amp: number): Profile => (x, r) => {
  const i = Math.floor(x / 1.6);
  const f = x / 1.6 - i;
  const h = (0.3 + r(i) * 0.9) * amp;
  return r(i + 30) > 0.7 && Math.abs(f - 0.5) < 0.05 ? h + amp * 0.5 : h;
};

/** Round canopy bumps. */
const canopy = (amp: number): Profile => (x, r) => {
  const i = Math.floor(x / 1.9);
  const f = x / 1.9 - i;
  const d = (f - 0.5) * 2;
  return amp * (0.45 + r(i) * 0.4) * Math.sqrt(Math.max(0, 1 - d * d * 0.8)) + amp * 0.2;
};

/** Cypress spikes over rolling hills (Andalusian gardens). */
const cypress = (amp: number): Profile => (x, r) => {
  const base = hills(amp * 0.5, 0.7)(x, r) + amp * 0.3;
  const i = Math.floor(x / 1.3);
  const f = x / 1.3 - i;
  return r(i) > 0.5 ? base + amp * 0.9 * Math.max(0, 1 - Math.abs(f - 0.5) * 3.2) : base;
};

/** Near and far silhouette profiles per backdrop (screen units above the base). */
const SILHOUETTES: Record<BackdropKind, [Profile, Profile]> = {
  kiteworks: [hills(1.0, 0.6), hills(0.9, 2.2)],
  lighthouse: [peaks(1.0, 3.0), hills(0.25, 1.1)],
  windmills: [hills(0.9, 1.1), hills(1.0, 0.3)],
  lavender: [hills(0.8, 0.5), hills(0.9, 1.9)],
  marsh: [canopy(0.9), hills(0.6, 2.4)],
  treehouses: [canopy(1.4), hills(1.1, 2.0)],
  kilns: [city(1.0), hills(1.2, 0.8)],
  penguins: [peaks(1.4, 2.6), peaks(2.0, 4.0)],
  marbles: [city(1.3), city(1.0)],
  sledging: [peaks(1.6, 2.6), peaks(2.2, 4.0)],
  festival: [hills(0.8, 0.9), hills(0.7, 2.6)],
  ice: [peaks(1.6, 2.6), peaks(2.2, 4.0)],
  forge: [peaks(1.2, 2.0), peaks(2.4, 6.5)],
  minaret: [domesProfile(1.2), domesProfile(0.9)],
  oasis: [hills(0.8, 0.9), hills(0.7, 2.6)],
  dunes: [hills(0.9, 0.2), hills(0.8, 1.7)],
  alhambra: [cypress(1.2), peaks(1.6, 4.5)],
};

/** Three silhouette cards as one vertex-coloured mesh. */
function buildSilhouettes(look: ArenaLook, mat: THREE.MeshBasicMaterial): THREE.Mesh {
  const seed = hashString(`sil:${look.id}`);
  const r = (i: number): number => {
    let h = Math.imul((i + 1000) ^ seed, 0x9e3779b1);
    h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
    return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
  };
  const [near, far] = SILHOUETTES[look.backdrop];
  const pos: number[] = [];
  const col: number[] = [];
  const horizon = new THREE.Color(look.skyHorizon);
  const ground = new THREE.Color(look.far);
  // The nearest line: whatever grows or stands there, small and round, so
  // three depths show between the kit and the sky.
  const brush: Profile = (x, q) => near(x * 1.3 + 9, q) * 0.45 + canopy(0.5)(x * 1.6, q) * 0.7 - 0.25;
  const layers: Array<{ z: number; base: number; profile: Profile; tint: number; rim: number }> = [
    { z: -36, base: 17.5, profile: far, tint: 0.26, rim: 0.3 },
    { z: -30, base: 16.7, profile: near, tint: 0.5, rim: 0.26 },
    { z: -25, base: 15.7, profile: brush, tint: 0.78, rim: 0.2 },
  ];
  const sun = new THREE.Color(look.sun);
  // Under a dark sky the crests only just catch light (bright lines there read as scribble).
  const catchLight = look.nightPools || horizon.g < 0.2 ? 0.25 : 1;
  const step = 0.4;
  const W = 36;
  for (const L of layers) {
    // Aerial perspective: the far layer is mostly sky, the near one mostly
    // land; each has a sunlit crest and sinks into its own haze.
    const body = new THREE.Color().copy(horizon).lerp(ground, L.tint);
    const crest = new THREE.Color().copy(body).lerp(sun, L.rim * catchLight);
    const foot = new THREE.Color().copy(body).lerp(horizon, 0.5);
    // Kept low: the sky must still show above them under the HUD.
    const top = (x: number): number => Math.min(21.5, L.base + 0.75 * L.profile(x, r));
    const strip = (x: number, a0: number, a1: number, b0: number, b1: number, lo: THREE.Color, hi: THREE.Color): void => {
      const y = [a0, a1, b1, b0].map((u) => yForScreen(u, L.z));
      pos.push(x, y[0], L.z, x + step, y[1], L.z, x + step, y[2], L.z, x, y[0], L.z, x + step, y[2], L.z, x, y[3], L.z);
      for (const c of [lo, lo, hi, lo, hi, hi]) col.push(c.r, c.g, c.b);
    };
    for (let x = -W; x < W - 1e-6; x += step) {
      const u0 = top(x);
      const u1 = top(x + step);
      strip(x, L.base - 4, L.base - 4, u0 - 0.3, u1 - 0.3, foot, body);
      strip(x, u0 - 0.3, u1 - 0.3, u0, u1, body, crest);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.computeBoundingSphere();
  const mesh = new THREE.Mesh(g, mat);
  mesh.name = "silhouettes";
  mesh.frustumCulled = false;
  return mesh;
}

/** The low foreground lip below your king, styled to the backdrop. */
function addLip(k: Kit): void {
  const L = k.look;
  const z = 17.7;
  const kind = L.backdrop;
  const classicTerrace = kind === "festival" || kind === "windmills" || kind === "lavender" || kind === "kiteworks";
  if (classicTerrace || kind === "alhambra" || kind === "minaret") {
    // The near band: a dressed-stone terrace wall with a capstone run, piers
    // and flower boxes (low: it must never cover your king).
    const wall = classicTerrace ? L.cornerPost : L.edging;
    const capC = classicTerrace ? new THREE.Color(wall).multiplyScalar(1.12).getHex() : 0xcaa23f;
    k.part("lip wall", new THREE.BoxGeometry(24, 0.42, 0.7), wall, { y: 0.15, z });
    k.part("lip cap", new THREE.BoxGeometry(24.2, 0.09, 0.82), capC, { y: 0.4, z });
    for (let i = -5; i <= 5; i++) {
      k.part("lip post", new THREE.BoxGeometry(0.42, 0.6, 0.8), new THREE.Color(wall).multiplyScalar(0.92).getHex(), { x: i * 2.2, y: 0.24, z });
      k.part("lip post cap", new THREE.BoxGeometry(0.5, 0.07, 0.88), capC, { x: i * 2.2, y: 0.56, z });
    }
    for (let i = -5; i < 5; i++) {
      const x = i * 2.2 + 1.1;
      k.part("flower box", new THREE.BoxGeometry(1.3, 0.16, 0.42), 0x8a5a2a, { x, y: 0.5, z: z + 0.05 });
      for (let j = 0; j < 3; j++) {
        k.part("box shrub", new THREE.IcosahedronGeometry(0.24, 1), j === 1 ? L.tree.leafB : L.tree.leafA, { x: x - 0.4 + j * 0.4, y: 0.64, z: z + 0.05, sy: 0.75 });
        k.part("box bloom", new THREE.SphereGeometry(0.06, 5, 4), [0xfff176, 0xf48fb1, 0xffffff][(i + j + 5) % 3], { x: x - 0.32 + j * 0.4, y: 0.8, z: z + 0.15 });
      }
    }
    return;
  }
  if (kind === "marbles") {
    k.part("lip rail", new THREE.BoxGeometry(24, 0.35, 0.5), 0x2e3352, { y: 0.12, z });
    k.part("lip neon", new THREE.BoxGeometry(24, 0.06, 0.06), L.neon?.player ?? 0x4f8aff, { y: 0.32, z: z - 0.26 }, { glow: true });
    return;
  }
  const snowy = kind === "ice" || kind === "penguins" || kind === "sledging";
  const leafy = kind === "treehouses" || kind === "marsh" || kind === "oasis";
  const mound = snowy ? 0xf4f8fc : kind === "dunes" ? L.drift : leafy ? L.tree.leafA : L.rock;
  const alt = leafy ? L.tree.leafB : new THREE.Color(mound).multiplyScalar(0.88).getHex();
  for (let i = 0; i < 12; i++) {
    const x = -11 + i * 2 + ((i * 7) % 3) * 0.3;
    k.part("lip mound", new THREE.IcosahedronGeometry(0.75, 0), i % 2 ? mound : alt, { x, y: 0.05, z: z + (i % 2) * 0.4, sx: 1.4, sy: 0.55 + (i % 3) * 0.12, sz: 0.9, ry: i });
  }
}

/**
 * The far ground's material. The Golden Age town stands on the apron's sand,
 * so there the far ground continues the apron (its colour through the same
 * toon material, so no straight edge shows where the apron box ends on a
 * wide screen); Classic keeps its look's far ground.
 */
export function farGroundMaterial(look: ArenaLook): THREE.MeshToonMaterial {
  return groundLight(look.islamic ? toon(look.apron) : new THREE.MeshToonMaterial({ color: look.far }), 0.2);
}

/** Build the backdrop for the current look; `glow` makes the dimmable glow material. */
export function buildBackdrop(look: ArenaLook, glow: (color: number) => THREE.MeshBasicMaterial): Backdrop {
  const group = new THREE.Group();
  group.name = "backdrop";
  group.userData.batchRoot = true; // turned as a unit for the guest view

  // Far ground: out to the sides and the near end, but not past the kit.
  const farGeo = new THREE.PlaneGeometry(160, 100);
  farGeo.rotateX(-Math.PI / 2);
  farGeo.translate(0, -0.45, GROUND_EDGE_Z + 50);
  const far = new THREE.Mesh(farGeo, farGroundMaterial(look));
  far.name = "far ground";
  far.renderOrder = 3; // last: the court, the apron and the street hide nearly all of it
  group.add(far);

  const kit = buildKit(look.backdrop, look);
  addLip(kit);
  let solid: THREE.Mesh | null = null;
  const solidGeo = kit.solid.build();
  if (solidGeo) {
    const mat = withSurfaces(toon(0xffffff));
    mat.vertexColors = true;
    solid = new THREE.Mesh(solidGeo, mat);
    solid.name = "kit";
    solid.receiveShadow = true;
    solid.userData.noBatch = true;
    group.add(solid);
  }
  const glowGeo = kit.glow.build();
  if (glowGeo) {
    const mat = glow(0xffffff);
    mat.vertexColors = true;
    const m = new THREE.Mesh(glowGeo, mat);
    m.name = "kit glow";
    m.userData.noBatch = true;
    group.add(m);
  }
  let waterfall: WaterfallHandle | null = null;
  if (kit.waterfall) {
    waterfall = makeWaterfall(look, kit.waterfall.w, kit.waterfall.h);
    waterfall.mesh.position.set(kit.waterfall.x, kit.waterfall.y, kit.waterfall.z);
    group.add(waterfall.mesh);
  }

  const street = look.street?.far ? farStreet(look) : null;
  if (street) group.add(street.build("far-street", glow));

  const silMat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });
  group.add(buildSilhouettes(look, silMat));

  const teamColor = solidGeo?.getAttribute("color") as THREE.BufferAttribute | undefined;
  return {
    group,
    kit,
    lights: [...kit.lights, ...(street?.pools ?? [])],
    streetLights: street?.lights ?? [],
    seats: kit.seats,
    silhouettes: silMat,
    waterfall,
    solid,
    orient(view: Side): void {
      group.rotation.y = view === "player" ? 0 : Math.PI;
      // The banners belong to the far king, who is always the viewer's
      // opponent: his colours, as the towers wear them (teamSide), are the
      // enemy's for the host and the online guest alike.
      if (!teamColor) return;
      TMP.set(liveTeamColor("enemy")).getHSL(HSL);
      TMP.setHSL(HSL.h, Math.min(1, HSL.s * 1.2), HSL.l);
      for (const [start, count] of kit.team) {
        // Team parts hang high, above the baked ground shading.
        for (let i = start; i < start + count; i++) teamColor.setXYZ(i, TMP.r, TMP.g, TMP.b);
      }
      teamColor.needsUpdate = true;
    },
  };
}
