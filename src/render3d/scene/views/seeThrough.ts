/**
 * Your defenders show through your own towers (S05). The battle camera looks
 * over your towers, so their back turrets, crew and the King's canopy hide
 * 2-3 tiles just past them on a phone: exactly where children place
 * defenders. When one of YOUR troops stands there, the part of YOUR tower
 * that covers it (keep, cannon and crew) thins out in a soft window shaped
 * like the troop, and the troop shows through in its own colours
 * (seeThroughShader.ts draws it; no extra draw call).
 *
 * Never touched: enemy towers, the opponent's troops, your buildings, and
 * anything the battle decides. This reads where the views already are.
 *
 * "Is it hidden" is plain maths on the screen plane of the battle's
 * orthographic camera, in a tower's local units:
 *  - coverProfile: once per tower, its silhouette as rows of screen-up
 *    height (towerStyles screenUp), each with its screen-right extent,
 *    from the keep's own triangles, the cannon and a box for the crew.
 *  - hiddenShare: how much of a troop's screen box (foot to head, its width)
 *    falls inside that silhouette, for a troop BEHIND the tower (farther
 *    from the camera than its axis). A troop in front of or beside a tower
 *    is drawn over it and never needs a window.
 * Both views work the same way: camSide (+1 the host, -1 the online guest,
 * whose board is turned) flips screen-right and screen-up with the camera.
 */
import * as THREE from "three";
import { SEE_SHARED, SEE_SLOTS, type SeeUniforms } from "../../seeThroughShader";
import { screenUp } from "./towerStyles";

/** Row height of a silhouette (tower-local screen-up units). */
export const COVER_STEP = 0.08;

/** A tower's silhouette on the screen plane: row i is centred at s0 + i * step; lo > hi is an empty row. */
export interface CoverProfile {
  s0: number;
  step: number;
  lo: Float32Array;
  hi: Float32Array;
}

/**
 * The silhouette of triangle soups (x, y, z per vertex, three vertices a
 * triangle, tower-local) as the camera on `camSide` sees it: each row keeps
 * the widest cross-section of any triangle at its height.
 */
export function coverProfile(soups: ArrayLike<number>[], camSide: number, step = COVER_STEP): CoverProfile {
  let sMin = Infinity;
  let sMax = -Infinity;
  for (const p of soups) {
    for (let i = 0; i + 2 < p.length; i += 3) {
      const s = screenUp(p[i + 1], p[i + 2], camSide);
      if (s < sMin) sMin = s;
      if (s > sMax) sMax = s;
    }
  }
  if (!(sMax >= sMin)) return { s0: 0, step, lo: new Float32Array(0), hi: new Float32Array(0) };
  const s0 = Math.floor(sMin / step) * step;
  const rows = Math.max(1, Math.ceil((sMax - s0) / step) + 1);
  const lo = new Float32Array(rows).fill(Infinity);
  const hi = new Float32Array(rows).fill(-Infinity);
  const u = [0, 0, 0];
  const s = [0, 0, 0];
  for (const p of soups) {
    for (let t = 0; t + 8 < p.length; t += 9) {
      for (let k = 0; k < 3; k++) {
        u[k] = camSide * p[t + k * 3];
        s[k] = screenUp(p[t + k * 3 + 1], p[t + k * 3 + 2], camSide);
      }
      const r0 = Math.max(0, Math.ceil((Math.min(s[0], s[1], s[2]) - s0) / step - 1e-6));
      const r1 = Math.min(rows - 1, Math.floor((Math.max(s[0], s[1], s[2]) - s0) / step + 1e-6));
      for (let r = r0; r <= r1; r++) {
        const sr = s0 + r * step;
        let a = Infinity;
        let b = -Infinity;
        for (let e = 0; e < 3; e++) {
          const i = e;
          const j = (e + 1) % 3;
          const di = s[i] - sr;
          const dj = s[j] - sr;
          if (di * dj > 0) continue; // the edge does not cross this row
          if (Math.abs(s[j] - s[i]) < 1e-9) {
            a = Math.min(a, u[i], u[j]);
            b = Math.max(b, u[i], u[j]);
          } else {
            const x = u[i] + ((sr - s[i]) / (s[j] - s[i])) * (u[j] - u[i]);
            a = Math.min(a, x);
            b = Math.max(b, x);
          }
        }
        if (a <= b) {
          if (a < lo[r]) lo[r] = a;
          if (b > hi[r]) hi[r] = b;
        }
      }
    }
  }
  return { s0, step, lo, hi };
}

