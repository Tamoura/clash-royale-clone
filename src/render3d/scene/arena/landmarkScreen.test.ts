import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { ISLAMIC_LOOKS, LOOKS, type ArenaLook } from "../../arenaLooks";
import { battleLayout } from "../../../ui/layout";
import { CAM_HOME } from "../common";
import {
  BAND_GAP_PX,
  CROWN_HALF_W,
  EDGE_GAP,
  FAR_KING_TOP,
  KING_PLATE_H,
  NEAR_KING_FOOT,
  PLATE_GAP_PX,
  TALL_ALIGN_Y,
  TRAY_MARK_PX,
  ZERO_INSETS,
  fitBattleFrustum,
  type Insets,
} from "../fit";
import { buildLandmark, type BuiltLandmark } from "./landmarks";

/**
 * S06, both editions: every landmark is in plain view on a phone, from the
 * player's end and from a friend game's guest end. On the two phones the
 * owner named (390x844, and 320x640 at the biggest text) each landmark (the
 * island in the river; in Classic also the floor emblem in each half) must
 * sit wholly inside what the scoreboard band and the hand tray leave free,
 * clear of the far King and his health plate, the near King and his plate,
 * and the princess towers' plates, and be big enough to read.
 *
 * The frame is the game's own (layout.ts, fit.ts, as framing.test.ts
 * checks it); the kings' extents are fit.ts's, which kingExtents.test.ts
 * pins to the towers as built. Bands: the layout's prediction, a taller one
 * (names, the biggest text), and the measured ones (390x844: 82.75 px with
 * the chips over the far king ending at 69.9; 320x640 at the biggest text:
 * 58 px and 55 px).
 */

const glow = (c: number): THREE.MeshBasicMaterial => new THREE.MeshBasicMaterial({ color: c });
const LOOKS_ALL: ArenaLook[] = [...Object.values(LOOKS), ...Object.values(ISLAMIC_LOOKS)];

/** A camera at the host's or the guest's end, as the battle sets it (orthographic, looking at the middle). */
function viewOf(guest: boolean): THREE.Matrix4 {
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
  cam.position.set(CAM_HOME.x, CAM_HOME.y, guest ? -CAM_HOME.z : CAM_HOME.z);
  cam.lookAt(0, 0, 0);
  cam.updateMatrixWorld(true);
  return cam.matrixWorldInverse.clone();
}

interface Box {
  x0: number;
  x1: number;
  u0: number;
  u1: number;
}

/**
 * A mesh's box in camera space (x right, u up): the host sees it as built;
 * the guest sees it after the surround turns it half a circle (build.ts).
 */
function cameraBox(meshes: Array<THREE.Mesh | null | undefined>, guest: boolean, filter: (v: THREE.Vector3) => boolean = () => true): Box | null {
  const view = viewOf(guest);
  const turn = new THREE.Matrix4().makeRotationY(guest ? Math.PI : 0);
  const b: Box = { x0: Infinity, x1: -Infinity, u0: Infinity, u1: -Infinity };
  const v = new THREE.Vector3();
  for (const m of meshes) {
    if (!m) continue;
    const pos = m.geometry.getAttribute("position");
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      if (!filter(v)) continue;
      v.applyMatrix4(turn).applyMatrix4(view);
      b.x0 = Math.min(b.x0, v.x);
      b.x1 = Math.max(b.x1, v.x);
      b.u0 = Math.min(b.u0, v.y);
      b.u1 = Math.max(b.u1, v.y);
    }
  }
  return Number.isFinite(b.x0) ? b : null;
}

/** Camera-up of the middle of a king's foot, host view (the guest's is the same by symmetry). */
const KING_U = new THREE.Vector3(0, 0, -13.5).applyMatrix4(viewOf(false)).y;
/** The kings and the princess plates in camera space (fit.ts). */
const FAR_KING: Box = { x0: -CROWN_HALF_W, x1: CROWN_HALF_W, u0: NEAR_KING_FOOT + 2 * KING_U, u1: FAR_KING_TOP + KING_PLATE_H + EDGE_GAP };
const NEAR_KING: Box = { x0: -CROWN_HALF_W, x1: CROWN_HALF_W, u0: NEAR_KING_FOOT - KING_PLATE_H - EDGE_GAP, u1: FAR_KING_TOP - 2 * KING_U };
/** A princess plate: its bar (2.3 wide at tower scale 1.1) and its level badge to the left, about her lane. */
const PRINCESS_PLATE_REACH = 1.75;
const PRINCESS_X = 5.5;

interface Screen {
  name: string;
  w: number;
  h: number;
  /** The band over the board (px), and where the chips over the far king end. */
  band: number;
  crownTop: number;
}

/** The two phones, each with the predicted, a taller and the measured band. */
function screens(): Screen[] {
  const out: Screen[] = [];
  for (const [w, h, measured] of [[390, 844, [82.75, 69.875]], [320, 640, [58, 55]]] as const) {
    const predicted = (w / h >= 0.47 ? 58 : 83) + BAND_GAP_PX;
    for (const [tag, band, crownTop] of [["predicted", predicted, predicted], ["taller", predicted + 20, predicted + 20], ["measured", measured[0], measured[1]]] as const) {
      out.push({ name: `${w}x${h} ${tag} band`, w, h, band, crownTop });
    }
  }
  return out;
}

