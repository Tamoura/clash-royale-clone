import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { LIT_MAX, syncRim } from "./material";
import {
  BLOCK_COURSES,
  BLOCK_ROW,
  SHEET,
  SURF,
  SURFACE_DRIFT,
  SURFACE_UNIFORMS,
  blockUv,
  boxUv,
  installMetal,
  installSurface,
  isMetal,
  namedSurf,
  paintSheets,
  resetSurfaceTier,
  surfaceOf,
  surfaceTexture,
  surfaceTier,
} from "./surface";
import { QUALITY_LEVELS, QualityGovernor } from "../quality";
import { TEAM } from "../teamColors";
import { Sculpt, sculptMaterial } from "../scene/views/towerCraft";
import { unitBakedToon } from "../characters3d";

const pin = (q: "high" | "medium" | "low"): QualityGovernor => new QualityGovernor(q);
const shader = (): { vertexShader: string; fragmentShader: string; uniforms: Record<string, { value: unknown }> } => ({
  vertexShader: THREE.ShaderLib.toon.vertexShader,
  fragmentShader: THREE.ShaderLib.toon.fragmentShader,
  uniforms: {},
});

beforeEach(() => resetSurfaceTier());
afterEach(() => {
  resetSurfaceTier();
  pin("high");
  vi.restoreAllMocks();
});

describe("the painted sheets", () => {
  const px = paintSheets();
  const sheets = px.length / (SHEET * SHEET * 4);
  const mean = (l: number, ch: number): number => {
    let sum = 0;
    for (let i = 0; i < SHEET * SHEET; i++) sum += px[(l * SHEET * SHEET + i) * 4 + ch];
    return sum / (SHEET * SHEET);
  };

  it("are the same on every device, and small", () => {
    const again = paintSheets();
    expect(px.every((v, i) => v === again[i])).toBe(true);
    expect(px.length).toBeLessThanOrEqual(1024 * 1024);
  });

  it("average to plain, so a surface that gets small keeps its colour and lies flat: nothing can shimmer", () => {
    for (let l = 0; l < sheets; l++) {
      expect(Math.abs(mean(l, 0) - 128), `sheet ${l} leans sideways`).toBeLessThan(2.5);
      expect(Math.abs(mean(l, 1) - 128), `sheet ${l} leans up`).toBeLessThan(2.5);
      expect(Math.abs(mean(l, 2) - 127.5), `sheet ${l} changes the colour`).toBeLessThan(9);
    }
  });

  it("tile: the step over each border is no harder than the steps inside", () => {
    const at = (l: number, x: number, y: number): number => px[(l * SHEET * SHEET + y * SHEET + x) * 4 + 2];
    for (let l = 0; l < sheets; l++) {
      let inside = 0;
      let across = 0;
      for (let y = 0; y < SHEET; y++) {
        for (let x = 0; x + 1 < SHEET; x++) inside = Math.max(inside, Math.abs(at(l, x, y) - at(l, x + 1, y)));
        across = Math.max(across, Math.abs(at(l, 0, y) - at(l, SHEET - 1, y)));
      }
      expect(across, `sheet ${l}`).toBeLessThanOrEqual(inside);
    }
  });

  it("are one shared texture with mip maps, never thrown away with a battle", () => {
    const tex = surfaceTexture();
    expect(surfaceTexture()).toBe(tex);
    expect(tex.userData.shared).toBe(true);
    expect(tex.generateMipmaps).toBe(true);
    expect(tex.minFilter).toBe(THREE.LinearMipmapLinearFilter);
  });
});

