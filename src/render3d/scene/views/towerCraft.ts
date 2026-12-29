/**
 * Hand-built crown towers ("Toy Tournament"), both editions.
 *
 * One plan, big clean shapes that read on a phone: four round corner towers
 * from the plinth to the roofs, a smooth stone wall between them with a
 * broad gate, a flared battlement with the team's course and bold merlons,
 * lit lamps in the front towers, and the team's banner over the gate.
 *
 * Classic: pale stone, a timber gate in a round arch, and team roofs in four
 * broad tiled steps with gold balls; the king under a tiled round pavilion.
 *
 * Golden Age: courses of cream and honey stone, a horseshoe gate with
 * striped voussoirs in a gold frame, a turquoise tile band, and ribbed team
 * domes like gourds with brass tops; the king under a small ribbed dome.
 *
 * Every tower is ONE mesh and one draw (see "The keep: one mesh, one draw"),
 * with light and shade painted into the vertices.
 *
 * The small Sculpt helpers at the top are shared with the arena scenery.
 */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { paintedToon } from "../../characters3d";
import type { BrickVariant } from "../../arenaLooks";
import { INK, OUTLINE_CSS_PX, fitInk, smoothedNormals } from "../../outlineMaterial";
import { INK_COLOR, INK_PX, litClampGlsl } from "../../look/material";
import { BLOCK_COURSES, BLOCK_ROW, SURF, blockUv, boxUv, installSurface, surfaceOf, surfaceTier } from "../../look/surface";
import { installSee, makeSeeUniforms, type SeeUniforms } from "../../seeThroughShader";
import { FALL_BUCKLE, FLAG_RISE, FLAG_RISE_KING, seededRandom, type FallPiece } from "../../towerCollapse";
import { TOWER_GOLD, TOWER_GOLD_DARK, towerFlair, type TowerBanner, type TowerFlair, type TowerStyle, type YZ } from "./towerStyles";

const C = new THREE.Color();
const HSL = { h: 0, s: 0, l: 0 };

/** `hex` with its lightness and saturation scaled. */
export function tone(hex: number, l = 1, s = 1): number {
  C.set(hex).getHSL(HSL);
  return C.setHSL(HSL.h, Math.min(1, HSL.s * s), Math.min(1, HSL.l * l)).getHex();
}

function smooth(e0: number, e1: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

/** Light painted into a vertex: its place, how far its face looks up, and its index in the (non-indexed) shape. */
type Shade = (x: number, y: number, z: number, ny: number, i: number) => number;

/** Accumulates painted geometry into one vertex-coloured mesh. */
export class Sculpt {
  private parts: THREE.BufferGeometry[] = [];
  verts = 0;
  /**
   * What the next pieces are made of (look/surface.ts SURF): set it before
   * adding them. "auto" reads it off each piece's colour (surfaceOf): brown
   * boxes are planks, yellow is brass, pale and grey is worn stone.
   */
  surf: number | "auto" = "auto";
  constructor(private readonly shade: Shade = () => 1) {}

  /** Add `geo` (consumed) in `color` at (x, y, z), turned `ry` about Y. Returns its vertex count. */
  add(geo: THREE.BufferGeometry, color: number, x = 0, y = 0, z = 0, ry = 0, shade: Shade | null = null): number {
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (g !== geo) geo.dispose();
    if (ry) g.rotateY(ry);
    g.translate(x, y, z);
    const pos = g.getAttribute("position");
    const nor = g.getAttribute("normal");
    const n = pos.count;
    const col = new Float32Array(n * 3);
    C.set(color);
    const fn = shade ?? this.shade;
    for (let i = 0; i < n; i++) {
      const f = fn(pos.getX(i), pos.getY(i), pos.getZ(i), nor ? nor.getY(i) : 0, i);
      col[i * 3] = C.r * f;
      col[i * 3 + 1] = C.g * f;
      col[i * 3 + 2] = C.b * f;
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute("position", pos);
    if (nor) out.setAttribute("normal", nor);
    const surf = this.surf === "auto" ? sceneSurf(geo, color) : this.surf;
    out.setAttribute("uv", surf ? new THREE.BufferAttribute(layUv(geo, g, surf, this.parts.length % 12), 2) : (g.getAttribute("uv") ?? new THREE.BufferAttribute(new Float32Array(n * 2), 2)));
    out.setAttribute("color", new THREE.BufferAttribute(col, 3));
    out.setAttribute("aSurf", new THREE.BufferAttribute(new Float32Array(n).fill(surf), 1));
    if (!nor) out.computeVertexNormals();
    this.parts.push(out);
    this.verts += n;
    return n;
  }

  box(w: number, h: number, d: number, color: number, x = 0, y = 0, z = 0, ry = 0, shade: Shade | null = null): number {
    return this.add(new THREE.BoxGeometry(w, h, d), color, x, y, z, ry, shade);
  }

  cyl(rt: number, rb: number, h: number, color: number, x = 0, y = 0, z = 0, seg = 10, shade: Shade | null = null): number {
    return this.add(new THREE.CylinderGeometry(rt, rb, h, seg), color, x, y, z, 0, shade);
  }

  /** One mesh for everything added so far (null when empty). */
  mesh(material: THREE.Material, name = "sculpt"): THREE.Mesh | null {
    if (this.parts.length === 0) return null;
    const merged = mergeGeometries(this.parts, false);
    for (const p of this.parts) p.dispose();
    this.parts = [];
    if (!merged) return null;
    merged.computeBoundingSphere();
    const mesh = new THREE.Mesh(merged, material);
    mesh.name = name;
    mesh.userData.noBatch = true; // already one draw; the batcher would repaint it
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }
}

/** The thinnest a stone piece may be (world units) to show as cut blocks: a painted strip or a ledger line is none. */
const CUT_MIN = 0.06;

/** `geo`'s own box size when it is a plain box (a turned or moved one too). */
function boxOf(geo: THREE.BufferGeometry): { width: number; height: number; depth: number } | null {
  return geo.type === "BoxGeometry" ? (geo as THREE.BoxGeometry).parameters : null;
}

/** A piece's UVs on its sheet: whole cut stones on a box, else world units (`g` is `geo` in place, unindexed). */
function layUv(geo: THREE.BufferGeometry, g: THREE.BufferGeometry, surf: number, spin: number): Float32Array {
  const box = surf === SURF.cut ? boxOf(geo) : null;
  if (box) return blockUv(g.getAttribute("uv"), box.width, box.height, box.depth, spin);
  return boxUv(g.getAttribute("position"), surf, spin);
}

/** Stone boxes are cut blocks; round stone is only worn. */
function cutSurf(geo: THREE.BufferGeometry, surf: number): number {
  const b = boxOf(geo);
  if (!b || surf === SURF.gold || surf === SURF.none) return surf;
  if (Math.min(b.width, b.height, b.depth) < CUT_MIN) return surf === SURF.wood && b.height >= 0.03 ? surf : SURF.none;
  return surf === SURF.worn ? SURF.cut : surf;
}

/** The surface a scenery piece gets by itself: only solid boxes and posts, and brass; never foliage, cloth strips or painted shadows. */
function sceneSurf(geo: THREE.BufferGeometry, color: number): number {
  const surf = surfaceOf(color);
  if (surf === SURF.gold) return surf;
  if (geo.type !== "BoxGeometry" && geo.type !== "CylinderGeometry") return SURF.none;
  // A box the size of a house is a plastered wall; anything longer or smaller is laid stone.
  const b = boxOf(geo);
  if (b && surf === SURF.worn && b.height > 0.55 && Math.min(b.width, b.depth) > 0.6 && Math.max(b.width, b.depth) < 4) return SURF.plaster;
  return cutSurf(geo, surf);
}

/**
 * A lit, vertex-painted toon material (optionally textured). With surfaces on
 * (look/surface.ts) each piece also has the feel of what it is made of.
 */
export function sculptMaterial(map: THREE.Texture | null = null): THREE.MeshToonMaterial {
  const mat = paintedToon(new THREE.MeshToonMaterial({ color: 0xffffff, vertexColors: true, map }));
  const toonHook = mat.onBeforeCompile.bind(mat);
  const toonKey = mat.customProgramCacheKey.bind(mat);
  mat.onBeforeCompile = (sh, r) => {
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute float aSurf;");
    installSurface(sh, { surf: "aSurf", uv: "uv", clamp: true });
    toonHook(sh, r);
  };
  mat.customProgramCacheKey = () => `${toonKey()}-sculpt${surfaceTier()}`;
  return mat;
}

/**
 * A square frustum from half-width `hb` at y0 to `ht` at y1 (non-indexed,
 * flat-shaded). With `tile` > 0 its sides carry UVs that repeat every
 * `tile` world units, continuous up stacked segments.
 */
export function frustum(hb: number, ht: number, y0: number, y1: number, tile = 0, caps = true): THREE.BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const push = (p: number[], n: number[], u: number, v: number): void => {
    pos.push(p[0], p[1], p[2]);
    nor.push(n[0], n[1], n[2]);
    uv.push(u, v);
  };
  const slope = (hb - ht) / (y1 - y0);
  const nl = Math.hypot(1, slope);
  for (let k = 0; k < 4; k++) {
    const ang = (k * Math.PI) / 2;
    const cs = Math.cos(ang);
    const sn = Math.sin(ang);
    const rot = (x: number, y: number, z: number): number[] => [x * cs + z * sn, y, -x * sn + z * cs];
    const a = rot(-hb, y0, hb);
    const b = rot(hb, y0, hb);
    const c = rot(ht, y1, ht);
    const d = rot(-ht, y1, ht);
    const n = rot(0, slope / nl, 1 / nl);
    const uw = tile ? (2 * hb) / tile : 1;
    const v0 = tile ? y0 / tile : 0;
    const v1 = tile ? y1 / tile : 1;
    const uo = k * 0.37;
    const uc = uo + (uw * (hb + ht)) / (2 * hb);
    const ud = uo + (uw * (hb - ht)) / (2 * hb);
    push(a, n, uo, v0); push(b, n, uo + uw, v0); push(c, n, uc, v1);
    push(a, n, uo, v0); push(c, n, uc, v1); push(d, n, ud, v1);
  }
  if (caps) {
    const up = [0, 1, 0];
    const dn = [0, -1, 0];
    const t = [[-ht, y1, ht], [ht, y1, ht], [ht, y1, -ht], [-ht, y1, -ht]];
    push(t[0], up, 0, 0); push(t[1], up, 1, 0); push(t[2], up, 1, 1);
    push(t[0], up, 0, 0); push(t[2], up, 1, 1); push(t[3], up, 0, 1);
    const q = [[-hb, y0, -hb], [hb, y0, -hb], [hb, y0, hb], [-hb, y0, hb]];
    push(q[0], dn, 0, 0); push(q[1], dn, 1, 0); push(q[2], dn, 1, 1);
    push(q[0], dn, 0, 0); push(q[2], dn, 1, 1); push(q[3], dn, 0, 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(nor), 3));
  g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(uv), 2));
  return g;
}

// ---- Keep stone ---------------------------------------------------------------

/**
 * Each look's stone: light enough that a shaded front wall still reads as
 * clean masonry (round 12: the old bases sank to a muddy brown on screen).
 * Trims, columns and merlons are tones of the same stone (ctxFor).
 */
export const KEEP_STONE: Record<BrickVariant, number> = {
  sand: 0xf0dcb4,
  pink: 0xf0a8e0,
  blue: 0xb4c8f2,
  grey: 0xd2dae6,
  marble: 0xe4deee,
  // Basalt for forge and copper: the darkest stone, still a mid brown so
  // the gate, the columns and the banner read against it.
  dark: 0xb9a99c,
  ice: 0xcfe5f2,
  moss: 0xc2d096,
  bone: 0xeee0c2,
};

const stoneCache = new Map<string, THREE.CanvasTexture>();

/** Courses of stone in one repeat of the plain stone sheet, and blocks in a course. */
export const STONE_COURSES = 4;
const STONE_BLOCKS = 3;

/**
 * The walls' colour where the surfaces are drawn (look/surface.ts paints the
 * joints, the shoulders and the chips of the same blocks): every block its
 * own quiet tone, a little warmer or cooler than the next, and the Golden
 * Age's courses of cream and honey.
 */
function blockTexture(golden: boolean): THREE.CanvasTexture {
  const S = 256;
  const { c, ctx } = canvas(S);
  const rh = S / BLOCK_COURSES;
  const bw = S / BLOCK_ROW;
  const css = (rgb: readonly number[]): string => `rgb(${rgb.map((v) => Math.round(255 * Math.min(1, v))).join(",")})`;
  const cream = [[1, 0.99, 0.96], [0.93, 0.92, 0.92], [0.98, 0.95, 0.9], [0.9, 0.91, 0.94], [0.96, 0.96, 0.94]];
  const honey = [[0.95, 0.74, 0.52], [0.88, 0.67, 0.46], [0.93, 0.7, 0.46], [0.86, 0.68, 0.5], [0.97, 0.77, 0.55]];
  for (let row = 0; row < BLOCK_COURSES; row++) {
    const pal = golden && row % 2 ? honey : cream;
    ctx.fillStyle = css(pal[1].map((v) => v * 0.86));
    ctx.fillRect(0, row * rh, S, rh);
    for (let k = -1; k <= BLOCK_ROW; k++) {
      ctx.fillStyle = css(pal[(row * 3 + ((k + BLOCK_ROW) % BLOCK_ROW) * 2) % pal.length]);
      ctx.fillRect(k * bw + (row % 2 ? bw / 2 : 0) + 2, row * rh + 2, bw - 4, rh - 4);
    }
  }
  return sheetOf(c);
}

function sheetOf(c: HTMLCanvasElement): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  tex.userData.shared = true;
  return tex;
}

/**
 * The walls' stone as a near-white multiplier (the vertex colour carries the
 * stone itself): four tall courses of three long blocks, a soft joint, one
 * lit top edge, and a gentle tone per block. Big and quiet on purpose: at
 * phone size a course is about 7 px, so nothing in it can shimmer. The
 * Golden Age's courses alternate cream and honey, the striped masonry of
 * its old city walls.
 */
export function stoneTexture(golden: boolean): THREE.CanvasTexture {
  const blocks = surfaceTier() > 0;
  const key = `${golden ? "golden" : "classic"}${blocks ? "-blocks" : ""}`;
  const hit = stoneCache.get(key);
  if (hit) return hit;
  if (blocks) {
    const tex = blockTexture(golden);
    stoneCache.set(key, tex);
    return tex;
  }
  const S = 256;
  const { c, ctx } = canvas(S);
  const rh = S / STONE_COURSES;
  const bw = S / STONE_BLOCKS;
  const css = (k: number, warm: boolean): string =>
    warm ? `rgb(${Math.round(255 * k * 0.93)},${Math.round(255 * k * 0.72)},${Math.round(255 * k * 0.5)})` : `rgb(${Math.round(255 * k)},${Math.round(253 * k)},${Math.round(248 * k)})`;
  // Block tones: fixed, so every tower's wall is the same calm pattern.
  const tones = [0.97, 0.9, 0.94, 0.9, 0.97, 0.92, 0.95, 0.91, 0.97, 0.92, 0.96, 0.9];
  for (let row = 0; row < STONE_COURSES; row++) {
    const warm = golden && row % 2 === 1;
    const y = row * rh;
    ctx.fillStyle = css(0.7, warm);
    ctx.fillRect(0, y, S, rh);
    for (let k = -1; k <= STONE_BLOCKS; k++) {
      const x = k * bw + (row % 2 ? bw / 2 : 0);
      const t = tones[(row * STONE_BLOCKS + ((k + STONE_BLOCKS) % STONE_BLOCKS)) % tones.length];
      ctx.fillStyle = css(t, warm);
      ctx.fillRect(x + 2.5, y + 2.5, bw - 5, rh - 5);
      ctx.fillStyle = css(Math.min(1, t + 0.06), warm);
      ctx.fillRect(x + 2.5, y + 2.5, bw - 5, 7);
    }
  }
  const tex = sheetOf(c);
  stoneCache.set(key, tex);
  return tex;
}

