import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import type { Side } from "../../../game/arena";
import type { Entity } from "../../../game/battle";
import { LOOK_TEAM_BLUE, TEAM, setTeamLook, teamColor } from "../../teamColors";
import { deltaE2000 } from "../../colorCheck.testkit";
import { CAM_HOME, HP_COLOR, cameraZForView, setViewSide, toWorld, type EntityView } from "../common";
import { ARABIC } from "../../theme";
import {
  PLATE_HALF,
  RUIN_SCORCH_ALPHA,
  TOWER_SCALE,
  buildTowerMesh,
  crewKindOf,
  kingSlumpTilt,
  repaintTowers,
  roofColor,
  setTowerCrewProvider,
  towerKeepUniforms,
  towerPlateInfo,
  towerPlateKindOf,
  towerBarBoxes,
  towerHpSpots,
  towerTeamColors,
  segmentTicks,
  SEGMENT_BAR_H,
  SHIELD_REACH,
  type TowerCrewProvider,
} from "./towers";
import { segmentStops } from "../../towerHp";
import { barKeepOuts, headBoxes } from "./barKeepOut";
import { hpBarWidth } from "./animate";
import { setHpFill } from "./troops";
import type { KeepOut } from "../fx/glyphs";

const P = new THREE.Vector3();
import { PLATE_CLEAR_PX, screenUp, UP_Y } from "./towerStyles";
import towersSource from "./towers.ts?raw";

function tower(side: Side, kind: Entity["kind"] = "princess-tower", troop?: Entity["towerTroop"]): Entity {
  return {
    id: side === "player" ? 1 : 2,
    side,
    kind,
    hp: 1400,
    maxHp: 1400,
    x: 3.5,
    y: side === "player" ? 25.5 : 6.5,
    active: kind !== "king-tower",
    towerTroop: troop,
  } as Entity;
}

/** The team colours actually built into a tower: the keep's team uniform and the HP fill. */
function built(side: Side): { cloth: number; hp: number } {
  const v = buildTowerMesh(tower(side));
  const hp = (v.hpFill.material as THREE.MeshBasicMaterial).color.getHex();
  return { cloth: towerKeepUniforms(v)!.uTeam.value.getHex(), hp };
}

beforeEach(() => {
  // Node test env: a no-op 2D canvas for the stone, tile, crack, pill and badge textures.
  const ctx = new Proxy({}, { get: () => () => ({ addColorStop() {}, width: 0 }), set: () => true });
  vi.stubGlobal("document", {
    createElement: () => ({ width: 0, height: 0, getContext: () => ctx }),
  });
});

afterEach(() => {
  setViewSide("player");
  setTowerCrewProvider(null);
  vi.unstubAllGlobals();
});

