/**
 * The players' badges (S61): each child on a shared tablet taps their own
 * on "Who is playing?". Eight pictures, drawn here in SVG in the game's
 * inked style (a dark outline, flat bright fills): a kite, a flower, a
 * banner, a lion, a falcon, a palm, a boat and a drum, each on its own
 * coloured roundel, so a child who cannot read yet finds theirs by picture
 * and by colour.
 *
 * Nothing here is a person, a word or a sign: no faces of people, no
 * writing, no crescent and no star (ui/ornaments.test.ts reads every path).
 * Circles are drawn as <circle>, never as arcs in a path, and two circles of
 * different colours only ever share a centre or sit one wholly inside the
 * other, so no shape can make a crescent.
 */
import { PLAYER_CREST_COUNT } from "../meta/players";
import { rosetteArt } from "./crestArt";

const INK = "#1a1030";
const O = `stroke="${INK}" stroke-linejoin="round" stroke-linecap="round"`;
const r2 = (n: number): number => Math.round(n * 100) / 100;

export interface PlayerCrest {
  /** [English, Arabic]: what the picture is (its label for screen readers). */
  name: readonly [string, string];
  /** The roundel's colour. */
  color: string;
  /** The picture inside, on a 64 x 64 box. */
  art: () => string;
}

/** A scalloped ring (a lion's mane): `n` rounded lobes between radius r0 and r1. */
function scallops(cx: number, cy: number, r0: number, r1: number, n: number): string {
  let d = "";
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2 - Math.PI / 2;
    const a1 = ((i + 1) / n) * Math.PI * 2 - Math.PI / 2;
    const am = (a0 + a1) / 2;
    const p = (r: number, a: number): string => `${r2(cx + Math.cos(a) * r)} ${r2(cy + Math.sin(a) * r)}`;
    d += `${i === 0 ? `M${p(r0, a0)}` : ""}Q${p(r1, am)} ${p(r0, a1)}`;
  }
  return `${d}Z`;
}

/** A leaf from (x0, y0) to its tip (x1, y1), `w` wide at its middle. */
function leaf(x0: number, y0: number, x1: number, y1: number, w: number): string {
  const mx = (x0 + x1) / 2;
  const my = (y0 + y1) / 2;
  const len = Math.hypot(x1 - x0, y1 - y0) || 1;
  const nx = (-(y1 - y0) / len) * w;
  const ny = ((x1 - x0) / len) * w;
  return `M${r2(x0)} ${r2(y0)}Q${r2(mx + nx)} ${r2(my + ny)} ${r2(x1)} ${r2(y1)}Q${r2(mx - nx)} ${r2(my - ny)} ${r2(x0)} ${r2(y0)}Z`;
}

const diamond = (cx: number, cy: number, w: number, h: number, fill: string): string =>
  `<path fill="${fill}" ${O} stroke-width="1.2" d="M${cx} ${cy - h / 2}L${cx + w / 2} ${cy}L${cx} ${cy + h / 2}L${cx - w / 2} ${cy}Z"/>`;

