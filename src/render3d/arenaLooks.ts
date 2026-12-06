/**
 * Trophy Trail arena looks: every arena on the ladder is its own world.
 * scene3d consumes one ArenaLook per battle — floor, sky, mid-band,
 * crossings, towers, props, lights — so climbing visibly changes the
 * stage you fight on. The Classic edition climbs through our own
 * kites-and-pebbles world (S06: LOOKS, in ARENA_TO_LOOK's order), from the
 * kite workshop to the kite festival; the Golden Age climbs its own road
 * (ISLAMIC_LOOKS), from a sunny training court to a moonlit medina.
 *
 * The Classic look ids (meadow, swamp, ...) are internal keys: the floor
 * recipe, tower stone and team-blue tables are tuned and tested per id, so
 * they kept their ids when S06 re-themed them; the comment over each look
 * names the place it shows now.
 */

export type BrickVariant =
  | "sand" | "pink" | "blue" | "grey" | "marble" | "dark" | "ice" | "moss" | "bone";

export type ScatterStyle =
  | "confetti" | "pebbles" | "grass" | "embers" | "snow" | "none";

export type BridgeStyle = "gate" | "timber" | "stone" | "ice";

export type TreeKind = "pine" | "topiary" | "dead" | "palm";

/**
 * The set piece dressed behind the enemy king: the Classic places' own
 * (scene/arena/classicKits.ts), and the Golden Age's and the two Golden
 * looks borrow ("forge" for the copper citadel, "ice" for the Atlas peaks;
 * scene/arena/kits.ts).
 */
export type BackdropKind =
  | "kiteworks" | "lighthouse" | "windmills" | "lavender" | "marsh" | "treehouses"
  | "kilns" | "penguins" | "marbles" | "sledging" | "festival"
  | "ice" | "forge" | "minaret" | "oasis" | "dunes" | "alhambra";

/** Ambient weather drifting over the board (see scene/arena/ambient.ts). */
export type AmbientKind = "none" | "fireflies" | "snow" | "embers" | "leaves" | "sand" | "petals" | "stars";

/** What the mid-band is made of: it picks the river shader's mode. */
export type BandKind = "water" | "lava" | "ice" | "chasm" | "neon";

export const BACKDROP_KINDS: readonly BackdropKind[] = [
  "kiteworks", "lighthouse", "windmills", "lavender", "marsh", "treehouses",
  "kilns", "penguins", "marbles", "sledging", "festival",
  "ice", "forge", "minaret", "oasis", "dunes", "alhambra",
];
export const AMBIENT_KINDS: readonly AmbientKind[] = [
  "none", "fireflies", "snow", "embers", "leaves", "sand", "petals", "stars",
];
export const BAND_KINDS: readonly BandKind[] = ["water", "lava", "ice", "chasm", "neon"];

export interface ArenaLook {
  id: string;
  /** Surround + fog. */
  sky: number;
  apron: number;
  far: number;
  fieldSide: number;
  edging: number;
  drift: number;
  fogNear: number;
  fogFar: number;
  /** Daylight rig. */
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  sun: number;
  fill: number;
  /** Living-sky target: what the sky becomes by overtime. */
  nightSky: number;
  /** Sky dome gradient: zenith and horizon colours (the band below matches the fog). */
  skyTop: number;
  skyHorizon: number;
  /**
   * Night-native set (souk, medina, copper): the moon, stars and lantern light
   * pools are lit from the first second instead of fading in at dusk.
   */
  nightPools: boolean;
  /** Set piece behind the enemy king, and the far silhouettes behind it. */
  backdrop: BackdropKind;
  /** Ambient particles drifting over the board. */
  ambient: AmbientKind;
  floor: {
    a: string;
    b: string;
    grid: string;
    lane: string;
    laneEdge: string;
    scatter: ScatterStyle;
  };
  band: {
    fill: string;
    streak: string;
    glint: number;
    glintOpacity: number;
    foam: number;
    foamOpacity: number;
    bridge: BridgeStyle;
    /** Water, lava, ice, chasm or neon: the river shader's mode. */
    kind: BandKind;
  };
  tower: {
    enemy: BrickVariant;
    player: BrickVariant;
    platformEnemy: number;
    platformPlayer: number;
    plinth: number;
    battlement: number;
  };
  fencePost: number;
  fenceRail: number;
  standWall: number;
  standRoofEnemy: number;
  standRoofPlayer: number;
  tentWall: number;
  cornerPost: number;
  /** Neon cage lights on the corner posts / end strips (null = none). */
  neon: { enemy: number; player: number } | null;
  /** String-light colors ringing the field (null = no strings). */
  lanterns: number[] | null;
  /** Bridge lamp glow. */
  torch: number;
  tree: { kind: TreeKind; trunk: number; leafA: number; leafB: number };
  rock: number;
  flowers: boolean;
  /** Islamic edition only: zellige floor, lane, dome and emblem colours. */
  islamic?: IslamicTiles;
  /** Display-space colour grade (defaults in scene3d when omitted). */
  grade?: { saturation?: number; contrast?: number; tint?: [number, number, number]; vignette?: number };
  /** The Toy Tournament set's own palette (kerb, awnings, banks, crowd). Every look carries one. */
  stage?: StagePalette;
}

/**
 * Palette fields the Toy Tournament set reads (stage package): the dressed
 * kerb stone, the light stripe between team stripes on awnings and
 * pavilions, the floor's bank colours at the band and where they meet the
 * floor, and how much of each half's crowd wears its team colour.
 */
export interface StagePalette {
  kerb: number;
  awning: number;
  bankNear: string;
  bankFar: string;
  crowdTeamShare: number;
}

/** The Islamic floor and trim palette (the zellige is drawn by scene3d). */
export interface IslamicTiles {
  /**
   * The court's flagstones under the tile pattern: a mid value with its own
   * hue per look (up the trophy ladder: honey sandstone, green tile,
   * terracotta, aubergine, copper, warm stone, olive wood, rose, slate,
   * mauve, indigo tile), so neighbouring arenas differ and cream troops
   * stand off it (arena.test.ts and teamColors.test.ts pin it).
   */
  plaster: string;
  /**
   * The town outside the court keeps its own sandy tones (the court's old
   * plaster, lane sand and worn sand), so its houses stay limewashed
   * sandstone whatever hue the court takes (golden.ts townPalette).
   */
  town: { plaster: string; sand: string; wear: string };
  /** The border bands' round medallion fill, the lozenges and medallion hearts, and the gold strapwork (groundPaint bandMotif). */
  medallion: string;
  diamond: string;
  strap: string;
  /** Lane dirt as "r,g,b" (core) and its worn speckle. */
  lane: string;
  laneWear: string;
  /** Tower cupolas (princess, king) and the rosette floor emblems. */
  dome: number;
  domeKing: number;
  emblem: number;
}