/** A box's triangles (tower-local): `hw` and `hd` half-width and half-depth, from `y` up `h`. */
export function boxSoup(x: number, y: number, z: number, hw: number, h: number, hd: number): Float32Array {
  const g = new THREE.BoxGeometry(hw * 2, h, hd * 2).toNonIndexed();
  g.translate(x, y + h / 2, z);
  const out = new Float32Array(g.getAttribute("position").array as ArrayLike<number>);
  g.dispose();
  return out;
}

/** Where a tower stands (world units): its foot, its scale and which side the camera looks from. */
export interface TowerPlace {
  x: number;
  z: number;
  scale: number;
  camSide: number;
}

/** Where a troop stands (world units): its foot, how high its body starts (a flyer's hover) and its head-top, its radius. */
export interface TroopPlace {
  x: number;
  z: number;
  foot: number;
  head: number;
  radius: number;
}

/** Rows sampled down a troop's screen box (at least). */
const SHARE_ROWS = 8;

/**
 * How much (0..1) of a troop's screen box the tower's silhouette covers,
 * for a troop behind the tower; 0 for a troop in front of or beside it
 * (it is drawn over the tower) or clear of its silhouette.
 */
export function hiddenShare(p: CoverProfile, t: TowerPlace, q: TroopPlace): number {
  const n = p.lo.length;
  if (n === 0) return 0;
  const lz = (q.z - t.z) / t.scale;
  if (t.camSide * lz >= 0) return 0; // in front of or level with the axis: nearer the camera than the tower
  const u = (t.camSide * (q.x - t.x)) / t.scale;
  const r = Math.max(1e-3, q.radius / t.scale);
  const sA = screenUp(q.foot / t.scale, lz, t.camSide);
  const sB = screenUp(q.head / t.scale, lz, t.camSide);
  const rows = Math.max(SHARE_ROWS, Math.ceil((sB - sA) / p.step));
  let sum = 0;
  for (let k = 0; k < rows; k++) {
    const s = sA + ((k + 0.5) / rows) * (sB - sA);
    const i = Math.round((s - p.s0) / p.step);
    if (i < 0 || i >= n || p.lo[i] > p.hi[i]) continue;
    const a = Math.max(p.lo[i], u - r);
    const b = Math.min(p.hi[i], u + r);
    if (b > a) sum += (b - a) / (2 * r);
  }
  return sum / rows;
}

// ---- The windows ------------------------------------------------------------------

/** One of your standing towers, with the windows of every material that can hide a troop (keep and cannon, crew). */
export interface SeeTower {
  key: object;
  place: TowerPlace;
  profile: CoverProfile;
  windows: SeeUniforms[];
}

/** One of your troops on the field. */
export interface SeeTroop {
  key: object;
  place: TroopPlace;
}

/** A troop opens a window once a tower covers this share of it... */
export const SEE_MIN_SHARE = 0.2;
/** ...and keeps it open down to this share (no flicker at the edge). */
export const SEE_KEEP_SHARE = 0.1;
/** Share of the tower's pixels dropped at the heart of a window: the tower keeps a fine weave and still reads as solid. */
export const SEE_STRENGTH = 0.75;
/** Seconds a window takes to open or close (at once under reduced motion). */
export const SEE_FADE = 0.2;
/** Share of a window's radius that is fully open; from there it closes softly. */
const SEE_OPEN = 0.55;
/** A window's half-width past the troop's own radius (world units), and half its reach over the head. */
export const SEE_PAD = 0.2;

interface SeeState {
  amt: number;
  tower: object | null;
}
const states = new WeakMap<object, SeeState>();

/** The tower a troop is shown through and how open its window is (tests and tools). */
export function seeStateOf(key: object): { amt: number; tower: object | null } | null {
  const s = states.get(key);
  return s ? { amt: s.amt, tower: s.tower } : null;
}

