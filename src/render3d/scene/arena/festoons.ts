/**
 * Ramadan's extra lantern strings (S50), Golden Age only, built from the
 * lanterns the arenas already hang (the fanoos of the bridges, makeLantern)
 * and the same festoon rope (FestoonCurve):
 *
 * - At each end, a fanoos hangs at the bottom of every swag of the end
 *   string, between the lanterns it already carries: a fuller string over
 *   the far kerb, the one a phone in portrait sees. There they hang bigger
 *   (a second set, shown while the frame stops short of the long sides), so
 *   a phone shows them. The end nearest the camera hides with its own
 *   string (it would cross our king).
 * - Down each long side (wide screens, tablets and the Home diorama), a new
 *   rope swags from post to post along the lantern posts, a fanoos in
 *   every swag. Like the town strips, a side is drawn only while the frame
 *   reaches it.
 *
 * Everything stands outside the court, carries no crescent, star or
 * writing (brass ball tops, gold rings) and casts no shadow. It is its own
 * batch (three draws: rope, gold, glow) built the first time it is wanted,
 * so a day without Ramadan costs nothing, and the "Seasonal decorations"
 * switch hides it at once. The fanoos are the lite cut (fewer segments; at
 * this size nobody sees them): under 7,000 triangles on a wide screen, under
 * 2,000 on a phone in portrait (the far end only).
 */
import * as THREE from "three";
import { ARENA_HEIGHT } from "../../../game/arena";
import { batchStatic } from "../../staticBatch";
import type { Battle3D } from "../../scene3d";
import { LOOK, arabic, viewSide } from "../common";
import { END_SAG, END_STRING_Y, END_SWAGS, FestoonCurve, LANTERN_X, SIDE_POSTS, SIDE_POST_H, makeLantern } from "./build";

/** The fanoos size at the ends (makeLantern scale): a little over the bridges' (0.95), so a phone shows it. */
export const END_FANOOS = 1.1;
/** The fanoos size down the long sides. */
export const SIDE_FANOOS = 1;
/**
 * The end fanoos on a phone in portrait, where the far end is the only
 * string in the frame: as big as hangs from the swag's dip and still clears
 * the kerb (0.4 over the ground).
 */
export const END_FANOOS_PORTRAIT = 1.45;
/** No fanoos within this of the middle of an end: the far king's crown and plate stay clear. */
export const END_CLEAR_X = 2;
/** The glass colours, in turn: the look's own lantern colours and the bridges' amber. */
const AMBER = 0xffb347;
/** How far the side rope dips between two posts. */
export const SIDE_SAG = 0.5;
/** The rope's radius (the end strings' rope). */
const ROPE_R = 0.035;
/** makeLantern's top (its cap's tip) over its origin, per unit of scale. */
const LANTERN_TOP = 0.52;

interface Festoons {
  group: THREE.Group;
  /** The end strings' fanoos: hidden with the end string nearest the camera. */
  ends: Record<"player" | "enemy", THREE.Group>;
  /** The same, bigger: shown instead while the frame is a portrait phone's. */
  portraitEnds: Record<"player" | "enemy", THREE.Group>;
  /** The long sides: shown while the frame reaches them. */
  sides: { obj: THREE.Group; innerX: number }[];
}
const BUILT = new WeakMap<Battle3D, Festoons>();

/** A fanoos hung by its cap from (x, y, z), with `glass` for its glowing body. Shadowless, like every lantern string. */
function hang(into: THREE.Group, x: number, y: number, z: number, s: number, glass: THREE.Material): void {
  const l = makeLantern(s, true, glass);
  l.position.set(x, y - LANTERN_TOP * s, z);
  l.traverse((o) => {
    o.castShadow = false;
    o.receiveShadow = false;
  });
  into.add(l);
}

/** Where the end string's swags bottom out (x, y), but for the middle ones over the far king's crown. */
export function endDips(): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [];
  for (let i = 0; i < END_SWAGS; i++) {
    const x = -LANTERN_X + (2 * LANTERN_X * (i + 0.5)) / END_SWAGS;
    if (Math.abs(x) > END_CLEAR_X) out.push({ x, y: END_STRING_Y - END_SAG });
  }
  return out;
}

