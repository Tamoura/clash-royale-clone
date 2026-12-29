/**
 * Sacred marks are never decoration. The Golden Age edition is for Gulf
 * families: a Quran annotation sign used as an ornament (the Rub el Hizb
 * U+06DE once sat above the card hand) or an honorific ligature such as the
 * Bismillah would be disrespectful. This fails if one appears, typed or as a
 * CSS escape, in the stylesheets, index.html or the app's sources.
 *
 * Nor is a crescent ever on something that is smashed in play, or on the
 * first screen's art: the towers' domes carry brass tops, the side towers'
 * banners are plain, and the Golden Age card shows a palace gate under the
 * floor's rosette. The towers are built here exactly as the game builds
 * them, with every ring and cut-out shape recorded, so a crescent cannot
 * come back by any route (a part arc of a ring, or a disc with a hole off
 * its centre).
 */
// Vitest blanks every stylesheet import (even ?raw), so files are read from
// disk. The project ships no Node typings (browser code only), hence the directive.
// @ts-expect-error -- "node:fs" has no type declarations here; Vitest runs in Node.
import { readdirSync, readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import type { Entity } from "../game/battle";
import { EDITION_COPY, editionArtMarkup } from "./screens/editionGate";
import { buildTowerMesh } from "../render3d/scene/views/towers";
import { craftKeep } from "../render3d/scene/views/towerCraft";
import { towerFlair, towerStyle, trimFlair } from "../render3d/scene/views/towerStyles";
import { ARABIC_LOOK } from "../render3d/arenaLooks";
import { brassFinial, lanternGate, makeLantern, onionDome, towerDome } from "../render3d/scene/arena/build";
import { toon } from "../render3d/characters3d";
import { THEME } from "../render3d/theme";
import { crestPatternArt, eidCrestArt, lanternStringArt, rosetteArt } from "./crestArt";
import { PLAYER_CRESTS, playerCrestArt } from "./playerCrests";
import { ICON_NAMES, icon } from "./icons";
import { FESTIVE_WORDS } from "./festiveSheet";
import { allPortraits, markArt } from "./adventureArt";
import { lookArt } from "./screens/wardrobe";
import { setViewSide } from "../render3d/scene/common";
import { arenaPicture } from "./arenaArt";
import { lanePicture } from "./bannersArt";
import { ARENAS } from "../meta/arenas";
import { helperCrestArt } from "./helperArt";
import { DIZZY_SWIRL_SVG } from "./whatsNew";
import { ATLAS_GRID, ATLAS_SIZE, CELL, DECAL_COLS, paintDecalAtlas, paintParticleAtlas } from "../render3d/scene/fx/atlas";
import { paintGlyphs } from "../render3d/scene/fx/glyphs";
import { FACE_CELLS, SMUDGE, SMUDGES, paintEyes, paintIce } from "../render3d/scene/fx/faces";
import { ASH, ASH_LEAVES } from "../render3d/cast/bake";
import { paintStunSwirls } from "../render3d/scene/views/troops";
import { STONE_COURSES, STONE_PX, paintStone, paintZelligeBand } from "../render3d/scene/views/towerCraft";
import { bandMotif, GROUND_PX, ZELLIGE_BAND } from "../render3d/scene/arena/groundPaint";
import { rosetteShapes } from "../render3d/scene/arena/build";
import { CELL_BOX, SIGNS, paintStreetAtlas } from "../render3d/scene/arena/streetAtlas";
import { legendaryFinish } from "./cardFrame";
import { DECK, TOKEN_IDS, getCard } from "../game/cards";
import { EMOTE_ARTS, emoteSvg } from "./emoteArt";
import { svgNewPlayer } from "./screens/players";
import { BANNER_LOOKS, plantedBanner } from "./bannersArt";
import { codeAnimalSvg } from "./codeAnimals";
import { CODE_WORDS } from "../net/codewords";
import { BANNER_IDS, OUTFIT_IDS, TRIM_IDS } from "../meta/wardrobe";
import { MOON_SEAS } from "../render3d/scene/sky";
import { LightPools } from "../render3d/scene/arena/lightPools";
import { Beams, SHAFTS } from "../render3d/scene/arena/beams";

/**
 * Every ring and every shape with a hole the code makes while `on`; with
 * `keepOnly`, only while a keep (the tower's building) is being crafted, so
 * the crew on top (an archer's bow is a part ring too) is not counted.
 */
const seen = vi.hoisted(() => ({ on: false, keepOnly: false, inKeep: 0, keeps: 0, arcs: [] as number[], lunes: 0 }));
const recording = (): boolean => seen.on && (!seen.keepOnly || seen.inKeep > 0);

vi.mock("../render3d/scene/views/towerCraft", async (importOriginal) => {
  const m = await importOriginal<typeof import("../render3d/scene/views/towerCraft")>();
  return {
    ...m,
    craftKeep: (...a: Parameters<typeof m.craftKeep>) => {
      seen.keeps++;
      seen.inKeep++;
      try {
        return m.craftKeep(...a);
      } finally {
        seen.inKeep--;
      }
    },
  };
});

vi.mock("three", async (importOriginal) => {
  const T = await importOriginal<typeof import("three")>();
  /** A disc with a hole off its centre is a crescent, whatever it is called. */
  const lune = (shapes: unknown): boolean =>
    ([] as THREE.Shape[]).concat((shapes as THREE.Shape[] | THREE.Shape | undefined) ?? []).some((sh) =>
      (sh.holes ?? []).some((hole) => {
        const box = (pts: THREE.Vector2[]) => new T.Box2().setFromPoints(pts);
        const outer = box(sh.getPoints());
        const inner = box(hole.getPoints());
        const size = outer.getSize(new T.Vector2()).length();
        return outer.getCenter(new T.Vector2()).distanceTo(inner.getCenter(new T.Vector2())) > size * 0.05;
      }),
    );
  class TorusGeometry extends T.TorusGeometry {
    constructor(...a: ConstructorParameters<typeof T.TorusGeometry>) {
      super(...a);
      if (recording()) seen.arcs.push(this.parameters.arc);
    }
  }
  class ShapeGeometry extends T.ShapeGeometry {
    constructor(...a: ConstructorParameters<typeof T.ShapeGeometry>) {
      super(...a);
      if (recording() && lune(a[0])) seen.lunes++;
    }
  }
  class ExtrudeGeometry extends T.ExtrudeGeometry {
    constructor(...a: ConstructorParameters<typeof T.ExtrudeGeometry>) {
      super(...a);
      if (recording() && lune(a[0])) seen.lunes++;
    }
  }
  return { ...T, TorusGeometry, ShapeGeometry, ExtrudeGeometry };
});

/** Quran annotation signs (U+06D6 to U+06ED) and honorific ligatures (U+FDFA to U+FDFD). */
const SACRED_CHAR = /[ۖ-ۭﷺ-﷽]/u;
/** The same code points written as a CSS or JS escape ("\06DE", "۞"). */
const SACRED_ESCAPE = /\\(?:u0?|0*)(?:6D[6-9A-F]|6E[0-9A-D]|FDF[A-D])(?![0-9A-F])/i;

const ROOT = decodeURIComponent(new URL("../../", import.meta.url).pathname);

/** Every file under src/ whose name passes `keep`, read from disk, by path from the repo root. */
function read(keep: (name: string) => boolean): Record<string, string> {
  const out: Record<string, string> = {};
  for (const f of readdirSync(`${ROOT}src`, { recursive: true, encoding: "utf8" }) as string[]) {
    const name = f.replace(/\\/g, "/");
    if (keep(name)) out[`src/${name}`] = readFileSync(`${ROOT}src/${name}`, "utf8") as string;
  }
  return out;
}

const styles = read((f) => f.endsWith(".css"));
const sources = read((f) => /\.(ts|html)$/.test(f) && !f.endsWith(".test.ts"));
const indexHtml = readFileSync(`${ROOT}index.html`, "utf8");

const offences = (files: Record<string, string>): string[] =>
  Object.entries(files)
    .filter(([, text]) => SACRED_CHAR.test(text) || SACRED_ESCAPE.test(text))
    .map(([file]) => file);

/**
 * The gold ball-and-crescent finial the Golden Age once put on its domes and
 * bridge gateways, kept here only so the guard can prove it still sees one
 * (the game itself no longer draws it anywhere).
 */
function crescentFinial(s: number): THREE.Group {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.SphereGeometry(s * 0.3, 8, 6), toon(THEME.gold)));
  const cres = new THREE.Mesh(new THREE.TorusGeometry(s * 0.55, s * 0.15, 8, 16, Math.PI * 1.35), toon(THEME.goldLight));
  cres.position.y = s * 1.05;
  cres.rotation.z = Math.PI * 0.33;
  g.add(cres);
  return g;
}
/** An onion dome under that old crescent. */
const crescentDome = (r: number, color: number): THREE.Group => onionDome(r, color, crescentFinial);

