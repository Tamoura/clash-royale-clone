import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { ISLAMIC_LOOKS, LOOKS, type ArenaLook } from "../../arenaLooks";
import { QUALITY_LEVELS } from "../../quality";
import { BLOOM } from "../post";
import { BLOOM_LUMA } from "../../look/material";
import { buildBackdrop } from "./backdrop";
import { buildGoldenSurround } from "./golden";
import { BEAM_MAX, Beams, CALM, SHAFTS, STRIKE_GAP, STRIKE_MAX, STRIKE_SEC, skyBeams } from "./beams";
import { LightPools, POOL_LIFT, POOL_TINT, poolRadius, type LightSpot } from "./lightPools";
import {
  LAMP_BREATH, LAMP_BREATH_RATE, LAMP_CORE, LAMP_GLSL, LAMP_RISE, WAKE_FROM, WAKE_SEC,
  duskRamp, eveningAt, exportedLights, harvestLamps, lampGlass, lampsFrom, momentOf, near,
} from "./lamplight";

const ALL: ArenaLook[] = [...Object.values(LOOKS), ...Object.values(ISLAMIC_LOOKS)];
const NO_ENDS = { player: null, enemy: null };
const glowMat = (into: Set<THREE.Material>) => (color: number): THREE.MeshBasicMaterial => {
  const m = lampGlass(new THREE.MeshBasicMaterial({ color }));
  into.add(m);
  return m;
};

describe("lamps through an evening", () => {
  it("come on one after another: some at half the dusk, all by night, none by day", () => {
    const look = LOOKS.meadow;
    expect(eveningAt(look, 0, false, null)).toBe(0);
    expect(eveningAt(look, 1, false, null)).toBe(1);
    const moments = Array.from({ length: 60 }, (_, i) => momentOf(i % 3 ? "window" : "lamp", (i % 7) * 3 - 9, (i % 11) * 3 - 16));
    const lit = (eve: number): number => moments.filter((m) => m + LAMP_RISE <= eve * (1 + LAMP_RISE) + 1e-9).length;
    expect(lit(0)).toBe(0);
    expect(lit(0.5)).toBeGreaterThan(15);
    expect(lit(0.5)).toBeLessThan(55);
    expect(lit(1)).toBe(60);
    // Never all together: the evening spreads them out.
    expect(new Set(moments.map((m) => m.toFixed(3))).size).toBeGreaterThan(30);
    // Along the street the far end is first.
    expect(momentOf("lamp", 9, -16)).toBeLessThan(momentOf("lamp", 9, 0));
    expect(momentOf("lamp", 9, 0)).toBeLessThan(momentOf("lamp", 9, 16));
  });

  it("a night place wakes in the battle's first seconds, from half its lamps, and never with reduced motion or in the menus", () => {
    for (const look of [ISLAMIC_LOOKS.souk, ISLAMIC_LOOKS.medina, ISLAMIC_LOOKS.copper, LOOKS.neon, LOOKS.forge]) {
      expect(lampsFrom(look), look.id).toBe(1);
      expect(eveningAt(look, 0, false, 0), look.id).toBeCloseTo(WAKE_FROM, 9);
      expect(eveningAt(look, 0, false, WAKE_SEC / 2)).toBeGreaterThan(WAKE_FROM);
      expect(eveningAt(look, 0, false, WAKE_SEC)).toBe(1);
      expect(eveningAt(look, 0, false, null)).toBe(1);
    }
    // The night set's own flag is not the only way to be a night place, and the day courts inherit none of it.
    for (const id of ["courtyard", "oasis", "dunes", "andalus", "artisans", "alhambra", "atlas", "ghouta"]) expect(lampsFrom(ISLAMIC_LOOKS[id]), id).toBe(0);
  });

  it("dusk only ever adds lamps", () => {
    for (const look of ALL) {
      let last = -1;
      for (let p = 0; p <= 1.0001; p += 0.05) {
        const e = eveningAt(look, p, false, null);
        expect(e).toBeGreaterThanOrEqual(last);
        last = e;
      }
      expect(last).toBeGreaterThan(0.99);
    }
    expect(duskRamp(0.3)).toBe(0);
    expect(duskRamp(0.85)).toBe(1);
  });

  it("breathes slowly and lightly: no lamp turns quicker than once in four seconds, or by more than a tenth", () => {
    expect((2 * Math.PI) / Math.max(...LAMP_BREATH_RATE)).toBeGreaterThan(4);
    expect(2 * LAMP_BREATH).toBeLessThan(0.15);
    // One clock drives every lamp, and that clock stands still with reduced motion (build.ts updateRiver).
    expect(LAMP_GLSL).not.toMatch(/uTime/);
  });

  it("only a lamp's core crosses the bloom line, whatever its colour", () => {
    expect(LAMP_CORE).toBeGreaterThan(BLOOM.threshold);
    expect(LAMP_CORE).toBeLessThan(2.2); // a lamp, not a searchlight
    const src = compile(lampGlass(new THREE.MeshBasicMaterial()));
    // The glass weighs its colour as the bloom pass does.
    expect(src).toContain(BLOOM_LUMA.map((v) => v.toFixed(3)).join(", "));
  });
});