export const PLAYER_CRESTS: readonly PlayerCrest[] = [
  {
    name: ["Kite", "طائرة ورقية"],
    color: "#4f8cff",
    art: () =>
      `<path fill="none" stroke="${INK}" stroke-width="1.8" stroke-linecap="round" d="M32 45q5 3.5 0 7t0 7"/>` +
      diamond(35.4, 50, 4, 3, "#ffd23f") +
      diamond(28.6, 55.4, 4, 3, "#ffffff") +
      `<path fill="#ffd23f" ${O} stroke-width="2.4" d="M32 9L46 26L32 45L18 26Z"/>` +
      `<path fill="#e8413b" d="M32 9L18 26H32ZM32 26H46L32 45Z"/>` +
      `<path fill="none" ${O} stroke-width="2.4" d="M32 9L46 26L32 45L18 26Z"/>` +
      `<path fill="none" stroke="${INK}" stroke-width="1.4" d="M32 9V45M18 26H46"/>`,
  },
  {
    name: ["Flower", "زهرة"],
    color: "#7a4fd0",
    art: () => rosetteArt(32, 32, 12.5, "#f6ecd6", 1.3),
  },
  {
    name: ["Banner", "راية"],
    color: "#e8413b",
    art: () =>
      `<rect fill="#b87a2e" ${O} stroke-width="1.8" x="18.5" y="13" width="4" height="40" rx="1.5"/>` +
      `<circle fill="#ffd23f" ${O} stroke-width="1.6" cx="20.5" cy="11.5" r="3"/>` +
      `<path fill="#ffd23f" ${O} stroke-width="2.2" d="M22.5 16H48L41 25.5L48 35H22.5Z"/>` +
      diamond(32, 25.5, 7, 9, "#4f8cff"),
  },
  {
    name: ["Lion", "أسد"],
    color: "#1aa3a0",
    art: () =>
      `<path fill="#c8702a" ${O} stroke-width="1.8" d="${scallops(32, 33, 15.5, 21, 12)}"/>` +
      `<circle fill="#ffcf7a" ${O} stroke-width="1.6" cx="32" cy="33" r="11.5"/>` +
      // Ears, eyes, nose and smile all sit inside the face.
      `<path fill="#e8a25a" ${O} stroke-width="1.3" d="M23.5 27.5Q22.6 22.6 27 23.6Q26 26 23.5 27.5ZM40.5 27.5Q41.4 22.6 37 23.6Q38 26 40.5 27.5Z"/>` +
      `<circle fill="${INK}" cx="28" cy="31" r="1.6"/><circle fill="${INK}" cx="36" cy="31" r="1.6"/>` +
      `<path fill="#5a3418" ${O} stroke-width="1" d="M29.4 35.4H34.6L32 38.4Z"/>` +
      `<path fill="none" stroke="${INK}" stroke-width="1.5" stroke-linecap="round" d="M32 38.4V40M28.6 40.6Q32 43.4 35.4 40.6"/>`,
  },
  {
    name: ["Falcon", "صقر"],
    color: "#2f9e5a",
    art: () =>
      `<path fill="#8a5a30" ${O} stroke-width="1.6" d="M29.5 44L32 53L34.5 44Z"/>` +
      `<path fill="#c99560" ${O} stroke-width="1.8" d="M30 27C22 20 14 18 8.5 22C13.5 25 16.5 29.5 21.5 33C17.5 33 14.5 35 12.5 38.5C19.5 39.5 25.5 37.5 30 35Z"/>` +
      `<path fill="#c99560" ${O} stroke-width="1.8" d="M34 27C42 20 50 18 55.5 22C50.5 25 47.5 29.5 42.5 33C46.5 33 49.5 35 51.5 38.5C44.5 39.5 38.5 37.5 34 35Z"/>` +
      `<path fill="none" stroke="${INK}" stroke-width="1.2" stroke-linecap="round" d="M14 23.5L21 27.5M17 36.5L24 34.5M50 23.5L43 27.5M47 36.5L40 34.5"/>` +
      `<path fill="#8a5a30" ${O} stroke-width="1.8" d="M32 18C36 18 37.2 22.5 36.4 28C36 36 35 41.5 32 46C29 41.5 28 36 27.6 28C26.8 22.5 28 18 32 18Z"/>` +
      `<circle fill="#f6ecd6" ${O} stroke-width="1.6" cx="32" cy="17" r="5.4"/>` +
      // The head turned to one side: a hooked beak and the dark cheek stripe a falcon has.
      `<path fill="#ffd23f" ${O} stroke-width="1" d="M36.6 15.2Q40.6 15.6 40.4 19.4Q39.2 18 36.4 18.6Z"/>` +
      `<circle fill="${INK}" cx="33.6" cy="15.6" r="1.25"/>` +
      `<path fill="none" stroke="${INK}" stroke-width="1.5" stroke-linecap="round" d="M32.6 17.6Q33.2 19.8 31.8 21"/>`,
  },
  {
    name: ["Palm", "نخلة"],
    color: "#f2a31b",
    art: () =>
      `<path fill="#f6dc9a" ${O} stroke-width="1.6" d="M15 53Q32 44 49 53Z"/>` +
      `<path fill="#8a5a30" ${O} stroke-width="1.8" d="M29.5 51Q32.5 39 30 26.5H35Q37.5 39 35.5 51Z"/>` +
      `<path fill="none" stroke="${INK}" stroke-width="1.1" d="M30.6 33H35.6M31.2 39H36M31 45H35.8"/>` +
      [
        leaf(32.5, 25, 13, 31, 4.2),
        leaf(32.5, 25, 17, 13, 4.2),
        leaf(32.5, 25, 33, 8, 3.8),
        leaf(32.5, 25, 48, 13, 4.2),
        leaf(32.5, 25, 52, 31, 4.2),
      ]
        .map((d) => `<path fill="#2fa35a" ${O} stroke-width="1.6" d="${d}"/>`)
        .join("") +
      `<circle fill="#b8441e" ${O} stroke-width="1" cx="29.4" cy="29.6" r="1.9"/>` +
      `<circle fill="#b8441e" ${O} stroke-width="1" cx="33.4" cy="30.8" r="1.9"/>` +
      `<circle fill="#b8441e" ${O} stroke-width="1" cx="37.2" cy="29.2" r="1.9"/>`,
  },
  {
    name: ["Boat", "قارب"],
    color: "#2d3b66",
    art: () =>
      `<path fill="none" stroke="#7fd8ff" stroke-width="2.4" stroke-linecap="round" d="M9 50q4 -3 8 0t8 0t8 0t8 0t8 0t8 0"/>` +
      `<path fill="none" stroke="${INK}" stroke-width="2.2" stroke-linecap="round" d="M31 39V12"/>` +
      `<path fill="#e8413b" ${O} stroke-width="1.2" d="M31 11.5L38 14L31 16.5Z"/>` +
      `<path fill="#f6ecd6" ${O} stroke-width="2" d="M31 15L47 34H22.5Z"/>` +
      `<path fill="#b87a2e" ${O} stroke-width="2" d="M12.5 38H51.5L45.5 46.5H18.5Z"/>` +
      `<path fill="none" stroke="${INK}" stroke-width="1.1" d="M16 42H48"/>`,
  },
  {
    name: ["Drum", "طبل"],
    color: "#ff5a8a",
    art: () =>
      `<path fill="none" stroke="#8a5a30" stroke-width="3" stroke-linecap="round" d="M22 9L33 22M43 9L32 22"/>` +
      `<circle fill="#f6ecd6" ${O} stroke-width="1.3" cx="21.4" cy="8.4" r="2.4"/>` +
      `<circle fill="#f6ecd6" ${O} stroke-width="1.3" cx="43.6" cy="8.4" r="2.4"/>` +
      `<path fill="#e8413b" ${O} stroke-width="2" d="M17 28V43Q32 51 47 43V28Z"/>` +
      `<path fill="none" stroke="#ffd23f" stroke-width="1.7" stroke-linejoin="round" d="M18.5 31L23 43.5L27.5 32L32 46L36.5 32L41 43.5L45.5 31"/>` +
      `<ellipse fill="#f6ecd6" ${O} stroke-width="2" cx="32" cy="28" rx="15" ry="5.5"/>`,
  },
];

if (PLAYER_CRESTS.length !== PLAYER_CREST_COUNT) throw new Error("one picture for each player badge");

/** A badge, whole: its roundel and picture. `className` goes on the <svg>. */
export function playerCrestArt(i: number, className = "wp-crest"): string {
  const c = PLAYER_CRESTS[i] ?? PLAYER_CRESTS[0];
  return (
    `<svg class="${className}" viewBox="0 0 64 64" aria-hidden="true" focusable="false">` +
    `<circle fill="${c.color}" ${O} stroke-width="3" cx="32" cy="32" r="29.5"/>` +
    `<circle fill="none" stroke="#ffffff" stroke-opacity="0.35" stroke-width="1.6" cx="32" cy="32" r="25.5"/>` +
    c.art() +
    `</svg>`
  );
}
