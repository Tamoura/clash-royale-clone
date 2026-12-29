import * as THREE from "three";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ARENA_HEIGHT, ARENA_WIDTH } from "../../../game/arena";
import { ISLAMIC_LOOKS, LOOKS, type ArenaLook } from "../../arenaLooks";
import { deltaE2000 } from "../../colorCheck.testkit";
import { BLOOM_LUMA, LIT_MAX } from "../../look/material";
import { QUALITY_LEVELS } from "../../quality";
import { CAM_HOME } from "../common";
import { teamColor } from "../../teamColors";
import { rigAt } from "../sky";
import { BLOOM } from "../post";
import { buildBackdrop } from "./backdrop";
import { buildGoldenSurround } from "./golden";
import { buildClassicScenery } from "./scenery";
import {
  INK,
  SIGN_BREATH,
  SIGN_BREATH_SEC,
  STREET_CLOCK,
  Street,
  dressStreets,
  farStreet,
  rigLight,
  sideStreet,
  streetRecipe,
  updateStreets,
} from "./street";
import { CELL_BOX, SIGN_COLORS, STREET_ATLAS_H, STREET_ATLAS_W, cellUv, type StreetCell } from "./streetAtlas";
import { LAMP_UNIFORMS } from "./lamplight";
import { LightPools, type LightSpot } from "./lightPools";

const ALL: ArenaLook[] = [...Object.values(LOOKS), ...Object.values(ISLAMIC_LOOKS)];
const TOWNS = ALL.filter((l) => l.street);
const NIGHTS = TOWNS.filter((l) => l.street!.night);
const glow = (c: number): THREE.MeshBasicMaterial => new THREE.MeshBasicMaterial({ color: c });

/** Every street of a look: behind the far King, and down both sides. */
const streetsOf = (look: ArenaLook): Street[] => [...(look.street!.far ? [farStreet(look)] : []), sideStreet(look, -1, 15), sideStreet(look, 1, 15)];
const cardsOf = (walls: THREE.Mesh): THREE.InstancedBufferGeometry => (walls.children[0] as THREE.Mesh).geometry as THREE.InstancedBufferGeometry;
const attr = (g: THREE.BufferGeometry, name: string): THREE.BufferAttribute => g.getAttribute(name) as THREE.BufferAttribute;
/** Which cell a card shows (its corner on the sheet; the signs of the size are marks). */
const cellAt = new Map(Object.keys(CELL_BOX).map((c) => [cellUv(c as StreetCell).slice(0, 2).map((v) => v.toFixed(4)).join(), c]));
const cellOf = (g: THREE.BufferGeometry, i: number): string => cellAt.get([attr(g, "iCell").getX(i).toFixed(4), attr(g, "iCell").getY(i).toFixed(4)].join())!;

