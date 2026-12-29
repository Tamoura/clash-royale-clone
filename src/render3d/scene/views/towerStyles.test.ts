import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { ARABIC_LOOK, ISLAMIC_LOOKS, LOOKS, type ArenaLook } from "../../arenaLooks";
import {
  CLASSIC_LOOK_IDS,
  DAMAGE_STAGES,
  GOLDEN_LOOK_IDS,
  LOOK_EXTRAS,
  PLATE_CLEAR_PX,
  TOWER_GOLD,
  TOWER_GOLD_DARK,
  TOWER_GOLD_LIGHT,
  clampPlate,
  plateClearancePx,
  platePlacement,
  screenUp,
  towerDamageStage,
  towerFlair,
  towerStyle,
  type TowerEdition,
} from "./towerStyles";
import { DOME_LOBES, KEEP_PARTS, PART, POSES, STAGE_END, STAGE_FALL, craftKeep, craftRuin } from "./towerCraft";
import { towerDome } from "../arena/build";

const ALL: { look: ArenaLook; edition: TowerEdition }[] = [
  ...Object.values(LOOKS).map((look) => ({ look, edition: "classic" as const })),
  ...[ARABIC_LOOK, ...Object.values(ISLAMIC_LOOKS)]
    .filter((l, i, a) => a.findIndex((m) => m.id === l.id) === i)
    .map((look) => ({ look, edition: "golden" as const })),
];

beforeEach(() => {
  const ctx = new Proxy({}, { get: () => () => ({ addColorStop() {}, width: 0 }), set: () => true });
  vi.stubGlobal("document", { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) });
});
afterEach(() => vi.unstubAllGlobals());

