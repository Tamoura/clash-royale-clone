/**
 * The look of a film (round 13): the whole path from scene light to screen
 * colour, baked per arena into one small 3D table that the final pass reads
 * once a pixel (scene/post.ts). Being a table, it can do what a few lines of
 * shader could not: think in OKLab, tint shade and light in two chosen
 * colours, roll the highlights off softly, and leave some colours alone.
 *
 *   scene light -> ACES (as before) -> screen colour -> filmColor()
 *
 * A look's grade (ArenaLook.grade) names its two tones: `shadows` for the
 * shade, `lights` for the bright end (teal and amber on the night street,
 * lilac and honey at dusk). Team red, team blue (and the colour-blind pair's
 * orange) and skin are guarded: the tones stay off them (hueGuard), so no
 * arena can turn a side's colour. film.test.ts holds TEAM_DRIFT.
 */

/** One arena's grade; every field is optional in a look (see fullGrade). */
export interface FilmGrade {
  /** Colour strength (1 leaves it). */
  saturation: number;
  /** Contrast around the middle grey (1 leaves it); ends never clip. */
  contrast: number;
  /** White balance, a multiplier a channel. */
  tint: [number, number, number];
  /** Darkening toward the screen's corners (0 none). */
  vignette: number;
  /** The colour the shade leans to, and the bright end (sRGB hex; only their hue counts). */
  shadows: number;
  lights: number;
  /** How far they lean (0 .. 1). */
  split: number;
  /** How far black is lifted into the shade's colour (0 .. 1). */
  lift: number;
  /** Moonlight (0 .. 1): how far the middle tones, too, turn blue, their brightness kept. By day none. */
  moon: number;
}

/** What a look that names nothing gets: clear, a little warm in the sun, a little cool in the shade. */
export const DEFAULT_GRADE: Readonly<FilmGrade> = {
  saturation: 1.12,
  contrast: 1.06,
  tint: [1, 1, 1],
  vignette: 0.2,
  shadows: 0x3f6fa8,
  lights: 0xffe2a8,
  split: 0.4,
  lift: 0.35,
  moon: 0,
};
export const GRADE_LIMITS = { saturation: [1.04, 1.16], contrast: [1.03, 1.08], vignette: [0, 0.24], split: [0, 1], lift: [0, 1], moon: [0, 1] } as const;

/** The night every arena falls into: moonlit blue shade, lamplight at the bright end. */
export const EVENING_GRADE = { shadows: 0x2f56c0, lights: 0xffb861, split: 0.85, lift: 0.7, moon: 1 } as const;
/** How far the evening takes a day arena over (its own pair keeps the rest). */
export const EVENING_SHARE = 0.6;
/** Ramadan's evenings: lilac shade and honey light, over any look. */
export const DUSK_GRADE = { shadows: 0x7f5fd0, lights: 0xffc070, split: 0.8, lift: 0.5, moon: 0.4 } as const;
export const DUSK_SHARE = 0.65;

/** The furthest a team colour may move under any grade, against the plain one (OKLab distance; about 0.02 is just visible side by side). */
export const TEAM_DRIFT = 0.025;

/** OKLab chroma the shade's and the light's tone add at full split. */
const SHADE_TONE = 0.055;
const LIGHT_TONE = 0.036;
/** ...and a full moon's cast on everything that is neither a team's colour nor lamplight. */
const MOON_CAST = 0.055;
const MOONLIGHT = 0x5a68e8;
/** Lightness black is lifted by at full lift. */
const LIFT = 0.045;
/**
 * Share of a tone left on a strong colour (a painted roof, a green bar keep
 * their hue) and on one that leans the other way (brown earth under a teal
 * shade would turn to grey mud).
 */
const COLOURED = 0.3;
/** The shoulder: highlights above this lightness roll off toward white. */
const SHOULDER = 0.84;
/** ...and pure white ends this far up the rest of the way (clean, not grey). */
const SHOULDER_TOP = 0.9;

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
/** Smooth step from `a` to `b` (either way round). */
const ramp = (a: number, b: number, v: number): number => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const toLinear = (c: number): number => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
const toSrgb = (c: number): number => (c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055);

type Rgb = [number, number, number];