describe("tower team colours follow the viewer (online guest)", () => {
  it("the default (host) view keeps the sim sides' colours", () => {
    expect(towerTeamColors("player")).toEqual({ team: "player", cloth: roofColor("player", "default"), hp: HP_COLOR.player });
    expect(towerTeamColors("enemy")).toEqual({ team: "enemy", cloth: roofColor("enemy", "default"), hp: HP_COLOR.enemy });
    expect(built("player")).toEqual({ cloth: roofColor("player", "default"), hp: HP_COLOR.player });
    expect(built("enemy")).toEqual({ cloth: roofColor("enemy", "default"), hp: HP_COLOR.enemy });
  });

  it("the guest's own towers (sim 'enemy') wear the player team, the host's the enemy team", () => {
    setViewSide("enemy");
    expect(towerTeamColors("enemy")).toEqual({ team: "player", cloth: roofColor("player", "default"), hp: HP_COLOR.player });
    expect(towerTeamColors("player")).toEqual({ team: "enemy", cloth: roofColor("enemy", "default"), hp: HP_COLOR.enemy });
    expect(built("enemy")).toEqual({ cloth: roofColor("player", "default"), hp: HP_COLOR.player });
    expect(built("player")).toEqual({ cloth: roofColor("enemy", "default"), hp: HP_COLOR.enemy });
  });

  it("a king tower follows the same rule", () => {
    setViewSide("enemy");
    const v = buildTowerMesh(tower("enemy", "king-tower"));
    expect((v.hpFill.material as THREE.MeshBasicMaterial).color.getHex()).toBe(HP_COLOR.player);
    expect(towerKeepUniforms(v)!.uTeam.value.getHex()).toBe(roofColor("player", "default"));
  });

  it("roofs and HP bars honour the colour-blind palette, by team", () => {
    expect(towerTeamColors("player", "cb")).toMatchObject({ cloth: roofColor("player", "cb"), hp: TEAM.cb.player.main });
    expect(towerTeamColors("enemy", "cb")).toMatchObject({ cloth: roofColor("enemy", "cb"), hp: TEAM.cb.enemy.main });
    setViewSide("enemy");
    expect(towerTeamColors("enemy", "cb").cloth).toBe(roofColor("player", "cb"));
    expect(towerTeamColors("player", "cb").cloth).toBe(roofColor("enemy", "cb"));
  });

  it("repaints standing towers live when the palette changes", () => {
    const scene = new THREE.Scene();
    const enemy = buildTowerMesh(tower("enemy"));
    const mine = buildTowerMesh(tower("player", "king-tower"));
    scene.add(enemy.root, mine.root);
    repaintTowers("cb");
    expect(towerKeepUniforms(enemy)!.uTeam.value.getHex()).toBe(roofColor("enemy", "cb"));
    expect(towerKeepUniforms(mine)!.uTeam.value.getHex()).toBe(roofColor("player", "cb"));
    expect((enemy.hpFill.material as THREE.MeshBasicMaterial).color.getHex()).toBe(TEAM.cb.enemy.main);
    repaintTowers("default");
    expect(towerKeepUniforms(enemy)!.uTeam.value.getHex()).toBe(roofColor("enemy", "default"));
  });

  it("every team cue in towers.ts goes through towerTeamColors or the viewer team (no raw sim-side colour)", () => {
    expect(towersSource).not.toMatch(/SIDE_COLOR\[/);
    expect(towersSource).not.toMatch(/HP_COLOR\[/);
    // The baked hand-built crew is cached per viewer team, not per sim side.
    expect(towersSource).toMatch(/bakeRig\(rig, `[^`]*\$\{team\}/);
  });

  it("blue before blue: a castle wears its team's hue in a deeper shade than its troops, in every look and palette (round 14)", () => {
    const hsl = { h: 0, s: 0, l: 0 };
    const lum = (hex: number): number => {
      const c = new THREE.Color(hex);
      return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
    };
    const hue = (hex: number): number => new THREE.Color(hex).getHSL(hsl, THREE.SRGBColorSpace).h * 360;
    try {
      for (const look of [null, ...Object.keys(LOOK_TEAM_BLUE)]) {
        setTeamLook(look);
        for (const palette of ["default", "cb"] as const) {
          for (const side of ["player", "enemy"] as const) {
            const troop = teamColor(side, "main", palette);
            const roof = roofColor(side, palette);
            const at = `${look} ${palette} ${side}`;
            expect(Math.abs(((hue(roof) - hue(troop) + 540) % 360) - 180), at).toBeLessThan(6);
            expect(lum(roof), at).toBeLessThan(lum(troop) * 0.6);
            expect(deltaE2000(roof, troop), at).toBeGreaterThan(8);
          }
          // Whose castle it is reads as plainly as before.
          expect(deltaE2000(roofColor("player", palette), roofColor("enemy", palette)), `${look} ${palette}`).toBeGreaterThan(35);
        }
      }
    } finally {
      setTeamLook(null);
    }
  });
});

describe("a fallen tower leaves no black pit", () => {
  it("lays a soft scorch at most 0.6 opaque and its dust is the arena's own (airDust, fx.test.ts), never a black cloud", () => {
    expect(RUIN_SCORCH_ALPHA).toBeLessThanOrEqual(0.6);
    expect(towersSource).toMatch(/dustSkirt\(v, w\.x, w\.z/);
    expect(towersSource).not.toContain("smoke-column");
  });
});

describe("the keep is one draw", () => {
  it("a princess tower is one keep mesh; a king adds only his cannon", () => {
    const meshes = (v: ReturnType<typeof buildTowerMesh>): THREE.Mesh[] => {
      const out: THREE.Mesh[] = [];
      v.root.traverse((o) => {
        if (!(o as THREE.Mesh).isMesh) return;
        for (let p: THREE.Object3D | null = o; p && p !== v.root; p = p.parent) {
          if (p.name === "defenderMount" || p === v.hpGroup) return;
        }
        out.push(o as THREE.Mesh);
      });
      return out;
    };
    expect(meshes(buildTowerMesh(tower("player"))).map((m) => m.name)).toEqual(["princess-keep"]);
    expect(meshes(buildTowerMesh(tower("enemy", "king-tower"))).map((m) => m.name).sort()).toEqual(["cannon", "king-keep"]);
  });
});

describe("tower HP plates", () => {
  /** A camera like the battle's, for the current viewpoint. */
  function battleCamera(): THREE.OrthographicCamera {
    const cam = new THREE.OrthographicCamera(-10, 10, 18, -18, -50, 120);
    cam.position.set(CAM_HOME.x, CAM_HOME.y, cameraZForView());
    cam.lookAt(0, 0, 0);
    cam.updateMatrixWorld(true);
    return cam;
  }

  /** A tower built and stood where the sim has it. */
  function placed(side: Side, kind: Entity["kind"] = "princess-tower"): ReturnType<typeof buildTowerMesh> {
    const e = tower(side, kind);
    const v = buildTowerMesh(e);
    const w = toWorld(e.x, e.y);
    v.root.position.set(w.x, 0, w.z);
    v.root.updateMatrixWorld(true);
    return v;
  }

  // Behaviour change: the number used to be a sprite painted into the board
  // (and shrank with it); it is now a plate over the canvas (towerHp.ts), so
  // the tower builds no number sprite at all.
  it("the board paints no number: the only sprite over a tower is the sleeping king's bubble", () => {
    const sprites = (v: ReturnType<typeof buildTowerMesh>): THREE.Object3D[] =>
      v.root.children.filter((o) => (o as THREE.Sprite).isSprite);
    expect(sprites(buildTowerMesh(tower("player")))).toHaveLength(0);
    const king = buildTowerMesh(tower("enemy", "king-tower"));
    expect(sprites(king)).toEqual([king.zzz]);
  });

  for (const view of ["player", "enemy"] as const) {
    it(`kings and your own side towers carry a number, the far side towers a segmented bar (${view} view)`, () => {
      setViewSide(view);
      for (const side of ["player", "enemy"] as const) {
        const far = side !== view;
        expect(towerPlateKindOf(buildTowerMesh(tower(side, "king-tower")))).toBe("number");
        const v = buildTowerMesh(tower(side));
        expect(towerPlateKindOf(v)).toBe(far ? "segments" : "number");
        const ticks = v.hpGroup.getObjectByName("segmentTicks") as THREE.Mesh | undefined;
        expect(ticks !== undefined).toBe(far);
        // The far side towers' bar is the thicker one.
        expect(v.hpGroup.userData.barH).toBe(far ? SEGMENT_BAR_H : 0.36);
      }
    });

    it(`the number's spot is the bar's top, its ends the shield and the bar's tip (${view} view)`, () => {
      setViewSide(view);
      const cam = battleCamera();
      const views = [placed("player", "king-tower"), placed("enemy", "king-tower"), placed("player"), placed("enemy")];
      const spots = towerHpSpots(views, cam, 390, 720);
      // Both kings and the near side tower; the far side tower shows its segments instead.
      const near = view === "player" ? 1 : 2;
      expect(spots.map((s) => s.id).sort()).toEqual([1, 2, near].sort());
      for (const s of spots) {
        expect(s.top).toBeLessThan(s.mid); // screen y runs down: the top edge is above the middle
        expect(s.left).toBeLessThan(s.x);
        expect(s.right).toBeGreaterThan(s.x);
        // The level shield rides the left end, for either viewpoint.
        expect(s.x - s.left).toBeGreaterThan(s.right - s.x);
        expect(s.value).toBe(1400);
      }
    });
  }

  it("every standing tower's bar has a box on screen, the far side towers' segmented bars too", () => {
    setViewSide("player");
    const cam = battleCamera();
    const views = [placed("player", "king-tower"), placed("enemy", "king-tower"), placed("player"), placed("enemy")];
    const boxes = towerBarBoxes(views, cam, 390, 720);
    expect(boxes).toHaveLength(4);
    const spots = towerHpSpots(views, cam, 390, 720);
    for (const b of boxes) {
      expect(b.x1).toBeGreaterThan(b.x0);
      expect(b.y1).toBeGreaterThan(b.y0);
    }
    // A numbered bar's box holds its spot (centre line, shield end, top edge).
    for (const s of spots) {
      const b = boxes.find((bb) => bb.x0 <= s.x && s.x <= bb.x1 && bb.y0 <= s.mid && s.mid <= bb.y1);
      expect(b).toBeDefined();
      expect(b!.x0).toBeCloseTo(s.left, 0);
      expect(b!.x1).toBeCloseTo(s.right, 0);
      expect(b!.y0).toBeLessThanOrEqual(s.top + 0.5);
    }
    // The far side tower (the one with no number) is in the list, near the top of the screen.
    const far = boxes.filter((b) => !spots.some((s) => b.x0 <= s.x && s.x <= b.x1 && b.y0 <= s.mid && s.mid <= b.y1));
    expect(far).toHaveLength(1);
    expect(far[0].y0).toBeLessThan(360);
    // A fallen tower has no bar.
    const gone = buildTowerMesh({ ...tower("enemy"), hp: 0 });
    gone.root.updateMatrixWorld(true);
    expect(towerBarBoxes([gone], cam, 390, 720)).toHaveLength(0);
  });

  it("a tower at 0 shows no number: it is falling", () => {
    const cam = battleCamera();
    const e = { ...tower("player", "king-tower"), hp: 0 };
    const v = buildTowerMesh(e);
    v.root.updateMatrixWorld(true);
    expect(towerHpSpots([v], cam, 390, 720)).toHaveLength(0);
    const alive = buildTowerMesh({ ...e, hp: 0.4 }); // a sliver still reads 1
    alive.root.updateMatrixWorld(true);
    expect(towerHpSpots([alive], cam, 390, 720).map((s) => s.value)).toEqual([1]);
  });

  it("a tower's fill keeps its left end as it drains (the bar's built width, not a guess)", () => {
    for (const kind of ["king-tower", "princess-tower"] as const) {
      const v = buildTowerMesh(tower("enemy", kind));
      const w = hpBarWidth(v, { kind });
      expect(w).toBe(v.hpGroup.userData.barW);
      const fillW = w - 0.06;
      for (const f of [1, 0.6, 0.2]) {
        setHpFill(v, f, w);
        const leftEnd = v.hpFill.position.x - (v.hpFill.scale.x * fillW) / 2;
        expect(leftEnd).toBeCloseTo(-fillW / 2, 6);
      }
    }
  });

  it("damage numbers keep off every bar, a tower's shield and its number's plate", () => {
    const cam = battleCamera();
    const king = placed("enemy", "king-tower");
    const out: KeepOut[] = [];
    const plate = { x0: 160, x1: 224, y0: 60, y1: 84 };
    const bounds = barKeepOuts([king], [plate], cam, 390, 720, out);
    expect(out).toHaveLength(2);
    const [bar, plateBox] = out;
    // The bar's own box reaches past its left end by the shield.
    P.setFromMatrixPosition(king.hpGroup.matrixWorld).applyMatrix4(cam.matrixWorldInverse);
    const k = TOWER_SCALE;
    expect(bar.x1 - P.x).toBeCloseTo((2.8 / 2) * k, 5);
    expect(P.x - bar.x0).toBeCloseTo((2.8 / 2 + SHIELD_REACH) * k, 5);
    // The plate, from canvas px into view units: the canvas spans the frustum.
    const sx = (cam.right - cam.left) / 390;
    const sy = (cam.top - cam.bottom) / 720;
    expect(plateBox.x0).toBeCloseTo(cam.left + 160 * sx, 6);
    expect(plateBox.y1).toBeCloseTo(cam.top - 60 * sy, 6);
    expect(plateBox.y1 - plateBox.y0).toBeCloseTo(24 * sy, 6);
    expect(bounds).toEqual({ x0: cam.left, x1: cam.right });
    // A hidden bar (a troop not yet hurt) is not in the way.
    king.hpGroup.visible = false;
    out.length = 0;
    barKeepOuts([king], [], cam, 390, 720, out);
    expect(out).toHaveLength(0);
  });

  it("and off the heads of the troops on stage: from the leaned crown down to the shoulders, never a tower's (round 14)", () => {
    const cam = battleCamera();
    const root = new THREE.Group();
    root.position.set(2, 0, 3);
    const hpGroup = new THREE.Group();
    Object.assign(hpGroup.userData, { lift: 1.8, half: 0.5 });
    const troop = { root, hpGroup, isTroop: true } as unknown as EntityView;
    const out: KeepOut[] = [];
    headBoxes([troop, placed("enemy", "king-tower")], cam, out);
    expect(out).toHaveLength(1);
    const [head] = out;
    const at = (y: number): THREE.Vector3 => P.set(2, y, 3).applyMatrix4(cam.matrixWorldInverse);
    expect((head.x0 + head.x1) / 2).toBeCloseTo(at(0).x, 5);
    expect(head.x1 - head.x0).toBeGreaterThan(0.9);
    expect(head.y1).toBeGreaterThan(at(1.8).y); // it leans back: its crown stands higher on the screen than an upright one's
    expect(head.y0).toBeGreaterThan(at(0.4).y); // its body and feet are not in the way
    root.visible = false;
    out.length = 0;
    headBoxes([troop], cam, out);
    expect(out).toHaveLength(0);
  });

  it("segment ticks sit where one fifth of the bar ends and the next begins", () => {
    const mesh = segmentTicks(2.3, SEGMENT_BAR_H);
    const pos = mesh.geometry.getAttribute("position");
    const centres: number[] = [];
    for (let q = 0; q < pos.count / 4; q++) centres.push((pos.getX(q * 4) + pos.getX(q * 4 + 1)) / 2);
    const span = 2.3 - 0.06;
    expect(centres.map((x) => (x + span / 2) / span)).toEqual(segmentStops().map((f) => expect.closeTo(f, 6)));
    expect(segmentStops()).toEqual([0.2, 0.4, 0.6, 0.8]);
  });

  /** 390 px phone: the field's 18 tiles span about 380 px. */
  const PX_PER_LOCAL = (380 / 18) * TOWER_SCALE;

  for (const view of ["player", "enemy"] as const) {
    it(`far towers carry it above the roofs, near ones under the gate, clear by ${PLATE_CLEAR_PX} px (${view} view)`, () => {
      setViewSide(view);
      for (const kind of ["princess-tower", "king-tower"] as const) {
        for (const side of ["player", "enemy"] as const) {
          const v = buildTowerMesh(tower(side, kind));
          const info = towerPlateInfo(v)!;
          const s = screenUp(v.hpGroup.position.y, v.hpGroup.position.z, info.camSide);
          expect(s).toBeCloseTo(info.spot.s, 5);
          const far = side !== view;
          expect(info.spot.above).toBe(far);
          const gap = far ? s - PLATE_HALF - info.top : info.foot - (s + PLATE_HALF);
          expect(gap * PX_PER_LOCAL).toBeGreaterThanOrEqual(PLATE_CLEAR_PX);
        }
      }
    });
  }

  it("floats the plate toward the camera, in front of the keep", () => {
    const v = buildTowerMesh(tower("player"));
    // Depth toward the camera: y·UP_Z + z·UP_Y for the host.
    const depth = v.hpGroup.position.y * (30 / Math.hypot(30, 26)) + v.hpGroup.position.z * UP_Y;
    expect(depth).toBeGreaterThan(3);
  });
});

describe("tower crew seam", () => {
  it("without a provider the towers keep the hand-built crew", () => {
    const v = buildTowerMesh(tower("player"));
    expect(v.defender).toBeTruthy();
    expect(v.defenderMount!.children).toContain(v.defender!.group);
  });

  it("a registered provider makes the crew (viewer team, edition) and the tower mounts it", () => {
    const made: unknown[][] = [];
    const provider: TowerCrewProvider = {
      make: (kind, side, edition) => {
        made.push([kind, side, edition]);
        const group = new THREE.Group();
        group.name = "providedCrew";
        return { group, height: 2.1 };
      },
      animate: () => {},
      dispose: () => {},
    };
    setTowerCrewProvider(provider);
    setViewSide("enemy");
    const v = buildTowerMesh(tower("player", "king-tower"));
    expect(made).toEqual([["tower-king", "enemy", ARABIC ? "golden" : "classic"]]);
    expect(v.defender).toBeUndefined();
    const crew = v.defenderMount!.getObjectByName("providedCrew")!;
    expect(crew).toBeTruthy();
    // Sized in world units: the tower's own scale is undone.
    expect(crew.scale.x * TOWER_SCALE).toBeCloseTo(1, 5);
  });

  it("falls back when the provider cannot make a kind", () => {
    setTowerCrewProvider({ make: () => null, animate: () => {}, dispose: () => {} });
    const v = buildTowerMesh(tower("enemy", "princess-tower", "cannoneer"));
    expect(v.defender).toBeTruthy();
  });

  it("a sleeping king nods toward the camera from both viewpoints (never back under his canopy)", () => {
    for (const camSide of [1, -1]) {
      for (const provider of [false, true]) {
        const tilt = kingSlumpTilt(1, camSide, provider);
        // The mount's idle yaw faces the camera, then the slump tilts it (Euler XYZ).
        const head = new THREE.Vector3(0, 1, 0).applyEuler(new THREE.Euler(tilt, camSide > 0 ? 0 : Math.PI, 0));
        expect(Math.sign(head.z)).toBe(camSide);
        expect(Math.abs(tilt)).toBeCloseTo(provider ? 0.3 : 0.45, 6);
        expect(kingSlumpTilt(0, camSide, provider)).toBeCloseTo(0, 9);
      }
    }
    expect(towersSource).toMatch(/mount\.rotation\.x = kingSlumpTilt\(rig\.slump, rig\.camSide/);
  });

  it("names the crew kind from the tower", () => {
    expect(crewKindOf({ kind: "king-tower", towerTroop: undefined })).toBe("tower-king");
    expect(crewKindOf({ kind: "princess-tower", towerTroop: "cannoneer" })).toBe("cannoneer");
    expect(crewKindOf({ kind: "princess-tower", towerTroop: "duchess" })).toBe("duchess");
    expect(crewKindOf({ kind: "princess-tower", towerTroop: undefined })).toBe("tower-princess");
  });
});

describe("tower roofs (spell hits draw over them)", () => {
  it("each keep's deck is high on the tower and under its top, the same from either end of the arena", async () => {
    const { towerRoof } = await import("./towers");
    for (const kind of ["princess-tower", "king-tower"] as const) {
      const host = towerRoof(buildTowerMesh(tower("enemy", kind)))!;
      setViewSide("enemy");
      const guest = towerRoof(buildTowerMesh(tower("enemy", kind)))!;
      setViewSide("player");
      expect(host.deck, kind).toBeGreaterThan(1.8);
      expect(host.top, kind).toBeGreaterThan(host.deck);
      expect(host.radius, kind).toBeCloseTo((kind === "king-tower" ? 1.28 : 0.95) * TOWER_SCALE);
      expect(guest.deck, kind).toBeCloseTo(host.deck);
      expect(guest.radius, kind).toBeCloseTo(host.radius);
    }
  });
});
