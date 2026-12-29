import * as THREE from "three";
import { describe, expect, it } from "vitest";
import {
  BLOOM,
  BLOOM_HALF_PX,
  DIORAMA_DPR,
  MAX_FLASH,
  NIGHT_BLOOM,
  GRAIN,
  TROOP_CASTERS_PER_UNIT,
  bloomScaleFor,
  edgeShadeStops,
  finalFragmentShader,
  gradeFilm,
  gradeFor,
  gradesFor,
  prepareLightVariants,
  registerTroopCaster,
  renderDpr,
  rendererName,
  sampleQuality,
  setDioramaQuality,
  setFlash,
  troopShadowLevel,
  wantsLightPrepare,
  warmShaders,
  drawHiddenOnce,
} from "./post";
import { LIGHT_RIG, SHADOW_SLOPE, SUN_DIRECTION } from "./sky";
import { CAM_HOME, LOOK, setLook } from "./common";
import { FILM_SIZE } from "../look/film";
import { toon } from "../characters3d";
import { ISLAMIC_LOOKS, LOOKS } from "../arenaLooks";
import type { Battle3D } from "../scene3d";
import hudCss from "../../ui/styles/hud.css?raw";
import { MIN_RENDER_SCALE, QUALITY_LEVELS, QualityGovernor } from "../quality";

