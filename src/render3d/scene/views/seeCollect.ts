/**
 * Who takes part in this frame's see-through windows (seeThrough.ts, S05):
 * YOUR standing crown towers and YOUR troops on the field. "Yours" is the
 * side at the bottom of the screen (`side`: the host's "player", the online
 * guest's "enemy"). The opponent's towers and troops are never collected,
 * nor buildings, a burrowed Digger or a troop that is not on stage.
 */
import type * as THREE from "three";
import type { Side } from "../../../game/arena";
import type { Entity } from "../../../game/battle";
import type { EntityView } from "../common";
import { updateSeeThrough, type SeeTower, type SeeTroop } from "./seeThrough";
import { seeTowerOf } from "./towers";

/** Head-top height (world units) when a view has none recorded. */
const DEFAULT_HEAD = 1.6;

/**
 * Fill `towers` and `troops` (cleared first) from the views on stage.
 * `troopsOn` false collects your towers only, so every window shuts.
 * `memo` keeps one record per troop view across frames (no per-frame
 * allocation).
 */
export function collectSee(
  views: Iterable<[number, EntityView]>,
  byId: ReadonlyMap<number, Entity>,
  side: Side,
  troopsOn: boolean,
  towers: SeeTower[],
  troops: SeeTroop[],
  memo: WeakMap<EntityView, SeeTroop>,
): void {
  towers.length = 0;
  troops.length = 0;
  for (const [id, view] of views) {
    const e = byId.get(id);
    if (!e || e.side !== side) continue;
    if (e.kind === "princess-tower" || e.kind === "king-tower") {
      const t = seeTowerOf(view);
      if (t) towers.push(t);
    } else if (troopsOn && e.kind === "troop" && view.isTroop && view.root.visible) {
      let t = memo.get(view);
      if (!t) memo.set(view, (t = { key: view, place: { x: 0, z: 0, foot: 0, head: 0, radius: 0 } }));
      const base = view.root.position.y;
      t.place.x = view.root.position.x;
      t.place.z = view.root.position.z;
      t.place.foot = base + (view.rig?.hover ?? 0);
      t.place.head = base + ((view.hpGroup.userData.lift as number | undefined) ?? DEFAULT_HEAD);
      t.place.radius = e.radius;
      troops.push(t);
    }
  }
}

/** What one battle view keeps between frames for its windows (no per-frame allocation). */
export interface SeeFrame {
  towers: SeeTower[];
  troops: SeeTroop[];
  memo: WeakMap<EntityView, SeeTroop>;
}

export function makeSeeFrame(): SeeFrame {
  return { towers: [], troops: [], memo: new WeakMap() };
}

/**
 * One frame of the windows, as Battle3D.render runs it before drawing:
 * collect your towers and (when `troopsOn`) your troops, then open, fade
 * or shut each tower's windows for a `cssW` x `cssH` canvas.
 */
export function seeFrame(
  f: SeeFrame,
  views: Iterable<[number, EntityView]>,
  byId: ReadonlyMap<number, Entity>,
  side: Side,
  troopsOn: boolean,
  camera: THREE.OrthographicCamera,
  cssW: number,
  cssH: number,
  dt: number,
  still: boolean,
): void {
  // Your towers are always collected, so with the troops left out every window shuts.
  collectSee(views, byId, side, troopsOn, f.towers, f.troops, f.memo);
  updateSeeThrough(camera, cssW, cssH, f.towers, f.troops, dt, still);
}