/** Linear sRGB to OKLab, into `out`. */
export function oklab(r: number, g: number, b: number, out: Rgb): Rgb {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  out[0] = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  out[1] = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  out[2] = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return out;
}

/** OKLab to linear sRGB (may leave 0..1), into `out`. */
function fromOklab(L: number, a: number, b: number, out: Rgb): Rgb {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  out[0] = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
  out[1] = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
  out[2] = -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s;
  return out;
}

const T: Rgb = [0, 0, 0];

/** A tone's direction in OKLab's colour plane (unit length). */
function toneOf(hex: number): [number, number] {
  oklab(toLinear(((hex >> 16) & 255) / 255), toLinear(((hex >> 8) & 255) / 255), toLinear((hex & 255) / 255), T);
  const c = Math.hypot(T[1], T[2]) || 1;
  return [T[1] / c, T[2] / c];
}

/**
 * Hues the tones keep off (OKLab degrees): team red, orange (the
 * colour-blind pair's) with every skin, team blue. Half width full, then
 * fading out; then the chroma where the guard begins and is full (skin is pale).
 */
const GUARDED: readonly (readonly [number, number, number, number, number])[] = [
  [27, 14, 34, 0.05, 0.13],
  [60, 15, 30, 0.03, 0.085],
  [260, 18, 40, 0.05, 0.13],
];

/** 0 .. 1: how much a colour of chroma `c` and hue (a, b) is one of the guarded ones (`teams`: only team red and team blue). */
export function hueGuard(a: number, b: number, c: number, teams = false): number {
  if (c < 0.03) return 0;
  const h = (Math.atan2(b, a) * 180) / Math.PI;
  let g = 0;
  for (const [mid, full, out, from, all] of GUARDED) {
    if (teams && mid === 60) continue;
    const d = Math.abs(((h - mid + 540) % 360) - 180);
    g = Math.max(g, (1 - ramp(full, out, d)) * ramp(from, all, c));
  }
  return g;
}

/** ACES filmic, as three draws it (its fit and matrices), scene light in, linear screen colour out. */
export function acesFilmic(r: number, g: number, b: number, exposure: number, out: Rgb): Rgb {
  const k = exposure / 0.6;
  const fit = (v: number): number => (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.432951) + 0.238081);
  const x = fit((0.59719 * r + 0.35458 * g + 0.04823 * b) * k);
  const y = fit((0.076 * r + 0.90834 * g + 0.01566 * b) * k);
  const z = fit((0.0284 * r + 0.13383 * g + 0.83777 * b) * k);
  out[0] = clamp01(1.60475 * x - 0.53108 * y - 0.07367 * z);
  out[1] = clamp01(-0.10208 * x + 1.10813 * y - 0.00605 * z);
  out[2] = clamp01(-0.00327 * x - 0.07276 * y + 1.07602 * z);
  return out;
}

const LAB: Rgb = [0, 0, 0];
const MOON = toneOf(MOONLIGHT);

/** One grade's constants, worked out once a table. */
interface Tones {
  shade: [number, number];
  light: [number, number];
}