// ---- The keep: one mesh, one draw -------------------------------------------------
//
// A crown tower is sculpted into ONE non-indexed mesh (KeepSculpt) drawn by
// ONE material (keepMaterial). Per-vertex flags tell the shader what each
// piece is:
//   aFlags.x  share of the live team colour (roofs, domes, trim, banner, flag)
//   aFlags.y  surface (KEEP_TEX: plain, stone, flat mark, roof, tile band)
//   aFlags.z  1 on silhouette-ink hull vertices
//   aFlags.w  self-glow (lit windows, embers, neon strips; below bloom)
//   aStage    the damage stages [from, to) the piece shows in, and (z) the
//             moving part it belongs to (PART, or a heap piece's index)
// so the team repaints by a uniform (colour-blind palette included), damage
// swaps merlons, holes and banners by a uniform, the ink costs no extra
// draw, and every part (a roof, the walls, the banner, a falling block) can
// tilt, shake and tumble by its own matrix in `uPose` with no extra draw.

/** The keep's moving parts (aStage.z): what towerMotion.ts poses. */
export const PART = {
  /** Paving, plinth and the lowest courses: never moves (the ruin's stump stands in its place). */
  still: 0,
  /** Everything above the stump line: walls, round corner towers, battlement and deck. */
  body: 1,
  /** The four roofs: front left, front right, back left, back right as the camera sees them. */
  capFL: 2,
  capFR: 3,
  capBL: 4,
  capBR: 5,
  /** The king's canopy. */
  canopy: 6,
  /** The team banner on the front, hanging from its rod. */
  banner: 7,
} as const;
export const KEEP_PARTS = 8;
/** Matrices a keep or heap material carries (a heap's pieces need the most). */
export const POSES = 18;

/** Surfaces a keep piece may have (aFlags.y; look/surface.ts SURF). `mark` is flat paint (cracks, holes): it casts no shadow. */
export const KEEP_TEX = SURF;

/** The surface of a keep piece that does not name one: by its colour (cloth and enamel in the team's colour stay plain). */
function keepSurf(geo: THREE.BufferGeometry, color: number, o: PartOpts): number {
  if (o.tex !== undefined) return o.tex;
  if (o.team || o.glow || color === HOLE || color === LAMP) return SURF.none;
  if (color === IRON) return SURF.iron;
  if (color === WOOD || color === WOOD_LT || color === WOOD_DK || color === CEDAR) return SURF.wood;
  if (color === VOUSSOIR_A || color === VOUSSOIR_B) return SURF.worn;
  return cutSurf(geo, surfaceOf(color));
}

/** Damage stage no standing tower reaches: "until the end". */
export const STAGE_END = 99;
/** The stage a falling keep turns to once its roofs have left it: roofs and base hide, the walls sink. */
export const STAGE_FALL = 9;

/** Silhouette ink (art bible: #1F1A2E, 1.6 CSS px, depth-pushed so only the outline survives). */
export const TOWER_INK = INK_COLOR;
export const TOWER_INK_PX = INK_PX;
/** How far (world units) the ink hull is pushed away from the camera. */
export const TOWER_INK_DEPTH = 0.45;

export interface PartOpts {
  /** Share of the live team colour, 0..1 (the vertex colour then holds only the shade). */
  team?: number;
  /** KEEP_TEX surface. */
  tex?: number;
  /** Add a silhouette-ink hull for this piece; "only" draws the hull alone (a simple hull for a stepped shape). */
  ink?: boolean | "only";
  /** Damage stages it shows in: from <= stage < to. */
  from?: number;
  to?: number;
  /** Self-glow (0..1 of its albedo added as emission; keep under the bloom threshold). */
  glow?: number;
  /** UV scale (u, v). */
  uv?: [number, number];
}

const VERT_FLOATS = { position: 3, normal: 3, uv: 2, color: 3, aFlags: 4, aStage: 3 } as const;

/** Accumulates painted, flagged pieces into one keep mesh. */
export class KeepSculpt {
  /** The moving part pieces are added to (PART, or a heap piece's index). */
  part: number = PART.still;
  /** The stage pieces show until, unless they say otherwise (a keep's roofs and base leave it as it falls: STAGE_FALL). */
  until: number = STAGE_END;
  private parts: THREE.BufferGeometry[] = [];
  private inks: THREE.BufferGeometry[] = [];
  verts = 0;
  constructor(private readonly shade: Shade = () => 1) {}

  add(geo: THREE.BufferGeometry, color: number, x = 0, y = 0, z = 0, ry = 0, shade: Shade | null = null, o: PartOpts = {}): number {
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (g !== geo) geo.dispose();
    if (!g.getAttribute("normal")) g.computeVertexNormals();
    if (ry) g.rotateY(ry);
    if (x || y || z) g.translate(x, y, z);
    const pos = g.getAttribute("position");
    const nor = g.getAttribute("normal");
    const n = pos.count;
    const stage = [o.from ?? 0, o.to ?? this.until, this.part];
    let added = 0;
    if (o.ink !== "only") {
      const col = new Float32Array(n * 3);
      C.set(color);
      const fn = shade ?? this.shade;
      for (let i = 0; i < n; i++) {
        const f = fn(pos.getX(i), pos.getY(i), pos.getZ(i), nor.getY(i), i);
        col[i * 3] = C.r * f;
        col[i * 3 + 1] = C.g * f;
        col[i * 3 + 2] = C.b * f;
      }
      const surf = keepSurf(geo, color, o);
      const uvSrc = g.getAttribute("uv");
      const laid = surf >= SURF.wood && surf !== SURF.dome;
      const uv = laid ? layUv(geo, g, surf, this.parts.length % 12) : new Float32Array(n * 2);
      const [us, vs] = o.uv ?? [1, 1];
      if (uvSrc && !laid) {
        for (let i = 0; i < n; i++) {
          uv[i * 2] = uvSrc.getX(i) * us;
          uv[i * 2 + 1] = uvSrc.getY(i) * vs;
        }
      }
      this.push(
        this.piece(
          new Float32Array(pos.array as ArrayLike<number>),
          new Float32Array(nor.array as ArrayLike<number>),
          uv,
          col,
          [o.team ?? 0, surf, 0, o.glow ?? 0],
          stage,
        ),
      );
      added += n;
    }
    if (o.ink) {
      // The hull: the same surface wound inside out, carrying smoothed
      // normals to push along (so hard edges never tear into fins).
      const sm = smoothedNormals(g);
      const hp = new Float32Array(n * 3);
      const hn = new Float32Array(n * 3);
      for (let t = 0; t + 2 < n; t += 3) {
        for (const [dst, src] of [[t, t], [t + 1, t + 2], [t + 2, t + 1]]) {
          hp[dst * 3] = pos.getX(src);
          hp[dst * 3 + 1] = pos.getY(src);
          hp[dst * 3 + 2] = pos.getZ(src);
          hn[dst * 3] = sm[src * 3];
          hn[dst * 3 + 1] = sm[src * 3 + 1];
          hn[dst * 3 + 2] = sm[src * 3 + 2];
        }
      }
      this.push(this.piece(hp, hn, new Float32Array(n * 2), new Float32Array(n * 3), [0, 0, 1, 0], stage), true);
      added += n;
    }
    g.dispose();
    return added;
  }

  box(w: number, h: number, d: number, color: number, x = 0, y = 0, z = 0, ry = 0, shade: Shade | null = null, o: PartOpts = {}): number {
    return this.add(new THREE.BoxGeometry(w, h, d), color, x, y, z, ry, shade, o);
  }

  /** A cylinder; `open` leaves off its caps. */
  cyl(rt: number, rb: number, h: number, color: number, x = 0, y = 0, z = 0, seg = 10, shade: Shade | null = null, o: PartOpts = {}, open = false): number {
    return this.add(new THREE.CylinderGeometry(rt, rb, h, seg, 1, open), color, x, y, z, 0, shade, o);
  }

  private piece(p: Float32Array, n: Float32Array, uv: Float32Array, c: Float32Array, flags: number[], stage: number[]): THREE.BufferGeometry {
    const count = p.length / 3;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(p, 3));
    g.setAttribute("normal", new THREE.BufferAttribute(n, 3));
    g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    g.setAttribute("color", new THREE.BufferAttribute(c, 3));
    const f = new Float32Array(count * 4);
    const s = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      f.set(flags, i * 4);
      s.set(stage, i * 3);
    }
    g.setAttribute("aFlags", new THREE.BufferAttribute(f, 4));
    g.setAttribute("aStage", new THREE.BufferAttribute(s, 3));
    return g;
  }

  private push(g: THREE.BufferGeometry, ink = false): void {
    (ink ? this.inks : this.parts).push(g);
    this.verts += g.getAttribute("position").count;
  }

  /**
   * Merge everything into one geometry: every surface, then every ink hull.
   * The first `bodyCount` vertices are the surfaces, so the shadow pass (and
   * the main pass with ink off) can stop there.
   */
  build(): { geometry: THREE.BufferGeometry; bodyCount: number } {
    let bodyCount = 0;
    for (const g of this.parts) bodyCount += g.getAttribute("position").count;
    const all = [...this.parts, ...this.inks];
    const merged = all.length ? mergeGeometries(all, false) : new THREE.BufferGeometry();
    for (const g of all) g.dispose();
    this.parts = [];
    this.inks = [];
    merged.computeBoundingSphere();
    merged.userData.bodyCount = bodyCount;
    return { geometry: merged!, bodyCount };
  }
}

/** Floats a keep vertex carries (for budgets and tests). */
export const KEEP_VERT_FLOATS = Object.values(VERT_FLOATS).reduce((a, b) => a + b, 0);

function canvas(w: number, h = w): { c: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return { c, ctx: c.getContext("2d")! };
}

let bandTex: THREE.CanvasTexture | null = null;

/**
 * Zellige band for the Golden Age parapet and turret drums: turquoise tile
 * with gold strapwork borders, cream round medallions ringed in gold around
 * terracotta hearts, and gold lozenges between them (THEME colours, never a
 * team colour). Owner rule: no star of any number of points, so every
 * medallion is round (they were eight-point stars of two squares).
 */
export function zelligeTexture(): THREE.CanvasTexture {
  if (bandTex) return bandTex;
  const { c, ctx } = canvas(ZELLIGE_W, ZELLIGE_H);
  paintZelligeBand(ctx);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  tex.userData.shared = true;
  bandTex = tex;
  return tex;
}

const ZELLIGE_W = 128;
const ZELLIGE_H = 32;

/** Paint the tile band (128 x 32) into `ctx`; exported for the ornament guard. */
export function paintZelligeBand(ctx: CanvasRenderingContext2D): void {
  const W = ZELLIGE_W;
  const H = ZELLIGE_H;
  const hex = (n: number): string => "#" + n.toString(16).padStart(6, "0");
  ctx.fillStyle = hex(0x168f8c);
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = hex(0xe2b84c);
  ctx.fillRect(0, 0, W, 5);
  ctx.fillRect(0, H - 5, W, 5);
  ctx.fillStyle = hex(0x8a6a22);
  ctx.fillRect(0, 5, W, 1);
  ctx.fillRect(0, H - 6, W, 1);
  const disc = (cx: number, cy: number, r: number, fill: string): void => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  };
  for (let i = 0; i < 4; i++) {
    const cx = i * 32 + 16;
    // A round medallion: a gold ring, a cream field, a terracotta heart.
    disc(cx, H / 2, 9.6, hex(0xe2b84c));
    disc(cx, H / 2, 8.2, "#f4ead2");
    disc(cx, H / 2, 4.6, hex(0xb85c38));
    // Small gold lozenges between the medallions.
    ctx.fillStyle = hex(0xe2b84c);
    ctx.save();
    ctx.translate(cx + 16, H / 2);
    ctx.rotate(Math.PI / 4);
    ctx.fillRect(-3, -3, 6, 6);
    ctx.restore();
  }
}

// ---- The keep material ----------------------------------------------------------

/** Ink uniforms that are the same for every keep. */
const KEEP_SHARED = {
  uTowerInk: { value: new THREE.Color(TOWER_INK) },
  uInkScale: { value: TOWER_INK_PX / OUTLINE_CSS_PX },
  uInkDepth: { value: TOWER_INK_DEPTH },
};

export interface KeepUniforms {
  /** The live team colour roofs, domes, trim, banner and flag wear. */
  uTeam: { value: THREE.Color };
  /** Damage stage shown (0 whole, 1, 2, 3; STAGE_FALL while it falls). */
  uStage: { value: number };
  /** One 4x4 matrix per moving part, column-major (towerMotion.ts writes them). */
  uPose: { value: Float32Array };
  /** Where the last blow landed (keep-local) and, in w, 1 while a hit flash shows: the flash stays by the blow. */
  uHit: { value: THREE.Vector4 };
  /** A beaten tower: the colour of the dust on it, and in w how far it has gone dull (0 standing or falling, 1 a ruin). */
  uRuin: { value: THREE.Vector4 };
}

/** GLSL: how much of its stone has chipped (0..1): more at each damage stage, most in a ruin. */
const KEEP_HURT = "(uStage > 0.5 ? 0.22 + 0.2 * min(uStage, 3.0) : 0.82 * uRuin.w)";

/**
 * What going dull does (uRuin.w 1), so nobody takes a ruin for a tower: its
 * stone keeps this share of its light, and its team colour this share of
 * its strength, under a coat of the floor's dust.
 */
export const RUIN_STONE = 0.6;
export const RUIN_TEAM = 0.42;
export const RUIN_DUST = 0.4;

/** POSES identity matrices. */
export function restPoses(): Float32Array {
  const m = new Float32Array(POSES * 16);
  for (let i = 0; i < POSES; i++) m[i * 16] = m[i * 16 + 5] = m[i * 16 + 10] = m[i * 16 + 15] = 1;
  return m;
}

const KEEP_VERT_PARS = /* glsl */ `
  attribute vec4 aFlags;
  attribute vec3 aStage;
  uniform float uStage;
  uniform mat4 uPose[${POSES}];
  varying vec4 vKeep;
  varying vec3 vKeepP;
`;
const KEEP_HIDE = /* glsl */ `uStage < aStage.x || uStage >= aStage.y`;
/** Move the vertex by its part's matrix (both passes). */
const KEEP_POSE = /* glsl */ `#include <begin_vertex>
         transformed = (uPose[int(aStage.z + 0.5)] * vec4(transformed, 1.0)).xyz;
         vKeepP = transformed;`;
/** How far (local units) from the blow a hit flash reaches. */
const HIT_REACH = 1.15;

/**
 * The keep's material: a painted toon (ramp + rim, like every sculpt) whose
 * shader reads the piece flags (see the section header). One per tower, so
 * its team colour, damage stage and poses are its own; every keep shares one
 * program. `depth` is the matching shadow-pass material (ink hulls and
 * flat marks cast nothing; lost pieces stop casting). `see` is the keep's
 * see-through window (seeThroughShader.ts): shut unless one of your troops
 * stands behind your own tower; the shadow it casts never changes.
 */