describe("no sacred mark used as an ornament", () => {
  it("reads the stylesheets and the sources", () => {
    expect(styles["src/ui/style.css"]).toMatch(/#hud::before/);
    expect(Object.keys(styles).length).toBeGreaterThan(5);
    expect(sources["src/main.ts"]?.length).toBeGreaterThan(1000);
  });

  it("finds none in a stylesheet, index.html or a source file", () => {
    expect(offences(styles)).toEqual([]);
    expect(offences(sources)).toEqual([]);
    expect(offences({ "index.html": indexHtml })).toEqual([]);
  });

  it("would catch each form (the guard itself works)", () => {
    for (const slip of ['content: "\\2726 \\06DE \\2726";', 'content: "\\6DE";', "۞", "۝", "﷽", 'el.textContent = "\\u06DE";']) {
      expect(offences({ slip }), slip).toEqual(["slip"]);
    }
    for (const fine of ['content: "\\2022 \\2022";', "درب الرايات", "المشاة", 'content: "\\06DEAD";']) {
      expect(offences({ fine }), fine).toEqual([]);
    }
  });
});

/**
 * Run `build` and report the crescents it made: part rings and off-centre
 * cut-outs (with `keepOnly`, inside the keep only), and how many keeps it built.
 */
function crescentsIn(build: () => void, keepOnly = false): { partRings: number; lunes: number; keeps: number } {
  seen.arcs.length = 0;
  seen.lunes = 0;
  seen.keeps = 0;
  seen.keepOnly = keepOnly;
  seen.on = true;
  try {
    build();
  } finally {
    seen.on = false;
  }
  return { partRings: seen.arcs.filter((a) => a < Math.PI * 2 - 1e-6).length, lunes: seen.lunes, keeps: seen.keeps };
}

describe("no crescent on a tower that is smashed in battle", () => {
  beforeEach(() => {
    // Node test env: a no-op 2D canvas for the stone, tile, crack, pill and badge textures.
    const ctx = new Proxy({}, { get: () => () => ({ addColorStop() {}, width: 0 }), set: () => true });
    vi.stubGlobal("document", { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) });
  });
  afterEach(() => {
    setViewSide("player");
    vi.unstubAllGlobals();
  });

  const tower = (side: "player" | "enemy", kind: Entity["kind"]): Entity =>
    ({ id: 1, side, kind, hp: 1400, maxHp: 1400, x: 3.5, y: side === "player" ? 25.5 : 6.5, active: true }) as Entity;

  it("the guard sees a crescent finial, on its own and inside a keep (the guard itself works)", () => {
    expect(crescentsIn(() => crescentFinial(1)).partRings).toBe(1);
    expect(crescentsIn(() => crescentDome(0.3, 0xffffff)).partRings).toBe(1);
    const keep = () =>
      craftKeep({
        king: true, radius: 1.28, height: 2.7, team: 0x3b82f6, enemyTeam: false, camSide: 1, facing: -1,
        gun: true, flair: towerFlair(0), style: towerStyle(ARABIC_LOOK, "golden"), dome: crescentDome,
      }).mesh.geometry.dispose();
    expect(crescentsIn(keep, true).partRings).toBeGreaterThan(0);
    // A crescent cut from a disc (a hole off its centre) is caught too.
    const disc = new THREE.Shape().absarc(0, 0, 1, 0, Math.PI * 2, false);
    disc.holes.push(new THREE.Path().absarc(0.4, 0, 0.8, 0, Math.PI * 2, true));
    expect(crescentsIn(() => new THREE.ExtrudeGeometry(disc, { depth: 0.1 })).lunes).toBe(1);
    const ring = new THREE.Shape().absarc(0, 0, 1, 0, Math.PI * 2, false);
    ring.holes.push(new THREE.Path().absarc(0, 0, 0.8, 0, Math.PI * 2, true));
    expect(crescentsIn(() => new THREE.ShapeGeometry(ring)).lunes).toBe(0);
  });

  it("the Golden Age side towers and king carry brass tops and plain banners, from either viewpoint", () => {
    for (const view of ["player", "enemy"] as const) {
      setViewSide(view);
      for (const side of ["player", "enemy"] as const) {
        for (const kind of ["princess-tower", "king-tower"] as const) {
          expect(crescentsIn(() => buildTowerMesh(tower(side, kind)), true), `${view} view, ${side} ${kind}`).toEqual({ partRings: 0, lunes: 0, keeps: 1 });
        }
      }
    }
  });

  it("with every flair tier (gilded tops, jewel crest)", () => {
    for (const tier of [0, 1, 2]) {
      for (const king of [false, true]) {
        const build = () =>
          craftKeep({
            king, radius: king ? 1.28 : 0.95, height: king ? 2.7 : 2.15, team: 0x3b82f6, enemyTeam: false, camSide: 1,
            facing: -1, gun: king, flair: towerFlair(tier), style: towerStyle(ARABIC_LOOK, "golden"), dome: towerDome,
          }).mesh.geometry.dispose();
        expect(crescentsIn(build), `tier ${tier} ${king ? "king" : "side tower"}`).toEqual({ partRings: 0, lunes: 0, keeps: 1 });
      }
    }
    expect(crescentsIn(() => brassFinial(1))).toEqual({ partRings: 0, lunes: 0, keeps: 0 });
  });

  it("with every wardrobe trim and banner pattern: plain shapes, no crescent, no sign (S36)", () => {
    for (const trim of ["stone", "gold", "ruby", "copper", "marble", "emerald"] as const) {
      for (const banner of ["usual", "stripes", "diamonds", "chevrons", "tree", "crest", "pennants", "quarters"] as const) {
        for (const king of [false, true]) {
          const build = () =>
            craftKeep({
              king, radius: king ? 1.28 : 0.95, height: king ? 2.7 : 2.15, team: 0x3b82f6, enemyTeam: false, camSide: 1,
              facing: -1, gun: king, flair: trimFlair(trim), banner, style: towerStyle(ARABIC_LOOK, "golden"), dome: towerDome,
            }).mesh.geometry.dispose();
          expect(crescentsIn(build), `${trim} trim, ${banner} banner, ${king ? "king" : "side tower"}`).toEqual({ partRings: 0, lunes: 0, keeps: 1 });
        }
      }
    }
  });

  it("costs no more triangles than the crescent tops did, and stays one mesh per keep", () => {
    for (const king of [false, true]) {
      const tris = (dome: typeof towerDome) => {
        const k = craftKeep({
          king, radius: king ? 1.28 : 0.95, height: king ? 2.7 : 2.15, team: 0x3b82f6, enemyTeam: false, camSide: 1,
          facing: -1, gun: king, flair: towerFlair(2), style: towerStyle(ARABIC_LOOK, "golden"), dome,
        });
        const n = k.mesh.geometry.getAttribute("position").count / 3;
        expect(k.mesh.isMesh).toBe(true);
        k.mesh.geometry.dispose();
        return n;
      };
      expect(tris(towerDome)).toBeLessThan(tris(crescentDome));
    }
  });

  it("each brass top reaches as high as the crescent did (plates and framing keep their measure)", () => {
    const top = (g: THREE.Object3D) => new THREE.Box3().setFromObject(g).max.y;
    expect(top(brassFinial(1))).toBeCloseTo(1.75, 6);
    expect(top(brassFinial(1))).toBeLessThanOrEqual(top(crescentFinial(1)) + 1e-6);
  });
});

/**
 * Owner rule: no crescent is drawn anywhere, so the arena's fixed pieces
 * carry brass tops too (S06, round 9): the bridges' lantern gates and the
 * domes on their posts.
 */
describe("no crescent on the Golden Age bridges", () => {
  it("the lantern gate and the post domes carry no ring, lune or crescent, and the domes brass tops", () => {
    // The gate was a horseshoe arch (two half rings) until round 14; it is two
    // posts with a lantern each now, and no part of a ring is left on it.
    expect(crescentsIn(() => lanternGate())).toEqual({ partRings: 0, lunes: 0, keeps: 0 });
    expect(seen.arcs.filter((a) => a < Math.PI * 2 - 1e-6)).toEqual([]);
    expect(crescentsIn(() => onionDome(0.16, THEME.teal))).toEqual({ partRings: 0, lunes: 0, keeps: 0 });
    expect(onionDome(0.16, THEME.teal).children[3].name).toBe("brass-finial");
  });

  it("the night sky's moon is round in both editions (its shader has no bite to take)", () => {
    const sky = sources["src/render3d/scene/sky.ts"];
    expect(sky).toMatch(/const MOON_FRAG/);
    expect(sky).not.toMatch(/uCrescent|bite/);
  });
});

/**
 * Sub-paths drawn only with arcs (two or more): a crescent, or a lune. A
 * path that mixes in straight lines (a horseshoe arch, a window) is not one.
 */
function arcOnlySubpaths(markup: string): string[] {
  const out: string[] = [];
  for (const [, d] of markup.matchAll(/\sd="([^"]+)"/g)) {
    for (const sub of d.split(/(?=[Mm])/)) {
      const cmds = [...sub.matchAll(/([A-Za-z])([^A-Za-z]*)/g)].filter(([, c]) => !/[MmZz]/.test(c));
      if (!cmds.length || !cmds.every(([, c]) => c === "A" || c === "a")) continue;
      const arcs = cmds.reduce((n, [, , args]) => n + Math.round((args.match(/-?\d*\.?\d+(?:e-?\d+)?/gi) ?? []).length / 7), 0);
      if (arcs >= 2) out.push(sub);
    }
  }
  return out;
}

describe("the first screen's art carries no crescent", () => {
  const OLD_CREST = '<path fill="#ffe08a" d="M37.5 24.5a12.5 12.5 0 1 0 0 23 10 10 0 1 1 0-23z"/>';

  it("the guard sees the crescent the Golden Age card used to show (the guard itself works)", () => {
    expect(arcOnlySubpaths(OLD_CREST)).toHaveLength(1);
    expect(arcOnlySubpaths('<path d="M62 11A4 4 0 1 0 62 17.5A3.2 3.2 0 1 1 62 11Z"/>')).toHaveLength(1);
    // A horseshoe arch, a round window and a battlement are not crescents.
    expect(arcOnlySubpaths('<path d="M54 90V79A7 7 0 1 1 66 79V90z"/><path d="M20.5 68v-4a2.5 2.5 0 1 1 5 0v4z"/>')).toEqual([]);
  });

  it("neither edition's card draws one, and the Golden Age card has domes, not crescents", () => {
    for (const v of ["clash", "islamic"] as const) expect(arcOnlySubpaths(editionArtMarkup(v)), v).toEqual([]);
    const golden = editionArtMarkup("islamic");
    expect(golden).toMatch(/class="v2-skyline"/);
    expect(golden).toMatch(/class="v2-crest"/);
  });

  it("the tagline names domed towers, in both languages", () => {
    const c = EDITION_COPY.islamic;
    expect(c.tagEn).toBe("Faris riders, camels and domed towers");
    expect(c.tagAr).toBe("فرسان وجِمال وأبراج القباب");
    for (const v of ["clash", "islamic"] as const) {
      const all = Object.values(EDITION_COPY[v]).join(" ");
      expect(all).not.toMatch(/crescent/i);
      expect(all).not.toMatch(/هلال|أهل[ةّ]/);
    }
  });
});

/**
 * No star drawn in the Golden Age's pictures either (owner rule): not the
 * eight-point star made of two equal squares sharing a centre, one turned
 * 45 degrees (the same rule the troop rigs keep, goldenTroopRigs.test.ts),
 * and not a star outline whose corners step in and out round a centre.
 * Read from every picture a stylesheet draws (the menus' lattice behind
 * Settings, What's new, the greetings, the wardrobe and the hand tray) and
 * from the first screen's art. Straight-edged shapes only: <rect> (with a
 * rotate), <polygon> and the M/L/H/V parts of a path.
 */
type Pt = readonly [number, number];

/** Closed straight-edged outlines in SVG markup, as corner lists. */
function outlines(svg: string): Pt[][] {
  const out: Pt[][] = [];
  const near = (a: Pt, b: Pt): boolean => Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-6;
  const attr = (tag: string, name: string): string | undefined => new RegExp(`\\s${name}=['"]([^'"]+)['"]`).exec(tag)?.[1];
  const rotate = (tag: string, pts: Pt[]): Pt[] => {
    const t = /rotate\(\s*(-?[\d.]+)(?:[\s,]+(-?[\d.]+)[\s,]+(-?[\d.]+))?\s*\)/.exec(attr(tag, "transform") ?? "");
    if (!t) return pts;
    const a = (Number(t[1]) * Math.PI) / 180;
    const [cx, cy] = [Number(t[2] ?? 0), Number(t[3] ?? 0)];
    return pts.map(([x, y]) => [cx + (x - cx) * Math.cos(a) - (y - cy) * Math.sin(a), cy + (x - cx) * Math.sin(a) + (y - cy) * Math.cos(a)] as const);
  };
  for (const [tag] of svg.matchAll(/<rect\b[^>]*>/g)) {
    const [x, y, w, h] = ["x", "y", "width", "height"].map((n) => Number(attr(tag, n) ?? 0));
    if (w > 0 && h > 0) out.push(rotate(tag, [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]));
  }
  for (const [tag] of svg.matchAll(/<polygon\b[^>]*>/g)) {
    const n = (attr(tag, "points") ?? "").match(/-?\d*\.?\d+/g)?.map(Number) ?? [];
    const pts: Pt[] = [];
    for (let i = 0; i + 1 < n.length; i += 2) pts.push([n[i], n[i + 1]]);
    if (pts.length >= 3) out.push(rotate(tag, pts));
  }
  for (const [tag] of svg.matchAll(/<path\b[^>]*>/g)) {
    const toks = (attr(tag, "d") ?? "").match(/[A-Za-z]|-?\d*\.?\d+(?:e-?\d+)?/gi) ?? [];
    let cmd = "";
    let cur: Pt = [0, 0];
    let poly: Pt[] = [];
    let straight = true;
    const flush = (closed: boolean): void => {
      if (straight && poly.length >= 3 && (closed || near(poly[0], poly[poly.length - 1]))) {
        const pts = near(poly[0], poly[poly.length - 1]) ? poly.slice(0, -1) : poly;
        if (pts.length >= 3) out.push(rotate(tag, pts));
      }
      poly = [];
      straight = true;
    };
    for (let i = 0; i < toks.length; ) {
      if (/[A-Za-z]/.test(toks[i])) {
        cmd = toks[i++];
        if (cmd === "Z" || cmd === "z") {
          const first = poly[0];
          flush(true);
          if (first) cur = first;
        } else if (cmd === "M" || cmd === "m") flush(false);
        continue;
      }
      const n = (k: number): number => Number(toks[i + k]);
      const step = (p: Pt, used: number): void => {
        cur = p;
        poly.push(p);
        i += used;
      };
      if (cmd === "M") { step([n(0), n(1)], 2); cmd = "L"; }
      else if (cmd === "m") { step([cur[0] + n(0), cur[1] + n(1)], 2); cmd = "l"; }
      else if (cmd === "L") step([n(0), n(1)], 2);
      else if (cmd === "l") step([cur[0] + n(0), cur[1] + n(1)], 2);
      else if (cmd === "H") step([n(0), cur[1]], 1);
      else if (cmd === "h") step([cur[0] + n(0), cur[1]], 1);
      else if (cmd === "V") step([cur[0], n(0)], 1);
      else if (cmd === "v") step([cur[0], cur[1] + n(0)], 1);
      else {
        // A curve or an arc: this outline is not straight-edged; skip its numbers.
        straight = false;
        i++;
      }
    }
    flush(false);
  }
  return out;
}