const WHITE_STREAK = "rgba(255,255,255,0.5)";

export const LOOKS: Record<string, ArenaLook> = {
  // Windmill Gate: farm meadows, timber bridges, a gate between two windmills.
  meadow: {
    id: "meadow",
    grade: { saturation: 1.16, contrast: 1.1, tint: [1.02, 1.0, 0.97], vignette: 0.3 },
    sky: 0x7ec8ff, apron: 0x4f9a3c, far: 0x3d7a2f, fieldSide: 0x8a6a3c, edging: 0x8b6b45, drift: 0x5fae4c,
    fogNear: 30, fogFar: 70,
    hemiSky: 0xcfe2ff, hemiGround: 0x5f8a4c, hemiIntensity: 0.95, sun: 0xffedc8, fill: 0xffe2b8,
    nightSky: 0x1a2450,
    skyTop: 0x3d8fe0, skyHorizon: 0xc4e8ff, nightPools: false, backdrop: "windmills", ambient: "leaves",
    floor: { a: "#6ebb40", b: "#62ae39", grid: "rgba(60,110,40,0.3)", lane: "rgba(226,194,128,0.94)", laneEdge: "rgba(128,92,44,0.6)", scatter: "grass" },
    band: { fill: "#2f97d6", streak: WHITE_STREAK, glint: 0xcff7ff, glintOpacity: 0.72, foam: 0xe4fffa, foamOpacity: 0.6, bridge: "timber", kind: "water" },
    tower: { enemy: "sand", player: "sand", platformEnemy: 0xd4cec2, platformPlayer: 0xd4cec2, plinth: 0x9a9388, battlement: 0xa8a092 },
    fencePost: 0x6e4a28, fenceRail: 0x7d5a36, standWall: 0x9c8a6a, standRoofEnemy: 0xc62828, standRoofPlayer: 0x2c55b8, tentWall: 0xe8e3d8, cornerPost: 0xb3a890,
    neon: null, lanterns: null, torch: 0xffa726,
    tree: { kind: "pine", trunk: 0x6e4a28, leafA: 0x3f8f45, leafB: 0x4ba14f }, rock: 0x8e9aa5, flowers: true,
  },
  // Firefly Marsh: a reedy marsh at dusk, a boardwalk and fishing huts on stilts.
  swamp: {
    id: "swamp",
    grade: { saturation: 1.05, contrast: 1.08, tint: [0.97, 1.03, 0.94], vignette: 0.4 },
    sky: 0x2c4a2e, apron: 0x2f4a26, far: 0x1c2f18, fieldSide: 0x4a5a2a, edging: 0x5b4a2a, drift: 0x3f6a33,
    fogNear: 24, fogFar: 56,
    hemiSky: 0xb8d9a8, hemiGround: 0x2a3a1c, hemiIntensity: 0.95, sun: 0xe8f0c8, fill: 0xa8c890,
    nightSky: 0x0f1a12,
    skyTop: 0x16301f, skyHorizon: 0x6f8f5a, nightPools: false, backdrop: "marsh", ambient: "fireflies",
    floor: { a: "#6c8f3a", b: "#5f8034", grid: "rgba(40,60,20,0.35)", lane: "rgba(96,86,54,0.88)", laneEdge: "rgba(70,60,30,0.5)", scatter: "pebbles" },
    band: { fill: "#2f5a3a", streak: "rgba(160,220,120,0.35)", glint: 0x9ef08a, glintOpacity: 0.5, foam: 0x8fe07a, foamOpacity: 0.3, bridge: "timber", kind: "water" },
    tower: { enemy: "moss", player: "moss", platformEnemy: 0x9aa27a, platformPlayer: 0x9aa27a, plinth: 0x6f7a55, battlement: 0x6f7a55 },
    fencePost: 0x3f2a16, fenceRail: 0x4a3018, standWall: 0x4a4a2a, standRoofEnemy: 0x7a1e14, standRoofPlayer: 0x1c3a6e, tentWall: 0x8a7a5a, cornerPost: 0x6a5a3a,
    neon: null, lanterns: [0x9dff5a, 0xfff176, 0x9dff5a], torch: 0x9dff5a,
    tree: { kind: "pine", trunk: 0x4a3a20, leafA: 0x2e6b32, leafB: 0x3a8a3c }, rock: 0x5a6a52, flowers: false,
  },
  // Pebble Lighthouse: a shingle shore at dusk, the sea, a striped lighthouse on the cliffs.
  bone: {
    id: "bone",
    grade: { saturation: 1.08, contrast: 1.06, tint: [1.03, 0.99, 1.0], vignette: 0.32 },
    sky: 0x6a7ab8, apron: 0x8a7a5a, far: 0x4a5a6a, fieldSide: 0x9c8a5c, edging: 0x8f7a55, drift: 0xc8b890,
    fogNear: 26, fogFar: 60,
    hemiSky: 0xf0e0f0, hemiGround: 0x5a4a3a, hemiIntensity: 1.0, sun: 0xffe0c0, fill: 0xd8c8f0,
    nightSky: 0x141a3a,
    skyTop: 0x2a3a7a, skyHorizon: 0xf0b48a, nightPools: false, backdrop: "lighthouse", ambient: "sand",
    floor: { a: "#b0a07d", b: "#a79775", grid: "rgba(120,100,60,0.3)", lane: "rgba(150,122,80,0.9)", laneEdge: "rgba(110,85,50,0.5)", scatter: "pebbles" },
    band: { fill: "#24608e", streak: "rgba(200,230,255,0.4)", glint: 0xd8f0ff, glintOpacity: 0.6, foam: 0xe8f6ff, foamOpacity: 0.45, bridge: "stone", kind: "water" },
    tower: { enemy: "bone", player: "bone", platformEnemy: 0xd3c7a6, platformPlayer: 0xd3c7a6, plinth: 0xa89a78, battlement: 0xa89a78 },
    fencePost: 0x6e5a3a, fenceRail: 0x7a6a4a, standWall: 0x8a7a5a, standRoofEnemy: 0x9a2a2a, standRoofPlayer: 0x2c3a8a, tentWall: 0xcbbc9a, cornerPost: 0xb3a890,
    neon: null, lanterns: [0xffe08a, 0xffc46b, 0xffe08a], torch: 0xffc46b,
    tree: { kind: "pine", trunk: 0x5a4a3a, leafA: 0x3a6a4a, leafB: 0x4a7a54 }, rock: 0xb8b0a0, flowers: false,
  },
  // Sledge Hill: a snowy hillside of cabins and pines, sledges and snowmen.
  snow: {
    id: "snow",
    grade: { saturation: 1.02, contrast: 1.04, tint: [0.97, 1.0, 1.05], vignette: 0.22 },
    sky: 0x9fc8e8, apron: 0xe8f0f6, far: 0xc8d8e8, fieldSide: 0x8c8a86, edging: 0x7a7268, drift: 0xf4f8fb,
    fogNear: 30, fogFar: 68,
    hemiSky: 0xe8f4ff, hemiGround: 0x8a9ab0, hemiIntensity: 1.05, sun: 0xfff6e8, fill: 0xd8e8ff,
    nightSky: 0x101a30,
    skyTop: 0x5f9ad0, skyHorizon: 0xe2eef8, nightPools: false, backdrop: "sledging", ambient: "snow",
    floor: { a: "#93a0af", b: "#8c99a9", grid: "rgba(150,170,190,0.3)", lane: "rgba(120,128,146,0.9)", laneEdge: "rgba(104,116,136,0.5)", scatter: "snow" },
    band: { fill: "#5fb5e0", streak: WHITE_STREAK, glint: 0xffffff, glintOpacity: 0.7, foam: 0xe8f4ff, foamOpacity: 0.5, bridge: "ice", kind: "water" },
    tower: { enemy: "grey", player: "grey", platformEnemy: 0xd8dde4, platformPlayer: 0xd8dde4, plinth: 0x8d93a4, battlement: 0x8d93a4 },
    fencePost: 0x5a4a3a, fenceRail: 0x6a5a4a, standWall: 0x8a8a8a, standRoofEnemy: 0xc62828, standRoofPlayer: 0x2c55b8, tentWall: 0xe8e3d8, cornerPost: 0xb3b8c0,
    neon: null, lanterns: [0xffe08a, 0xfff6e0, 0xffe08a], torch: 0xffa726,
    tree: { kind: "pine", trunk: 0x4a3a2a, leafA: 0x2f6b4a, leafB: 0x3a7f5a }, rock: 0x9aa5b0, flowers: false,
  },
  // Glass Kilns: glassmakers' kilns by night, a channel of molten glass.
  forge: {
    id: "forge",
    grade: { saturation: 1.12, contrast: 1.14, tint: [1.07, 0.97, 0.9], vignette: 0.45 },
    sky: 0x2a1410, apron: 0x2e2226, far: 0x160c0a, fieldSide: 0x3a3238, edging: 0x4a3a3a, drift: 0x3a2a2a,
    fogNear: 22, fogFar: 54,
    hemiSky: 0xffb090, hemiGround: 0x5a2c1e, hemiIntensity: 0.9, sun: 0xffcaa0, fill: 0xff8a5a,
    nightSky: 0x120806,
    skyTop: 0x14060a, skyHorizon: 0xc8501e, nightPools: false, backdrop: "kilns", ambient: "embers",
    floor: { a: "#5c5660", b: "#534d58", grid: "rgba(255,140,60,0.18)", lane: "rgba(146,104,80,0.86)", laneEdge: "rgba(255,120,40,0.35)", scatter: "embers" },
    band: { fill: "#ff6a1a", streak: "rgba(255,230,120,0.5)", glint: 0xffe08a, glintOpacity: 0.8, foam: 0xff9a3a, foamOpacity: 0.35, bridge: "stone", kind: "lava" },
    tower: { enemy: "dark", player: "dark", platformEnemy: 0x6a6470, platformPlayer: 0x6a6470, plinth: 0x84767e, battlement: 0x968890 },
    fencePost: 0x2a2226, fenceRail: 0x3a3236, standWall: 0x3a2a2a, standRoofEnemy: 0xd84e2a, standRoofPlayer: 0x2c55b8, tentWall: 0x4a3a3a, cornerPost: 0x3a3540,
    neon: { enemy: 0xff7a36, player: 0xffb04a }, lanterns: [0xff7a36, 0xff5340, 0xffb04a], torch: 0xff7a36,
    tree: { kind: "dead", trunk: 0x2a2226, leafA: 0x3a3236, leafB: 0x2a2226 }, rock: 0x4a4650, flowers: false,
  },
  // Lavender Fields: rows of lavender under a lilac evening, beehives, a stream.
  mystic: {
    id: "mystic",
    grade: { saturation: 1.12, contrast: 1.06, tint: [1.01, 0.98, 1.04], vignette: 0.3 },
    sky: 0x8a7ac8, apron: 0x5a5a7a, far: 0x5a5a8a, fieldSide: 0x6a5aa0, edging: 0x6a5a7a, drift: 0x8a7ab8,
    fogNear: 26, fogFar: 60,
    hemiSky: 0xd8c8ff, hemiGround: 0x3a2a5a, hemiIntensity: 1.0, sun: 0xf0e8ff, fill: 0xb890ff,
    nightSky: 0x1a1440,
    skyTop: 0x4a5ab8, skyHorizon: 0xf0c4d8, nightPools: false, backdrop: "lavender", ambient: "petals",
    floor: { a: "#7a6ab0", b: "#6e5ea4", grid: "rgba(200,180,255,0.2)", lane: "rgba(160,140,200,0.85)", laneEdge: "rgba(100,80,160,0.5)", scatter: "grass" },
    band: { fill: "#3a62b8", streak: "rgba(220,220,255,0.45)", glint: 0xe8e0ff, glintOpacity: 0.65, foam: 0xe0d8ff, foamOpacity: 0.4, bridge: "stone", kind: "water" },
    tower: { enemy: "marble", player: "marble", platformEnemy: 0xcfc4e0, platformPlayer: 0xcfc4e0, plinth: 0x8a7aa8, battlement: 0x8a7aa8 },
    fencePost: 0x6a4a30, fenceRail: 0x7a5a3a, standWall: 0x6a5a7a, standRoofEnemy: 0xc02a7a, standRoofPlayer: 0x3a5ad8, tentWall: 0xe8e0f0, cornerPost: 0x8a7a9a,
    neon: null, lanterns: [0xfff0b0, 0xd8b0ff, 0xfff0b0], torch: 0xffd27a,
    tree: { kind: "topiary", trunk: 0x5a4030, leafA: 0x5a7a48, leafB: 0x6a8a52 }, rock: 0xa8a0b0, flowers: false,
  },
  // Kite Workshop (the first arena): a timber yard where kites are built, a mill stream.
  workshop: {
    id: "workshop",
    grade: { saturation: 1.08, contrast: 1.06, tint: [1.05, 1.0, 0.92], vignette: 0.3 },
    sky: 0x8a6a4a, apron: 0x6a4a2a, far: 0x3a2a1a, fieldSide: 0x7a5a3a, edging: 0x9a6a3a, drift: 0x8a6a4a,
    fogNear: 26, fogFar: 60,
    hemiSky: 0xffe8c8, hemiGround: 0x5a3a1a, hemiIntensity: 1.0, sun: 0xfff0d0, fill: 0xffd8a0,
    nightSky: 0x1a1008,
    skyTop: 0x5a7ab0, skyHorizon: 0xf0c890, nightPools: false, backdrop: "kiteworks", ambient: "sand",
    floor: { a: "#b8925a", b: "#ad8850", grid: "rgba(80,50,20,0.35)", lane: "rgba(140,100,60,0.9)", laneEdge: "rgba(70,45,20,0.5)", scatter: "pebbles" },
    band: { fill: "#3a78b0", streak: WHITE_STREAK, glint: 0xd8f0ff, glintOpacity: 0.6, foam: 0xe8f4ff, foamOpacity: 0.4, bridge: "timber", kind: "water" },
    tower: { enemy: "sand", player: "sand", platformEnemy: 0xc0a070, platformPlayer: 0xc0a070, plinth: 0x8a6a3a, battlement: 0x8a6a3a },
    fencePost: 0x6a4a28, fenceRail: 0x7d5a36, standWall: 0x6a4a2a, standRoofEnemy: 0xb03a2a, standRoofPlayer: 0x2a5ab0, tentWall: 0xc8b090, cornerPost: 0x9a7a4a,
    neon: null, lanterns: [0xffc46b, 0xffe08a, 0xffb04a], torch: 0xffa726,
    tree: { kind: "pine", trunk: 0x5a3a1a, leafA: 0x6a8a3a, leafB: 0x7a9a4a }, rock: 0x8e8a80, flowers: false,
  },
  // Kite Festival (the top arena): a festival meadow of flags, stalls and kites in the sky.
  royal: {
    id: "royal",
    grade: { saturation: 1.1, contrast: 1.05, tint: [1.02, 1.0, 0.97], vignette: 0.22 },
    sky: 0x6aa8e8, apron: 0xd8d0c0, far: 0x8a9ab0, fieldSide: 0xc8c0b0, edging: 0xd9a93f, drift: 0xe0d8c8,
    fogNear: 32, fogFar: 72,
    hemiSky: 0xf0f6ff, hemiGround: 0x8a8070, hemiIntensity: 1.05, sun: 0xfff6e0, fill: 0xffe8c8,
    nightSky: 0x141a38,
    skyTop: 0x2f6fd0, skyHorizon: 0xdaeeff, nightPools: false, backdrop: "festival", ambient: "petals",
    floor: { a: "#89ac64", b: "#81a35c", grid: "rgba(160,140,110,0.3)", lane: "rgba(232,214,170,0.95)", laneEdge: "rgba(200,160,70,0.6)", scatter: "none" },
    band: { fill: "#2f7fd0", streak: WHITE_STREAK, glint: 0xcff7ff, glintOpacity: 0.7, foam: 0xd8fff8, foamOpacity: 0.45, bridge: "stone", kind: "water" },
    tower: { enemy: "marble", player: "marble", platformEnemy: 0xe8e0d0, platformPlayer: 0xe8e0d0, plinth: 0xbdb4a2, battlement: 0xbdb4a2 },
    fencePost: 0xb3a890, fenceRail: 0xc8b898, standWall: 0xd0c8b8, standRoofEnemy: 0xc62828, standRoofPlayer: 0x2c55b8, tentWall: 0xf0e8d8, cornerPost: 0xd9a93f,
    neon: null, lanterns: [0xffe08a, 0xfff6e0, 0xffd060], torch: 0xffd060,
    tree: { kind: "topiary", trunk: 0x6a4a2a, leafA: 0x3f8f45, leafB: 0x4ba14f }, rock: 0xcfc4ab, flowers: true,
  },
  // Penguin Bay: sea ice and igloos, penguins on the floes.
  ice: {
    id: "ice",
    grade: { saturation: 1.02, contrast: 1.05, tint: [0.95, 1.0, 1.07], vignette: 0.24 },
    sky: 0x5a8ac8, apron: 0xd0e4f4, far: 0x8ab0d8, fieldSide: 0x7a9ab8, edging: 0x6a8aa8, drift: 0xe8f4ff,
    fogNear: 30, fogFar: 68,
    hemiSky: 0xd8ecff, hemiGround: 0x5a7a9a, hemiIntensity: 1.0, sun: 0xfff6e8, fill: 0xc8e0ff,
    nightSky: 0x0a1428,
    skyTop: 0x2a5aa8, skyHorizon: 0xcce6fa, nightPools: false, backdrop: "penguins", ambient: "snow",
    floor: { a: "#8ba9c0", b: "#84a2b9", grid: "rgba(120,160,200,0.35)", lane: "rgba(200,218,236,0.9)", laneEdge: "rgba(90,130,170,0.5)", scatter: "snow" },
    band: { fill: "#a8dcf4", streak: "rgba(255,255,255,0.6)", glint: 0xffffff, glintOpacity: 0.8, foam: 0xffffff, foamOpacity: 0.4, bridge: "ice", kind: "ice" },
    tower: { enemy: "ice", player: "ice", platformEnemy: 0xe0f0fa, platformPlayer: 0xe0f0fa, plinth: 0x9ab8d0, battlement: 0x9ab8d0 },
    fencePost: 0x5a6a7a, fenceRail: 0x6a7a8a, standWall: 0x8aa0b8, standRoofEnemy: 0xc62828, standRoofPlayer: 0x2c55b8, tentWall: 0xe8f0f8, cornerPost: 0xb8d0e0,
    neon: null, lanterns: [0x9adcff, 0xffffff, 0x9adcff], torch: 0x9adcff,
    tree: { kind: "pine", trunk: 0x3a3a4a, leafA: 0x9ac8e0, leafB: 0xb0d8f0 }, rock: 0xb8ccd8, flowers: false,
  },
  // Treehouse Woods: big round trees with treehouses and rope bridges, a woodland stream.
  jungle: {
    id: "jungle",
    grade: { saturation: 1.12, contrast: 1.07, tint: [0.99, 1.03, 0.95], vignette: 0.34 },
    sky: 0x3a7a4a, apron: 0x2a5a2a, far: 0x163a1a, fieldSide: 0x5a4a2a, edging: 0x6a5a3a, drift: 0x2f7a3a,
    fogNear: 24, fogFar: 58,
    hemiSky: 0xc8f0c8, hemiGround: 0x1a3a1a, hemiIntensity: 1.0, sun: 0xfff2d8, fill: 0xa0e0a0,
    nightSky: 0x08140a,
    skyTop: 0x2a6a8a, skyHorizon: 0xa8e0b0, nightPools: false, backdrop: "treehouses", ambient: "leaves",
    floor: { a: "#5a9a3a", b: "#529032", grid: "rgba(30,70,20,0.35)", lane: "rgba(186,148,94,0.92)", laneEdge: "rgba(90,60,30,0.5)", scatter: "grass" },
    band: { fill: "#1f8a8a", streak: "rgba(200,255,240,0.45)", glint: 0xaaffee, glintOpacity: 0.6, foam: 0xc8fff0, foamOpacity: 0.4, bridge: "timber", kind: "water" },
    tower: { enemy: "moss", player: "moss", platformEnemy: 0xb0a880, platformPlayer: 0xb0a880, plinth: 0x7a7a55, battlement: 0x7a7a55 },
    fencePost: 0x4a3a1a, fenceRail: 0x5a4a2a, standWall: 0x5a4a2a, standRoofEnemy: 0xc62828, standRoofPlayer: 0x2c55b8, tentWall: 0xc8b890, cornerPost: 0x8a7a5a,
    neon: null, lanterns: [0xffe08a, 0x9dff5a, 0xffe08a], torch: 0xffa726,
    tree: { kind: "topiary", trunk: 0x6a4a2a, leafA: 0x3f8f45, leafB: 0x57a83f }, rock: 0x6a7a5a, flowers: true,
  },
  // Marble Run: a toy world by night, tall marble runs, a glowing track for a river.
  neon: {
    id: "neon",
    grade: { saturation: 1.15, contrast: 1.06, tint: [1.0, 0.98, 1.04], vignette: 0.32 },
    sky: 0x2c1247, apron: 0x2a1a44, far: 0x190b30, fieldSide: 0x8a7cc2, edging: 0x453e66, drift: 0x554b80,
    fogNear: 26, fogFar: 58,
    hemiSky: 0xcfe0ff, hemiGround: 0x3a2c58, hemiIntensity: 1.05, sun: 0xeef2ff, fill: 0xd8c2ff,
    nightSky: 0x120830,
    skyTop: 0x0a0420, skyHorizon: 0x6a2aa0, nightPools: false, backdrop: "marbles", ambient: "stars",
    floor: { a: "#8e95b6", b: "#868dae", grid: "rgba(150,175,205,0.28)", lane: "rgba(178,162,224,0.78)", laneEdge: "rgba(140,120,190,0.5)", scatter: "confetti" },
    band: { fill: "#262b42", streak: "rgba(150,160,220,0.28)", glint: 0xe08aff, glintOpacity: 0.5, foam: 0xb98aff, foamOpacity: 0.3, bridge: "gate", kind: "neon" },
    tower: { enemy: "pink", player: "blue", platformEnemy: 0xd2a8d8, platformPlayer: 0xaebeda, plinth: 0x8d93a4, battlement: 0x8d93a4 },
    fencePost: 0x2b2f48, fenceRail: 0x3a4060, standWall: 0x2e3352, standRoofEnemy: 0xa8236e, standRoofPlayer: 0x2c55b8, tentWall: 0x6a5f92, cornerPost: 0x3c3a5c,
    neon: { enemy: 0xff4fd8, player: 0x4f8aff }, lanterns: [0xff4fd8, 0x59d6ff, 0xb08aff], torch: 0xd96aff,
    tree: { kind: "topiary", trunk: 0x2f2a4a, leafA: 0x3d2f66, leafB: 0x4a3a7c }, rock: 0x6a628f, flowers: false,
  },
};

