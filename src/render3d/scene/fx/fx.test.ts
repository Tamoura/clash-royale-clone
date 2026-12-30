import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { SALVO_RADIUS } from "../../../game/abilities";
import { CARDS, getCard, type CardId } from "../../../game/cards";
import { setPrefs } from "../../../ui/prefs";
import type { ParticleSpec } from "../../particles";
import battleSource from "../../../game/battle.ts?raw";
import type { Entity } from "../../../game/battle";
import { CELL, CELL_COUNT, DECAL_CELL, cellRect, decalRect } from "./atlas";
import { DECAL_CAP, DecalLayer, pickDecalSlot } from "./decals";
import { GLYPHS, layoutGlyphs } from "./glyphs";
import { ICE_INNER, ICE_TALL, domeAlpha, domeGrow, iceCrystals } from "./iceDome";
import { ADD_CAP, ALPHA_CAP, VfxPool, type VfxHost } from "./pool";
import { PRESETS, PRESET_NAMES, emitPreset, type PoolKind, type Range } from "./presets";
import { EWIZ_ZAP_RADIUS, MEGA_SLAM_RADIUS, castAbility, castSpell, spellRadius } from "./spells";

// The quality ladder is render-core's; pin its particle scale per test.
const q = vi.hoisted(() => ({ scale: 1 }));
vi.mock("../../quality", () => ({ particleScale: () => q.scale }));