export function keepMaterial(map: THREE.Texture, team: number): { material: THREE.MeshToonMaterial; depth: THREE.MeshDepthMaterial; uniforms: KeepUniforms; see: SeeUniforms } {
  const uniforms: KeepUniforms = {
    uTeam: { value: new THREE.Color(team) },
    uStage: { value: 0 },
    uPose: { value: restPoses() },
    uHit: { value: new THREE.Vector4() },
    uRuin: { value: new THREE.Vector4(0, 0, 0, 0) }, // (a bare Vector4 has w 1)
  };
  const see = makeSeeUniforms();
  const mat = paintedToon(new THREE.MeshToonMaterial({ color: 0xffffff, vertexColors: true, map }));
  // Both sides: the ink hull is an offset surface pushed back in depth, so
  // only its rim past the silhouette shows, whichever way its faces turn.
  // With back faces culled, a roof cone's grazing back faces flipped under
  // the push and were culled, leaving ink at the tips only (the "whiskers").
  // Shadows keep the usual back-face casting.
  mat.side = THREE.DoubleSide;
  mat.shadowSide = THREE.BackSide;
  const toonHook = mat.onBeforeCompile.bind(mat);
  mat.onBeforeCompile = (sh, r) => {
    installSurface(sh, { surf: "vKeep.y", uv: "vMapUv", carried: true, damage: KEEP_HURT });
    toonHook(sh, r);
    Object.assign(sh.uniforms, INK, KEEP_SHARED, uniforms, { uBandTex: { value: zelligeTexture() } });
    sh.vertexShader = sh.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
         ${KEEP_VERT_PARS}
         uniform float uInkPx;
         uniform vec2 uInkViewport;
         uniform float uInkOn;
         uniform float uInkScale;
         uniform float uInkDepth;`,
      )
      .replace("#include <beginnormal_vertex>", "#include <beginnormal_vertex>\n objectNormal = mat3(uPose[int(aStage.z + 0.5)]) * objectNormal;")
      .replace("#include <begin_vertex>", KEEP_POSE)
      .replace(
        "#include <project_vertex>",
        `#include <project_vertex>
         vKeep = aFlags;
         if (${KEEP_HIDE}) {
           gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
         } else if (aFlags.z > 0.5) {
           if (uInkOn < 0.5) {
             gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
           } else {
             // An offset surface: grow the hull along its smoothed normal
             // in VIEW space by the ink width (CSS px turned into view
             // units at this depth), then push it back in depth. It shows
             // only where the normal lies in the screen plane (the
             // silhouette), at full width, and a cone's tip stays a tip:
             // a screen-space push fans the tip's vertices out into fins.
             vec3 inkN = normalize(normalMatrix * objectNormal);
             float inkU = 2.0 * gl_Position.w / (abs(projectionMatrix[1][1]) * uInkViewport.y);
             gl_Position = projectionMatrix * (mvPosition + vec4(inkN * uInkPx * uInkScale * inkU, 0.0));
             gl_Position.z += uInkDepth * abs(projectionMatrix[2][2]) * gl_Position.w;
           }
         }`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
         varying vec4 vKeep;
         varying vec3 vKeepP;
         uniform vec3 uTeam;
         uniform vec3 uTowerInk;
         uniform vec4 uHit;
         uniform vec4 uRuin;
         uniform float uStage;
         uniform sampler2D uBandTex;`,
      )
      .replace(
        "#include <map_fragment>",
        `{
           // Sample every sheet unconditionally (no texture reads in divergent flow).
           vec3 tStone = texture2D( map, vMapUv ).rgb;
           vec3 tBand = texture2D( uBandTex, vMapUv ).rgb;
           float code = floor( vKeep.y + 0.5 );
           diffuseColor.rgb *= mix( mix( vec3( 1.0 ), tStone, float( code == 1.0 ) ), tBand, float( code == 4.0 ) );
         }`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
         diffuseColor.rgb *= mix( vec3( 1.0 ), uTeam, vKeep.x );
         if ( uRuin.w > 0.0 ) {
           vec3 dull = mix( vec3( dot( diffuseColor.rgb, vec3( 0.3, 0.59, 0.11 ) ) ), diffuseColor.rgb, ${RUIN_TEAM.toFixed(2)} );
           dull = mix( diffuseColor.rgb * ${RUIN_STONE.toFixed(2)}, mix( dull, uRuin.rgb, ${RUIN_DUST.toFixed(2)} ) * 0.78, vKeep.x );
           diffuseColor.rgb = mix( diffuseColor.rgb, dull, uRuin.w );
         }`,
      )
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
         totalEmissiveRadiance *= mix( 1.0, 1.0 - smoothstep( 0.25, ${HIT_REACH.toFixed(2)}, distance( vKeepP, uHit.xyz ) ), uHit.w );
         totalEmissiveRadiance += diffuseColor.rgb * vKeep.w * (1.0 - uRuin.w);`,
      )
      // Pale stone, snow and lamps roll off under the bloom threshold, like every lit figure (look/material.ts).
      .replace("#include <dithering_fragment>", `${litClampGlsl()}\n if ( vKeep.z > 0.5 ) gl_FragColor = vec4( uTowerInk, 1.0 );\n #include <dithering_fragment>`);
    installSee(sh, see);
  };
  mat.customProgramCacheKey = () => `tower-keep-v5-${surfaceTier()}`;

  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  depth.onBeforeCompile = (sh) => {
    sh.uniforms.uStage = uniforms.uStage;
    sh.uniforms.uPose = uniforms.uPose;
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", `#include <common>\n${KEEP_VERT_PARS}`)
      .replace("#include <begin_vertex>", KEEP_POSE)
      .replace(
        "#include <project_vertex>",
        `#include <project_vertex>
         vKeep = aFlags;
         if (aFlags.z > 0.5 || abs(aFlags.y - 2.0) < 0.5 || ${KEEP_HIDE}) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);`,
      );
  };
  depth.customProgramCacheKey = () => "tower-keep-depth-v2";
  // The shadow material goes with its keep (disposeDeep only knows the visible one).
  mat.addEventListener("dispose", () => depth.dispose());
  return { material: mat, depth, uniforms, see };
}

/**
 * The ink hulls sit after the surfaces (geometry.userData.bodyCount): the
 * shadow pass never draws them, nor does the main pass with ink off (L4),
 * so they cost nothing where they do not show. Ink is sized per renderer.
 */
export function inkRangeHooks(mesh: THREE.Mesh): void {
  const g = mesh.geometry;
  const body = (g.userData.bodyCount as number | undefined) ?? Infinity;
  mesh.onBeforeRender = (renderer) => {
    fitInk(renderer);
    g.setDrawRange(0, INK.uInkOn.value > 0.5 ? Infinity : body);
  };
  mesh.onBeforeShadow = () => {
    g.setDrawRange(0, body);
  };
}

/** The finished keep mesh (cast and receive shadow; ink sized per renderer). */
export function keepMesh(s: KeepSculpt, map: THREE.Texture, team: number, name = "keep"): {
  mesh: THREE.Mesh;
  uniforms: KeepUniforms;
  see: SeeUniforms;
} {
  const { geometry } = s.build();
  const { material, depth, uniforms, see } = keepMaterial(map, team);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name;
  mesh.customDepthMaterial = depth;
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.userData.noBatch = true;
  inkRangeHooks(mesh);
  mesh.userData.keepUniforms = uniforms;
  return { mesh, uniforms, see };
}

// ---- Shared shapes ---------------------------------------------------------------

/** World-space (keep-local) point on face `face` at `along` across it and `out` from the centre. */
function onFace(face: number, along: number, out: number): [number, number] {
  const a = (face * Math.PI) / 2;
  return [along * Math.cos(a) + out * Math.sin(a), -along * Math.sin(a) + out * Math.cos(a)];
}

/** The face index (0 +z, 2 -z) toward a z sign. */
function zFace(sign: number): number {
  return sign > 0 ? 0 : 2;
}

/** A horseshoe arch outline (more than a half circle, narrower at the springing). */
function horseshoe(w: number, h: number, inset = 0): THREE.Shape {
  const r = w / 2 - inset;
  const springY = h - w / 2;
  const s = new THREE.Shape();
  const open = 0.28; // radians the horseshoe closes in below the centre line
  const nx = r * Math.cos(open);
  s.moveTo(-nx + inset * 0.2, inset);
  s.lineTo(-nx + inset * 0.2, springY - r * Math.sin(open));
  s.absarc(0, springY, r, Math.PI + open, -open, true);
  s.lineTo(nx - inset * 0.2, inset);
  s.closePath();
  return s;
}

/** A round-headed arch outline, `w` wide and `h` tall, its foot at y 0. */
function archShape(w: number, h: number): THREE.Shape {
  const r = w / 2;
  const s = new THREE.Shape();
  s.moveTo(-r, 0);
  s.lineTo(-r, h - r);
  s.absarc(0, h - r, r, Math.PI, 0, true);
  s.lineTo(r, 0);
  s.closePath();
  return s;
}

/** A thin box on wall face `face`, centred `along` across it at height y, `out` from the centre. */
function facePlaneBox(w: number, h: number, d: number, face: number, along: number, y: number, out: number): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(along, y, out);
  g.rotateY((face * Math.PI) / 2);
  return g;
}

/**
 * A borrowed part at the keep's tessellation (spheres at most 10 x 8). Shapes,
 * sizes and placement are the maker's own.
 */
function lighten(g: THREE.BufferGeometry): THREE.BufferGeometry {
  if (g.type === "SphereGeometry") {
    const p = (g as THREE.SphereGeometry).parameters;
    if (p.widthSegments > 10 || p.heightSegments > 8) return new THREE.SphereGeometry(p.radius, 10, 8, p.phiStart, p.phiLength, p.thetaStart, p.thetaLength);
  }
  return g.clone();
}

/** Radius of a roof cone (base `rb`) a share `t` up it: a gentle bell, wide at the eave. */
function coneR(rb: number, t: number): number {
  return rb * Math.pow(1 - t, 1.12);
}

/** Radius of a tiled roof's lip a share `t` up a cone of base `rb`. */
function lipR(rb: number, t: number): number {
  return coneR(rb, t) + rb * 0.1 * (1 - t * 0.6);
}

/** Quiet tones that tell one roof tile from the next. */
const TILE_TONES = [1.03, 0.94, 0.99] as const;

/**
 * A tiled cone as a child draws one: `tiers` broad courses, each overlapping
 * the one below with a bright lip over a deep shade line, and a soft
 * highlight down the sunny side. Real shapes, no tile picture, so it stays
 * crisp at any size and never shimmers. The ink is one smooth hull closing
 * to a single tip.
 */
function tieredCone(s: KeepSculpt, rb: number, h: number, x: number, y: number, z: number, tiers: number, seg: number, glint: Shade): void {
  const lip = rb * 0.1;
  for (let i = 0; i < tiers; i++) {
    const t0 = i / tiers;
    const t1 = (i + 1) / tiers;
    const y0 = y + t0 * h - 0.02;
    const y1 = y + t1 * h;
    const r0 = lipR(rb, t0);
    const r1 = i === tiers - 1 ? 0.004 : coneR(rb, t1);
    const lipH = Math.min(0.055, (h / tiers) * 0.26);
    // One broad tile per side of the cone (six vertices each), each its own quiet tone.
    const tile = (n: number): number => TILE_TONES[(Math.floor(n / 6) * 2 + i) % TILE_TONES.length];
    // The course: darkest right under the lip above it, lit toward its own edge.
    s.add(tileUv(new THREE.CylinderGeometry(r1, r0, y1 - y0 - lipH, seg, 1, true), seg, i, 0.1, 1), 0xffffff, x, (y0 + lipH + y1) / 2, z, i * (Math.PI / seg), (px, py, pz, ny, n) => (0.64 + 0.42 * smooth(y1, y0 + lipH, py)) * tile(n) * glint(px - x, py, pz - z, ny, n), { team: 1, tex: KEEP_TEX.roof });
    // Its lip: a bright rolled edge.
    s.add(tileUv(new THREE.CylinderGeometry(r0, r0 * 0.97, lipH, seg, 1, true), seg, i, 0.2, 0.4), 0xffffff, x, y0 + lipH / 2, z, i * (Math.PI / seg), (px, py, pz, ny, n) => 1.12 * tile(n) * glint(px - x, py, pz - z, ny, n), { team: 1, tex: KEEP_TEX.roof });
  }
  const pts = [new THREE.Vector2(rb + lip, -0.03)];
  for (let i = 0; i <= 3; i++) pts.push(new THREE.Vector2(i === 3 ? 0 : coneR(rb, i / 3) + (i ? lip * 0.5 : lip), (i / 3) * h + (i ? 0 : 0.01)));
  s.add(new THREE.LatheGeometry(pts, 12), 0, x, y, z, 0, null, { ink: "only" });
}

/** Lay a roof course on the tile sheet: one round tile to a side, this course's row, its height from `v0` to `v1` of a tile. */
function tileUv(g: THREE.BufferGeometry, seg: number, row: number, v0: number, v1: number): THREE.BufferGeometry {
  const uv = g.getAttribute("uv") as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * seg) / 4, (row + v0 + uv.getY(i) * (v1 - v0)) / 4);
  return g;
}

/** The onion dome's profile: [radius, height] in dome radii, from its collar to its tip. */
const DOME_PROFILE: readonly (readonly [number, number])[] = [
  [0.84, 0], [1.02, 0.34], [1.06, 0.68], [0.98, 1.02], [0.78, 1.36], [0.5, 1.63], [0.22, 1.84], [0.0, 1.97],
];
/** A Golden Age dome's ribs: ten round lobes, like a melon or a gourd (never a star's 5, 6, 8 or 9). */
export const DOME_LOBES = 10;

/**
 * An onion dome with ten bold ribs: the glazed, gourd-like domes of the old
 * city gates. Ribs are shaped and painted (bright ridge, deep furrow), so
 * they read at phone size without a tile picture.
 */
function ribbedDome(s: KeepSculpt, r: number, x: number, y: number, z: number, glint: Shade): void {
  const seg = DOME_LOBES * 2;
  const rows = DOME_PROFILE.length - 1;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  let climb = 0;
  for (let j = 0; j <= rows; j++) {
    const [pr, ph] = DOME_PROFILE[j];
    if (j) climb += Math.hypot(pr - DOME_PROFILE[j - 1][0], ph - DOME_PROFILE[j - 1][1]);
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2;
      const rr = pr * r * (i % 2 ? 0.89 : 1.02);
      pos.push(Math.sin(a) * rr, ph * r, Math.cos(a) * rr);
      // Two small glazed tiles to a lobe (eight to a sheet), squarish at the dome's widest.
      uv.push((i / seg) * (DOME_LOBES / 4), climb * 0.42);
    }
  }
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < seg; i++) {
      const p = j * (seg + 1) + i;
      const q = p + seg + 1;
      idx.push(p, p + 1, q);
      if (j < rows - 1) idx.push(p + 1, q + 1, q);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(uv), 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  s.add(g, 0xffffff, x, y, z, 0, (px, py, pz, ny) => {
    const a = Math.atan2(px - x, pz - z);
    const ridge = 0.5 + 0.5 * Math.cos(a * DOME_LOBES);
    const lift = smooth(0, 0.9 * r, py - y);
    return (0.62 + 0.42 * ridge) * (0.82 + 0.2 * lift) * glint(px - x, py, pz - z, ny, 0);
  }, { team: 1, tex: KEEP_TEX.dome });
  s.add(new THREE.LatheGeometry(DOME_PROFILE.map(([pr, ph]) => new THREE.Vector2(pr * r * 1.01, ph * r)), 12), 0, x, y, z, 0, null, { ink: "only" });
}

/** A flat strip along `pts` in the plane of `at` (which places a point of the wall), `w` wide in the middle, tapering to its ends. */
function crackStrip(pts: readonly (readonly [number, number])[], w: number, at: (u: number, v: number, lift: number) => [number, number, number], lift: number, du = 0, dv = 0): THREE.BufferGeometry {
  const out: number[] = [];
  const n = pts.length;
  const width = (i: number): number => w * (i === 0 ? 0.85 : i === n - 1 ? 0.05 : 1 - 0.55 * (i / (n - 1)));
  for (let i = 0; i + 1 < n; i++) {
    const [ax, ay] = pts[i];
    const [bx, by] = pts[i + 1];
    const l = Math.hypot(bx - ax, by - ay) || 1;
    const nx = -(by - ay) / l;
    const ny = (bx - ax) / l;
    const wa = width(i) / 2;
    const wb = width(i + 1) / 2;
    const q = [
      at(ax - nx * wa + du, ay - ny * wa + dv, lift), at(bx - nx * wb + du, by - ny * wb + dv, lift),
      at(bx + nx * wb + du, by + ny * wb + dv, lift), at(ax + nx * wa + du, ay + ny * wa + dv, lift),
    ];
    for (const k of [0, 1, 2, 0, 2, 3]) out.push(...q[k]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(out), 3));
  g.computeVertexNormals();
  return g;
}

// ---- Keep spec and result -------------------------------------------------------------

export interface KeepSpec2 {
  king: boolean;
  radius: number;
  height: number;
  /** Initial team colour (the uniform repaints it live). */
  team: number;
  /** Viewer-relative enemy (which stone and platform the look gives). */
  enemyTeam: boolean;
  /** +1 / -1: the z direction that faces the camera (gate, banner, breakable merlons). */
  camSide: number;
  /** +1 / -1: the z direction toward the opposing side (the cannon's aim). */
  facing: number;
  /** A cannon on the deck (the king, or a cannoneer's tower). */
  gun: boolean;
  flair: TowerFlair;
  /** The banner's pattern (the wardrobe, meta/wardrobe.ts): "usual" is the banner as it always was. */
  banner?: TowerBanner;
  style: TowerStyle;
  /** Golden Age dome maker (arena/build.ts towerDome): the keep wears its finial on its own ribbed domes. */
  dome?: DomeFactory;
  /** Head-top height of the crew (local units), to size the king's canopy; CREW_SLOT when unknown. */
  crewHeight?: number;
}

/** Makes an onion dome group (children: drum, bulb, tip, finial group). */
export type DomeFactory = (r: number, color: number) => THREE.Object3D;

/** A moving part's hinge (keep-local). */
export type PartPivots = readonly THREE.Vector3[];