/** The stars in SVG markup: two equal squares on one centre turned 45 degrees, or a star outline. */
function starsIn(svg: string): string[] {
  const found: string[] = [];
  const all = outlines(svg);
  const dist = (a: Pt, b: Pt): number => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const centre = (p: Pt[]): Pt => [p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length];
  const squares = all.flatMap((p) => {
    if (p.length !== 4) return [];
    const sides = p.map((q, i) => dist(q, p[(i + 1) % 4]));
    const side = sides.reduce((a, b) => a + b, 0) / 4;
    const d1 = dist(p[0], p[2]);
    const d2 = dist(p[1], p[3]);
    const square = side > 0 && sides.every((s) => Math.abs(s - side) < side * 0.03) && Math.abs(d1 - d2) < side * 0.03 && Math.abs(d1 - side * Math.SQRT2) < side * 0.05;
    if (!square) return [];
    const turn = ((Math.atan2(p[1][1] - p[0][1], p[1][0] - p[0][0]) * 180) / Math.PI + 360) % 90;
    return [{ c: centre(p), side, turn }];
  });
  for (let i = 0; i < squares.length; i++) {
    for (let j = i + 1; j < squares.length; j++) {
      const [a, b] = [squares[i], squares[j]];
      if (dist(a.c, b.c) > a.side * 0.05 || Math.abs(a.side - b.side) > a.side * 0.06) continue;
      const turn = Math.abs(a.turn - b.turn) % 90;
      if (Math.abs(turn - 45) < 4) found.push(`two squares turned 45 degrees at ${a.c.map((v) => v.toFixed(1)).join(",")}`);
    }
  }
  for (const p of all) {
    if (p.length < 10 || p.length % 2) continue;
    const c = centre(p);
    const r = p.map((q) => dist(q, c));
    const avg = (k: number): number => r.filter((_, i) => i % 2 === k).reduce((a, b) => a + b, 0) / (r.length / 2);
    const [even, odd] = [avg(0), avg(1)];
    const steady = (k: number, m: number): boolean => r.every((v, i) => i % 2 !== k || Math.abs(v - m) < m * 0.08);
    if (steady(0, even) && steady(1, odd) && Math.min(even, odd) / Math.max(even, odd) < 0.9) found.push(`a ${p.length / 2}-point star outline`);
  }
  return found;
}

