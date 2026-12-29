import { describe, expect, it } from "vitest";
import { DEFAULT_GRADE, FILM_SIZE, TEAM_DRIFT, acesFilmic, bakeFilm, filmAxis, filmColor, hueGuard, oklab, type FilmGrade } from "./film";
import { ISLAMIC_LOOKS, LOOKS } from "../arenaLooks";
import { gradeFor, gradesFor } from "../scene/post";
import { TEAM, teamColor } from "../teamColors";
import { HP_COLOR } from "../scene/common";

type Rgb = [number, number, number];
const ALL = [...Object.values(LOOKS), ...Object.values(ISLAMIC_LOOKS)];
const lin = (c: number): number => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const linear = (hex: number): Rgb => [lin(((hex >> 16) & 255) / 255), lin(((hex >> 8) & 255) / 255), lin((hex & 255) / 255)];
/** The OKLab of a graded (sRGB 0..1) colour. */
const labOf = (c: Rgb): Rgb => oklab(lin(c[0]), lin(c[1]), lin(c[2]), [0, 0, 0]);
const drift = (a: Rgb, b: Rgb): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** Every grade a battle can show: opening and evening, plain days and Ramadan's. */
const GRADES: [string, FilmGrade][] = ALL.flatMap((l) =>
  [false, true].flatMap((festive) => gradesFor(l, festive).map((g, i): [string, FilmGrade] => [`${l.id}${festive ? " festive" : ""} ${i ? "evening" : "opening"}`, g])),
);
/** The same picture with no tones: what the arena's own contrast and colour strength make, neutral light. */
const plain = (g: FilmGrade): FilmGrade => ({ ...g, split: 0, lift: 0, tint: [1, 1, 1] });

describe("the film table", () => {
  it("draws scene light as three's ACES did (middle grey, white, a hot lamp)", () => {
    // Worked by hand from three's ACESFilmicToneMapping at exposure 1.08.
    const fit = (v: number): number => (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.432951) + 0.238081);
    for (const v of [0.05, 0.18, 0.8, 3]) {
      const c = acesFilmic(v, v, v, 1.08, [0, 0, 0]);
      const y = fit((v * 1.08) / 0.6);
      for (const k of c) expect(k).toBeCloseTo(Math.min(1, y), 2);
    }
    const amber = acesFilmic(4, 2, 0.4, 1.08, [0, 0, 0]);
    expect(amber[0]).toBeGreaterThan(amber[1]);
    expect(amber[1]).toBeGreaterThan(amber[2]);
  });

  it("is small, and reads within a step or two of the exact grade", () => {
    expect(FILM_SIZE).toBeLessThanOrEqual(32); // baked at the start of an arena, on a tablet's processor
    const n = FILM_SIZE;
    const lut = bakeFilm(DEFAULT_GRADE, 1.08);
    expect(lut.length).toBe(n ** 3 * 4);
    let s = 7;
    const rnd = (): number => (s = (Math.imul(s, 1103515245) + 12345) >>> 0) / 4294967296;
    const errs: number[] = [];
    for (let q = 0; q < 4000; q++) {
      const v = 1.4 * rnd() ** 2;
      const c = [v * (0.25 + 0.75 * rnd()), v * (0.25 + 0.75 * rnd()), v * (0.25 + 0.75 * rnd())] as Rgb;
      const u = c.map((x) => filmAxis(x) * (n - 1));
      const f = u.map((x) => Math.min(n - 2, Math.floor(x)));
      const got = [0, 0, 0];
      for (let k = 0; k < 8; k++) {
        const d = [k & 1, (k >> 1) & 1, k >> 2];
        const w = d.reduce((a, e, i) => a * (e ? u[i] - f[i] : 1 - u[i] + f[i]), 1);
        const at = ((f[2] + d[2]) * n * n + (f[1] + d[1]) * n + f[0] + d[0]) * 4;
        for (let i = 0; i < 3; i++) got[i] += lut[at + i] * w;
      }
      const exact = filmColor(acesFilmic(c[0], c[1], c[2], 1.08, [0, 0, 0]), DEFAULT_GRADE);
      for (let i = 0; i < 3; i++) errs.push(Math.abs(got[i] - exact[i] * 255));
    }
    errs.sort((a, b) => a - b);
    expect(errs[Math.floor(errs.length / 2)]).toBeLessThan(0.5);
    expect(errs[Math.floor(errs.length * 0.98)]).toBeLessThan(2.5);
  });
});