describe("fused final pass", () => {
  it("routes FXAA's output colour through the tone map and grade", () => {
    const src = finalFragmentShader();
    expect(src).toMatch(/vec4 Sample\( sampler2D tex2D, vec2 uv \) \{\s*return graded\( tex2D, uv \);/);
    expect(src).toContain("ApplyFXAA( tDiffuse, resolution.xy, vUv )");
  });

  it("reads FXAA's edge-detection luma straight from the HDR buffer", () => {
    const src = finalFragmentShader();
    const luma = src.match(/float SampleLuminance\( sampler2D tex2D, vec2 uv \) \{[^}]*\}/);
    expect(luma).not.toBeNull();
    expect(luma![0]).toContain("texture( tex2D, uv )");
    expect(luma![0]).toContain("toneMappingExposure");
    expect(luma![0]).not.toContain("graded(");
    expect(luma![0]).not.toContain("Sample(");
    // The only raw fetches: graded() (one per pixel), the luma reads, and the pixel itself where FXAA is off.
    expect(src.match(/texture\(\s*tex2D,\s*uv\s*\)/g)).toHaveLength(2);
    expect(src.match(/texelFetch\(/g)).toHaveLength(1);
    // The 5-argument overload still forwards to the 2-argument one.
    expect(src).toMatch(/float SampleLuminance\( sampler2D tex2D, vec2 texSize, vec2 uv, float uOffset, float vOffset \)/);
  });

  it("reads the whole display transform (tone map, sRGB, grade) from the film table in one fetch, and adds the flash", () => {
    const src = finalFragmentShader();
    expect(src).toContain("uniform sampler3D tFilm;");
    // The table is read on filmAxis (look/film.ts), at the middle of its end texels.
    expect(src).toMatch(/texture\( tFilm, sqrt\( hdr \/ \( 1\.0 \+ hdr \) \) \* 0\.958333 \+ 0\.020833 \)/);
    expect(src.match(/tFilm,/g)).toHaveLength(1);
    expect(src).not.toContain("ToneMapping(");
    expect(src).toMatch(/col\.rgb \+ uFlash/);
    expect(src.match(/void main\(\)/g)).toHaveLength(1);
  });
});

describe("edge shade", () => {
  it("is drawn by the final pass, not a full-screen CSS layer", () => {
    const src = finalFragmentShader();
    expect(src).toContain("uniform vec3 uEdge;");
    expect(src).toMatch(/mix\( col\.rgb, vec3\( 4\.0, 8\.0, 20\.0 \) \/ 255\.0, uEdge\.x \* clamp\( edge, 0\.0, 1\.0 \) \)/);
    // Before the flash, after FXAA.
    expect(src.indexOf("uEdge.x *")).toBeGreaterThan(src.indexOf("ApplyFXAA( tDiffuse"));
    expect(src.indexOf("uEdge.x *")).toBeLessThan(src.indexOf("col.rgb + uFlash"));
    expect(hudCss).not.toMatch(/#stage::after/);
  });

  it("fades out at 22% / 78% of the width, or where a wide board begins", () => {
    expect(edgeShadeStops(668, 1440)).toEqual([0.24, 0.22, 0.78]);
    const [a, l, r] = edgeShadeStops(1000, 1440);
    expect(a).toBe(0.24);
    expect(l).toBeCloseTo(0.5 - 500 / 1440, 9);
    expect(r).toBeCloseTo(0.5 + 500 / 1440, 9);
  });

  it("is off without a board or room beside it", () => {
    expect(edgeShadeStops(0, 1440)[0]).toBe(0);
    expect(edgeShadeStops(1440, 1440)[0]).toBe(0);
    // Off still leaves stops the shader can divide by.
    expect(edgeShadeStops(0, 1440)[1]).toBeGreaterThan(0);
    expect(edgeShadeStops(0, 1440)[2]).toBeLessThan(1);
  });
});

describe("bloomScaleFor", () => {
  it("keeps full-size bloom on most phones and small laptops", () => {
    expect(bloomScaleFor(1, 390 * 653 * 4, false)).toBe(1); // 1.02M, 390x844 @2+
    expect(bloomScaleFor(1, 1366 * 768, false)).toBe(1); // 1.05M
  });

  it("halves bloom on a big canvas, the biggest phones included", () => {
    expect(bloomScaleFor(1, 1920 * 1080, false)).toBe(0.5); // 2.07M
    expect(bloomScaleFor(1, 1440 * 900, false)).toBe(0.5); // 1.30M
    // A 430x932 phone's board (430x727 @2, 1.25M) costs as much as that laptop.
    expect(bloomScaleFor(1, 430 * 727 * 4, false)).toBe(0.5);
    expect(BLOOM_HALF_PX).toBeLessThan(1920 * 1080);
  });

  it("leaves a level's own reduced or absent bloom alone", () => {
    expect(bloomScaleFor(0.5, 1920 * 1080, false)).toBe(0.5);
    expect(bloomScaleFor(0, 1920 * 1080, false)).toBe(0);
    expect(bloomScaleFor(QUALITY_LEVELS[2].bloom, 390 * 653 * 4, false)).toBe(0);
  });

  it("never blooms the diorama", () => {
    expect(bloomScaleFor(1, 468 * 900, true)).toBe(0);
  });
});

describe("renderDpr", () => {
  const [L0, , , , L4] = QUALITY_LEVELS;
  /** Device pixels a w x h canvas draws at `dpr`. */
  const px = (w: number, h: number, dpr: number): number => w * h * dpr * dpr;

  it("leaves phones at their capped device ratio on every level", () => {
    expect(QUALITY_LEVELS.map((l) => renderDpr(390, 653, 3, l, false))).toEqual([2, 2, 1.5, 1.5, 1.25]);
    expect(renderDpr(390, 653, 1, L0, false)).toBe(1);
  });

  it("holds a full-screen retina battle to the pixel budget", () => {
    const dpr = renderDpr(1440, 900, 2, L0, false);
    expect(dpr).toBeCloseTo(Math.sqrt(L0.pixelBudget / (1440 * 900)), 9);
    expect(dpr).toBeCloseTo(1.303, 3);
    expect(px(1440, 900, dpr)).toBeCloseTo(L0.pixelBudget, -1);
  });

  it("never drops below one device pixel per CSS pixel at the top level", () => {
    expect(renderDpr(2560, 1440, 1, L0, false)).toBe(1);
    expect(renderDpr(3840, 2160, 2, L0, false)).toBe(1);
  });

  it("sheds resolution on every step of a big 1x canvas, down to the floor", () => {
    const dprs = QUALITY_LEVELS.map((l) => renderDpr(1920, 1080, 1, l, false));
    expect(dprs[0]).toBe(1); // L0 at 1x: pixel for pixel as before
    for (let i = 1; i < dprs.length; i++) {
      expect(px(1920, 1080, dprs[i])).toBeLessThan(px(1920, 1080, dprs[i - 1]));
    }
    expect(dprs[4]).toBe(MIN_RENDER_SCALE);
  });

  it("never renders below the minimum scale when the device can do it", () => {
    for (const [w, h] of [
      [1920, 1080],
      [2560, 1440],
      [3840, 2160],
    ]) {
      for (const d of [0.7, 1, 1.25, 2]) {
        for (const l of QUALITY_LEVELS) expect(renderDpr(w, h, d, l, false)).toBeGreaterThanOrEqual(MIN_RENDER_SCALE);
      }
    }
    expect(renderDpr(3840, 2160, 1, L4, false)).toBe(MIN_RENDER_SCALE);
  });

  it("keeps the diorama's own cap", () => {
    expect(renderDpr(468, 900, 3, L0, true)).toBeLessThanOrEqual(DIORAMA_DPR);
    expect(renderDpr(468, 900, 1, L0, true)).toBe(1);
  });

  it("treats a missing device ratio as 1", () => {
    expect(renderDpr(390, 653, 0, L0, false)).toBe(1);
  });
});

describe("art bible contract (stage)", () => {
  it("blooms only emissive cores: threshold >= 0.9, strength <= 0.35, radius about 0.3", () => {
    expect(BLOOM.threshold).toBeGreaterThanOrEqual(0.9);
    expect(BLOOM.strength).toBeLessThanOrEqual(0.35);
    expect(BLOOM.radius).toBeGreaterThanOrEqual(0.25);
    expect(BLOOM.radius).toBeLessThanOrEqual(0.35);
  });

  it("reaches further by night with the same cores: the threshold never moves", () => {
    expect(Object.keys(NIGHT_BLOOM)).toEqual(["strength", "radius"]);
    expect(NIGHT_BLOOM.strength).toBeGreaterThan(BLOOM.strength);
    expect(NIGHT_BLOOM.strength).toBeLessThanOrEqual(0.55);
    expect(NIGHT_BLOOM.radius).toBeLessThanOrEqual(0.65);
  });

  it("keeps the grain still and finer than two steps of the screen", () => {
    expect(GRAIN).toBeLessThan(2 / 255);
    const src = finalFragmentShader();
    expect(src).not.toMatch(/time/i); // still: the same speck on every frame
    expect(src.indexOf("* uGrain;")).toBeGreaterThan(src.indexOf("uEdge.x *")); // over the finished colour, under the flash
  });

  it("keeps a white toon surface under the full daylight rig below the bloom threshold", () => {
    // Toon diffuse = albedo * irradiance / pi, where each directional light
    // passes through the shared painted ramp (characters3d) and the
    // hemisphere adds mix(ground, sky, n.y). Search every normal of the upper
    // hemisphere and every look for the brightest linear luminance.
    const white = 0.9; // linear albedo of a near-white paint
    const data = (toon(0xffffff).gradientMap as THREE.DataTexture).image.data as Uint8Array;
    const N = data.length / 4;
    const ramp = (d: number, out: THREE.Color): THREE.Color => {
      const i = Math.min(N - 1, Math.max(0, Math.floor((d * 0.5 + 0.5) * N)));
      return out.setRGB(data[i * 4] / 255, data[i * 4 + 1] / 255, data[i * 4 + 2] / 255, THREE.LinearSRGBColorSpace);
    };
    const sun = LIGHT_RIG.sunPosition.clone().normalize();
    const fill = LIGHT_RIG.fillPosition.clone().normalize();
    const rim = LIGHT_RIG.rimPosition.clone().normalize();
    const n = new THREE.Vector3();
    const acc = new THREE.Color();
    const band = new THREE.Color();
    const tint = new THREE.Color();
    let worst = 0;
    for (const look of [...Object.values(LOOKS), ...Object.values(ISLAMIC_LOOKS)]) {
      for (let i = 0; i <= 45; i++) {
        for (let j = 0; j < 90; j++) {
          const th = (i / 45) * (Math.PI / 2);
          const ph = (j / 90) * Math.PI * 2;
          n.set(Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph));
          acc.setRGB(0, 0, 0);
          acc.add(ramp(n.dot(sun), band).multiply(tint.set(look.sun)).multiplyScalar(LIGHT_RIG.sunIntensity));
          acc.add(ramp(n.dot(fill), band).multiply(tint.set(look.fill)).multiplyScalar(LIGHT_RIG.fillIntensity));
          acc.add(ramp(n.dot(rim), band).multiply(tint.set(LIGHT_RIG.rimColor)).multiplyScalar(LIGHT_RIG.rimIntensity));
          acc.add(tint.set(look.hemiGround).lerp(band.set(look.hemiSky), 0.5 * n.y + 0.5).multiplyScalar(look.hemiIntensity));
          const lum = 0.2126 * acc.r + 0.7152 * acc.g + 0.0722 * acc.b;
          worst = Math.max(worst, (white * lum) / Math.PI);
        }
      }
    }
    expect(worst).toBeGreaterThan(0.7); // the search did find the lit side
    expect(worst).toBeLessThan(BLOOM.threshold);
  });

  it("lights the faces the camera sees: the sun from the left at about 50 degrees, a little toward the camera", () => {
    const sun = SUN_DIRECTION;
    expect(sun.x).toBeLessThan(-0.5); // from the left: left faces lit, shadows fall right
    const elevation = (Math.asin(sun.y) * 180) / Math.PI;
    expect(elevation).toBeGreaterThan(45);
    expect(elevation).toBeLessThan(55);
    // A wall facing the camera (+z) takes the sun in the ramp's middle band,
    // clear of its own shadow: behind the board (z < 0) the measured tower
    // fronts fell to 45-52% of their art/base brightness.
    expect(sun.z).toBeGreaterThan(0.12);
    expect(sun.z).toBeLessThan(0.3);
    // The fill sits low on the camera side: more on walls than on the floor.
    const fill = LIGHT_RIG.fillPosition.clone().normalize();
    expect(fill.z).toBeGreaterThan(0.9);
    expect(fill.z).toBeGreaterThan(fill.y);
  });

  it("throws shadows to the right on screen, within 15 degrees of level", () => {
    expect(SHADOW_SLOPE.x).toBeGreaterThan(0.6);
    // Screen y moves sin(pitch) per world z for the orthographic camera.
    const pitch = Math.atan2(CAM_HOME.y, CAM_HOME.z);
    const screenAngle = (Math.atan2(Math.abs(SHADOW_SLOPE.y) * Math.sin(pitch), SHADOW_SLOPE.x) * 180) / Math.PI;
    expect(screenAngle).toBeLessThan(15);
  });

  it("caps the screen flash at 0.25", () => {
    expect(MAX_FLASH).toBe(0.25);
    const uniforms = { uFlash: { value: 0 } };
    const b = { finalPass: { material: { uniforms } } } as unknown as Battle3D;
    setFlash(b, 1);
    expect(uniforms.uFlash.value).toBe(0.25);
    setFlash(b, 0.1);
    expect(uniforms.uFlash.value).toBe(0.1);
  });

  it("grades every look inside the bible's limits (vignette <= 0.24)", () => {
    const all = [...Object.values(LOOKS), ...Object.values(ISLAMIC_LOOKS)];
    expect(all).toHaveLength(22);
    for (const look of all) {
      const g = gradeFor(look);
      expect(g.vignette).toBeLessThanOrEqual(0.24);
      expect(g.saturation).toBeGreaterThanOrEqual(1.04);
      expect(g.saturation).toBeLessThanOrEqual(1.16);
      expect(g.contrast).toBeGreaterThanOrEqual(1.03);
      expect(g.contrast).toBeLessThanOrEqual(1.08);
    }
    expect(gradeFor({})).toMatchObject({ saturation: 1.12, contrast: 1.06 });
  });

  it("follows the evening and Ramadan's dusk: a table a step, the bloom further out by night, nothing baked twice", () => {
    const uniforms = { tFilm: { value: new THREE.Data3DTexture(new Uint8Array(FILM_SIZE ** 3 * 4), FILM_SIZE, FILM_SIZE, FILM_SIZE) }, vignette: { value: 0 } };
    const bloom = { strength: 0, radius: 0 };
    const b = { finalPass: { material: { uniforms } }, bloom, renderer: { toneMappingExposure: 1.08 }, dayPhase: 0, festive: false } as unknown as Battle3D;
    const data = uniforms.tFilm.value.image.data as Uint8Array;
    const mean = (): number => data.reduce((a, v) => a + v, 0) / data.length;
    const was = LOOK;
    try {
      setLook(LOOKS.meadow);
      gradeFilm(b);
      const [day, version] = [mean(), uniforms.tFilm.value.version];
      expect(day).toBeGreaterThan(60);
      expect(bloom).toEqual({ strength: BLOOM.strength, radius: BLOOM.radius });
      gradeFilm(b);
      expect(uniforms.tFilm.value.version).toBe(version); // a calm frame uploads nothing
      b.dayPhase = 1;
      gradeFilm(b);
      expect(uniforms.tFilm.value.version).toBeGreaterThan(version);
      expect(bloom.strength).toBeCloseTo(NIGHT_BLOOM.strength, 9);
      const night = data.slice();
      b.festive = true;
      gradeFilm(b);
      expect(data).not.toEqual(night);
      expect(gradesFor(LOOKS.meadow, true)[0].shadows).not.toBe(gradesFor(LOOKS.meadow, false)[0].shadows);
      // A night place is in its evening from the start: one table.
      const [open, close] = gradesFor(ISLAMIC_LOOKS.souk, false);
      expect(open).toBe(close);
    } finally {
      setLook(was);
    }
  });

  it("casts troop shadows on the top level only, both editions, read live", () => {
    expect(QUALITY_LEVELS.map((l) => troopShadowLevel(l))).toEqual([true, false, false, false, false]);
    expect(TROOP_CASTERS_PER_UNIT).toBe(1);
  });

  it("follows a Settings step-down live: no frozen troop shadows", () => {
    const gov = new QualityGovernor("auto", "high");
    const caster = new THREE.Mesh();
    registerTroopCaster(caster);
    expect(caster.castShadow).toBe(true);
    expect(troopShadowLevel()).toBe(true);
    gov.setPref("medium");
    expect(troopShadowLevel()).toBe(false);
    const late = new THREE.Mesh();
    registerTroopCaster(late);
    expect(late.castShadow).toBe(false); // built after the step: no shadow
    gov.setPref("high");
  });

  it("re-renders the shadow map without troops when the governor steps down mid-battle", () => {
    const gov = new QualityGovernor("auto", "high");
    const scene = new THREE.Scene();
    const caster = new THREE.Mesh();
    caster.userData.troopCaster = true;
    scene.add(caster);
    const shadowMap = { needsUpdate: false };
    const b = { scene, quality: gov, renderer: { shadowMap }, dying: [], lastFrameAt: 0, resize: () => {} } as unknown as Battle3D;
    sampleQuality(b);
    expect(caster.castShadow).toBe(true);
    shadowMap.needsUpdate = false;
    gov.setPref("medium"); // what Settings (or a governor step) does
    sampleQuality(b);
    expect(caster.castShadow).toBe(false);
    expect(shadowMap.needsUpdate).toBe(true); // one more render clears the old troop shadows
    gov.setPref("high");
  });

  it("prepares at every Auto start (L0 to L3 share one light state), never under a pin", () => {
    for (let level = 0; level < QUALITY_LEVELS.length; level++) {
      const gov = new QualityGovernor("auto", "auto");
      gov.configure({ level, helped: false, reprobe: false, source: "memory" });
      expect(wantsLightPrepare(gov)).toBe(true);
    }
    for (const pin of ["high", "medium", "low"] as const) expect(wantsLightPrepare(new QualityGovernor("auto", pin))).toBe(false);
    expect(wantsLightPrepare(new QualityGovernor("low", "auto"))).toBe(false); // a ?quality= pin
    // L0 to L3 draw with the shadow map and the rim light, so preparing at
    // any of them compiles exactly L4's state.
    for (const l of QUALITY_LEVELS.slice(0, -1)) expect([l.shadowSize > 0, l.rimLight]).toEqual([true, true]);
    const l4 = QUALITY_LEVELS[QUALITY_LEVELS.length - 1];
    expect([l4.shadowSize > 0, l4.rimLight]).toEqual([false, false]);
    new QualityGovernor("auto", "high");
  });

  it("a battle start gets every shader ready on its first frame, once: its own light state, and under Auto the other one too", () => {
    const build = (pin: "auto" | "high") => {
      const gov = new QualityGovernor("auto", pin);
      const sun = new THREE.DirectionalLight();
      sun.castShadow = true;
      const fill = new THREE.DirectionalLight();
      const lightGroup = new THREE.Group();
      lightGroup.add(sun, fill, new THREE.DirectionalLight());
      let compiles = 0;
      let draws = 0;
      const renderer = {
        shadowMap: { enabled: true, needsUpdate: false },
        getRenderTarget: () => null,
        setRenderTarget: () => {},
        compile: () => void compiles++,
        render: () => void draws++,
        info: { programs: [] },
      };
      const b = {
        quality: gov, sun, fillLight: fill, lightGroup, renderer, composer: { readBuffer: { scissor: new THREE.Vector4(), scissorTest: false } },
        scene: new THREE.Scene(), camera: new THREE.OrthographicCamera(), dying: [], lastFrameAt: 0, resize: () => {},
      } as unknown as Battle3D;
      return { gov, b, compiles: () => compiles, draws: () => draws };
    };
    const auto = build("auto");
    expect(auto.gov.index).toBe(0);
    setDioramaQuality(auto.b, false); // the battle's screen takes over
    sampleQuality(auto.b);
    sampleQuality(auto.b);
    expect(auto.compiles()).toBe(2);
    expect(auto.draws()).toBe(1); // what it hides, drawn once behind the scenes (drawHiddenOnce)
    const pinned = build("high");
    setDioramaQuality(pinned.b, false);
    sampleQuality(pinned.b);
    sampleQuality(pinned.b);
    expect(pinned.compiles()).toBe(1);
    expect(pinned.draws()).toBe(1);
    new QualityGovernor("auto", "high");
  });
});

describe("auto graphics wiring (C44)", () => {
  /** A WebGL context stub answering RENDERER (and the debug extension's unmasked name). */
  const fakeRenderer = (plain: unknown, unmasked: unknown | undefined, throws = false): THREE.WebGLRenderer =>
    ({
      getContext: () => {
        if (throws) throw new Error("context lost");
        return {
          RENDERER: 0x1f01,
          getParameter: (p: number) => (p === 0x1f01 ? plain : p === 0x9246 ? unmasked : null),
          getExtension: (name: string) => (name === "WEBGL_debug_renderer_info" && unmasked !== undefined ? { UNMASKED_RENDERER_WEBGL: 0x9246 } : null),
        };
      },
    }) as unknown as THREE.WebGLRenderer;

  it("reads the renderer string: plain where the browser gives it, unmasked where it masks it", () => {
    expect(rendererName(fakeRenderer("Mali-G52 MC2", "ignored"))).toBe("Mali-G52 MC2"); // Firefox, mobile
    expect(rendererName(fakeRenderer("WebKit WebGL", "ANGLE (Google, SwiftShader)"))).toBe("ANGLE (Google, SwiftShader)"); // Chrome
    expect(rendererName(fakeRenderer("WebKit WebGL", undefined))).toBe("WebKit WebGL"); // no extension: the masked name keys the device
    expect(rendererName(fakeRenderer("", undefined))).toBe("");
    expect(rendererName(fakeRenderer(null, null, true))).toBe(""); // never throws
  });

  it("warms the live state into the composer's target too: a program built for the screen is never the one a battle draws with", () => {
    const readBuffer = {};
    let target: unknown = null;
    const into: unknown[] = [];
    const renderer = { getRenderTarget: () => target, setRenderTarget: (t: unknown) => void (target = t), compile: () => void into.push(target) };
    const b = { renderer, composer: { readBuffer }, scene: new THREE.Scene(), camera: new THREE.OrthographicCamera() } as unknown as Battle3D;
    warmShaders(b);
    expect(into).toEqual([readBuffer]);
    expect(target).toBeNull();
    // The page's first arena is built before the composer: nothing to match yet, so nothing is wasted.
    warmShaders({ ...b, composer: undefined } as unknown as Battle3D);
    expect(into).toHaveLength(1);
  });

  it("draws what a battle hides once, into one unseen pixel, and leaves the scene exactly as it was", () => {
    const scene = new THREE.Scene();
    const shown = new THREE.Mesh(new THREE.BoxGeometry());
    // An empty particle layer, a spell's mark in a hidden group, a lamp that is off, a ribbon with nothing in the air.
    const layer = new THREE.InstancedMesh(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial(), 8);
    layer.count = 0;
    layer.visible = false;
    const spell = new THREE.Group();
    const mark = new THREE.Mesh(new THREE.PlaneGeometry());
    const glow = new THREE.PointLight();
    spell.add(mark, glow);
    spell.visible = false;
    const lamp = new THREE.DirectionalLight();
    lamp.visible = false;
    const ribbon = new THREE.Mesh(new THREE.PlaneGeometry());
    ribbon.geometry.setDrawRange(0, 0);
    ribbon.visible = false;
    scene.add(shown, layer, spell, lamp, ribbon);
    const all = [shown, layer, spell, mark, glow, lamp, ribbon];
    const state = (): unknown[] => all.map((o) => [o.visible, o.frustumCulled, (o as THREE.InstancedMesh).count, { ...(o as THREE.Mesh).geometry?.drawRange }]);
    const before = state();
    const readBuffer = { scissor: new THREE.Vector4(0, 0, 640, 480), scissorTest: false };
    let target: unknown = null;
    let fail = false;
    const seen: unknown[] = [];
    const shadowMap = { needsUpdate: true };
    const render = (): void => {
      seen.push([target === readBuffer, readBuffer.scissor.toArray(), readBuffer.scissorTest, shadowMap.needsUpdate]);
      expect([layer.visible, spell.visible, mark.visible, ribbon.visible]).toEqual([true, true, true, true]);
      expect([layer.count, layer.frustumCulled, ribbon.geometry.drawRange.count]).toEqual([1, false, 3]);
      // A light that is off would make it another scene, with other shaders.
      expect([lamp.visible, glow.visible]).toEqual([false, false]);
      expect(shown.frustumCulled).toBe(true);
      if (fail) throw new Error("context lost");
    };
    const renderer = { getRenderTarget: () => target, setRenderTarget: (t: unknown) => void (target = t), shadowMap, render };
    const b = { renderer, composer: { readBuffer }, scene, camera: new THREE.OrthographicCamera() } as unknown as Battle3D;
    for (fail of [false, true]) {
      drawHiddenOnce(b);
      expect(state()).toEqual(before);
      expect([target, readBuffer.scissor.toArray(), readBuffer.scissorTest, shadowMap.needsUpdate]).toEqual([null, [0, 0, 640, 480], false, true]);
    }
    expect(seen).toEqual([[true, [0, 0, 1, 1], true, false], [true, [0, 0, 1, 1], true, false]]);
    drawHiddenOnce({ ...b, composer: undefined } as unknown as Battle3D);
    expect(seen).toHaveLength(2);
  });

  it("compiles the other light state into the composer's target, then puts everything back", () => {
    const gov = new QualityGovernor("auto", "auto");
    gov.configure({ level: 3, helped: true, reprobe: false, source: "memory" });
    const sun = new THREE.DirectionalLight();
    sun.castShadow = true;
    const fill = new THREE.DirectionalLight();
    const rim = new THREE.DirectionalLight();
    const lightGroup = new THREE.Group();
    lightGroup.add(sun, fill, rim);
    const readBuffer = { isRenderTarget: true };
    const seen: { map: boolean; cast: boolean; rim: boolean; fill: boolean; target: unknown }[] = [];
    let target: unknown = null;
    const renderer = {
      shadowMap: { enabled: true },
      getRenderTarget: () => target,
      setRenderTarget: (t: unknown) => void (target = t),
      compile: () => void seen.push({ map: renderer.shadowMap.enabled, cast: sun.castShadow, rim: rim.visible, fill: fill.visible, target }),
    };
    const b = { quality: gov, sun, fillLight: fill, lightGroup, renderer, composer: { readBuffer }, scene: new THREE.Scene(), camera: new THREE.OrthographicCamera() } as unknown as Battle3D;
    prepareLightVariants(b);
    // At L3 (shadows and rim on) it compiles L4's state: no shadow map, no rim; the fill stays.
    expect(seen).toEqual([{ map: false, cast: false, rim: false, fill: true, target: readBuffer }]);
    expect([renderer.shadowMap.enabled, sun.castShadow, rim.visible, target]).toEqual([true, true, true, null]);
    // At L4 it compiles the way back up (shadows and rim on), and restores L4's state.
    gov.setPref("low");
    renderer.shadowMap.enabled = false;
    sun.castShadow = false;
    rim.visible = false;
    prepareLightVariants(b);
    expect(seen[1]).toEqual({ map: true, cast: true, rim: true, fill: true, target: readBuffer });
    expect([renderer.shadowMap.enabled, sun.castShadow, rim.visible, target]).toEqual([false, false, false, null]);
    gov.setPref("high");
  });
});