describe("tower styles cover every look", () => {
  it("knows all 22 looks, 11 per edition", () => {
    expect([...CLASSIC_LOOK_IDS].sort()).toEqual(Object.keys(LOOKS).sort());
    const golden = new Set([ARABIC_LOOK.id, ...Object.keys(ISLAMIC_LOOKS)]);
    expect([...GOLDEN_LOOK_IDS].sort()).toEqual([...golden].sort());
    expect(ALL).toHaveLength(22);
  });

  it("takes stone and colours from the look; roofs are cones in Classic, domes in the Golden Age", () => {
    for (const { look, edition } of ALL) {
      for (const ed of ["classic", "golden"] as const) {
        const s = towerStyle(look, ed);
        expect(s.wall).toEqual({ player: look.tower.player, enemy: look.tower.enemy });
        expect(s.platform).toEqual({ player: look.tower.platformPlayer, enemy: look.tower.platformEnemy });
        expect(s.plinth).toBe(look.tower.plinth);
        expect(s.battlement).toBe(look.tower.battlement);
        expect(s.roof).toBe(ed === "golden" ? "dome" : "cone");
      }
      void edition;
    }
  });

  it("dresses the look-id extras from the table, and nothing elsewhere", () => {
    const want: Record<string, string[]> = {
      snow: ["snowCaps"], ice: ["snowCaps"], atlas: ["snowCaps"],
      forge: ["emberCracks"], copper: ["emberCracks"],
      jungle: ["vines"], ghouta: ["vines"],
      neon: ["neonStrips"],
    };
    expect(LOOK_EXTRAS).toEqual(want);
    for (const { look, edition } of ALL) {
      expect([...towerStyle(look, edition).extras]).toEqual(want[look.id] ?? []);
    }
  });

  it("every keep has a deck under its highest point, the same from both ends (spell hits burst over it)", () => {
    for (const { look, edition } of ALL) {
      const style = towerStyle(look, edition);
      for (const king of [false, true]) {
        const decks: number[] = [];
        for (const camSide of [1, -1]) {
          const height = king ? 2.7 : 2.15;
          const k = craftKeep({
            king, radius: king ? 1.28 : 0.95, height, team: 0x3b82f6, enemyTeam: camSide < 0,
            camSide, facing: -camSide, gun: king, flair: towerFlair(0), style, dome: towerDome,
          });
          const tag = `${look.id} ${edition} ${king ? "king" : "princess"} ${camSide}`;
          expect(k.crew.y, tag).toBeGreaterThan(height * 0.7);
          expect(k.crew.y, tag).toBeLessThan(height * 1.4);
          expect(Math.max(...k.tops.map((p) => p.y)), tag).toBeGreaterThan(k.crew.y);
          decks.push(k.crew.y);
          k.mesh.geometry.dispose();
        }
        expect(decks[0]).toBeCloseTo(decks[1]);
      }
    }
  });

  it("builds a whole keep and ruin for every look in its edition: princess and king, both teams, both viewpoints", () => {
    for (const { look, edition } of ALL) {
      const style = towerStyle(look, edition);
      let set = 0; // triangles in one battle's six towers (two of each kind per camera side)
      for (const king of [false, true]) {
        for (const camSide of [1, -1]) {
          const k = craftKeep({
            king, radius: king ? 1.28 : 0.95, height: king ? 2.7 : 2.15, team: 0x3b82f6, enemyTeam: camSide < 0,
            camSide, facing: -camSide, gun: king, flair: towerFlair(2), style, dome: towerDome,
          });
          const g = k.mesh.geometry;
          const n = g.getAttribute("position").count;
          expect(n).toBeGreaterThan(1000);
          for (const name of ["normal", "uv", "color", "aFlags", "aStage"]) expect(g.getAttribute(name).count).toBe(n);
          // Every moving part but the canopy is there; the canopy only on a king.
          const parts = new Set<number>();
          const st = g.getAttribute("aStage");
          for (let i = 0; i < n; i++) parts.add(st.getZ(i));
          for (let p = 0; p < KEEP_PARTS; p++) expect(parts.has(p), `part ${p}`).toBe(p === PART.canopy ? king : true);
          expect(k.pivots).toHaveLength(KEEP_PARTS);
          expect(k.gunMesh !== null).toBe(king);
          expect(k.tops.length).toBeGreaterThanOrEqual(4);
          set += (n / 3 + (k.gunMesh ? k.gunMesh.geometry.getAttribute("position").count / 3 : 0)) * (king ? 1 : 2);
          k.mesh.geometry.dispose();
        }
        const ruin = craftRuin({ king, radius: king ? 1.28 : 0.95, team: 0xe53935, enemyTeam: true, camSide: 1, style, seed: 3 });
        expect(ruin.stump.geometry.getAttribute("position").count).toBeGreaterThan(200);
        expect(ruin.heap.geometry.getAttribute("position").count).toBeGreaterThan(200);
        // Every heap piece that flies has a matrix to fly by, and the king's canopy comes down too.
        expect(Math.max(...ruin.flights.map((f) => f.part))).toBeLessThan(POSES);
        expect(ruin.flights).toHaveLength(king ? 15 : 14);
      }
      // Budget: all six towers at most 60k triangles at L0 (flair 2, look extras, ink included).
      expect(set, `${look.id} ${edition}`).toBeLessThanOrEqual(60000);
    }
  });

  it("puts team colour, ink and damage parts in the keep", () => {
    const k = craftKeep({
      king: false, radius: 0.95, height: 2.15, team: 0xe53935, enemyTeam: true, camSide: 1, facing: 1, gun: false,
      flair: towerFlair(0), style: towerStyle(LOOKS.meadow, "classic"),
    });
    const f = k.mesh.geometry.getAttribute("aFlags") as THREE.BufferAttribute;
    const st = k.mesh.geometry.getAttribute("aStage") as THREE.BufferAttribute;
    let team = 0;
    let ink = 0;
    let onlyWhole = 0;
    let stage1 = 0;
    let stage2 = 0;
    for (let i = 0; i < f.count; i++) {
      if (f.getX(i) > 0.5) team++;
      if (f.getZ(i) > 0.5) ink++;
      if (st.getX(i) === 0 && st.getY(i) < STAGE_END) onlyWhole++;
      if (st.getX(i) === 1) stage1++;
      if (st.getX(i) === 2) stage2++;
    }
    expect(team).toBeGreaterThan(500);
    expect(ink).toBeGreaterThan(500);
    expect(onlyWhole).toBeGreaterThan(0); // merlons, banner, upright flag
    expect(stage1).toBeGreaterThan(0); // cracks, the chipped merlon, the leaning flag
    expect(stage2).toBeGreaterThan(0); // more cracks, roof hole, torn banner
    expect(k.chips[1]).toHaveLength(1);
    expect(k.chips[2]).toHaveLength(2);
    expect(k.chips[3]).toHaveLength(1);
  });

  it("each damage stage shows more than the last, and the roofs, the base and the canopy leave the keep as it falls", () => {
    for (const [look, edition] of [[LOOKS.meadow, "classic"], [ARABIC_LOOK, "golden"]] as const) {
      for (const king of [false, true]) {
        const k = craftKeep({
          king, radius: king ? 1.28 : 0.95, height: king ? 2.7 : 2.15, team: 0xe53935, enemyTeam: true, camSide: 1, facing: 1, gun: king,
          flair: towerFlair(0), style: towerStyle(look, edition), dome: towerDome,
        });
        const g = k.mesh.geometry;
        const st = g.getAttribute("aStage") as THREE.BufferAttribute;
        const fl = g.getAttribute("aFlags") as THREE.BufferAttribute;
        const marks = [0, 0, 0, 0];
        let left = 0;
        for (let i = 0; i < st.count; i++) {
          // Flat paint (cracks, holes, missing tiles) that shows at each stage.
          for (let d = 0; d < 4; d++) if (st.getX(i) > 0 && st.getX(i) <= d && d < st.getY(i) && fl.getZ(i) < 0.5) marks[d]++;
          const part = st.getZ(i);
          if (st.getY(i) > STAGE_FALL && part !== PART.body && part !== PART.banner) left++;
        }
        const tag = `${look.id} ${king ? "king" : "side tower"}`;
        expect(marks[0], tag).toBe(0);
        for (let d = 1; d < 4; d++) expect(marks[d] - marks[d - 1], `${tag} stage ${d}`).toBeGreaterThan(100);
        expect(left, tag).toBe(0);
        g.dispose();
      }
    }
  });
});