export interface KeepBuild {
  mesh: THREE.Mesh;
  uniforms: KeepUniforms;
  /** The see-through window of the keep and its cannon (they share one material). */
  see: SeeUniforms;
  /** Where each moving part turns (indexed by PART). */
  pivots: PartPivots;
  /** Where the crew stands (local): the deck or the king's dais. */
  crew: THREE.Vector3;
  /** The highest silhouette points (roof tips, finials, canopy), and the lowest (gate foot, paving edge). */
  tops: YZ[];
  feet: YZ[];
  /** What breaks at each stage (stage 1 one merlon, 2 two more, 3 the gate's corner), for the chip FX. */
  chips: THREE.Vector3[][];
  /** Where smoke rises from stage 2 (the open roof) and, second, from stage 3 (the hole in the wall). */
  smoke: THREE.Vector3[];
  /** The broken roof's lit hole, where the last embers glow (stage 3). */
  ember: THREE.Vector3;
  /** The cannon (its own mesh on the keep's material, pivoting on its carriage), when there is one. */
  gunMesh: THREE.Mesh | null;
  /** Where the cannon's pivot sits (local). */
  gunAt: THREE.Vector3;
}

/** Crew slot height: the tallest crew a provider may hand over (world units), see shared rules 4. */
export const CREW_SLOT = 2.3;
/** The keep is built at this root scale (towers.ts TOWER_SCALE): crew slots are sized in world units. */
const TOWER_SCALE_HINT = 1.1;

// ---- Common keep pieces ---------------------------------------------------------------

interface Ctx {
  s: KeepSculpt;
  R: number;
  H: number;
  king: boolean;
  camSide: number;
  overhangY: number;
  wallTop: number;
  hwAt: (y: number) => number;
  /** The look's stone, its lit trims and its shade. */
  wall: number;
  stone: number;
  stoneLt: number;
  stoneDk: number;
  plat: number;
  lit: Shade;
  /** The painted highlight on a round roof: brighter toward the sun and the camera. */
  glint: Shade;
  flair: TowerFlair;
  banner: TowerBanner;
  style: TowerStyle;
  golden: boolean;
  dome: DomeFactory;
  /** The cannon's own sculpt (built at its pivot, facing +z). */
  gun: KeepSculpt;
  gunAt: THREE.Vector3;
  crewH: number;
  /** Corner towers: their radius, how far out they stand, and their top. */
  tr: number;
  tx: number;
  turretTop: number;
}

/** Stand-in dome when no maker is passed: no finial, in onionDome's child order. */
function plainDome(): THREE.Object3D {
  return new THREE.Group();
}

/** The painted highlight: a soft streak on the side turned to the sun (sky.ts: upper left) and the viewer. */
function glintFor(camSide: number): Shade {
  const gx = -0.72;
  const gz = 0.35 + 0.5 * camSide;
  const l = Math.hypot(gx, gz);
  return (x, _y, z) => {
    const r = Math.hypot(x, z);
    if (r < 1e-3) return 1.1;
    const k = Math.max(0, (x * gx + z * gz) / (r * l));
    return 0.93 + 0.27 * k * k * k;
  };
}

function ctxFor(spec: KeepSpec2): Ctx {
  const { king, radius: R, height: H, camSide, flair, style } = spec;
  const golden = style.edition === "golden";
  const wall = KEEP_STONE[spec.enemyTeam ? style.wall.enemy : style.wall.player];
  C.set(wall).lerp(new THREE.Color(style.battlement), 0.12);
  const stone = C.getHex();
  const plat = tone(spec.enemyTeam ? style.platform.enemy : style.platform.player, 1, 0.75);
  const overhangY = H - 0.36;
  const wallTop = R * 0.9;
  const lit: Shade = (_x, _y, _z, ny) => (ny < -0.4 ? 0.72 : ny > 0.7 ? 1.06 : 1);
  return {
    s: new KeepSculpt(lit),
    R,
    H,
    king,
    camSide,
    overhangY,
    wallTop,
    hwAt: (y) => R + (wallTop - R) * Math.min(1, Math.max(0, y / overhangY)),
    wall,
    stone,
    stoneLt: tone(wall, 1.06, 0.9),
    stoneDk: tone(stone, 0.72, 0.95),
    plat,
    lit,
    glint: glintFor(camSide),
    flair,
    banner: spec.banner ?? "usual",
    style,
    golden,
    dome: spec.dome ?? plainDome,
    gun: new KeepSculpt(lit),
    gunAt: new THREE.Vector3(),
    crewH: spec.crewHeight ?? CREW_SLOT / TOWER_SCALE_HINT,
    tr: R * 0.29,
    tx: R * 0.88,
    turretTop: H + (king ? 0.58 : 0.46),
  };
}

const GOLD = TOWER_GOLD;
const GOLD_DK = TOWER_GOLD_DARK;
const WOOD = 0xb87a3e;
const WOOD_LT = 0xd79a55;
const WOOD_DK = 0x6b4220;
const IRON = 0x474d5b;
/** The dark inside a hole or a doorway: a warm brown, never black. */
const HOLE = 0x5a3826;
/** Lit windows: a warm lamp behind glass; base and glow together stay well under the bloom threshold. */
const LAMP = 0xd9862e;
const LAMP_GLOW = 0.62;
const RUBY = 0xd61f4a;
const SNOW = 0xf4f8fc;
const TEAM: PartOpts = { team: 1 };
const FLAT: Shade = () => 1;

/** The stump line: everything below stays standing as the ruin. */
export const STUMP_Y = 0.72;
/** The top of the plinth: the walls, the round towers and the gate rise from here. */
const PLINTH_Y = 0.42;

/** How bright a wall is at height y: grounded at its foot, shaded under the battlement. */
function wallShade(c: Ctx, k = 1): Shade {
  return (_x, y) => k * (0.8 + 0.2 * smooth(PLINTH_Y - 0.1, PLINTH_Y + 0.7, y)) * (1 - 0.24 * smooth(c.overhangY - 0.4, c.overhangY + 0.05, y));
}

/**
 * The front wall faces the camera and away from the sun, so it is painted
 * brighter than the sides and gives back a little light of its own (well
 * under the bloom threshold): three clear planes, bright tops, a mid front,
 * shaded sides, never a muddy one.
 */
const FRONT_LIFT = 1.3;
const FRONT_GLOW = 0.16;

/** Paving, team inlay, plinth, the lowest courses and the round towers' feet (the still part). */
function buildBase(c: Ctx): void {
  const { s, R, plat, tr, tx, flair, stoneLt } = c;
  s.part = PART.still;
  const pw = R * 1.45;
  s.box(pw * 2 - 0.04, 0.16, pw * 2 - 0.04, tone(plat, 1.04), 0, 0.08, 0, 0, null, { tex: KEEP_TEX.cut });
  // Team inlay border with gold corner studs: whose tower this is, from above.
  const trimW = 0.18;
  const inlay = pw - 0.17;
  for (const sd of [-1, 1]) {
    s.box(inlay * 2 + trimW, 0.05, trimW, 0xffffff, 0, 0.17, sd * inlay, 0, null, TEAM);
    s.box(trimW, 0.05, inlay * 2 - trimW, 0xffffff, sd * inlay, 0.17, 0, 0, null, TEAM);
    for (const t of [-1, 1]) s.cyl(0.13, 0.15, 0.1, GOLD, sd * inlay, 0.2, t * inlay, 10);
  }
  // One broad plinth: a shaded face under a bright top edge.
  s.add(frustum(R * 1.23, R * 1.2, 0.16, PLINTH_Y - 0.06, 0, false), c.stoneDk, 0, 0, 0, 0, (_x, y) => 0.86 + 0.2 * ((y - 0.16) / 0.2), { ink: true, tex: KEEP_TEX.brick });
  s.add(frustum(R * 1.215, R * 1.19, PLINTH_Y - 0.06, PLINTH_Y, 0, true), stoneLt, 0, 0, 0, 0);
  // The team course round the foot of the walls and towers.
  const trim = flair.gildedTrim ? flair.trim : 0xffffff;
  const trimO: PartOpts = flair.gildedTrim ? {} : TEAM;
  s.add(frustum(c.hwAt(0.5) + 0.03, c.hwAt(0.5) + 0.02, PLINTH_Y, PLINTH_Y + 0.11, 0, true), trim, 0, 0, 0, 0, null, trimO);
  wallBand(c, 0.3, STUMP_Y);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      s.cyl(tr + 0.035, tr + 0.05, 0.11, trim, sx * tx, PLINTH_Y + 0.055, sz * tx, 14, null, trimO);
      drum(c, sx * tx, sz * tx, PLINTH_Y, STUMP_Y);
    }
  }
}

/** A stretch of the four walls from y0 to y1, the front one lifted (see FRONT_LIFT). */
function wallBand(c: Ctx, y0: number, y1: number): void {
  const shade = wallShade(c);
  const all = frustum(c.hwAt(y0), c.hwAt(y1), y0, y1, c.R * 2.02, false);
  for (let face = 0; face < 4; face++) {
    const front = face === zFace(c.camSide);
    const g = new THREE.BufferGeometry();
    for (const [name, attr] of Object.entries(all.attributes)) {
      const n = attr.itemSize * 6;
      g.setAttribute(name, new THREE.BufferAttribute((attr.array as Float32Array).slice(face * n, (face + 1) * n), attr.itemSize));
    }
    c.s.add(g, c.wall, 0, 0, 0, 0, (x, y, z, ny, i) => shade(x, y, z, ny, i) * (front ? FRONT_LIFT : 0.9), { tex: KEEP_TEX.stone, glow: front ? FRONT_GLOW : 0 });
  }
  all.dispose();
}

/** A stretch of a round corner tower: smooth stone in the walls' courses. */
function drum(c: Ctx, x: number, z: number, y0: number, y1: number, o: PartOpts = {}, r1 = c.tr): void {
  const TILE = c.R * 2.02;
  const g = new THREE.CylinderGeometry(r1, c.tr, y1 - y0, 14, 1, true);
  const uv = g.getAttribute("uv") as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i), (y0 + uv.getY(i) * (y1 - y0)) / TILE);
  const shade = wallShade(c, 1.1);
  c.s.add(g, c.wall, x, (y0 + y1) / 2, z, 0, shade, { tex: KEEP_TEX.stone, ink: true, ...o });
}

/** A lit arched window in a pale frame, on the camera's side of a round tower at (x, z). */
function drumWindow(c: Ctx, x: number, z: number, y: number, k: number, o: PartOpts = {}): void {
  const { s, camSide, tr, golden, stoneLt } = c;
  const ry = camSide > 0 ? 0 : Math.PI;
  const shape = (w: number, h: number): THREE.ShapeGeometry => new THREE.ShapeGeometry(golden ? horseshoe(w, h) : archShape(w, h), 5);
  s.add(shape(0.26 * k, 0.42 * k), stoneLt, x, y - 0.045 * k, z + camSide * (tr + 0.012), ry, FLAT, o);
  s.add(shape(0.16 * k, 0.31 * k), LAMP, x, y, z + camSide * (tr + 0.024), ry, (_x, py) => 0.85 + 0.35 * smooth(y + 0.3 * k, y, py), { glow: LAMP_GLOW, ...o });
}

/** The walls and round towers above the stump line (the body part). */
function buildUpper(c: Ctx): void {
  const { s, H, overhangY, tr, tx, turretTop, stoneLt, stoneDk, camSide, flair, golden, king } = c;
  s.part = PART.body;
  const yC = overhangY - 0.45;
  wallBand(c, STUMP_Y, yC);
  wallBand(c, yC, overhangY);
  const trim = flair.gildedTrim ? flair.trim : golden ? GOLD : stoneLt;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const x = sx * tx;
      const z = sz * tx;
      drum(c, x, z, STUMP_Y, turretTop);
      // A flared collar at the battlement's height, and the eave the roof sits on.
      s.cyl(tr + 0.075, tr + 0.005, 0.16, stoneLt, x, H - 0.1, z, 14, (_x, y) => 0.74 + 0.28 * smooth(H - 0.18, H - 0.03, y), {}, true);
      s.cyl(tr + 0.075, tr + 0.075, 0.07, trim, x, H + 0.015, z, 14);
      // Under the roof: a dark hollow with two rafters, seen once the roof tilts or falls.
      s.cyl(tr + 0.02, tr + 0.02, 0.03, HOLE, x, turretTop + 0.005, z, 14, FLAT);
      for (const d of [-0.3, 0.3]) s.box(tr * 1.7, 0.05, 0.06, WOOD_LT, x, turretTop + 0.035, z + d * tr * 1.2, 0.35, null, { from: 1 });
      s.cyl(tr + 0.05, tr + 0.06, 0.06, stoneDk, x, turretTop - 0.03, z, 14, null, {}, true);
      if (sz !== camSide) continue;
      // Lamps in the two front towers: one in the neck, one half way down (it goes dark on one side near the end).
      drumWindow(c, x, z, H + 0.1, king ? 1.15 : 0.95);
      const mid = PLINTH_Y + (H - PLINTH_Y) * 0.4;
      drumWindow(c, x, z, mid, king ? 1.3 : 1.05, sx === camSide ? { to: 2 } : {});
      if (sx === camSide) s.add(new THREE.ShapeGeometry(golden ? horseshoe(0.17 * (king ? 1.3 : 1.05), 0.32) : archShape(0.17 * (king ? 1.3 : 1.05), 0.32), 5), HOLE, x, mid, z + camSide * (tr + 0.024), camSide > 0 ? 0 : Math.PI, FLAT, { from: 2 });
    }
  }
}

/** Battlement: a flared cornice with the team course (a tile band in the Golden Age), parapet, bold merlons with their breakable three. */
function buildBattlement(c: Ctx): { out: number; pTop: number; chips: THREE.Vector3[][] } {
  const { s, R, H, overhangY, wallTop, stone, stoneLt, camSide, flair, golden, tx, tr } = c;
  s.part = PART.body;
  const out = R * 1.02;
  s.add(frustum(wallTop, out, overhangY, H - 0.17, 0, true), stone, 0, 0, 0, 0, (_x, y, _z, ny) => (ny < -0.2 ? 0.62 + 0.3 * ((y - overhangY) / 0.2) : 1));
  if (golden) {
    // Zellige band (turquoise and gold), its medallions big enough to count.
    s.add(frustum(out + 0.02, out + 0.02, H - 0.2, H + 0.04, 0, false), 0xffffff, 0, 0, 0, 0, () => 1.08, { tex: KEEP_TEX.band, uv: [1.5, 1] });
  } else {
    s.add(frustum(out + 0.02, out + 0.02, H - 0.18, H + 0.0, 0, false), 0xffffff, 0, 0, 0, 0, FLAT, TEAM);
  }
  s.add(frustum(out + 0.04, out + 0.04, H + 0.0, H + 0.06), flair.gildedTrim ? flair.trim : golden ? GOLD : stoneLt);
  // Parapet walls between the round towers.
  const pTop = H + 0.2;
  const run = (tx - tr) * 2 + 0.06;
  for (const sd of [-1, 1]) {
    s.box(run, pTop - H, 0.18, stone, 0, (pTop + H) / 2, sd * (out - 0.09), 0, null, { ink: true });
    s.box(0.18, pTop - H, run, stone, sd * (out - 0.09), (pTop + H) / 2, 0, 0, null, { ink: true });
  }
  // Merlons: three a side, square-shouldered with a bright cap. Stage 1
  // knocks out the camera row's middle one (a clear missing tooth over the
  // banner, not hidden by a roof); stage 2 its left neighbour and the
  // back row's middle one, both in view.
  const mW = R * 0.27;
  const mH = golden ? 0.36 : 0.3;
  const step = R * 0.39;
  const cap = flair.gildedTrim ? flair.trim : stoneLt;
  const merlon = (row: "a" | "b", side: number, i: number, o: PartOpts, h = mH, broken = false): void => {
    const along = row === "a";
    const x = along ? i * step : side * (out - 0.09);
    const z = along ? side * (out - 0.09) : i * step;
    const w = along ? mW : 0.22;
    const d = along ? 0.22 : mW;
    if (golden && !broken) {
      // Stepped merlon: two courses and a rounded crown.
      s.box(w, h * 0.55, d, stoneLt, x, pTop + h * 0.275, z, 0, null, o);
      s.box(along ? w * 0.6 : w, h * 0.3, along ? d : d * 0.6, cap, x, pTop + h * 0.7, z, 0, null, o);
      s.cyl(0.0, mW * 0.26, h * 0.28, cap, x, pTop + h * 0.98, z, 6, null, o);
      return;
    }
    s.box(w, h, d, stone, x, pTop + h / 2, z, broken ? 0.3 : 0, null, o);
    if (!broken) s.box(w + 0.05, 0.08, d + 0.05, cap, x, pTop + h + 0.02, z, 0, null, o);
  };
  const breakable = [
    { row: "a" as const, side: camSide, i: 0, lost: 1 },
    { row: "a" as const, side: camSide, i: -camSide, lost: 2 },
    { row: "a" as const, side: -camSide, i: 0, lost: 2 },
  ];
  const chips: THREE.Vector3[][] = [[], [], [], []];
  for (const side of [-1, 1]) {
    for (let i = -1; i <= 1; i++) {
      for (const row of ["a", "b"] as const) {
        const b = breakable.find((k) => k.row === row && k.side === side && k.i === i);
        if (!b) {
          merlon(row, side, i, {});
          continue;
        }
        merlon(row, side, i, { to: b.lost });
        // What is left: a jagged stub.
        merlon(row, side, i, { from: b.lost }, mH * 0.42, true);
        const along = row === "a";
        chips[b.lost].push(new THREE.Vector3(along ? i * step : side * (out - 0.09), pTop + 0.2, along ? side * (out - 0.09) : i * step));
      }
    }
  }
  return { out, pTop, chips };
}

