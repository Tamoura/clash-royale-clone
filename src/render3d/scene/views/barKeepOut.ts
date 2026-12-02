/**
 * Where the health bars are on screen, for damage numbers to keep off them
 * (fx/glyphs.ts sideStep): every bar showing (a tower's with its level
 * shield) and every tower number's plate (towerHp.ts), as boxes in view
 * space. The bars are read where they were last drawn (one frame old at
 * most), once per frame and only when a number is born.
 */
import * as THREE from "three";
import type { KeepOut, ViewBounds } from "../fx/glyphs";
import type { EntityView } from "../common";
import type { PxBox } from "../../towerHp";
import { SHIELD_REACH, towerPlateKindOf } from "./towers";

/** A tower's level shield, above and below its bar's middle (local units: it is 0.7 tall). */
const SHIELD_HALF_H = 0.35;

const P = new THREE.Vector3();

/**
 * Fill `out` with the bars among `views` and the number `plates` (CSS px
 * from the top left of a `w` x `h` canvas) as `camera` sees them, in view
 * space; returns the view's left and right edges.
 */
export function barKeepOuts(
  views: Iterable<EntityView>,
  plates: Iterable<PxBox>,
  camera: THREE.OrthographicCamera,
  w: number,
  h: number,
  out: KeepOut[],
): ViewBounds {
  const view = camera.matrixWorldInverse;
  for (const v of views) {
    const g = v.hpGroup;
    if (!g || !g.visible || !v.root.visible) continue;
    const bw = g.userData.barW as number | undefined;
    const bh = g.userData.barH as number | undefined;
    if (!bw || !bh) continue;
    const m = g.matrixWorld.elements;
    const k = Math.hypot(m[0], m[1], m[2]); // the bar's world scale (a tower's TOWER_SCALE)
    P.setFromMatrixPosition(g.matrixWorld).applyMatrix4(view);
    const box: KeepOut = { x0: P.x - (bw / 2) * k, x1: P.x + (bw / 2) * k, y0: P.y - (bh / 2) * k, y1: P.y + (bh / 2) * k };
    if (towerPlateKindOf(v) !== null) {
      // The level shield rides the bar's left end on screen, for either viewpoint.
      box.x0 -= SHIELD_REACH * k;
      box.y0 = Math.min(box.y0, P.y - SHIELD_HALF_H * k);
      box.y1 = Math.max(box.y1, P.y + SHIELD_HALF_H * k);
    }
    out.push(box);
  }
  // Canvas px to view units: the frustum spans the canvas.
  const left = camera.left / camera.zoom;
  const top = camera.top / camera.zoom;
  const sx = (camera.right - camera.left) / camera.zoom / Math.max(1, w);
  const sy = (camera.top - camera.bottom) / camera.zoom / Math.max(1, h);
  for (const b of plates) out.push({ x0: left + b.x0 * sx, x1: left + b.x1 * sx, y0: top - b.y1 * sy, y1: top - b.y0 * sy });
  return { x0: left, x1: camera.right / camera.zoom };
}