/**
 * Islamic edition, first look and shared base: the night spice souk that
 * the edition launched with, on an aubergine court. Every Islamic world
 * below starts from it.
 */
export const ARABIC_LOOK: ArenaLook = {
  ...LOOKS.neon,
  id: "souk",
  grade: { saturation: 1.1, contrast: 1.05, tint: [1.04, 1.0, 0.96], vignette: 0.3 },
  sky: 0x141a38, apron: 0x8a6f48, far: 0x241d3e, fieldSide: 0xa89870, edging: 0xc8a85c, drift: 0xb89a68,
  fogNear: 30, fogFar: 62,
  hemiSky: 0xcfd8ff, hemiGround: 0x4a3a58, hemiIntensity: 0.95, sun: 0xfff2d8, fill: 0xffe2b8,
  nightSky: 0x0a0e24,
  skyTop: 0x070a1e, skyHorizon: 0x3a3a78, nightPools: true, backdrop: "minaret", ambient: "fireflies",
  band: { fill: "#1460c8", streak: WHITE_STREAK, glint: 0xcff7ff, glintOpacity: 0.72, foam: 0xe8f4ff, foamOpacity: 0.45, bridge: "stone", kind: "water" },
  tower: { enemy: "sand", player: "sand", platformEnemy: 0xcfc4ab, platformPlayer: 0xcfc4ab, plinth: 0x9c8d74, battlement: 0x9c8d74 },
  fencePost: 0x6e4a28, fenceRail: 0x7d5a36, standWall: 0xb3a890, standRoofEnemy: 0xb02e22, standRoofPlayer: 0x2c55b8, tentWall: 0xe8e3d8, cornerPost: 0xb3a890,
  neon: null, lanterns: [0xffc46b, 0x5ad7c8, 0xffe08a], torch: 0xffc46b,
  tree: { kind: "palm", trunk: 0x8a6a3e, leafA: 0x3f8f45, leafB: 0x57a83f }, rock: 0x8e9aa5, flowers: true,
  islamic: {
    plaster: "#88687c", town: { plaster: "#a27e66", sand: "136,100,62", wear: "100,72,44" }, medallion: "rgba(26,163,160,0.12)", diamond: "rgba(184,92,56,0.10)", strap: "202,162,63",
    lane: "108,80,52", laneWear: "78,58,40", dome: 0x0e7c84, domeKing: 0x1aa3a0, emblem: 0xe8b948,
  },
};