/** The frame on a screen: canvas px from camera space, and the free rows between the band and the tray. */
function frame(sc: Screen): { px: (b: Box) => { l: number; r: number; t: number; b: number }; top: number; bottom: number; w: number } {
  const lay = battleLayout(sc.w, sc.h, ZERO_INSETS);
  expect(lay.mode).toBe("tall");
  const ins: Insets = { ...ZERO_INSETS, top: sc.band, crownTop: sc.crownTop };
  const ch = sc.h - lay.tray;
  const f = fitBattleFrustum(sc.w, ch, ins, lay.box, TALL_ALIGN_Y);
  const s = sc.w / (f.right - f.left);
  return {
    px: (b) => ({ l: (b.x0 - f.left) * s, r: (b.x1 - f.left) * s, t: (f.top - b.u1) * s, b: (f.top - b.u0) * s }),
    top: sc.band,
    bottom: ch - TRAY_MARK_PX,
    w: sc.w,
  };
}

const overlaps = (a: Box, b: Box): boolean => a.x0 < b.x1 && b.x0 < a.x1 && a.u0 < b.u1 && b.u0 < a.u1;

/** Every landmark part to check: the island, and in Classic each half's emblem. */
function parts(look: ArenaLook): Array<[string, (guest: boolean) => Box | null, number, number]> {
  const b: BuiltLandmark = buildLandmark(look, glow)!;
  const out: Array<[string, (guest: boolean) => Box | null, number, number]> = [
    // [name, its box, the least width and height it shows at on a 320 px phone]
    ["island", (g) => cameraBox([b.solid, b.glow], g), 80, 16],
  ];
  if (b.emblem) {
    // Built in the host's view: the one at z < 0 is the far one for the host, and,
    // turned with the surround, the far one for the guest too.
    out.push(["far emblem", (g) => cameraBox([b.emblem], g, (v) => v.z < 0), 25, 30]);
    out.push(["near emblem", (g) => cameraBox([b.emblem], g, (v) => v.z > 0), 25, 30]);
  }
  return out;
}

describe("every landmark is in plain view on a phone, from either end (S06, both editions)", () => {
  for (const look of LOOKS_ALL) {
    const edition = look.islamic ? "Golden" : "Classic";
    it(`${edition} ${look.id}`, () => {
      expect(buildLandmark(look, glow), `${edition} ${look.id} has a landmark`).not.toBeNull();
      for (const [part, boxOf, minW, minH] of parts(look)) {
        const host = boxOf(false)!;
        const guest = boxOf(true)!;
        // The guest sees it exactly where the host does (the surround turns with the view).
        for (const k of ["x0", "x1", "u0", "u1"] as const) expect(guest[k], `${part} guest ${k}`).toBeCloseTo(host[k], 4);
        for (const [view, box] of [["player", host], ["guest", guest]] as const) {
          const at = `${edition} ${look.id} ${part} (${view} view)`;
          // Clear of both kings with their plates, and of the princess plates beside the lanes.
          expect(overlaps(box, FAR_KING), `${at} vs the far king and his plate`).toBe(false);
          expect(overlaps(box, NEAR_KING), `${at} vs the near king and his plate`).toBe(false);
          expect(Math.max(-box.x0, box.x1), `${at} vs the princess plates`).toBeLessThan(PRINCESS_X - PRINCESS_PLATE_REACH);
          for (const sc of screens()) {
            const fr = frame(sc);
            const p = fr.px(box);
            const where = `${at} on ${sc.name}`;
            // Wholly under the band (with a gap) and over the tray's ornament, and inside the width.
            expect(p.t, where).toBeGreaterThan(fr.top + 8);
            expect(p.b, where).toBeLessThan(fr.bottom - 8);
            expect(p.l, where).toBeGreaterThan(0);
            expect(p.r, where).toBeLessThan(fr.w);
            // Big enough to read.
            if (sc.w === 320) {
              expect(p.r - p.l, where).toBeGreaterThanOrEqual(minW);
              expect(p.b - p.t, where).toBeGreaterThanOrEqual(minH);
            }
          }
        }
      }
    });
  }

  it("the measured frames agree with the browser (390x844: island 137-253 px across, 412-446 down; 320x640 biggest text: 115-205, 305-331)", () => {
    const b = buildLandmark(LOOKS.workshop, glow)!;
    const box = cameraBox([b.solid, b.glow], false)!;
    const check = (sc: Screen, want: [number, number, number, number]): void => {
      const p = frame(sc).px(box);
      // The browser measured the island's whole box (x +-2.75, z +-0.72, up to 0.8); the mesh sits inside it.
      expect(p.l).toBeGreaterThanOrEqual(want[0] - 2);
      expect(p.r).toBeLessThanOrEqual(want[1] + 2);
      expect(p.t).toBeGreaterThanOrEqual(want[2] - 3);
      expect(p.b).toBeLessThanOrEqual(want[3] + 3);
    };
    check({ name: "390x844 measured", w: 390, h: 844, band: 82.75, crownTop: 69.875 }, [137, 253, 412, 446]);
    check({ name: "320x640 measured", w: 320, h: 640, band: 58, crownTop: 55 }, [115, 205, 305, 331]);
    // Plate gaps the frame keeps (fit.ts) still hold.
    expect(PLATE_GAP_PX).toBeGreaterThan(0);
  });
});
