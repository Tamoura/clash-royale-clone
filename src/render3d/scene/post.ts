/**
 * Renderer and post stack: the WebGL renderer with static (on-demand)
 * shadows and filmic tone mapping, a three-pass composer (render, bloom,
 * one fused final pass), and the quality ladder's application: resolution,
 * bloom size, shadow-map size, FXAA and the rim light, live from Settings.
 */
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { FXAAShader } from "three/examples/jsm/shaders/FXAAShader.js";
import type { Battle3D } from "../scene3d";
import { getPrefs, onPrefs } from "../../ui/prefs";
import { LOOK } from "./common";
import { setOutlinesVisible } from "../outlineMaterial";
import { SCREEN_FLASH_MAX } from "../look/material";
import { DEFAULT_GRADE, DUSK_GRADE, DUSK_SHARE, EVENING_GRADE, EVENING_SHARE, FILM_SIZE, GRADE_LIMITS, bakeFilm, towardPair, type FilmGrade } from "../look/film";
import type { ArenaLook } from "../arenaLooks";
import {
  QUALITY_LEVELS,
  autoStartFor,
  currentQuality,
  deviceKey,
  firstGuessLevel,
  gfxBuildTag,
  outlinesEnabled,
  readGfxMemory,
  recordGfx,
  writeGfxMemory,
  type QualityLevel,
  type StorageLike,
} from "../quality";
import { noteLowGraphics, registerGfxNote } from "../gfxNote";
import { applyArenaQuality } from "./arena/build";

/**
 * The bloom contract (art bible section 5): only emissive cores (fireball and
 * comet cores, sparks, elixir, lanterns and neon at night, lava) exceed the
 * linear threshold. Lit albedo stays under it: a white toon surface under the
 * full daylight rig reads about 0.8 linear (the diffuse BRDF divides by pi).
 */
export const BLOOM = { threshold: 0.92, strength: 0.32, radius: 0.3 } as const;
/**
 * By night the same cores (the threshold never moves) glow a little stronger
 * and reach further, so a lamp wears a soft halo in its own colour.
 */
export const NIGHT_BLOOM = { strength: 0.5, radius: 0.6 } as const;
/** setFlash never whites out more than this. */
export const MAX_FLASH = SCREEN_FLASH_MAX;

/** The still grain's size, screen values 0..1 (levels with QualityLevel.grain). */
export const GRAIN = 1.4 / 255;

const clampTo = (v: number, [lo, hi]: readonly [number, number]): number => Math.min(hi, Math.max(lo, v));

/** The look's grade held inside GRADE_LIMITS (film.ts). */
export function gradeFor(look: Pick<ArenaLook, "grade">): FilmGrade {
  const g = { ...DEFAULT_GRADE, ...(look.grade ?? {}) };
  for (const k of ["saturation", "contrast", "vignette", "split", "lift", "moon"] as const) g[k] = clampTo(g[k], GRADE_LIMITS[k]);
  return g;
}

/** The grade a battle opens in and the one its evening ends in; Ramadan's dusk (festive) colours both. */
export function gradesFor(look: Pick<ArenaLook, "grade" | "nightPools">, festive: boolean): [FilmGrade, FilmGrade] {
  const own = gradeFor(look);
  const day = festive ? towardPair(own, DUSK_GRADE, DUSK_SHARE) : own;
  // A night-native look is in its evening from the start.
  return [day, look.nightPools ? day : towardPair(day, EVENING_GRADE, EVENING_SHARE)];
}

/**
 * The whole display transform in one full-screen pass:
 *   graded(uv) = film(hdr(uv))
 * where film is one small 3D table baked per arena (look/film.ts): exposure,
 * ACES, sRGB and the look's grade in a single read, day blending into night.
 * FXAA then runs on the graded colour: three's FXAA reads the colour it
 * outputs through one Sample() hook, which is rewired to graded(). Its 9 to
 * 21 luma reads for edge detection only need a perceptual brightness, so
 * they read the HDR buffer directly (Reinhard, then a square-root gamma)
 * instead of running the full grade each: one grade per pixel, not 10-22.
 * Then the wide layout's edge shade (see setEdgeShade), and a white
 * additive flash goes on last.
 */
