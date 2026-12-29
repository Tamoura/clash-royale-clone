import * as THREE from "three";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ARENA_HEIGHT, ARENA_WIDTH, BRIDGE_XS } from "../../../game/arena";
import { ISLAMIC_LOOKS, LOOKS } from "../../arenaLooks";
import { QUALITY_LEVELS } from "../../quality";
import type { Battle3D } from "../../scene3d";
import { LOOK, setLook, toWorld, type EntityView } from "../common";
import { BLOOM } from "../post";
import { LIVE_DRAWS, LIVE_TRIANGLES, MIRROR_H, MIRROR_W, MIRROR_UNIFORMS, SLOPE, buildMirror, disposeMirror, drawMirror, mirrorDirty, mirrorMatrix, mirrorPatch } from "./mirror";
import { GARLAND, SHORE, puddleAt, wetness } from "./puddles";

const STREETS = [ISLAMIC_LOOKS.souk, LOOKS.neon];

describe("the mirror's geometry", () => {
  const clip = (turn: number, x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z).applyMatrix4(mirrorMatrix(turn));
  /** Where the shader looks floor spot (x, z) up: MIRROR_GLSL's wetUv, in clip space. */
  const spot = (turn: number, x: number, z: number): [number, number] => [((x * turn) / MIRROR_W) * 2, ((z * turn) / MIRROR_H) * 2];

  it("feet meet feet: a point on the floor is mirrored where it stands, from both ends of the board", () => {
    for (const turn of [1, -1]) {
      for (const [x, z] of [[0, 0], [-5.5, -8], [8.8, 15], [3, -13.5]]) {
        const c = clip(turn, x, 0, z);
        const [u, v] = spot(turn, x, z);
        expect(c.x).toBeCloseTo(u, 6);
        expect(c.y).toBeCloseTo(v, 6);
      }
    }
  });

  it("a roof lies toward the viewer, by its height: +z for the host, -z for the guest", () => {
    for (const turn of [1, -1]) {
      const c = clip(turn, 2, 4, -9);
      const [u, v] = spot(turn, 2, -9 + turn * 4 * SLOPE);
      expect(c.x).toBeCloseTo(u, 6);
      expect(c.y).toBeCloseTo(v, 6);
    }
  });

  it("clips what lies under the floor, keeps nearer things in front, and is no inside-out picture", () => {
    for (const turn of [1, -1]) {
      expect(clip(turn, 0, -0.1, 0).z).toBeLessThan(-1);
      expect(clip(turn, 0, 0.1, 0).z).toBeGreaterThan(-1);
      expect(clip(turn, 0, 1, 0).z).toBeLessThan(clip(turn, 0, 3, 0).z);
      expect(clip(turn, 0, 12, 0).z).toBeLessThan(1);
      // The same handedness as three's own cameras, so front faces stay front faces.
      const own = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10).projectionMatrix.determinant();
      expect(Math.sign(mirrorMatrix(turn).determinant())).toBe(Math.sign(own));
    }
  });
});

describe("where the puddles lie", () => {
  const wetShare = (look: (typeof STREETS)[number], at: (i: number) => [number, number], n: number): number => {
    let wet = 0;
    for (let i = 0; i < n; i++) if (puddleAt(look, ...at(i)) > SHORE) wet++;
    return wet / n;
  };

  it.each(STREETS.map((l) => [l.id, l] as const))("%s: both players look across the same street", (_id, look) => {
    for (let i = 0; i < 400; i++) {
      const x = ((i * 7.31) % 18) - 9;
      const z = ((i * 3.17) % 32) - 16;
      // (The bays differ a little; the lakes do not.)
      expect(Math.abs(puddleAt(look, x, z) - puddleAt(look, -x, -z))).toBeLessThan(0.33);
    }
  });

  it.each(STREETS.map((l) => [l.id, l] as const))("%s: the lanes stay stone, the open court is about a quarter water", (_id, look) => {
    for (const bx of BRIDGE_XS) {
      const lane = toWorld(bx, 0).x;
      expect(wetShare(look, (i) => [lane, -8 + (16 * i) / 200], 200)).toBeLessThan(0.12);
      // The bridge heads, where fights begin, are dry.
      for (const z of [-2.2, -1.8, 1.8, 2.2]) expect(puddleAt(look, lane, z)).toBeLessThan(SHORE);
    }
    const court = wetShare(look, (i) => [((i * 0.618034) % 1) * 17 - 8.5, ((i * 0.754878) % 1) * 31 - 15.5], 3000);
    expect(court).toBeGreaterThan(0.12);
    expect(court).toBeLessThan(0.32);
  });

  it("the big one lies before the far King, where his castle shows in it, for either player", () => {
    for (const look of STREETS) for (const s of [1, -1]) for (const x of [-1.2, 0, 1.2]) expect(puddleAt(look, x, -9 * s)).toBeGreaterThan(0.6);
  });

  it("no garland hangs over a lane", () => {
    expect(GARLAND.length).toBeGreaterThan(50);
    for (const [x, z] of GARLAND) {
      expect(Math.abs(Math.abs(x) - toWorld(BRIDGE_XS[1], 0).x)).toBeGreaterThan(1);
      expect(Math.abs(z)).toBeLessThan(ARENA_HEIGHT / 2);
      expect(Math.abs(x)).toBeLessThan(ARENA_WIDTH / 2 + 1);
    }
  });
});