describe("a street made from code (round 13)", () => {
  it("stands behind the far King by night only: by day the set's own landmark is alone there, against the sky", () => {
    expect(LOOKS.neon.street).toEqual({ night: true, far: true });
    expect(ISLAMIC_LOOKS.souk.street).toEqual({ night: true, far: true });
    for (const l of Object.values(ISLAMIC_LOOKS)) expect(l.street?.night, l.id).toBe(l.nightPools);
    for (const l of ALL) if (!l.street?.night) expect(l.street?.far ?? false, l.id).toBe(false);
    // The other Classic arenas keep their woods.
    for (const l of Object.values(LOOKS)) if (l.id !== "neon") expect(l.street, l.id).toBeUndefined();
  });

  it.each(TOWNS.map((l) => [l.id, l] as const))("%s: the same seed builds the same street", (_id, look) => {
    const [a, b] = [sideStreet(look, 1, 15), sideStreet(look, 1, 15)];
    expect(a.walls.pos).toEqual(b.walls.pos);
    expect(a.pools).toEqual(b.pools);
    // The two sides are two different streets.
    expect(sideStreet(look, -1, 15).walls.pos.length).not.toBe(a.walls.pos.length);
  });

  it.each(TOWNS.map((l) => [l.id, l] as const))("%s: at most 6 draws and 20k triangles for all of it", (_id, look) => {
    let draws = 0;
    let tris = 0;
    for (const s of streetsOf(look)) {
      s.build("x", glow).traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        const g = m.geometry as THREE.InstancedBufferGeometry;
        draws++;
        tris += g.isInstancedBufferGeometry ? 2 * g.instanceCount : attr(g, "position").count / 3;
        expect(m.castShadow).toBe(false); // never in the per-frame shadow pass
        expect(m.userData.noBatch).toBe(true);
      });
    }
    expect(draws).toBeLessThanOrEqual(6);
    expect(tris).toBeGreaterThan(5_000);
    expect(tris).toBeLessThanOrEqual(20_000);
  });

  it.each(TOWNS.map((l) => [l.id, l] as const))("%s: nothing of it stands on the court or in the river's way", (_id, look) => {
    for (const s of streetsOf(look)) {
      const p = s.walls.pos;
      for (let i = 0; i < p.length; i += 3) {
        const off = Math.abs(p[i]) > ARENA_WIDTH / 2 + 0.6 || Math.abs(p[i + 2]) > ARENA_HEIGHT / 2 + 0.3;
        if (!off) expect.fail(`a corner at (${p[i].toFixed(2)}, ${p[i + 2].toFixed(2)}) is on the court`);
        // Over the water: only the marble runs, high up, and the little boat.
        if (Math.abs(p[i + 2]) < 1.1 && p[i + 1] > 1.4 && look.id !== "neon") expect.fail(`a wall at (${p[i].toFixed(2)}, ${p[i + 1].toFixed(2)}, ${p[i + 2].toFixed(2)}) stands in the river`);
      }
      for (const l of s.pools) expect(Math.abs(l.x) > ARENA_WIDTH / 2 || Math.abs(l.z) > ARENA_HEIGHT / 2, `a lamp at (${l.x}, ${l.z})`).toBe(true);
    }
  });

  it.each(NIGHTS.map((l) => [l.id, l] as const))("%s: most windows are lit, a few are dark, and somebody is at home", (_id, look) => {
    let lit = 0;
    let dark = 0;
    const seen = new Set<string>();
    for (const s of streetsOf(look)) {
      const g = cardsOf(s.build("x", glow));
      for (let i = 0; i < g.instanceCount; i++) {
        const on = attr(g, "iGlow").getW(i);
        expect(on === 0 || on === 1).toBe(true); // the state is a switch
        const cell = cellOf(g, i);
        seen.add(cell);
        if (cell.startsWith("win")) on ? lit++ : dark++;
      }
    }
    expect(lit).toBeGreaterThan(80);
    expect(dark / (lit + dark)).toBeGreaterThan(0.05);
    expect(dark / (lit + dark)).toBeLessThan(0.3);
    for (const cell of ["winCat", "winPlant", "winWave", "lantern", "shop", "soft", "streak"]) expect(seen, cell).toContain(cell);
    expect([...seen].filter((c) => c.startsWith("sign")).length).toBeGreaterThanOrEqual(6); // many trades
  });

  it("its cards come on with the evening's lamps, house by house: dark by day, all lit by night (lamplight.ts)", () => {
    const mat = ((sideStreet(ISLAMIC_LOOKS.courtyard, 1, 15).build("x", glow).children[0] as THREE.Mesh).material as THREE.MeshBasicMaterial);
    const sh = { uniforms: {} as Record<string, THREE.IUniform>, vertexShader: THREE.ShaderLib.basic.vertexShader, fragmentShader: THREE.ShaderLib.basic.fragmentShader };
    mat.onBeforeCompile(sh as unknown as THREE.WebGLProgramParametersWithUniforms, null as unknown as THREE.WebGLRenderer);
    expect(sh.uniforms.uEve).toBe(LAMP_UNIFORMS.uEve); // the very switch every lamp of the set hangs on
    const latest = /lampOn\( vec2\( ([\d.]+) \+ home \* ([\d.]+)/.exec(sh.vertexShader)!;
    expect(Number(latest[1])).toBeGreaterThan(0);
    expect(Number(latest[1]) + Number(latest[2])).toBeLessThan(1);
  });

  it("no lit sign or window can be taken for a team's mark", () => {
    for (const look of TOWNS) {
      const r = streetRecipe(look);
      for (const c of [...r.glows, ...SIGN_COLORS[r.golden ? "golden" : "classic"]]) {
        for (const side of ["player", "enemy"] as const) {
          expect(deltaE2000(teamColor(side, "main", "default", look.id), c), `${look.id} ${c.toString(16)} / ${side}`).toBeGreaterThan(20);
          // The colour-blind palette's enemy is a deep amber: lamplight is always paler than it.
          expect(deltaE2000(teamColor(side, "main", "cb", look.id), c), `${look.id} ${c.toString(16)} / ${side} cb`).toBeGreaterThan(10);
        }
      }
      // Nor a roof or a wall: earthy bricks and tiles, no red and no blue.
      for (const c of [...r.walls, ...r.roofs]) for (const side of ["player", "enemy"] as const) expect(deltaE2000(teamColor(side, "main", "default", look.id), c), `${look.id} wall ${c.toString(16)}`).toBeGreaterThan(15);
    }
  });

  it("keeps the bloom contract: a painted wall never glows, the heart of a lit window may", () => {
    for (const look of TOWNS) {
      for (const s of streetsOf(look)) {
        const c = s.walls.col;
        let max = 0;
        for (let i = 0; i < c.length; i += 3) max = Math.max(max, c[i] * BLOOM_LUMA[0] + c[i + 1] * BLOOM_LUMA[1] + c[i + 2] * BLOOM_LUMA[2]);
        expect(max, look.id).toBeLessThan(LIT_MAX);
      }
      if (!look.street!.night) continue;
      const g = cardsOf(farStreet(look).build("x", glow));
      const lum = Array.from({ length: g.instanceCount }, (_, i) => [cellOf(g, i), attr(g, "iGlow").getX(i) * BLOOM_LUMA[0] + attr(g, "iGlow").getY(i) * BLOOM_LUMA[1] + attr(g, "iGlow").getZ(i) * BLOOM_LUMA[2]] as const);
      expect(Math.max(...lum.filter(([k]) => k === "lantern").map(([, l]) => l))).toBeGreaterThan(BLOOM.threshold);
      // The light washed over walls and ground is light, not a lamp: far under the line.
      for (const [k, l] of lum) if (k === "soft" || k === "streak") expect(l).toBeLessThan(0.5);
    }
  });
});

