import { afterEach, beforeEach, describe, expect, it } from "vitest";
import * as THREE from "three";
import { syncRim } from "./material";
import { METAL_ON, installMetal, isMetal, metalShaders, resetMetalShaders } from "./metal";
import { QUALITY_LEVELS, QualityGovernor } from "../quality";
import { TEAM } from "../teamColors";
import { unitBakedToon } from "../characters3d";

const pin = (q: "high" | "medium" | "low"): QualityGovernor => new QualityGovernor(q);
const shader = (): { vertexShader: string; fragmentShader: string; uniforms: Record<string, { value: unknown }> } => ({
  vertexShader: THREE.ShaderLib.toon.vertexShader,
  fragmentShader: THREE.ShaderLib.toon.fragmentShader,
  uniforms: {},
});

beforeEach(() => resetMetalShaders());
afterEach(() => {
  resetMetalShaders();
  pin("high");
});

describe("metal that shines (round 13)", () => {
  it("only steel and brass: never skin, hair, bone, leather, cream cloth or a team colour", () => {
    for (const c of [0xa9b7cc, 0xc3ccd6, 0x4e4a66, 0xe2b23c, 0xd4a848]) expect(isMetal(c), c.toString(16)).toBe(true);
    for (const c of [0xee9c68, 0xebb592, 0x8c4f12, 0xffa21e, 0xead4bd, 0x6b4a32, 0xf2ead8, 0x9b938f, TEAM.default.player.main, TEAM.default.enemy.main, TEAM.default.player.dark, TEAM.default.enemy.dark]) {
      expect(isMetal(c), c.toString(16)).toBe(false);
    }
  });

  it("the lowest two levels compile the old shader to the letter", () => {
    pin("low");
    const sh = shader();
    installMetal(sh);
    expect(sh).toEqual(shader());
  });

  it("a step down in a fight switches it off by a uniform: same shaders, nothing to build", () => {
    pin("high");
    const unit = unitBakedToon();
    const key = unit.customProgramCacheKey();
    pin("low");
    syncRim(QUALITY_LEVELS[4]);
    expect(METAL_ON.value).toBe(0);
    expect(unit.customProgramCacheKey()).toBe(key);
    expect(metalShaders()).toBe(true);
    syncRim(QUALITY_LEVELS[0]);
    expect(METAL_ON.value).toBe(1);
  });

  it("nothing in it moves by itself: the light slides only as the figure turns", () => {
    pin("high");
    const sh = shader();
    installMetal(sh);
    expect(sh.fragmentShader).toContain("reflect(");
    expect(Object.keys(sh.uniforms)).toEqual(["uMetalOn"]); // no clock, no texture
  });
});