/** The team banner on the camera face (its own part: it sways); torn and darker from stage 2. */
function buildBanner(c: Ctx, emblem: (ex: number, ey: number, ez: number, o: PartOpts) => void): THREE.Vector3 {
  const { s, king, camSide } = c;
  s.part = PART.banner;
  // Draped over the parapet on the camera face, clear above the gate.
  const bw = king ? 0.72 : 0.56;
  const bh = king ? 0.84 : 0.66;
  const top = c.H + 0.24;
  const z = camSide * (c.R * 1.02 + 0.075);
  const face = zFace(camSide);
  // Whole banner (stages 0-1): cloth, a lighter field, swallow tails.
  const whole: PartOpts = { team: 1, to: 2, tex: KEEP_TEX.cloth };
  s.add(facePlaneBox(bw, bh, 0.04, face, 0, top - bh / 2, Math.abs(z)), 0xffffff, 0, 0, 0, 0, (_x, y) => 0.82 + 0.22 * smooth(top - bh, top, y), whole);
  s.add(facePlaneBox(bw - 0.13, bh - 0.12, 0.045, face, 0, top - bh / 2 + 0.01, Math.abs(z) + 0.004), 0xffffff, 0, 0, 0, 0, null, { ...whole, team: 0.8 });
  for (const sx of [-1, 1]) {
    const tail = new THREE.ConeGeometry(bw / 3.4, 0.22, 4);
    tail.rotateX(Math.PI);
    tail.rotateY(Math.PI / 4);
    tail.scale(1, 1, 0.18);
    s.add(tail, 0xe6e6e6, (sx * bw) / 4, top - bh - 0.1, z, 0, null, whole);
  }
  emblem(0, top - bh * 0.48, z + camSide * 0.035, { to: 2 });
  bannerPattern(c, bw, bh, top, z + camSide * 0.035);
  // Torn banner (stage 2): a ragged, shorter cloth hanging askew, still in full team colour.
  const torn: PartOpts = { team: 0.92, from: 2, tex: KEEP_TEX.cloth };
  const tg = facePlaneBox(bw * 0.9, bh * 0.62, 0.04, face, 0, 0, Math.abs(z));
  tg.rotateZ(0.1 * camSide);
  tg.translate(0, top - bh * 0.33, 0);
  s.add(tg, 0xd8d8d8, 0, 0, 0, 0, null, torn);
  for (const [dx, len] of [[-0.18, 0.2], [0.04, 0.34], [0.2, 0.14]] as const) {
    const rag = new THREE.ConeGeometry(0.075, len, 4);
    rag.rotateX(Math.PI);
    rag.scale(1, 1, 0.25);
    s.add(rag, 0xd8d8d8, dx * (bw / 0.56), top - bh * 0.64 - len / 2 + 0.02, z + camSide * 0.004, 0, null, torn);
  }
  // Gold rod with ball ends (always there; it holds the cloth, so it stays with the walls).
  s.part = PART.body;
  const rod = new THREE.CylinderGeometry(0.04, 0.04, bw + 0.2, 8);
  rod.rotateZ(Math.PI / 2);
  s.add(rod, GOLD, 0, top + 0.01, z + camSide * 0.02);
  for (const sx of [-1, 1]) s.add(new THREE.SphereGeometry(0.065, 6, 4), GOLD, sx * (bw / 2 + 0.1), top + 0.01, z + camSide * 0.02);
  return new THREE.Vector3(0, top, z);
}

/** The pattern's light cloth: cream, never a team colour (and the same in the colour-blind palette). */
const PATTERN_CREAM = 0xf6ecd6;

/**
 * The wardrobe's banner pattern (S36), in cream and gold over the team
 * cloth: plain shapes, no writing, no crescent, no sign. On a side tower
 * it fills the field (its usual emblem steps aside); on the king's banner
 * it sits in a band under his emblem, which stays. Like the emblem, it is
 * gone from the torn banner of stage 2. A few dozen triangles in the
 * keep's one mesh: no extra draw.
 */
function bannerPattern(c: Ctx, bw: number, bh: number, top: number, ez: number): void {
  const { s, king, golden, lit, banner } = c;
  if (banner === "usual") return;
  const o: PartOpts = { to: 2 };
  const cx = 0;
  // Side towers: the field's middle. The king: a band just over the tails.
  const cy = king ? top - bh + 0.15 : top - bh * 0.5;
  const k = king ? 0.62 : 1;
  const w = bw - 0.16;
  const plate = (pw: number, ph: number, x: number, y: number, rot: number, color: number): void => {
    const g = new THREE.BoxGeometry(pw, ph, 0.02);
    if (rot) g.rotateZ(rot);
    s.add(g, color, x, y, ez, 0, lit, o);
  };
  switch (banner) {
    case "stripes": {
      // Two cream bands across the cloth.
      const gap = king ? 0.09 : 0.13;
      for (const dy of [-gap, gap]) plate(w, 0.055, cx, cy + dy * (king ? 0.5 : 1), 0, PATTERN_CREAM);
      if (king) plate(w, 0.045, cx, top - 0.1, 0, PATTERN_CREAM);
      break;
    }
    case "diamonds": {
      // Three gold lozenges: a column on a side tower, a row on the king's.
      for (const i of [-1, 0, 1]) {
        const gem = new THREE.OctahedronGeometry(0.085 * k);
        gem.scale(0.8, 1.1, 0.22);
        const x = king ? cx + i * 0.15 : cx;
        const y = king ? cy : cy + i * 0.17;
        s.add(gem, GOLD, x, y, ez, 0, lit, o);
      }
      break;
    }
    case "chevrons": {
      // Arrowheads pointing up: one on the king's, two stacked on a side tower.
      const arms = 0.17 * k;
      for (const y of king ? [cy] : [cy + 0.1, cy - 0.08]) {
        for (const sx of [-1, 1]) plate(arms, 0.05, cx + sx * arms * 0.34, y, sx * 0.72, PATTERN_CREAM);
      }
      break;
    }
    case "tree": {
      // Classic: a fir of three stacked tiers. Golden Age: a date palm.
      if (golden) {
        plate(0.045 * k, 0.26 * k, cx, cy - 0.06 * k, 0.06, 0xd9b77a);
        const crown = cy + 0.07 * k;
        for (const a of [-1.1, -0.55, 0, 0.55, 1.1]) {
          const len = 0.17 * k;
          plate(len, 0.04, cx + Math.sin(a) * len * 0.45, crown + Math.cos(a) * len * 0.22 - Math.abs(a) * 0.03, Math.PI / 2 - a, PATTERN_CREAM);
        }
      } else {
        plate(0.05 * k, 0.08 * k, cx, cy - 0.15 * k, 0, 0xd9b77a);
        for (const [dy, r] of [[-0.06, 0.13], [0.03, 0.105], [0.11, 0.08]] as const) {
          const tier = new THREE.ConeGeometry(r * k, 0.13 * k, 3);
          tier.scale(1, 1, 0.15);
          s.add(tier, PATTERN_CREAM, cx, cy + dy * k, ez, 0, lit, o);
        }
      }
      break;
    }
    case "pennants":
    case "quarters":
      runPattern(c, banner, cx, king ? cy : cy + 0.02, king ? 0.75 : 1.25, ez);
      break;
    case "crest": {
      // The Eid keepsake (S50): a rosette of ten round cream petals round a
      // gold heart, over a band of three gold diamonds. A flower, not a star:
      // round petals, ten of them (meta/keepsakes.ts). On the king's banner
      // the rosette sits in the band under his emblem and the diamonds flank it.
      const ring = king ? 0.075 : 0.105;
      const ry = king ? cy : cy + 0.05;
      // Flat discs facing the camera (a few triangles each): the whole crest
      // stays inside the patterns' budget of 120 triangles.
      const disc = (r: number, x: number, y: number, color: number, seg: number, lift: number): void => {
        const g = new THREE.CircleGeometry(r, seg);
        if (c.camSide < 0) g.rotateY(Math.PI);
        s.add(g, color, x, y, ez + c.camSide * lift, 0, lit, o);
      };
      for (let i = 0; i < CREST_PETALS; i++) {
        const a = (i / CREST_PETALS) * Math.PI * 2;
        disc(ring * 0.44, cx + Math.sin(a) * ring, ry + Math.cos(a) * ring, PATTERN_CREAM, 6, 0);
      }
      disc(ring * 0.62, cx, ry, GOLD, 8, 0.004);
      for (const i of [-1, 0, 1]) {
        const gem = new THREE.OctahedronGeometry(0.045 * (king ? 0.85 : 1));
        gem.scale(0.85, 1, 0.22);
        const x = king ? cx + i * 0.06 + Math.sign(i) * 0.14 : cx + i * 0.11;
        const y = king ? ry : ry - 0.2;
        if (king && i === 0) continue;
        s.add(gem, GOLD, x, y, ez, 0, lit, o);
      }
      break;
    }
    case "kite": {
      // The last Gatekeeper's look (S38): a cream kite (a diamond, longer
      // below) with a gold cross-stick, and a ribbon tail of three little
      // cream plates. On the king's banner it sits small in the band.
      const kk = king ? 0.55 : 1;
      const ky = king ? cy + 0.02 : cy + 0.05;
      const kite = new THREE.OctahedronGeometry(0.1 * kk);
      kite.scale(0.9, 1.35, 0.22);
      kite.translate(0, -0.02 * kk, 0);
      s.add(kite, PATTERN_CREAM, cx, ky, ez, 0, lit, o);
      plate(0.17 * kk, 0.02, cx, ky + 0.01 * kk, 0, GOLD);
      if (!king) {
        for (const [dx, dy, rot] of [[0.02, -0.17, 0.5], [-0.01, -0.22, -0.5], [0.02, -0.27, 0.5]] as const) {
          plate(0.05, 0.022, cx + dx, ky + dy, rot, PATTERN_CREAM);
        }
      }
      break;
    }
  }
}

/**
 * Four Banners' patterns (S41): two small cream pennants (any finished run)
 * and four squares, two cream and two gold, like a quartered field (the
 * full run). Plain shapes, a few plates each, inside the patterns' budget.
 */
function runPattern(c: Ctx, which: "pennants" | "quarters", cx: number, cy: number, k: number, ez: number): void {
  const { s, lit } = c;
  const o: PartOpts = { to: 2 };
  if (which === "pennants") {
    // Each a small triangle on a gold staff, side by side (a row on the king's band).
    for (const sx of [-1, 1]) {
      const x = cx + sx * 0.12 * k;
      const staff = new THREE.BoxGeometry(0.03 * k, 0.26 * k, 0.02);
      s.add(staff, GOLD, x - 0.04 * k, cy, ez, 0, lit, o);
      // A flat three-sided cone lying on its side: a triangle that points away from the staff.
      const flag = new THREE.ConeGeometry(0.075 * k, 0.17 * k, 3);
      flag.rotateZ(-Math.PI / 2);
      flag.scale(1, 1, 0.15);
      s.add(flag, PATTERN_CREAM, x + 0.045 * k, cy + 0.06 * k, ez, 0, lit, o);
    }
    return;
  }
  // Four squares in a two-by-two block, edge to edge: a gap between them
  // would show the banner's own colour as a thin cross (no cross is drawn).
  const q = 0.1 * k;
  for (const [dx, dy, color] of [
    [-1, 1, PATTERN_CREAM],
    [1, 1, GOLD],
    [-1, -1, GOLD],
    [1, -1, PATTERN_CREAM],
  ] as const) {
    const g = new THREE.BoxGeometry(q, q, 0.02);
    s.add(g, color, cx + (dx * q) / 2, cy + (dy * q) / 2, ez, 0, lit, o);
  }
}

/** The crest's petals (meta/keepsakes.ts): ten, like the floor's rosette, never a star's 5, 6, 8 or 9. */
export const CREST_PETALS = 10;

// ---- Damage, roofs and dressing -----------------------------------------------------

/**
 * Damage in shapes, on the keep's one mesh. It follows the tower's health
 * bar (towerStyles.ts DAMAGE_STAGES) and reads as a toy that has taken
 * knocks, never grim:
 * - stage 1: a bold crack down the right tower, two missing bricks, tiles
 *   off a roof (and, by towerMotion.ts, that roof tips);
 * - stage 2: a wider crack, a bricked hole, two boards nailed over the
 *   first crack (side by side: no crossed boards), a second roof tips, the
 *   banner is torn and a lamp goes dark;
 * - stage 3: the door hangs open, a hole glows with the last embers.
 * Everything keeps to the camera's side, where a child looks.
 */