const I = ARABIC_LOOK;
const tiles = (t: Partial<IslamicTiles>): IslamicTiles => ({ ...I.islamic!, ...t });

/**
 * The Islamic trophy trail: eleven worlds, each a palette over the shared
 * zellige court, domed towers and rosette floor emblems.
 */
export const ISLAMIC_LOOKS: Record<string, ArenaLook> = {
  souk: I,
  // Training Ground: a sunny whitewashed courtyard on honey sandstone.
  courtyard: {
    ...I, id: "courtyard",
    grade: { saturation: 1.12, contrast: 1.09, tint: [1.0, 1.0, 1.0], vignette: 0.22 },
    sky: 0x8fcbea, far: 0x6f9a52, apron: 0xb89868, fogNear: 42, fogFar: 88,
    hemiSky: 0xffffff, hemiGround: 0x8a7a5a, hemiIntensity: 0.98, sun: 0xfff6e0, fill: 0xfff0d0,
    nightSky: 0x1a2350, skyTop: 0x3a8ad8, skyHorizon: 0xd8eef8, nightPools: false, backdrop: "minaret", ambient: "petals", lanterns: [0xffd27a, 0x7fe3d6],
    band: { ...I.band, fill: "#2a8ee0" },
    islamic: tiles({ plaster: "#9e8a5d", town: { plaster: "#b7a17c", sand: "168,131,74", wear: "140,104,52" }, lane: "143,111,63", laneWear: "119,88,44", medallion: "rgba(26,163,160,0.24)", diamond: "rgba(184,92,56,0.18)", domeKing: 0x1aa3a0, dome: 0x2bb7b0 }),
  },
  // Palm Oasis: green tile and turquoise round a clear spring.
  oasis: {
    ...I, id: "oasis",
    grade: { saturation: 1.16, contrast: 1.09, tint: [0.98, 1.03, 1.0], vignette: 0.24 },
    sky: 0x9fe0dc, far: 0x4f8f4a, apron: 0xc9a870, fogNear: 42, fogFar: 88,
    hemiSky: 0xf2fff8, hemiGround: 0x6a7a4a, hemiIntensity: 0.98, sun: 0xfff8e0, fill: 0xe8ffe8,
    nightSky: 0x10304a, skyTop: 0x3aa0d0, skyHorizon: 0xd8f4ec, nightPools: false, backdrop: "oasis", ambient: "leaves", lanterns: [0xffe08a, 0x6fe0b0],
    band: { ...I.band, fill: "#1fb5b0", glint: 0xe0fff8, foam: 0xf0fffc },
    tree: { kind: "palm", trunk: 0x8a6a3e, leafA: 0x2f9a4a, leafB: 0x4cc05a },
    islamic: tiles({ plaster: "#7f9266", town: { plaster: "#aea380", sand: "162,128,72", wear: "136,104,52" }, lane: "138,109,61", laneWear: "116,88,44", medallion: "rgba(40,160,90,0.26)", diamond: "rgba(26,163,160,0.2)", dome: 0x2f9a5a, domeKing: 0x1aa38a, emblem: 0xe8c04a }),
  },
  // Sand Valley: hot ochre dunes round a terracotta court at noon.
  dunes: {
    ...I, id: "dunes",
    grade: { saturation: 1.1, contrast: 1.09, tint: [1.06, 1.0, 0.92], vignette: 0.26 },
    sky: 0xf2cf98, far: 0xd8a868, apron: 0xc89858, drift: 0xe0b878, fieldSide: 0xc8a070, fogNear: 42, fogFar: 88,
    hemiSky: 0xfff0d8, hemiGround: 0x9a7048, hemiIntensity: 0.98, sun: 0xffe8c0, fill: 0xffd8a8,
    nightSky: 0x2a1a38, skyTop: 0x5a9ad8, skyHorizon: 0xffe2b4, nightPools: false, backdrop: "dunes", ambient: "sand", lanterns: [0xffb050, 0xffe08a],
    band: { ...I.band, fill: "#2c9aa8" },
    tree: { kind: "palm", trunk: 0x7a5a32, leafA: 0x6a8a3a, leafB: 0x8aa048 },
    islamic: tiles({ plaster: "#a6836b", town: { plaster: "#c19c6b", sand: "170,126,72", wear: "130,88,44" }, medallion: "rgba(184,92,56,0.26)", diamond: "rgba(160,110,50,0.22)", lane: "144,107,61", laneWear: "110,75,37", dome: 0xc0703a, domeKing: 0xd08a3a, emblem: 0xf0c050 }),
  },
  // Copper Citadel: copper-brown stone, copper domes, a molten copper channel.
  copper: {
    ...I, id: "copper",
    grade: { saturation: 1.12, contrast: 1.08, tint: [1.07, 0.98, 0.92], vignette: 0.36 },
    sky: 0x3a1c22, far: 0x2a1418, apron: 0x5a3228, fieldSide: 0x7a4a38, edging: 0xb87333, drift: 0x6a3a2a, fogNear: 26, fogFar: 58,
    hemiSky: 0xffd8c0, hemiGround: 0x6a3424, hemiIntensity: 0.95, sun: 0xffd0a0, fill: 0xff9a6a,
    nightSky: 0x1a0a10, skyTop: 0x12060a, skyHorizon: 0x8a3020, nightPools: true, backdrop: "forge", ambient: "embers", lanterns: [0xff8a3a, 0xffc46b], torch: 0xff7a2a,
    band: { fill: "#d9642a", streak: "rgba(255,210,120,0.6)", glint: 0xffe0a0, glintOpacity: 0.8, foam: 0xffb060, foamOpacity: 0.5, bridge: "stone", kind: "lava" },
    tower: { ...I.tower, enemy: "dark", player: "dark", platformEnemy: 0x8a5a48, platformPlayer: 0x8a5a48, plinth: 0x8a5e52, battlement: 0x9e7466 },
    tree: { kind: "dead", trunk: 0x4a2a20, leafA: 0x5a3a2a, leafB: 0x5a3a2a }, flowers: false,
    islamic: tiles({ plaster: "#936c45", town: { plaster: "#9c7d59", sand: "142,96,62", wear: "100,62,36" }, medallion: "rgba(184,90,40,0.18)", diamond: "rgba(120,50,30,0.14)", lane: "112,74,46", laneWear: "80,50,28", dome: 0xb87333, domeKing: 0xd08840, emblem: 0xe89048 }),
  },
  // Andalusian Gardens: ivory arcades, a warm stone court, green-and-blue tile bands, cypresses.
  andalus: {
    ...I, id: "andalus",
    grade: { saturation: 1.14, contrast: 1.09, tint: [0.99, 1.02, 1.01], vignette: 0.24 },
    sky: 0xa8d8f0, far: 0x3f7a44, apron: 0xb8a078, fogNear: 42, fogFar: 88,
    hemiSky: 0xf8fff8, hemiGround: 0x5a7048, hemiIntensity: 0.98, sun: 0xfff6e8, fill: 0xf0fff0,
    nightSky: 0x142848, skyTop: 0x4a9ae0, skyHorizon: 0xe2f2fa, nightPools: false, backdrop: "alhambra", ambient: "petals", lanterns: [0xfff0b0, 0x8fe0c0],
    band: { ...I.band, fill: "#3aa0d8" },
    tree: { kind: "pine", trunk: 0x5a4028, leafA: 0x2a6a38, leafB: 0x357a42 },
    islamic: tiles({ plaster: "#978a7d", town: { plaster: "#aba18a", sand: "160,127,71", wear: "136,104,52" }, lane: "136,108,60", laneWear: "116,88,44", medallion: "rgba(40,130,70,0.26)", diamond: "rgba(40,90,170,0.22)", dome: 0x2a7a4a, domeKing: 0x2a8a6a, emblem: 0xdcb040 }),
  },
  // Artisans' House: an olive-wood court with brass inlay.
  artisans: {
    ...I, id: "artisans",
    // A neutral light, so the olive court reads olive and not honey beside the Training Ground.
    grade: { saturation: 1.08, contrast: 1.09, tint: [1.0, 1.0, 0.98], vignette: 0.3 },
    sky: 0xd8b888, far: 0x7a5a38, apron: 0x8a6440, fieldSide: 0x9a7650, fogNear: 42, fogFar: 88,
    hemiSky: 0xfff4e4, hemiGround: 0x6a4a30, hemiIntensity: 0.98, sun: 0xfff4e0, fill: 0xffecd0,
    nightSky: 0x2a1c20, skyTop: 0x6a8ac0, skyHorizon: 0xf4d8a8, nightPools: false, backdrop: "minaret", ambient: "none", lanterns: [0xffc46b, 0xffe08a],
    band: { ...I.band, fill: "#2a7ab8" },
    tree: { kind: "topiary", trunk: 0x5a3a20, leafA: 0x5a7a38, leafB: 0x6a8a40 },
    islamic: tiles({ plaster: "#8f8f5b", town: { plaster: "#b9a179", sand: "168,124,70", wear: "124,88,44" }, medallion: "rgba(140,90,40,0.26)", diamond: "rgba(202,162,63,0.26)", lane: "143,105,60", laneWear: "105,75,37", dome: 0xc9a04a, domeKing: 0xd8b050, emblem: 0xc9a04a }),
  },
  // Alhambra Palace: a rose court, deep red and gold, royal domes.
  alhambra: {
    ...I, id: "alhambra",
    grade: { saturation: 1.12, contrast: 1.09, tint: [1.04, 0.99, 0.98], vignette: 0.26 },
    sky: 0x9cc8ec, far: 0x5a7a4a, apron: 0xc8a888, fogNear: 42, fogFar: 88,
    hemiSky: 0xfff8f0, hemiGround: 0x7a5a50, hemiIntensity: 0.98, sun: 0xfff2e0, fill: 0xffe8e0,
    nightSky: 0x201838, skyTop: 0x3a80d8, skyHorizon: 0xf8dccb, nightPools: false, backdrop: "alhambra", ambient: "petals", lanterns: [0xffd27a, 0xff9a8a],
    band: { ...I.band, fill: "#2a86d8" },
    tower: { ...I.tower, enemy: "marble", player: "marble", platformEnemy: 0xe8d8c8, platformPlayer: 0xe8d8c8 },
    tree: { kind: "pine", trunk: 0x5a4028, leafA: 0x2a6a38, leafB: 0x357a42 },
    islamic: tiles({ plaster: "#a48489", town: { plaster: "#b49c8b", sand: "161,127,72", wear: "136,104,52" }, lane: "137,108,61", laneWear: "116,88,44", medallion: "rgba(170,40,40,0.22)", diamond: "rgba(202,162,63,0.28)", dome: 0xb8923a, domeKing: 0xd8aa3a, emblem: 0xe8b948 }),
  },
  // Atlas Peaks: snowbound kasbah, a slate court, cedar forest.
  atlas: {
    ...I, id: "atlas",
    grade: { saturation: 1.06, contrast: 1.09, tint: [0.97, 1.0, 1.05], vignette: 0.24 },
    sky: 0xcfe4f4, far: 0xe8f0f8, apron: 0xd8e2ec, drift: 0xf4f8fc, fieldSide: 0xb8c4d0, fogNear: 42, fogFar: 88,
    hemiSky: 0xf4faff, hemiGround: 0x8a9ab0, hemiIntensity: 0.98, sun: 0xf8fbff, fill: 0xe8f0ff,
    nightSky: 0x1a2848, skyTop: 0x5a90d0, skyHorizon: 0xeef6fc, nightPools: false, backdrop: "ice", ambient: "snow", lanterns: [0xffe0a0, 0x9fd8ff],
    band: { fill: "#8fd0f0", streak: WHITE_STREAK, glint: 0xffffff, glintOpacity: 0.8, foam: 0xffffff, foamOpacity: 0.6, bridge: "stone", kind: "ice" },
    tower: { ...I.tower, enemy: "grey", player: "grey", platformEnemy: 0xc8d0da, platformPlayer: 0xc8d0da, plinth: 0x8a94a4, battlement: 0x8a94a4 },
    tree: { kind: "pine", trunk: 0x4a3a2a, leafA: 0x2a5a48, leafB: 0x356a52 }, flowers: false,
    islamic: tiles({ plaster: "#878b94", town: { plaster: "#97a2af", sand: "196,206,220", wear: "140,150,170" }, medallion: "rgba(40,110,190,0.24)", diamond: "rgba(26,163,160,0.2)", lane: "108,116,132", laneWear: "84,92,108", dome: 0x2a6ab0, domeKing: 0x3a88c8, emblem: 0xd8c070 }),
  },
  // Pomegranate Orchards (بساتين الرمّان; the id stays): a mauve rose court and orchard green.
  ghouta: {
    ...I, id: "ghouta",
    grade: { saturation: 1.16, contrast: 1.09, tint: [1.02, 1.01, 0.99], vignette: 0.24 },
    sky: 0xb0dcf0, far: 0x4a8a3a, apron: 0xb89a70, fogNear: 42, fogFar: 88,
    hemiSky: 0xfff8fa, hemiGround: 0x6a7a48, hemiIntensity: 0.98, sun: 0xfff4e8, fill: 0xffeef0,
    nightSky: 0x241a3a, skyTop: 0x4a9ad8, skyHorizon: 0xf8e2ea, nightPools: false, backdrop: "oasis", ambient: "petals", lanterns: [0xffb0c8, 0xffe08a],
    band: { ...I.band, fill: "#2aa0c8" },
    tree: { kind: "topiary", trunk: 0x6a4a2a, leafA: 0x3f8f3a, leafB: 0x58a84a },
    islamic: tiles({ plaster: "#a7819c", town: { plaster: "#b19d93", sand: "159,126,71", wear: "136,104,52" }, lane: "135,107,60", laneWear: "116,88,44", medallion: "rgba(200,70,110,0.24)", diamond: "rgba(60,140,60,0.22)", dome: 0x3a8a5a, domeKing: 0xc05a7a, emblem: 0xe0b048 }),
  },
  // Moonlit Medina: the legendary night city of lanterns and gold, on indigo tile.
  medina: {
    ...I, id: "medina",
    grade: { saturation: 1.15, contrast: 1.07, tint: [1.0, 0.98, 1.05], vignette: 0.36 },
    sky: 0x0c0f2a, far: 0x14163a, apron: 0x4a3e5a, fieldSide: 0x6a6088, edging: 0xcaa23f, drift: 0x5a4e70, fogNear: 26, fogFar: 58,
    hemiSky: 0xc8d0ff, hemiGround: 0x2a2448, hemiIntensity: 0.9, sun: 0xe8ecff, fill: 0xb8a8ff,
    nightSky: 0x06081a, skyTop: 0x03051a, skyHorizon: 0x2a2a6a, nightPools: true, backdrop: "minaret", ambient: "fireflies", lanterns: [0xffc46b, 0xffe08a, 0x9fd8ff, 0xff9ac0], torch: 0xffd27a,
    band: { fill: "#1a2a78", streak: "rgba(180,200,255,0.4)", glint: 0xffe8a0, glintOpacity: 0.7, foam: 0xc8d0ff, foamOpacity: 0.35, bridge: "stone", kind: "water" },
    tower: { ...I.tower, platformEnemy: 0xb8b0c8, platformPlayer: 0xb8b0c8, plinth: 0x7a7090, battlement: 0x7a7090 },
    islamic: tiles({ plaster: "#746b94", town: { plaster: "#857d9a", sand: "176,158,116", wear: "128,112,76" }, medallion: "rgba(60,50,150,0.16)", diamond: "rgba(202,162,63,0.2)", lane: "176,158,116", laneWear: "128,112,76", dome: 0xcaa23f, domeKing: 0xe8c050, emblem: 0xf0c848 }),
  },
};