/** Every picture a stylesheet draws (a data: SVG), decoded, by file. */
function stylesheetPictures(): { file: string; svg: string }[] {
  const out: { file: string; svg: string }[] = [];
  for (const [file, css] of Object.entries(styles)) {
    for (const m of css.matchAll(/url\((["'])data:image\/svg\+xml,(.*?)\1\)/g)) out.push({ file, svg: decodeURIComponent(m[2]) });
  }
  return out;
}

describe("no star in the Golden Age's pictures", () => {
  const OLD_LATTICE =
    "%3Csvg xmlns='http://www.w3.org/2000/svg' width='44' height='44' viewBox='0 0 44 44'%3E%3Cg fill='none' stroke='%23e8c060'%3E" +
    "%3Crect x='12' y='12' width='20' height='20'/%3E%3Cpath d='M22 7.9 36.1 22 22 36.1 7.9 22z'/%3E%3C/g%3E%3C/svg%3E";

  it("the guard sees the old menu lattice's star and the old ten-point gate crest (the guard itself works)", () => {
    expect(starsIn(decodeURIComponent(OLD_LATTICE))).toHaveLength(1);
    // The same star drawn as a rotated rect, or as one path with relative moves.
    expect(starsIn('<rect x="0" y="0" width="10" height="10"/><rect x="0" y="0" width="10" height="10" transform="rotate(45 5 5)"/>')).toHaveLength(1);
    expect(starsIn('<path d="m0 0h10v10h-10zM5 -2.07 12.07 5 5 12.07-2.07 5z"/>')).toHaveLength(1);
    const star = Array.from({ length: 20 }, (_, i) => {
      const a = -Math.PI / 2 + (i * Math.PI) / 10;
      const r = i % 2 ? 24.5 : 30;
      return `${i ? "L" : "M"}${(32 + Math.cos(a) * r).toFixed(2)} ${(36 + Math.sin(a) * r).toFixed(2)}`;
    }).join("");
    expect(starsIn(`<path d="${star}Z"/>`)).toEqual(["a 10-point star outline"]);
    // A lone diamond, a square, a shield and a battlement are not stars.
    expect(starsIn('<path d="M22 8 36 22 22 36 8 22z"/><rect x="2" y="2" width="6" height="6"/><path d="M32 3 58 11v20L32 69 6 31V11z"/>')).toEqual([]);
    expect(starsIn('<path d="M0 90V62h4V40h3v-5h4v5h3v-5h4v5h3v22h4v28z"/>')).toEqual([]);
  });

  it("reads every picture in the stylesheets, the menus' lattice among them", () => {
    const pics = stylesheetPictures();
    expect(pics.length).toBeGreaterThanOrEqual(3);
    const lattice = /--ar-khatam:\s*url\("data:image\/svg\+xml,(.*?)"\)/.exec(styles["src/ui/style.css"])?.[1];
    expect(lattice).toBeDefined();
    expect(outlines(decodeURIComponent(lattice!)).length).toBeGreaterThan(0);
  });

  it("no stylesheet draws a star (the lattice behind Settings, What's new, the greetings, the wardrobe and the hand tray)", () => {
    for (const { file, svg } of stylesheetPictures()) expect(starsIn(svg), `${file}: ${svg.slice(0, 120)}`).toEqual([]);
  });

  it("the first screen's cards draw no star: the Golden Age crest is a rosette of round petals", () => {
    for (const v of ["clash", "islamic"] as const) expect(starsIn(editionArtMarkup(v)), v).toEqual([]);
    const golden = editionArtMarkup("islamic");
    expect(golden).toContain(rosetteArt(32, 36, 20, "#e0b54a", 2));
    // Round petals only: the crest has no pointed outline of ten or more corners.
    const crest = golden.slice(golden.indexOf('class="v2-crest"'));
    expect(outlines(crest).filter((p) => p.length >= 10)).toEqual([]);
  });

  it("the Trophy Trail's arena pictures draw no star, in either edition (S06)", () => {
    for (const a of ARENAS) {
      for (const golden of [false, true]) expect(starsIn(arenaPicture(a.id, golden)), `${a.id} ${golden ? "golden" : "classic"}`).toEqual([]);
    }
  });

  it("no icon of the game's icon set is a star (puzzle difficulty, the Trail's ready rewards, the Trail tab, Profile, gift lines)", () => {
    expect(ICON_NAMES.length).toBeGreaterThan(60);
    for (const name of ICON_NAMES) expect(starsIn(icon(name)), name).toEqual([]);
    // The guard reads the icons' own paths (the old five-point "star" would show).
    expect(starsIn('<path d="m12 2 2.8 6 6.7.7-5 4.5 1.4 6.6L12 16.4l-5.9 3.4 1.4-6.6-5-4.5L9.2 8z"/>')).toEqual(["a 5-point star outline"]);
    // Nor is one named: a puzzle's difficulty is "1 of 3", not "1 of 3 stars".
    const challenges = readFileSync(decodeURIComponent(new URL("./screens/challenges.ts", import.meta.url).pathname), "utf8") as string;
    expect(challenges).toContain("`Difficulty: ${n} of 3`");
    expect(challenges).not.toMatch(/of 3 stars|نجوم|نجمة/);
  });

  it("Four Banners' lane picture draws no star, and its Golden tower is a fort, not a domed shrine", () => {
    for (const golden of [false, true]) {
      for (const planted of [0, 2, 4]) {
        const svg = lanePicture({ size: 4, planted, next: planted < 4, golden, label: "x" });
        expect(starsIn(svg), `${golden} ${planted}`).toEqual([]);
        expect(svg).not.toMatch(/<text|[\u0600-\u06ff]/);
      }
    }
    const golden = lanePicture({ size: 4, planted: 1, next: true, golden: true, label: "x" });
    expect(golden).toContain('class="fb-battlements"');
    // No dome: no rounded roof (a quadratic arc) and no ball on top of the tower.
    const tower = golden.slice(golden.indexOf("x=\"28\" y=\"82\""));
    expect(tower.slice(0, tower.indexOf("fb-battlements") + 200)).not.toMatch(/q0 -18|<circle/);
  });

  it("the Ramadan and Eid pictures draw no star", () => {
    for (const markup of [eidCrestArt(), crestPatternArt(24, 24, 1.25), rosetteArt(20, 20, 8), lanternStringArt(), icon("lantern")]) {
      expect(starsIn(markup)).toEqual([]);
    }
  });
});

/**
 * The Adventure Trail (S38): the Gatekeepers' portraits (both editions'),
 * the banner marks and the kite banner the last Gatekeeper gives. No star,
 * no crescent (no part ring, no arc-only path), no writing; the backdrop
 * behind a head is sky and land, never a halo.
 */
describe("the Adventure Trail's pictures carry no star, crescent or writing", () => {
  const pictures = (): string[] => [
    ...allPortraits(),
    ...(["towers", "crowns", "cards", "hard"] as const).flatMap((m) => [markArt(m, true), markArt(m, false)]),
    lookArt("banner", "kite"),
  ];

  it("no star and no crescent", () => {
    for (const markup of pictures()) {
      expect(starsIn(markup), markup.slice(0, 80)).toEqual([]);
      expect(arcOnlySubpaths(markup), markup.slice(0, 80)).toEqual([]);
    }
  });

  it("drawn, not written", () => {
    for (const markup of pictures()) expect(markup).not.toMatch(/<text|[\u0600-\u06ff]/);
  });

  it("no pale dot in a portrait's sky (a dot in a night sky reads as a star)", () => {
    for (const markup of allPortraits()) {
      for (const m of markup.matchAll(/<circle([^>]*)\/>/g)) {
        const attr = (k: string): number => Number(new RegExp(`\\b${k}="([\\d.]+)"`).exec(m[1])?.[1] ?? NaN);
        const fill = /fill="([^"]+)"/.exec(m[1])?.[1] ?? "";
        const pale = /^#(?:f[0-9a-f]){3}$|^#fff$|^#fff[0-9a-f]{3}$/i.test(fill);
        expect(pale && attr("r") <= 3 && attr("cy") < 36, m[0]).toBe(false);
      }
    }
  });

  it("the kite banner on both tower kinds and from either camera side makes no part ring", () => {
    for (const king of [false, true]) {
      for (const camSide of [1, -1]) {
        const build = () =>
          craftKeep({
            king, radius: king ? 1.28 : 0.95, height: king ? 2.7 : 2.15, team: 0x3b82f6, enemyTeam: false, camSide,
            facing: -camSide, gun: king, flair: trimFlair("jade"), banner: "kite", style: towerStyle(ARABIC_LOOK, "golden"), dome: towerDome,
          }).mesh.geometry.dispose();
        expect(crescentsIn(build), `${king ? "king" : "side tower"}, camera side ${camSide}`).toEqual({ partRings: 0, lunes: 0, keeps: 1 });
      }
    }
  });
});

/**
 * Ramadan and Eid (S50): the lanterns, the lantern string, the Eid crest and
 * its banner pattern are drawn from our own motifs. No crescent (no part
 * ring, no arc-only path), no star, no writing, and no word for one.
 */
describe("Ramadan's lanterns and the Eid crest carry no crescent", () => {
  it("the lanterns hung for Ramadan (the bridges' fanoos, full and lite) make no part ring", () => {
    expect(crescentsIn(() => makeLantern(1))).toEqual({ partRings: 0, lunes: 0, keeps: 0 });
    expect(crescentsIn(() => makeLantern(0.6, true))).toEqual({ partRings: 0, lunes: 0, keeps: 0 });
  });

  it("the crest banner on both tower kinds and from either camera side", () => {
    for (const king of [false, true]) {
      for (const camSide of [1, -1]) {
        const build = () =>
          craftKeep({
            king, radius: king ? 1.28 : 0.95, height: king ? 2.7 : 2.15, team: 0x3b82f6, enemyTeam: false, camSide,
            facing: -camSide, gun: king, flair: trimFlair("gold"), banner: "crest", style: towerStyle(ARABIC_LOOK, "golden"), dome: towerDome,
          }).mesh.geometry.dispose();
        expect(crescentsIn(build), `${king ? "king" : "side tower"}, camera side ${camSide}`).toEqual({ partRings: 0, lunes: 0, keeps: 1 });
      }
    }
  });

  it("the pictures: the crest, its banner pattern, the rosette, the lantern string and the lantern icon", () => {
    const art = [
      eidCrestArt(),
      crestPatternArt(24, 24, 1.25),
      rosetteArt(20, 20, 8),
      lanternStringArt(),
      icon("lantern"),
      // The players' badges (S61): a kite, a flower, a banner, a lion, a falcon, a palm, a boat, a drum.
      ...PLAYER_CRESTS.map((_, i) => playerCrestArt(i)),
    ];
    for (const markup of art) {
      expect(arcOnlySubpaths(markup)).toEqual([]);
      // Drawn, not written: no text in the pictures.
      expect(markup).not.toMatch(/<text|[؀-ۿ]/);
    }
    // The rosette has ten round petals (a flower, not a 5, 6, 8 or 9 pointed star).
    expect((rosetteArt(20, 20, 8).match(/<circle/g) ?? []).length).toBe(10 + 2);
  });

  it("no arena's name, in either edition, names a crescent, a moon or a star", () => {
    expect(ARENAS.find((a) => a.id === "legendary-peak")!.ar).toBe("مدينة الفوانيس");
    for (const a of ARENAS) {
      expect(a.name, a.id).not.toMatch(/crescent|moon|star/i);
      expect(a.ar, a.id).not.toMatch(/هلال|أهل[ةّ]|قمر|نجم|نجوم/);
    }
  });

  it("the greetings name no crescent or star", () => {
    for (const [en, ar] of Object.values(FESTIVE_WORDS)) {
      expect(en).not.toMatch(/crescent|moon|star/i);
      expect(ar).not.toMatch(/هلال|أهل[ةّ]|قمر|نجم|نجوم/);
    }
  });
});

/**
 * The Helper (S55): its crest (a pointing glove on a teal roundel), which
 * is also the badge on the card it plays next. No star, no crescent (the
 * roundel's two circles share one centre, no arc-only path), no writing.
 */
describe("the Helper's crest carries no star, crescent or writing", () => {
  it("no star, no crescent, nothing written", () => {
    for (const markup of [helperCrestArt(), helperCrestArt("helper-badge__art")]) {
      expect(starsIn(markup), markup.slice(0, 80)).toEqual([]);
      expect(arcOnlySubpaths(markup), markup.slice(0, 80)).toEqual([]);
      expect(markup).not.toMatch(/<text|[\u0600-\u06ff]/);
    }
  });

  it("the crest's two circles share one centre", () => {
    const centres = [...helperCrestArt().matchAll(/<circle[^>]*cx="([\d.]+)" cy="([\d.]+)"/g)].map((m) => `${m[1]},${m[2]}`);
    expect(centres.length).toBe(2);
    expect(new Set(centres).size).toBe(1);
  });
});

// ============================================================================
// Round 10: no star of any number of points (four-point sparkles too), no
// crescent and no upright cross is drawn anywhere, in either edition (the
// owner's rule): not typed as a glyph, not in an SVG picture, not cut by a
// stylesheet's clip-path, not painted on a canvas (the battle's effects, the
// damage numbers, the stun swirls, the towers' tile band, the legendary
// card finish, the cards' flat pictures) and not in the floor's tile bands
// or emblem. Each check first proves, on the shape it replaced, that it
// still sees one.
// ============================================================================

/** Star, sparkle, crescent, cross and place-of-worship marks among Unicode's symbols. */
const MARK_RANGES: readonly (readonly [number, number])[] = [
  [0x2020, 0x2021], // daggers (crosses)
  [0x2042, 0x2042], // asterism
  [0x22c6, 0x22c6], // star operator
  [0x2605, 0x2606], // black and white stars
  [0x2625, 0x262f], // ankh, crosses, star and crescent, other faiths' signs
  [0x2638, 0x2638], // wheel of dharma
  [0x263d, 0x263e], // first and last quarter moons
  [0x26e4, 0x26ea], // pentagrams, a shrine, a church
  [0x2719, 0x2743], // the crosses, the six- and eight-point stars, sparkles, asterisks and florettes
  [0x2747, 0x274b], // sparkles and asterisks (the snowflakes 2744-2746 are snow)
  [0x2756, 0x2756], // diamond minus white X
  [0x2b50, 0x2b52], // stars
  [0x1f311, 0x1f320], // the moon's phases and faces, the glowing and shooting stars
  [0x1f386, 0x1f387], // fireworks, sparkler
  [0x1f4ab, 0x1f4ab], // dizzy star
  [0x1f52f, 0x1f52f], // six-pointed star with a dot
  [0x1f549, 0x1f54e], // places and signs of worship
  [0x1f6d0, 0x1f6d0], // place of worship
];
const isMark = (cp: number): boolean => MARK_RANGES.some(([a, b]) => cp >= a && cp <= b);

/** The marks typed in `text`, as characters or as a CSS, JS or HTML escape. */
function marksTyped(text: string): string[] {
  const out: string[] = [];
  for (const ch of text) {
    const cp = ch.codePointAt(0)!;
    if (isMark(cp)) out.push(`U+${cp.toString(16).toUpperCase()}`);
  }
  for (const m of text.matchAll(/\\u\{([0-9a-f]{1,6})\}|\\u([0-9a-f]{4})|\\0*([0-9a-f]{4,5})(?![0-9a-f])|&#x([0-9a-f]+);|&#(\d+);/gi)) {
    const cp = m[5] !== undefined ? Number(m[5]) : parseInt(m[1] ?? m[2] ?? m[3] ?? m[4], 16);
    if (isMark(cp)) out.push(`${m[0]} (U+${cp.toString(16).toUpperCase()})`);
  }
  return out;
}

/** Every shipped text file: the app's sources and stylesheets (not tests), index.html, the public files. */
function shippedText(): Record<string, string> {
  const out: Record<string, string> = { ...read((f) => /\.(ts|css|html|json)$/.test(f) && !/\.test\.ts$|\.testkit\.ts$/.test(f)), "index.html": indexHtml };
  for (const f of readdirSync(`${ROOT}public`, { encoding: "utf8" }) as string[]) {
    if (/\.(html|js|json|webmanifest|txt|css)$/.test(f)) out[`public/${f}`] = readFileSync(`${ROOT}public/${f}`, "utf8") as string;
  }
  return out;
}

describe("no star, crescent or cross typed anywhere (round 10)", () => {
  it("the guard sees each mark, typed or escaped (the guard itself works)", () => {
    for (const slip of ["★", "☆", "✦", "✧", "❖", "✨", "⭐", "☪", "☾", "🌙", "✝", "✚", "🕌", "⛪", 'content: "\\2726";', 'content: "\\02605"', "\\u2605", "\\u{1F319}", "&#9733;", "&#x271D;"]) {
      expect(marksTyped(slip), slip).not.toEqual([]);
    }
    for (const fine of ["❄", "×", "+30", "•", "…", "→", "\\u06DE", "\\u0600-\\u06ff", 'content: "\\2022";', "/\\d{4}/", "&#8212;"]) {
      expect(marksTyped(fine), fine).toEqual([]);
    }
  });

  it("finds none in the shipped sources, stylesheets, index.html or the public files", () => {
    const files = shippedText();
    expect(Object.keys(files)).toContain("public/privacy.html");
    expect(Object.keys(files).length).toBeGreaterThan(300);
    const found = Object.entries(files).flatMap(([f, text]) => marksTyped(text).map((m) => `${f}: ${m}`));
    expect(found).toEqual([]);
  });
});

/** A drawn piece: its outline's points (curves add their middle point), closed or an open line. */
interface Piece2 {
  pts: Pt[];
  closed: boolean;
}

const mid = (a: Pt, b: Pt): Pt => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
const dist2 = (a: Pt, b: Pt): number => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** The middle of an SVG arc from `p0` to `p1` (the spec's endpoint-to-centre conversion). */
function arcMiddle(p0: Pt, rx: number, ry: number, phi: number, large: boolean, sweep: boolean, p1: Pt): Pt {
  if (!rx || !ry) return mid(p0, p1);
  const c = Math.cos((phi * Math.PI) / 180);
  const s = Math.sin((phi * Math.PI) / 180);
  const dx = (p0[0] - p1[0]) / 2;
  const dy = (p0[1] - p1[1]) / 2;
  const x1 = c * dx + s * dy;
  const y1 = -s * dx + c * dy;
  let [Rx, Ry] = [Math.abs(rx), Math.abs(ry)];
  const lam = (x1 * x1) / (Rx * Rx) + (y1 * y1) / (Ry * Ry);
  if (lam > 1) [Rx, Ry] = [Rx * Math.sqrt(lam), Ry * Math.sqrt(lam)];
  const num = Rx * Rx * Ry * Ry - Rx * Rx * y1 * y1 - Ry * Ry * x1 * x1;
  const k = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, num / (Rx * Rx * y1 * y1 + Ry * Ry * x1 * x1)));
  const cx1 = (k * Rx * y1) / Ry;
  const cy1 = (-k * Ry * x1) / Rx;
  const ang = (ux: number, uy: number, vx: number, vy: number): number => Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
  const t1 = ang(1, 0, (x1 - cx1) / Rx, (y1 - cy1) / Ry);
  let dt = ang((x1 - cx1) / Rx, (y1 - cy1) / Ry, (-x1 - cx1) / Rx, (-y1 - cy1) / Ry);
  if (!sweep && dt > 0) dt -= Math.PI * 2;
  if (sweep && dt < 0) dt += Math.PI * 2;
  const t = t1 + dt / 2;
  const [ex, ey] = [Rx * Math.cos(t), Ry * Math.sin(t)];
  return [c * ex - s * ey + cx1 + (p0[0] + p1[0]) / 2, s * ex + c * ey + cy1 + (p0[1] + p1[1]) / 2];
}

/** The pieces of an SVG path's data: straight corners as they are, each curve's middle point added before its end. */
function pathPieces(d: string): Piece2[] {
  const toks = d.match(/[A-Za-z]|-?\d*\.?\d+(?:e-?\d+)?/gi) ?? [];
  const out: Piece2[] = [];
  let pts: Pt[] = [];
  let cur: Pt = [0, 0];
  let start: Pt = [0, 0];
  let cmd = "";
  let lastCtrl: Pt | null = null;
  const flush = (closed: boolean): void => {
    if (pts.length >= 2) out.push({ pts, closed: closed || dist2(pts[0], pts[pts.length - 1]) < 1e-6 });
    pts = [];
  };
  const bez2 = (a: Pt, c1: Pt, b: Pt): Pt => [0.25 * a[0] + 0.5 * c1[0] + 0.25 * b[0], 0.25 * a[1] + 0.5 * c1[1] + 0.25 * b[1]];
  const bez3 = (a: Pt, c1: Pt, c2: Pt, b: Pt): Pt => [
    0.125 * a[0] + 0.375 * c1[0] + 0.375 * c2[0] + 0.125 * b[0],
    0.125 * a[1] + 0.375 * c1[1] + 0.375 * c2[1] + 0.125 * b[1],
  ];
  let i = 0;
  const num = (): number => Number(toks[i++]);
  while (i < toks.length) {
    if (/[A-Za-z]/.test(toks[i])) {
      cmd = toks[i++];
      if (cmd === "Z" || cmd === "z") {
        flush(true);
        cur = start;
        lastCtrl = null;
        continue;
      }
    }
    const rel = cmd === cmd.toLowerCase();
    const P = (x: number, y: number): Pt => (rel ? [cur[0] + x, cur[1] + y] : [x, y]);
    switch (cmd.toUpperCase()) {
      case "M": {
        flush(false);
        cur = P(num(), num());
        start = cur;
        pts = [cur];
        cmd = rel ? "l" : "L";
        lastCtrl = null;
        break;
      }
      case "L":
        cur = P(num(), num());
        pts.push(cur);
        lastCtrl = null;
        break;
      case "H":
        cur = [rel ? cur[0] + num() : num(), cur[1]];
        pts.push(cur);
        lastCtrl = null;
        break;
      case "V":
        cur = [cur[0], rel ? cur[1] + num() : num()];
        pts.push(cur);
        lastCtrl = null;
        break;
      case "Q": {
        const c1 = P(num(), num());
        const e = P(num(), num());
        pts.push(bez2(cur, c1, e), e);
        cur = e;
        lastCtrl = c1;
        break;
      }
      case "T": {
        const c1: Pt = lastCtrl ? [2 * cur[0] - lastCtrl[0], 2 * cur[1] - lastCtrl[1]] : cur;
        const e = P(num(), num());
        pts.push(bez2(cur, c1, e), e);
        cur = e;
        lastCtrl = c1;
        break;
      }
      case "C": {
        const c1 = P(num(), num());
        const c2 = P(num(), num());
        const e = P(num(), num());
        pts.push(bez3(cur, c1, c2, e), e);
        cur = e;
        lastCtrl = c2;
        break;
      }
      case "S": {
        const c1: Pt = lastCtrl ? [2 * cur[0] - lastCtrl[0], 2 * cur[1] - lastCtrl[1]] : cur;
        const c2 = P(num(), num());
        const e = P(num(), num());
        pts.push(bez3(cur, c1, c2, e), e);
        cur = e;
        lastCtrl = c2;
        break;
      }
      case "A": {
        const [rx, ry, phi, large, sweep] = [num(), num(), num(), num(), num()];
        const e = P(num(), num());
        pts.push(arcMiddle(cur, rx, ry, phi, large !== 0, sweep !== 0, e), e);
        cur = e;
        lastCtrl = null;
        break;
      }
      default:
        i++;
    }
  }
  flush(false);
  return out;
}

/** A 2D affine transform [a, b, c, d, e, f] (x' = a x + c y + e, y' = b x + d y + f). */
type Mat = readonly [number, number, number, number, number, number];
const IDENTITY: Mat = [1, 0, 0, 1, 0, 0];
const mul = (m: Mat, n: Mat): Mat => [
  m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5],
];
const apply = (m: Mat, p: Pt): Pt => [m[0] * p[0] + m[2] * p[1] + m[4], m[1] * p[0] + m[3] * p[1] + m[5]];
const rotation = (deg: number, cx = 0, cy = 0): Mat => {
  const a = (deg * Math.PI) / 180;
  return mul(mul([1, 0, 0, 1, cx, cy], [Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0]), [1, 0, 0, 1, -cx, -cy]);
};

/** An SVG transform attribute (translate, rotate, scale; in order). */
function svgTransform(t: string | undefined): Mat {
  let m = IDENTITY;
  for (const [, fn, args] of (t ?? "").matchAll(/(translate|rotate|scale)\(([^)]*)\)/g)) {
    const n = (args.match(/-?\d*\.?\d+(?:e-?\d+)?/gi) ?? []).map(Number);
    if (fn === "translate") m = mul(m, [1, 0, 0, 1, n[0] ?? 0, n[1] ?? 0]);
    else if (fn === "rotate") m = mul(m, rotation(n[0] ?? 0, n[1] ?? 0, n[2] ?? 0));
    else m = mul(m, [n[0] ?? 1, 0, 0, n[1] ?? n[0] ?? 1, 0, 0]);
  }
  return m;
}

/** Every piece an SVG picture draws, in its own coordinates (group transforms applied). */
function svgPieces(svg: string): Piece2[] {
  const out: Piece2[] = [];
  const stack: Mat[] = [IDENTITY];
  const attr = (tag: string, name: string): string | undefined => new RegExp(`\\s${name}=['"]([^'"]+)['"]`).exec(tag)?.[1];
  for (const [tag, close, name] of svg.matchAll(/<(\/?)(\w+)\b[^>]*>/g)) {
    const top = stack[stack.length - 1];
    if (name === "g") {
      if (close) stack.pop();
      else if (!tag.endsWith("/>")) stack.push(mul(top, svgTransform(attr(tag, "transform"))));
      continue;
    }
    if (close) continue;
    const m = mul(top, svgTransform(attr(tag, "transform")));
    const n = (k: string): number => Number(attr(tag, k) ?? 0);
    const put = (pts: Pt[], closed: boolean): void => {
      out.push({ pts: pts.map((p) => apply(m, p)), closed });
    };
    if (name === "path") for (const p of pathPieces(attr(tag, "d") ?? "")) put(p.pts, p.closed);
    else if (name === "rect" && n("width") > 0 && n("height") > 0) {
      const [x, y, w, h] = [n("x"), n("y"), n("width"), n("height")];
      put([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], true);
    } else if (name === "polygon" || name === "polyline") {
      const v = (attr(tag, "points") ?? "").match(/-?\d*\.?\d+/g)?.map(Number) ?? [];
      const pts: Pt[] = [];
      for (let k = 0; k + 1 < v.length; k += 2) pts.push([v[k], v[k + 1]]);
      put(pts, name === "polygon");
    } else if (name === "line") put([[n("x1"), n("y1")], [n("x2"), n("y2")]], false);
    else if (name === "circle" || name === "ellipse") {
      const [cx, cy] = [n("cx"), n("cy")];
      const [rx, ry] = name === "circle" ? [n("r"), n("r")] : [n("rx"), n("ry")];
      put(Array.from({ length: 16 }, (_, k) => [cx + Math.cos((k / 16) * Math.PI * 2) * rx, cy + Math.sin((k / 16) * Math.PI * 2) * ry] as Pt), true);
    }
  }
  return out;
}

/** A closed outline's corners without the closing repeat of the first. */
const ring = (pts: Pt[]): Pt[] => (pts.length > 2 && dist2(pts[0], pts[pts.length - 1]) < 1e-6 ? pts.slice(0, -1) : pts);

/**
 * A star outline: four or more points, its corners (and each curve's middle)
 * stepping out and in round its middle, the inner ones well inside the outer
 * (a four-point sparkle, a five-point star, a khatam drawn as one outline).
 * A circle, a round-petalled flower or a lozenge never steps in and out.
 */
function starOutline(all: Pt[]): string | null {
  const pts = ring(all);
  if (pts.length < 8 || pts.length % 2) return null;
  const c: Pt = [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length];
  const r = pts.map((p) => dist2(p, c));
  const even = r.filter((_, i) => i % 2 === 0);
  const odd = r.filter((_, i) => i % 2 === 1);
  const [lo, hi] = Math.min(...even) > Math.max(...odd) ? [Math.max(...odd), Math.min(...even)] : Math.min(...odd) > Math.max(...even) ? [Math.max(...even), Math.min(...odd)] : [1, 1];
  return lo / hi < 0.8 ? `a ${pts.length / 2}-point star` : null;
}

/** Is (x, y) inside the closed outline (even-odd)? */
function inside(pts: Pt[], x: number, y: number): boolean {
  let hit = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i];
    const [xj, yj] = pts[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

/**
 * An upright cross or plus drawn as one straight-edged outline (every edge
 * level or plumb): its corners are empty, and a thin bar of it runs the
 * whole width and another the whole height.
 */
function crossOutline(all: Pt[]): boolean {
  const pts = ring(all);
  if (pts.length < 10) return false;
  const level = pts.every((p, i) => {
    const q = pts[(i + 1) % pts.length];
    return Math.abs(p[0] - q[0]) < 1e-6 || Math.abs(p[1] - q[1]) < 1e-6;
  });
  if (!level) return false;
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const N = 40;
  const at = (i: number, j: number): boolean => inside(pts, x0 + ((i + 0.5) / N) * (x1 - x0), y0 + ((j + 0.5) / N) * (y1 - y0));
  const corner = (ci: number, cj: number): boolean => {
    for (let i = 0; i < N * 0.2; i++) for (let j = 0; j < N * 0.2; j++) if (at(ci ? N - 1 - i : i, cj ? N - 1 - j : j)) return true;
    return false;
  };
  if (corner(0, 0) || corner(1, 0) || corner(0, 1) || corner(1, 1)) return false;
  let rows = 0;
  let cols = 0;
  for (let k = 0; k < N; k++) {
    let r = 0;
    let c = 0;
    for (let m = 0; m < N; m++) {
      if (at(m, k)) r++;
      if (at(k, m)) c++;
    }
    if (r >= N * 0.9) rows++;
    if (c >= N * 0.9) cols++;
  }
  return rows > 0 && cols > 0 && rows <= N * 0.4 && cols <= N * 0.4;
}

/** A piece as a bar: its long axis (through its middle), length and thickness. */
function bar(p: Piece2): { a: Pt; b: Pt; len: number; thick: number } | null {
  const pts = p.closed ? ring(p.pts) : p.pts;
  if (!p.closed) {
    if (pts.length !== 2) return null;
    return { a: pts[0], b: pts[1], len: dist2(pts[0], pts[1]), thick: 0 };
  }
  if (pts.length !== 4) return null;
  const e = [dist2(pts[0], pts[1]), dist2(pts[1], pts[2])];
  const long = e[0] >= e[1] ? 0 : 1;
  const [len, thick] = [e[long], e[1 - long]];
  if (thick > 0 && len / thick < 2.2) return null;
  // The long axis runs between the middles of the two short sides.
  const a = long === 0 ? mid(pts[1], pts[2]) : mid(pts[0], pts[1]);
  const b = long === 0 ? mid(pts[3], pts[0]) : mid(pts[2], pts[3]);
  return { a, b, len, thick };
}

/**
 * Upright crosses made of two bars: one plumb, one level, each crossing the
 * other and standing out past it on both sides (a band painted round a
 * tower, or a lid on a box, stays inside its bar or ends at it: not a cross).
 */
function crossOfBars(pieces: Piece2[]): string[] {
  const bars = pieces.map(bar).filter((b): b is NonNullable<ReturnType<typeof bar>> => b !== null && b.len > 0);
  const plumb = bars.filter((b) => Math.abs(b.a[0] - b.b[0]) < b.len * 0.17);
  const level = bars.filter((b) => Math.abs(b.a[1] - b.b[1]) < b.len * 0.17);
  const found: string[] = [];
  for (const v of plumb) {
    for (const h of level) {
      if (v === h || Math.min(v.len, h.len) < Math.max(v.len, h.len) * 0.3) continue;
      const x = (v.a[0] + v.b[0]) / 2;
      const y = (h.a[1] + h.b[1]) / 2;
      const [top, bottom] = [Math.min(v.a[1], v.b[1]), Math.max(v.a[1], v.b[1])];
      const [left, right] = [Math.min(h.a[0], h.b[0]), Math.max(h.a[0], h.b[0])];
      const outV = Math.max(h.thick * 0.5, v.len * 0.1);
      const outH = Math.max(v.thick * 0.5, h.len * 0.1);
      const sticksOut =
        y - top - h.thick / 2 > outV && bottom - y - h.thick / 2 > outV && x - left - v.thick / 2 > outH && right - x - v.thick / 2 > outH;
      if (sticksOut) found.push(`an upright cross at ${x.toFixed(1)},${y.toFixed(1)}`);
    }
  }
  return found;
}

/** Two equal squares on one centre, one turned 45 degrees: the eight-point khatam star. */
function khatamOf(pieces: Piece2[]): string[] {
  const sq = pieces.flatMap((p) => {
    const pts = ring(p.pts);
    if (!p.closed || pts.length !== 4) return [];
    const sides = pts.map((q, i) => dist2(q, pts[(i + 1) % 4]));
    const side = sides.reduce((a, b) => a + b, 0) / 4;
    const square = side > 0 && sides.every((s) => Math.abs(s - side) < side * 0.03) && Math.abs(dist2(pts[0], pts[2]) - side * Math.SQRT2) < side * 0.05;
    if (!square) return [];
    const c: Pt = [(pts[0][0] + pts[2][0]) / 2, (pts[0][1] + pts[2][1]) / 2];
    return [{ c, side, turn: ((Math.atan2(pts[1][1] - pts[0][1], pts[1][0] - pts[0][0]) * 180) / Math.PI + 360) % 90 }];
  });
  const found: string[] = [];
  for (let i = 0; i < sq.length; i++) {
    for (let j = i + 1; j < sq.length; j++) {
      const [a, b] = [sq[i], sq[j]];
      if (dist2(a.c, b.c) > a.side * 0.05 || Math.abs(a.side - b.side) > a.side * 0.06) continue;
      if (Math.abs((Math.abs(a.turn - b.turn) % 90) - 45) < 4) found.push(`two squares turned 45 degrees at ${a.c.map((v) => v.toFixed(1)).join(",")}`);
    }
  }
  return found;
}

/** Every star and upright cross among drawn pieces. */
function marksDrawn(pieces: Piece2[]): string[] {
  const found: string[] = [];
  for (const p of pieces) {
    if (!p.closed) continue;
    const s = starOutline(p.pts);
    if (s) found.push(s);
    if (crossOutline(p.pts)) found.push("an upright cross outline");
  }
  return [...found, ...crossOfBars(pieces), ...khatamOf(pieces)];
}

const svgMarks = (svg: string): string[] => marksDrawn(svgPieces(svg));

describe("no star of any number of points, and no upright cross, in any SVG picture (round 10)", () => {
  const OLD = {
    sparkle: '<path d="M10 2.5l1.9 5.4 5.4 1.9-5.4 1.9L10 17.1l-1.9-5.4-5.4-1.9 5.4-1.9z"/>',
    twinkle: '<path d="M24 9.5Q27.4 21.6 39.5 25Q27.4 28.4 24 40.5Q20.6 28.4 8.5 25Q20.6 21.6 24 9.5Z"/>',
    fivePoint: '<path d="m12 2 2.8 6 6.7.7-5 4.5 1.4 6.6L12 16.4l-5.9 3.4 1.4-6.6-5-4.5L9.2 8z"/>',
    lattice: decodeURIComponent("%3Crect x='12' y='12' width='20' height='20'/%3E%3Cpath d='M22 7.9 36.1 22 22 36.1 7.9 22z'/%3E"),
    sword: '<path d="M11 5h2v8h2.5v1.8H13V18h-2v-3.2H8.5V13H11z"/>',
    textPlus: '<path d="M17.5 10.5h2v3h3v2h-3v3h-2v-3h-3v-2h3z"/>',
    panes: '<path fill="none" d="M12 8.6v10M7.4 13.6h9.2"/>',
    spars: '<path fill="none" d="M24 3.5V33M10.2 15.5h27.6"/>',
    addPlus: '<path fill="none" d="M32 19V45M19 32H45"/>',
  };

  it("the guard sees the shapes this round replaced (the guard itself works)", () => {
    for (const [name, svg] of Object.entries(OLD)) expect(svgMarks(svg), name).not.toEqual([]);
    // Round things, a lone lozenge, a heart, a T, an X and a ring of round petals are not.
    const fine = [
      '<circle cx="12" cy="12" r="9"/>',
      '<path d="M22 8 36 22 22 36 8 22z"/>',
      '<path d="M12 20.5 3.8 12.6A5 5 0 0 1 12 6.4a5 5 0 0 1 8.2 6.2z"/>',
      '<path fill="none" d="M4 4h16M12 4v16"/>',
      '<path fill="none" d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
      rosetteArt(20, 20, 8),
      '<path d="M12 1.8c1.4 3.6 7.2 7.4 7.2 12.6a7.2 7.2 0 0 1-14.4 0C4.8 9.2 10.6 5.4 12 1.8z"/>',
    ];
    for (const svg of fine) expect(svgMarks(svg), svg).toEqual([]);
  });

  /** Every SVG picture the game draws, by name. */
  const pictures = (): Record<string, string> => {
    const out: Record<string, string> = {};
    for (const n of ICON_NAMES) out[`icon ${n}`] = icon(n);
    for (const golden of [false, true]) {
      for (const a of EMOTE_ARTS) out[`emote ${a} ${golden}`] = emoteSvg(a, golden);
      for (const ar of ARENAS) out[`arena ${ar.id} ${golden}`] = arenaPicture(ar.id, golden);
      for (const planted of [0, 2, 4]) out[`lane ${planted} ${golden}`] = lanePicture({ size: 4, planted, next: planted < 4, golden, label: "x" });
    }
    PLAYER_CRESTS.forEach((_, i) => (out[`player badge ${i}`] = playerCrestArt(i)));
    allPortraits().forEach((p, i) => (out[`portrait ${i}`] = p));
    for (const m of ["towers", "crowns", "cards", "hard"] as const) for (const e of [true, false]) out[`mark ${m} ${e}`] = markArt(m, e);
    for (const [slot, ids] of [["trim", TRIM_IDS], ["banner", BANNER_IDS], ["outfit", OUTFIT_IDS]] as const) for (const id of ids) out[`look ${slot} ${id}`] = lookArt(slot, id);
    for (const v of ["clash", "islamic"] as const) out[`edition ${v}`] = editionArtMarkup(v);
    for (const w of CODE_WORDS) out[`code animal ${w}`] = codeAnimalSvg(w);
    BANNER_LOOKS.forEach((_, i) => (out[`planted banner ${i}`] = plantedBanner(i, 20, 40)));
    out["eid crest"] = eidCrestArt();
    out["crest pattern"] = crestPatternArt(24, 24, 1.25);
    out["lantern string"] = lanternStringArt();
    out["new player"] = svgNewPlayer();
    // Round 10's other pictures (integration): the Helper's crest (also its card badge), What's new's dizzy swirl.
    out["helper crest"] = helperCrestArt();
    out["what's new swirl"] = DIZZY_SWIRL_SVG;
    for (const { file, svg } of stylesheetPictures()) out[`stylesheet ${file}`] = svg;
    return out;
  };

  it("finds none in any icon, emote, badge, portrait, arena or lane picture, wardrobe look, room-code animal or stylesheet picture", () => {
    const all = pictures();
    expect(Object.keys(all).length).toBeGreaterThan(200);
    const found = Object.entries(all).flatMap(([name, svg]) => svgMarks(svg).map((m) => `${name}: ${m}`));
    expect(found).toEqual([]);
  });
});

/** The polygons the stylesheets cut with clip-path, as outlines (percentages). */
function clipPolygons(): { file: string; pts: Pt[] }[] {
  const out: { file: string; pts: Pt[] }[] = [];
  for (const [file, css] of Object.entries(styles)) {
    for (const [, body] of css.matchAll(/clip-path:\s*polygon\(([^)]*)\)/g)) {
      out.push({ file, pts: body.split(",").map((pair) => (pair.trim().split(/\s+/).map((v) => parseFloat(v)) as unknown) as Pt) });
    }
  }
  return out;
}

describe("no star or cross cut by a stylesheet's clip-path (round 10)", () => {
  it("the guard sees the old four-point glint and five-point star (the guard itself works)", () => {
    expect(starOutline([[50, 0], [61, 39], [100, 50], [61, 61], [50, 100], [39, 61], [0, 50], [39, 39]])).not.toBeNull();
    expect(starOutline([[50, 0], [61, 35], [98, 35], [68, 57], [79, 91], [50, 70], [21, 91], [32, 57], [2, 35], [39, 35]])).not.toBeNull();
  });

  it("every clip-path polygon is neither", () => {
    const polys = clipPolygons();
    expect(polys.length).toBeGreaterThan(0);
    for (const { file, pts } of polys) {
      expect(starOutline(pts), `${file}: ${JSON.stringify(pts)}`).toBeNull();
      expect(crossOutline(pts), `${file}: ${JSON.stringify(pts)}`).toBe(false);
    }
  });
});

/**
 * A 2D canvas context that records what is painted: every filled or
 * stroked outline (arcs and curves sampled, transforms applied) and every
 * text, so a painting can be read like an SVG picture.
 */
function recordingCanvas(): { ctx: CanvasRenderingContext2D; pieces: Piece2[]; texts: string[] } {
  const pieces: Piece2[] = [];
  const texts: string[] = [];
  let m: Mat = IDENTITY;
  const saved: Mat[] = [];
  let path: Piece2[] = [];
  let cur: Pt | null = null;
  const start = (p: Pt): void => {
    path.push({ pts: [apply(m, p)], closed: false });
    cur = p;
  };
  const to = (p: Pt): void => {
    if (!cur || !path.length) start(p);
    else path[path.length - 1].pts.push(apply(m, p));
    cur = p;
  };
  const arcPts = (cx: number, cy: number, rx: number, ry: number, rot: number, a0: number, a1: number, ccw: boolean): void => {
    let sweep = a1 - a0;
    if (!ccw && sweep < 0) sweep = (sweep % (Math.PI * 2)) + Math.PI * 2;
    if (ccw && sweep > 0) sweep = (sweep % (Math.PI * 2)) - Math.PI * 2;
    if (Math.abs(a1 - a0) >= Math.PI * 2 - 1e-9) sweep = ccw ? -Math.PI * 2 : Math.PI * 2;
    const steps = Math.max(4, Math.ceil(Math.abs(sweep) / (Math.PI / 12)));
    for (let k = 0; k <= steps; k++) {
      const a = a0 + (sweep * k) / steps;
      const [ex, ey] = [rx * Math.cos(a), ry * Math.sin(a)];
      to([cx + ex * Math.cos(rot) - ey * Math.sin(rot), cy + ex * Math.sin(rot) + ey * Math.cos(rot)]);
    }
  };
  const commit = (): void => {
    for (const p of path) if (p.pts.length >= 2) pieces.push({ pts: p.pts.slice(), closed: p.closed || dist2(p.pts[0], p.pts[p.pts.length - 1]) < 1e-6 });
  };
  const gradient = { addColorStop: () => undefined };
  const ctx = {
    canvas: { width: 1024, height: 1024 },
    save: () => saved.push(m),
    restore: () => (m = saved.pop() ?? IDENTITY),
    translate: (x: number, y: number) => (m = mul(m, [1, 0, 0, 1, x, y])),
    rotate: (a: number) => (m = mul(m, [Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0])),
    scale: (x: number, y: number) => (m = mul(m, [x, 0, 0, y, 0, 0])),
    transform: (a: number, b: number, c: number, d: number, e: number, f: number) => (m = mul(m, [a, b, c, d, e, f])),
    setTransform: (a = 1, b = 0, c = 0, d = 1, e = 0, f = 0) => (m = [a, b, c, d, e, f]),
    resetTransform: () => (m = IDENTITY),
    beginPath: () => {
      path = [];
      cur = null;
    },
    moveTo: (x: number, y: number) => start([x, y]),
    lineTo: (x: number, y: number) => to([x, y]),
    quadraticCurveTo: (cx: number, cy: number, x: number, y: number) => {
      const a = cur ?? [x, y];
      to([0.25 * a[0] + 0.5 * cx + 0.25 * x, 0.25 * a[1] + 0.5 * cy + 0.25 * y]);
      to([x, y]);
    },
    bezierCurveTo: (c1x: number, c1y: number, c2x: number, c2y: number, x: number, y: number) => {
      const a = cur ?? [x, y];
      to([0.125 * a[0] + 0.375 * c1x + 0.375 * c2x + 0.125 * x, 0.125 * a[1] + 0.375 * c1y + 0.375 * c2y + 0.125 * y]);
      to([x, y]);
    },
    arc: (x: number, y: number, r: number, a0: number, a1: number, ccw = false) => arcPts(x, y, r, r, 0, a0, a1, ccw),
    ellipse: (x: number, y: number, rx: number, ry: number, rot: number, a0: number, a1: number, ccw = false) => arcPts(x, y, rx, ry, rot, a0, a1, ccw),
    arcTo: (x1: number, y1: number) => to([x1, y1]),
    rect: (x: number, y: number, w: number, h: number) => {
      start([x, y]);
      to([x + w, y]);
      to([x + w, y + h]);
      to([x, y + h]);
      path[path.length - 1].closed = true;
      cur = null;
    },
    roundRect: (x: number, y: number, w: number, h: number) => ctx.rect(x, y, w, h),
    closePath: () => {
      if (path.length) path[path.length - 1].closed = true;
      cur = null;
    },
    fill: () => commit(),
    stroke: () => commit(),
    clip: () => undefined,
    fillRect: (x: number, y: number, w: number, h: number) => pieces.push({ pts: ([[x, y], [x + w, y], [x + w, y + h], [x, y + h]] as Pt[]).map((p) => apply(m, p)), closed: true }),
    strokeRect: (x: number, y: number, w: number, h: number) => ctx.fillRect(x, y, w, h),
    clearRect: () => undefined,
    fillText: (t: string) => texts.push(String(t)),
    strokeText: (t: string) => texts.push(String(t)),
    measureText: (t: string) => ({ width: String(t).length * 10 }),
    createRadialGradient: () => gradient,
    createLinearGradient: () => gradient,
    getImageData: (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(Math.max(1, w * h * 4)) }),
    putImageData: () => undefined,
    drawImage: () => undefined,
  };
  return { ctx: ctx as unknown as CanvasRenderingContext2D, pieces, texts };
}