describe("silhouette ink", () => {
  const keep = (edition: TowerEdition, camSide: number) =>
    craftKeep({
      king: false, radius: 0.95, height: 2.15, team: 0x3b82f6, enemyTeam: false, camSide, facing: -camSide, gun: false,
      flair: towerFlair(0), style: towerStyle(edition === "golden" ? ARABIC_LOOK : LOOKS.meadow, edition), dome: towerDome,
    });

  it("closes each roof cone to one tip whose hull grows straight up (no fins splaying from the tip)", () => {
    for (const camSide of [1, -1]) {
      const g = keep("classic", camSide).mesh.geometry;
      const p = g.getAttribute("position");
      const n = g.getAttribute("normal");
      const f = g.getAttribute("aFlags");
      let top = -Infinity;
      for (let i = 0; i < p.count; i++) if (f.getZ(i) > 0.5) top = Math.max(top, p.getY(i));
      const tips = new Set<string>();
      for (let i = 0; i < p.count; i++) {
        if (f.getZ(i) < 0.5 || p.getY(i) < top - 1e-4) continue;
        tips.add(`${p.getX(i).toFixed(4)},${p.getZ(i).toFixed(4)}`);
        expect(n.getY(i)).toBeGreaterThan(0.999);
      }
      expect(tips.size).toBe(4); // one point per turret cone
    }
  });

  it("draws both faces (the depth-pushed hull shows only past the silhouette) and casts with back faces", () => {
    for (const edition of ["classic", "golden"] as const) {
      const m = keep(edition, 1).mesh.material as THREE.Material;
      expect(m.side).toBe(THREE.DoubleSide);
      expect(m.shadowSide).toBe(THREE.BackSide);
    }
  });

  it("ribs the Golden Age domes in ten round lobes, each a real shape (no tile picture to shimmer)", () => {
    // Ten, like the floor's rosette: never a star's 5, 6, 8 or 9.
    expect(DOME_LOBES).toBe(10);
    const g = keep("golden", 1).mesh.geometry;
    const f = g.getAttribute("aFlags");
    let roof = 0;
    for (let i = 0; i < f.count; i++) if (Math.round(f.getY(i)) === 3 && f.getZ(i) < 0.5) roof++;
    // Four domes of 20 sides and 7 rows, the last row closing to the tip.
    expect(roof).toBe(4 * 20 * (6 * 2 + 1) * 3);
  });

  it("glazes every roof with one light, on the side the viewer sees, from either end of the court", () => {
    for (const edition of ["classic", "golden"] as const) {
      for (const camSide of [1, -1]) {
        const g = keep(edition, camSide).mesh.geometry;
        const [f, uv, pos] = ["aFlags", "uv", "position"].map((k) => g.getAttribute(k));
        const roof: number[] = [];
        const lit: number[] = [];
        for (let i = 0; i < f.count; i++) {
          if (Math.round(f.getY(i)) !== 3 || f.getZ(i) > 0.5) continue;
          roof.push(pos.getZ(i));
          if (Math.hypot(uv.getX(i), uv.getY(i)) < 1) lit.push(pos.getZ(i));
        }
        const mean = (v: number[]): number => v.reduce((a, b) => a + b, 0) / v.length;
        expect(lit.length / roof.length, `${edition} ${camSide}`).toBeLessThan(0.12); // one small window of light, not a white roof
        expect((mean(lit) - mean(roof)) * camSide, `${edition} ${camSide}`).toBeGreaterThan(0.15);
      }
    }
  });
});