export function finalFragmentShader(): string {
  const fxaa = FXAAShader.fragmentShader;
  const sample = /vec4 Sample\(\s*sampler2D\s+tex2D,\s*vec2 uv\s*\)\s*\{[^}]*\}/;
  // The 2-argument overload only (the 5-argument one takes texSize second).
  const luma = /float SampleLuminance\(\s*sampler2D\s+tex2D,\s*vec2 uv\s*\)\s*\{[^}]*\}/;
  const main = /void main\(\)\s*\{[^}]*\}\s*$/;
  if (!sample.test(fxaa) || !luma.test(fxaa) || !main.test(fxaa)) {
    throw new Error("FXAAShader layout changed: update finalFragmentShader()");
  }
  const graded = /* glsl */ `
    uniform float toneMappingExposure;
    uniform sampler3D tFilm;
    uniform float vignette;
    uniform float uFlash;
    uniform float uFxaa;
    uniform float uGrain;
    uniform vec3 uEdge; // edge shade: alpha, left stop, right stop (vUv.x)

    vec4 film( vec4 c, vec2 uv ) {
      vec3 hdr = max( c.rgb, 0.0 );
      vec3 col = texture( tFilm, sqrt( hdr / ( 1.0 + hdr ) ) * ${((FILM_SIZE - 1) / FILM_SIZE).toFixed(6)} + ${(0.5 / FILM_SIZE).toFixed(6)} ).rgb;
      vec2 d = uv - 0.5;
      col *= 1.0 - vignette * smoothstep( 0.35, 0.95, dot( d, d ) * 2.2 );
      return vec4( col, c.a );
    }
    vec4 graded( sampler2D tex2D, vec2 uv ) {
      return film( texture( tex2D, uv ), uv );
    }`;
  return fxaa
    .replace("varying vec2 vUv;", `varying vec2 vUv;\n${graded}`)
    .replace(sample, "vec4 Sample( sampler2D tex2D, vec2 uv ) {\n\t\t\treturn graded( tex2D, uv );\n\t\t}")
    .replace(
      luma,
      /* glsl */ `float SampleLuminance( sampler2D tex2D, vec2 uv ) {
        float l = dot( texture( tex2D, uv ).rgb, vec3( 0.3, 0.59, 0.11 ) ) * toneMappingExposure;
        return sqrt( l / ( 1.0 + l ) );
      }`,
    )
    .replace(
      main,
      /* glsl */ `void main() {
        vec4 col = uFxaa > 0.5 ? ApplyFXAA( tDiffuse, resolution.xy, vUv ) : film( texelFetch( tDiffuse, ivec2( gl_FragCoord.xy ), 0 ), vUv );
        float edge = uEdge.x > 0.0 ? max( 1.0 - vUv.x / uEdge.y, ( vUv.x - uEdge.z ) / ( 1.0 - uEdge.z ) ) : 0.0;
        if ( edge > 0.0 ) col.rgb = mix( col.rgb, vec3( 4.0, 8.0, 20.0 ) / 255.0, uEdge.x * clamp( edge, 0.0, 1.0 ) );
        // A still grain under one step of the screen's own: long night gradients never show bands.
        if ( uGrain > 0.0 ) col.rgb += ( fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ) - 0.5 ) * uGrain;
        gl_FragColor = vec4( min( col.rgb + uFlash, 1.0 ), col.a );
      }`,
    );
}

/** The fused final pass's shader (see finalFragmentShader). */
function finalShader(renderer: THREE.WebGLRenderer): THREE.ShaderMaterialParameters & {
  uniforms: Record<string, THREE.IUniform>;
} {
  return {
    name: "FinalShader",
    uniforms: {
      tDiffuse: { value: null },
      resolution: { value: new THREE.Vector2(1 / 1024, 1 / 512) },
      toneMappingExposure: { value: renderer.toneMappingExposure },
      tFilm: { value: filmTexture() },
      vignette: { value: DEFAULT_GRADE.vignette },
      uFlash: { value: 0 },
      uGrain: { value: 0 },
      uFxaa: { value: 1 },
      uEdge: { value: new THREE.Vector3(...edgeShadeStops(0, 1)) },
    },
    vertexShader: FXAAShader.vertexShader,
    fragmentShader: finalFragmentShader(),
  };
}

/** The film table's texture: FILM_SIZE a side, filled by gradeFilm. */
function filmTexture(): THREE.Data3DTexture {
  const t = new THREE.Data3DTexture(new Uint8Array(FILM_SIZE ** 3 * 4), FILM_SIZE, FILM_SIZE, FILM_SIZE);
  t.format = THREE.RGBAFormat;
  t.type = THREE.UnsignedByteType;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.name = "film";
  return t;
}