describe("who gets it", () => {
  it("the top two levels in full, L2 a lighter version, L3 and L4 nothing at all", () => {
    expect(QUALITY_LEVELS.map((l) => l.surfaces)).toEqual([2, 2, 1, 0, 0]);
  });

  it("the lowest levels compile the old shader to the letter and never paint a sheet", () => {
    SURFACE_UNIFORMS.uSurfTex.value = null;
    pin("low");
    const a = shader();
    const b = shader();
    installSurface(b);
    installMetal(b);
    expect(b).toEqual(a);
    expect(SURFACE_UNIFORMS.uSurfTex.value).toBeNull();
  });

  it("a step down in a fight switches it off by a uniform: same shaders, nothing to build", () => {
    pin("high");
    const mat = sculptMaterial();
    const unit = unitBakedToon();
    const keys = [mat.customProgramCacheKey(), unit.customProgramCacheKey()];
    pin("low");
    syncRim(QUALITY_LEVELS[4]);
    expect(SURFACE_UNIFORMS.uSurfOn.value).toBe(0);
    expect([mat.customProgramCacheKey(), unit.customProgramCacheKey()]).toEqual(keys);
    expect(surfaceTier()).toBe(2);
    syncRim(QUALITY_LEVELS[0]);
    expect(SURFACE_UNIFORMS.uSurfOn.value).toBe(1);
  });

  it("the medium level keeps the castles' stones and tiles in a shorter shader, and leaves the scenery plain", () => {
    pin("medium");
    const plain = shader();
    installSurface(plain);
    expect(plain).toEqual(shader());
    const lite = shader();
    installSurface(lite, { surf: "vKeep.y", uv: "vMapUv", damage: "0.5" });
    resetSurfaceTier();
    pin("high");
    const full = shader();
    installSurface(full, { surf: "vKeep.y", uv: "vMapUv", damage: "0.5" });
    expect(lite.fragmentShader.length).toBeLessThan(full.fragmentShader.length);
    expect(lite.fragmentShader).toContain("uSurfTex");
    expect(lite.fragmentShader).not.toContain("normal = normalize(normal + bend)");
  });
});

describe("the light on it", () => {
  it("stays under the bloom line: the sky and the glint come before the roll-off", () => {
    pin("high");
    const sh = shader();
    installSurface(sh);
    const glint = sh.fragmentShader.indexOf("surfShine * spot");
    const clamp = sh.fragmentShader.indexOf(`exp(-(_l`);
    expect(glint).toBeGreaterThan(0);
    expect(clamp).toBeGreaterThan(glint);
    expect(LIT_MAX).toBeLessThan(0.92);
  });

  it("drifts far slower than a flicker, and stands still with reduced motion", () => {
    // The fastest thing in it is one sine of the clock: a cycle in over 20 seconds.
    expect((Math.PI * 2) / SURFACE_DRIFT).toBeGreaterThan(2);
    const now = vi.spyOn(performance, "now");
    now.mockReturnValue(1000);
    syncRim(QUALITY_LEVELS[0]);
    const t = SURFACE_UNIFORMS.uSurfT.value;
    now.mockReturnValue(2000);
    syncRim(QUALITY_LEVELS[0]);
    expect(SURFACE_UNIFORMS.uSurfT.value - t).toBeCloseTo(SURFACE_DRIFT, 5);
    vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener: () => {} }));
    now.mockReturnValue(9000);
    syncRim(QUALITY_LEVELS[0]);
    expect(SURFACE_UNIFORMS.uSurfT.value - t).toBeCloseTo(SURFACE_DRIFT, 5);
    vi.unstubAllGlobals();
  });
});