/** A thin dark bar as the battle's camera sees it (x across, y up the screen). */
interface Bar {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

/** Every thin iron bar of what `build` draws, a lantern with the hook it hangs from, and the lines the washing hangs on. A bar's front and top are one bar. */
function ironOf(build: () => void): Bar[] {
  const tilt = Math.atan2(CAM_HOME.y, CAM_HOME.z);
  const [up, back] = [Math.cos(tilt), Math.sin(tilt)];
  const bars: Bar[] = [];
  const put = (s: Street, x: number, w: number, y0: number, y1: number, alone = false): void => {
    const at = (s as unknown as { pencil: { x: number; z: number; k: number } }).pencil;
    const to = (v: number): number => v * at.k - at.z * back;
    const bar = { x0: at.x + (x - w / 2) * at.k, x1: at.x + (x + w / 2) * at.k, y0: to(y0), y1: to(y1) };
    const last = alone ? undefined : bars.at(-1);
    // The next piece of the bar just drawn: it goes on from there.
    if (last && Math.abs(last.x0 + last.x1 - bar.x0 - bar.x1) < 1e-6 && bar.y0 < last.y1 + 0.03 && bar.y1 > last.y0 - 0.03) Object.assign(last, { x0: Math.min(last.x0, bar.x0), x1: Math.max(last.x1, bar.x1), y0: Math.min(last.y0, bar.y0), y1: Math.max(last.y1, bar.y1) });
    else bars.push(bar);
  };
  const { face, flat, card } = Street.prototype;
  const spies = [
    vi.spyOn(Street.prototype, "face").mockImplementation(function (this: Street, ...a) {
      const [x, y, z, w, h, cell, hex, , lean = 0] = a;
      const top = y * up - z * back + h * Math.cos(lean) * up + h * Math.sin(lean) * back;
      if (hex === INK) put(this, x, w, y * up - z * back, top);
      else if (cell === "washing") put(this, x, w, top - 0.12 * h, top - 0.06 * h, true); // where the sheet's line is drawn
      face.apply(this, a);
    }),
    vi.spyOn(Street.prototype, "flat").mockImplementation(function (this: Street, ...a) {
      const [x, y, z, w, d, , hex] = a;
      if (hex === INK) put(this, x, w, y * up - z * back, y * up - z * back + d * back);
      flat.apply(this, a);
    }),
    vi.spyOn(Street.prototype, "card").mockImplementation(function (this: Street, ...a) {
      const [x, y, z, , h, cell, , , , lean = 0] = a;
      const half = (h / 2) * (Math.cos(lean) * up + Math.sin(lean) * back);
      if (cell === "lantern") put(this, x, 0.16, y * up - z * back - half, y * up - z * back + half);
      card.apply(this, a);
    }),
  ];
  build();
  for (const s of spies) s.mockRestore();
  return bars;
}

/** Pairs of bars that stand across each other, both going on past the other at either end. */
function crossings(bars: readonly Bar[], over = 0.02): Array<[Bar, Bar]> {
  const out: Array<[Bar, Bar]> = [];
  const lying = bars.filter((b) => b.x1 - b.x0 > 1.5 * (b.y1 - b.y0));
  for (const s of bars) {
    if (s.y1 - s.y0 < 1.5 * (s.x1 - s.x0)) continue;
    for (const l of lying) if (l.x0 < s.x0 - over && l.x1 > s.x1 + over && s.y0 < l.y0 - over && s.y1 > l.y1 + over) out.push([s, l]);
  }
  return out;
}

describe("nothing in a Golden Age street draws a cross", () => {
  it("the check itself sees one, and not a frame, a corner or a T", () => {
    const post = { x0: -0.03, x1: 0.03, y0: 0, y1: 1 };
    expect(crossings([post, { x0: -0.3, x1: 0.3, y0: 0.6, y1: 0.65 }])).toHaveLength(1);
    expect(crossings([post, { x0: -0.03, x1: 0.6, y0: 0.6, y1: 0.65 }])).toHaveLength(0);
    expect(crossings([post, { x0: -0.3, x1: 0.3, y0: 0.99, y1: 1.04 }])).toHaveLength(0);
  });

  it.each(TOWNS.filter((l) => l.islamic).map((l) => [l.id, l] as const))("%s: no sign's hanger, lamp hook, post or washing line stands across another", (_id, look) => {
    const bars = ironOf(() => void streetsOf(look));
    expect(bars.length).toBeGreaterThan(40);
    expect(crossings(bars)).toEqual([]);
  });
});

describe("the street stays calm (light-sensitive children, reduced motion)", () => {
  const lamps = (): [THREE.HemisphereLight, THREE.DirectionalLight, THREE.DirectionalLight] => [new THREE.HemisphereLight(), new THREE.DirectionalLight(), new THREE.DirectionalLight()];
  afterEach(() => (STREET_CLOCK.value = 0));

  it("signs breathe slower than once in two seconds, and only a little", () => {
    expect(SIGN_BREATH_SEC).toBeGreaterThanOrEqual(2);
    expect(SIGN_BREATH).toBeLessThanOrEqual(0.2);
  });

  it("the marbles roll down their runs; with reduced motion the street stands still", () => {
    const walls = sideStreet(LOOKS.neon, 1, 16).build("x", glow);
    const cards = walls.children[0];
    const at = attr(cardsOf(walls), "iP");
    const places = (): number[] => Array.from(at.array).slice();
    const start = places();
    updateStreets([cards], ...lamps(), 0.5, true);
    expect(places()).toEqual(start);
    expect(STREET_CLOCK.value).toBe(0);
    updateStreets([cards], ...lamps(), 0.5, false);
    const moved = places().filter((v, i) => Math.abs(v - start[i]) > 1e-4).length;
    expect(moved).toBeGreaterThan(5);
    // The first frame after a sleep can step backwards; the clock never does.
    STREET_CLOCK.value = 0;
    updateStreets([cards], ...lamps(), -0.2, false);
    expect(STREET_CLOCK.value).toBe(0);
    // A frame that never reaches the graphics card does not pile up work for the next one.
    for (let i = 0; i < 50; i++) updateStreets([cards], ...lamps(), 0.03, false);
    expect((at as THREE.InstancedBufferAttribute).updateRanges.length).toBeLessThanOrEqual(12);
  });

  it("the low graphics levels keep every window and sign, and drop only the light washed over the walls", () => {
    const root = new THREE.Group();
    root.add(farStreet(ISLAMIC_LOOKS.souk).build("x", glow));
    const g = cardsOf(root.children[0] as THREE.Mesh);
    const all = g.instanceCount;
    dressStreets(root, QUALITY_LEVELS[4]);
    const low = g.instanceCount;
    expect(low).toBeLessThan(all);
    for (let i = 0; i < all; i++) expect(["soft", "streak"].includes(cellOf(g, i)), `card ${i}`).toBe(i >= low);
    dressStreets(root, QUALITY_LEVELS[0]);
    expect(g.instanceCount).toBe(all);
  });
});

describe("houses the low graphics levels leave out", () => {
  it("take their lamps with them: no ball of light hangs in a wood where no house is drawn", () => {
    for (const look of [LOOKS.bone, LOOKS.meadow]) {
      const surround = new THREE.Group();
      buildClassicScenery(surround, look, glow);
      const houses = surround.children.filter((c) => c.name === "outer-ring" && c.children.some((k) => k.name === "street-lights"));
      expect(houses.length, look.id).toBeGreaterThan(0);
      for (const h of houses) expect(h.userData.dressing).toBe("outer");
      const spots = (surround.userData.streets as { pools: LightSpot[] }[]).flatMap((s) => s.pools);
      expect(spots.length, look.id).toBeGreaterThan(4);
      const pools = new LightPools(spots, false);
      const lit = (): number => {
        const m = new THREE.Matrix4();
        let n = 0;
        for (const name of ["halos", "floor light"]) {
          const mesh = pools.group.getObjectByName(name) as THREE.InstancedMesh;
          for (let i = 0; i < spots.length; i++) {
            mesh.getMatrixAt(i, m);
            if (Math.hypot(m.elements[0], m.elements[1], m.elements[2]) > 0) n++;
          }
        }
        return n;
      };
      for (const level of QUALITY_LEVELS) {
        pools.dress(level);
        expect(lit(), `${look.id}, dressing ${level.dressing}`).toBe(level.dressing === "full" ? spots.length * 2 : 0);
      }
      pools.dispose();
    }
    // A town (the night streets, the Golden side towns) is drawn on every level, and keeps its lamps on every level.
    const town = new THREE.Group();
    buildGoldenSurround(town, ISLAMIC_LOOKS.souk, glow);
    for (const s of town.userData.streets as { pools: LightSpot[] }[]) expect(s.pools.some((l) => l.outer)).toBe(false);
  });
});

describe("the street follows the living sky", () => {
  it("the light painted into it is the rig's own, and it dims with the board toward night, never to black", () => {
    for (const look of TOWNS) {
      const r = streetRecipe(look);
      expect(r.front).toEqual(rigLight(rigAt(look, 0), false));
      const rig = rigAt(look, 1);
      const hemi = new THREE.HemisphereLight(rig.hemiSky, rig.hemiGround, rig.hemiIntensity);
      const sun = new THREE.DirectionalLight(rig.sunColor, rig.sunIntensity);
      const fill = new THREE.DirectionalLight(rig.fillColor, rig.fillIntensity);
      const walls = sideStreet(look, 1, 15).build("x", glow);
      updateStreets([walls.children[0]], hemi, sun, fill, 0, true);
      const c = (walls.material as THREE.MeshBasicMaterial).color;
      for (const v of [c.r, c.g, c.b]) expect(v, look.id).toBeLessThan(1.02);
      for (const v of [c.r, c.g, c.b]) expect(v, look.id).toBeGreaterThan(0.45); // never a black street
      expect(c.g, look.id).toBeLessThan(0.95);
    }
  });

  it("turns with its set for a guest: the far street in the backdrop, the towns in the surround", () => {
    const bd = buildBackdrop(LOOKS.neon, glow);
    expect(bd.group.getObjectByName("far-street")).toBeDefined();
    expect(bd.lights.length).toBeGreaterThan(bd.kit.lights.length); // its lamps light the ground too
    for (const [build, look, name] of [[buildClassicScenery, LOOKS.neon, "classic-town"], [buildGoldenSurround, ISLAMIC_LOOKS.souk, "golden-town"]] as const) {
      const surround = new THREE.Group();
      build(surround, look, glow);
      const towns = surround.children.filter((c) => c.name === name);
      expect(towns).toHaveLength(2);
      // Each on its own side, past what a portrait phone shows (build.ts culls it by its inner edge).
      for (const t of towns) {
        const g = (t as THREE.Mesh).geometry;
        g.computeBoundingBox();
        expect(Math.min(Math.abs(g.boundingBox!.min.x), Math.abs(g.boundingBox!.max.x))).toBeGreaterThan(9.5);
      }
      expect((surround.userData.streets as Street[]).map((s) => s.pools.length > 0)).toEqual([true, true]);
    }
  });
});

describe("the painted sheet", () => {
  it("packs every cell inside the sheet, none over another", () => {
    const boxes = Object.entries(CELL_BOX);
    for (const [i, [name, [x, y, w, h]]] of boxes.entries()) {
      expect(x >= 0 && y >= 0 && x + w <= STREET_ATLAS_W && y + h <= STREET_ATLAS_H, name).toBe(true);
      for (const [other, [ox, oy, ow, oh]] of boxes.slice(i + 1)) expect(x + w <= ox || ox + ow <= x || y + h <= oy || oy + oh <= y, `${name} / ${other}`).toBe(true);
    }
  });
});
