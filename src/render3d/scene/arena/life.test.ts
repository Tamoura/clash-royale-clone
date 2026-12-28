import * as THREE from "three";
import { describe, expect, it, vi } from "vitest";
import { ARENA_WIDTH, BRIDGE_XS } from "../../../game/arena";
import { ISLAMIC_LOOKS, LOOKS } from "../../arenaLooks";
import { CLOUD_DRIFT, CLOUD_DRIFT_CALM, CLOUD_SHADE, CLOUD_UNIFORM, driftClouds, groundLight } from "./fieldLight";
import { BUTTERFLY_COUNT, FLOCK_SIZE, FLOCK_SPAN, buildLife, startFlock, updateLife } from "./life";
import { LIGHTNING_SEC, lightningSwell } from "../sky";
import { makeCrowd, poseCrowd } from "./crowd";

/** World positions of every instance's root. */
const roots = (m: THREE.InstancedMesh): THREE.Vector3[] => {
  const out: THREE.Vector3[] = [];
  const mat = new THREE.Matrix4();
  for (let i = 0; i < m.count; i++) {
    m.getMatrixAt(i, mat);
    out.push(new THREE.Vector3().setFromMatrixPosition(mat));
  }
  return out;
};

describe("small life round the court (round 12)", () => {
  it("adds at most three draws and a few hundred triangles to any look", () => {
    for (const look of [...Object.values(LOOKS), ...Object.values(ISLAMIC_LOOKS)]) {
      const l = buildLife(look);
      let tris = 0;
      const all = [l.pennants, l.butterflies, l.birds].filter((m) => m !== null);
      expect(all.length).toBeLessThanOrEqual(3);
      for (const m of all) tris += ((m.geometry.index?.count ?? m.geometry.getAttribute("position").count) / 3) * m.count;
      expect(tris, look.id).toBeLessThan(700);
    }
  });

  it("keeps the butterflies off the lanes, low and at the sides, whatever the time", () => {
    const l = buildLife(LOOKS.meadow);
    for (let t = 0; t < 300; t += 1.7) {
      updateLife(l, t, 1 / 60, 1, true, false, 0);
      for (const p of roots(l.butterflies!)) {
        expect(p.y).toBeLessThan(1.4);
        expect(p.y).toBeGreaterThan(0.1);
        for (const bx of BRIDGE_XS) expect(Math.abs(p.x - (bx - ARENA_WIDTH / 2)), `t ${t}`).toBeGreaterThan(-0.01);
        expect(Math.abs(p.x)).toBeGreaterThan(5); // never over the middle of the court, where the fight is
      }
    }
    expect(l.butterflies!.count).toBe(BUTTERFLY_COUNT * 2);
  });

  it("sends a flock by, then clears it away", () => {
    const owner = {};
    const l = buildLife(LOOKS.meadow, owner);
    updateLife(l, 0, 1 / 60, 1, true, false, 0);
    expect(l.birds!.visible).toBe(false);
    startFlock(owner, 3.2);
    updateLife(l, 1, 1 / 60, 1, true, false, 0);
    expect(l.birds!.visible).toBe(true);
    expect(l.birds!.count).toBe(FLOCK_SIZE * 2);
    for (let i = 0; i < 600; i++) updateLife(l, 1 + i / 60, 1 / 60, 1, true, false, 0);
    expect(l.birds!.visible).toBe(false);
  });

  it("the flock keeps to the side edges: clear of both lanes, the bridges and the towers, small as a troop's head", () => {
    const owner = {};
    const l = buildLife(LOOKS.meadow, owner);
    const m = new THREE.Matrix4();
    const p = new THREE.Vector3();
    for (const seed of [1, 2.2, 3.4, 4.7, 9, 21.3]) {
      startFlock(owner, seed);
      for (let i = 0; i < 420; i++) {
        updateLife(l, seed + i / 60, 1 / 60, 1, true, false, 0);
        if (!l.birds!.visible) break;
        for (let k = 0; k < FLOCK_SIZE * 2; k++) {
          l.birds!.getMatrixAt(k, m);
          p.setFromMatrixPosition(m);
          // (Towers reach out to 7 tiles from the middle.)
          expect(Math.abs(p.x) - FLOCK_SPAN).toBeGreaterThan(7.4);
        }
      }
    }
    expect(FLOCK_SPAN).toBeLessThan(0.7);
  });

  it("sleeps at night, on the lowest level, and flies no flock with reduced motion", () => {
    const owner = {};
    const l = buildLife(LOOKS.meadow, owner);
    updateLife(l, 0, 1 / 60, 0, true, false, 0);
    expect(l.butterflies!.visible).toBe(false);
    updateLife(l, 0, 1 / 60, 1, false, false, 0);
    expect(l.butterflies!.visible).toBe(false);
    const still = l.wind.time.value;
    updateLife(l, 5, 1, 1, false, false, 0);
    expect(l.wind.time.value).toBe(still); // the pennants hang still
    startFlock(owner, 1);
    updateLife(l, 0, 1 / 60, 1, true, true, 0);
    expect(l.birds!.visible).toBe(false);
    // Reduced motion: the pennants stir at a quarter of the pace.
    const t0 = l.wind.time.value;
    updateLife(l, 0, 1, 1, true, true, 0);
    expect(l.wind.time.value - t0).toBeCloseTo(0.25);
  });

  it("poses everything without allocating", () => {
    const owner = {};
    const l = buildLife(LOOKS.royal, owner);
    startFlock(owner, 2);
    const spies = [vi.spyOn(THREE.Matrix4.prototype, "clone"), vi.spyOn(THREE.Vector3.prototype, "clone"), vi.spyOn(THREE.Quaternion.prototype, "clone")];
    const arrays = [l.butterflies!.instanceMatrix.array, l.birds!.instanceMatrix.array];
    for (let i = 0; i < 300; i++) updateLife(l, i / 60, 1 / 60, 1, true, false, 0);
    for (const s of spies) expect(s).not.toHaveBeenCalled();
    expect([l.butterflies!.instanceMatrix.array, l.birds!.instanceMatrix.array]).toEqual(arrays);
    vi.restoreAllMocks();
  });
});

