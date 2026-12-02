import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import type { Entity } from "../game/battle";
import { getCard } from "../game/cards";
import { setPrefs } from "../ui/prefs";
import type { ParticleSpec } from "./particles";
import { CELL } from "./scene/fx/atlas";
import { PRESETS, type Range } from "./scene/fx/presets";
import { teamColor } from "./teamColors";
import { GOLDEN_SAND, SWARM_PUFF_CAP, SWARM_PUFF_LIFE, SwarmPuffGate, isSwarmCard, sandTeam, softTeam } from "./swarmFx";

// vitest runs in node: the effects pool's atlas wants a do-nothing 2D canvas.
beforeAll(() => {
  const ctx = new Proxy({} as Record<string | symbol, unknown>, {
    get: (t, p) => (p in t ? t[p] : p === "getImageData" ? (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }) : () => ({ addColorStop() {} })),
    set: (t, p, v) => ((t[p] = v), true),
  });
  vi.stubGlobal("document", { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) });
});
afterEach(() => setPrefs({ teamPalette: "default" }));

const hsl = (hex: number) => {
  const o = { h: 0, s: 0, l: 0 };
  new THREE.Color(hex).getHSL(o, THREE.SRGBColorSpace);
  return o;
};
const max = (r: Range): number => (typeof r === "number" ? r : Math.max(r[0], r[1]));

describe("swarm troops' puffs", () => {
  it("swarm troops are the small ones that come many at once", () => {
    for (const id of ["skeleton-army", "skeletons", "bats"] as const) expect(isSwarmCard(id), id).toBe(true);
    for (const id of ["knight", "giant", "minions", "archers", "hog-rider"] as const) expect(isSwarmCard(id), id).toBe(false);
    expect(isSwarmCard(null)).toBe(false);
    const army = getCard("skeleton-army");
    expect(army.kind === "troop" && army.count).toBe(15);
  });

  it("wear a soft version of the team colour: its hue, never cream or white, in both palettes", () => {
    for (const palette of ["default", "cb"] as const) {
      const player = teamColor("player", "main", palette);
      const enemy = teamColor("enemy", "main", palette);
      const sp = hsl(softTeam(player));
      const se = hsl(softTeam(enemy));
      for (const [soft, team] of [[sp, hsl(player)], [se, hsl(enemy)]] as const) {
        const dh = Math.abs(soft.h - team.h);
        expect(Math.min(dh, 1 - dh) * 360, palette).toBeLessThan(3);
        expect(soft.s).toBeLessThanOrEqual(0.47); // 0.46, give or take the 8-bit hex
        expect(soft.l).toBeCloseTo(0.6, 2);
      }
      // The two teams stay apart.
      const dh = Math.abs(sp.h - se.h);
      expect(Math.min(dh, 1 - dh) * 360, palette).toBeGreaterThan(40);
      // Not the old cream (0xd9cdb8 landing, 0xe9dfc8 bones).
      expect(softTeam(player)).not.toBe(0xd9cdb8);
    }
  });

  it("the Golden Age keeps a sand puff, tinted toward the team and kept off white", () => {
    const p = sandTeam(teamColor("player"));
    const e = sandTeam(teamColor("enemy"));
    expect(p).not.toBe(e);
    expect(p).not.toBe(GOLDEN_SAND);
    for (const c of [p, e]) expect(hsl(c).l).toBeLessThanOrEqual(0.621);
    expect(hsl(GOLDEN_SAND).l).toBeGreaterThan(0.7); // what it was: a pale cloud on a pale floor
  });

  it("every swarm puff is gone in under 0.4 s", () => {
    expect(SWARM_PUFF_LIFE).toBeLessThan(0.4);
    for (const name of ["swarm-puff", "swarm-bones"]) {
      for (const L of PRESETS[name]) {
        expect(max(L.life) + max(L.delay ?? 0), name).toBeLessThanOrEqual(SWARM_PUFF_LIFE);
      }
    }
    // The old ones lived longer: the smoke puff up to a second, bones 0.65 s.
    expect(max(PRESETS.smoke[0].life)).toBeGreaterThan(0.4);
  });

  it("only a few show at once; places free up as they fade", () => {
    const gate = new SwarmPuffGate();
    let ok = 0;
    for (let i = 0; i < 15; i++) if (gate.admit(1)) ok++;
    expect(ok).toBe(SWARM_PUFF_CAP);
    expect(gate.showing(1)).toBe(SWARM_PUFF_CAP);
    expect(gate.admit(1 + SWARM_PUFF_LIFE / 2)).toBe(false);
    expect(gate.admit(1 + SWARM_PUFF_LIFE + 1e-6)).toBe(true);
    expect(gate.showing(1 + SWARM_PUFF_LIFE + 1e-6)).toBe(1);
    expect(SWARM_PUFF_CAP).toBeLessThanOrEqual(6);
  });
});