interface FilmState {
  look: ArenaLook;
  festive: boolean;
  /** The look's own table and its evening's (the same one for a night-native look). */
  day: Uint8Array;
  night: Uint8Array;
  /** The blend shown now, in FILM_STEPS (-1: none yet). */
  step: number;
}
const FILMS = new WeakMap<Battle3D, FilmState>();
/** Day turns to night in this many steps of the table (each too small to see). */
const FILM_STEPS = 64;

/**
 * Per frame (sky.ts gradeSky): the film follows the evening. Tables are
 * baked when the look or Ramadan's dusk changes, a few milliseconds each;
 * between them a step of the evening only mixes the two. The bloom reaches
 * further by night.
 */
export function gradeFilm(b: Battle3D): void {
  if (!b.finalPass) return;
  const u = b.finalPass.material.uniforms;
  let f = FILMS.get(b);
  if (!f || f.look !== LOOK || f.festive !== b.festive) {
    const [day, night] = gradesFor(LOOK, b.festive);
    const k = b.renderer.toneMappingExposure;
    const table = bakeFilm(day, k);
    f = { look: LOOK, festive: b.festive, day: table, night: night === day ? table : bakeFilm(night, k), step: -1 };
    FILMS.set(b, f);
    u["vignette"].value = day.vignette;
  }
  const step = Math.round(Math.min(1, Math.max(0, b.dayPhase)) * FILM_STEPS);
  if (step === f.step) return;
  f.step = step;
  const tex = u["tFilm"].value as THREE.Data3DTexture;
  const out = tex.image.data as Uint8Array;
  if (f.day === f.night) out.set(f.day);
  else for (let i = 0, t = step / FILM_STEPS; i < out.length; i++) out[i] = f.day[i] + (f.night[i] - f.day[i]) * t + 0.5;
  tex.needsUpdate = true;
  if (b.bloom) {
    const n = Math.max(LOOK.nightPools ? 1 : (LOOK.lampsLit ?? 0), step / FILM_STEPS);
    b.bloom.strength = BLOOM.strength + (NIGHT_BLOOM.strength - BLOOM.strength) * n;
    b.bloom.radius = BLOOM.radius + (NIGHT_BLOOM.radius - BLOOM.radius) * n;
  }
}

/** Push the current look's film grade into the final pass (after a look change). */
export function applyGrade(b: Battle3D): void {
  if (!b.finalPass) return;
  gradeFilm(b);
  // setArenaLook rebuilt the light rig and the set: re-apply the shadow
  // and rim settings to the new lights and re-render the shadow map.
  applyLightQuality(b);
  markShadowsDirty(b);
}

/**
 * The edge shade's darkest alpha (over rgb(4, 8, 20)) at the screen's sides:
 * light, because the long sides are dressed (stands, pavilions, the outer
 * ring) and are worth seeing; it only settles the eye on the board.
 */
const EDGE_SHADE = 0.24;

/**
 * The edge shade's uniform for a board `fieldW` CSS px wide, centred on a
 * `w` CSS px wide canvas: [alpha, left stop, right stop] in uv. It fades
 * from the sides to clear at 22% / 78% of the width, or sooner where the
 * board starts further out; off (alpha 0) without a board or room for it.
 */
export function edgeShadeStops(fieldW: number, w: number): [number, number, number] {
  const half = fieldW / (2 * Math.max(1, w));
  const left = Math.min(0.22, 0.5 - half);
  if (!(fieldW > 0) || left <= 0) return [0, 0.22, 0.78];
  return [EDGE_SHADE, left, Math.max(0.78, 0.5 + half)];
}

/**
 * Wide battles: the world past the stands is bare in some arenas, so shade
 * the screen's outer edges to keep the eye on the board (`fieldW` CSS px
 * wide; 0 turns it off). Drawn in the final pass rather than as a CSS
 * overlay, which was one more full-screen layer to composite every frame.
 */
export function setEdgeShade(b: Battle3D, fieldW: number): void {
  if (fieldW === b.edgeFieldW) return; // a canvas resize re-applies it (applyQuality)
  b.edgeFieldW = fieldW;
  applyEdgeShade(b, b.container.clientWidth || 1);
}

function applyEdgeShade(b: Battle3D, w: number): void {
  if (!b.finalPass) return;
  (b.finalPass.material.uniforms["uEdge"].value as THREE.Vector3).set(...edgeShadeStops(b.edgeFieldW, w));
}