/** A material's fragment shader after its own patches. */
function compile(mat: THREE.Material): string {
  const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.basic.vertexShader, fragmentShader: THREE.ShaderLib.basic.fragmentShader };
  mat.onBeforeCompile(shader as unknown as THREE.WebGLProgramParametersWithUniforms, null as unknown as THREE.WebGLRenderer);
  expect(shader.vertexShader).toContain("lampOn(aLamp)");
  return shader.fragmentShader;
}

describe("finding the lamps of a set", () => {
  it("finds lanterns, windows and tube light by their shape, once each, and stamps every vertex with its lamp's moment", () => {
    const mats = new Set<THREE.Material>();
    const glow = glowMat(mats);
    const root = new THREE.Group();
    const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 6), glow(0xffb347));
    lantern.position.set(9, 1.6, -4);
    const window = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.04), glow(0xffd27a));
    window.position.set(-14, 1.2, 3);
    const strip = new THREE.Mesh(new THREE.BoxGeometry(12, 0.05, 0.1), glow(0x4f8aff));
    strip.position.set(0, 0.2, -16);
    const wall = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.MeshToonMaterial());
    root.add(lantern, window, strip, wall);
    const found = harvestLamps(root, mats, NO_ENDS);
    expect(found.filter((l) => l.kind === "lamp")).toHaveLength(1);
    expect(found.filter((l) => l.kind === "window")).toHaveLength(1);
    expect(found.filter((l) => l.kind === "strip")).toHaveLength(8); // a halo every step along it
    const l = found.find((f) => f.kind === "lamp")!;
    expect([l.x, l.y, l.z]).toEqual([expect.closeTo(9, 1), expect.closeTo(1.6, 1), expect.closeTo(-4, 1)]);
    expect(l.color.r).toBeGreaterThan(l.color.b * 2); // its own amber
    const stamp = lantern.geometry.getAttribute("aLamp");
    for (const i of lantern.geometry.getIndex()!.array) expect(stamp.getX(i)).toBeCloseTo(l.on, 5);
    expect(wall.geometry.getAttribute("aLamp")).toBeUndefined();
  });

  it("gives a glowing thing beside a light someone placed that light's own moment, and does not list it twice", () => {
    const mats = new Set<THREE.Material>();
    const root = new THREE.Group();
    const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 6), glowMat(mats)(0xffb347));
    lantern.position.set(9, 1.6, -4);
    root.add(lantern);
    const placed: LightSpot = { x: 9, y: 1.5, z: -4, color: 0xffb347, radius: 1.6, on: 0.33, phase: 0.5 };
    expect(harvestLamps(root, mats, NO_ENDS, [placed])).toHaveLength(0);
    expect(lantern.geometry.getAttribute("aLamp").getX(0)).toBeCloseTo(0.33, 5);
    expect(near(placed, { x: 9, y: 1.6, z: -4 })).toBe(true);
  });

  it("knows which lamps turn with the set for the guest, and which hang in the outer ring", () => {
    const mats = new Set<THREE.Material>();
    const root = new THREE.Group();
    const surround = new THREE.Group();
    surround.name = "surround";
    surround.rotation.y = Math.PI; // already turned: the places found are the host's all the same
    const far = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 6), glowMat(mats)(0xffb347));
    far.position.set(12, 1.6, -9);
    far.userData.dressing = "outer";
    surround.add(far);
    root.add(surround);
    const [l] = harvestLamps(root, mats, NO_ENDS);
    expect([l.x, l.z]).toEqual([expect.closeTo(12, 1), expect.closeTo(-9, 1)]);
    expect(l.backdrop).toBe(true);
    expect(l.outer).toBe(true);
  });

  it("reads lights a set exports as data, and shrugs at missing or broken ones", () => {
    const root = new THREE.Group();
    expect(exportedLights(root)).toEqual([]);
    root.userData.lights = [{ x: -4, y: 1.4, z: -18, color: 0xffb04a, size: 0.4, kind: "sign" }, { x: 1 }, { x: 0, y: Number.NaN, z: 0, color: 1 }];
    const got = exportedLights(root);
    expect(got).toHaveLength(1);
    expect(got[0]).toMatchObject({ x: -4, kind: "sign", backdrop: true });
    root.userData.lights = "nonsense";
    expect(exportedLights(root)).toEqual([]);
  });

  it("leaves nothing that glows without its light, in either edition's night set", () => {
    const mats = new Set<THREE.Material>();
    const root = new THREE.Group();
    buildGoldenSurround(root, ISLAMIC_LOOKS.souk, glowMat(mats));
    const bd = buildBackdrop(ISLAMIC_LOOKS.souk, glowMat(mats));
    root.add(bd.group);
    const found = harvestLamps(root, mats, NO_ENDS);
    expect(found.filter((l) => l.kind === "window").length).toBeGreaterThan(30);
    expect(found.filter((l) => l.kind === "lamp").length).toBeGreaterThan(12);
    expect(found.length).toBeLessThan(220); // one instance each, and no lamp counted a dozen times
  });
});