/** The painted pieces grouped by atlas cell (a piece belongs to the cell its first corner is in). */
function byCell(pieces: Piece2[], cellPx: number, cols: number): Map<number, Piece2[]> {
  const out = new Map<number, Piece2[]>();
  for (const p of pieces) {
    const [x, y] = p.pts[0];
    const i = Math.floor(y / cellPx) * cols + Math.floor(x / cellPx);
    out.set(i, [...(out.get(i) ?? []), p]);
  }
  return out;
}

describe("no star, sparkle or cross painted on a canvas (round 10)", () => {
  it("the guard sees the old painted star, twinkle, plus and khatam (the guard itself works)", () => {
    const star = recordingCanvas();
    star.ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? 14 : 34;
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
      if (i) star.ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      else star.ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    star.ctx.closePath();
    star.ctx.fill();
    expect(marksDrawn(star.pieces)).toEqual(["a 5-point star"]);
    const twinkle = recordingCanvas();
    const [x, y, r, w] = [0, 0, 10, 2.8];
    twinkle.ctx.beginPath();
    twinkle.ctx.moveTo(x, y - r);
    twinkle.ctx.quadraticCurveTo(x + w, y - w, x + r, y);
    twinkle.ctx.quadraticCurveTo(x + w, y + w, x, y + r);
    twinkle.ctx.quadraticCurveTo(x - w, y + w, x - r, y);
    twinkle.ctx.quadraticCurveTo(x - w, y - w, x, y - r);
    twinkle.ctx.closePath();
    twinkle.ctx.fill();
    expect(marksDrawn(twinkle.pieces)).toEqual(["a 4-point star"]);
    const plus = recordingCanvas();
    plus.ctx.fillRect(-2.4, -7.5, 4.8, 15);
    plus.ctx.fillRect(-7.5, -2.4, 15, 4.8);
    expect(marksDrawn(plus.pieces)).toHaveLength(1);
    const khatam = recordingCanvas();
    for (const rot of [0, Math.PI / 4]) {
      khatam.ctx.save();
      khatam.ctx.translate(16, 16);
      khatam.ctx.rotate(rot);
      khatam.ctx.fillRect(-6.65, -6.65, 13.3, 13.3);
      khatam.ctx.restore();
    }
    expect(marksDrawn(khatam.pieces)).toHaveLength(1);
    // A disc, a heart and a ring of round beads are not.
    const fine = recordingCanvas();
    fine.ctx.beginPath();
    fine.ctx.arc(0, 0, 10, 0, Math.PI * 2);
    fine.ctx.fill();
    for (let i = 0; i < 12; i++) {
      fine.ctx.beginPath();
      fine.ctx.arc(Math.cos(i / 2) * 30, Math.sin(i / 2) * 30, 3, 0, Math.PI * 2);
      fine.ctx.fill();
    }
    expect(marksDrawn(fine.pieces)).toEqual([]);
  });

  it("the battle's particle cells: round glints, round spark beads, hearts, a round flare; the Golden Age's own hoop and tile chip", () => {
    for (const golden of [false, true]) {
      const r = recordingCanvas();
      paintParticleAtlas(r.ctx, golden);
      const cells = byCell(r.pieces, ATLAS_SIZE / ATLAS_GRID, ATLAS_GRID);
      for (const [i, ps] of cells) expect(marksDrawn(ps), `cell ${i}`).toEqual([]);
      expect(cells.get(CELL.GLINT)?.length).toBeGreaterThan(0);
      expect(cells.get(CELL.HEART)?.length).toBeGreaterThan(0);
      expect(cells.get(CELL.SPARK)?.length).toBeGreaterThan(0);
      // The flare has no rays: nothing long and thin crosses its middle.
      for (const p of cells.get(CELL.FLARE) ?? []) {
        const xs = p.pts.map((q) => q[0]);
        const ys = p.pts.map((q) => q[1]);
        const [w, h] = [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)];
        expect(Math.max(w, h) / Math.max(1e-6, Math.min(w, h))).toBeLessThan(2);
      }
      expect(r.texts).toEqual([]);
    }
  });

  it("the streets' sheet in both editions: picture signs, windows, neighbours, cats; no star, no cross, nothing written (round 13)", () => {
    // The guard sees a window with crossed glazing bars (which these have not).
    const bars = recordingCanvas();
    bars.ctx.fillRect(28, 10, 6, 44);
    bars.ctx.fillRect(9, 29, 44, 6);
    expect(marksDrawn(bars.pieces)).toHaveLength(1);
    for (const golden of [false, true]) {
      const r = recordingCanvas();
      paintStreetAtlas(r.ctx, golden);
      expect(r.texts).toEqual([]);
      for (const [name, [x, y, w, h]] of Object.entries(CELL_BOX)) {
        const pieces = r.pieces.filter((p) => {
          const n = p.pts.length;
          const [cx, cy] = [p.pts.reduce((s, q) => s + q[0], 0) / n, p.pts.reduce((s, q) => s + q[1], 0) / n];
          return cx >= x && cx < x + w && cy >= y && cy < y + h;
        });
        expect(pieces.length, name).toBeGreaterThan(0);
        expect(marksDrawn(pieces), `${golden ? "golden" : "classic"} ${name}`).toEqual([]);
      }
    }
    // Eight trades, each with its own picture.
    expect(Object.keys(CELL_BOX).filter((c) => c.startsWith("sign"))).toHaveLength(SIGNS);
  });

  it("the ground marks (one set for both editions): a scorch, cracks, a crater, a ring and a shadow", () => {
    const r = recordingCanvas();
    paintDecalAtlas(r.ctx);
    const cells = byCell(r.pieces, 256, DECAL_COLS);
    expect(cells.size).toBeGreaterThan(1);
    for (const [i, ps] of cells) expect(marksDrawn(ps), `decal ${i}`).toEqual([]);
    expect(r.texts).toEqual([]);
  });

  it("the damage numbers in both editions: a big hit's mark is a bolt, not a star", () => {
    for (const golden of [false, true]) {
      const r = recordingCanvas();
      paintGlyphs(r.ctx, [], golden);
      expect(marksDrawn(r.pieces)).toEqual([]);
      expect(r.pieces.length).toBeGreaterThan(0);
      expect(r.texts.join("")).not.toContain("*");
      for (const t of r.texts) expect(marksTyped(t), t).toEqual([]);
    }
  });

  it("the eyes and the ice block a spell leaves on a troop, in both editions", () => {
    for (const kind of FACE_CELLS) {
      const r = recordingCanvas();
      paintEyes(r.ctx, kind);
      expect(r.pieces.length, kind).toBeGreaterThan(0);
      expect(marksDrawn(r.pieces), kind).toEqual([]);
    }
    for (const golden of [false, true]) {
      const r = recordingCanvas();
      paintIce(r.ctx, 256, 256, golden);
      expect(r.pieces.length).toBeGreaterThan(0);
      expect(marksDrawn(r.pieces)).toEqual([]);
    }
  });

  it("a troop caught by a Fireball is dusted with ash, never blackened: its hat keeps its colour and its face stays clear", () => {
    // Over a hat or a veil: a mid grey at the darkest, and a good part of the cloth's own colour with it.
    expect(Math.min(...ASH)).toBeGreaterThan(0.07);
    expect(ASH_LEAVES).toBeGreaterThanOrEqual(0.3);
    // On the face: light streaks, on the cheeks only (below the eyes, out to the sides), a small part of it.
    const n = parseInt(SMUDGE.slice(1), 16);
    expect(Math.min(n >> 16, (n >> 8) & 255, n & 255)).toBeGreaterThan(0x80);
    let area = 0;
    for (const [x, y, dx, dy, w] of SMUDGES) {
      area += (Math.hypot(dx, dy) + w) * w;
      expect(y).toBeGreaterThan(24);
      expect(Math.min(Math.abs(x), Math.abs(x + dx))).toBeGreaterThan(30);
    }
    expect(area).toBeLessThan(0.08 * 100 * 90);
  });

  it("a stunned troop's swirls, the towers' tile band and the legendary cards' gold beads", () => {
    const stun = recordingCanvas();
    paintStunSwirls(stun.ctx);
    expect(stun.texts).toEqual([]);
    expect(marksDrawn(stun.pieces)).toEqual([]);
    const band = recordingCanvas();
    paintZelligeBand(band.ctx);
    expect(marksDrawn(band.pieces)).toEqual([]);
    for (const id of DECK.filter((d) => getCard(d).rarity === "legendary")) {
      const card = recordingCanvas();
      legendaryFinish(card.ctx, id, 128);
      expect(marksDrawn(card.pieces), id).toEqual([]);
    }
  });

  it("every card's flat picture (shown where a tablet cannot draw 3D), in both editions, and every token's (the wind-up beetle, the pebble golems)", async () => {
    expect(TOKEN_IDS).toContain("wind-up-beetle");
    for (const arabic of [true, false]) {
      vi.resetModules();
      vi.doMock("../render3d/theme", async (orig) => ({ ...(await orig<typeof import("../render3d/theme")>()), ARABIC: arabic }));
      try {
        const { drawCardArt } = await import("../render/characters");
        for (const id of [...DECK, ...TOKEN_IDS]) {
          const r = recordingCanvas();
          drawCardArt(r.ctx, id, 64, 64, 64);
          expect(marksDrawn(r.pieces), `${arabic ? "golden" : "classic"} ${id}`).toEqual([]);
          for (const t of r.texts) expect(marksTyped(t), `${id}: ${t}`).toEqual([]);
        }
      } finally {
        vi.doUnmock("../render3d/theme");
        vi.resetModules();
      }
    }
  });
});