// vitest runs in node: give the atlases a do-nothing 2D canvas and count
// every canvas the code asks for.
let canvases = 0;
function fakeContext(w: number, h: number): CanvasRenderingContext2D {
  const gradient = { addColorStop: () => undefined };
  return new Proxy({} as Record<string | symbol, unknown>, {
    get(target, prop) {
      if (prop in target) return target[prop];
      if (prop === "getImageData") return (_x: number, _y: number, cw: number, ch: number) => ({ data: new Uint8ClampedArray(cw * ch * 4), width: cw, height: ch });
      if (prop === "measureText") return () => ({ width: 52 });
      if (prop === "createRadialGradient" || prop === "createLinearGradient") return () => gradient;
      if (prop === "canvas") return { width: w, height: h };
      return () => undefined;
    },
    set(target, prop, value) {
      target[prop] = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
}
beforeAll(() => {
  vi.stubGlobal("document", {
    createElement: (tag: string) => {
      if (tag === "canvas") canvases++;
      const el = { width: 300, height: 150, getContext: () => fakeContext(el.width, el.height) };
      return el;
    },
  });
});
afterEach(() => {
  q.scale = 1;
  setPrefs({ reduceMotion: "auto" });
});

function host(): VfxHost & { flashes: number[]; shakes: number[] } {
  const h = {
    scene: new THREE.Scene(),
    camera: new THREE.OrthographicCamera(-10, 10, 18, -18, -50, 120),
    container: { clientWidth: 390 },
    flashes: [] as number[],
    shakes: [] as number[],
    shake(a: number) {
      h.shakes.push(a);
    },
    setFlash(a: number) {
      h.flashes.push(a);
    },
  };
  return h;
}

const min = (r: Range): number => (typeof r === "number" ? r : Math.min(r[0], r[1]));

/** Ids are global counters: the next id minus the last one is what was made. */
function nextIds(): { geo: number; mat: number; tex: number } {
  return { geo: new THREE.BufferGeometry().id, mat: (new THREE.Material() as THREE.Material & { id: number }).id, tex: new THREE.Texture().id };
}

describe("particle atlas", () => {
  it("cellRect maps an index to its 8x8 cell (row 0 at the top, flipY)", () => {
    expect(cellRect(0)).toEqual({ u0: 0, v0: 7 / 8, u1: 1 / 8, v1: 1 });
    expect(cellRect(9)).toEqual({ u0: 1 / 8, v0: 6 / 8, u1: 2 / 8, v1: 7 / 8 });
    expect(cellRect(63)).toEqual({ u0: 7 / 8, v0: 0, u1: 1, v1: 1 / 8 });
  });

  it("cells tile the atlas without overlapping", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 64; i++) {
      const r = cellRect(i);
      expect(r.u1 - r.u0).toBeCloseTo(1 / 8);
      expect(r.v1 - r.v0).toBeCloseTo(1 / 8);
      expect(Math.min(r.u0, r.v0)).toBeGreaterThanOrEqual(0);
      expect(Math.max(r.u1, r.v1)).toBeLessThanOrEqual(1);
      seen.add(`${r.u0},${r.v0}`);
    }
    expect(seen.size).toBe(64);
    expect(CELL_COUNT).toBeLessThanOrEqual(64);
    expect(decalRect(DECAL_CELL.shadow)).toEqual({ u0: 2 / 4, v0: 0, u1: 3 / 4, v1: 1 / 2 });
  });
});

describe("presets", () => {
  it("every preset is valid: cells in range, positive life and counts", () => {
    for (const name of PRESET_NAMES) {
      for (const L of PRESETS[name]) {
        const cells = typeof L.cell === "number" ? [L.cell] : L.cell;
        for (const c of cells) {
          expect(c, name).toBeGreaterThanOrEqual(0);
          expect(c, name).toBeLessThan(CELL_COUNT);
        }
        expect(min(L.life), name).toBeGreaterThan(0);
        expect(L.count, name).toBeGreaterThan(0);
        expect(min(L.size0), name).toBeGreaterThanOrEqual(0);
        expect(min(L.size1), name).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it("keeps the names other packages emit", () => {
    for (const n of ["dust", "smoke", "smoke-column", "chips", "ring", "deployPuff", "crit", "muzzle", "boneShards", "embers", "snow", "heal-plus", "rage-ember", "confetti", "debris"]) {
      expect(PRESETS[n], n).toBeDefined();
    }
    expect(DECAL_CELL.crater).toBeDefined();
  });

  it("emitted particles are alive and drawable", () => {
    const got: Array<{ kind: PoolKind; life: number; cell: number }> = [];
    const sp = {
      spawn: (kind: PoolKind, s: ParticleSpec) => got.push({ kind, life: s.life, cell: s.cell }),
      rand: Math.random,
      scale: () => 1,
    };
    for (const name of PRESET_NAMES) expect(emitPreset(sp, name, 0, 0, 0, { radius: 2, color: 0xff0000 })).toBe(true);
    expect(emitPreset(sp, "no-such-preset", 0, 0, 0)).toBe(false);
    expect(got.length).toBeGreaterThan(100);
    for (const p of got) {
      expect(p.life).toBeGreaterThan(0);
      expect(p.cell).toBeGreaterThanOrEqual(0);
      expect(p.cell).toBeLessThan(CELL_COUNT);
    }
  });
});

describe("VfxPool", () => {
  it("draws every smoke, spark, ember and number in 4 calls or fewer", () => {
    const h = host();
    const v = new VfxPool(h);
    const instanced = h.scene.children.filter((o) => (o as THREE.InstancedMesh).isInstancedMesh);
    expect(instanced).toHaveLength(4); // additive, alpha, glyphs, decals
    expect(v.add.mesh.material).not.toBe(v.alpha.mesh.material);
  });

  it("the spells' own layers are one draw each, five at most, and none at all when no spell is up", async () => {
    const h = host();
    const v = new VfxPool(h);
    const layers = h.scene.children.filter((o) => ((o as THREE.Mesh).geometry as THREE.InstancedBufferGeometry | undefined)?.isInstancedBufferGeometry);
    expect(layers).toHaveLength(5); // marks, lights, blasts, ice, funnel
    v.update(1 / 60);
    expect(layers.filter((o) => o.visible)).toEqual([]);
    for (const id of Object.keys(CARDS) as CardId[]) if (getCard(id).kind === "spell") castSpell(v, id, 9, 12, "player");
    v.update(1 / 60);
    expect(layers.every((o) => o.visible)).toBe(true);
    for (const o of layers) {
      const geo = (o as THREE.Mesh).geometry as THREE.InstancedBufferGeometry;
      const tris = ((geo.index?.count ?? geo.getAttribute("position").count) / 3) * geo.instanceCount;
      expect(tris).toBeLessThanOrEqual(2500);
    }
    // They go quiet by themselves once the last spell has settled.
    for (let f = 0; f < 60 * 8; f++) v.update(1 / 60);
    expect(layers.filter((o) => o.visible)).toEqual([]);
    castSpell(v, "fireball", 9, 12, "player");
    v.update(1 / 60);
    v.reset();
    v.update(1 / 60);
    expect(layers.filter((o) => o.visible)).toEqual([]);
  });

  it("wraps its ring buffer without growing", () => {
    const v = new VfxPool(host());
    const before = (v.add.mesh.geometry.getAttribute("aPos").array as Float32Array).length;
    for (let i = 0; i < ADD_CAP + 300; i++) v.emitWorld("embers", 0, 0, 0, { count: 1 });
    v.update(1 / 60);
    expect(v.add.count).toBe(ADD_CAP);
    expect((v.add.mesh.geometry.getAttribute("aPos").array as Float32Array).length).toBe(before);
    expect(v.add.mesh.count).toBe(ADD_CAP);
  });

  it("keeps the live count at or below the cap over 2,000 emits", () => {
    const v = new VfxPool(host());
    for (let i = 0; i < 2000; i++) {
      v.emit(PRESET_NAMES[i % PRESET_NAMES.length], 9, 16);
      if (i % 50 === 0) v.update(1 / 60);
      expect(v.add.count).toBeLessThanOrEqual(ADD_CAP);
      expect(v.alpha.count).toBeLessThanOrEqual(ALPHA_CAP);
    }
  });

  it("uploads only the written ranges", () => {
    const v = new VfxPool(host());
    v.update(1 / 60);
    v.emitWorld("embers", 0, 0, 0); // 12 particles
    v.update(1 / 60);
    const ranges = (v.add.mesh.geometry.getAttribute("aPhys") as THREE.BufferAttribute).updateRanges;
    expect(ranges).toEqual([{ start: 0, count: 12 * 4 }]);
  });

  it("applies particleScale to the caps and the counts", () => {
    q.scale = 0.5;
    const v = new VfxPool(host());
    expect(v.add.ring.cap).toBe(ADD_CAP / 2);
    expect(v.alpha.ring.cap).toBe(ALPHA_CAP / 2);
    v.emitWorld("embers", 0, 0, 0); // 12 at full quality
    v.update(0);
    expect(v.add.count).toBe(6);
    for (let i = 0; i < 2000; i++) v.emitWorld("crit", 0, 0, 0);
    v.update(0);
    expect(v.add.count).toBeLessThanOrEqual(ADD_CAP / 2);
    q.scale = 1; // quality restored live
    v.update(0);
    expect(v.add.ring.cap).toBe(ADD_CAP);
  });

  it("emits construct no geometry, material, texture or canvas after init", () => {
    const h = host();
    const v = new VfxPool(h);
    canvases = 0;
    const before = nextIds();
    for (const name of PRESET_NAMES) for (let i = 0; i < 200; i++) v.emit(name, 9, 16, { z: 1 });
    for (const id of Object.keys(CARDS) as CardId[]) {
      if (getCard(id).kind === "spell") castSpell(v, id, 9, 12, "player");
    }
    castAbility(v, "rally", 9, 29.5);
    castAbility(v, "restore", 9, 29.5);
    castAbility(v, "salvo", 9, 2.5);
    for (let i = 0; i < 100; i++) {
      v.popup(0, 1, 0, String(100 + i), 1.45, "#ffab40", i % 7 === 0);
      v.decal("scorch", 9, 16, 2.5);
    }
    v.crown(9, 6);
    v.emote("enemy", "wave", -13.5);
    for (let f = 0; f < 120; f++) v.update(1 / 60);
    const after = nextIds();
    expect(after.geo - before.geo).toBe(1);
    expect(after.mat - before.mat).toBe(1);
    expect(after.tex - before.tex).toBe(1);
    expect(canvases).toBe(0);
  });

  it("popups lay '1234' out as 4 centred quads", () => {
    const quads = layoutGlyphs("1234", () => 0.6);
    expect(quads.map((g) => g.cell)).toEqual([1, 2, 3, 4]);
    expect(quads.map((g) => g.x)).toEqual([-0.9, -0.3, 0.3, 0.9].map((x) => expect.closeTo(x, 6)));
    const v = new VfxPool(host());
    const live = v.glyphs.layout("1234", false);
    expect(live).toHaveLength(4);
    expect(live[0].x).toBeCloseTo(-live[3].x);
    expect(live[1].x).toBeCloseTo(-live[2].x);
    const crit = v.glyphs.layout("750", true);
    expect(crit[0].cell).toBe(GLYPHS.indexOf("*"));
    v.popup(0, 1, 0, "1234", 1, "#ffffff");
    v.update(1 / 60);
    expect(v.glyphs.count).toBe(4);
  });

  it("decals recycle the one closest to its end past the cap", () => {
    expect(pickDecalSlot([5, 1, 3], [10, 10, 10], 4)).toBe(1); // equal lives: oldest
    expect(pickDecalSlot([5, 1, 3], [10, 1, 10], 4)).toBe(1); // a dead slot first
    expect(pickDecalSlot([5, 1, 3], [10, 600, 10], 4)).toBe(2); // least time left, not oldest
    const layer = new DecalLayer({ value: 0 });
    const slots: number[] = [];
    for (let i = 0; i < DECAL_CAP; i++) slots.push(layer.add("scorch", 0, 0, 1, i * 0.01, { life: 8 }));
    expect(new Set(slots).size).toBe(DECAL_CAP);
    expect(layer.add("crater", 0, 0, 1, 1, { life: 8 })).toBe(slots[0]);
    expect(layer.add("crater", 0, 0, 1, 1.01, { life: 8 })).toBe(slots[1]);
    expect(layer.births.length).toBe(DECAL_CAP);
  });

  it("a long-lived crater survives a burst of short decals", () => {
    const layer = new DecalLayer({ value: 0 });
    const crater = layer.add("crater", 0, 0, 1, 0, { life: 600 });
    for (let i = 0; i < 20; i++) {
      expect(layer.add(i % 2 ? "ring" : "scorch", 0, 0, 1, 0.5 + i * 0.05, { life: 7 })).not.toBe(crater);
    }
    expect(layer.lives[crater]).toBe(600);
    expect(layer.births[crater]).toBe(0);
  });
});

describe("spell recipes", () => {
  it("draw at the radius the sim applies", () => {
    for (const id of Object.keys(CARDS) as CardId[]) {
      const card = getCard(id);
      if (card.kind === "spell" && card.radius > 0) expect(spellRadius(id), id).toBe(card.radius);
    }
    expect(spellRadius("fireball", { salvo: true })).toBe(SALVO_RADIUS);
    // The two literals live in battle.ts deployCard; fail if they drift.
    const ewiz = /applySpell\(state, side, "zap", x, y, [\d.]+, ([\d.]+),/.exec(battleSource);
    const slam = /applySpell\(state, side, "mega-knight", x, y, [\d.]+, ([\d.]+),/.exec(battleSource);
    expect(Number(ewiz?.[1])).toBe(EWIZ_ZAP_RADIUS);
    expect(Number(slam?.[1])).toBe(MEGA_SLAM_RADIUS);
    expect(spellRadius("zap", { ewiz: true })).toBe(EWIZ_ZAP_RADIUS);
  });

  it("zap flashes for two frames, and never under reduced motion", () => {
    setPrefs({ reduceMotion: "off" });
    const h = host();
    const v = new VfxPool(h);
    castSpell(v, "zap", 9, 12, "player");
    for (let f = 0; f < 5; f++) v.update(1 / 60);
    expect(h.flashes.filter((a) => a > 0)).toHaveLength(2);
    expect(h.flashes[h.flashes.length - 1]).toBe(0);

    setPrefs({ reduceMotion: "on" });
    const h2 = host();
    const v2 = new VfxPool(h2);
    castSpell(v2, "zap", 9, 12, "player");
    castSpell(v2, "fireball", 9, 12, "player");
    for (let f = 0; f < 30; f++) v2.update(1 / 60);
    expect(h2.flashes.every((a) => a === 0)).toBe(true);
  });

  it("the whole screen flashes at most twice a second, however many Zaps and Comets land", () => {
    setPrefs({ reduceMotion: "off" });
    const h = host();
    const v = new VfxPool(h);
    for (let f = 0; f < 120; f++) {
      if (f % 6 === 0) castSpell(v, "zap", 9, 12, f % 12 ? "enemy" : "player"); // ten a second
      if (f % 40 === 20) v.flash(0.25, 2);
      v.update(1 / 60);
    }
    const starts = h.flashes.filter((a, i) => a > 0 && !(h.flashes[i - 1] > 0)).length;
    expect(starts).toBeGreaterThan(1);
    expect(starts).toBeLessThanOrEqual(4); // two seconds
  });

  it("fireball shakes on impact, not at cast", () => {
    const h = host();
    const v = new VfxPool(h);
    castSpell(v, "fireball", 9, 12, "player");
    v.update(0.1);
    expect(h.shakes).toHaveLength(0);
    for (let f = 0; f < 20; f++) v.update(1 / 60);
    expect(h.shakes).toHaveLength(1);
  });

  it("the Comet's landing kicks the camera once, a third less than it used to (0.8), and still the hardest of the spells", async () => {
    const { cometImpact } = await import("./comet");
    const kick = (land: (v: VfxPool) => void): number[] => {
      const h = host();
      const v = new VfxPool(h);
      land(v);
      for (let f = 0; f < 40; f++) v.update(1 / 60);
      return h.shakes;
    };
    const [comet, ...more] = kick((v) => cometImpact(v, 9, 12, spellRadius("comet")));
    expect(more).toHaveLength(0);
    expect(comet).toBeLessThanOrEqual(0.8 * (2 / 3) + 0.005);
    expect(comet).toBeGreaterThan(Math.max(...kick((v) => castSpell(v, "fireball", 9, 12, "player"))));
  });

  it("every spell's picture lands within 0.15 s of its cast, as its hit shows (the battle applies it at the cast)", async () => {
    const { ARROW_FLIGHT, FIREBALL_FALL, SPELL_LAND_MAX, spellLandDelay } = await import("../../spellTiming");
    expect(FIREBALL_FALL).toBeGreaterThanOrEqual(0.12);
    expect(FIREBALL_FALL).toBeLessThanOrEqual(SPELL_LAND_MAX);
    expect(ARROW_FLIGHT).toBeGreaterThanOrEqual(0.12);
    expect(SPELL_LAND_MAX).toBeLessThanOrEqual(0.15);
    for (const id of Object.keys(CARDS) as CardId[]) {
      if (getCard(id).kind !== "spell" || id === "comet") continue; // the Comet's blast is delayed by the battle itself
      const v = new VfxPool(host());
      const ring: number[] = [];
      const lands: number[] = [];
      const mark = v.mark.bind(v);
      v.mark = (kind, x, y, r, opts) => {
        ring.push(opts.delay ?? 0);
        mark(kind, x, y, r, opts);
      };
      const emit = v.emitWorld.bind(v);
      v.emitWorld = (preset, x, y, z, opts) => {
        if (preset === "fire-core" || preset === "dust-kick") lands.push(opts?.delay ?? 0);
        emit(preset, x, y, z, opts);
      };
      castSpell(v, id, 9, 12, "player");
      // The area's mark comes the moment the picture lands.
      expect(ring[0], id).toBe(spellLandDelay(id));
      expect(ring[0], id).toBeLessThanOrEqual(SPELL_LAND_MAX);
      if (lands.length) {
        // The first blow lands within the limit; an arrow volley's last drop follows within 0.3 s.
        expect(Math.min(...lands), id).toBeLessThanOrEqual(SPELL_LAND_MAX);
        expect(Math.max(...lands), id).toBeLessThanOrEqual(0.3);
      }
    }
    // A King's Salvo shot is a fireball too: it falls as fast.
    const v = new VfxPool(host());
    const cores: number[] = [];
    const emit = v.emitWorld.bind(v);
    v.emitWorld = (preset, x, y, z, opts) => {
      if (preset === "fire-core") cores.push(opts?.delay ?? 0);
      emit(preset, x, y, z, opts);
    };
    castSpell(v, "fireball", 9, 12, "enemy", { salvo: true });
    expect(cores).toEqual([FIREBALL_FALL]);
  });

  it("the freeze's ice stands within 0.5 s and sinks away with the freeze", () => {
    expect(domeGrow(0)).toBeCloseTo(0);
    expect(domeGrow(0.5)).toBeCloseTo(1);
    expect(Math.max(...[0.2, 0.3, 0.4].map(domeGrow))).toBeGreaterThan(1); // overshoot
    expect(domeAlpha(1, 4)).toBe(1);
    expect(domeAlpha(4, 4)).toBe(0);
    const v = new VfxPool(host());
    castSpell(v, "freeze", 9, 12, "player");
    expect(v.domes.active).toBe(1);
    for (let f = 0; f < 300; f++) v.update(1 / 60);
    expect(v.domes.active).toBe(0);
  });

  it("the ice never stands in front of a frozen troop: only ankle-high shards inside the ring, the tall ones on it", () => {
    const all = iceCrystals();
    expect(all.length).toBeGreaterThan(40);
    for (const [x, z, h] of all) {
      const d = Math.hypot(x, z);
      expect(d).toBeLessThanOrEqual(1);
      if (d < 0.8) expect(h).toBeLessThanOrEqual(ICE_INNER);
      else expect(h).toBeLessThanOrEqual(ICE_TALL);
    }
    expect(ICE_INNER).toBeLessThanOrEqual(0.4);
    // It grows from the middle outward.
    const turns = [...all].sort((a, b) => Math.hypot(a[0], a[1]) - Math.hypot(b[0], b[1])).map((c) => c[5]);
    expect(turns).toEqual([...turns].sort((a, b) => a - b));
  });

  it("a fire opens and clears: every ball of a Fireball or a Comet is half gone within 0.3 s of the hit", async () => {
    const { BLAST_EATEN } = await import("./spellStage");
    const { cometImpact } = await import("./comet");
    const { FIREBALL_FALL } = await import("../../spellTiming");
    const v = new VfxPool(host());
    const balls: Array<{ delay: number; life: number; heat: number }> = [];
    const ball = v.stage.ball.bind(v.stage);
    v.stage.ball = (b) => {
      balls.push({ delay: b.delay, life: b.life, heat: b.heat });
      ball(b);
    };
    const clears = (hit: number): void => {
      expect(balls.length).toBeGreaterThan(10);
      for (const b of balls) expect(b.life * BLAST_EATEN[0], "starts to open").toBeLessThan(0.12);
      // The dust that rolls away outside the blast covers nobody.
      for (const b of balls.filter((b) => b.heat > 0)) expect(b.delay - hit + (b.life * (BLAST_EATEN[0] + BLAST_EATEN[1])) / 2, "half of it gone").toBeLessThan(0.3);
      balls.length = 0;
    };
    castSpell(v, "fireball", 9, 12, "player");
    clears(FIREBALL_FALL);
    cometImpact(v, 9, 12, 2, [], "player");
    clears(0);
  });

  it("reset clears everything in flight", () => {
    const h = host();
    const v = new VfxPool(h);
    castSpell(v, "freeze", 9, 12, "player");
    v.emit("smoke-column", 9, 12);
    v.update(1 / 60);
    v.reset();
    v.update(1 / 60);
    expect(v.add.count + v.alpha.count).toBe(0);
    expect(v.domes.active).toBe(0);
    expect(v.add.mesh.visible || v.alpha.mesh.visible).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// Toy Tournament (art bible 5 and 8): the bloom contract, puffs, stars,
// team rings, modelled projectiles and the damage numbers' merge and stack.
// ---------------------------------------------------------------------------

describe("bloom contract and toon FX", () => {
  it("only cores and sparks carry hdr above 1; flames, rings and puffs stay under", async () => {
    const { HOT_PRESETS, PLAIN_HDR_MAX } = await import("./presets");
    const over: string[] = [];
    for (const name of PRESET_NAMES) {
      for (const L of PRESETS[name]) {
        const hdr = Math.max(L.hdr0 ?? 1, L.hdr1 ?? L.hdr0 ?? 1);
        if (hdr <= PLAIN_HDR_MAX) continue;
        // A hot layer must be additive, belong to a core/spark preset and be small.
        if (!HOT_PRESETS.has(name) || L.pool !== "add") over.push(`${name}:${L.cell}`);
        else expect(Math.max(min(L.size0), min(L.size1)), name).toBeLessThanOrEqual(1.0);
        expect(hdr, name).toBeLessThanOrEqual(2.4);
      }
    }
    expect(over).toEqual([]);
  });

  it("puffs are toon clouds in a colour, never opaque white", async () => {
    const { SMOKE_CELLS } = await import("./atlas");
    const hsl = { h: 0, s: 0, l: 0 };
    for (const name of PRESET_NAMES) {
      for (const L of PRESETS[name]) {
        const cells = typeof L.cell === "number" ? [L.cell] : L.cell;
        if (!cells.some((c) => SMOKE_CELLS.includes(c))) continue;
        expect(L.pool, name).toBe("alpha");
        new THREE.Color(L.color0).getHSL(hsl, THREE.SRGBColorSpace);
        // Light puffs (snowy frost) are see-through; nothing is an opaque white blob.
        if (hsl.l > 0.8) expect(L.alpha0 ?? 1, name).toBeLessThanOrEqual(0.6);
        expect(hsl.l, name).toBeLessThan(0.9);
      }
    }
  });

  it("single-target impact puffs stay at or under 1.2 tiles", async () => {
    const { IMPACT_PUFF_MAX } = await import("./presets");
    const sizes: number[] = [];
    const sp = {
      spawn: (_k: PoolKind, s: ParticleSpec) => sizes.push(Math.max(s.size0, s.size1)),
      rand: Math.random,
      scale: () => 1,
    };
    for (const name of ["dust", "dust-kick", "hit-dust"]) emitPreset(sp, name, 0, 0, 0, { radius: 1.3 });
    expect(Math.max(...sizes)).toBeLessThanOrEqual(IMPACT_PUFF_MAX);
  });

  // Round 12: a blow is a pop shaped like the weapon and a piece or two that
  // bounce, not a handful of beads.
  it("a melee blow draws its own shape and 1 to 4 bouncing pieces; heavier blows are bigger", async () => {
    const { CELL } = await import("./atlas");
    const { contact } = await import("./hits");
    const { MODE_BOUNCE } = await import("../../particles");
    const shape = { cut: CELL.SLASH, crush: CELL.POW, pierce: CELL.SLASH, claw: CELL.CLAW, bite: CELL.CHOMP } as const;
    const widest: number[] = [];
    for (const w of [1, 2, 3, 4] as const) {
      for (const kind of ["cut", "crush", "pierce", "claw", "bite"] as const) {
        const v = new VfxPool(host());
        const got: ParticleSpec[] = [];
        v.spawn = (_k, p) => void got.push({ ...p });
        const b = { fx: v, byId: new Map() } as unknown as Parameters<typeof contact>[0];
        contact(b, v, { kind, weight: w }, null, 9, 12, 9, 13.4);
        expect(got.some((p) => p.cell === shape[kind]), `${kind} ${w}`).toBe(true);
        const loose = got.filter((p) => p.mode === MODE_BOUNCE);
        expect(loose.length, `${kind} ${w}`).toBe(kind === "bite" ? 0 : w);
        // The pop itself is over in under a quarter second and hides no body for longer.
        for (const p of got) if (p.cell === CELL.POW || p.cell === CELL.SLASH) expect(p.life).toBeLessThan(0.25);
        if (kind === "crush") widest.push(Math.max(...got.filter((p) => p.cell === CELL.POW).map((p) => p.size1)));
      }
    }
    for (let i = 1; i < widest.length; i++) expect(widest[i]).toBeGreaterThan(widest[i - 1]);
  });

  it("however many fighters strike one body, it shows under three pops a second; a heavier blow always shows", async () => {
    const { CELL } = await import("./atlas");
    const { POP_GAP, contact } = await import("./hits");
    expect(1 / POP_GAP).toBeLessThan(3);
    const v = new VfxPool(host());
    let pops = 0;
    v.spawn = (_k, p) => void (pops += p.cell === CELL.CHOMP || p.cell === CELL.POW ? 1 : 0);
    const b = { fx: v, byId: new Map() } as unknown as Parameters<typeof contact>[0];
    const giant = { kind: "troop", radius: 0.8, flying: false } as unknown as Entity;
    // Fifteen nips a second for two seconds.
    for (let f = 0; f < 30; f++) {
      contact(b, v, { kind: "bite", weight: 1 }, giant, 9, 12, 9, 13);
      for (let i = 0; i < 4; i++) v.update(1 / 60);
    }
    expect(pops).toBeGreaterThanOrEqual(5);
    expect(pops).toBeLessThanOrEqual(6);
    pops = 0;
    contact(b, v, { kind: "crush", weight: 4 }, giant, 9, 12, 9, 13);
    expect(pops).toBeGreaterThan(0);
  });

  it("only the small core of a pop is hot, and nothing sprays rays out of a point", async () => {
    const { CELL } = await import("./atlas");
    const { contact, shotImpact } = await import("./hits");
    const { projectileStyle } = await import("../../projectiles");
    const v = new VfxPool(host());
    const got: Array<{ kind: PoolKind; p: ParticleSpec }> = [];
    v.spawn = (kind, p) => void got.push({ kind, p: { ...p } });
    const b = { fx: v, byId: new Map() } as unknown as Parameters<typeof contact>[0];
    contact(b, v, { kind: "cut", weight: 4 }, null, 9, 12, 9, 13.4);
    for (const id of ["musketeer", "wizard", "archers", "electro-wizard", "ice-wizard", "witch", "executioner", "minions", "royal-giant", "kite-flyer", "lamp-keeper"] as CardId[]) {
      const n = got.length;
      shotImpact(b, v, projectileStyle(id, "troop"), 0, 1, 0, 0, -1, 1.2);
      expect(got.length, id).toBeGreaterThan(n + 1);
    }
    for (const { kind, p } of got) {
      const lum = 0.2126 * p.r0 + 0.7152 * p.g0 + 0.0722 * p.b0;
      if (kind === "alpha") expect(lum).toBeLessThanOrEqual(1.0001);
      else expect(p.cell === CELL.SOFT ? p.size0 : p.size1 * 0.14).toBeLessThanOrEqual(1.05); // a core, or a cut's thin middle
      expect(p.cell).not.toBe(CELL.STREAK);
    }
  });

  // Round 10 review: an electric hit threw thin streaks out of one point,
  // which read for an instant as a small white starburst. Every burst that
  // flies out of one point is round beads now; streaks only ever trail a
  // moving thing (a fireball's shards, a collapse's grit), never a spray.
  it("an electric burst (zap, a broken war machine) throws round spark beads, never a spray of streaks", async () => {
    const { CELL } = await import("./atlas");
    const { PRESETS } = await import("./presets");
    for (const name of ["zap-sparks", "spark-burst", "crit"]) {
      const cells: number[] = [];
      emitPreset({ spawn: (_k, s) => void cells.push(s.cell), rand: Math.random, scale: () => 1 }, name, 0, 0, 0);
      expect(cells.length, name).toBeGreaterThan(0);
      expect(cells.filter((c) => c === CELL.STREAK), name).toEqual([]);
      expect(cells.filter((c) => c === CELL.SPARK).length, name).toBeGreaterThanOrEqual(4);
    }
    // The older spark spray (a bolt's or an arrow's end, a tower's fall): round hot dots only.
    const { emitSparks } = await import("./effects");
    const v = new VfxPool(host());
    const sprayed: number[] = [];
    v.spawn = (_pool, sp) => void sprayed.push(sp.cell);
    emitSparks({ fx: v } as unknown as Parameters<typeof emitSparks>[0], 9, 12, 1.3, 18, 6, 1.55, 0xd8f6ff, 0.12, 0.7);
    expect(sprayed.length).toBeGreaterThan(3);
    expect(sprayed.every((c) => c === CELL.EMBER)).toBe(true);
    // No preset sprays streaks out of a point in every direction.
    const sprays = Object.entries(PRESETS).flatMap(([name, layers]) =>
      layers.filter((L) => L.cell === CELL.STREAK && L.dir === "sphere").map(() => name),
    );
    expect(sprays).toEqual([]);
  });

  it("dust in the air takes the arena's one dust colour, and clods its earth", () => {
    const got: Array<readonly [number, number]> = [];
    const sp = {
      spawn: (_k: PoolKind, s: ParticleSpec) => got.push([s.r0, s.g0]),
      rand: Math.random,
      scale: () => 1,
      dustColor: () => 0x00ff00,
      floorColor: () => 0xff0000,
    };
    for (const name of ["dust", "hit-dust", "tower-dust", "dust-kick"]) {
      got.length = 0;
      emitPreset(sp, name, 0, 0, 0);
      expect(got.some(([r, g]) => r === 0 && g > 0.5), name).toBe(true);
      expect(got.some(([r, g]) => r > 0.5 && g === 0), name).toBe(false);
    }
    got.length = 0;
    emitPreset(sp, "earth-burst", 0, 0, 0);
    expect(got.some(([r, g]) => r > 0.5 && g === 0)).toBe(true);
  });

  it("screen flashes never pass 0.25", async () => {
    const { FX_MAX_FLASH } = await import("./pool");
    setPrefs({ reduceMotion: "off" });
    const h = host();
    const v = new VfxPool(h);
    v.flash(1, 2);
    castSpell(v, "zap", 9, 12, "player");
    for (let f = 0; f < 5; f++) v.update(1 / 60);
    expect(Math.max(...h.flashes)).toBeLessThanOrEqual(FX_MAX_FLASH);
    expect(FX_MAX_FLASH).toBeLessThanOrEqual(0.25);
  });

  it("every spell's area mark wears a line in the caster's team colour at the true radius", async () => {
    const { fxTeamColor } = await import("./spells");
    for (const side of ["player", "enemy"] as const) {
      for (const id of Object.keys(CARDS) as CardId[]) {
        const card = getCard(id);
        if (card.kind !== "spell" || id === "comet") continue;
        const v = new VfxPool(host());
        const marks: Array<{ r: number; team?: number; teamLife?: number }> = [];
        const mark = v.mark.bind(v);
        v.mark = (kind, x, y, r, opts) => {
          marks.push({ r, team: opts.team, teamLife: opts.teamLife });
          mark(kind, x, y, r, opts);
        };
        castSpell(v, id, 9, 12, side);
        expect(marks.length, `${id} ${side}`).toBeGreaterThanOrEqual(1);
        expect(marks[0].r, id).toBe(spellRadius(id));
        expect(marks[0].team, id).toBe(fxTeamColor(side));
        // A lasting spell keeps its line for as long as it works.
        const lasts = Math.max(card.rageSeconds, id === "freeze" ? card.stunSeconds : 0);
        if (lasts) expect(marks[0].teamLife, id).toBeGreaterThanOrEqual(lasts);
      }
    }
    expect(fxTeamColor("player")).not.toBe(fxTeamColor("enemy"));
    // The line itself ends at the true radius, about 2 px wide on a phone.
    const { MARK_VERT_FRAG, TEAM_LINE } = await import("./spellStage");
    expect(TEAM_LINE).toBeGreaterThanOrEqual(0.08);
// The line ends exactly at the radius whatever its width; Rage's is twice as broad.
    expect(MARK_VERT_FRAG[1]).toContain("line((d - 1.0) * R + half1, half1 - px * 0.5, px)");
    expect(MARK_VERT_FRAG[1]).toContain(`kind < 4.5 ? ${TEAM_LINE.toFixed(3)} : ${(TEAM_LINE / 2).toFixed(3)}`);
  });

  it("the Comet's crater wears its caster's line at the true radius too", async () => {
    const { cometImpact } = await import("./comet");
    const { fxTeamColor } = await import("./spells");
    const v = new VfxPool(host());
    const marks: Array<{ kind: string; r: number; team?: number }> = [];
    const mark = v.mark.bind(v);
    v.mark = (kind, x, y, r, opts) => {
      marks.push({ kind, r, team: opts.team });
      mark(kind, x, y, r, opts);
    };
    cometImpact(v, 9, 12, 2, [], "enemy");
    expect(marks[0]).toEqual({ kind: "comet", r: 2, team: fxTeamColor("enemy") });
  });

  it("no mark, ball or crystal draws a colour over 1, and a pool of light never more than doubles what is under it", async () => {
    const { LIGHT_MAX, glsl } = await import("./spellStage");
    expect(LIGHT_MAX).toBeLessThanOrEqual(1);
    expect(glsl(0xffffff, 3)).toBe("vec3(1.000,1.000,1.000)");
    const v = new VfxPool(host());
    v.stage.light(0, 0, 0, 3, 0xffffff, 9, 1);
    const rec = v.stage.lights.mesh.geometry.getAttribute("a2");
    expect(rec.getX(0)).toBeCloseTo(LIGHT_MAX);
    // The light multiplies what is drawn (dst * (1 + light)): dark things stay dark.
    const m = v.stage.lights.mesh.material;
    expect([m.blendSrc, m.blendDst]).toEqual([THREE.DstColorFactor, THREE.OneFactor]);
  });

  it("the falling rock's glowing seams never cross each other, however it tumbles", async () => {
    const { bandSeams } = await import("./comet");
    const { buildCometRock } = await import("../../characters3d");
    const rock = buildCometRock(0.8);
    bandSeams(rock);
    const seams = rock.children.filter((c) => c.name === "comet-vein");
    expect(seams.length).toBe(3);
    // Side by side along one axis, in parallel planes, further apart than they are thick.
    const at = seams.map((s) => s.position.z).sort((a, b) => a - b);
    for (const s of seams) expect(Math.hypot(s.rotation.x, s.rotation.y, s.position.x, s.position.y)).toBe(0);
    for (let i = 1; i < at.length; i++) expect(at[i] - at[i - 1]).toBeGreaterThan(0.8 * 0.06 * 4);
  });

  it("nothing in a spell beats faster than three times a second", async () => {
    const { MARK_VERT_FRAG } = await import("./spellStage");
    const frag = MARK_VERT_FRAG[1];
    // Every sine over the age of a mark, in radians a second...
    const beats = [...frag.matchAll(/sin\(age \* ([\d.]+)/g)].map((m) => Number(m[1]) / (Math.PI * 2));
    // ...and the Comet's target ring, which quickens as it falls: age * (a + b t) turns at a + 2 b at the end.
    const quickens = [...frag.matchAll(/sin\(age \* \(([\d.]+) \+ ([\d.]+) \* t\)\)/g)].map((m) => (Number(m[1]) + 2 * Number(m[2])) / (Math.PI * 2));
    expect(quickens).toHaveLength(1);
    beats.push(...quickens);
    expect(beats.length).toBe([...frag.matchAll(/sin\(age/g)].length);
    for (const hz of beats) expect(hz).toBeLessThan(3);
  });

  it("the spell ring's inner rim is a cream under the bloom threshold, and its fill is faint", async () => {
    const { RING_RIM, linearLuminance } = await import("./decals");
    expect(linearLuminance(RING_RIM)).toBeLessThan(0.85);
    const layer = new DecalLayer({ value: 0 });
    const frag = (layer.mesh.material as THREE.ShaderMaterial).fragmentShader;
    expect(frag).not.toMatch(/mix\(col, vec3\(1\.0\), w\)/);
    const rim = new THREE.Color(RING_RIM);
    expect(frag).toContain(`vec3(${rim.r.toFixed(4)}, ${rim.g.toFixed(4)}, ${rim.b.toFixed(4)})`);
  });

  it("the falling fireball's tail is one flame (balls of fire that overlap) gone soon after impact; its glow stays under the threshold", async () => {
    const { CELL } = await import("./atlas");
    const { FIREBALL_FALL, COMET_GLOW_HDR, COMET_CORE_HDR } = await import("./spells");
    const { RIBBON_LINGER } = await import("./presets");
    expect(COMET_GLOW_HDR).toBeLessThanOrEqual(1);
    expect(COMET_CORE_HDR).toBeLessThanOrEqual(2.4);
    for (const scale of [1, 0.75, 0.5]) {
      q.scale = scale;
      const v = new VfxPool(host());
      const tail: Array<{ x: number; y: number; z: number; size: number; delay: number; end: number }> = [];
      const glows: Array<{ lum: number; size: number; cell: number }> = [];
      const ball = v.stage.ball.bind(v.stage);
      v.stage.ball = (b) => {
        // The tail burns while the fireball falls; the blast's balls come with the hit.
        if (b.delay < FIREBALL_FALL - 1e-6) tail.push({ x: b.x, y: b.y, z: b.z, size: 2 * b.size1, delay: b.delay, end: b.delay + b.life });
        ball(b);
      };
      const spawn = v.spawn.bind(v);
      v.spawn = (pool, s) => {
        if (pool === "add" && s.delay === 0 && s.life === FIREBALL_FALL) glows.push({ lum: 0.2126 * s.r0 + 0.7152 * s.g0 + 0.0722 * s.b0, size: s.size0, cell: s.cell });
        spawn(pool, s);
      };
      castSpell(v, "fireball", 9, 12, "player");
      tail.sort((a, b) => a.delay - b.delay);
      expect(tail.length).toBeGreaterThanOrEqual(8);
      for (let i = 1; i < tail.length; i++) {
        const gap = Math.hypot(tail[i].x - tail[i - 1].x, tail[i].y - tail[i - 1].y, tail[i].z - tail[i - 1].z);
        expect(gap, `scale ${scale}`).toBeLessThan(tail[i].size);
      }
      for (const p of tail) expect(p.end).toBeLessThanOrEqual(FIREBALL_FALL + RIBBON_LINGER + 0.08);
      // The comet's glow halo is under the threshold; only its small core is over it.
      const glow = glows.find((g) => g.cell === CELL.SOFT)!;
      const core = glows.find((g) => g.cell === CELL.EMBER)!;
      expect(glow.lum).toBeLessThanOrEqual(0.9);
      expect(core.lum).toBeGreaterThan(1);
      expect(core.lum).toBeLessThan(1.4);
    }
  });

  it("zap bolts are electric blue under the threshold and stay inside the spell's radius", async () => {
    const { MODE_SEGMENT } = await import("../../particles");
    const { CELL } = await import("./atlas");
    const r = spellRadius("zap");
    for (const [x, y] of [[9, 12], [4, 20], [14, 7]]) {
      const v = new VfxPool(host());
      const out: string[] = [];
      const w = { x: x - 9, z: y - 16 };
      let cores = 0;
      const spawn = v.spawn.bind(v);
      v.spawn = (pool, s) => {
        if (s.mode === MODE_SEGMENT) {
          for (const e of [-0.5, 0.5]) {
            const d = Math.hypot(s.x + s.vx * e - w.x, s.z + s.vz * e - w.z);
            if (d > r + 1e-6) out.push(d.toFixed(2));
          }
          if (s.cell === CELL.WIRE) cores++;
          expect(0.2126 * s.r0 + 0.7152 * s.g0 + 0.0722 * s.b0).toBeLessThan(0.9);
          expect(s.b0, "blue, not white").toBeGreaterThan(s.r0 * 1.3);
          // Added light is only ever the soft halo; the strokes keep their own colour on any floor.
          expect(pool === "add").toBe(s.cell === CELL.SOFT);
        }
        spawn(pool, s);
      };
      castSpell(v, "zap", x, y, "player");
      expect(cores).toBeGreaterThan(5);
      expect(out).toEqual([]);
    }
  });

  it("a fireball scorch is a warm brown leaning toward the floor, never a near-black hole", async () => {
    const { SCORCH_ALPHA, scorchColor, linearLuminance } = await import("./decals");
    const v = new VfxPool(host());
    const colors: number[] = [];
    const alphas: number[] = [];
    const add = v.decals.add.bind(v.decals);
    v.decals.add = (kind, wx, wz, r, now, o) => {
      if (kind === "scorch") {
        colors.push(o?.color ?? 0xffffff);
        alphas.push(o?.alpha ?? 1);
      }
      return add(kind, wx, wz, r, now, o);
    };
    castSpell(v, "fireball", 9, 12, "player");
    expect(colors).toEqual([scorchColor(v.floorColor())]);
    expect(alphas[0]).toBe(SCORCH_ALPHA);
    expect(SCORCH_ALPHA).toBeLessThanOrEqual(0.75);
    const hsl = { h: 0, s: 0, l: 0 };
    for (const dust of [0xc9b99c, 0xd6b25e, 0x9aa7b8, 0x6f8f4a]) {
      const c = scorchColor(dust);
      new THREE.Color(c).getHSL(hsl, THREE.SRGBColorSpace);
      expect(hsl.l, dust.toString(16)).toBeGreaterThan(0.15); // not near-black
      expect(hsl.l, dust.toString(16)).toBeLessThan(0.4); // still a burn
      expect(linearLuminance(c)).toBeLessThan(0.2);
    }
  });
});

describe("modelled projectiles", () => {
  it("the fireball is a hot core in flame petals: no cone primitive, core above the bloom threshold", async () => {
    const { buildProjectileView } = await import("./effects");
    const { projectileStyle } = await import("../../projectiles");
    for (const id of ["wizard", "baby-dragon", "firecracker"] as CardId[]) {
      const view = buildProjectileView(projectileStyle(id, "troop"));
      let cones = 0;
      let core: THREE.Mesh | null = null;
      view.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        if (m.geometry.type === "ConeGeometry") cones++;
        if (m.name === "core") core = m;
      });
      expect(cones, id).toBe(0);
      expect(core, id).not.toBeNull();
      const c = ((core as unknown as THREE.Mesh).material as THREE.MeshBasicMaterial).color;
      const lum = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
      expect(lum, id).toBeGreaterThan(1);
      // Only just over: an orange glow, not a white bloom star over its petals.
      expect(lum, id).toBeLessThan(1.3);
      expect(view.getObjectByName("petals"), id).toBeDefined();
      // The core is small next to the petals, so they read round it.
      const coreR = (core as unknown as THREE.Mesh).geometry.boundingSphere ?? ((core as unknown as THREE.Mesh).geometry.computeBoundingSphere(), (core as unknown as THREE.Mesh).geometry.boundingSphere!);
      const petals = view.getObjectByName("petals") as THREE.Mesh;
      petals.geometry.computeBoundingBox();
      const pb = petals.geometry.boundingBox!;
      expect(coreR.radius * 2, id).toBeLessThan(0.5 * Math.max(pb.max.x - pb.min.x, pb.max.y - pb.min.y));
    }
  });

  it("arrows carry fletching in one draw; every form builds", async () => {
    const { buildProjectileView } = await import("./effects");
    const { projectileStyle } = await import("../../projectiles");
    const arrow = buildProjectileView(projectileStyle("archers", "troop"));
    let meshes = 0;
    arrow.traverse((o) => (meshes += (o as THREE.Mesh).isMesh ? 1 : 0));
    expect(meshes).toBe(1);
    for (const id of ["musketeer", "electro-wizard", "ice-wizard", "witch", "cannon", "magic-archer", "princess", "lamp-keeper", "kite-flyer"] as CardId[]) {
      expect(buildProjectileView(projectileStyle(id, "troop")), id).toBeDefined();
    }
  });

  it("round 11: the Lamp Keeper's beam is a flat glowing streak; the Kite Flyer's shot is her kite (Classic) or his falcon (the Golden Age), one draw", async () => {
    const { buildProjectileView } = await import("./effects");
    const { projectileStyle } = await import("../../projectiles");
    const beam = projectileStyle("lamp-keeper", "troop");
    expect(beam.form).toBe("tracer");
    expect(beam.glow).toBe(true);
    const kite = projectileStyle("kite-flyer", "troop");
    expect(["kite", "falcon"]).toContain(kite.form);
    let meshes = 0;
    buildProjectileView(kite).traverse((o) => (meshes += (o as THREE.Mesh).isMesh ? 1 : 0));
    expect(meshes).toBe(1);
    for (const form of ["kite", "falcon"] as const) {
      const view = buildProjectileView({ ...kite, form });
      expect(view, form).toBeDefined();
    }
  });
});

describe("damage numbers merge and stack", () => {
  it("a second hit on the same target within 150 ms merges into one number", async () => {
    const { MERGE_WINDOW } = await import("./glyphs");
    const v = new VfxPool(host());
    v.popup(0, 1, 0, "160", 1, "#ffd23f");
    v.update(MERGE_WINDOW / 2);
    v.popup(0, 1, 0, "80", 1, "#ffd23f");
    expect(v.glyphs.live).toHaveLength(1);
    expect(v.glyphs.live[0].value).toBe(240);
    v.update(MERGE_WINDOW * 2);
    v.popup(0, 1, 0, "80", 1, "#ffd23f");
    expect(v.glyphs.live).toHaveLength(2);
  });

  it("with target ids, only hits on the same target merge (arrows on a packed group stay apart)", async () => {
    const { MERGE_WINDOW } = await import("./glyphs");
    const v = new VfxPool(host());
    // Two packed units, same spot on screen, hit on the same tick.
    v.popup(0, 1, 0, "48", 1, "#ffd23f", false, 7);
    v.popup(0.1, 1, 0, "48", 1, "#ffd23f", false, 8);
    expect(v.glyphs.live.map((p) => p.value)).toEqual([48, 48]);
    // The same target again inside the window merges, even after it moved a little.
    v.update(MERGE_WINDOW / 2);
    v.popup(0.7, 1, 0, "30", 1, "#ffd23f", false, 7);
    expect(v.glyphs.live.map((p) => [p.target, p.value]).sort()).toEqual([[7, 78], [8, 48]]);
    // Without ids (an older caller), the same spot still merges.
    const w = new VfxPool(host());
    w.popup(0, 1, 0, "10", 1, "#ffd23f");
    w.popup(0.1, 1, 0, "20", 1, "#ffd23f");
    expect(w.glyphs.live.map((p) => p.value)).toEqual([30]);
  });

  it("numbers on neighbouring targets stack instead of overlapping", async () => {
    const { stackLift } = await import("./glyphs");
    const { POPUP_LIFE, popupRise } = await import("../../popups");
    const v = new VfxPool(host());
    v.popup(0, 1, 0, "160", 1, "#ffd23f");
    v.update(0.2);
    v.popup(0.4, 1, 0, "80", 1, "#ffd23f"); // a different target, close by
    const [a, b] = v.glyphs.live;
    expect(b.lift).toBeGreaterThan(0);
    // For the rest of both lives the two never come closer than their heights allow.
    for (let t = 0; t <= POPUP_LIFE - 0.2; t += 0.02) {
      const ya = a.vy + a.lift + popupRise((t + 0.2) / POPUP_LIFE);
      const yb = b.vy + b.lift + popupRise(t / POPUP_LIFE);
      if (t + 0.2 < POPUP_LIFE - 0.15) expect(Math.abs(ya - yb)).toBeGreaterThanOrEqual(0.4 * (a.h + b.h) - 1e-6);
    }
    // Side by side with hardly a gap ("210 210" would read as 210210): one goes up.
    const near = a.w + a.h * 0.2;
    expect(stackLift([a], a.vx + near, a.vy, a.w, a.h, v.now, 1)).toBeGreaterThan(0);
    expect(stackLift([a], a.vx + a.w + a.h * 0.4, a.vy, a.w, a.h, v.now, 1)).toBe(0);
    // Far apart on screen: no lift needed.
    expect(stackLift(v.glyphs.live, 9, 1.3, 0.8, 1.25, v.now, 1)).toBe(0);
  });
});

describe("the smallest damage number", () => {
  it("still has digits 7 CSS px tall on a 320 px phone, and keeps its quiet size where there is room", async () => {
    const { DIGIT_INK, GLYPH_HEIGHT, MIN_DIGIT_PX, PHONE_POPUP_SCALE, readableScale } = await import("./glyphs");
    const { SMALL_HIT_SCALE } = await import("../../popups");
    const px = (width: number, sizeK: number): number => {
      const wpp = 19.6 / width; // the board's width in tiles, on a phone
      return (readableScale(SMALL_HIT_SCALE, sizeK, wpp) * sizeK * GLYPH_HEIGHT * DIGIT_INK) / wpp;
    };
    expect(MIN_DIGIT_PX).toBeGreaterThanOrEqual(7);
    for (const w of [320, 360, 390]) expect(px(w, PHONE_POPUP_SCALE), `${w}`).toBeGreaterThanOrEqual(6.99);
    expect(readableScale(SMALL_HIT_SCALE, 1, 19.6 / 600)).toBe(SMALL_HIT_SCALE);
    // The atlas's gold is this share of its cell: 96 px type in a 128 px cell, digits about 0.72 em tall.
    expect(DIGIT_INK).toBeCloseTo((96 * 0.72) / 128, 2);
  });
});

describe("damage numbers keep off the health bars, and only a few show", () => {
  /** A tower plate's bar in view space, about 3 units wide (a king's at TOWER_SCALE). */
  const BAR = { x0: -1.6, x1: 1.6, y0: 0.8, y1: 1.4 };

  it("a number's sweep runs from its ink at birth to the top of its rise", async () => {
    const { popupSweep, INK_HALF } = await import("./glyphs");
    const { popupRise } = await import("../../popups");
    const s = popupSweep(2, 1, 1.5, 1, 0.8);
    expect(s).toEqual({ x0: 1.25, x1: 2.75, y0: 1 - INK_HALF, y1: 1 + popupRise(1) * 0.8 + INK_HALF });
  });

  it("sideStep: no step when clear; else the nearest side of the bar that clears it", async () => {
    const { sideStep } = await import("./glyphs");
    const clearOf = { x0: 3, x1: 4, y0: 0, y1: 2 };
    expect(sideStep(clearOf, [BAR], 0.1, 6)).toBe(0);
    // Over the bar, a little right of its middle: steps right, just past its end.
    const over = { x0: -0.4, x1: 0.8, y0: 0.6, y1: 2.4 };
    const dx = sideStep(over, [BAR], 0.1, 6)!;
    expect(dx).toBeGreaterThan(0);
    expect(over.x0 + dx).toBeGreaterThanOrEqual(BAR.x1 + 0.1);
    expect(over.x0 + dx).toBeLessThan(BAR.x1 + 0.2);
    // A second bar just past that end: it goes the other way, past the first bar's left end.
    const next = { x0: 1.9, x1: 4, y0: 0.8, y1: 1.4 };
    const dx2 = sideStep(over, [BAR, next], 0.1, 6)!;
    expect(over.x1 + dx2).toBeLessThanOrEqual(BAR.x0 - 0.1);
    // Out of reach, or off screen: not shown.
    expect(sideStep(over, [BAR, next], 0.1, 1)).toBeNull();
    expect(sideStep(over, [BAR, next], 0.1, 6, { x0: -2, x1: 9 })).toBe(next.x1 + 0.1 - over.x0 + 1e-4);
  });

  it("a number born on a bar steps aside before it shows, and its merges keep the step", async () => {
    const { MERGE_WINDOW, popupSweep, INK_HALF } = await import("./glyphs");
    const v = new VfxPool(host());
    v.glyphs.keepOutSource = (out) => {
      out.push({ ...BAR });
      return undefined;
    };
    v.popup(0, 0.8, 0, "420", 1.3, "#ffd23f", false, 5); // a tower hit, born on its plate
    const [p] = v.glyphs.live;
    expect(p.dx).not.toBe(0);
    const sweep = popupSweep(p.vx, p.vy + p.lift, p.w, p.h, 1);
    const clear = sweep.x1 <= BAR.x0 || sweep.x0 >= BAR.x1 || sweep.y1 <= BAR.y0 || sweep.y0 >= BAR.y1;
    expect(clear).toBe(true);
    expect(INK_HALF).toBeGreaterThan(0.3);
    v.update(MERGE_WINDOW / 2);
    v.popup(0, 0.8, 0, "80", 1.3, "#ffd23f", false, 5);
    expect(v.glyphs.live).toHaveLength(1);
    expect(v.glyphs.live[0].value).toBe(500);
    expect(v.glyphs.live[0].dx).toBe(p.dx);
    // Without bars to keep off, numbers go where they are asked (as before).
    const w = new VfxPool(host());
    w.popup(0, 0.8, 0, "420", 1.3, "#ffd23f", false, 5);
    expect(w.glyphs.live[0].dx).toBe(0);
  });

  it("a number steps off a troop's head where there is room beside it, and is still shown where there is none (round 14)", async () => {
    const { HEAD_REACH, popupSweep } = await import("./glyphs");
    const HEAD = { x0: -0.5, x1: 0.5, y0: 0.5, y1: 2 };
    const v = new VfxPool(host());
    v.glyphs.keepOutSource = (_bars, heads) => {
      heads.push({ ...HEAD });
      return undefined;
    };
    v.popup(0, 0.8, 0, "600", 1.3, "#ffd23f", true, 5);
    const [p] = v.glyphs.live;
    const sweep = popupSweep(p.vx, p.vy + p.lift, p.w, p.h, 1);
    expect(sweep.x1 <= HEAD.x0 || sweep.x0 >= HEAD.x1).toBe(true);
    expect(Math.abs(p.dx!)).toBeLessThanOrEqual(HEAD_REACH);
    // In a crowd as wide as the board it stays where it was born: the hit is never kept from the child.
    const w = new VfxPool(host());
    w.glyphs.keepOutSource = (_bars, heads) => {
      heads.push({ ...HEAD, x0: -9, x1: 9 });
      return undefined;
    };
    w.popup(0, 0.8, 0, "600", 1.3, "#ffd23f", true, 5);
    expect(w.glyphs.live[0].dx).toBe(0);
  });

  it("only a few show at once: a lesser number waits out, a bigger one takes the least one's place", async () => {
    const { POPUP_SHOW_CAP, POPUP_TARGET_CAP, admit } = await import("./glyphs");
    expect(POPUP_SHOW_CAP).toBeLessThanOrEqual(4);
    const v = new VfxPool(host());
    for (let i = 0; i < 6; i++) v.popup(i * 3 - 8, 1, 0, String(105 - i), 1, "#ffd23f", false, 10 + i);
    // Four up; the two lesser ones that came later wait out.
    expect(v.glyphs.live).toHaveLength(POPUP_SHOW_CAP);
    expect(v.glyphs.live.map((p) => p.value)).toEqual([105, 104, 103, 102]);
    // A bigger hit takes the least one's place, and so does a tower hit (printed larger).
    v.popup(9, 1, 0, "300", 1, "#ffd23f", false, 30);
    expect(v.glyphs.live.map((p) => p.value)).toEqual([105, 104, 103, 300]);
    v.popup(-9, 1, 0, "90", 1.3, "#ffd23f", false, 31);
    expect(v.glyphs.live.map((p) => p.value)).toEqual([105, 104, 300, 90]);
    // Fading numbers no longer count.
    v.update(0.6);
    v.popup(-5, 1, 0, "50", 1, "#ffd23f", false, 40);
    expect(v.glyphs.live.some((p) => p.value === 50)).toBe(true);
    // One target: at most POPUP_TARGET_CAP at once.
    expect(POPUP_TARGET_CAP).toBe(2);
    const live = [
      { id: 1, vx: 0, vy: 0, lift: 0, birth: 0, value: 200, h: 1, w: 1, scale: 1, crit: false, color: "", target: 3 },
      { id: 2, vx: 0, vy: 0, lift: 1, birth: 0.2, value: 100, h: 1, w: 1, scale: 1, crit: false, color: "", target: 3 },
    ];
    expect(admit(live, 0.3, 1, 90, 3)).toEqual({ ok: false, drop: null });
    expect(admit(live, 0.3, 1, 150, 3)).toEqual({ ok: true, drop: live[1] });
    expect(admit(live, 0.3, 1, 90, 4)).toEqual({ ok: true, drop: null });
  });
});

describe("floor dust per look", () => {
  it("Classic dust is the lane dirt; the Golden Age court's is its own sand, never violet", async () => {
    const { floorDust } = await import("./pool");
    const { LOOKS, ISLAMIC_LOOKS } = await import("../../arenaLooks");
    const hsl = { h: 0, s: 0, l: 0 };
    for (const look of [...Object.values(LOOKS), ...Object.values(ISLAMIC_LOOKS)]) {
      new THREE.Color(floorDust(look)).getHSL(hsl, THREE.SRGBColorSpace);
      expect(hsl.l, look.id).toBeLessThanOrEqual(0.67);
      expect(hsl.s, look.id).toBeLessThanOrEqual(0.43);
    }
    new THREE.Color(floorDust(ISLAMIC_LOOKS.courtyard)).getHSL(hsl, THREE.SRGBColorSpace);
    expect(hsl.h * 360).toBeGreaterThan(25); // sandy, not lavender
    expect(hsl.h * 360).toBeLessThan(60);
  });

  it("the one dust every blow, landing, spell and falling tower raises is a light cloud: never white, never dark, the floor's own hue", async () => {
    const { airDust, floorDust } = await import("./pool");
    const { DUST_LIT } = await import("./spellStage");
    const { BLOOM } = await import("../post");
    const { LOOKS, ISLAMIC_LOOKS } = await import("../../arenaLooks");
    const a = { h: 0, s: 0, l: 0 };
    const b = { h: 0, s: 0, l: 0 };
    for (const look of [...Object.values(LOOKS), ...Object.values(ISLAMIC_LOOKS)]) {
      const c = new THREE.Color(airDust(look));
      const lum = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
      expect(lum, look.id).toBeGreaterThan(0.4);
      expect(lum * DUST_LIT, look.id).toBeLessThan(BLOOM.threshold - 0.02); // never glows, even on its lit side
      c.getHSL(a, THREE.SRGBColorSpace);
      new THREE.Color(floorDust(look)).getHSL(b, THREE.SRGBColorSpace);
      expect(Math.abs(a.h - b.h), look.id).toBeLessThan(0.03);
      expect(a.s, look.id).toBeGreaterThan(0.1);
    }
  });
});

// ---------------------------------------------------------------------------
// Spells you can see land on towers: bursts over the roof, a thicker Zap and
// enough pieces on the lowest graphics levels.
// ---------------------------------------------------------------------------

describe("spell hits on crown towers draw over the roof", () => {
  /** An enemy side tower at arena (3.5, 6.5): reach 1 tile, deck 2.4 up. */
  const TOWER = { x: 3.5, y: 6.5, reach: 1, deck: 2.4, top: 3.6, radius: 1.05 };

  interface Emit {
    preset: string;
    y: number;
    delay: number;
    push?: number;
  }
  function record(v: VfxPool): { emits: Emit[]; specs: Array<{ pool: PoolKind; s: ParticleSpec }> } {
    const emits: Emit[] = [];
    const specs: Array<{ pool: PoolKind; s: ParticleSpec }> = [];
    const emit = v.emitWorld.bind(v);
    v.emitWorld = (preset, x, y, z, opts) => {
      emits.push({ preset, y, delay: opts?.delay ?? 0, push: opts?.push });
      emit(preset, x, y, z, opts);
    };
    const spawn = v.spawn.bind(v);
    v.spawn = (pool, s) => {
      specs.push({ pool, s: { ...s } });
      spawn(pool, s);
    };
    return { emits, specs };
  }

  it("a Fireball cast on a tower lands on its roof: flames, embers and chips burst there, in front of it", async () => {
    const { ROOF_PUSH } = await import("./roof");
    const { FIREBALL_FALL } = await import("../../spellTiming");
    const v = new VfxPool(host());
    const { emits, specs } = record(v);
    castSpell(v, "fireball", 3.5, 6.5, "player", { towers: [TOWER] });
    for (const p of ["fire-core", "embers", "debris"]) {
      const e = emits.find((m) => m.preset === p)!;
      expect(e.y, p).toBeGreaterThanOrEqual(TOWER.deck);
      expect(e.push, p).toBe(ROOF_PUSH);
      expect(e.delay, p).toBe(FIREBALL_FALL);
    }
    // The flash and the short shock ring over the roof, as it lands.
    const ring = emits.find((m) => m.preset === "roof-ring")!;
    expect(ring.y).toBeGreaterThan(TOWER.deck);
    expect(ring.delay).toBe(FIREBALL_FALL);
    expect(emits.some((m) => m.preset === "flash" && m.y >= TOWER.deck && m.push === ROOF_PUSH)).toBe(true);
    // Every particle written over the roof is nudged by world units (a negative push).
    const roof = specs.filter((p) => p.s.y >= TOWER.deck && p.s.delay >= FIREBALL_FALL - 1e-9);
    expect(roof.length).toBeGreaterThan(10);
    for (const p of roof) expect(p.s.push).toBe(-ROOF_PUSH);
    // The comet falls onto the roof, not into the keep.
    const comet = specs.find((p) => p.pool === "add" && p.s.delay === 0 && p.s.life === FIREBALL_FALL)!;
    expect(comet.s.y + comet.s.vy * FIREBALL_FALL).toBeGreaterThanOrEqual(TOWER.deck);
  });

  it("on open ground nothing changes: the burst is on the floor, with no roof flash", () => {
    const v = new VfxPool(host());
    const { emits } = record(v);
    castSpell(v, "fireball", 9, 12, "player", { towers: [TOWER] }); // the tower is out of reach
    expect(emits.find((m) => m.preset === "fire-core")!.y).toBe(0);
    expect(emits.some((m) => m.preset === "roof-ring")).toBe(false);
    const w = new VfxPool(host());
    const r2 = record(w);
    castSpell(w, "fireball", 9, 12, "player");
    expect(r2.emits.map((m) => m.preset)).toEqual(emits.map((m) => m.preset));
  });

  it("a hit that only reaches a tower flashes over its roof; the burst stays where it was cast", () => {
    const v = new VfxPool(host());
    const { emits } = record(v);
    castSpell(v, "fireball", 3.5, 9.6, "player", { towers: [TOWER] }); // 3.1 tiles away: inside 2.5 + 1
    expect(emits.find((m) => m.preset === "fire-core")!.y).toBe(0);
    expect(emits.filter((m) => m.preset === "roof-ring")).toHaveLength(1);
  });

  it("every spell that hurts towers flashes over a roof it reaches; healing, rage and freeze do not", () => {
    for (const id of ["fireball", "zap", "arrows", "tornado", "skeleton-barrel"] as CardId[]) {
      const v = new VfxPool(host());
      const { emits } = record(v);
      castSpell(v, id, 3.5, 6.5, "player", { towers: [TOWER] });
      expect(emits.filter((m) => m.preset === "roof-ring").length, id).toBe(1);
    }
    for (const id of ["heal", "rage", "freeze"] as CardId[]) {
      const v = new VfxPool(host());
      const { emits } = record(v);
      castSpell(v, id, 3.5, 6.5, "player", { towers: [TOWER] });
      expect(emits.some((m) => m.preset === "roof-ring"), id).toBe(false);
    }
  });

  it("the roof's shock ring is short and in the spell's colour", async () => {
    const { ROOF_RING_LIFE } = await import("./roof");
    const { roofTint, ZAP_FLASH } = await import("./spells");
    expect(PRESETS["roof-ring"][0].life).toBe(ROOF_RING_LIFE);
    expect(ROOF_RING_LIFE).toBeLessThanOrEqual(0.35);
    expect(roofTint("zap")).toBe(ZAP_FLASH);
    expect(roofTint("fireball")).not.toBe(roofTint("zap"));
  });

  it("the Comet's blast lifts onto a roof it lands on, and flashes there", async () => {
    const { cometImpact } = await import("./comet");
    const { ROOF_PUSH } = await import("./roof");
    const v = new VfxPool(host());
    const { emits } = record(v);
    cometImpact(v, 3.5, 6.5, 2, [TOWER]);
    expect(emits.find((m) => m.preset === "fire-core")!.y).toBeGreaterThan(TOWER.deck);
    expect(emits.find((m) => m.preset === "fire-core")!.push).toBe(ROOF_PUSH);
    expect(emits.some((m) => m.preset === "roof-ring")).toBe(true);
    const w = new VfxPool(host());
    const open = record(w);
    cometImpact(w, 9, 16, 2);
    expect(open.emits.find((m) => m.preset === "fire-core")!.y).toBeLessThan(1);
    expect(open.emits.some((m) => m.preset === "roof-ring")).toBe(false);
  });

  it("the particle shader nudges a negative push by world units, flat roof rings too", () => {
    const v = new VfxPool(host());
    const vert = (v.alpha.mesh.material as THREE.ShaderMaterial).vertexShader;
    expect(vert).toContain("float push = aMisc.w >= 0.0 ? aMisc.w * size : -aMisc.w;");
    // Both branches (flat and facing the camera) apply it.
    expect(vert.match(/mv\.z \+= push;/g)).toHaveLength(2);
    // An emit's push option becomes that negative push on every particle.
    const got: number[] = [];
    emitPreset({ spawn: (_k, s) => got.push(s.push), rand: Math.random, scale: () => 1 }, "roof-ring", 0, 3, 0, { push: 2 });
    emitPreset({ spawn: (_k, s) => got.push(s.push), rand: Math.random, scale: () => 1 }, "embers", 0, 3, 0, { push: 2 });
    expect(got.every((p) => p === -2)).toBe(true);
  });

  it("the roof flash and ring are the same from the guest's flipped view (the nudge is toward whichever camera)", async () => {
    const { setViewSide } = await import("../common");
    const cast = (): Emit[] => {
      const v = new VfxPool(host());
      const { emits } = record(v);
      castSpell(v, "zap", 3.5, 6.5, "player", { towers: [TOWER] });
      return emits;
    };
    const host1 = cast();
    setViewSide("enemy");
    try {
      expect(cast()).toEqual(host1);
    } finally {
      setViewSide("player");
    }
  });
});

describe("a Zap you can see", () => {
  it("thick, crisp, longer-lived bolts and a short blue-white ground flash under the glow limit", async () => {
    const { MODE_GROUND, MODE_SEGMENT } = await import("../../particles");
    const { ZAP_FLASH_LIFE, ZAP_LIFE, ZAP_WIDTH_PX } = await import("./spells");
    const { CELL } = await import("./atlas");
    expect(ZAP_WIDTH_PX).toBeGreaterThanOrEqual(13);
    expect(ZAP_LIFE).toBeGreaterThanOrEqual(0.3);
    const h = host();
    const v = new VfxPool(h);
    const cores: ParticleSpec[] = [];
    const flashes: ParticleSpec[] = [];
    const spawn = v.spawn.bind(v);
    v.spawn = (pool, s) => {
      // The strokes only (dark edge, body, core), not the soft halo round them.
      if (pool === "alpha" && s.mode === MODE_SEGMENT && s.cell === CELL.WIRE) cores.push({ ...s });
      if (s.mode === MODE_GROUND && s.cell === CELL.SOFT && s.life === ZAP_FLASH_LIFE) flashes.push({ ...s, pool } as ParticleSpec & { pool: string });
      spawn(pool, s);
    };
    castSpell(v, "zap", 9, 12, "player");
    const wpp = v.worldPerPixel();
    // At this framing the floor (0.32 world units) is under that, so the
    // widest stroke is the edge of a main bolt's third segment: ZAP_WIDTH_PX
    // (it leaves the sky thin and slims again toward the ground).
    expect(0.32 / wpp).toBeLessThan(ZAP_WIDTH_PX);
    const widestPx = Math.max(...cores.map((s) => s.size0)) / wpp;
    expect(widestPx).toBeCloseTo(ZAP_WIDTH_PX, 6);
    // It keeps its shape as it goes: a stroke thins out, it never fades to a ghost.
    for (const c of cores) expect(c.a1).toBeGreaterThanOrEqual(0.6);
    for (const c of cores) expect(c.size1).toBeLessThan(c.size0 * 0.5);
    // Every core stays blue (blue well over red): never a pure-white stroke.
    for (const c of cores) expect(c.b0).toBeGreaterThan(c.r0 * 1.3);
    expect(Math.max(...cores.map((s) => s.life))).toBe(ZAP_LIFE);
    // The ground flash: blue-white (blue over red), short, laid over the floor
    // (normal blending: it tints a pale floor blue, never adds up to white),
    // and under the bloom threshold.
    expect(flashes).toHaveLength(1);
    const f = flashes[0] as ParticleSpec & { pool: string };
    expect(f.pool).toBe("alpha");
    expect(f.a0).toBeLessThan(1);
    expect(f.life).toBe(ZAP_FLASH_LIFE);
    expect(f.life).toBeLessThanOrEqual(0.2);
    expect(f.b0).toBeGreaterThan(f.r0);
    expect(0.2126 * f.r0 + 0.7152 * f.g0 + 0.0722 * f.b0).toBeLessThan(0.9);
  });

  it("on a tower the bolts strike its roof, in front of it", async () => {
    const { MODE_SEGMENT } = await import("../../particles");
    const { ROOF_PUSH } = await import("./roof");
    const v = new VfxPool(host());
    const segs: ParticleSpec[] = [];
    const spawn = v.spawn.bind(v);
    v.spawn = (pool, s) => {
      if (s.mode === MODE_SEGMENT) segs.push({ ...s });
      spawn(pool, s);
    };
    const king = { x: 9, y: 2.5, reach: 1.3, deck: 3, top: 4.4, radius: 1.41 };
    castSpell(v, "zap", 9, 2.5, "player", { towers: [king] });
    // The middle strike (and the re-strike) end on the deck, nudged past the keep.
    const onRoof = segs.filter((s) => s.push === -ROOF_PUSH);
    expect(onRoof.length).toBeGreaterThan(10);
    for (const s of onRoof) expect(s.y - Math.abs(s.vy) / 2).toBeGreaterThanOrEqual(king.deck - 1e-6);
  });

  it("over a roof it lays one flat blue-white flash, never a stack of glows that adds up to white", async () => {
    const { MODE_GROUND } = await import("../../particles");
    const { ZAP_FLASH_LIFE } = await import("./spells");
    const king = { x: 9, y: 2.5, reach: 1.3, deck: 3, top: 4.4, radius: 1.41 };
    const glows = (x: number, y: number): { billboard: number; flat: ParticleSpec[] } => {
      const v = new VfxPool(host());
      let billboard = 0;
      const flat: ParticleSpec[] = [];
      const emit = v.emitWorld.bind(v);
      v.emitWorld = (preset, wx, wy, wz, opts) => {
        if (preset === "flash" && wy >= king.deck) billboard++;
        emit(preset, wx, wy, wz, opts);
      };
      const spawn = v.spawn.bind(v);
      v.spawn = (pool, s) => {
        if (s.mode === MODE_GROUND && s.life === ZAP_FLASH_LIFE && s.y >= king.deck) flat.push({ ...s });
        spawn(pool, s);
      };
      castSpell(v, "zap", x, y, "player", { towers: [king] });
      return { billboard, flat };
    };
    const on = glows(9, 2.5);
    expect(on.billboard).toBe(0);
    expect(on.flat).toHaveLength(1);
    expect(0.2126 * on.flat[0].r0 + 0.7152 * on.flat[0].g0 + 0.0722 * on.flat[0].b0).toBeLessThan(0.9);
    // A Zap that only reaches the tower still flashes over its roof (the roof hit's glow).
    const near = glows(9, 5.6);
    expect(near.billboard).toBe(1);
    expect(near.flat).toHaveLength(0);
  });
});

describe("a Zap over a roof never adds up to white with the screen flash", () => {
  const king = { x: 9, y: 2.5, reach: 1.3, deck: 3, top: 4.4, radius: 1.41 };

  it("the roof's flash, sparks, landing glows, ring and chips wait out the two-frame screen flash; the bolts strike at once", async () => {
    const { MODE_SEGMENT } = await import("../../particles");
    const { ROOF_PUSH } = await import("./roof");
    const { ZAP_ROOF_DELAY, ZAP_SCREEN_FLASH, ZAP_SCREEN_FLASH_FRAMES } = await import("./spells");
    // Two frames of screen flash at 30 fps or faster end before the roof lights up.
    expect(ZAP_SCREEN_FLASH_FRAMES).toBe(2);
    expect(ZAP_ROOF_DELAY).toBeGreaterThanOrEqual(ZAP_SCREEN_FLASH_FRAMES / 30);
    expect(ZAP_ROOF_DELAY).toBeLessThanOrEqual(0.1);
    const h = host();
    const v = new VfxPool(h);
    const roof: Array<{ pool: PoolKind; s: ParticleSpec }> = [];
    const emits: Array<{ preset: string; delay: number }> = [];
    const emit = v.emitWorld.bind(v);
    v.emitWorld = (preset, x, y, z, opts) => {
      if (y >= king.deck) emits.push({ preset, delay: opts?.delay ?? 0 });
      emit(preset, x, y, z, opts);
    };
    const spawn = v.spawn.bind(v);
    v.spawn = (pool, s) => {
      if (s.push === -ROOF_PUSH) roof.push({ pool, s: { ...s } });
      spawn(pool, s);
    };
    castSpell(v, "zap", 9, 2.5, "player", { towers: [king] });
    v.update(0);
    // The screen flash is still the same two frames at the same lift.
    expect(h.flashes[0]).toBeCloseTo(ZAP_SCREEN_FLASH, 6);
    // Bolt segments strike the roof at once...
    const early = roof.filter((p) => p.s.delay < ZAP_ROOF_DELAY - 1e-9);
    expect(early.some((p) => p.s.mode === MODE_SEGMENT && p.s.delay === 0)).toBe(true);
    // ...and nothing else over the roof shows before the flash has passed.
    for (const p of early) expect(p.s.mode).toBe(MODE_SEGMENT);
    expect(roof.some((p) => p.s.mode !== MODE_SEGMENT)).toBe(true);
    for (const e of emits) expect(e.delay, e.preset).toBeGreaterThanOrEqual(ZAP_ROOF_DELAY);
    expect(emits.map((e) => e.preset)).toEqual(expect.arrayContaining(["zap-sparks", "roof-ring", "chips"]));
  });

  it("on a roof or in the open, every stroke has a solid dark blue edge under its body and its pale core", async () => {
    const { MODE_SEGMENT } = await import("../../particles");
    const { CELL } = await import("./atlas");
    const { ZAP_INK_ALPHA } = await import("./spells");
    expect(ZAP_INK_ALPHA).toBeGreaterThanOrEqual(0.85);
    for (const towers of [[king], []]) {
      const v = new VfxPool(host());
      const widths = new Map<number, number>();
      const spawn = v.spawn.bind(v);
      v.spawn = (pool, s) => {
        // The first strike's first segment, in the order it is drawn.
        if (pool === "alpha" && s.mode === MODE_SEGMENT && s.cell === CELL.WIRE) {
          expect(s.a0).toBeGreaterThanOrEqual(ZAP_INK_ALPHA);
          if (!widths.has(s.r0)) widths.set(s.r0, s.size0);
        }
        spawn(pool, s);
      };
      castSpell(v, "zap", 9, 2.5, "player", { towers });
      const w = [...widths.values()];
      expect(w).toHaveLength(3); // edge, body, core
      expect(w[0]).toBeGreaterThan(w[1]);
      expect(w[1]).toBeGreaterThan(w[2]);
    }
  });
});

describe("things painted in layers", () => {
  it("a bolt keeps its ink under its body under its core wherever the ring of slots stands when it strikes", () => {
    for (const scale of [1, 0.35]) {
      q.scale = scale;
      const cap = new VfxPool(host()).alpha.ring.cap;
      for (let start = 0; start < cap; start += 7) {
        const v = new VfxPool(host());
        for (let i = 0; i < start; i++) v.alpha.ring.alloc();
        const write = v.alpha.write.bind(v.alpha);
        const slots: { slot: number; blue: number; delay: number; width: number }[] = [];
        v.alpha.write = (s, now) => {
          const at = v.alpha.ring;
          write(s, now);
          const slot = ((at as unknown as { head: number }).head + at.cap - 1) % at.cap;
          if (s.cell === CELL.WIRE) slots.push({ slot, blue: s.b0, delay: s.delay, width: s.size0 });
        };
        castSpell(v, "zap", 9, 12, "player");
        // Three bolts, each written in one go: later always means higher.
        let bolt: typeof slots = [];
        const check = (): void => bolt.forEach((s, i) => i && expect(s.slot, `scale ${scale}, start ${start}`).toBe(bolt[i - 1].slot + 1));
        for (const s of slots) {
          if (bolt.length && s.delay !== bolt[0].delay) {
            check();
            bolt = [];
          }
          bolt.push(s);
        }
        check();
        expect(slots.length).toBeGreaterThan(60);
      }
    }
  });

  it("skipping to the first slot uploads what it wrote and counts no slot twice", () => {
    const { ring } = new VfxPool(host()).alpha;
    for (let i = 0; i < ring.cap - 3; i++) ring.alloc();
    ring.flush([]);
    ring.reserve(8);
    expect(ring.alloc()).toBe(0);
    expect(ring.count).toBe(ring.cap);
    const written = new Set<number>();
    const r = ring.flush([]);
    for (let j = 0; j < r.length; j += 2) for (let k = 0; k < r[j + 1]; k++) written.add(r[j] + k);
    expect(written.has(0)).toBe(true);
    ring.reserve(8); // room enough: nothing is skipped
    expect(ring.alloc()).toBe(1);
  });

  it("the whirlwind only lays a thin veil over the troops it holds: its solid side is drawn behind them", async () => {
    const { WHIRL_CLEAR, WHIRL_FRAG, WHIRL_TALL, WHIRL_VEIL, WHIRL_VERT } = await import("./whirl");
    expect(WHIRL_VEIL).toBeLessThanOrEqual(0.3);
    expect(WHIRL_CLEAR * WHIRL_TALL).toBeGreaterThan(2.4); // over any troop's head
    for (const golden of [false, true]) expect(WHIRL_FRAG(golden)).toContain(`mix(0.86, mix(${WHIRL_VEIL.toFixed(2)}, 0.42, high), vT.z)`);
    // The far side goes back along the view by its own height over the ground: no body stands behind that.
    expect(WHIRL_VERT).toContain("mv.z -= p.y * (1.0 - vT.z) * 0.96 / viewMatrix[1][2]");
  });

  it("a Heal floats one small heart up from each troop it helps, six at most", () => {
    const hearts = (helped: { x: number; y: number }[]): ParticleSpec[] => {
      const v = new VfxPool(host());
      const got: ParticleSpec[] = [];
      v.spawn = (_p, s) => void (s.cell === CELL.HEART && got.push({ ...s }));
      castSpell(v, "heal", 9, 20, "player", { helped });
      return got;
    };
    const crowd = Array.from({ length: 9 }, (_, i) => ({ x: 5 + i, y: 20 }));
    expect(hearts(crowd.slice(0, 2))).toHaveLength(2);
    expect(hearts(crowd)).toHaveLength(6);
    expect(hearts([])).toHaveLength(3);
    for (const h of hearts(crowd)) expect(h.size0).toBeLessThanOrEqual(1);
  });
});

describe("battle events reach the roof hits", () => {
  // A stub battle view: two enemy crown towers (by the player's spells) and
  // their roofs, as Battle3D reads them.
  function battle() {
    const e = (id: number, kind: string, side: string, x: number, y: number, radius: number) => ({ id, kind, side, x, y, radius, hp: 2000 });
    const entities = [e(1, "princess-tower", "enemy", 3.5, 6.5, 1), e(2, "king-tower", "enemy", 9, 2.5, 1.3)];
    const roofs: Record<number, { deck: number; top: number; radius: number }> = {
      1: { deck: 2.2, top: 3.4, radius: 1.05 },
      2: { deck: 3.0, top: 4.4, radius: 1.41 },
    };
    const v = new VfxPool(host());
    const emits: Array<{ preset: string; y: number; push?: number }> = [];
    const emit = v.emitWorld.bind(v);
    v.emitWorld = (preset, x, y, z, opts) => {
      emits.push({ preset, y, push: opts?.push });
      emit(preset, x, y, z, opts);
    };
    const b = {
      fx: v,
      byId: new Map(entities.map((x) => [x.id, x])),
      towerRoofOf: (id: number) => roofs[id] ?? null,
      hitStop: { punch: () => undefined },
      shakeCtl: { add: () => undefined },
    };
    return { b, v, emits };
  }

  it("a 'spell' event cast on an enemy tower flashes its ring over that tower's roof, nudged toward the camera", async () => {
    const { fxOnEvent, initFx } = await import("./effects");
    const { ROOF_PUSH } = await import("./roof");
    // Played through the pool the way the battle does (initFx installs it and its flush).
    for (const cardId of ["fireball", "arrows", "zap"] as CardId[]) {
      const h = host();
      const { b, emits } = battle();
      const full = Object.assign(b, { scene: h.scene, camera: h.camera, container: h.container });
      const v = initFx(full as unknown as Parameters<typeof initFx>[0]);
      const emit = v.emitWorld.bind(v);
      v.emitWorld = (preset, x, y, z, opts) => {
        emits.push({ preset, y, push: opts?.push });
        emit(preset, x, y, z, opts);
      };
      fxOnEvent(full as unknown as Parameters<typeof fxOnEvent>[0], { type: "spell", side: "player", cardId, x: 3.5, y: 6.5 });
      // The cast waits until the frame's events are all in; the pool's next update plays it.
      expect(emits.some((m) => m.preset === "roof-ring"), cardId).toBe(false);
      v.update(0);
      const ring = emits.filter((m) => m.preset === "roof-ring");
      expect(ring.length, cardId).toBeGreaterThanOrEqual(1);
      expect(ring[0].y, cardId).toBeGreaterThan(2.2);
      expect(ring[0].push, cardId).toBe(ROOF_PUSH);
    }
  });

  it("a spell on the player's own side never rings an enemy roof", async () => {
    const { fxOnEvent, initFx } = await import("./effects");
    const h = host();
    const { b, emits } = battle();
    const full = Object.assign(b, { scene: h.scene, camera: h.camera, container: h.container });
    const v = initFx(full as unknown as Parameters<typeof initFx>[0]);
    const emit = v.emitWorld.bind(v);
    v.emitWorld = (preset, x, y, z, opts) => {
      emits.push({ preset, y, push: opts?.push });
      emit(preset, x, y, z, opts);
    };
    // Cast by the enemy on its own towers' spot: they are its own, so no roof hit.
    fxOnEvent(full as unknown as Parameters<typeof fxOnEvent>[0], { type: "spell", side: "enemy", cardId: "fireball", x: 3.5, y: 6.5 });
    v.update(0);
    expect(emits.some((m) => m.preset === "roof-ring")).toBe(false);
  });

  it("the Comet's 'spell-land' event on a tower bursts and rings over its roof", async () => {
    const { fxOnEvent } = await import("./effects");
    const { ROOF_PUSH } = await import("./roof");
    const { b, emits } = battle();
    fxOnEvent(b as unknown as Parameters<typeof fxOnEvent>[0], { type: "spell-land", side: "player", cardId: "comet", x: 9, y: 2.5 });
    const ring = emits.filter((m) => m.preset === "roof-ring");
    expect(ring.length).toBeGreaterThanOrEqual(1);
    expect(ring[0].y).toBeGreaterThan(3.0);
    expect(ring[0].push).toBe(ROOF_PUSH);
    expect(emits.find((m) => m.preset === "fire-core")!.push).toBe(ROOF_PUSH);
  });
});

describe("spell hits keep their pieces on the lowest graphics levels", () => {
  function count(scale: number, id: CardId): number {
    q.scale = scale;
    const v = new VfxPool(host());
    let n = 0;
    const spawn = v.spawn.bind(v);
    v.spawn = (pool, s) => {
      n++;
      spawn(pool, s);
    };
    castSpell(v, id, 9, 12, "player");
    return n;
  }

  it("at half and a third of the particles, a spell still draws three quarters of its pieces or more", async () => {
    const { SPELL_MIN_PARTICLES } = await import("./spells");
    expect(SPELL_MIN_PARTICLES).toBeGreaterThanOrEqual(0.75);
    for (const id of ["fireball", "zap", "arrows", "tornado", "freeze"] as CardId[]) {
      const full = count(1, id);
      for (const scale of [0.5, 0.35]) expect(count(scale, id), `${id} at ${scale}`).toBeGreaterThanOrEqual(Math.floor(full * 0.7));
    }
  });

  it("everything else still thins out, and the floor lifts again once the spell is drawn", () => {
    q.scale = 0.35;
    const v = new VfxPool(host());
    castSpell(v, "fireball", 9, 12, "player");
    expect(v.scale()).toBe(0.35);
    const got: number[] = [];
    v.atLeast(0.75, () => got.push(v.scale()));
    expect(got).toEqual([0.75]);
    expect(v.scale()).toBe(0.35);
  });
});

describe("which towers a spell reaches", () => {
  it("the battle's own test: the other side's crown towers within the radius plus the tower's, with their roofs", async () => {
    const { towerHits } = await import("./effects");
    const e = (id: number, kind: string, side: string, x: number, y: number, radius: number) => ({ id, kind, side, x, y, radius, hp: 2000 });
    const entities = [
      e(1, "princess-tower", "enemy", 3.5, 6.5, 1),
      e(2, "king-tower", "enemy", 9, 2.5, 1.3),
      e(3, "princess-tower", "player", 3.5, 25.5, 1),
      e(4, "troop", "enemy", 3.5, 7, 0.5),
    ];
    const b = {
      byId: new Map(entities.map((x) => [x.id, x])),
      towerRoofOf: (id: number) => (id === 1 ? { deck: 2.2, top: 3.4, radius: 1.05 } : null),
    } as unknown as Parameters<typeof towerHits>[0];
    // A Fireball (2.5) on the side tower reaches it, not the king (6.9 tiles away).
    expect(towerHits(b, "player", 3.5, 6.5, 2.5)).toEqual([{ x: 3.5, y: 6.5, reach: 1, deck: 2.2, top: 3.4, radius: 1.05 }]);
    // Arrows (4) between them reach both; the king's roof comes from the fallback when its view is gone.
    const both = towerHits(b, "player", 6.5, 4.5, 4);
    expect(both.map((t) => t.x)).toEqual([3.5, 9]);
    expect(both[1].deck).toBeGreaterThan(2);
    // Never the caster's own towers, never troops.
    expect(towerHits(b, "player", 3.5, 25.5, 2.5)).toEqual([]);
    expect(towerHits(b, "enemy", 3.5, 25.5, 2.5).map((t) => t.y)).toEqual([25.5]);
    expect(towerHits(b, "player", 3.5, 12, 2.5)).toEqual([]);
  });
});