describe("a grade for every look", () => {
  it("names its own pair of tones: a cool shade and a warm light, apart on the wheel, no two looks of an edition alike", () => {
    const hue = (hex: number): number => {
      const [, a, b] = oklab(...linear(hex), [0, 0, 0]);
      return ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360;
    };
    const apart = (x: number, y: number): number => Math.abs(((x - y + 540) % 360) - 180);
    for (const l of ALL) {
      expect(l.grade?.shadows, l.id).toBeDefined();
      expect(l.grade?.lights, l.id).toBeDefined();
      const g = gradeFor(l);
      expect(apart(hue(g.shadows), hue(g.lights)), l.id).toBeGreaterThan(80);
      expect(hue(g.lights), l.id).toBeGreaterThan(40); // honey, amber, straw: never a team's red
      expect(hue(g.lights), l.id).toBeLessThan(115);
    }
    for (const set of [Object.values(LOOKS), Object.values(ISLAMIC_LOOKS)]) {
      expect(new Set(set.map((l) => `${gradeFor(l).shadows} ${gradeFor(l).lights}`)).size).toBe(set.length);
    }
  });

  it.each(GRADES)("%s keeps team red, team blue and the colour-blind pair true (TEAM_DRIFT)", (name, g) => {
    const id = name.split(" ")[0];
    const colours = [
      TEAM.default.enemy.main, TEAM.default.enemy.dark, TEAM.cb.enemy.main, TEAM.cb.enemy.dark, TEAM.cb.player.main,
      teamColor("player", "main", "default", id), teamColor("player", "dark", "default", id), HP_COLOR.enemy,
    ];
    for (const hex of colours) {
      // In full light and in shade, as a painted roof turns.
      for (const k of [1, 0.55]) {
        const c = linear(hex).map((v) => v * k) as Rgb;
        const [was, now] = [labOf(filmColor(c, plain(g))), labOf(filmColor(c, g))];
        expect(drift(was, now), `#${hex.toString(16)} x${k}`).toBeLessThan(TEAM_DRIFT);
      }
    }
  });

  it.each(GRADES)("%s keeps faces warm, health bars green, and white clean", (_name, g) => {
    for (const hex of [0xf1c9a5, 0xc68642, 0x8d5524]) {
      const [was, now] = [labOf(filmColor(linear(hex), plain(g))), labOf(filmColor(linear(hex), g))];
      expect(drift(was, now), `#${hex.toString(16)}`).toBeLessThan(0.035);
      expect(now[1], "skin stays on the red side").toBeGreaterThan(0);
    }
    const green = labOf(filmColor(linear(HP_COLOR.player), g));
    const hue = (Math.atan2(green[2], green[1]) * 180) / Math.PI;
    expect(hue).toBeGreaterThan(125);
    expect(hue).toBeLessThan(160);
    const white = labOf(filmColor([0.95, 0.95, 0.95], g));
    expect(white[0]).toBeGreaterThan(0.94);
    expect(Math.hypot(white[1], white[2])).toBeLessThan(0.05);
  });

  it.each(GRADES)("%s darkens no field and loses no step: brighter light is never drawn darker", (_name, g) => {
    // The floors' own range on screen: as bright as before the film look (contrast about the middle, split tone and all).
    for (const v of [0.35, 0.45, 0.55, 0.65]) {
      const luma = (c: Rgb): number => 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
      const before = (v - 0.5) * 1.06 + 0.5;
      expect(luma(filmColor([lin(v), lin(v), lin(v)], g)), String(v)).toBeGreaterThan(before - 0.03);
    }
    let last = -1;
    for (let i = 0; i <= 64; i++) {
      const v = lin(i / 64);
      const L = labOf(filmColor([v, v, v], g))[0];
      expect(L).toBeGreaterThanOrEqual(last - 1e-3);
      last = L;
    }
  });

  it("guards the team hues, and leaves plain stone free to take the tones", () => {
    const g = (hex: number): number => {
      const [, a, b] = oklab(...linear(hex), [0, 0, 0]);
      return hueGuard(a, b, Math.hypot(a, b));
    };
    for (const hex of [TEAM.default.player.main, TEAM.default.enemy.main, TEAM.cb.enemy.main]) expect(g(hex)).toBeGreaterThan(0.95);
    expect(g(0x9a9388)).toBe(0);
    expect(g(0x5aa040)).toBeLessThan(0.05);
  });
});