function buildDamage(c: Ctx, gateTop: number): { hole: THREE.Vector3; ember: THREE.Vector3 } {
  const { s, R, H, king, camSide, tr, tx, hwAt, stoneLt, overhangY } = c;
  s.part = PART.body;
  const k = king ? 1.3 : 1;
  // A point of the front wall, or of a front round tower, `u` to the camera's right and `v` up.
  const wall = (u: number, v: number, lift: number): [number, number, number] => [u * camSide, v, camSide * (hwAt(v) + 0.02 + lift)];
  const tower = (side: number) => (u: number, v: number, lift: number): [number, number, number] => {
    const a = u / tr;
    const r = tr + 0.012 + lift;
    return [camSide * (side * tx + Math.sin(a) * r), v, camSide * (tx + Math.cos(a) * r)];
  };
  const right = tower(1);
  const left = tower(-1);
  type At = typeof wall;
  const line = (at: At, pts: [number, number][], w: number, from: number): void => {
    const mark: PartOpts = { tex: KEEP_TEX.mark, from };
    s.add(crackStrip(pts, w * 1.5, at, 0.004, 0.016, -0.012), stoneLt, 0, 0, 0, 0, () => 1.1, mark);
    s.add(crackStrip(pts, w, at, 0.012), HOLE, 0, 0, 0, 0, FLAT, mark);
  };
  /**
   * A crack: one nearly straight split, `len` long, down from (u, v) with
   * small kinks, and two short splinters off it. Never a curl or a zigzag:
   * those read as a squiggle, or a letter.
   */
  const crack = (at: At, u: number, v: number, len: number, from: number, flip = 1): void => {
    const p = (du: number, dv: number): [number, number] => [u + du * k * flip, v - dv * len];
    line(at, [p(0, 0), p(0.025, 0.22), p(-0.005, 0.42), p(0.035, 0.68), p(0.02, 1)], 0.062 * k, from);
    line(at, [p(0.025, 0.22), p(0.1, 0.32), p(0.125, 0.45)], 0.04 * k, from);
    line(at, [p(-0.005, 0.42), p(-0.075, 0.52), p(-0.09, 0.62)], 0.038 * k, from);
  };
  /** A missing brick: a dark gap with a lit sill. */
  const gap = (at: At, u: number, v: number, w: number, h: number, from: number, glow = 0): void => {
    const cells = 2;
    const mk = (u0: number, u1: number, v0: number, v1: number, lift: number): THREE.BufferGeometry => {
      const out: number[] = [];
      for (let i = 0; i < cells; i++) {
        const a = u0 + ((u1 - u0) * i) / cells;
        const b = u0 + ((u1 - u0) * (i + 1)) / cells;
        const q = [at(a, v0, lift), at(b, v0, lift), at(b, v1, lift), at(a, v1, lift)];
        for (const n of [0, 1, 2, 0, 2, 3]) out.push(...q[n]);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(out), 3));
      g.computeVertexNormals();
      return g;
    };
    const mark: PartOpts = { tex: KEEP_TEX.mark, from };
    s.add(mk(u - w / 2, u + w / 2, v - h / 2, v + h / 2, 0.016), HOLE, 0, 0, 0, 0, (_x, y) => 0.7 + 0.6 * ((v + h / 2 - y) / h), mark);
    s.add(mk(u - w / 2 - 0.01, u + w / 2 + 0.01, v - h / 2 - 0.035, v - h / 2 + 0.015, 0.024), stoneLt, 0, 0, 0, 0, () => 1.12, mark);
    if (glow) s.add(mk(u - w * 0.32, u + w * 0.32, v - h * 0.42, v - h * 0.1, 0.022), 0xd9581e, 0, 0, 0, 0, FLAT, { ...mark, glow });
  };
  const top = H - 0.2;
  const course = (R * 2.02) / STONE_COURSES;
  // Stage 1.
  crack(right, -0.02 * k, top, 0.82 * k, 1);
  gap(left, 0.05 * k, course * 2.5 + 0.02, 0.22 * k, course * 0.62, 1);
  gap(right, -0.13 * k, PLINTH_Y + 0.25, 0.18 * k, course * 0.55, 1);
  // Stage 2.
  crack(left, -0.04 * k, top, 0.62 * k, 2, -1);
  gap(left, -0.12 * k, course * 1.52, 0.2 * k, course * 0.6, 2);
  gap(left, 0.1 * k, course * 1.52, 0.17 * k, course * 0.5, 2);
  crack(wall, -0.2 * k, overhangY - 0.02, Math.max(0.2, overhangY - gateTop + 0.02), 2, -1);
  for (const dy of [0, -0.17 * k]) {
    // Two boards side by side over the first crack, each with its nails.
    const y = top - 0.3 * k + dy;
    const board = new THREE.BoxGeometry(0.44 * k, 0.1 * k, 0.05);
    board.rotateZ(-0.2 * camSide);
    const [x, , z] = right(0, y, 0.05);
    s.add(board, dy ? WOOD : WOOD_LT, x, y, z, 0, null, { from: 2 });
    for (const sx of [-1, 1]) s.box(0.045 * k, 0.045 * k, 0.03, IRON, x + sx * 0.16 * k, y - sx * 0.033 * k * camSide, z + camSide * 0.03, 0, null, { from: 2 });
  }
  // Stage 3: a wide hole through the front wall by the cornice, its embers still warm.
  const hu = 0.36 * k * (king ? 1.05 : 1);
  const hv = overhangY - 0.24 * k;
  gap(wall, hu, hv, 0.27 * k, 0.26 * k, 3, 0.5);
  gap(wall, hu - 0.1 * k, hv - 0.2 * k, 0.17 * k, 0.12 * k, 3);
  crack(right, 0.1 * k, PLINTH_Y + 0.6 * k, 0.48 * k, 3, -1);
  const [ex, , ez] = wall(hu, hv, 0.05);
  return { hole: new THREE.Vector3(ex, hv, ez), ember: new THREE.Vector3(ex, hv - 0.08, ez) };
}

/** A lathe slice of a roof's skin between two shares of its height, pushed out a hair: the patch where tiles are missing. */
function skinPatch(c: Ctx, r: number, h: number, t0: number, t1: number, phi: number, len: number, grow: number): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 4; i++) {
    const t = t0 + ((t1 - t0) * i) / 4;
    pts.push(c.golden ? new THREE.Vector2(domeR(t * h) * r + grow, t * h * r) : new THREE.Vector2(coneR(r, t) + r * 0.1 * (1 - t * 0.6) + grow, t * h));
  }
  return new THREE.LatheGeometry(pts, 5, phi, len);
}

/** The dome's radius (in dome radii) at height `y` (in dome radii). */
function domeR(y: number): number {
  for (let i = 1; i < DOME_PROFILE.length; i++) {
    const [r1, y1] = DOME_PROFILE[i];
    const [r0, y0] = DOME_PROFILE[i - 1];
    if (y <= y1) return r0 + ((r1 - r0) * (y - y0)) / (y1 - y0);
  }
  return 0;
}

/** A corner roof's size: its base radius and its height (a cone, or a dome with its finial). */
function capSize(c: Pick<Ctx, "R" | "king" | "golden" | "tr">): { r: number; h: number } {
  return c.golden ? { r: c.tr * 1.14, h: c.tr * 1.14 * 1.97 } : { r: c.tr + c.R * 0.16, h: c.R * 0.93 };
}

/**
 * One corner roof with its eave, finial and dressing, its foot at (x, y, z),
 * into `s` (the keep's, or a heap's fallen one). `torn`: tiles go missing on
 * the camera's side at that stage. Returns the height of its tip.
 */
function buildCap(c: Ctx, s: KeepSculpt, x: number, y: number, z: number, torn: number | null, o: PartOpts = {}): number {
  const { flair, golden, glint, camSide, style } = c;
  const { r, h } = capSize(c);
  const phi = (camSide > 0 ? 0 : Math.PI) - 0.55 - 0.3 * camSide * Math.sign(x || 1);
  const snow = style.extras.has("snowCaps");
  let tip: number;
  if (golden) {
    s.cyl(r * 0.92, r * 0.96, 0.07, flair.gildedTrim ? flair.trim : GOLD, x, y + 0.03, z, 14, null, o);
    const y0 = y + 0.06;
    ribbedDome(s, r, x, y0, z, glint);
    if (flair.goldRoofBands) s.cyl(r * 1.075, r * 1.075, 0.06, flair.trim, x, y0 + r * 0.68, z, 16, null, o, true);
    if (snow) s.add(new THREE.LatheGeometry([5, 6, 7].map((i) => new THREE.Vector2(DOME_PROFILE[i][0] * r * 1.03 + (i === 5 ? 0.03 : 0.014), DOME_PROFILE[i][1] * r + 0.01)), 12), SNOW, x, y0, z, 0, null, o);
    addFinial(s, c, r, x, y0, z, 1);
    if (torn !== null) {
      s.add(skinPatch(c, r, 1, 0.55, 1.25, phi + 0.12, 0.86, 0.02), HOLE, x, y0, z, 0, FLAT, { from: torn });
      for (const d of [0.32, 0.68]) s.add(skinPatch(c, r, 1, 0.6, 1.2, phi + d, 0.12, 0.035), WOOD_LT, x, y0, z, 0, FLAT, { from: torn });
    }
    tip = y0 + r * domeTop();
  } else {
    s.cyl(r * 0.98, r * 0.86, 0.07, 0x9c9c9c, x, y + 0.02, z, 14, null, { ...TEAM, ...o }, true);
    const y0 = y + 0.06;
    tieredCone(s, r, h, x, y0, z, 4, 14, glint);
    if (flair.goldRoofBands) {
      // Round the lips of the second and third courses.
      for (const t of [0.25, 0.5]) s.cyl(lipR(r, t) + 0.012, lipR(r, t) + 0.022, 0.08, flair.trim, x, y0 + t * h + 0.005, z, 18, null, o, true);
    }
    if (snow) {
      s.add(new THREE.LatheGeometry([0.6, 0.72, 0.86, 0.985].map((t, i) => new THREE.Vector2(coneR(r, t) + (i ? 0.035 : 0.055), t * h)), 12), SNOW, x, y0, z, 0, null, o);
      s.add(new THREE.TorusGeometry(r * 1.06, 0.05, 5, 14).rotateX(Math.PI / 2), SNOW, x, y0 + 0.02, z, 0, null, o);
    }
    if (torn !== null) {
      s.add(skinPatch(c, r, h, 0.2, 0.52, phi + 0.12, 0.86, 0.03), HOLE, x, y0, z, 0, FLAT, { from: torn });
      for (const d of [0.32, 0.68]) s.add(skinPatch(c, r, h, 0.22, 0.5, phi + d, 0.13, 0.045), WOOD_LT, x, y0, z, 0, FLAT, { from: torn });
    }
    // Finial: a gold ball, or a tall gilded spire (flair 1+).
    const tipY = y0 + h;
    const R = c.R;
    if (flair.gildedFinials) {
      s.add(new THREE.SphereGeometry(R * 0.075, 8, 6), flair.trim, x, tipY + 0.02, z, 0, null, o);
      s.add(new THREE.ConeGeometry(0.045, 0.3, 7), flair.trim, x, tipY + 0.2, z, 0, null, o);
      s.add(new THREE.SphereGeometry(0.05, 7, 5), flair.trimDark, x, tipY + 0.12, z, 0, null, o);
      tip = tipY + 0.35;
    } else {
      s.add(new THREE.SphereGeometry(R * 0.09, 8, 6), GOLD, x, tipY + 0.02, z, 0, null, o);
      tip = tipY + 0.02 + R * 0.09;
    }
  }
  return tip;
}

/** The dome maker's finial (its last child), in the trim's metal, on a dome of radius `r` standing at y0. */
function addFinial(s: KeepSculpt, c: Ctx, r: number, x: number, y0: number, z: number, scale: number): void {
  const d = c.dome(r, 0xffffff);
  const fin = d.children[3];
  if (fin) {
    fin.removeFromParent();
    fin.position.set(x, y0 + r * 1.95, z);
    fin.scale.setScalar(scale);
    fin.updateMatrixWorld(true);
    let i = 0;
    fin.traverse((m) => {
      const mesh = m as THREE.Mesh;
      if (!mesh.isMesh) return;
      s.add(lighten(mesh.geometry).applyMatrix4(mesh.matrixWorld), i++ && c.flair.gildedFinials ? c.flair.trimLight : GOLD);
    });
    fin.traverse(freeMesh);
  }
  d.traverse(freeMesh);
}

function freeMesh(o: THREE.Object3D): void {
  const m = o as THREE.Mesh;
  if (!m.isMesh) return;
  m.geometry.dispose();
  (m.material as THREE.Material).dispose();
}

/** The qubba's finial, scaled down from the dome maker's (the turret domes keep theirs whole). */
const QUBBA_FINIAL = 0.45;

/**
 * Height of an onion dome's finial top over the dome's foot, in dome radii:
 * the finial sits at 1.95 r and reaches 1.575 r above that (times its scale).
 */
function domeTop(finial = 1): number {
  return 1.95 + 1.575 * finial;
}

/** A corner's roof part, by where it stands (x sign, z sign) and which side the camera is on. */
function capPart(sx: number, sz: number, camSide: number): number {
  return (sz === camSide ? PART.capFL : PART.capBL) + (sx === camSide ? 1 : 0);
}

/** The four corner roofs, each its own part; returns their tips and hinges. */
function buildCaps(c: Ctx, tops: YZ[], pivots: THREE.Vector3[]): void {
  const { s, tx, turretTop, camSide } = c;
  for (const sz of [-1, 1]) {
    for (const sx of [-1, 1]) {
      const part = capPart(sx, sz, camSide);
      s.part = part;
      const x = sx * tx;
      const z = sz * tx;
      // Front left loses tiles first, then front right; the back ones only tip.
      const tip = buildCap(c, s, x, turretTop, z, part === PART.capFL ? 1 : part === PART.capFR ? 2 : null);
      tops.push({ y: tip, z });
      pivots[part] = new THREE.Vector3(x, turretTop + 0.03, z);
      if (part === PART.capFR) tops.push(buildFlag(c, new THREE.Vector3(x, tip - 0.12, z)));
    }
  }
}

/**
 * The team flag on the camera-right front roof, flying outward (away from
 * the keep); torn from stage 2. It leans with its roof. On the camera side
 * it stands lower on screen than the back roofs, so a far tower's HP plate
 * (over the back roofs) never meets it. Returns its tip.
 */
function buildFlag(c: Ctx, foot: THREE.Vector3): YZ {
  const { s } = c;
  const out = Math.sign(foot.x) || 1;
  s.cyl(0.032, 0.032, 0.8, 0x6b4a2c, foot.x, foot.y + 0.4, foot.z, 6);
  for (const torn of [false, true]) {
    const cloth = new THREE.BoxGeometry(torn ? 0.34 : 0.6, torn ? 0.28 : 0.36, 0.03);
    cloth.translate(out * (torn ? 0.19 : 0.32), 0.6, 0);
    if (torn) cloth.rotateZ(out * -0.25);
    s.add(cloth, 0xffffff, foot.x, foot.y, foot.z, 0, null, torn ? { team: 0.92, from: 2 } : { team: 1, to: 2 });
  }
  return { y: foot.y + 0.82, z: foot.z };
}

/** The king's canopy (its own part): gold posts, a team roof with a scalloped valance, or a ribbed qubba. Returns its tops. */
function buildCanopy(c: Ctx, at: THREE.Vector3): YZ[] {
  const { s, R, flair, golden, glint } = c;
  s.part = PART.canopy;
  const eave = at.y + c.crewH + 0.28;
  const pr = R * (golden ? 0.34 : 0.4);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      s.cyl(0.04, 0.05, eave - at.y, golden ? 0xf0e4c8 : GOLD, at.x + sx * pr, (eave + at.y) / 2, at.z + sz * pr, 8, null, { ink: true }, true);
    }
  }
  return [{ y: canopyRoof(c, s, at.x, eave, at.z, pr, glint, flair), z: at.z }];
}

/** The canopy's roof alone, its eave at (x, y, z) (the heap's fallen one too). Returns its tip's height. */
function canopyRoof(c: Ctx, s: KeepSculpt, x: number, eave: number, z: number, pr: number, glint: Shade, flair: TowerFlair): number {
  if (c.golden) {
    // A domed qubba, kept low so the far king's HP plate fits over it on a
    // phone: a short zellige drum on the posts under a team onion dome with
    // a smaller brass top than the turrets'.
    const drumH = 0.1;
    s.add(frustum(pr + 0.07, pr + 0.07, eave, eave + drumH, 0, true), 0xffffff, x, 0, z, 0, FLAT, { tex: KEEP_TEX.band, uv: [1, 1] });
    const dr = pr + 0.01;
    const domeY = eave + drumH;
    ribbedDome(s, dr, x, domeY, z, glint);
    addFinial(s, c, dr, x, domeY, z, QUBBA_FINIAL);
    if (flair.goldRoofBands) s.cyl(dr * 1.075, dr * 1.075, 0.06, flair.trim, x, domeY + dr * 0.68, z, 16, null, {}, true);
    return domeY + dr * domeTop(QUBBA_FINIAL);
  }
  // A round pavilion: a scalloped team valance with a gold hem under a tiled bell roof.
  const vr = pr + 0.16;
  const vh = 0.18;
  s.cyl(vr, vr, vh, 0xe0e0e0, x, eave - vh / 2, z, 20, null, TEAM, true);
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * Math.PI * 2;
    const flap = new THREE.SphereGeometry(0.1, 6, 2, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
    flap.scale(1, 0.9, 0.35);
    flap.rotateY(a);
    s.add(flap, k % 2 ? 0xffffff : 0xc4c4c4, x + Math.sin(a) * vr, eave - vh, z + Math.cos(a) * vr, 0, null, TEAM);
  }
  s.cyl(vr + 0.03, vr + 0.03, 0.05, GOLD, x, eave, z, 20, null, {}, true);
  const roofH = 0.72;
  tieredCone(s, vr, roofH, x, eave + 0.02, z, 4, 18, glint);
  if (flair.goldRoofBands) s.cyl(lipR(vr, 0.25) + 0.012, lipR(vr, 0.25) + 0.022, 0.08, flair.trim, x, eave + 0.025 + roofH * 0.25, z, 20, null, {}, true);
  const tip = eave + 0.02 + roofH;
  s.add(new THREE.SphereGeometry(0.08, 8, 6), GOLD, x, tip + 0.03, z);
  if (flair.gildedFinials) s.add(new THREE.ConeGeometry(0.04, 0.3, 7), flair.trim, x, tip + 0.22, z);
  return tip + (flair.gildedFinials ? 0.37 : 0.11);
}