/** Additive white over the whole frame, 0..MAX_FLASH (spell impacts, KOs). */
export function setFlash(b: Battle3D, a: number): void {
  if (!b.finalPass) return;
  b.finalPass.material.uniforms["uFlash"].value = Math.max(0, Math.min(MAX_FLASH, a));
}

/** The battle renderer, mounted in `container`. */
export function createRenderer(container: HTMLElement): THREE.WebGLRenderer {
  // Composer owns the final image; MSAA here would spend mobile bandwidth
  // before the post stack downsamples it again.
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: "high-performance" });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  // Everything that casts a shadow (the set, towers, buildings) stands
  // still, so the depth pass only runs when something marks it dirty.
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  // Daylight grade: filmic tone mapping with a touch of extra
  // exposure keeps the greens punchy without blowing highlights.
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  container.appendChild(renderer.domElement);
  return renderer;
}

/** Anisotropic filtering for oblique ground textures, capped at 4x. */
export function maxAnisotropy(renderer: THREE.WebGLRenderer): number {
  return Math.min(4, renderer.capabilities.getMaxAnisotropy());
}

/**
 * Re-render the shadow map on the next frame: after the set or the light
 * rig is rebuilt, a tower or building appears or changes shape, and every
 * frame while one sinks or collapses.
 */
export function markShadowsDirty(b: Battle3D): void {
  b.renderer.shadowMap.needsUpdate = true;
}

export interface PostStack {
  composer: EffectComposer;
  bloom: UnrealBloomPass;
  finalPass: ShaderPass;
}

/** Build the composer for `b.scene` through `b.camera`. */
export function buildComposer(b: Battle3D): PostStack {
  // Bloom pipeline: only bright pixels (the unlit "glow" materials —
  // lanterns, spell FX, hit-sparks) bloom, so it stays subtle and cheap.
  const composer = new EffectComposer(b.renderer);
  composer.addPass(new RenderPass(b.scene, b.camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), BLOOM.strength, BLOOM.radius, BLOOM.threshold);
  composer.addPass(bloom);
  // One pass for tone mapping, sRGB output, the per-arena grade, FXAA and
  // the flash (formerly three separate full-screen passes).
  const finalPass = new ShaderPass(finalShader(b.renderer));
  // The shader tone-maps itself; keep three from adding its own chunk.
  finalPass.material.toneMapped = false;
  composer.addPass(finalPass);
  b.finalPass = finalPass;
  applyGrade(b);
  countShadowRenders(b);

  // Auto starts where this device left off (or at a first guess); then
  // Settings → Quality applies live (a ?quality= URL pin still wins).
  const device = configureAutoQuality(b);
  b.quality.setPref(getPrefs().quality);
  const q = b.quality;
  console.info(
    q.mode === "auto"
      ? `[graphics] auto starts at L${q.index} (${q.start.source}) on ${device}`
      : `[graphics] pinned ${q.mode} (L${q.index}); auto would start at L${q.start.level} (${q.start.source}) on ${device}`,
  );
  noteIfLow(b);
  onPrefs((p) => {
    // (A disposed scene has left the page; it no longer follows Settings.)
    if (b.quality.setPref(p.quality) && b.renderer.domElement.isConnected) {
      b.resize();
      noteIfLow(b);
    }
  });
  if (typeof document !== "undefined") {
    // Back from another tab: the gap says nothing about speed.
    document.addEventListener("visibilitychange", () => {
      b.lastFrameAt = 0;
      if (!document.hidden) b.quality.rearm();
    });
  }
  return { composer, bloom, finalPass };
}

/**
 * The WebGL renderer string, unmasked where the browser allows it (Chrome
 * masks gl.RENDERER as "WebKit WebGL" and answers through
 * WEBGL_debug_renderer_info; Firefox answers gl.RENDERER directly and warns
 * about the extension), or "" when it is hidden.
 */
export function rendererName(renderer: THREE.WebGLRenderer): string {
  try {
    const gl = renderer.getContext();
    const plain: unknown = gl.getParameter(gl.RENDERER);
    if (typeof plain === "string" && plain.trim() !== "" && !/^(webkit webgl|mozilla)$/i.test(plain.trim())) return plain;
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    const unmasked: unknown = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : null;
    if (typeof unmasked === "string" && unmasked.trim() !== "") return unmasked;
    return typeof plain === "string" ? plain : "";
  } catch {
    return "";
  }
}

function gfxStorage(): StorageLike | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

/**
 * Where Auto starts on this device (C44): its remembered level
 * ('cr-clone-gfx-memory'), else a first guess from the renderer string,
 * else the top of the ladder; and where it settles is remembered for next
 * time. ?gfxguess=off skips the first guess (for testing the slow-window
 * path on a software renderer). Never breaks boot: on any error Auto just
 * starts at the top, as before.
 */