/** Per-look stage palette overrides (the rest derive from the look). */
const STAGE_OVERRIDES: Record<string, Partial<StagePalette>> = {
  meadow: { bankNear: "#85734d", bankFar: "#d6c08a" },
  swamp: { bankNear: "#4a4630", bankFar: "#8a8458", awning: 0xe0d6b8 },
  bone: { bankNear: "#6a5a48", bankFar: "#b0a07d" },
  snow: { bankNear: "#c8dcec", bankFar: "#a2afbe" },
  forge: { bankNear: "#28201f", bankFar: "#4a4246", awning: 0x3a3236, kerb: 0x4a4246 },
  mystic: { bankNear: "#3a2c62", bankFar: "#6a5a9a", awning: 0xd8ccf0 },
  workshop: { bankNear: "#6a4c2c", bankFar: "#b8925a" },
  royal: { bankNear: "#8a7a5a", bankFar: "#b4ac88", awning: 0xfff6e0, kerb: 0xd8ccb0 },
  ice: { bankNear: "#cfe2f2", bankFar: "#98b4ca" },
  jungle: { bankNear: "#5a4a2a", bankFar: "#b09a62" },
  neon: { bankNear: "#6a7092", bankFar: "#9298ba", awning: 0xe8e6f6, kerb: 0x4a4670 },
  courtyard: { bankNear: "#9a7e52", bankFar: "#b7a17c" },
  souk: { bankNear: "#86684a", bankFar: "#a27e66" },
  copper: { bankNear: "#6a4030", bankFar: "#9c7d59", awning: 0xf0d8b8 },
  medina: { bankNear: "#5a5078", bankFar: "#857d9a" },
};