const V = new THREE.Vector3();
/** Per tower key: the troops it shows this frame (reused). */
const lists = new WeakMap<object, SeeTroop[]>();
/** The tower keys passed in this frame (reused). */
const live = new Set<object>();
const byOpen = (a: SeeTroop, b: SeeTroop): number => (states.get(b.key)?.amt ?? 0) - (states.get(a.key)?.amt ?? 0);

/**
 * Open, fade and close the windows for this frame. `towers` are YOUR
 * standing towers and `troops` YOUR troops (collectSee: nothing else is ever
 * passed in), the camera is the one about to draw, `cssW` x `cssH` its
 * canvas. Each window opens over SEE_FADE (at once when `still`); a troop
 * that moves to another tower closes its old window first.
 */
export function updateSeeThrough(
  camera: THREE.OrthographicCamera,
  cssW: number,
  cssH: number,
  towers: readonly SeeTower[],
  troops: readonly SeeTroop[],
  dt: number,
  still: boolean,
): void {
  SEE_SHARED.uSeeHalf.value.set(cssW / 2, cssH / 2);
  live.clear();
  for (const t of towers) {
    live.add(t.key);
    let l = lists.get(t.key);
    if (!l) lists.set(t.key, (l = []));
    l.length = 0;
  }
  const step = still ? 1 : Math.min(1, Math.max(0, dt) / SEE_FADE);
  for (const troop of troops) {
    let st = states.get(troop.key);
    if (!st) states.set(troop.key, (st = { amt: 0, tower: null }));
    let best: SeeTower | null = null;
    let bestShare = 0;
    for (const t of towers) {
      const share = hiddenShare(t.profile, t.place, troop.place);
      if (share > bestShare) {
        bestShare = share;
        best = t;
      }
    }
    const keep = best !== null && best.key === st.tower ? SEE_KEEP_SHARE : SEE_MIN_SHARE;
    const want = best && bestShare >= keep ? best.key : null;
    if (st.tower && !live.has(st.tower)) st.amt = 0; // its tower fell
    if (st.tower !== want && st.amt > 0) {
      // Close the old window first; the new one opens from shut.
      st.amt = Math.max(0, st.amt - step);
    } else {
      st.tower = want;
      if (want) st.amt = Math.min(1, st.amt + step);
    }
    if (st.tower && st.amt > 0) lists.get(st.tower)?.push(troop);
  }
  camera.updateMatrixWorld();
  const pxPerUnit = cssH / Math.max(1e-6, (camera.top - camera.bottom) / camera.zoom);
  for (const t of towers) {
    const list = lists.get(t.key)!;
    list.sort(byOpen);
    // A swarm behind the tower is shown through one window as wide as the pack: its members would take every slot and leave the rest hidden.
    let small = 0;
    for (const q of list) if (q.place.radius <= PACK_RADIUS) small++;
    const pack = small >= PACK_MIN;
    const split = pack ? packSplit(list) : 0;
    const packs = pack ? (Number.isNaN(split) ? 1 : 2) : 0;
    const n = Math.min(SEE_SLOTS, list.length - (pack ? small : 0) + packs);
    for (const w of t.windows) w.uSeeN.value = n;
    let i = 0;
    for (; i < packs; i++) {
      packBox(camera, cssW, cssH, list, pxPerUnit, i === 0 ? -Infinity : split, packs === 2 && i === 0 ? split : Infinity);
      if (packs === 2) {
        // Parting packs keep their windows' inner edges together at first and draw them back as they go: no jump.
        const at = V.set(split, 0, 0).project(camera).x * (cssW / 2);
        const k = Math.max(0, (PACK_APART - packGap) / (PACK_APART - PACK_GAP));
        if (BOX.x0 + BOX.x1 < 2 * at) BOX.x1 += (at - BOX.x1) * k;
        else BOX.x0 += (at - BOX.x0) * k;
      }
      const half = (BOX.x1 - BOX.x0) / 2;
      const mid = BOX.x0 + half;
      const cut = Math.min(half, (BOX.y1 - BOX.y0) / 2);
      for (const w of t.windows) {
        w.uSeeA.value[i].set(mid, BOX.y0 + cut, mid, BOX.y1 - cut);
        w.uSeeB.value[i].set(half, BOX.z, SEE_STRENGTH * BOX.amt, Math.max(half * SEE_OPEN, half - PACK_EDGE_PX));
      }
    }
    for (const troop of list) {
      if (i >= n) break;
      const q = troop.place;
      if (pack && q.radius <= PACK_RADIUS) continue;
      const amt = states.get(troop.key)!.amt;
      V.set(q.x, q.foot, q.z).project(camera);
      const fx = V.x * (cssW / 2);
      const fy = V.y * (cssH / 2);
      V.set(q.x, q.head + SEE_PAD * 0.5, q.z).project(camera);
      const hx = V.x * (cssW / 2);
      const hy = V.y * (cssH / 2);
      V.set(q.x, (q.foot + q.head) / 2, q.z).applyMatrix4(camera.matrixWorldInverse);
      const radius = (q.radius + SEE_PAD) * pxPerUnit;
      for (const w of t.windows) {
        w.uSeeA.value[i].set(fx, fy, hx, hy);
        // Only the parts nearer the camera than the troop's front drop.
        w.uSeeB.value[i].set(radius, V.z + q.radius, SEE_STRENGTH * amt, radius * SEE_OPEN);
      }
      i++;
    }
  }
}