function configureAutoQuality(b: Battle3D): string {
  try {
    registerGfxNote();
    const store = gfxStorage();
    const renderer = rendererName(b.renderer);
    const scr = typeof screen === "undefined" ? null : screen;
    const key = deviceKey(renderer, scr?.width ?? 0, scr?.height ?? 0, window.devicePixelRatio || 1);
    const build = gfxBuildTag(import.meta.url, import.meta.env.DEV);
    const guessOff = new URLSearchParams(location.search).get("gfxguess") === "off";
    const entry = readGfxMemory(store).find((e) => e.key === key);
    const start = autoStartFor(entry, guessOff ? 0 : firstGuessLevel(renderer), build, Date.now());
    b.quality.configure(start, (settled) => {
      writeGfxMemory(store, recordGfx(readGfxMemory(store), key, settled, build, Date.now()));
    });
    return key;
  } catch {
    // no memory, no guess: Auto starts at the top as before
    return "an unknown device";
  }
}

/** Auto graphics is on Low (the bottom level): queue the one-time note. */
function noteIfLow(b: Battle3D): void {
  if (b.quality.mode === "auto" && b.quality.index === QUALITY_LEVELS.length - 1) noteLowGraphics();
}

/** Count real shadow-map renders into b.shadowRenders (for budgets and tests). */
function countShadowRenders(b: Battle3D): void {
  const sm = b.renderer.shadowMap;
  const render = sm.render.bind(sm);
  sm.render = (lights, scene, camera) => {
    if (sm.enabled && (sm.autoUpdate || sm.needsUpdate) && lights.length > 0) b.shadowRenders++;
    render(lights, scene, camera);
  };
}

/** Renderers drawing the home diorama: lighter settings (see setDioramaQuality). */
const dioramaMode = new WeakSet<Battle3D>();

/**
 * Whether a battle start prepares the other light state (see
 * prepareLightVariants): whenever Auto is in charge, at any level. From L0
 * to L3 a step into L4 may come later in the fight (a slideshow jumps
 * straight there from any level; a walk gets there through L3), and from
 * L4 the once-per-session try goes up to L3. A pin never steps by itself.
 */
export function wantsLightPrepare(q: { mode: string }): boolean {
  return q.mode === "auto";
}
/** Scenes whose next battle frame should get every shader of the battle ready (warmShaders, then the other light state). */
const preparePending = new WeakSet<Battle3D>();

/** The rim lights: the directional lights that are neither the sun nor the fill. */
function rimLights(b: Battle3D): THREE.Light[] {
  return b.lightGroup.children.filter(
    (l): l is THREE.DirectionalLight => (l as THREE.DirectionalLight).isDirectionalLight === true && l !== b.sun && l !== b.fillLight,
  );
}

/**
 * Compile, without drawing, every shader of the scene for the light state in
 * force, hidden things too: the spells' layers, the swings' ribbons and the
 * comet are in the scene from the start but first shown in the middle of a
 * fight, where building them froze a slow device for a third of a second.
 *
 * Into the composer's own target, as the scene pass draws: three keys a
 * program by its target (linear, no tone mapping), and one built for the
 * screen is never used again. Before the composer exists (the page's first
 * arena) there is nothing to match: the first frame builds what it shows.
 */
export function warmShaders(b: Battle3D): void {
  if (!b.composer) return;
  const r = b.renderer;
  const was = r.getRenderTarget();
  try {
    r.setRenderTarget(b.composer.readBuffer);
    r.compile(b.scene, b.camera);
  } catch {
    // A failed warm-up only costs a hitch later.
  } finally {
    r.setRenderTarget(was);
  }
}

/**
 * Draw what the battle hides once, into a single pixel of the composer's
 * buffer that no one sees. A built shader is not a ready one: a graphics
 * driver finishes its work at the first draw, so the first Fireball of a
 * session still froze a slow device. Hidden lights stay off (one more light
 * would be another set of shaders) and the shadow map is left alone.
 */
