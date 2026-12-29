/**
 * Ramadan's decorations (S50): the extra lantern strings stay off the court
 * and inside the board's frame, cost one small batch, hide at once with the
 * switch, and the dusk sky keeps the board as bright as by day.
 */
import * as THREE from "three";
import { describe, expect, it, vi } from "vitest";
import { ARENA_HEIGHT, ARENA_WIDTH } from "../../../game/arena";
import { ISLAMIC_LOOKS, LOOKS } from "../../arenaLooks";
import type { Battle3D } from "../../scene3d";
import { FAR_EDGE } from "../fit";
import { FESTIVE_DUSK, duskAmount, floorRamp, rigAt, rigIrradiance } from "../sky";
import { eveningAt } from "./lamplight";
import { screenU } from "./backdrop";

// The Golden Age edition (the decorations are never built in Classic).
vi.mock("../common", async (importOriginal) => {
  const m = await importOriginal<typeof import("../common")>();
  return {
    ...m,
    arabic: true,
    get LOOK() {
      return m.LOOK;
    },
    get viewSide() {
      return m.viewSide;
    },
  };
});

const common = await import("../common");
const { END_STRING_Y, LANTERN_X } = await import("./build");
const { END_CLEAR_X, END_FANOOS, END_FANOOS_PORTRAIT, SIDE_FANOOS, applyFestoons, endDips, festoonsOf, orientFestoons, sideDips } = await import("./festoons");

/** The slice of Battle3D the decorations use. */
function fakeScene(festive: boolean, halfWidth = 12): Battle3D {
  return {
    arenaGroup: new THREE.Group(),
    festive,
    showcase: false,
    camera: { left: -halfWidth, right: halfWidth },
    glow: (c: number) => new THREE.MeshBasicMaterial({ color: c }),
  } as unknown as Battle3D;
}

/** Every vertex of the decorations, in world space. */
function vertices(root: THREE.Object3D): THREE.Vector3[] {
  root.updateMatrixWorld(true);
  const out: THREE.Vector3[] = [];
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const pos = m.geometry.getAttribute("position");
    for (let i = 0; i < pos.count; i++) out.push(new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld));
  });
  return out;
}

/** Triangles drawn (hidden groups skipped, as the renderer skips them). */
const tris = (root: THREE.Object3D): number => {
  let n = 0;
  root.traverseVisible((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    n += (m.geometry.index ? m.geometry.index.count : m.geometry.getAttribute("position").count) / 3;
  });
  return n;
};