describe("no cross, star or writing on the castles' stones (round 13)", () => {
  it("stone is laid in bond: a joint never runs on into the course above it (no four corners meet in a cross), and nothing is written", () => {
    for (const golden of [false, true]) {
      const r = recordingCanvas();
      paintStone(r.ctx, golden);
      expect(r.texts).toEqual([]);
      const course = STONE_PX / STONE_COURSES;
      // Where each course's stones end: the upright joints between them.
      const joints: number[][] = Array.from({ length: STONE_COURSES }, () => []);
      for (const p of r.pieces) {
        const xs = p.pts.map((q) => q[0]);
        const ys = p.pts.map((q) => q[1]);
        if (Math.max(...xs) - Math.min(...xs) > STONE_PX / 2) continue; // the joint colour laid under a whole course
        joints[Math.floor((Math.min(...ys) + Math.max(...ys)) / 2 / course)].push(Math.min(...xs));
      }
      for (const [c, at] of joints.entries()) {
        expect(at.length, `course ${c}`).toBeGreaterThan(0);
        const next = joints[(c + 1) % STONE_COURSES];
        for (const x of at) for (const y of next) expect(Math.abs(x - y), `course ${c} at ${x}`).toBeGreaterThan(20);
      }
    }
  });
});

describe("no star in the Golden Age floor: its tile bands and its emblem (round 10)", () => {
  /** A motif's edge round its centre, by marching out along `n` rays (pixels; `cell` pixels a tile). */
  const edge = (inside: (x: number, y: number) => boolean, cx: number, cy: number, n = 72, max = 60): Pt[] =>
    Array.from({ length: n }, (_, k) => {
      const a = (k / n) * Math.PI * 2;
      let r = 0;
      while (r < max && inside(cx + Math.cos(a) * r, cy + Math.sin(a) * r)) r += 0.05;
      return [cx + Math.cos(a) * r, cy + Math.sin(a) * r] as Pt;
    });
  /** An outline's area (shoelace). */
  const area = (pts: Pt[]): number => Math.abs(pts.reduce((s, p, i) => s + p[0] * pts[(i + 1) % pts.length][1] - pts[(i + 1) % pts.length][0] * p[1], 0)) / 2;
  /** Its convex hull (monotone chain). */
  const hull = (all: Pt[]): Pt[] => {
    const pts = [...all].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const cross = (o: Pt, a: Pt, b: Pt): number => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const half = (list: Pt[]): Pt[] => {
      const h: Pt[] = [];
      for (const p of list) {
        while (h.length >= 2 && cross(h[h.length - 2], h[h.length - 1], p) <= 0) h.pop();
        h.push(p);
      }
      return h.slice(0, -1);
    };
    return [...half(pts), ...half([...pts].reverse())];
  };
  /** Convex: it fills its own hull (a star's points leave notches between them: 83% for the khatam). */
  const convex = (pts: Pt[]): boolean => area(pts) / area(hull(pts)) > 0.97;
  const steady = (pts: Pt[], c: Pt): number => {
    const r = pts.map((p) => dist2(p, c));
    return Math.min(...r) / Math.max(...r);
  };

  it("the guard sees the old khatam band: two squares turned 45 degrees make a shape that is not convex", () => {
    const cell = 43.2;
    const R = cell * 0.4;
    const sq = R / Math.SQRT2;
    const oldStar = (x: number, y: number): boolean => Math.min(Math.max(Math.abs(x), Math.abs(y)) - sq, (Math.abs(x) + Math.abs(y)) / Math.SQRT2 - sq) < 0;
    const out = edge(oldStar, 0, 0);
    expect(convex(out)).toBe(false);
    expect(steady(out, [0, 0])).toBeLessThan(0.95);
  });

  it("the bands: a round medallion with a round heart in each cell, a lone convex lozenge where four meet", () => {
    const cell = ZELLIGE_BAND * GROUND_PX;
    const c: Pt = [cell * 1.5, cell * 1.5];
    const medallion = edge((x, y) => bandMotif(x, y, cell).medallion < 0, c[0], c[1]);
    expect(steady(medallion, c)).toBeGreaterThan(0.98);
    const heart = edge((x, y) => bandMotif(x, y, cell).heart < 0, c[0], c[1]);
    expect(steady(heart, c)).toBeGreaterThan(0.95);
    const corner: Pt = [cell * 2, cell * 2];
    const lozenge = edge((x, y) => bandMotif(x, y, cell).lozenge < 0, corner[0], corner[1]);
    expect(convex(lozenge)).toBe(true);
    // Nothing else is drawn in a cell: away from the three shapes every motif distance is positive.
    for (let y = 0; y < cell; y += 2) {
      for (let x = 0; x < cell; x += 2) {
        const m = bandMotif(cell + x, cell + y, cell);
        const inAny = m.medallion < 0 || m.lozenge < 0;
        if (!inAny) expect(m.heart).toBeGreaterThan(0);
      }
    }
  });

  it("the floor emblem: every outline is round (a heart, rings, beads), none steps in and out", () => {
    for (const shape of rosetteShapes()) {
      for (const outline of [shape.getPoints(), ...shape.holes.map((h) => h.getPoints())]) {
        const pts = outline.map((p) => [p.x, p.y] as Pt);
        expect(starOutline(pts)).toBeNull();
        const r = ring(pts);
        const c: Pt = [r.reduce((s, p) => s + p[0], 0) / r.length, r.reduce((s, p) => s + p[1], 0) / r.length];
        expect(steady(r, c)).toBeGreaterThan(0.98);
      }
    }
  });
});