export function drawHiddenOnce(b: Battle3D): void {
  if (!b.composer) return;
  const r = b.renderer;
  const buffer = b.composer.readBuffer;
  const undo: (() => void)[] = [];
  const show = (o: THREE.Object3D, inHidden: boolean): void => {
    const hidden = inHidden || !o.visible;
    if (hidden) {
      const { visible, frustumCulled } = o;
      o.visible = !(o as THREE.Light).isLight;
      o.frustumCulled = false;
      const m = o as THREE.InstancedMesh;
      const count = m.isInstancedMesh ? m.count : 0;
      if (m.isInstancedMesh) m.count = Math.min(1, m.instanceMatrix.count);
      const range = m.isMesh ? m.geometry.drawRange : null;
      const drawn = range?.count ?? 0;
      if (range) range.count = Math.min(drawn || 3, 3);
      undo.push(() => {
        Object.assign(o, { visible, frustumCulled });
        if (m.isInstancedMesh) m.count = count;
        if (range) range.count = drawn;
      });
    }
    for (const c of o.children) show(c, hidden);
  };
  try {
    const { scissor, scissorTest } = buffer;
    const box = scissor.clone();
    const sm = r.shadowMap;
    const stale = sm.needsUpdate;
    const was = r.getRenderTarget();
    undo.push(() => {
      scissor.copy(box);
      buffer.scissorTest = scissorTest;
      sm.needsUpdate = stale;
      r.setRenderTarget(was);
    });
    show(b.scene, false);
    sm.needsUpdate = false;
    scissor.set(0, 0, 1, 1);
    buffer.scissorTest = true;
    r.setRenderTarget(buffer);
    r.render(b.scene, b.camera);
  } catch {
    // Like the warm-up: a failure only costs a hitch later.
  } finally {
    // Backwards, so a geometry two things share gets its first range back.
    for (const back of undo.reverse()) back();
  }
}

/**
 * C44: compile, without drawing, the shader variants for the other side of
 * the light-state line between L3 and L4 (the shadow map and the rim light
 * on or off), so a later step across it mid-fight (L0-L3 down to L4, or the
 * once-per-session try from L4 up to L3) finds every lit program ready
 * instead of compiling them all in one long frame. L0 to L3 share one
 * light state (only the map's size changes), so this covers every level.
 * three keeps each
 * material's programs per light state, so both sets stay live until the
 * material is disposed. Compiled as the composer's scene pass draws (into
 * its render target: linear, no tone mapping), so the keys match. Returns
 * the milliseconds it took.
 */
export function prepareLightVariants(b: Battle3D): number {
  const sun = b.sun;
  const r = b.renderer;
  if (!sun || !b.composer) return 0;
  const t0 = performance.now();
  const shadows = b.quality.level.shadowSize > 0;
  const rim = b.quality.level.rimLight;
  const rims = rimLights(b);
  const saved = { map: r.shadowMap.enabled, cast: sun.castShadow, rims: rims.map((l) => l.visible), target: r.getRenderTarget() };
  try {
    r.shadowMap.enabled = !shadows;
    sun.castShadow = !shadows;
    for (const l of rims) l.visible = !rim;
    r.setRenderTarget(b.composer.readBuffer);
    r.compile(b.scene, b.camera);
  } finally {
    r.shadowMap.enabled = saved.map;
    sun.castShadow = saved.cast;
    rims.forEach((l, i) => (l.visible = saved.rims[i]));
    r.setRenderTarget(saved.target);
  }
  return performance.now() - t0;
}

/**
 * The home screen's live arena is a small framed window behind the menus:
 * it renders without bloom at up to the battle's own resolution (lifecycle.ts
 * also halves its frame rate). Off restores the quality level's own settings.
 *
 * Called on every screen change, so off also re-arms the governor: a new
 * battle's start-up hitches (a rematch never passes the diorama) aren't
 * judged as its speed.
 */
export function setDioramaQuality(b: Battle3D, on: boolean): void {
  if (!on) {
    b.quality.rearm();
    // A battle (or the deck picker over one) is starting: get every shader it
    // may show ready during its countdown, and under Auto the other side of
    // the light-state line too (see prepareLightVariants), so nothing
    // compiles mid-fight.
    preparePending.add(b);
  }
  if (on === dioramaMode.has(b)) return;
  if (on) dioramaMode.add(b);
  else dioramaMode.delete(b);
  b.lastFrameAt = 0; // frame times across the switch say nothing
  b.resize();
}

/**
 * The resolution cap for the diorama window: the battle's 2x, so the first
 * screen a parent sees is as sharp as the game (at 1.25x the keeps were mush
 * and the court's borders jagged on a 2x phone). It still runs at half the
 * frame rate and without bloom, so it costs less than a battle frame.
 */
export const DIORAMA_DPR = 2;