/** Grade one linear screen colour into sRGB 0..1 (`out`). */
function gradeInto(r: number, g: number, b: number, f: Readonly<FilmGrade>, t: Tones, out: Rgb): Rgb {
  const [L0, a0, b0] = oklab(r, g, b, LAB);
  const c0 = Math.hypot(a0, b0);
  const guard = hueGuard(a0, b0, c0);
  // Contrast that never clips an end: strongest through the middle.
  let L = L0 + (f.contrast - 1) * (L0 - 0.6) * 10 * L0 * (1 - L0);
  // Shade: black opens into colour. Light: a soft shoulder.
  L += LIFT * f.lift * (1 - L) ** 9;
  if (L > SHOULDER) {
    const x = Math.min(1, (L - SHOULDER) / (1 - SHOULDER));
    L = SHOULDER + (1 - SHOULDER) * (x - (1 - SHOULDER_TOP) * x * x);
  }
  let a = a0 * f.saturation;
  let bb = b0 * f.saturation;
  // The pair: the shade's tone from the middle down, the light's from the middle up.
  const free = f.split * (1 - guard);
  const takes = (tone: readonly [number, number]): number => {
    const facing = c0 > 1e-4 ? (a0 * tone[0] + b0 * tone[1]) / c0 : 1;
    return 1 - (1 - COLOURED) * Math.max(ramp(0.1, 0.18, c0), ramp(0.02, 0.07, c0) * ramp(0.25, -0.5, facing));
  };
  const dark = SHADE_TONE * free * takes(t.shade) * (1 - ramp(0.3, 0.72, L0)) * ramp(-0.05, 0.22, L);
  const bright = LIGHT_TONE * free * takes(t.light) * ramp(0.62, 0.92, L0) * (1 - 0.5 * ramp(0.95, 1, L0));
  // Sand, wood, stone and grass turn moonlit; strong colours (the teams', a lamp's) stay what they are.
  const cast = MOON_CAST * f.moon * (1 - hueGuard(a0, b0, c0, true)) * (1 - ramp(0.1, 0.17, c0)) * (1 - ramp(0.8, 0.96, L0)) * ramp(0.05, 0.3, L0);
  L += 0.45 * cast; // (blue counts for less light: this keeps the field as bright as it was)
  a += t.shade[0] * dark + MOON[0] * cast + t.light[0] * bright;
  bb += t.shade[1] * dark + MOON[1] * cast + t.light[1] * bright;
  fromOklab(L, a, bb, out);
  // The white balance warms sand, wood and faces alike; only the two sides' own colours stay out of it.
  const balance = 1 - hueGuard(a0, b0, c0, true);
  for (let i = 0; i < 3; i++) out[i] = clamp01(toSrgb(clamp01(out[i])) * (1 + (f.tint[i] - 1) * balance));
  return out;
}

/** What `f` makes of a linear screen colour (tests and tools): sRGB 0..1. */
export function filmColor(rgb: readonly [number, number, number], f: Readonly<FilmGrade>): Rgb {
  return gradeInto(rgb[0], rgb[1], rgb[2], f, { shade: toneOf(f.shadows), light: toneOf(f.lights) }, [0, 0, 0]);
}

/** Steps a side of the table. */
export const FILM_SIZE = 24;

/** The table's axis: scene light 0 .. infinity to 0 .. 1, even steps for the eye (the shader's `sqrt(c / (1 + c))`). */
export function filmAxis(v: number): number {
  return Math.sqrt(v / (1 + v));
}
/** ...and the scene light a step stands for (the last one: everything brighter). */
function axisLight(i: number, n: number): number {
  const s = i / (n - 1);
  return i === n - 1 ? 60 : (s * s) / (1 - s * s);
}

/** Bake `f` into RGBA bytes, red running fastest (a Data3DTexture's order). */
export function bakeFilm(f: Readonly<FilmGrade>, exposure: number, n = FILM_SIZE): Uint8Array {
  const out = new Uint8Array(n * n * n * 4);
  const t: Tones = { shade: toneOf(f.shadows), light: toneOf(f.lights) };
  const axis = Array.from({ length: n }, (_, i) => axisLight(i, n));
  const c: Rgb = [0, 0, 0];
  let o = 0;
  for (let k = 0; k < n; k++) {
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++, o += 4) {
        acesFilmic(axis[i], axis[j], axis[k], exposure, c);
        gradeInto(c[0], c[1], c[2], f, t, c);
        out[o] = Math.round(c[0] * 255);
        out[o + 1] = Math.round(c[1] * 255);
        out[o + 2] = Math.round(c[2] * 255);
        out[o + 3] = 255;
      }
    }
  }
  return out;
}

const mixHex = (x: number, y: number, t: number): number => {
  const ch = (s: number): number => Math.round(((x >> s) & 255) + (((y >> s) & 255) - ((x >> s) & 255)) * t);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
};

/** `f` taken `t` of the way to another pair of tones (its contrast, colour and corners stay). */
export function towardPair(f: Readonly<FilmGrade>, to: Pick<FilmGrade, "shadows" | "lights" | "split" | "lift" | "moon">, t: number): FilmGrade {
  return {
    ...f,
    shadows: mixHex(f.shadows, to.shadows, t),
    lights: mixHex(f.lights, to.lights, t),
    split: f.split + (to.split - f.split) * t,
    lift: f.lift + (to.lift - f.lift) * t,
    moon: Math.max(f.moon, to.moon),
  };
}