describe("pools, halos and beams", () => {
  const spots: LightSpot[] = [
    { x: 9.9, y: 1.9, z: -4, color: 0xffb347, radius: 1.6 },
    { x: -15, y: 1.2, z: 6, color: 0xffd27a, radius: 1.4, kind: "window", size: 0.4, outer: true },
    { x: 0, y: 1.3, z: -16, color: 0x5ad7c8, radius: 1.7, end: "enemy" },
    { x: 3, y: 0.2, z: -16, color: 0x4f8aff, radius: 1, kind: "strip" },
  ];

  it("a pool stays under the bloom line on any floor it can lie on", () => {
    // The palest floor (painted 0.65, about 0.4 of light back in full day) under a white lamp's middle...
    const floor = 0.4;
    expect(floor * (1 + POOL_LIFT) + POOL_TINT).toBeLessThan(BLOOM.threshold);
    // ...and half way between two lamps of a row (4 apart, reaching 3.5), where both add up.
    const r = 2 / 3.5;
    const q = 1 - r * r;
    const a = q * q * (0.45 + 0.55 * q * q);
    const twice = (v: number): number => v * (1 + a * POOL_LIFT) + a * POOL_TINT;
    expect(twice(twice(floor))).toBeLessThan(BLOOM.threshold);
    expect(poolRadius("window", 4, 0.4)).toBe(0); // from high up: the wall only
  });

  it("follow the string, the ring and the guest's view", () => {
    const pools = new LightPools(spots, true);
    const m = new THREE.Matrix4();
    const at = (mesh: string, i: number): THREE.Vector3 => {
      (pools.group.getObjectByName(mesh) as THREE.InstancedMesh).getMatrixAt(i, m);
      return new THREE.Vector3(m.elements[12], m.elements[13], Math.hypot(m.elements[0], m.elements[1], m.elements[2]));
    };
    expect(at("halos", 1).z).toBeGreaterThan(0);
    expect(at("halos", 3).z).toBeGreaterThan(0);
    pools.dress(QUALITY_LEVELS[4]);
    expect(at("halos", 1).z).toBe(0); // no light from a house that is not drawn
    expect(at("halos", 3).z).toBe(0); // and the plain set at the lowest levels
    expect(at("floor light", 0).z).toBeGreaterThan(0);
    pools.orient("enemy", { player: true, enemy: false });
    expect(at("floor light", 2).z).toBe(0);
    pools.dispose();
  });

  it("keep calm over the fight, and never as bright as a lamp", () => {
    expect(CALM).toBeLessThanOrEqual(0.35);
    expect(BEAM_MAX).toBeLessThan(BLOOM.threshold / 2);
    expect(STRIKE_MAX).toBeLessThan(BLOOM.threshold);
    const beams = new Beams(ISLAMIC_LOOKS.souk, spots);
    // One draw: a beam a lamp and window (none for tube light), the moon's shafts, and the spells' slots.
    expect(beams.mesh.geometry.instanceCount).toBe(3 + SHAFTS.souk.feet.length + 3);
    // Every shaft lands outside the fight.
    for (const s of Object.values(SHAFTS)) for (const [x, z] of s.feet) expect(Math.abs(x) > 8.5 || Math.abs(z) > 12.5, `${x}, ${z}`).toBe(true);
  });

  it("the sun's shafts go as the evening comes, the moon's come with it", () => {
    for (const look of ALL) {
      const [sun0, moon0] = skyBeams(look, 0);
      const [sun1, moon1] = skyBeams(look, 1);
      expect(sun0).toBeGreaterThan(0.5);
      expect(sun1).toBe(0);
      expect(moon1).toBeGreaterThanOrEqual(moon0);
      expect(moon1).toBe(1);
      expect(moon0 > 0.5, look.id).toBe(lampsFrom(look) >= 1);
    }
  });

  it("a storm of spells never blinks: one glow at a time starts, under three a second, and none by day", () => {
    expect(1 / STRIKE_GAP).toBeLessThan(3);
    expect(STRIKE_SEC).toBeGreaterThan(STRIKE_GAP);
    const cam = new THREE.PerspectiveCamera();
    const night = new Beams(LOOKS.neon, spots);
    let lit = 0;
    for (let f = 0; f < 60; f++) {
      night.update(cam, 0, 1 / 30);
      if (night.strike(0, 0, 0xff9a50, 2)) lit++;
    }
    expect(lit).toBeGreaterThanOrEqual(3);
    expect(lit).toBeLessThanOrEqual(6); // two seconds
    const day = new Beams(LOOKS.meadow, spots);
    day.update(cam, 0, 1);
    expect(day.strike(0, 0, 0xff9a50, 2)).toBe(false);
  });

  it("draws by level: haze and dust on the top two, plain on the third, none below", () => {
    const beams = new Beams(LOOKS.neon, spots);
    const seen = QUALITY_LEVELS.map((l) => {
      beams.dress(l);
      return [beams.mesh.visible, beams.mesh.material.uniforms["uFine"].value];
    });
    expect(seen).toEqual([[true, 1], [true, 1], [true, 0], [false, 0], [false, 0]]);
  });
});