/**
 * The pixel ratio to render a w x h (CSS px) canvas at. A full-screen
 * desktop battle would draw up to 4x the pixels of the old phone-width
 * column, so each quality level holds a big canvas to its pixel budget,
 * trading resolution (never below the level's minScale device px per CSS
 * px) for frame rate. Phones (390x653 @3 at a 2x cap = 1.02M) sit under
 * every budget, so only dprCap moves them.
 */
export function renderDpr(
  w: number,
  h: number,
  device: number,
  level: Pick<QualityLevel, "dprCap" | "pixelBudget" | "minScale">,
  diorama: boolean,
): number {
  const budget = Math.max(level.minScale, Math.sqrt(level.pixelBudget / Math.max(1, w * h)));
  return Math.min(level.dprCap, diorama ? DIORAMA_DPR : Infinity, device || 1, budget);
}

/**
 * Device pixels above which full-size bloom drops to half size. Most phones
 * (a 390x844 screen's 390x653 board @2 = 1.02M) and a 1366x768 laptop
 * (1.05M) keep full bloom. The biggest phones do not: a 430x932 screen's
 * board is 430x727 @2 = 1.25M, as many pixels as a 1440x900 laptop (1.30M)
 * on a phone GPU, so it gets the same half-size bloom. Pixel count can't
 * tell those two apart, and the cheaper frame is the point.
 */
export const BLOOM_HALF_PX = 1.2e6;

/**
 * Bloom resolution as a share of the canvas (1 full, 0.5 half, 0 off) for a
 * level's `levelBloom` on a canvas of `devicePx` device pixels: full-size
 * bloom on a big canvas costs about 30% of the frame and looks much the
 * same at half size (L1's setting). The diorama never blooms.
 */
export function bloomScaleFor(levelBloom: number, devicePx: number, diorama: boolean): number {
  if (diorama) return 0;
  return levelBloom >= 1 && devicePx > BLOOM_HALF_PX ? 0.5 : levelBloom;
}

/** Size the renderer and post stack for the container at the current quality. */
export function applyQuality(b: Battle3D): void {
  const w = b.container.clientWidth || 1;
  const h = b.container.clientHeight || 1;
  const level = b.quality.level;
  const diorama = dioramaMode.has(b);
  const dpr = renderDpr(w, h, window.devicePixelRatio, level, diorama);
  const bloomScale = bloomScaleFor(level.bloom, w * h * dpr * dpr, diorama);
  b.bloom.enabled = bloomScale > 0;
  b.renderer.setPixelRatio(dpr);
  b.renderer.setSize(w, h, false);
  b.composer.setPixelRatio(dpr);
  b.composer.setSize(w, h);
  // UnrealBloomPass already blurs from a half-size target; a bloom scale
  // below 1 shrinks the whole chain further (L1: a quarter of the canvas).
  if (bloomScale > 0 && bloomScale < 1) {
    b.bloom.setSize(Math.max(2, Math.round(w * dpr * bloomScale)), Math.max(2, Math.round(h * dpr * bloomScale)));
  }
  const u = b.finalPass.material.uniforms;
  (u["resolution"].value as THREE.Vector2).set(1 / (w * dpr), 1 / (h * dpr));
  u["uFxaa"].value = level.fxaa ? 1 : 0;
  u["uGrain"].value = level.grain ? GRAIN : 0;
  applyEdgeShade(b, w);
  applyLightQuality(b);
  setOutlinesVisible(outlinesEnabled());
  applyArenaQuality(b, level);
}

/**
 * The quality level's lighting: sun shadow-map size (or no shadow map at
 * all on the lowest level, where only contact and blob shadows remain) and
 * the cool back-rim light.
 */
function applyLightQuality(b: Battle3D): void {
  const level = b.quality.level;
  const sun = b.sun;
  if (!sun) return;
  const shadows = level.shadowSize > 0;
  if (b.renderer.shadowMap.enabled !== shadows || sun.castShadow !== shadows) {
    // Toggling the light's shadow changes the light state, so every lit
    // material picks up a matching shader variant on its next draw.
    b.renderer.shadowMap.enabled = shadows;
    sun.castShadow = shadows;
    markShadowsDirty(b);
  }
  if (shadows && sun.shadow.mapSize.x !== level.shadowSize) {
    sun.shadow.mapSize.set(level.shadowSize, level.shadowSize);
    sun.shadow.map?.dispose();
    sun.shadow.map = null; // reallocated at the new size on the next render
    markShadowsDirty(b);
  }
  syncTroopCasters(b);
  // The rim is the only directional light that is neither the sun nor the fill.
  for (const light of b.lightGroup.children) {
    if ((light as THREE.DirectionalLight).isDirectionalLight && light !== sun && light !== b.fillLight) {
      light.visible = level.rimLight;
    }
  }
}