describe("Ramadan's extra lantern strings", () => {
  common.setLook(ISLAMIC_LOOKS.courtyard);

  it("are built only while the decorations are up, once, and hide at once when they go", () => {
    const b = fakeScene(false);
    applyFestoons(b);
    expect(festoonsOf(b)).toBeNull();
    b.festive = true;
    applyFestoons(b);
    const g = festoonsOf(b)!;
    expect(g).not.toBeNull();
    expect(g.visible).toBe(true);
    b.festive = false;
    applyFestoons(b);
    expect(g.visible).toBe(false);
    b.festive = true;
    applyFestoons(b);
    expect(festoonsOf(b)).toBe(g); // the same strings, not a second set
    expect(g.visible).toBe(true);
  });

  it("are rebuilt with a new set, never left over from the old one", () => {
    const b = fakeScene(true);
    applyFestoons(b);
    const first = festoonsOf(b)!;
    b.arenaGroup.remove(first); // what setArenaLook does to the old set
    expect(festoonsOf(b)).toBeNull();
    applyFestoons(b);
    expect(festoonsOf(b)).not.toBe(first);
  });

  it("hang a fanoos in the swags of the end strings (the middle kept clear for the far king) and of a new rope down each long side", () => {
    expect(endDips()).toHaveLength(6);
    expect(sideDips()).toHaveLength(7);
    for (const d of endDips()) {
      expect(Math.abs(d.x)).toBeLessThan(LANTERN_X);
      expect(Math.abs(d.x)).toBeGreaterThan(END_CLEAR_X);
    }
    expect(END_FANOOS).toBeGreaterThanOrEqual(SIDE_FANOOS);
    // A phone in portrait sees only the far end: there they hang bigger.
    expect(END_FANOOS_PORTRAIT).toBeGreaterThanOrEqual(END_FANOOS * 1.3);
  });

  it.each([["festoons-enemy"], ["festoons-enemy-portrait"]])("the far end's fanoos keep clear of the far king's crown: none over the middle (%s)", (name) => {
    const b = fakeScene(true);
    applyFestoons(b);
    const far = vertices(festoonsOf(b)!.getObjectByName(name)!);
    expect(far.length).toBeGreaterThan(0);
    // The far king's keep and crown are about 1.3 either side of the middle.
    expect(far.filter((v) => Math.abs(v.x) < 1.5)).toEqual([]);
  });

  it.each(Object.values(ISLAMIC_LOOKS).map((l) => [l.id, l] as const))("%s: everything stays off the court", (_id, look) => {
    common.setLook(look);
    const b = fakeScene(true);
    applyFestoons(b);
    const g = festoonsOf(b)!;
    // No deeper into the court than the end strings' own lanterns reach (0.3 over the line).
    for (const v of vertices(g)) {
      const offCourt = Math.abs(v.x) >= ARENA_WIDTH / 2 + 0.75 || Math.abs(v.z) >= ARENA_HEIGHT / 2 - 0.3;
      expect(offCourt, `(${v.x.toFixed(2)}, ${v.y.toFixed(2)}, ${v.z.toFixed(2)})`).toBe(true);
      expect(v.y).toBeGreaterThan(0.4); // over the kerb, never on the floor
    }
    common.setLook(ISLAMIC_LOOKS.courtyard);
  });

  it.each([["festoons-enemy"], ["festoons-enemy-portrait"]])("the far end's fanoos hang over the far kerb and under the board's top edge (%s)", (name) => {
    const z = -ARENA_HEIGHT / 2;
    const b = fakeScene(true);
    applyFestoons(b);
    const far = vertices(festoonsOf(b)!.getObjectByName(name)!);
    const top = Math.max(...far.map((v) => screenU(v.y, v.z)));
    const bottom = Math.min(...far.map((v) => v.y));
    expect(top).toBeLessThanOrEqual(FAR_EDGE);
    expect(top).toBeLessThanOrEqual(screenU(END_STRING_Y, z) + 1e-6); // under the rope they hang from
    expect(screenU(bottom, z)).toBeGreaterThan(screenU(0.4, z));
  });

  it("the end nearest the camera hides with its string; a side shows only while the frame reaches it", () => {
    const b = fakeScene(true, 6); // a portrait phone: the frame stops short of the side posts
    applyFestoons(b);
    const g = festoonsOf(b)!;
    const named = (n: string) => g.getObjectByName(n)!;
    try {
      // A portrait phone: the far end only, with its bigger fanoos.
      common.setViewSide("player");
      orientFestoons(b);
      expect(named("festoons-player").visible).toBe(false);
      expect(named("festoons-player-portrait").visible).toBe(false);
      expect(named("festoons-enemy").visible).toBe(false);
      expect(named("festoons-enemy-portrait").visible).toBe(true);
      expect(named("festoons-side-left").visible).toBe(false);
      expect(named("festoons-side-right").visible).toBe(false);
      common.setViewSide("enemy");
      orientFestoons(b);
      expect(named("festoons-player-portrait").visible).toBe(true);
      expect(named("festoons-enemy").visible).toBe(false);
      expect(named("festoons-enemy-portrait").visible).toBe(false);
      // A wide frame: the sides, and the end fanoos at their usual size.
      (b.camera as unknown as { left: number; right: number }).left = -14;
      (b.camera as unknown as { left: number; right: number }).right = 14;
      orientFestoons(b);
      expect(named("festoons-side-left").visible).toBe(true);
      expect(named("festoons-player").visible).toBe(true);
      expect(named("festoons-player-portrait").visible).toBe(false);
      // The Home diorama sees the whole set.
      (b as unknown as { showcase: boolean }).showcase = true;
      (b.camera as unknown as { left: number; right: number }).left = -1;
      (b.camera as unknown as { left: number; right: number }).right = 1;
      orientFestoons(b);
      expect(named("festoons-side-right").visible).toBe(true);
    } finally {
      common.setViewSide("player");
    }
  });

  it("are a small batch: a few draws and a few thousand triangles, no shadows", () => {
    const b = fakeScene(true, 14);
    applyFestoons(b);
    const g = festoonsOf(b)!;
    orientFestoons(b);
    let meshes = 0;
    g.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      meshes++;
      expect(m.castShadow).toBe(false);
    });
    // Per end (two sizes each) and per side: rope, gold and one glass per colour (the look's two or three and amber).
    expect(g.children).toHaveLength(6);
    expect(meshes).toBeLessThanOrEqual(6 * 6);
    // What is drawn at once: at most the far end and both sides.
    let drawn = 0;
    g.traverseVisible((o) => void ((o as THREE.Mesh).isMesh && drawn++));
    expect(drawn).toBeLessThanOrEqual(3 * 6);
    for (const part of g.children) {
      let n = 0;
      part.traverse((o) => void ((o as THREE.Mesh).isMesh && n++));
      expect(n, part.name).toBeLessThanOrEqual(6);
    }
    // What a wide screen draws: the far end and both sides.
    expect(tris(g)).toBeLessThan(7000);
    // A portrait phone draws the far end only.
    const phone = fakeScene(true, 6);
    applyFestoons(phone);
    orientFestoons(phone);
    expect(tris(festoonsOf(phone)!)).toBeLessThan(2000);
  });

  it("are never built in a look without lantern strings", () => {
    common.setLook({ ...ISLAMIC_LOOKS.courtyard, lanterns: null });
    const b = fakeScene(true);
    applyFestoons(b);
    expect(festoonsOf(b)).toBeNull();
    common.setLook(ISLAMIC_LOOKS.courtyard);
  });
});