/** Look-id extras that are not on the roofs (towerStyles.ts LOOK_EXTRAS). */
function buildExtras(c: Ctx, out: number): void {
  const { s, R, H, tr, tx, style, camSide, king } = c;
  const ex = style.extras;
  const k = king ? 1.3 : 1;
  const corners = [[-1, 1], [1, 1], [-1, -1], [1, -1]] as const;
  if (ex.has("snowCaps")) {
    // Snow along the parapet, drifts on the plinth.
    s.part = PART.body;
    const pTop = H + 0.2;
    const run = (tx - tr) * 2;
    for (const sd of [-1, 1]) {
      s.box(run, 0.06, 0.24, SNOW, 0, pTop + 0.03, sd * (out - 0.09));
      s.box(0.24, 0.06, run, SNOW, sd * (out - 0.09), pTop + 0.03, 0);
    }
    s.part = PART.still;
    for (const along of [-0.55, 0.6]) {
      const drift = new THREE.SphereGeometry(0.24 * k, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2);
      drift.scale(1.5, 0.45, 0.8);
      s.add(drift, SNOW, along * R * camSide, PLINTH_Y - 0.02, camSide * R * 1.1);
    }
  }
  s.part = PART.body;
  if (ex.has("emberCracks")) {
    // Two warm glowing seams up the front towers (below the bloom threshold).
    for (const side of [-1, 1]) {
      const at = (u: number, v: number, lift: number): [number, number, number] => {
        const a = u / tr;
        return [camSide * (side * tx + Math.sin(a) * (tr + 0.012 + lift)), v, camSide * (tx + Math.cos(a) * (tr + 0.012 + lift))];
      };
      const u = side * 0.12 * k;
      s.add(crackStrip([[u, STUMP_Y + 0.02], [u - 0.02 * k, STUMP_Y + 0.14 * k], [u + 0.015 * k, STUMP_Y + 0.3 * k], [u - 0.005 * k, STUMP_Y + 0.52 * k]], 0.075 * k, at, 0.004), 0xe0601e, 0, 0, 0, 0, FLAT, { tex: KEEP_TEX.mark, glow: 0.7 });
    }
  }
  if (ex.has("vines")) {
    // Ivy climbing three of the round towers: big leafy clumps.
    for (const [i, [sx, sz]] of ([[-1, camSide], [1, -camSide], [1, camSide]] as const).entries()) {
      for (let n = 0; n < (i === 2 ? 3 : 5); n++) {
        const a = (sz > 0 ? 0 : Math.PI) + sx * 0.7 + ((n * 37) % 7) / 7 - 0.5;
        const leaf = new THREE.IcosahedronGeometry((0.15 - n * 0.012) * k, 0);
        leaf.scale(1, 0.85, 0.7);
        s.add(leaf, n % 2 ? 0x57a848 : 0x3f8a3c, sx * tx + Math.sin(a) * tr, STUMP_Y + 0.02 + n * 0.21 * k, sz * tx + Math.cos(a) * tr);
      }
    }
  }
  if (ex.has("neonStrips")) {
    // Team-colour light strips up the round towers and round the cornice.
    for (const [sx, sz] of corners) {
      const h = H - 0.24 - (PLINTH_Y + 0.14);
      for (const a of [-0.8, 0.8]) {
        const dir = sz * camSide > 0 ? (camSide > 0 ? 0 : Math.PI) : camSide > 0 ? Math.PI : 0;
        s.box(0.06, h, 0.06, 0xffffff, sx * tx + Math.sin(dir + a) * (tr + 0.01), PLINTH_Y + 0.14 + h / 2, sz * tx + Math.cos(dir + a) * (tr + 0.01), dir + a, FLAT, { team: 0.55, glow: 0.7 });
      }
    }
    s.add(frustum(out + 0.05, out + 0.05, H - 0.12, H - 0.04, 0, false), 0xffffff, 0, 0, 0, 0, FLAT, { team: 0.55, glow: 0.7 });
  }
}

/**
 * The cannon (king, or a cannoneer's tower): a banded barrel on a wheeled
 * carriage, built at its own pivot facing +z so towers.ts can swing it at
 * the target (and sink a sleeping king's below the parapet).
 */
function buildGun(c: Ctx, spec: KeepSpec2, deckY: number, carriage: number, metal: number, bands: number[], wheels: boolean): void {
  const g = c.gun;
  const king = spec.king;
  c.gunAt.set(c.R * 0.5, deckY + 0.06, spec.facing * c.R * 0.46);
  g.box(0.3, 0.12, 0.4, carriage, 0, 0.06, 0);
  if (wheels) {
    for (const sx of [-1, 1]) {
      const wheel = new THREE.CylinderGeometry(0.11, 0.11, 0.05, 12);
      wheel.rotateZ(Math.PI / 2);
      g.add(wheel, IRON, sx * 0.18, 0.09, 0);
    }
  } else {
    for (const sx of [-1, 1]) g.box(0.05, 0.2, 0.34, carriage, sx * 0.16, 0.12, 0);
  }
  const br = king ? 0.16 : 0.13;
  const bl = king ? 0.8 : 0.62;
  const tilt = 1.35;
  const tube = new THREE.CylinderGeometry(br * 0.86, br * 1.1, bl, 14);
  tube.rotateX(tilt);
  g.add(tube, metal, 0, 0.22, 0.12, 0, null, { ink: true });
  [-0.3, 0.12, 0.47].forEach((along, i) => {
    const band = new THREE.CylinderGeometry(br * 1.14, br * 1.14, 0.09, 14);
    band.translate(0, along * bl, 0);
    band.rotateX(tilt);
    g.add(band, bands[i], 0, 0.22, 0.12);
  });
}

// ---- The two editions -----------------------------------------------------------------

/** A gate's opening in its wall face: width, height to the crown, and the height of its frame's top. */
interface Gate {
  w: number;
  h: number;
  top: number;
}

/** Classic: a round-headed timber gate with iron straps in a pale stone arch. */
function classicGate(c: Ctx): Gate {
  const { s, king, camSide, hwAt, stoneLt } = c;
  s.part = PART.body;
  const w = king ? 0.82 : 0.6;
  const h = king ? 1.02 : 0.78;
  const gz = camSide * (hwAt(PLINTH_Y) + 0.035);
  const ry = camSide > 0 ? 0 : Math.PI;
  const plate = (pw: number, ph: number, lift: number, color: number, shade: Shade | null, o: PartOpts = {}): void => {
    s.add(new THREE.ShapeGeometry(archShape(pw, ph), 10), color, 0, PLINTH_Y, gz + camSide * lift, ry, shade ?? FLAT, o);
  };
  plate(w + 0.26, h + 0.13, 0, stoneLt, (_x, y) => 0.92 + 0.16 * smooth(PLINTH_Y, PLINTH_Y + h, y));
  plate(w + 0.04, h + 0.02, 0.01, HOLE, FLAT);
  // The door: shaded under the arch; from stage 3 it is off its hinges.
  const door: PartOpts = { to: 3 };
  plate(w - 0.04, h - 0.03, 0.02, WOOD, (_x, y) => 1.12 - 0.36 * smooth(PLINTH_Y + h * 0.45, PLINTH_Y + h, y), door);
  for (const dx of [-w / 5.2, w / 5.2]) s.box(0.03, h * 0.86, 0.02, WOOD_DK, dx, PLINTH_Y + h * 0.43, gz + camSide * 0.026, 0, FLAT, door);
  for (const dy of [0.2, 0.62]) s.box(w - 0.04, 0.075, 0.03, IRON, 0, PLINTH_Y + h * dy, gz + camSide * 0.032, 0, () => 1.1, door);
  s.add(new THREE.SphereGeometry(0.055, 8, 6), GOLD, w * 0.24 * camSide, PLINTH_Y + h * 0.41, gz + camSide * 0.06, 0, null, door);
  const leaf = new THREE.BoxGeometry(w * 0.78, h * 0.72, 0.06);
  leaf.rotateZ(0.24 * camSide);
  s.add(leaf, WOOD, -w * 0.12 * camSide, PLINTH_Y + h * 0.36, gz + camSide * 0.05, 0, null, { from: 3 });
  s.box(w * 0.8, 0.075, 0.03, IRON, -w * 0.12 * camSide, PLINTH_Y + h * 0.36, gz + camSide * 0.09, 0, () => 1.1, { from: 3 });
  // Keystone.
  s.box(0.18, 0.2, 0.1, stoneLt, 0, PLINTH_Y + h + 0.06, gz + camSide * 0.02, 0, () => 1.06);
  return { w, h, top: PLINTH_Y + h + 0.13 };
}

/** Golden Age: a horseshoe gate with bold striped voussoirs, a cedar door with gold studs and a gold frame. */
function goldenGate(c: Ctx): Gate {
  const { s, king, camSide, hwAt, stoneLt } = c;
  s.part = PART.body;
  const w = king ? 0.76 : 0.56;
  const h = king ? 1.04 : 0.8;
  const gz = camSide * (hwAt(PLINTH_Y) + 0.035);
  const ry = camSide > 0 ? 0 : Math.PI;
  const fw = w + 0.26;
  const fh = h + 0.13;
  s.add(new THREE.ShapeGeometry(horseshoe(fw, fh), 12), stoneLt, 0, PLINTH_Y, gz, ry, FLAT);
  // Voussoirs: seven bold wedges round the arch.
  const springY = fh - fw / 2;
  const rO = fw / 2;
  const rI = w / 2 + 0.005;
  const n = 7;
  const a0 = -0.28;
  const a1 = Math.PI + 0.28;
  for (let k = 0; k < n; k++) {
    const ta = a0 + ((a1 - a0) * k) / n;
    const tb = a0 + ((a1 - a0) * (k + 1)) / n;
    const sh = new THREE.Shape();
    sh.moveTo(Math.cos(ta) * rI, Math.sin(ta) * rI);
    sh.lineTo(Math.cos(ta) * rO, Math.sin(ta) * rO);
    sh.absarc(0, 0, rO, ta, tb, false);
    sh.lineTo(Math.cos(tb) * rI, Math.sin(tb) * rI);
    sh.absarc(0, 0, rI, tb, ta, true);
    const g = new THREE.ShapeGeometry(sh, 3);
    g.translate(0, springY, 0.012);
    s.add(g, k % 2 ? VOUSSOIR_B : VOUSSOIR_A, 0, PLINTH_Y, gz, ry, FLAT);
  }
  const plate = (pw: number, ph: number, lift: number, color: number, shade: Shade, o: PartOpts = {}): void => {
    const g = new THREE.ShapeGeometry(horseshoe(pw, ph), 10);
    s.add(g, color, 0, PLINTH_Y, gz + camSide * lift, ry, shade, o);
  };
  plate(w + 0.02, h, 0.02, HOLE, FLAT);
  const door: PartOpts = { to: 3 };
  plate(w - 0.05, h - 0.04, 0.028, CEDAR, (_x, y) => 1.15 - 0.4 * smooth(PLINTH_Y + h * 0.4, PLINTH_Y + h, y), door);
  s.box(0.03, h * 0.9, 0.02, WOOD_DK, 0, PLINTH_Y + h * 0.45, gz + camSide * 0.032, 0, FLAT, door);
  for (const [dx, dy] of [[-0.24, 0.2], [0.24, 0.2], [-0.24, 0.48], [0.24, 0.48]] as const) {
    s.add(new THREE.SphereGeometry(0.045, 6, 5), GOLD, dx * w, PLINTH_Y + dy * h, gz + camSide * 0.045, 0, null, door);
  }
  const leaf = new THREE.BoxGeometry(w * 0.74, h * 0.7, 0.06);
  leaf.rotateZ(0.24 * camSide);
  s.add(leaf, CEDAR, -w * 0.12 * camSide, PLINTH_Y + h * 0.35, gz + camSide * 0.05, 0, null, { from: 3 });
  // A square gold frame round the arch (the alfiz of the old gates).
  for (const sx of [-1, 1]) s.box(0.06, fh + 0.1, 0.05, GOLD, sx * (fw / 2 + 0.03), PLINTH_Y + (fh + 0.1) / 2, gz + camSide * 0.012);
  s.box(fw + 0.12, 0.06, 0.05, GOLD, 0, PLINTH_Y + fh + 0.09, gz + camSide * 0.012);
  return { w, h, top: PLINTH_Y + fh + 0.12 };
}

const VOUSSOIR_A = 0xc06a3e;
const VOUSSOIR_B = 0xfaf0d8;
const CEDAR = 0x8a4f28;

/** Build a crown tower keep for either edition (see the section header). */
export function craftKeep(spec: KeepSpec2): KeepBuild {
  const c = ctxFor(spec);
  const { s, R, H, king, camSide, hwAt, stoneLt, flair, golden } = c;
  const pivots: THREE.Vector3[] = [];
  for (let i = 0; i < KEEP_PARTS; i++) pivots.push(new THREE.Vector3(0, STUMP_Y, 0));
  const tops: YZ[] = [];
  s.until = STAGE_FALL;
  buildBase(c);
  s.until = STAGE_END;
  buildUpper(c);
  const gate = golden ? goldenGate(c) : classicGate(c);
  // Two broad steps down to the paving.
  s.part = PART.still;
  s.until = STAGE_FALL;
  s.box(gate.w + 0.3, 0.1, 0.24, stoneLt, 0, PLINTH_Y - 0.05, camSide * (hwAt(0.5) + 0.26));
  s.box(gate.w + 0.42, 0.12, 0.2, stoneLt, 0, 0.22, camSide * (hwAt(0.4) + 0.36));
  s.until = STAGE_END;

  const { out, chips } = buildBattlement(c);
  pivots[PART.banner] = buildBanner(c, (ex, ey, ez, o) => {
    if (king && golden) {
      // A round gold rosette with a cream ring and a ruby heart (no star).
      for (const [r, color, lift] of [[0.17, GOLD, 0], [0.12, PATTERN_CREAM, 0.01], [0.07, RUBY, 0.02]] as const) {
        s.add(new THREE.CylinderGeometry(r, r, 0.03, 14).rotateX(Math.PI / 2), color, ex, ey, ez + camSide * lift, 0, null, o);
      }
    } else if (king) {
      // A gold five-point crown.
      s.box(0.42, 0.12, 0.035, GOLD, ex, ey - 0.09, ez, 0, null, o);
      for (const dx of [-0.16, 0, 0.16]) {
        const spike = new THREE.ConeGeometry(0.075, dx === 0 ? 0.24 : 0.18, 4);
        spike.scale(1, 1, 0.3);
        s.add(spike, GOLD, ex + dx, ey + (dx === 0 ? 0.08 : 0.05), ez, 0, null, o);
      }
      s.add(new THREE.SphereGeometry(0.04, 6, 5), RUBY, ex, ey - 0.09, ez + camSide * 0.02, 0, null, o);
    } else if (!golden && c.banner === "usual") {
      const gem = new THREE.OctahedronGeometry(0.17);
      gem.scale(0.8, 1.1, 0.22);
      s.add(gem, GOLD, ex, ey, ez, 0, null, o);
    }
    if (flair.jewelCrest) s.add(new THREE.OctahedronGeometry(0.075), RUBY, ex, ey + 0.24, ez + camSide * 0.03, 0, null, o);
  });

  // The deck inside the parapet: pale boards (or pale stone) with a round inlay under the crew.
  s.part = PART.body;
  const deckY = H + 0.04;
  const dHw = out - 0.14;
  s.box(dHw * 2, 0.06, dHw * 2, golden ? tone(c.plat, 1.02) : WOOD_LT, 0, deckY, 0);
  if (!golden) for (const i of [-1, 0, 1]) s.box(0.03, 0.012, dHw * 2 - 0.04, WOOD, (i * dHw) / 1.7, deckY + 0.032, 0, 0, FLAT);
  if (!king) {
    const ring = (r0: number, r1: number, color: number, o: PartOpts): void => {
      s.add(new THREE.RingGeometry(r0, r1, 20).rotateX(-Math.PI / 2), color, 0, deckY + 0.042, 0, 0, FLAT, o);
    };
    ring(R * 0.44, R * 0.58, golden ? 0x1f9c98 : 0xffffff, golden ? {} : TEAM);
    ring(R * 0.58, R * 0.63, GOLD, {});
  }
  const { hole, ember } = buildDamage(c, gate.top);
  chips[3].push(hole);

  s.until = STAGE_FALL;
  buildCaps(c, tops, pivots);
  s.until = STAGE_END;

  // Royal dais and canopy (king): the king stands on the dais under a team canopy.
  let crew = new THREE.Vector3(0, deckY + 0.03, 0);
  if (king) {
    const dz = -camSide * R * 0.18;
    s.part = PART.body;
    s.cyl(R * 0.5, R * 0.56, 0.14, stoneLt, 0, deckY + 0.1, dz, 18);
    s.cyl(R * 0.52, R * 0.52, 0.035, GOLD, 0, deckY + 0.18, dz, 18);
    s.cyl(R * 0.42, R * 0.42, 0.02, 0xffffff, 0, deckY + 0.205, dz, 18, null, TEAM);
    crew = new THREE.Vector3(0, deckY + 0.215, dz);
    // The Golden Age qubba is narrower, so it is set back less than the Classic pavilion.
    const at = new THREE.Vector3(0, crew.y, dz - camSide * (golden ? 0.12 : 0.22));
    pivots[PART.canopy].copy(at);
    s.until = STAGE_FALL;
    tops.push(...buildCanopy(c, at));
    s.until = STAGE_END;
  }
  if (spec.gun) {
    if (golden) buildGun(c, spec, deckY, CEDAR, 0xb8862e, [GOLD, GOLD, GOLD], false);
    else buildGun(c, spec, deckY, WOOD_DK, IRON, [GOLD_DK, GOLD_DK, GOLD], true);
  }
  buildExtras(c, out);

  const { mesh, uniforms, see } = keepMesh(s, stoneTexture(golden), spec.team, king ? "king-keep" : "princess-keep");
  let gunMesh: THREE.Mesh | null = null;
  if (c.gun.verts > 0) {
    gunMesh = new THREE.Mesh(c.gun.build().geometry, mesh.material);
    gunMesh.name = "cannon";
    gunMesh.customDepthMaterial = mesh.customDepthMaterial;
    gunMesh.castShadow = gunMesh.receiveShadow = true;
    gunMesh.userData.noBatch = true;
    inkRangeHooks(gunMesh);
    gunMesh.position.copy(c.gunAt);
  }
  const fl = pivots[PART.capFL];
  return {
    mesh,
    uniforms,
    see,
    pivots,
    crew,
    tops,
    feet: [
      { y: PLINTH_Y, z: camSide * (hwAt(PLINTH_Y) + 0.05) },
      { y: 0, z: camSide * R * 1.45 },
    ],
    chips,
    smoke: [new THREE.Vector3(fl.x, fl.y + 0.35, fl.z), hole],
    ember,
    gunMesh,
    gunAt: c.gunAt.clone(),
  };
}