const dynState = new WeakMap<Battle3D, boolean>();

/**
 * Real troop shadows follow the LIVE level: every mesh flagged
 * userData.troopCaster joins or leaves the sun's casters whenever the level's
 * answer changes (a Settings change, or the governor stepping down), and the
 * map re-renders once more so no shadow is left frozen where a troop stood.
 * Cheap enough to check every frame (one boolean compare).
 */
function syncTroopCasters(b: Battle3D): void {
  const dyn = dynamicShadows(b);
  if (dynState.get(b) === dyn) return;
  dynState.set(b, dyn);
  b.scene.traverse((o) => {
    if (o.userData.troopCaster) o.castShadow = dyn;
  });
  markShadowsDirty(b);
}

/**
 * Whether troops cast real shadows at this quality: the top level only
 * (QualityLevel.troopShadows). The shadow pass then draws every
 * troop a second time each frame, so the governor's first step down sheds
 * it; lower levels keep the static map and the blob shadows. Both editions.
 */
export function dynamicShadows(b: Battle3D): boolean {
  return troopShadowLevel(b.quality.level);
}

/** Shadow casters each troop may add to the per-frame shadow pass. */
export const TROOP_CASTERS_PER_UNIT = 1;

/**
 * The level test behind dynamicShadows, for code that has no scene at hand:
 * the level's own troopShadows flag (L0 only), on a level that has a shadow
 * map at all. With no argument it reads the live level
 * (quality.currentQuality()), so a troop built after a step-down never casts
 * a frozen shadow.
 */
export function troopShadowLevel(level: Pick<QualityLevel, "shadowSize" | "troopShadows"> = currentQuality()): boolean {
  return level.troopShadows && level.shadowSize > 0;
}

/**
 * Flag `mesh` as its troop's shadow caster (one per unit) and set its
 * castShadow for the live level; post.ts keeps it in step from then on.
 */
export function registerTroopCaster(mesh: THREE.Object3D): void {
  mesh.userData.troopCaster = true;
  mesh.castShadow = troopShadowLevel();
}

/** True for one more frame after a tower stops sinking, to drop its shadow. */
const sinkingLastFrame = new WeakSet<Battle3D>();

/**
 * After each frame: feed the frame time to the quality governor (re-size
 * when it steps), and keep the shadow map fresh while a tower or building
 * sinks or collapses.
 */
export function sampleQuality(b: Battle3D): void {
  syncTroopCasters(b);
  const sinking = b.dying.some((d) => !d.view.isTroop);
  if (sinking || sinkingLastFrame.has(b) || dynamicShadows(b)) markShadowsDirty(b);
  if (sinking) sinkingLastFrame.add(b);
  else sinkingLastFrame.delete(b);

  if (preparePending.has(b)) {
    // The battle's first frame has drawn (what it shows is built): now what
    // it hides, and under Auto the other light state, inside the start-up
    // grace, before any step.
    preparePending.delete(b);
    try {
      const count = (): number => b.renderer.info?.programs?.length ?? 0;
      const [t0, n0] = [performance.now(), count()];
      warmShaders(b);
      drawHiddenOnce(b);
      const [t1, n1] = [performance.now(), count()];
      const other = wantsLightPrepare(b.quality) ? `, the other light state in ${Math.round(prepareLightVariants(b))} ms (${count() - n1} more)` : "";
      console.info(`[graphics] L${b.quality.index}: battle shaders ready in ${Math.round(t1 - t0)} ms (${n1 - n0} new)${other}`);
    } catch {
      // never worth a broken frame: a later step just compiles as before
    }
    b.lastFrameAt = 0; // the compile is not a frame time
    return;
  }
  const now = performance.now();
  if (dioramaMode.has(b)) {
    // The diorama renders every other frame on purpose: not a speed signal.
    b.lastFrameAt = 0;
    return;
  }
  const visible = typeof document === "undefined" || document.visibilityState !== "hidden";
  if (b.lastFrameAt > 0 && b.quality.sample((now - b.lastFrameAt) / 1000, visible)) {
    b.resize();
    if (b.quality.mode === "auto") console.info(`[graphics] auto: L${b.quality.index}`);
    noteIfLow(b);
  }
  b.lastFrameAt = now;
}
