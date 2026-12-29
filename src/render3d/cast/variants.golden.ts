/**
 * The Golden Age edition's cast: an overlay for every Classic humanoid the
 * edition shows (turban helmets, keffiyeh-style hoods, scimitars, sashes,
 * the edition palette of turquoise, gold, sand and cream) and the edition's
 * own humanoids from characters3d.ts's ISLAMIC_BUILDERS: the Musket Bearer,
 * Duelist, War Drummer, Alchemist, Cataphract, Thunder Horseman, Militia,
 * Bombardier, Treasure Digger and Camel Raider, each mirroring what it
 * wears and carries today. Respectful: no religious symbols on units.
 *
 * The Giant (war elephant), Balloon (fire kite) and the other animals are
 * creatures (not humanoids) and stay with the creature rigs.
 */
import * as THREE from "three";
import { THEME } from "../theme";
import { ball, beard, box, cap, capelet, cone, crown, cyl, dressTeamFront, drape, headband, helmWrap, inHand, musket, pack, quiver, scimitar, tabard, teamFront, torus, turban, turbanHelmet, x, HEAD_TOP, HEAD_Y } from "./props";
import { SWARM_HEAD_SCALE } from "./rules";
import type { Paint, Variant } from "./types";

const TURQ = THEME.turquoise;
const GOLD = THEME.goldLight;
const SAND = 0xe8d5a8;
const CREAM = 0xf5f0e6;
const STEEL = 0xc3ccd6;
/** The lightning thrower's crest of hair. */
const LIGHTNING = 0xffd84a;
/** The duelist's darker helm. */
const GUNMETAL = 0x6b7382;
const BRONZE = 0xb8823a;
const EMERALD = 0x1f9e6a;
const PLUM = 0x7a2a6a;
/** A veil's sand silk: warm and below the bloom threshold, never a white board. */
const VEIL = 0xd6bc86;

/**
 * The sides and back of a FULL head cover, in `cloth`: a shell round the
 * sides and the back that frames the face and leaves it open, down to the
 * shoulders with a hem (gold by default), and a collar round the neck,
 * below the chin in front. (The robed rig's bun, low at the nape under
 * it, takes the cover's colour: Variant.hairBack, see BUN below.)
 */
const coverSides = (cloth: Paint, hem: Paint = GOLD): ReturnType<typeof x>[] => {
  // From +36 degrees round the back to -36: the face, between the cheeks, stays open
  // (round 11: from 41, the packs' side locks showed down one cheek).
  const arc: [number, number] = [0.62, Math.PI * 2 - 0.62];
  return [
    x("head", cloth, () => drape({ top: HEAD_Y + 0.2, bottom: 1.3, rx: [0.57, 0.63], rz: [0.55, 0.62], z: -0.02, arc, thick: 0.05, seg: 14, rows: 4, belly: 0.05 })),
    x("head", hem, () => drape({ top: 1.36, bottom: 1.28, rx: [0.645, 0.65], rz: [0.635, 0.64], z: -0.02, arc, thick: 0.05, seg: 14, rows: 1 })),
    // The collar: high round the back of the neck (the nape), and lower in
    // front, under the chin, so from the battle camera above it never lies
    // across the mouth (a dark collar there read as a beard).
    x("head", cloth, () => drape({ top: 1.46, bottom: 1.26, rx: [0.44, 0.52], rz: [0.42, 0.5], z: -0.02, arc: [0.9, Math.PI * 2 - 0.9], seg: 12, rows: 1, thick: 0.05 })),
    x("head", cloth, () => drape({ top: 1.35, bottom: 1.21, rx: [0.42, 0.5], rz: [0.36, 0.44], z: -0.04, arc: [-0.95, 0.95], seg: 6, rows: 1, thick: 0.05 })),
  ];
};

/**
 * The robed rig wears its hair in a bun low at the nape, below any head
 * cover, and the rogue rig's hair reaches the nape too. A swatch both rigs
 * leave unused, painted the cover's colour and named as the hairBack, wraps
 * the hair at the back in the same cloth (the brows keep their colour).
 */
const BUN = "7,3";

/**
 * A FULL head cover (S62; every Golden Age woman, modest dress): a cap over
 * the crown down to the brow and the sides and back of coverSides. No hair
 * shows at the front, the sides or the back. Round 11: the cap's front edge
 * comes down past the packs' fringe (it stopped above it, and a band of hair
 * showed over the brows) to just above the middle of the brows, and each
 * woman's hair at the back of the head takes her cover's colour (hairBack),
 * so none shows at the nape (goldenOutfits.test.ts measures both). Its side (TOP-THIRD RULE) is a
 * plain team band round it (`team: "band"`, under the bow princess's
 * circlet), or the cap itself in team cloth (`"crown"`, the swordswoman's),
 * or a turban over it (`"none"`: the war drummer's turban carries her side).
 * The bow princess and the duchess wear the sand silk; the other women each
 * wear their own colour, so they do not look alike in a squint. Only cloth
 * and a band: no sign.
 */
const headCover = (cloth: Paint = VEIL, team: "band" | "crown" | "none" = "band", hem: Paint = GOLD): ReturnType<typeof x>[] => [
  team === "crown"
    ? x("head", "team", () => cap(0.57, 0.575, 0, HEAD_Y + 0.03, -0.01, 1.0), { cloth: true })
    : x("head", cloth, () => cap(0.57, 0.575, 0, HEAD_Y + 0.03, -0.01, 1.0)),
  ...coverSides(cloth, hem),
  ...(team === "band" ? [headband("team", 2.04, 2.3, 0.58, 0.44)] : []),
];