describe("a Bone Swarm falling", () => {
  async function scene() {
    const { VfxPool } = await import("./scene/fx/pool");
    const { fxOnEvent } = await import("./scene/fx/effects");
    const h = {
      scene: new THREE.Scene(),
      camera: new THREE.OrthographicCamera(-10, 10, 18, -18, -50, 120),
      container: { clientWidth: 390 },
    };
    const v = new VfxPool(h);
    const b = { fx: v, byId: new Map<number, Entity>() } as unknown as Parameters<typeof fxOnEvent>[0];
    const presets: string[] = [];
    const specs: ParticleSpec[] = [];
    const emit = v.emitWorld.bind(v);
    v.emitWorld = (p, x, y, z, o) => {
      presets.push(p);
      emit(p, x, y, z, o);
    };
    const spawn = v.spawn.bind(v);
    v.spawn = (pool, s) => {
      specs.push({ ...s });
      spawn(pool, s);
    };
    return { v, b, fxOnEvent, presets, specs };
  }

  it("fifteen falling at once leave a few soft team-coloured puffs and quick bones, not a cream cloud", async () => {
    const { fxTeamColor } = await import("./scene/fx/spells");
    const { b, fxOnEvent, presets, specs } = await scene();
    for (let i = 0; i < 15; i++) {
      fxOnEvent(b, { type: "death", kind: "troop", cardId: "skeleton-army", side: "enemy", x: 3 + (i % 5) * 0.3, y: 9 + Math.floor(i / 5) * 0.3 });
    }
    expect(presets.filter((p) => p === "swarm-puff")).toHaveLength(SWARM_PUFF_CAP);
    expect(presets).not.toContain("boneShards");
    expect(presets).not.toContain("smoke");
    // The puffs wear the soft team colour (linear), never the old cream.
    const want = new THREE.Color(softTeam(fxTeamColor("enemy")));
    const puffs = specs.filter((s) => s.cell !== CELL.BONE);
    expect(puffs.length).toBeGreaterThan(0);
    for (const s of puffs) {
      expect(s.r0).toBeCloseTo(want.r, 5);
      expect(s.g0).toBeCloseTo(want.g, 5);
      expect(s.b0).toBeCloseTo(want.b, 5);
      expect(s.life).toBeLessThanOrEqual(SWARM_PUFF_LIFE);
    }
    for (const s of specs) expect(s.life + s.delay).toBeLessThanOrEqual(SWARM_PUFF_LIFE);
  });

  it("the colour-blind palette carries through", async () => {
    const { fxTeamColor } = await import("./scene/fx/spells");
    setPrefs({ teamPalette: "cb" });
    const { b, fxOnEvent, specs } = await scene();
    fxOnEvent(b, { type: "death", kind: "troop", cardId: "bats", side: "enemy", x: 9, y: 9 });
    const want = new THREE.Color(softTeam(fxTeamColor("enemy")));
    expect(fxTeamColor("enemy")).toBe(teamColor("enemy", "main", "cb"));
    expect(specs[0].r0).toBeCloseTo(want.r, 5);
    expect(specs[0].b0).toBeCloseTo(want.b, 5);
  });

  it("other troops fall as before", async () => {
    const { b, fxOnEvent, presets } = await scene();
    fxOnEvent(b, { type: "death", kind: "troop", cardId: "knight", side: "enemy", x: 9, y: 9 });
    expect(presets).toContain("smoke");
    expect(presets).not.toContain("swarm-puff");
  });
});
