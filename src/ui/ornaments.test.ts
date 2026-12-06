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
import { archGateway, brassFinial, makeLantern, onionDome, towerDome } from "../render3d/scene/arena/build";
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
import { helperCrestArt, helperHandArt } from "./helperArt";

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
    for (const fine of ['content: "\\2726 \\2756 \\2726";', "درب الرايات", "المشاة", 'content: "\\06DEAD";']) {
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
 * carry brass tops too (S06, round 9): the bridges' horseshoe gateways and
 * the domes on their posts.
 */
describe("no crescent on the Golden Age bridges", () => {
  it("the gateway and the post domes carry brass tops", () => {
    // The gateway's only part rings are its semicircular arch and the arch's
    // gold trim (exactly half a ring, standing over the deck); the crescent
    // it carried on top (1.35 of a half ring) is gone.
    expect(crescentsIn(() => archGateway())).toEqual({ partRings: 2, lunes: 0, keeps: 0 });
    expect(seen.arcs.filter((a) => a < Math.PI * 2 - 1e-6)).toEqual([Math.PI, Math.PI]);
    expect(archGateway().getObjectByName("brass-finial")).toBeDefined();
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
 * The Helper (S55): the helper hand (a pointing glove) and its crest (the
 * glove on a teal roundel). No star, no crescent (the roundel's two circles
 * share one centre, no arc-only path), no writing.
 */
describe("the Helper's hand and crest carry no star, crescent or writing", () => {
  it("no star, no crescent, nothing written", () => {
    for (const markup of [helperHandArt(), helperCrestArt()]) {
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