describe("what the floor shader may do", () => {
  it("only the two night streets are wet; ice and marble are polished, everything else is left alone", () => {
    const all = [...Object.values(LOOKS), ...Object.values(ISLAMIC_LOOKS)];
    expect(all.filter((l) => wetness(l).street).map((l) => l.id)).toEqual(["neon", "souk"]);
    expect(all.filter((l) => wetness(l).polish > 0).map((l) => l.id).sort()).toEqual(["alhambra", "andalus", "atlas", "courtyard", "ice", "medina"]);
    for (const l of all) {
      expect(wetness(l).polish).toBeLessThanOrEqual(0.55);
      expect(mirrorPatch(l) === null).toBe(!wetness(l).street && wetness(l).polish === 0);
    }
  });

  it("a wet floor never blooms: it is capped under the bloom line", () => {
    const cap = /min\(wet, vec3\(([\d.]+)\)\)/.exec(mirrorPatch(LOOKS.neon)!.end);
    expect(Number(cap?.[1])).toBeLessThan(BLOOM.threshold);
  });

  it("a level without reflections skips all of it at the first line (no other program is built for it)", () => {
    expect(mirrorPatch(ISLAMIC_LOOKS.souk)!.end.trim()).toMatch(/^if \(uWet\.y > 0\.0\) \{/);
    expect(mirrorPatch(ISLAMIC_LOOKS.alhambra)!.end.trim()).toMatch(/^if \(uWet\.x > 0\.0\) \{/);
  });

  it("the ladder: a live mirror, a smaller one every other frame, painted streaks, then paint alone", () => {
    expect(QUALITY_LEVELS.map((l) => l.mirror)).toEqual(["full", "half", "glow", "paint", "paint"]);
  });
});

describe("drawing it", () => {
  const was = LOOK;
  afterEach(() => setLook(was));

  /** A battle with `n` troops of `tri` triangles standing in the big puddle, and a renderer that only counts. */
  function stage(level: number, n = 4, tri = 100) {
    setLook(LOOKS.neon);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x123456);
    const sun = new THREE.DirectionalLight();
    const keep = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshToonMaterial());
    const arenaGroup = new THREE.Group();
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
    const veil = new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial({ transparent: true }));
    arenaGroup.add(lamp, veil);
    scene.add(sun, arenaGroup, keep);
    const views = [{ isTroop: false, root: keep }] as unknown as EntityView[];
    const troops = Array.from({ length: n }, () => {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(tri * 9), 3));
      const root = new THREE.Group();
      root.add(new THREE.Mesh(g, new THREE.MeshToonMaterial()), new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial()));
      root.position.set(0, 0, -9);
      scene.add(root);
      views.push({ isTroop: true, root } as unknown as EntityView);
      return root;
    });
    const passes: { target: unknown; scene: THREE.Scene; layers: number }[] = [];
    let target: unknown = "screen";
    const renderer = {
      autoClear: true, shadowMap: { enabled: true, needsUpdate: true },
      getRenderTarget: () => target, setRenderTarget: (t: unknown) => (target = t),
      getClearColor: (c: THREE.Color) => c.set(0x223344), getClearAlpha: () => 1, setClearColor: vi.fn(),
      render: (s: THREE.Scene, c: THREE.Camera) => {
        expect(renderer.shadowMap.needsUpdate).toBe(false); // the shadow map belongs to the battle's own camera
        passes.push({ target, scene: s, layers: c.layers.mask });
      },
    };
    sun.shadow.map = {} as THREE.WebGLRenderTarget; // the battle's first frame drew it
    const b = {
      scene, arenaGroup, renderer, sun, quality: { level: QUALITY_LEVELS[level] }, dayPhase: 0, still: false, showcase: false,
      dying: [], rubble: [], projViews: new Map(), syncState: { entities: [] },
    } as unknown as Battle3D;
    buildMirror(b, [{ x: 0, y: 1, z: -16, color: 0xffcc88 }]);
    const frame = (dt = 1 / 60): number => {
      const before = passes.length;
      drawMirror(b, views, dt);
      return passes.length - before;
    };
    return { b, renderer, scene, keep, lamp, veil, sun, troops, passes, frame, target: () => target };
  }

  it("what stands still is drawn once, then only when something changes; the troops every frame at the top level", () => {
    const s = stage(0);
    expect(s.frame()).toBe(4); // the scene, its lamps' halos, the streaks, the troops
    expect(MIRROR_UNIFORMS.uWet.value.toArray().slice(0, 3)).toEqual([1, 1, 1]);
    for (let i = 0; i < 10; i++) expect(s.frame()).toBe(1);
    mirrorDirty(s.b);
    let drawn = 0;
    for (let i = 0; i < 180; i++) if (s.frame() > 1) drawn++;
    expect(drawn).toBeGreaterThanOrEqual(5); // it follows a falling tower ...
    expect(drawn).toBeLessThanOrEqual(9); // ... a few times a second
    expect(s.frame()).toBe(1);
    disposeMirror(s.b);
    expect(MIRROR_UNIFORMS.uWet.value.toArray()).toEqual([0, 0, 0, 0]);
  });

  it("waits for the sun's shadow map: a new arena or a new map size has none for a frame", () => {
    const s = stage(0);
    const map = s.sun.shadow.map;
    s.sun.shadow.map = null;
    for (let i = 0; i < 3; i++) expect(s.frame()).toBe(0);
    s.sun.shadow.map = map;
    expect(s.frame()).toBe(4);
    disposeMirror(s.b);
  });

  it("one level down the troops are drawn every other frame; below that no scene is drawn at all", () => {
    const half = stage(1);
    for (let i = 0; i < 4; i++) half.frame();
    let n = 0;
    for (let i = 0; i < 20; i++) n += half.frame();
    expect(n).toBe(10);
    disposeMirror(half.b);

    const glow = stage(2);
    expect(glow.frame()).toBe(1); // the streaks, painted once from the list of lights
    expect(glow.passes.every((p) => p.scene !== glow.scene)).toBe(true);
    for (let i = 0; i < 20; i++) expect(glow.frame()).toBe(0);
    disposeMirror(glow.b);

    for (const l of [3, 4]) {
      const paint = stage(l);
      for (let i = 0; i < 20; i++) expect(paint.frame()).toBe(0);
      expect(MIRROR_UNIFORMS.uWet.value.y).toBe(0);
      disposeMirror(paint.b);
    }
  });

  it("stepping down in a battle leaves no old picture behind, and stepping up draws a new one", () => {
    const s = stage(0);
    s.frame();
    const q = s.b.quality as unknown as { level: unknown };
    q.level = QUALITY_LEVELS[4];
    s.frame();
    expect(MIRROR_UNIFORMS.uWet.value.toArray().slice(0, 3)).toEqual([0, 0, 0]);
    expect((MIRROR_UNIFORMS.tStill.value as THREE.DataTexture).image).toMatchObject({ width: 1, height: 1 });
    q.level = QUALITY_LEVELS[0];
    expect(s.frame()).toBe(4);
    expect(MIRROR_UNIFORMS.uWet.value.x).toBe(1);
    disposeMirror(s.b);
  });

  it("leaves the renderer and the scene as they were", () => {
    const s = stage(0);
    const bg = s.scene.background;
    s.frame();
    expect(s.target()).toBe("screen");
    expect(s.scene.background).toBe(bg);
    expect(s.renderer.shadowMap.needsUpdate).toBe(true);
    expect(s.renderer.autoClear).toBe(true);
    expect(s.renderer.setClearColor).toHaveBeenLastCalledWith(0x223344, 1);
    disposeMirror(s.b);
  });

  it("mirrors what is solid, with the battle's own lights, and no marks, bars or veils", () => {
    const s = stage(0);
    s.frame();
    const [still, , , live] = s.passes.map((p) => p.layers);
    const seen = (o: THREE.Object3D, mask: number): boolean => (o.layers.mask & mask) !== 0;
    expect([s.keep, s.lamp, s.veil].map((o) => seen(o, still))).toEqual([true, true, false]);
    for (const t of s.troops) expect(t.children.map((c) => seen(c, live))).toEqual([true, false]);
    expect(seen(s.sun, still) && seen(s.sun, live)).toBe(true); // (else every lit program would be built again)
    for (const o of [s.keep, s.lamp, s.veil, s.sun, ...s.troops]) expect(seen(o, 1)).toBe(true); // the battle still sees everything
    disposeMirror(s.b);
  });

  it("a street's own lights and its cards of light are taken in; a mesh may ask to stay out", () => {
    const s = stage(0);
    disposeMirror(s.b);
    const card = new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }));
    const shy = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshToonMaterial());
    shy.userData.mirror = false;
    s.b.arenaGroup.add(card, shy);
    const streaks = (lights: unknown): number => {
      s.b.arenaGroup.userData.lights = lights;
      buildMirror(s.b, [{ x: 0, y: 1, z: -16, color: 0xffcc88 }]);
      s.frame();
      const paint = s.passes.at(-2)!.scene;
      disposeMirror(s.b);
      return (paint.children[1] as THREE.InstancedMesh).count;
    };
    const plain = streaks(undefined);
    const lamp = { x: 4, y: 2.2, z: -18, color: 0xff8855, size: 0.4, kind: "sign" };
    expect(streaks([lamp, { ...lamp, x: -4 }])).toBe(plain + 2);
    expect(streaks([lamp, { x: 0.1, y: 1, z: -16, color: 0xffcc88, size: 0.3, kind: "lamp" }])).toBe(plain + 1); // one of them build.ts named already
    const still = s.passes[0].layers;
    expect([card, shy].map((o) => (o.layers.mask & still) !== 0)).toEqual([true, false]);
  });

  it("a crowd in the water stays inside its budget", () => {
    for (const [n, tri] of [[60, 200], [12, 6000]]) {
      const s = stage(0, n, tri);
      s.frame();
      const live = s.passes[3].layers;
      const drawn = s.troops.filter((t) => (t.children[0].layers.mask & live) !== 0).length;
      expect(drawn).toBeGreaterThan(3);
      expect(drawn).toBeLessThanOrEqual(LIVE_DRAWS);
      expect(drawn * tri).toBeLessThanOrEqual(LIVE_TRIANGLES);
      disposeMirror(s.b);
    }
  });

  it("with reduced motion no drop falls and no ring opens; else a ring lasts well over a third of a second", () => {
    const s = stage(0);
    (s.b as { still: boolean }).still = true;
    for (let i = 0; i < 600; i++) {
      s.frame(1 / 30);
      expect(MIRROR_UNIFORMS.uRing.value.every((r) => r.w === 0)).toBe(true);
    }
    expect(s.b.arenaGroup.getObjectByName("drips")!.visible).toBe(false);
    (s.b as { still: boolean }).still = false;
    let open = 0;
    let drops = 0;
    for (let i = 0; i < 900; i++) {
      s.frame(1 / 30);
      if (MIRROR_UNIFORMS.uRing.value.some((r) => r.w > 0.05)) open++;
      if (s.b.arenaGroup.getObjectByName("drips")!.visible) drops++;
    }
    expect(open).toBeGreaterThan(200);
    expect(drops).toBeGreaterThan(10);
    expect(drops).toBeLessThan(450); // a drip now and then, not rain
    disposeMirror(s.b);
  });
});