/** The archers' head cover: a sage green (their own colour; sand silk is the bow princess's). */
const SAGE = 0x8fae7a;
/** The swordswoman's head cover: the brown of her leather. */
const LEATHER = 0x8a6a4a;
/** The firecracker's head cover: a deep teal. */
const DEEP_TEAL = 0x2b6f6a;
/** The engineer's head cover (round 11): an olive. */
const OLIVE = 0x7a7a3a;

/**
 * The archers' quiver, slung high over the left shoulder (the bow is held
 * out on the right) so three arrows stand out beside the head, where the
 * battle camera sees them (the usual quiver hides behind a full head
 * cover): an archer's outline, and not the bow princess's, who wears the
 * same cover on the same figure (S02 squint).
 */
const slungQuiver = (leather: number, fletch: number, shaft: number): ReturnType<typeof x>[] => {
  // Leaning out to the left as it rises (0.6 rad about z): (-sin, cos).
  const [dx, dy] = [-Math.sin(0.6), Math.cos(0.6)];
  const at = (t: number, side = 0): [number, number] => [-0.46 + dx * t + dy * side, 1.5 + dy * t - dx * side];
  const out = [x("chest", leather, () => cyl(0.15, 0.13, 0.8, ...at(0), -0.42, 8, 0, 0.6))];
  for (const [side, t] of [[-0.08, 0.58], [0.08, 0.62], [0.0, 0.7]] as const) {
    const [sx, sy] = at(t, side);
    out.push(x("chest", shaft, () => cyl(0.03, 0.03, 0.3, sx, sy, -0.43, 5, 0, 0.6)));
    const [fx, fy] = at(t + 0.22, side);
    out.push(x("chest", fletch, () => cone(0.095, 0.26, fx, fy, -0.43, 0.6, 0, 4)));
  }
  return out;
};

/** A bow arc in the shooting hand, out past the shoulders (`r` its radius). */
const bowArc = (r = 0.64): THREE.BufferGeometry =>
  new THREE.TorusGeometry(r, 0.05, 5, 16, Math.PI * 0.85).rotateZ(Math.PI * 0.575).rotateY(Math.PI / 2).translate(0, 0.15, -0.2);

/**
 * The bow princess's robe: a royal violet (her own colour block; the archers
 * wear turquoise under their sage cover). Clear of every team hue family.
 */
const ROYAL_VIOLET = 0x6a3aac;
/** Her head cover: a pale lavender silk over the violet (the archers' is sage; the duchess keeps the sand silk). */
const LAVENDER = 0xc9b6e4;

/**
 * The bow princess's cover falls on over her shoulders round the sides and
 * the back, flaring like a short cloak (open in front, over her arms): her
 * own outline at a squint, wider at the shoulders than the archers' (whose
 * quiver stands up behind instead). Its broad hem is her side's colour, so
 * from behind her side shows on the veil as well as on her head band.
 */
const shoulderVeil = (cloth: number): ReturnType<typeof x>[] => [
  x("chest", cloth, () => drape({ top: 1.4, bottom: 1.1, rx: [0.56, 0.8], rz: [0.52, 0.71], z: -0.05, arc: [1.05, Math.PI * 2 - 1.05], thick: 0.05, seg: 16, rows: 3, belly: 0.04 })),
  x("chest", "team", () => drape({ top: 1.12, bottom: 0.98, rx: [0.8, 0.84], rz: [0.71, 0.74], z: -0.05, arc: [1.05, Math.PI * 2 - 1.05], thick: 0.05, seg: 16, rows: 1 }), { cloth: true }),
];