/** The side posts' z, and the dips of the rope between each pair. */
export function sideDips(): { z: number; y: number }[] {
  const out: { z: number; y: number }[] = [];
  for (let i = 0; i + 1 < SIDE_POSTS.length; i++) out.push({ z: (SIDE_POSTS[i] + SIDE_POSTS[i + 1]) / 2, y: SIDE_POST_H - SIDE_SAG });
  return out;
}

function build(b: Battle3D): Festoons {
  const group = new THREE.Group();
  group.name = "festoons";
  const rope = new THREE.MeshBasicMaterial({ color: LOOK.fencePost, fog: false });
  // Coloured glass like the look's own lanterns, lit as the living sky lights them (one material per colour).
  const colors = [...(LOOK.lanterns ?? []), AMBER];
  const glass = colors.map((c) => b.glow(c));
  const glassAt = (i: number): THREE.Material => glass[i % glass.length];
  const ends = { player: new THREE.Group(), enemy: new THREE.Group() };
  const portraitEnds = { player: new THREE.Group(), enemy: new THREE.Group() };
  for (const [end, sz] of [["enemy", -1], ["player", 1]] as const) {
    for (const [set, scale, tag] of [[ends, END_FANOOS, ""], [portraitEnds, END_FANOOS_PORTRAIT, "-portrait"]] as const) {
      const g = set[end];
      g.name = `festoons-${end}${tag}`;
      g.userData.batchRoot = true;
      endDips().forEach((d, i) => hang(g, d.x, d.y, (sz * ARENA_HEIGHT) / 2, scale, glassAt(i)));
      group.add(g);
    }
  }
  const sides: Festoons["sides"] = [];
  for (const sx of [-1, 1]) {
    const g = new THREE.Group();
    g.name = `festoons-side-${sx > 0 ? "right" : "left"}`;
    g.userData.batchRoot = true;
    const x = sx * LANTERN_X;
    const pts = SIDE_POSTS.map((z) => new THREE.Vector3(x, SIDE_POST_H, z));
    const curve = new FestoonCurve(pts, SIDE_SAG);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, (pts.length - 1) * 8, ROPE_R, 4, false), rope);
    tube.castShadow = false;
    g.add(tube);
    sideDips().forEach((d, i) => hang(g, x, d.y, d.z, SIDE_FANOOS, glassAt(i + (sx > 0 ? 1 : 0))));
    group.add(g);
    sides.push({ obj: g, innerX: LANTERN_X - 0.4 });
  }
  b.arenaGroup.add(group);
  // Batched on its own (each end and side is its own root), so it shows or
  // hides as a unit and a day without Ramadan draws none of it.
  batchStatic(group, (o) => o.userData.noBatch === true);
  return { group, ends, portraitEnds, sides };
}

/** The decorations as Battle3D.festive says: built the first time, then shown or hidden. */
export function applyFestoons(b: Battle3D): void {
  let f = BUILT.get(b);
  if (f && f.group.parent !== b.arenaGroup) {
    // The set was rebuilt since (a new look): these went with it.
    BUILT.delete(b);
    f = undefined;
  }
  const want = b.festive && arabic && !!LOOK.lanterns;
  if (!want) {
    if (f) f.group.visible = false;
    return;
  }
  if (!f) {
    f = build(b);
    BUILT.set(b, f);
  }
  f.group.visible = true;
  orientFestoons(b);
}

/**
 * The end nearest the camera hides with its string; each side shows only
 * while the frame reaches it. While no side is in the frame (a phone in
 * portrait), the far end hangs its bigger fanoos.
 */
export function orientFestoons(b: Battle3D): void {
  const f = BUILT.get(b);
  if (!f || f.group.parent !== b.arenaGroup) return;
  const half = b.showcase ? Infinity : Math.max(-b.camera.left, b.camera.right);
  for (const s of f.sides) s.obj.visible = half > s.innerX;
  const portrait = !f.sides.some((s) => s.obj.visible);
  for (const end of ["player", "enemy"] as const) {
    const shown = viewSide !== end;
    f.ends[end].visible = shown && !portrait;
    f.portraitEnds[end].visible = shown && portrait;
  }
}

/** The decorations' group, if built and still part of the set (tests, perf checks). */
export function festoonsOf(b: Battle3D): THREE.Group | null {
  const f = BUILT.get(b);
  return f && f.group.parent === b.arenaGroup ? f.group : null;
}
