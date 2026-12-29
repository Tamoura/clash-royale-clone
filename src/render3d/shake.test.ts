import { afterEach, describe, expect, it, vi } from "vitest";
import { setPrefs } from "../ui/prefs";
import * as THREE from "three";
import { MAX_TRAUMA, ShakeController } from "./shake";
import { applyShake, restingCamera } from "./scene/camera";
import { CAM_HOME } from "./scene/common";
import type { Battle3D } from "./scene3d";

describe("trauma-based camera shake", () => {
  it("adds trauma and reports a quadratic intensity", () => {
    const s = new ShakeController();
    expect(s.intensity).toBe(0);
    s.add(0.5);
    // intensity = trauma^2, so a half-trauma kick is a gentle 0.25 shake.
    expect(s.intensity).toBeCloseTo(0.25);
    expect(s.active).toBe(true);
  });

  it("stacks with diminishing returns and clamps at MAX_TRAUMA", () => {
    const s = new ShakeController();
    s.add(0.3);
    s.add(0.2); // the second kick lands at 85%
    expect(Math.sqrt(s.intensity)).toBeCloseTo(0.3 + 0.2 * 0.85);
    s.add(0.8);
    s.add(0.8); // would overshoot
    expect(Math.sqrt(s.intensity)).toBeCloseTo(MAX_TRAUMA);
    // The detailed floors shimmered in the old shake (0.85): a third less, and still a punch.
    expect(MAX_TRAUMA).toBeLessThanOrEqual(0.6);
    expect(MAX_TRAUMA).toBeGreaterThan(0.5);
  });

  it("decays to rest over time", () => {
    const s = new ShakeController();
    s.add(1);
    s.update(0.2, 1.5); // 0.3 of trauma drains
    expect(s.intensity).toBeCloseTo((MAX_TRAUMA - 0.3) ** 2, 4);
    s.update(1, 1.5); // fully drained (clamped)
    expect(s.intensity).toBe(0);
    expect(s.active).toBe(false);
  });

  it("a bigger kick shakes harder", () => {
    const small = new ShakeController();
    const big = new ShakeController();
    small.add(0.3);
    big.add(0.9);
    expect(big.intensity).toBeGreaterThan(small.intensity);
  });

  describe("under reduced motion", () => {
    afterEach(() => {
      setPrefs({ reduceMotion: "auto" });
    });

    it("scales every kick to nothing", () => {
      setPrefs({ reduceMotion: "on" });
      const s = new ShakeController();
      s.add(0.9);
      expect(s.intensity).toBe(0);
      expect(s.active).toBe(false);
    });

    it("lets trauma already in flight drain normally", () => {
      const s = new ShakeController();
      s.add(0.5);
      setPrefs({ reduceMotion: "on" });
      s.add(0.5); // ignored
      expect(s.intensity).toBeCloseTo(0.25);
      s.update(1, 1.5);
      expect(s.active).toBe(false);
    });
  });

  it("leaves the health numbers where they are: they are placed with the camera at rest", () => {
    const camera = new THREE.OrthographicCamera(-10, 10, 18, -18, -50, 120);
    camera.position.copy(CAM_HOME);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld(true);
    const b = { camera, shakeCtl: new ShakeController(), shakeTime: 0.4, showcase: false } as unknown as Battle3D;
    const plate = (cam: THREE.Camera): THREE.Vector3 => new THREE.Vector3(0, 3, 13.5).project(cam);
    const rest = plate(restingCamera(b));
    expect(restingCamera(b)).toBe(camera); // nothing shakes: the camera itself
    b.shakeCtl.add(0.5);
    let jumped = 0;
    for (let i = 0; i < 6; i++) {
      applyShake(b, 1 / 30);
      camera.updateMatrixWorld(true);
      jumped = Math.max(jumped, plate(camera).distanceTo(rest));
      expect(plate(restingCamera(b)).distanceTo(rest)).toBeLessThan(1e-9);
    }
    expect(jumped).toBeGreaterThan(1e-3); // the picture did shake
  });

  it("...and the battle does place them so, frame by frame: a King's number stands still through a Comet's shake", async () => {
    const ctx = new Proxy({}, { get: () => () => ({ addColorStop() {}, width: 0 }), set: () => true });
    vi.stubGlobal("document", { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) });
    try {
      const { Battle3D } = await import("./scene3d");
      const { buildTowerMesh } = await import("./scene/views/towers");
      const { createBattle } = await import("../game/battle");
      const king = createBattle().entities.find((e) => e.side === "player" && e.kind === "king-tower")!;
      const view = buildTowerMesh(king);
      view.root.position.set(0, 0, 13.5);
      view.root.updateMatrixWorld(true);
      const camera = new THREE.OrthographicCamera(-10, 10, 18, -18, -50, 120);
      camera.position.copy(CAM_HOME);
      camera.lookAt(0, 0, 0);
      camera.updateMatrixWorld(true);
      const at: { x: number; top: number }[] = [];
      const b = Object.assign(Object.create(Battle3D.prototype), {
        camera, shakeCtl: new ShakeController(), shakeTime: 0.4, showcase: false, hpNumbersOn: true, hpSpots: [], hpObstacles: [], underPlates: [], hpClockMs: 0,
        views: new Map([[king.id, view]]), renderer: { domElement: { clientWidth: 390, clientHeight: 720 } },
        hpLayer: { update: (spots: { x: number; top: number }[]) => void at.push({ x: spots[0].x, top: spots[0].top }), thin: () => undefined },
      }) as Battle3D;
      const place = (): void => (b as unknown as { placeHpNumbers(): void }).placeHpNumbers();
      place();
      b.shakeCtl.add(MAX_TRAUMA);
      for (let i = 0; i < 6; i++) {
        applyShake(b, 1 / 60);
        camera.updateMatrixWorld(true);
        place();
      }
      expect(b.shakeCtl.active).toBe(true);
      expect(at).toHaveLength(7);
      for (const p of at) {
        expect(p.x).toBeCloseTo(at[0].x, 6);
        expect(p.top).toBeCloseTo(at[0].top, 6);
      }
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