function tintHex(hex: number, f: number): number {
  const ch = (sh: number): number => Math.min(255, Math.round(((hex >> sh) & 255) * f));
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}

/** The look's stage palette: its own, or one derived from its colours. */
export function stagePalette(look: ArenaLook): StagePalette {
  if (look.stage) return look.stage;
  const islamic = !!look.islamic;
  return {
    kerb: islamic ? tintHex(look.edging, 0.95) : look.cornerPost,
    awning: 0xf3ead6,
    bankNear: "#85734d",
    bankFar: "#d6c08a",
    crowdTeamShare: 0.42,
    ...(STAGE_OVERRIDES[look.id] ?? {}),
  };
}

// Every look carries its stage palette.
for (const look of [...Object.values(LOOKS), ...Object.values(ISLAMIC_LOOKS)]) {
  look.stage = stagePalette(look);
}

/** Which Islamic world each trophy-road arena is staged in. */
const ISLAMIC_ARENA_TO_LOOK: Record<string, string> = {
  "training-camp": "courtyard",
  "goblin-stadium": "oasis",
  "bone-pit": "dunes",
  "barbarian-bowl": "souk",
  "pekka-playhouse": "copper",
  "spell-valley": "andalus",
  "builders-workshop": "artisans",
  "royal-arena": "alhambra",
  "frozen-peak": "atlas",
  "jungle-arena": "ghouta",
  "legendary-peak": "medina",
};

/**
 * Which Classic place each trophy-trail arena is staged in (S06): our own
 * order, up from the kite workshop to the kite festival. The arena ids are
 * what saves, replays and friend games keep, so they never change; only
 * the place each one shows did.
 */
const ARENA_TO_LOOK: Record<string, string> = {
  "training-camp": "workshop",
  "goblin-stadium": "bone",
  "bone-pit": "meadow",
  "barbarian-bowl": "mystic",
  "pekka-playhouse": "swamp",
  "spell-valley": "jungle",
  "builders-workshop": "forge",
  "royal-arena": "ice",
  "frozen-peak": "neon",
  "jungle-arena": "snow",
  "legendary-peak": "royal",
};

export function lookForArena(arenaId: string, islamic = false): ArenaLook {
  if (islamic) return ISLAMIC_LOOKS[ISLAMIC_ARENA_TO_LOOK[arenaId] ?? "souk"] ?? ARABIC_LOOK;
  return LOOKS[ARENA_TO_LOOK[arenaId] ?? "workshop"] ?? LOOKS.workshop;
}
