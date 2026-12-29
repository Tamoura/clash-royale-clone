import { afterEach, beforeEach, describe, expect, it } from "vitest";
import * as THREE from "three";
import { syncRim } from "./material";
import { METAL_ON, installMetal, isMetal, metalShaders, resetMetalShaders } from "./metal";
import { QUALITY_LEVELS, QualityGovernor } from "../quality";
import { TEAM } from "../teamColors";
import { unitBakedToon } from "../characters3d";
import { Battle3D } from "../scene3d";
import { HitStopController } from "../hitstop";
import { ShakeController } from "../shake";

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

  /** What every battle start does, a rematch too (main.ts): the field is cleared. The scene without a GPU. */
  const battleStarts = (): void =>
    (Object.assign(Object.create(Battle3D.prototype), {
      scene: new THREE.Scene(), camera: new THREE.OrthographicCamera(), views: new Map(), projViews: new Map(), effects: [], dying: [], rubble: [], ghost: null,
      hitStop: new HitStopController(), shakeCtl: new ShakeController(), fx: { reset: () => undefined }, zone: { reset: () => undefined }, hpLayer: { clear: () => undefined },
    }) as Battle3D).reset();

  it("Auto's one try a level up, in the middle of a fight, builds nothing either: the shine waits for the next battle", () => {
    const gov = new QualityGovernor("auto", "auto");
    gov.configure({ level: 3, helped: true, reprobe: true, source: "guess" });
    const unit = unitBakedToon();
    battleStarts();
    const key = unit.customProgramCacheKey();
    for (let i = 0; i < 600 && gov.index === 3; i++) gov.sample(1 / 60);
    expect(gov.index).toBe(2);
    expect(QUALITY_LEVELS[2].metal).toBe(true); // this level shines...
    expect(unit.customProgramCacheKey()).toBe(key); // ...and the next troop put down still finds its shader built
    const sh = shader();
    installMetal(sh);
    expect(sh).toEqual(shader());
    battleStarts();
    expect(metalShaders()).toBe(true);
    expect(unit.customProgramCacheKey()).not.toBe(key);
  });

  it("so does a level chosen in Settings; and a battle on a lower level later keeps the shaders of the first", () => {
    const gov = new QualityGovernor("auto", "low");
    battleStarts();
    expect(metalShaders()).toBe(false);
    gov.setPref("high"); // the menu, in the middle of the fight
    expect(metalShaders()).toBe(false);
    battleStarts();
    expect(metalShaders()).toBe(true);
    gov.setPref("low");
    battleStarts();
    expect(metalShaders()).toBe(true);
  });

  it("nothing in it moves by itself: the light slides only as the figure turns", () => {
    pin("high");
    const sh = shader();
    installMetal(sh);
    expect(sh.fragmentShader).toContain("reflect(");
    expect(Object.keys(sh.uniforms)).toEqual(["uMetalOn"]); // no clock, no texture
  });
});
