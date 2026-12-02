import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { SEE_SLOTS, clearSee, installSee, makeSeeUniforms, materialSee, seeBayer } from "./seeThroughShader";
import { castMaterial } from "./cast/bake";
import { keepMaterial } from "./scene/views/towerCraft";

beforeEach(() => {
  // Node test env: a no-op 2D canvas for the tile, crack and zellige textures.
  const ctx = new Proxy({}, { get: () => () => ({ addColorStop() {}, width: 0 }), set: () => true });
  vi.stubGlobal("document", {
    createElement: () => ({ width: 0, height: 0, getContext: () => ctx }),
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

it("a material's windows start shut, one slot per troop it can show", () => {
  const u = makeSeeUniforms();
  expect(u.uSeeN.value).toBe(0);
  expect(u.uSeeA.value).toHaveLength(SEE_SLOTS);
  expect(u.uSeeB.value).toHaveLength(SEE_SLOTS);
  expect(new Set(u.uSeeA.value).size).toBe(SEE_SLOTS); // no shared vectors
  u.uSeeN.value = 3;
  clearSee(u);
  expect(u.uSeeN.value).toBe(0);
  expect(materialSee(new THREE.MeshBasicMaterial())).toBeNull();
});

describe("the window in the shaders", () => {
  const toon = (): { uniforms: Record<string, { value: unknown }>; vertexShader: string; fragmentShader: string } => ({
    uniforms: {},
    vertexShader: THREE.ShaderLib.toon.vertexShader,
    fragmentShader: THREE.ShaderLib.toon.fragmentShader,
  });

  it("installSee adds the uniforms, the varying after the last vertex chunk and the drop at the start of the fragment", () => {
    const sh = toon();
    const u = makeSeeUniforms();
    installSee(sh, u);
    expect(sh.uniforms.uSeeN).toBe(u.uSeeN);
    expect(sh.uniforms.uSeeA).toBe(u.uSeeA);
    expect(sh.uniforms.uSeeHalf).toBeDefined();
    expect(sh.vertexShader.indexOf("vSeeP = vec3(")).toBeGreaterThan(sh.vertexShader.indexOf("#include <fog_vertex>"));
    const drop = sh.fragmentShader.indexOf("if (seeCut() > seeBayer(gl_FragCoord.xy)) discard;");
    expect(drop).toBeGreaterThan(sh.fragmentShader.indexOf("#include <clipping_planes_fragment>"));
    expect(drop).toBeLessThan(sh.fragmentShader.indexOf("#include <map_fragment>"));
    // Nothing to show: the shader leaves at once.
    expect(sh.fragmentShader).toContain("if (uSeeN == 0) return 0.0;");
  });

  it("the keep and a tower crew's cast material each carry their own windows, shut by default", () => {
    const keep = keepMaterial(new THREE.Texture(), 0x3366ff);
    const sh = toon();
    keep.material.onBeforeCompile(sh as never, undefined as never);
    expect(sh.uniforms.uSeeN).toBe(keep.see.uSeeN);
    expect(keep.see.uSeeN.value).toBe(0);
    expect(sh.fragmentShader).toContain("seeCut()");
    // The shadow it casts never changes.
    const dsh = { uniforms: {}, vertexShader: THREE.ShaderLib.depth.vertexShader, fragmentShader: THREE.ShaderLib.depth.fragmentShader };
    keep.depth.onBeforeCompile(dsh as never, undefined as never);
    expect(dsh.fragmentShader).not.toContain("seeCut");

    const a = castMaterial(new THREE.Texture(), "player", { see: true });
    const b = castMaterial(new THREE.Texture(), "enemy", { see: true });
    expect(materialSee(a)).not.toBeNull();
    expect(materialSee(a)).not.toBe(materialSee(b));
    expect(materialSee(a)!.uSeeN.value).toBe(0);
    const csh = toon();
    a.onBeforeCompile(csh as never, undefined as never);
    expect(csh.uniforms.uSeeN).toBe(materialSee(a)!.uSeeN);
    expect(csh.fragmentShader).toContain("discard;");
  });

  it("a field troop's cast material has no window and no discard (tile GPUs keep their early depth test)", () => {
    const field = castMaterial(new THREE.Texture(), "player");
    expect(materialSee(field)).toBeNull();
    const sh = toon();
    field.onBeforeCompile(sh as never, undefined as never);
    expect(sh.fragmentShader).not.toContain("seeCut");
    expect(sh.fragmentShader).not.toContain("discard");
    expect(sh.uniforms.uSeeN).toBeUndefined();
    // The two compile to different programs, so a crew's never serves a troop.
    const crew = castMaterial(new THREE.Texture(), "player", { see: true });
    expect(field.customProgramCacheKey()).not.toBe(crew.customProgramCacheKey());
    expect(castMaterial(new THREE.Texture(), "enemy").customProgramCacheKey()).toBe(field.customProgramCacheKey());
  });

  it("the ordered dither spreads 16 thresholds evenly over each 4 x 4 block", () => {
    const seen = new Set<number>();
    let sum = 0;
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        const t = seeBayer(x + 8, y + 12);
        expect(t).toBeGreaterThan(0);
        expect(t).toBeLessThan(1);
        seen.add(Math.round(t * 32));
        sum += t;
      }
    }
    expect(seen.size).toBe(16);
    expect(sum / 16).toBeCloseTo(0.5, 5);
    // Neighbours differ a lot (a fine weave, not bands).
    expect(Math.abs(seeBayer(0, 0) - seeBayer(1, 0))).toBeGreaterThanOrEqual(0.25);
  });
});