describe("cloud shadows and the ground's light (round 12)", () => {
  it("drift slowly, slower with reduced motion, and are gone at the lowest level", () => {
    driftClouds(10, true, false);
    expect(CLOUD_UNIFORM.value.x).toBe(CLOUD_SHADE);
    expect(CLOUD_UNIFORM.value.y).toBeCloseTo(10 * CLOUD_DRIFT[0]);
    driftClouds(10, true, true);
    expect(CLOUD_UNIFORM.value.y).toBeCloseTo(10 * CLOUD_DRIFT[0] * CLOUD_DRIFT_CALM);
    driftClouds(10, false, false);
    expect(CLOUD_UNIFORM.value.x).toBe(0);
    driftClouds(0, true, false);
  });

  it("never take more than a third or so of the sun, and pass slower than a troop walks", () => {
    expect(CLOUD_SHADE).toBeLessThanOrEqual(0.35);
    expect(Math.hypot(...CLOUD_DRIFT)).toBeLessThan(0.6);
  });

  it("patches three's toon shader where it expects to (a three update that moves the shadow call fails here)", () => {
    const mat = groundLight(new THREE.MeshToonMaterial(), 0.2);
    const shader = { uniforms: {} as Record<string, unknown>, vertexShader: THREE.ShaderLib.toon.vertexShader, fragmentShader: THREE.ShaderLib.toon.fragmentShader };
    mat.onBeforeCompile(shader as unknown as Parameters<typeof mat.onBeforeCompile>[0], null as unknown as THREE.WebGLRenderer);
    expect(shader.vertexShader).toContain("vGround = (modelMatrix");
    expect(shader.fragmentShader).toMatch(/gSun = \( directLight\.visible && receiveShadow \) \? getShadow\( directionalShadowMap/);
    expect(shader.fragmentShader).toContain("cloudAt(vGround)");
    expect(shader.fragmentShader).toContain("float gm = gNoise");
    expect(shader.uniforms.uCloud).toBe(CLOUD_UNIFORM); // one shared uniform, so the river's clouds are the ground's
    expect(mat.customProgramCacheKey()).not.toBe(groundLight(new THREE.MeshToonMaterial()).customProgramCacheKey());
  });
});

describe("the overtime lightning (round 12)", () => {
  it("is one soft swell of light, never a flicker over the board", () => {
    const at: number[] = [];
    for (let left = LIGHTNING_SEC; left >= 0; left -= LIGHTNING_SEC / 200) at.push(lightningSwell(left));
    const peaks = at.filter((v, i) => i > 0 && i < at.length - 1 && v > at[i - 1] && v >= at[i + 1]);
    expect(peaks).toHaveLength(1); // it flashed about six times a second before
    expect(Math.max(...at)).toBeLessThanOrEqual(1);
    expect(lightningSwell(0)).toBe(0);
  });
});

describe("the stands react to big moments (round 12)", () => {
  const seats = [
    { x: 0, z: 0, y: 1, face: 0, side: "player" as const },
    { x: 1, z: 0, y: 1, face: 0, side: "enemy" as const },
  ];
  const peak = (fans: "player" | "enemy" | null, i: number): number => {
    const crowd = makeCrowd(seats.map((s) => ({ ...s })))!;
    let top = 0;
    for (let t = 0; t < 3; t += 1 / 60) {
      poseCrowd(crowd, t, 1, 0, 0, Infinity, fans);
      top = Math.max(top, roots(crowd.bodies)[i].y - 1);
    }
    return top;
  };

  it("the winners' fans jump high at their crown, the others clap along low", () => {
    expect(peak("player", 0)).toBeGreaterThan(peak("player", 1) * 2);
    expect(peak("enemy", 1)).toBeGreaterThan(peak("enemy", 0) * 2);
    expect(peak("player", 1)).toBeGreaterThan(0); // kind: nobody sulks
  });

  it("everyone rises together at a big spell", () => {
    const crowd = makeCrowd(seats.map((s) => ({ ...s })))!;
    poseCrowd(crowd, 1, 0, 0, 0, Infinity, null, 1);
    for (const p of roots(crowd.bodies)) expect(p.y).toBeGreaterThan(1.01);
  });
});