// ---- Ruin ---------------------------------------------------------------------------

/**
 * A flat ring (facing up) from `r0` to `r1` whose edges are torn: each
 * spoke's inner radius shrinks by up to `j0`, its outer grows by up to `j1`
 * (shares of the radius), from the ruin's seeded `rand`.
 */
function raggedRing(r0: number, r1: number, j0: number, j1: number, n: number, rand: () => number): THREE.BufferGeometry {
  const pos: number[] = [];
  const spoke: [number, number, number, number][] = [];
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2;
    const ri = r0 * (1 - j0 * rand());
    const ro = r1 * (1 + j1 * (rand() - 0.35));
    spoke.push([Math.cos(a) * ri, Math.sin(a) * ri, Math.cos(a) * ro, Math.sin(a) * ro]);
  }
  for (let k = 0; k < n; k++) {
    const [ax, az, bx, bz] = spoke[k];
    const [cx, cz, dx, dz] = spoke[(k + 1) % n];
    // Wound to face up (+y).
    pos.push(ax, 0, az, cx, 0, cz, bx, 0, bz);
    pos.push(bx, 0, bz, cx, 0, cz, dx, 0, dz);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(pos), 3));
  const nor = new Float32Array(pos.length);
  for (let i = 1; i < nor.length; i += 3) nor[i] = 1;
  g.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  return g;
}

export interface RuinSpec {
  king: boolean;
  radius: number;
  team: number;
  enemyTeam: boolean;
  camSide: number;
  style: TowerStyle;
  seed: number;
  dome?: DomeFactory;
}

/** The heap's moving pieces (aStage.z in the heap mesh): the mound, the four roofs, the blocks, the flag, the king's canopy roof. */
export const HEAP = { mound: 0, caps: 1, blocks: 5, blockCount: 9, flag: 14, canopy: 15 } as const;

/** A ruin: the stump (there as the walls sink), the heap (its pieces fly in) and how each piece flies (towerCollapse.ts). */
export interface RuinBuild {
  stump: THREE.Mesh;
  heap: THREE.Mesh;
  /** One flight per moving heap piece, by its index in the heap's `uPose`. */
  flights: { part: number; piece: FallPiece }[];
}

/**
 * What a fallen tower leaves: its paving and plinth, the round towers broken
 * off at uneven heights, a low tidy heap with the four roofs that tumbled
 * onto it, a few big blocks and a torn scrap of the team's banner. Low on
 * purpose: troops cross here once the lane is open, and must never vanish
 * behind it. The heap's pieces are built where they come to rest and fly in
 * from where they stood on the tower, so nothing swaps or pops at the end.
 */
export function craftRuin(spec: RuinSpec): RuinBuild {
  const height = spec.king ? 2.7 : 2.15;
  const c = ctxFor({
    king: spec.king,
    radius: spec.radius,
    height,
    team: spec.team,
    enemyTeam: spec.enemyTeam,
    camSide: spec.camSide,
    facing: spec.camSide,
    gun: false,
    flair: towerFlair(0),
    style: spec.style,
    dome: spec.dome,
  });
  const { s, R, tr, tx, hwAt, stone, stoneDk, camSide, wall, king } = c;
  const rand = seededRandom(spec.seed);
  buildBase(c);
  // Soot on the paving round the stump: the paving's own tone darkened, not
  // a black ring (the burnt ground past the paving is the soft scorch decal
  // towers.ts lays, tinted toward the floor).
  s.add(raggedRing(R * 1.1, R * 1.34, 0.0, 0.05, 28, rand), tone(c.plat, 0.72, 0.8), 0, 0.163, 0, 0, FLAT);
  // The round towers, broken off at uneven heights: tall at the back, low in front.
  const stubs = [0.3, 0.12, 0.52, 0.4];
  for (const [i, [sx, sz]] of ([[-camSide, camSide], [camSide, camSide], [-camSide, -camSide], [camSide, -camSide]] as const).entries()) {
    const h = stubs[i] * (king ? 1.3 : 1);
    const g = new THREE.CylinderGeometry(tr, tr, h, 9, 1, true);
    const p = g.getAttribute("position") as THREE.BufferAttribute;
    const jag: number[] = [];
    for (let k = 0; k < 9; k++) jag.push((rand() - 0.5) * 0.26);
    for (let k = 0; k < p.count; k++) if (p.getY(k) > 0) p.setY(k, p.getY(k) + jag[k % 10 === 9 ? 0 : k % 10]);
    s.add(g, wall, sx * tx, STUMP_Y + h / 2, sz * tx, 0, (_x, y) => 0.95 + 0.15 * smooth(STUMP_Y, STUMP_Y + h, y), { tex: KEEP_TEX.stone, ink: true, uv: [1, h / (R * 2.02)] });
    s.cyl(tr * 0.96, tr * 0.96, 0.04, HOLE, sx * tx, STUMP_Y + Math.max(0.03, h - 0.16), sz * tx, 9, FLAT);
  }
  // Broken courses along the walls between them, with a gap where the gate was.
  const TILE = R * 2.02;
  for (let face = 0; face < 4; face++) {
    for (let k = -1; k <= 1; k++) {
      if (face === zFace(camSide) && k === 0) continue;
      const h = 0.08 + rand() * (face === zFace(camSide) ? 0.12 : 0.3);
      const w = R * 0.4;
      const [x, z] = onFace(face, k * w, hwAt(STUMP_Y) - 0.09);
      s.add(new THREE.BoxGeometry(w * 0.97, h, 0.2), wall, x, STUMP_Y + h / 2 - 0.02, z, (face * Math.PI) / 2, null, { tex: KEEP_TEX.stone, uv: [w / TILE, h / TILE] });
    }
  }
  s.box(hwAt(STUMP_Y) * 1.8, 0.1, hwAt(STUMP_Y) * 1.8, stoneDk, 0, STUMP_Y - 0.03, 0, 0, () => 0.85);
  const gz = camSide * (hwAt(0.6) + 0.03);
  s.box(R * 0.5, STUMP_Y - PLINTH_Y + 0.02, 0.04, HOLE, 0, (STUMP_Y + PLINTH_Y) / 2, gz, 0, FLAT);
  const tex = stoneTexture(c.golden);
  const stump = keepMesh(s, tex, spec.team, "ruin-stump");

  // The heap.
  const h = new KeepSculpt((_x, _y, _z, ny) => (ny > 0.6 ? 1.08 : ny < -0.4 ? 0.7 : 0.92));
  const flights: RuinBuild["flights"] = [];
  h.part = HEAP.mound;
  // A low rubble mound inside the walls, spilling out of the gate.
  const mound = new THREE.IcosahedronGeometry(R * 0.72, 1);
  mound.scale(1, 0.42, 1);
  h.add(mound, tone(stone, 0.9), 0, STUMP_Y - 0.06, 0, 0.3);
  const spill = new THREE.IcosahedronGeometry(R * 0.42, 1);
  spill.scale(1.15, 0.6, 0.9);
  h.add(spill, tone(stone, 0.86), 0, PLINTH_Y - 0.12, camSide * R * 0.98, 0.8, null, { ink: true });

  // The four roofs come to rest where each would roll: front left hung over its stub, front right by
  // the steps, back left on the heap, back right askew on its own stub like a tipped hat.
  const { r: cr, h: ch } = capSize(c);
  const mid = ch * 0.36;
  const laid = Math.PI / 2 + Math.atan(cr / ch) * (c.golden ? 0.35 : 0.85);
  const rests: { u: number; w: number; y: number; tilt: number; turns: number; up: number }[] = [
    { u: -0.74, w: 1.02, y: 0.66 + cr * 0.62, tilt: 1.15, turns: 1, up: 3.4 },
    { u: 0.72, w: 1.14, y: 0.17 + cr * 0.74, tilt: laid, turns: 1, up: 2.6 },
    { u: -0.62, w: -0.42, y: STUMP_Y + 0.12 + cr * 0.62, tilt: laid - 0.1, turns: 1, up: 4.2 },
    { u: 0.86, w: -0.86, y: STUMP_Y + 0.36 * (king ? 1.3 : 1) + mid, tilt: 0.42, turns: 0, up: 3.0 },
  ];
  for (let i = 0; i < 4; i++) {
    const su = i % 2 ? 1 : -1;
    const sw = i < 2 ? 1 : -1;
    const q = rests[i];
    h.part = HEAP.caps + i;
    buildCap(c, h, 0, -mid, 0, null);
    // Tips lean outward along the corner's diagonal, the way the damaged roof already tipped.
    flights.push({
      part: h.part,
      piece: {
        x0: su * tx * camSide, y0: c.turretTop + mid, z0: sw * tx * camSide,
        x1: q.u * R * camSide, y1: q.y, z1: q.w * R * camSide,
        dx: su * camSide * Math.SQRT1_2, dz: sw * camSide * Math.SQRT1_2,
        tilt0: 0, turn: q.tilt + q.turns * Math.PI * 2, yaw: 0, up: q.up + rand() * 0.5, launch: FALL_BUCKLE + [0.0, 0.05, 0.03, 0.08][i], pops: false,
      },
    });
  }
  // Blocks: chunky courses of the walls, thrown a short way and settled round the front.
  const spots: [number, number, number][] = [[-0.28, 1.28, 0.17], [0.16, 1.3, 0.17], [-1.24, 0.5, 0.17], [1.26, 0.35, 0.17], [-0.55, 0.3, STUMP_Y + 0.16], [0.42, 0.36, STUMP_Y + 0.2], [0.1, -0.5, STUMP_Y + 0.22], [-1.25, -0.55, 0.17], [1.24, -0.3, 0.17]];
  for (let i = 0; i < HEAP.blockCount; i++) {
    const size = (0.22 + rand() * 0.1) * (king ? 1.25 : 1);
    h.part = HEAP.blocks + i;
    const bw = size * 1.5;
    h.add(new THREE.BoxGeometry(bw, size, size * 1.1), i % 3 ? wall : stone, 0, 0, 0, 0, (_x, _y, _z, ny) => (ny > 0.6 ? 1.02 : ny < -0.4 ? 0.62 : 0.8), { ink: true });
    const [u, w, y] = spots[i];
    const a = Math.atan2(u, w) + (rand() - 0.5) * 0.7;
    const y0 = 0.95 + rand() * (height - 1.0);
    flights.push({
      part: h.part,
      piece: {
        x0: Math.sin(a) * R * 0.8 * camSide, y0, z0: Math.cos(a) * R * 0.8 * camSide,
        x1: u * R * camSide, y1: y + size * 0.5, z1: w * R * camSide,
        dx: Math.sin(a) * camSide, dz: Math.cos(a) * camSide,
        tilt0: 0, turn: Math.PI * (rand() < 0.5 ? 1 : 2), yaw: rand() * 1.4 - 0.7, up: 2.2 + rand() * 2.2, launch: FALL_BUCKLE + 0.04 + rand() * 0.16, pops: true,
      },
    });
  }
  // What is left of the team's banner: a leaning pole snapped short, a torn scrap of cloth hanging off it.
  h.part = HEAP.flag;
  const fk = king ? 1.3 : 1.05;
  h.cyl(0.035 * fk, 0.045 * fk, 0.86 * fk, WOOD_LT, 0, 0.43 * fk, 0, 7, null, { ink: true });
  const cloth = new THREE.BoxGeometry(0.4 * fk, 0.32 * fk, 0.03, 4, 1);
  const cp = cloth.getAttribute("position") as THREE.BufferAttribute;
  for (let i = 0; i < cp.count; i++) {
    const f = cp.getX(i) / (0.4 * fk) + 0.5;
    cp.setZ(i, cp.getZ(i) + Math.sin(f * 5) * 0.05 * fk);
    // Hanging, its lower edge in tatters.
    const tear = cp.getY(i) < 0 ? [0, 0.1, -0.05, 0.13, 0.03][Math.round(f * 4)] * fk : 0;
    cp.setY(i, cp.getY(i) * (1 - 0.3 * f) - 0.2 * f * fk + tear);
  }
  cloth.computeVertexNormals();
  h.add(cloth, 0xffffff, -camSide * 0.22 * fk, 0.68 * fk, 0, Math.PI, (x) => 0.82 + 0.25 * smooth(0, 0.3 * fk, Math.abs(x)), { team: 1, ink: true });
  // On the tallest broken tower (back left), its cloth flying outward: clear of the red heap and of the King who climbs it after a loss.
  const flagAt = { x: -tx * camSide, y: STUMP_Y + 0.28 * (king ? 1.3 : 1), z: -tx * camSide };
  flights.push({
    part: HEAP.flag,
    piece: { x0: flagAt.x, y0: flagAt.y, z0: flagAt.z, x1: flagAt.x, y1: flagAt.y, z1: flagAt.z, dx: -camSide, dz: 0, tilt0: 0, turn: 0.42, yaw: 0, up: 0, launch: king ? FLAG_RISE_KING : FLAG_RISE, pops: true, rises: true },
  });
  if (king) {
    // The canopy's roof drops onto the heap behind the King's place, askew.
    h.part = HEAP.canopy;
    const pr = R * (c.golden ? 0.34 : 0.4);
    canopyRoof(c, h, 0, -0.1, 0, pr, c.glint, towerFlair(0));
    const deckY = height + 0.04;
    flights.push({
      part: HEAP.canopy,
      piece: {
        x0: 0, y0: deckY + 0.215 + c.crewH + 0.38, z0: -camSide * R * 0.35,
        x1: 0.42 * R * camSide, y1: STUMP_Y + 0.38, z1: -0.3 * R * camSide,
        dx: 0.8 * camSide, dz: 0.6 * camSide, tilt0: 0, turn: 0.5, yaw: 0, up: 3.6, launch: FALL_BUCKLE, pops: false,
      },
    });
  }
  const heap = keepMesh(h, tex, spec.team, "ruin-heap");
  // Its pieces fly by their matrices: the built bounds are not where they are drawn.
  heap.mesh.frustumCulled = false;
  // What stands on the ruin (celebrate.ts: your King after a loss) measures the mound, not the flag's pole.
  heap.mesh.geometry.boundingBox = new THREE.Box3(new THREE.Vector3(-R, 0, -R), new THREE.Vector3(R, STUMP_Y + R * 0.24, R));
  return { stump: stump.mesh, heap: heap.mesh, flights };
}

/** The keep uniforms of a keep or ruin mesh (for the palette repaint and damage). */
export function keepUniformsOf(mesh: THREE.Object3D): KeepUniforms | null {
  return (mesh.userData.keepUniforms as KeepUniforms | undefined) ?? null;
}