describe("plate tops and damage parts", () => {
  const build = (look: ArenaLook, edition: TowerEdition, king: boolean, camSide: number, flair: number) =>
    craftKeep({
      king, radius: king ? 1.28 : 0.95, height: king ? 2.7 : 2.15, team: 0x3b82f6, enemyTeam: camSide < 0, camSide,
      facing: -camSide, gun: king, flair: towerFlair(flair), style: towerStyle(look, edition), dome: towerDome, crewHeight: king ? 1.4 : 1.2,
    });
  const topOf = (k: ReturnType<typeof craftKeep>, camSide: number): number => Math.max(...k.tops.map((t) => screenUp(t.y, t.z, camSide)));

  it("the plate's tops reach the highest point of the whole keep on screen (flag and finials included)", () => {
    const looks: [ArenaLook, TowerEdition][] = [[LOOKS.meadow, "classic"], [LOOKS.snow, "classic"], [ARABIC_LOOK, "golden"], [ISLAMIC_LOOKS.atlas, "golden"]];
    for (const [look, edition] of looks) {
      for (const flair of [0, 2]) {
        for (const king of [false, true]) {
          for (const camSide of [1, -1]) {
            const k = build(look, edition, king, camSide, flair);
            const g = k.mesh.geometry;
            const p = g.getAttribute("position");
            const st = g.getAttribute("aStage");
            let body = -Infinity;
            for (let i = 0; i < (g.userData.bodyCount as number); i++) {
              if (st.getX(i) === 0) body = Math.max(body, screenUp(p.getY(i), p.getZ(i), camSide));
            }
            // A finial ball's rim shows a hair over its top point (about 1 CSS px).
            expect(body - topOf(k, camSide), `${look.id} f${flair} ${king ? "king" : "princess"} ${camSide}`).toBeLessThanOrEqual(0.05);
          }
        }
      }
    }
  });

  it("the Golden Age king stands about as tall on screen as the Classic king (his plate fits over him on a phone)", () => {
    for (const camSide of [1, -1]) {
      const golden = topOf(build(ARABIC_LOOK, "golden", true, camSide, 0), camSide);
      const classic = topOf(build(LOOKS.meadow, "classic", true, camSide, 0), camSide);
      // At most 0.3 local units (about 8 CSS px on a 390 px phone) over the Classic king.
      expect(golden - classic).toBeLessThanOrEqual(0.3);
    }
  });

  it("stage 1 knocks out the camera row's middle merlon (in view, over the banner)", () => {
    for (const camSide of [1, -1]) {
      const k = build(LOOKS.meadow, "classic", false, camSide, 0);
      expect(k.chips[1]).toHaveLength(1);
      expect(k.chips[1][0].x).toBeCloseTo(0, 6);
      expect(k.chips[1][0].z * camSide).toBeGreaterThan(0);
    }
  });

  it("the ruin's soot is the paving's own tone: no near-black ground ring (the burnt ground is a soft decal)", () => {
    const R = 0.95;
    for (const look of [LOOKS.meadow, LOOKS.forge, ISLAMIC_LOOKS.courtyard]) {
      const style = towerStyle(look, look.islamic ? "golden" : "classic");
      const ruin = craftRuin({ king: false, radius: R, team: 0xe53935, enemyTeam: true, camSide: 1, style, seed: 5 });
      const p = ruin.stump.geometry.getAttribute("position");
      const c = ruin.stump.geometry.getAttribute("color");
      let dark = 0;
      let soot = 0;
      for (let i = 0; i < p.count; i++) {
        // The soot ring lies on the paving (y 0.163) from the stump's foot outward.
        const r = Math.hypot(p.getX(i), p.getZ(i));
        if (Math.abs(p.getY(i) - 0.163) > 0.004 || r < R * 0.98 || r > R * 1.4) continue;
        soot++;
        const lum = 0.2126 * c.getX(i) + 0.7152 * c.getY(i) + 0.0722 * c.getZ(i);
        if (lum < 0.03) dark++;
      }
      expect(soot, look.id).toBeGreaterThan(50);
      expect(dark, look.id).toBe(0);
      // Nothing opaque spreads past the paving onto the floor any more.
      let ground = 0;
      for (let i = 0; i < p.count; i++) if (p.getY(i) < 0.03 && Math.hypot(p.getX(i), p.getZ(i)) > R * 2.1) ground++;
      expect(ground, look.id).toBe(0);
    }
  });
});