describe("what things are made of", () => {
  it("reads wood, brass and stone off a colour, and leaves leaves, snow, cloth and both teams alone", () => {
    for (const c of [0x8a5a2a, 0x6e4a28, 0x9a6a3a]) expect(surfaceOf(c)).toBe(SURF.wood);
    for (const c of [0xf2c14e, 0xd9a93f]) expect(surfaceOf(c)).toBe(SURF.gold);
    for (const c of [0xd2dae6, 0xf0e6d0, 0x8a8a90]) expect(surfaceOf(c)).toBe(SURF.worn);
    for (const c of [0x4f9a3c, 0xf4f8fc, 0x1f9c98, TEAM.default.player.main, TEAM.default.enemy.main]) expect(surfaceOf(c)).toBe(SURF.none);
  });

  it("never draws bricks on cloth or inside a dark opening: awnings, sails, tents, doorways and arches stay plain", () => {
    for (const c of [0x2a2018, 0x3a2414, 0x1c1430]) expect(surfaceOf(c), c.toString(16)).toBe(SURF.none); // what lies in shadow
    for (const name of ["far awning", "canopy stripe", "boat sail", "tent wall", "tent roof", "kite", "pennant", "bunting rope", "hay bale", "dune"]) expect(namedSurf(name), name).toBe(SURF.none);
    for (const name of ["rowing boat", "door frame", "sledge seat"]) expect(namedSurf(name), name).toBe(SURF.wood);
    for (const name of ["palace wall", "far tier", "gate pillar", "cabin"]) expect(namedSurf(name), name).toBeUndefined(); // its colour and shape say
  });

  it("only steel and brass shine on a troop: never skin, hair, bone, leather, cream cloth or a team colour", () => {
    for (const c of [0xa9b7cc, 0xc3ccd6, 0x4e4a66, 0xe2b23c, 0xd4a848]) expect(isMetal(c), c.toString(16)).toBe(true);
    for (const c of [0xee9c68, 0xebb592, 0x8c4f12, 0xffa21e, 0xead4bd, 0x6b4a32, 0xf2ead8, 0x9b938f, TEAM.default.player.main, TEAM.default.enemy.main, TEAM.default.player.dark, TEAM.default.enemy.dark]) {
      expect(isMetal(c), c.toString(16)).toBe(false);
    }
  });

  it("a stone box shows whole blocks on every face, a longer one a row of them", () => {
    const uvOf = (w: number, h: number, d: number): number[][] => {
      const g = new THREE.BoxGeometry(w, h, d).toNonIndexed();
      const uv = blockUv(g.getAttribute("uv"), w, h, d, 0);
      // Per face: how many blocks along, how many courses up.
      return Array.from({ length: 6 }, (_, f) => {
        const us = Array.from({ length: 6 }, (_v, i) => uv[(f * 6 + i) * 2]);
        const vs = Array.from({ length: 6 }, (_v, i) => uv[(f * 6 + i) * 2 + 1]);
        return [(Math.max(...us) - Math.min(...us)) * BLOCK_ROW, (Math.max(...vs) - Math.min(...vs)) * BLOCK_COURSES].map((v) => Math.round(v * 1e4) / 1e4);
      });
    };
    for (const face of uvOf(0.34, 0.3, 0.22)) expect(face).toEqual([1, 1]);
    const kerb = uvOf(0.5, 0.34, 6.6);
    expect(kerb[0]).toEqual([10, 1]);
    expect(kerb[4]).toEqual([1, 1]);
  });

  it("lays one size of board and stone on every piece, wherever it stands", () => {
    const span = (g: THREE.BufferGeometry): number => {
      const uv = boxUv(g.getAttribute("position"), SURF.wood);
      let lo = Infinity;
      let hi = -Infinity;
      for (let i = 0; i < uv.length; i += 2) {
        lo = Math.min(lo, uv[i]);
        hi = Math.max(hi, uv[i]);
      }
      return hi - lo;
    };
    const here = new THREE.PlaneGeometry(1, 2).toNonIndexed();
    const there = new THREE.PlaneGeometry(1, 2).toNonIndexed().rotateY(0.7).translate(8, 1, -3);
    expect(span(there)).toBeCloseTo(span(here), 4);
  });

  it("a sculpted house, a kerb and a tree each get their own, and a piece can say so itself", () => {
    const s = new Sculpt();
    const first: number[] = [];
    const add = (go: () => number): void => {
      const from = s.verts;
      go();
      first.push(from);
    };
    add(() => s.box(1.6, 1, 1.2, 0xf0e6d0)); // a house wall
    add(() => s.box(0.5, 0.36, 1.2, 0xd2dae6)); // a kerb stone
    add(() => s.box(1.3, 0.5, 0.6, 0x8a5a2a)); // a stall
    add(() => s.add(new THREE.IcosahedronGeometry(0.5, 1), 0x4f9a3c)); // leaves
    add(() => s.box(1.5, 0.02, 4, 0x8a6f48)); // a painted strip of road
    s.surf = SURF.brick;
    add(() => s.box(0.3, 0.6, 0.3, 0xf0e6d0)); // a chimney
    const a = s.mesh(sculptMaterial())!.geometry.getAttribute("aSurf");
    expect(first.map((i) => a.getZ(i))).toEqual([SURF.plaster, SURF.cut, SURF.wood, SURF.none, SURF.none, SURF.brick]);
  });
});