/** Troops this small (tiles; swarmFx.ts SWARM_RADIUS) share one window from this many on. */
const PACK_RADIUS = 0.3;
const PACK_MIN = 3;
/** A pack with this much room (world units) between two neighbours starts to be two packs, and at PACK_APART the tower between them is whole again. */
const PACK_GAP = 0.75;
const PACK_APART = 1.5;
/** The gap packSplit found last. */
let packGap = 0;
/** How wide the soft edge of a pack's window is (CSS px). */
const PACK_EDGE_PX = 7;
/** A pack's box on screen (CSS px from the canvas centre), the view depth behind which nothing is dropped, and how open its window is. */
const BOX = { x0: 0, x1: 0, y0: 0, y1: 0, z: 0, amt: 0 };
const XS: number[] = [];

/** Where the widest gap in the pack is (world x), when it is wide enough to part it; NaN: one pack. */
function packSplit(list: readonly SeeTroop[]): number {
  XS.length = 0;
  for (const q of list) if (q.place.radius <= PACK_RADIUS) XS.push(q.place.x);
  XS.sort((a, b) => a - b);
  let at = NaN;
  let gap = PACK_GAP;
  for (let i = 1; i < XS.length; i++) {
    if (XS[i] - XS[i - 1] <= gap) continue;
    gap = XS[i] - XS[i - 1];
    at = (XS[i] + XS[i - 1]) / 2;
  }
  packGap = gap;
  return at;
}

/** Fill BOX with the small troops of `list` standing between x `from` and `to`, each grown in as its own window opens (no jump when one joins). */
function packBox(camera: THREE.OrthographicCamera, cssW: number, cssH: number, list: readonly SeeTroop[], pxPerUnit: number, from: number, to: number): void {
  BOX.x0 = BOX.y0 = BOX.z = Infinity;
  BOX.x1 = BOX.y1 = -Infinity;
  BOX.amt = 0;
  for (const troop of list) {
    const q = troop.place;
    if (q.radius > PACK_RADIUS || q.x <= from || q.x > to) continue;
    const amt = states.get(troop.key)!.amt;
    const r = (q.radius + SEE_PAD) * pxPerUnit * amt;
    V.set(q.x, (q.foot + q.head) / 2, q.z).applyMatrix4(camera.matrixWorldInverse);
    BOX.z = Math.min(BOX.z, V.z + q.radius);
    V.set(q.x, (q.foot + q.head) / 2, q.z).project(camera);
    const x = V.x * (cssW / 2);
    const y = V.y * (cssH / 2);
    const tall = ((q.head - q.foot) / 2 + SEE_PAD) * pxPerUnit * amt;
    BOX.x0 = Math.min(BOX.x0, x - r);
    BOX.x1 = Math.max(BOX.x1, x + r);
    BOX.y0 = Math.min(BOX.y0, y - tall);
    BOX.y1 = Math.max(BOX.y1, y + tall);
    BOX.amt = Math.max(BOX.amt, amt);
  }
}