export const GOLDEN: Record<string, Variant> = {
  // ------------------------------------------------ overlays of the Classic roster
  knight: {
    file: "knight",
    skin: 0xc68a5e,
    scale: 0.92,
    props: ["Knight_Cape", "Round_Shield"],
    team: /Cape/,
    paint: { "0,1": "team", "1,0": 0x3a2a20, "3,0": 0xb4c0d0, "7,0": 0xd3dcea, "5,1": GOLD },
    extras: [...turbanHelmet(STEEL, "team", GOLD), ...scimitar(), ...beard(0x3a2a20, 0.55)],
    idle: "Idle",
    walk: "Walking_A",
    attack: "1H_Melee_Attack_Slice_Diagonal",
    move: "slice",
    strike: 0.42,
    back: ["spiked steel turban helmet over a team wrap", "curved scimitar held out", "round shield", "team cape"],
  },
  archers: {
    file: "rogue",
    scale: 1.0,
    props: ["Rogue_Cape"],
    team: /Cape/,
    // Dark brows (the hair swatch; the hair itself is under the cover).
    paint: { "1,0": 0x4a3020, "0,1": TURQ, "1,1": "team", [BUN]: SAGE },
    hairBack: BUN,
    extras: [
      // A full head cover in sage green (no hair shows), its side on the cap
      // over the crown (team cloth, no ring): the bow princess wears hers on a
      // band, and the same band made the two alike in a squint.
      ...headCover(SAGE, "crown", CREAM),
      ...slungQuiver(0x6b4a32, CREAM, 0x8a5a2e),
      inHand(0x8a5a2e, bowArc),
      inHand(CREAM, () => box(0.02, 1.12, 0.02, 0, 0.15, 0.24)),
    ],
    idle: "Idle",
    walk: "Walking_A",
    attack: "1H_Ranged_Shoot",
    move: "bow",
    strike: 0.3,
    back: ["sage green head cover down to the shoulders, team on the crown", "quiver high over the left shoulder, arrows beside the head", "bow"],
  },
  valkyrie: {
    file: "rogue",
    scale: 1.02,
    // سيّافة is a swordswoman: a great sword held in both hands for her spin,
    // not the axe the Axe Bearer (حامل الفأس) carries, nor the Duelist's
    // twin scimitars; and a plain headscarf with no cord ring (that reads
    // as a man's agal).
    props: ["Rogue_Cape", "knight:2H_Sword"],
    team: /Cape/,
    paint: { "1,0": 0x4a3020, "0,1": 0x8a6a4a, "1,1": "team", [BUN]: LEATHER },
    hairBack: BUN,
    // A full head cover in the brown of her leather (no hair shows), its side
    // on a broad flat band (no thin cord ring: that reads as a man's agal).
    extras: [...headCover(LEATHER, "band", 0xffa21e)],
    idle: "2H_Melee_Idle",
    walk: "Walking_A",
    attack: "2H_Melee_Attack_Spin",
    move: "whirl",
    strike: 0.45,
    back: ["leather brown head cover down to the shoulders with a team band, an orange hem", "great sword held out"],
  },
  prince: {
    file: "knight",
    scale: 0.74,
    props: ["Knight_Cape"],
    team: /Cape/,
    paint: { "0,1": "team", "3,0": 0xe8c25a, "7,0": 0xf6dc8a, "1,0": 0x3a2a20 },
    extras: [
      ...turban(GOLD, "team", HEAD_TOP - 0.18, 0.5, EMERALD),
      x("head", CREAM, () => ball(0.1, 0, HEAD_TOP + 0.3, 0.3, 1, 2.2, 1, 8)),
      inHand(0x8a5a2e, () => cyl(0.05, 0.06, 2.3, 0, 0.75, 0, 8)),
      inHand(0xd8e2ec, () => cone(0.11, 0.42, 0, 2.05, 0, 0, 0, 8)),
      inHand(CREAM, () => box(0.02, 0.24, 0.36, 0, 1.6, -0.2)),
    ],
    mount: { kind: "horse", coat: CREAM, mane: SAND, hoof: 0x4a3a2e, cloth: "team", seat: 1.42, seatZ: -0.05, size: 1.3 },
    idle: "Idle",
    walk: "2H_Melee_Idle",
    attack: "1H_Melee_Attack_Stab",
    move: "thrust",
    strike: 0.4,
    back: ["gold turban with a team band and an aigrette", "long lance", "cream horse under a team saddle cloth"],
  },
  princess: {
    file: "rogue",
    scale: 0.95,
    props: ["Rogue_Cape"],
    team: /Cape/,
    // Round 10: parted from the archers at a squint (they measured 0.81, the
    // closest pair): her own colour block, a royal violet robe under a pale
    // lavender head cover (they wear turquoise under sage), a bigger gold
    // crown standing up on her cover, and a bigger bow in gold where theirs
    // is brown wood. Her head cover is as full as before: only its colour changed.
    paint: { "1,0": 0x4a3020, "0,1": ROYAL_VIOLET, "1,1": "team", [BUN]: LAVENDER },
    hairBack: BUN,
    // Full hair cover (S62): the crown sits up on the sand silk that covers her hair.
    extras: [
      ...crown(GOLD, 0.42, HEAD_TOP + 0.06, EMERALD),
      ...headCover(LAVENDER),
      ...shoulderVeil(LAVENDER),
      inHand(GOLD, () => bowArc(0.76)),
    ],
    idle: "Idle",
    walk: "Walking_A",
    attack: "1H_Ranged_Shoot",
    move: "bow",
    strike: 0.3,
    back: ["big gold crown on a team band", "pale lavender head cover down to the shoulders, gold hem", "royal violet robe", "big gold bow"],
  },
  executioner: {
    file: "barbarian",
    scale: 1.0,
    props: ["Barbarian_Cape", "2H_Axe"],
    team: /Cape/,
    paint: { "0,1": 0x3a3f4a, "1,1": 0x3a3f4a, "7,0": 0x2e2a2a, "1,0": 0x2e2a2a },
    propPaint: { "2,2": 0x6a4a3a },
    // A period turban (S62) in the hood's dark cloth: wound rolls on a crown,
    // no drape down the neck and no cord ring, so حامل الفأس never looks like a
    // man in today's Gulf head cloth and cord. Its side on the middle roll.
    extras: [...turban(0x3a2f2a, "team", HEAD_TOP - 0.2, 0.5)],
    idle: "2H_Melee_Idle",
    walk: "Walking_A",
    attack: "2H_Melee_Attack_Spin",
    move: "hurl",
    strike: 0.45,
    back: ["dark wound turban with a team band", "double axe held out"],
  },
  "electro-wizard": {
    file: "mage",
    scale: 1.0,
    props: ["Mage_Cape"],
    team: /Cape/,
    // A lightning-yellow crest (it was pale cream): with the team band on every
    // Golden head, the pale crest made him the archers' twin on the squint sheet.
    paint: { "0,1": 0x2b2f3a, "1,1": 0x2b2f3a, "7,1": 0x1b1d24, "5,0": GOLD, "1,0": LIGHTNING, "2,1": "team" },
    extras: [
      ...[-0.25, 0, 0.25].map((sx) => x("head", LIGHTNING, () => cone(0.13, 0.5, sx, HEAD_TOP + 0.05, -0.3, -sx * 0.5, -0.9, 6))),
      // His side on a band high round the crown, at the crest's foot (the other
      // head bands sit at the brow: that made him their twin in a squint).
      headband("team", 2.08, 2.34, 0.51, 0.36),
      x("chest", GOLD, () => torus(0.42, 0.06, 0, 1.0, 0, Math.PI / 2, 16)),
      inHand(0x45e0ff, () => ball(0.14, 0, 0.2, 0, 1, 1, 1, 8)),
      inHand(0x45e0ff, () => ball(0.14, 0, 0.2, 0, 1, 1, 1, 8), true),
    ],
    idle: "Idle",
    walk: "Walking_A",
    attack: "Spellcast_Shoot",
    move: "cast",
    strike: 0.45,
    back: ["lightning-yellow crest of hair swept back out of a team band round the crown", "a crackling orb in each hand", "gold sash"],
  },
  "ice-wizard": {
    file: "mage",
    scale: 0.9,
    props: ["Mage_Cape"],
    team: /Cape/,
    paint: { "0,1": 0xbfe9f5, "1,1": 0xd8f3fb, "7,1": 0x7cc6d8, "5,0": CREAM, "1,0": 0xf2f8ff, "2,1": "team" },
    extras: [...turban(CREAM, "team", HEAD_TOP - 0.18, 0.5, 0x7df9ff), ...beard(0xf2f8ff, 0.8)],
    idle: "Idle",
    walk: "Walking_A",
    attack: "Spellcast_Shoot",
    move: "cast",
    strike: 0.45,
    back: ["frosty white turban with a team band", "white beard past the cheeks"],
  },
  "magic-archer": {
    file: "rogue_hooded",
    hairBack: "1,1",
    scale: 1.0,
    props: ["Rogue_Cape", "2H_Crossbow"],
    team: /Cape/,
    paint: { "1,0": 0xffe9a8, "1,1": TURQ, "0,1": 0x2b4a48 },
    extras: [...quiver(0x3a6a64, 0x7df9ff), headband("team", 1.84, 2.15, 0.52)],
    idle: "2H_Ranged_Aiming",
    walk: "Walking_A",
    attack: "2H_Ranged_Shoot",
    move: "gun",
    strike: 0.3,
    back: ["turquoise hood with a team band", "glowing quiver", "team cape"],
  },
  firecracker: {
    file: "rogue",
    scale: 0.95,
    props: ["Rogue_Cape"],
    team: /Cape/,
    paint: { "1,0": 0x4a3020, "1,1": "team", "0,1": PLUM, [BUN]: DEEP_TEAL },
    hairBack: BUN,
    extras: [
      // A full head cover in deep teal (no hair shows) with a broad team headband, not a thin cord ring (that reads as a man's agal).
      ...headCover(DEEP_TEAL, "band", 0xffb52e),
      x("chest", PLUM, () => cyl(0.2, 0.2, 1.25, 0.3, 1.75, -0.32, 12, -0.75, -0.25)),
      // A gold rim round the tube's mouth, on the tube's own axis and standing
      // a little proud of the end, so from behind it rings the plum end all
      // round (set off to one side, it showed as a gold crescent there).
      x("chest", GOLD, () => cyl(0.225, 0.225, 0.12, 0.448, 2.175, -0.716, 12, -0.75, -0.25)),
    ],
    idle: "2H_Ranged_Aiming",
    walk: "Walking_A",
    attack: "2H_Ranged_Shoot",
    move: "gun",
    strike: 0.3,
    back: ["plum rocket tube over the shoulder", "deep teal head cover with a team headband"],
  },

  // ------------------------------------------------ the edition's own humanoids
  musketeer: {
    // MUSKET BEARER (حامل البندقية): a cream turban with a gold jewel on a team
    // middle roll, teal coat with gold trim, a long matchlock. Round 10 review:
    // he wore a tall white felt hat, the best-known mark of the historical
    // corps whose name the card no longer carries.
    file: "rogue",
    skin: 0xd9a06e,
    scale: 0.96,
    props: ["Rogue_Cape"],
    team: /Cape/,
    paint: { "1,0": 0x4a3020, "0,1": 0x2a7f7a, "1,1": "team", "3,0": GOLD },
    extras: [
      ...musket(0x6d4c41, 0x9aa3ad, GOLD),
      ...turban(CREAM, "team", HEAD_TOP - 0.18, 0.5, GOLD),
      ...beard(0x4a3020, 0.5),
    ],
    idle: "2H_Ranged_Aiming",
    walk: "Walking_A",
    attack: "2H_Ranged_Shoot",
    move: "gun",
    strike: 0.3,
    back: ["cream turban with a team middle roll and a gold jewel", "matchlock barrel past the shoulder", "team cape"],
  },
  "mini-pekka": {
    // DUELIST: a lean swordsman with twin scimitars and a spiked steel helm.
    file: "rogue",
    skin: 0xb8794a,
    scale: 0.95,
    props: ["Rogue_Cape"],
    team: /Cape/,
    paint: { "1,0": 0x4a3020, "0,1": 0x3a3f4a, "1,1": "team", "3,0": STEEL },
    // A dark gunmetal helm (the Classic Little Steel Guard's metal): with the
    // team wrap now on every Golden helmet, a bright steel one made him the
    // knight's twin on the squint sheet.
    extras: [...turbanHelmet(GUNMETAL, "team", GOLD), ...scimitar(), ...scimitar(0xd8e2ec, GOLD, true)],
    idle: "2H_Melee_Idle",
    walk: "Running_A",
    attack: "Dualwield_Melee_Attack_Chop",
    move: "dual",
    strike: 0.42,
    back: ["spiked gunmetal helm over a team wrap", "two scimitars held out both sides"],
  },
  witch: {
    // WAR DRUMMER: plum robes, a great copper war-drum and a mallet.
    file: "mage",
    skin: 0xa86a42,
    scale: 0.95,
    props: ["Mage_Cape"],
    team: /Cape/,
    paint: { "0,1": PLUM, "1,1": PLUM, "7,1": 0x4a1a40, "1,0": 0x4a3020, "5,0": GOLD, "2,1": "team", [BUN]: PLUM },
    hairBack: BUN,
    extras: [
      ...turban(PLUM, "team", HEAD_TOP - 0.18, 0.5),
      // A plum head cover under the turban, down the sides and the nape: no hair shows.
      ...headCover(PLUM, "none"),
      x("hips", BRONZE, () => cyl(0.46, 0.46, 0.5, 0, 1.05, 0.55, 18, Math.PI / 2)),
      x("hips", CREAM, () => cyl(0.44, 0.44, 0.04, 0, 1.05, 0.81, 18, Math.PI / 2)),
      x("hips", GOLD, () => torus(0.47, 0.04, 0, 1.05, 0.8, 0, 18)),
      inHand(0x6d4c41, () => cyl(0.04, 0.04, 0.7, 0, 0.2, 0, 6)),
      inHand(CREAM, () => ball(0.1, 0, 0.58, 0, 1, 1, 1, 8)),
    ],
    idle: "Idle",
    walk: "Walking_A",
    attack: "1H_Melee_Attack_Chop",
    move: "chop",
    strike: 0.42,
    back: ["plum turban with a team band, its cloth down round the nape", "copper drum wider than the body", "mallet raised"],
  },
  wizard: {
    // ALCHEMIST: emerald robe and turban, an alembic staff with a glowing green flask.
    file: "mage",
    skin: 0xc68a5e,
    scale: 0.95,
    props: ["Mage_Cape", "2H_Staff"],
    team: /Cape/,
    paint: { "0,1": EMERALD, "1,1": EMERALD, "7,1": 0x0f5a3a, "5,0": GOLD, "1,0": 0x4a3020, "6,2": 0x76ff03, "2,1": "team" },
    extras: [...turban(EMERALD, "team", HEAD_TOP - 0.18, 0.5, 0x76ff03), ...beard(0x4a3020, 0.6)],
    idle: "Idle",
    walk: "Walking_A",
    attack: "Spellcast_Shoot",
    move: "cast",
    strike: 0.45,
    back: ["emerald turban with a team band and a green jewel", "alembic staff out past the body", "team cape"],
  },
  pekka: {
    // CATAPHRACT: an armoured rider in scale mail and a nasal helm, with a kontos lance, on a barded horse.
    file: "knight",
    scale: 0.8,
    props: ["Knight_Cape"],
    team: /Cape/,
    paint: { "0,1": "team", "3,0": 0x8a93a0, "7,0": 0xb4c0d0, "1,0": 0x4a3020 },
    extras: [
      x("head", 0x8a93a0, () => cap(0.54, 0.5, 0, 1.94, 0, 1.25)),
      x("head", 0x8a93a0, () => cone(0.08, 0.3, 0, HEAD_TOP + 0.3, 0, 0, 0, 8)),
      x("head", 0x8a93a0, () => box(0.08, 0.36, 0.06, 0, 1.86, 0.52)),
      helmWrap("team", 1.95, 0.55),
      inHand(0x6d4c41, () => cyl(0.06, 0.07, 2.8, 0, 1.0, 0, 8)),
      inHand(0xd8e2ec, () => cone(0.12, 0.5, 0, 2.6, 0, 0, 0, 8)),
    ],
    mount: { kind: "horse", coat: 0x8a93a0, mane: 0x3a3f4a, hoof: 0x2a2a30, cloth: "team", seat: 1.42, seatZ: -0.05, size: 1.18 },
    idle: "Idle",
    walk: "2H_Melee_Idle",
    attack: "1H_Melee_Attack_Stab",
    move: "thrust",
    strike: 0.4,
    back: ["steel nasal helm with a spike over a team wrap", "kontos lance", "steel-barded horse under a team saddle cloth"],
  },
  "mega-knight": {
    // THUNDER HORSEMAN (فارس الرعد): ornate teal-and-gold plate, a fluted helmet, spiked mace fists.
    file: "knight",
    skin: 0x9a6440,
    scale: 1.18,
    props: ["Knight_Cape"],
    team: /Cape/,
    girth: 1.15,
    paint: { "0,1": "team", "3,0": TURQ, "7,0": GOLD, "6,0": 0x10605e, "4,0": 0x10605e, "1,0": 0x4a3020 },
    extras: [
      x("head", GOLD, () => cap(0.56, 0.5, 0, 1.94, 0, 1.2, 16)),
      ...[0, 1, 2, 3, 4, 5].map((i) => x("head", TURQ, () => box(0.05, 0.42, 0.05, Math.sin((i / 6) * Math.PI * 2) * 0.5, 2.08, Math.cos((i / 6) * Math.PI * 2) * 0.5, 0, (i / 6) * Math.PI * 2, 0))),
      x("head", GOLD, () => cone(0.07, 0.42, 0, HEAD_TOP + 0.42, 0, 0, 0, 8)),
      helmWrap("team", 1.95, 0.58),
      x("chest", TURQ, () => ball(0.28, 0.58, 1.66, 0, 1, 0.75, 1, 10)),
      x("chest", TURQ, () => ball(0.28, -0.58, 1.66, 0, 1, 0.75, 1, 10)),
      inHand(0x9aa3ad, () => ball(0.2, 0, 0.1, 0, 1, 1, 1, 10)),
      inHand(0x9aa3ad, () => ball(0.2, 0, 0.1, 0, 1, 1, 1, 10), true),
      ...beard(0x4a3020, 0.7),
    ],
    idle: "Unarmed_Idle",
    walk: "Walking_A",
    attack: "Unarmed_Melee_Attack_Punch_A",
    move: "smash",
    strike: 0.4,
    back: ["gold fluted helmet with a spike over a team wrap", "teal-and-gold pauldrons", "team cape"],
  },
  skeletons: {
    // MILITIA: tiny turbaned spearmen. Swarm rule (rules.ts): the turban
    // is in the team's colour round a sand roll, and the head is smaller,
    // so a packed swarm reads as many small soldiers of one side.
    file: "rogue",
    scale: 0.7,
    props: ["Rogue_Cape"],
    team: /Cape/,
    paint: { "1,0": 0x4a3020, "0,1": SAND, "1,1": "team" },
    headScale: SWARM_HEAD_SCALE,
    extras: [
      ...turban("team", SAND, HEAD_TOP - 0.18, 0.5),
      inHand(0x8a5a2e, () => cyl(0.045, 0.05, 2.0, 0, 0.55, 0, 6)),
      inHand(0xd8e2ec, () => cone(0.09, 0.3, 0, 1.68, 0, 0, 0, 6)),
    ],
    idle: "Idle",
    walk: "Running_A",
    attack: "1H_Melee_Attack_Stab",
    move: "thrust",
    strike: 0.4,
    back: ["team-colour turban round a sand roll", "spear standing tall past the head"],
  },
  "royal-giant": {
    // BOMBARDIER: a bare-bellied siege giant hoisting an ornate bronze bombard.
    file: "barbarian",
    skin: 0xb8794a,
    scale: 1.28,
    props: ["Barbarian_Cape"],
    team: /Cape/,
    girth: 1.12,
    paint: { "0,1": 0x6a5a3a, "1,1": 0x6a5a3a, "1,0": 0x4a3020, "7,0": 0x6a4a3a, "2,1": CREAM },
    extras: [
      ...turban(CREAM, "team", HEAD_TOP - 0.2, 0.5),
      ...beard(0x4a3020, 0.95),
      x("handslotr", BRONZE, () => cyl(0.2, 0.25, 1.25, 0, 0.55, 0, 14), { local: true }),
      x("handslotr", GOLD, () => cyl(0.27, 0.27, 0.12, 0, 1.12, 0, 14), { local: true }),
      x("handslotr", GOLD, () => cyl(0.24, 0.24, 0.08, 0, 0.6, 0, 14), { local: true }),
    ],
    idle: "2H_Ranged_Aiming",
    walk: "Walking_A",
    attack: "2H_Ranged_Shoot",
    move: "gun",
    strike: 0.3,
    back: ["white turban with a team band on a big head", "bronze bombard out past the body", "team mantle"],
  },
  digger: {
    // TREASURE DIGGER: a sand turban, a coin sack on the back, a brass lamp and a long shovel.
    file: "barbarian",
    skin: 0xc68a5e,
    scale: 0.98,
    props: ["Barbarian_Cape"],
    team: /Cape/,
    cape: 0.42,
    paint: { "0,1": SAND, "1,1": SAND, "1,0": 0x4a3020, "7,0": 0x8a6a4a },
    extras: [
      ...turban(SAND, "team", HEAD_TOP - 0.2, 0.5),
      inHand(0x8a5a2e, () => cyl(0.045, 0.045, 1.25, 0, 0.45, 0, 8)),
      inHand(0x9aa3ad, () => box(0.32, 0.38, 0.05, 0, 1.18, 0)),
      ...pack(0xb8935a, 0x5a3a22),
      x("hips", BRONZE, () => ball(0.12, 0.42, 0.9, 0.2, 1.4, 0.8, 1, 8)),
    ],
    idle: "Idle",
    walk: "Walking_A",
    attack: "1H_Melee_Attack_Chop",
    move: "chop",
    strike: 0.42,
    back: ["sand turban with a team band", "coin sack on the back", "shovel out past the body"],
  },
  "hog-rider": {
    // CAMEL RAIDER: a turbaned rider with a raised scimitar on a tasselled dromedary.
    file: "rogue",
    skin: 0xa86a42,
    scale: 0.74,
    props: ["Rogue_Cape"],
    team: /Cape/,
    paint: { "1,0": 0x4a3020, "0,1": 0x8a6a4a, "1,1": "team" },
    extras: [...turban(0x6f5340, "team", HEAD_TOP - 0.18, 0.5, GOLD), ...scimitar(), ...beard(0x4a3020, 0.5)],
    mount: { kind: "camel", coat: 0xd8b27a, mane: 0x8a6a4a, hoof: 0x4a3a2e, cloth: "team", seat: 1.7, seatZ: 0.1, size: 1.08 },
    idle: "Idle",
    walk: "2H_Melee_Idle",
    attack: "1H_Melee_Attack_Chop",
    move: "chop",
    strike: 0.42,
    back: ["brown turban with a team band and a gold jewel", "raised scimitar", "sand camel with a hump and a team saddle cloth"],
  },

  // ------------------------------------------------ round 11 (S44): science and craft
  "lamp-keeper": {
    // The ASTRONOMER (عالم الفلك): a cream turban on a team middle roll, a white
    // beard, a deep indigo robe with a gold hem, and a brass astrolabe held
    // up to the sun (its flash is the shot): a disc, its rim, one pointer
    // on the slant and a hanging ring. Plain brass: no dot, no star.
    file: "mage",
    scale: 0.94,
    props: ["Mage_Cape"],
    team: /Cape/,
    paint: { "0,1": 0x3a3470, "1,1": 0x3a3470, "7,1": 0x2a2554, "5,0": GOLD, "1,0": 0xe8e2d4, "2,1": "team" },
    extras: [
      ...turban(0xe8dcc0, "team", HEAD_TOP - 0.18, 0.5, GOLD),
      ...beard(0xe8e2d4, 0.85),
      // The disc faces out of his fist (its axis along the grip), so it shows its face.
      inHand(0xd9a441, () => cyl(0.3, 0.3, 0.05, 0, 0.62, 0, 18)),
      inHand(0x8a6a3a, () => torus(0.3, 0.035, 0, 0.62, 0, Math.PI / 2, 20)),
      inHand(0x8a6a3a, () => box(0.5, 0.04, 0.04, 0, 0.66, 0, 0, 0.6, 0)),
      inHand(0x8a6a3a, () => torus(0.08, 0.025, 0, 0.62, 0.38, 0, 12)),
    ],
    idle: "1H_Ranged_Aiming",
    walk: "Walking_A",
    attack: "Spellcast_Raise",
    move: "cast",
    strike: 0.5,
    back: ["cream turban with a team middle roll", "white beard past the cheeks", "brass astrolabe held up past the body"],
  },
  toymaker: {
    // The ENGINEER (المهندسة): a full head cover in olive (no hair shows)
    // with her side's band round it, a sea-green robe under a leather apron,
    // a brass wind-up key at her hip (a stem and a flat grip) and a brass mallet.
    file: "rogue",
    scale: 0.98,
    props: ["Rogue_Cape"],
    team: /Cape/,
    paint: { "1,0": 0x4a3020, "0,1": 0x3f6f62, "1,1": "team", [BUN]: OLIVE },
    hairBack: BUN,
    extras: [
      ...headCover(OLIVE, "band", GOLD),
      x("chest", 0x6a4a32, () => drape({ top: 1.1, bottom: 0.45, rx: [0.32, 0.42], rz: [0.33, 0.43], arc: [-0.66, 0.66], thick: 0.05, belly: 0.03 })),
      x("hips", 0xd9a441, () => cyl(0.03, 0.03, 0.16, 0.44, 0.84, 0.18, 6)),
      x("hips", 0xd9a441, () => ball(0.1, 0.44, 0.98, 0.18, 1.3, 0.8, 0.35, 8)),
      inHand(0x7a5536, () => cyl(0.04, 0.045, 0.8, 0, 0.38, 0, 8)),
      inHand(0xd9a441, () => cyl(0.15, 0.15, 0.38, 0, 0.84, 0, 12, 0, Math.PI / 2)),
    ],
    idle: "2H_Melee_Idle",
    walk: "Walking_A",
    attack: "1H_Melee_Attack_Chop",
    move: "chop",
    strike: 0.42,
    back: ["olive head cover down to the shoulders, team band round it", "brass mallet out past the body", "team cape"],
  },
  "kite-flyer": {
    // The FALCONER (الصقّار): a sand turban on a team middle roll, a dark
    // beard, a sand robe, a thick leather glove on his left fist, his
    // falcon perched on his left shoulder, and his right arm thrown out to
    // send it.
    file: "rogue",
    skin: 0xc68a5e,
    scale: 1.0,
    props: ["Rogue_Cape"],
    team: /Cape/,
    paint: { "1,0": 0x3a2a20, "0,1": SAND, "1,1": "team" },
    extras: [
      ...turban(0xb9a888, "team", HEAD_TOP - 0.18, 0.5, GOLD),
      ...beard(0x3a2a20, 0.55),
      inHand(0x7a5232, () => cyl(0.13, 0.15, 0.36, 0, 0.06, 0, 10), true),
      // His falcon perches on his left shoulder, beside his face (a bird on
      // the fist hangs out of sight in his pose): body, folded wings, a
      // fanned tail, a cream breast, its head and a small gold beak.
      x("chest", 0x86694f, () => ball(0.18, 0.64, 1.8, -0.02, 0.85, 1.2, 0.95, 10)),
      x("chest", 0x5a4a3a, () => ball(0.14, 0.78, 1.78, -0.05, 0.4, 1.3, 0.95, 8)),
      x("chest", 0x5a4a3a, () => ball(0.14, 0.5, 1.78, -0.05, 0.4, 1.3, 0.95, 8)),
      x("chest", 0x5a4a3a, () => ball(0.1, 0.64, 1.56, -0.14, 1.1, 1.5, 0.35, 8)),
      x("chest", 0xe8dcc0, () => ball(0.11, 0.64, 1.8, 0.09, 1, 1.1, 0.7, 8)),
      x("chest", 0x86694f, () => ball(0.11, 0.64, 2.04, 0.01, 1, 1, 1, 8)),
      x("chest", GOLD, () => cone(0.032, 0.1, 0.64, 2.02, 0.13, 0, Math.PI / 2, 6)),
    ],
    idle: "2H_Ranged_Aiming",
    walk: "Walking_A",
    attack: "Throw",
    move: "hurl",
    strike: 0.45,
    back: ["sand turban with a team middle roll", "falcon perched on his left shoulder", "team cape"],
  },

  // ------------------------------------------------ crews
  "tower-princess": {
    file: "rogue_hooded",
    hairBack: "1,1",
    scale: 0.95,
    props: ["Rogue_Cape", "2H_Crossbow"],
    team: /Cape/,
    // Round 10: her hood is her own sand silk (a full head cover, no hair
    // shows) and her side is a broad plain team band round it, where the
    // battle camera looks (TOP-THIRD RULE). It was a team hood with a thin
    // gold ring round it: a thin cord ring round a head cloth reads as a
    // man's agal, and the thin gold was the only thing on her hood.
    paint: { "1,0": 0x4a3020, "1,1": VEIL, "0,1": CREAM },
    extras: [headband("team", 1.84, 2.15, 0.53)],
    idle: "2H_Ranged_Aiming",
    walk: "Walking_A",
    attack: "2H_Ranged_Shoot",
    strike: 0.3,
    back: ["sand silk hood with a broad team band", "team cape", "crossbow over the parapet"],
  },
  "tower-king": {
    file: "knight",
    skin: 0xd9a06e,
    scale: 1.05,
    props: ["Knight_Cape"],
    team: /Cape/,
    cape: 0.8,
    paint: { "0,1": "team", "1,0": 0xf2f0ea, "3,0": GOLD, "7,0": 0xffe27a },
    extras: [
      x("head", CREAM, () => torus(0.48, 0.13, 0, HEAD_TOP - 0.22, 0, Math.PI / 2, 18)),
      ...crown(GOLD, 0.42, HEAD_TOP - 0.04, EMERALD),
      ...beard(0xf2f0ea, 0.85),
      ...scimitar(),
    ],
    idle: "Idle",
    walk: "Walking_A",
    attack: "1H_Melee_Attack_Chop",
    strike: 0.42,
    back: ["five-point gold crown over a white turban", "long team cape"],
  },
  cannoneer: {
    file: "barbarian",
    scale: 0.95,
    props: ["Barbarian_Cape"],
    team: /Cape/,
    paint: { "0,1": 0x6a5a3a, "1,1": 0x6a5a3a, "1,0": 0x4a3020, "7,0": 0x6a4a3a },
    extras: [...turban(SAND, 0x8a6a4a, HEAD_TOP - 0.2, 0.5), ...beard(0x4a3020, 0.8)],
    idle: "Unarmed_Idle",
    walk: "Walking_A",
    attack: "Unarmed_Melee_Attack_Punch_A",
    strike: 0.4,
    back: ["sand turban", "team mantle"],
  },
  duchess: {
    file: "mage",
    scale: 0.95,
    props: ["Mage_Cape"],
    team: /Cape/,
    paint: { "0,1": TURQ, "1,1": TURQ, "7,1": 0x10605e, "1,0": 0x4a3020, "2,1": "team", "5,0": GOLD, [BUN]: VEIL },
    hairBack: BUN,
    // The bow princess's full head cover under her circlet: no hair shows.
    extras: [...crown(GOLD, 0.34, HEAD_TOP + 0.02, EMERALD), ...headCover()],
    idle: "Idle",
    walk: "Walking_A",
    attack: "Spellcast_Shoot",
    strike: 0.45,
    back: ["gold circlet on a team band", "sand silk head cover down to the shoulders", "team cape"],
  },
};
GOLDEN["skeleton-army"] = GOLDEN.skeletons;

/**
 * Every variant also wears its side on the FRONT (see props.teamFront). The
 * War Drummer's drum covers his belly: a team cloth wraps the drum's barrel
 * as well as his tabard. A weapon held across the belly adds a capelet.
 */
dressTeamFront(GOLDEN, {
  witch: [...capelet(), ...tabard(), x("hips", "team", () => cyl(0.475, 0.475, 0.42, 0, 1.05, 0.55, 18, Math.PI / 2), { cloth: true })],
  "mega-knight": [...capelet(), ...teamFront(GOLDEN["mega-knight"])],
  // A weapon held across the belly hides the tabard or sash: a team capelet shows on the shoulders too.
  executioner: [...capelet(), ...teamFront(GOLDEN.executioner)],
  "magic-archer": [...capelet(), ...teamFront(GOLDEN["magic-archer"])],
});