describe("flair tiers", () => {
  it("0 plain, 1 gilded trim and finials, 2 adds the jewel crest and gold roof bands", () => {
    // Every tier's trim is gold (the wardrobe's copper and marble come from trimFlair).
    const gold = { trim: TOWER_GOLD, trimDark: TOWER_GOLD_DARK, trimLight: TOWER_GOLD_LIGHT };
    expect(towerFlair(0)).toEqual({ tier: 0, gildedTrim: false, gildedFinials: false, jewelCrest: false, goldRoofBands: false, ...gold });
    expect(towerFlair(1)).toEqual({ tier: 1, gildedTrim: true, gildedFinials: true, jewelCrest: false, goldRoofBands: false, ...gold });
    expect(towerFlair(2)).toEqual({ tier: 2, gildedTrim: true, gildedFinials: true, jewelCrest: true, goldRoofBands: true, ...gold });
    expect(towerFlair(7).tier).toBe(2);
    expect(towerFlair(-1).tier).toBe(0);
    expect(towerFlair(Number.NaN).tier).toBe(0);
  });
});

describe("damage stages", () => {
  it("turn at two thirds, one third and the last sliver of the health bar", () => {
    expect(DAMAGE_STAGES).toEqual([0.66, 0.33, 0.15]);
    expect(towerDamageStage(1000, 1000)).toBe(0);
    expect(towerDamageStage(660, 1000)).toBe(0);
    expect(towerDamageStage(659, 1000)).toBe(1);
    expect(towerDamageStage(330, 1000)).toBe(1);
    expect(towerDamageStage(329, 1000)).toBe(2);
    expect(towerDamageStage(150, 1000)).toBe(2);
    expect(towerDamageStage(149, 1000)).toBe(3);
    expect(towerDamageStage(1, 1000)).toBe(3);
    expect(towerDamageStage(0, 0)).toBe(3);
  });
});

describe("HP plate maths", () => {
  const top = 4.2;
  const foot = -1.4;
  const half = 0.3;
  const ppu = 23; // CSS px per local unit on a 390 px phone
  const clear = PLATE_CLEAR_PX / ppu;

  it("screen-up rises with height and falls toward the camera", () => {
    expect(screenUp(1, 0, 1)).toBeGreaterThan(0);
    expect(screenUp(0, 1, 1)).toBeLessThan(0);
    expect(screenUp(0, 1, -1)).toBeGreaterThan(0); // the guest looks from -z
  });

  it("puts far plates above the tallest tip and near plates under the foot, clear by 4 px", () => {
    const far = platePlacement(top, foot, half, clear, true);
    const near = platePlacement(top, foot, half, clear, false);
    expect(far.above).toBe(true);
    expect(near.above).toBe(false);
    expect(plateClearancePx(far, top, foot, half, ppu)).toBeCloseTo(PLATE_CLEAR_PX, 6);
    expect(plateClearancePx(near, top, foot, half, ppu)).toBeCloseTo(PLATE_CLEAR_PX, 6);
  });

  it("keeps a plate that fits, flips one that would leave the screen, pins one that fits nowhere", () => {
    const want = platePlacement(top, foot, half, clear, true);
    expect(clampPlate(want, top, foot, half, clear, 20, -20)).toEqual(want);
    // A squat screen: no room above the far king, room under him.
    const flipped = clampPlate(want, top, foot, half, clear, top + 0.3, -10);
    expect(flipped.above).toBe(false);
    expect(plateClearancePx(flipped, top, foot, half, ppu)).toBeGreaterThanOrEqual(PLATE_CLEAR_PX - 1e-6);
    // No room on either side: pinned inside the screen.
    const pinned = clampPlate(want, top, foot, half, clear, top + 0.3, foot + 0.1);
    expect(pinned.s + half).toBeLessThanOrEqual(top + 0.3 + 1e-9);
  });

  it("slides a far plate down toward the roofs (keeping the 4 px floor) before flipping it under the gate", () => {
    const margin = clear + 2 / ppu; // the scene asks for 2 px on top of the floor
    const want = platePlacement(top, foot, half, margin, true);
    // Half a pixel short of the room the margin wants: it stays above, 1.5 px over the floor.
    const tight = want.s + half - 0.5 / ppu;
    const slid = clampPlate(want, top, foot, half, margin, tight, -20, clear);
    expect(slid.above).toBe(true);
    expect(slid.s + half).toBeCloseTo(tight, 9);
    expect(plateClearancePx(slid, top, foot, half, ppu)).toBeGreaterThanOrEqual(PLATE_CLEAR_PX - 1e-6);
    // Three pixels short: sliding would break the floor, so it flips as before.
    const flipped = clampPlate(want, top, foot, half, margin, want.s + half - 3 / ppu, -20, clear);
    expect(flipped.above).toBe(false);
    // Without a separate floor the old rule holds (no slide).
    expect(clampPlate(want, top, foot, half, margin, tight, -20).above).toBe(false);
  });
});