describe("Ramadan's dusk sky", () => {
  const UP = new THREE.Vector3(0, 1, 0);
  const FRONT = new THREE.Vector3(0, 0.35, 0.94).normalize();

  it.each(Object.values(ISLAMIC_LOOKS).map((l) => [l.id, l] as const))(
    "%s: the court stays exactly as bright as by day, the troops too; only the light's colours turn to evening",
    (_id, look) => {
      const day = rigAt(look, 0);
      const dusk = rigAt(look, 0, undefined, true);
      const floor = rigIrradiance(dusk, UP, floorRamp) / rigIrradiance(day, UP, floorRamp);
      const chest = rigIrradiance(dusk, FRONT, floorRamp) / rigIrradiance(day, FRONT, floorRamp);
      expect(floor).toBeGreaterThan(0.995);
      expect(floor).toBeLessThan(1.005);
      // A troop's chest: never darker, at most a touch brighter (the violet sky
      // fill keeps its brightness, so the ground's share of it rises a little).
      expect(chest).toBeGreaterThan(0.995);
      expect(chest).toBeLessThan(1.02);
      expect(dusk.fillIntensity).toBe(day.fillIntensity);
      // The shade turns violet: the sky fill is bluer than by day.
      expect(dusk.hemiSky.b / dusk.hemiSky.r).toBeGreaterThan(day.hemiSky.b / day.hemiSky.r);
      // Warmer: more red against blue than the day sun.
      expect(dusk.sunColor.r / dusk.sunColor.b).toBeGreaterThan(day.sunColor.r / day.sunColor.b);
      // The night still comes over it as the match goes on: the same night as
      // always (the night test above holds it to 3/4 of the day on screen).
      const night = rigAt(look, 1, undefined, true);
      expect(rigIrradiance(night, UP, floorRamp)).toBeLessThan(rigIrradiance(dusk, UP, floorRamp));
      expect(rigIrradiance(night, UP, floorRamp)).toBeCloseTo(rigIrradiance(rigAt(look, 1), UP, floorRamp), 9);
      expect(night.sunColor.getHex()).toBe(rigAt(look, 1).sunColor.getHex());
    },
  );

  it("turns a day look's sky most of the way to dusk, a night look's a little, and nothing when off", () => {
    expect(duskAmount(ISLAMIC_LOOKS.courtyard, true)).toBe(FESTIVE_DUSK.amount);
    expect(duskAmount(ISLAMIC_LOOKS.medina, true)).toBe(FESTIVE_DUSK.nightNativeAmount);
    expect(FESTIVE_DUSK.nightNativeAmount).toBeLessThan(FESTIVE_DUSK.amount);
    for (const look of [...Object.values(ISLAMIC_LOOKS), ...Object.values(LOOKS)]) expect(duskAmount(look, false)).toBe(0);
    // Every lantern burns from the first second, in the bright day courts too, and shines as at dusk.
    for (const look of Object.values(ISLAMIC_LOOKS)) expect(eveningAt(look, 0, true, null), look.id).toBe(1);
    expect(eveningAt(ISLAMIC_LOOKS.courtyard, 0, false, null)).toBe(0);
    expect(FESTIVE_DUSK.poolPhase).toBeGreaterThan(0.3);
  });

  it("is an evening, not a night: a violet zenith over an apricot horizon", () => {
    const hsl = { h: 0, s: 0, l: 0 };
    const top = new THREE.Color(FESTIVE_DUSK.top).getHSL({ ...hsl });
    const hor = new THREE.Color(FESTIVE_DUSK.horizon).getHSL({ ...hsl });
    expect(top.h).toBeGreaterThan(0.6); // violet-blue
    expect(top.h).toBeLessThan(0.75);
    expect(hor.h).toBeLessThan(0.1); // apricot
    expect(hor.l).toBeGreaterThan(top.l);
  });
});