/**
 * Round 13 lit the night. Light is drawn, too: the moon has a face now, and
 * lamps throw halos, pools and beams. The moon stays a full one, never a
 * crescent or half in shadow, and the light is soft rounds and straight
 * rays, with no figure in it.
 */
describe("the light of the night arenas", () => {
  it("the moon is full: its grey seas are scattered, clear of its edge, and no side of it is darker than another", () => {
    const step = (a: number, b: number, v: number): number => {
      const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
      return t * t * (3 - 2 * t);
    };
    const R = 0.8; // MOON_FRAG's radius
    const shade = (x: number, y: number): number => Math.min(1, MOON_SEAS.reduce((s, [cx, cy, from, to, dark]) => s + dark * step(from, to, Math.hypot(x - cx, y - cy)), 0));
    for (const [x, y, from] of MOON_SEAS) expect(Math.hypot(x, y) + from).toBeLessThan(R); // clear of the limb all round
    const half = (a: number): number => {
      let sum = 0;
      let n = 0;
      for (let x = -R; x <= R; x += 0.02) {
        for (let y = -R; y <= R; y += 0.02) {
          if (Math.hypot(x, y) > R || x * Math.cos(a) + y * Math.sin(a) < 0) continue;
          sum += 1.04 - 0.36 * shade(x, y);
          n++;
        }
      }
      return sum / n;
    };
    const halves = Array.from({ length: 12 }, (_, i) => half((i / 12) * Math.PI * 2));
    expect(Math.max(...halves) / Math.min(...halves)).toBeLessThan(1.05);
  });

  it("halos and pools are plain rounds and beams are plain strips: one card each, no star, no ray cross", () => {
    const spots = [{ x: 9.9, y: 1.9, z: -4, color: 0xffb347, radius: 1.6 }];
    const pools = new LightPools(spots, true);
    for (const m of pools.group.children as THREE.InstancedMesh[]) {
      expect(m.geometry.getAttribute("position").count, m.name).toBe(4);
      const src = (m.material as THREE.ShaderMaterial).fragmentShader;
      // Brightness depends on the distance from the middle alone.
      expect(src, m.name).toContain("dot(vUv, vUv)");
      expect(src, m.name).not.toMatch(/vUv\.[xy]|atan|abs\(vUv/);
    }
    pools.dispose();
    for (const shafts of Object.values(SHAFTS)) expect(new Beams(shafts).mesh.geometry.getAttribute("position").count).toBe(4);
  });
});
