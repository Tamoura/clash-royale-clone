/**
 * A small picture for each room-code animal (S46), drawn here in the same
 * hand as the game's icons (src/ui/icons.ts): flat colours, a dark ink
 * outline, round friendly shapes, on a 24 x 24 box. The Golden Age shows
 * one beside the room code's Arabic word ("أسد ٤٩٨" with a lion), sized
 * 40 px or more, so a child who cannot read the word yet still knows the
 * animal. Faces for the animals a face tells best, a side view for the
 * rest (the camel's hump, the whale's tail, the birds). No writing, no
 * signs: animals only.
 */
import type { CodeWord } from "../net/codeWordsAr";

/** The ink every outline uses (as in icons.ts). */
const INK = "#1a1030";
const O = `stroke="${INK}" stroke-width="1.4" stroke-linejoin="round" stroke-linecap="round"`;
/** A thin ink stroke (a mouth, whiskers, stripes). */
const thin = (d: string, w = 1): string =>
  `<path fill="none" stroke="${INK}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" d="${d}"/>`;
/** A coloured line with an ink edge (legs, horns, a neck): dark under-stroke, colour on top. */
const limb = (d: string, color: string, w = 2.2): string =>
  `<path fill="none" stroke="${INK}" stroke-width="${w + 2}" stroke-linecap="round" stroke-linejoin="round" d="${d}"/>` +
  `<path fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" d="${d}"/>`;
const eye = (x: number, y: number, r = 1): string => `<circle fill="${INK}" cx="${x}" cy="${y}" r="${r}"/>`;
/** A shiny eye: ink with a white glint (the big eyes of a seal or a frog). */
const shiny = (x: number, y: number, r = 1.5): string => `${eye(x, y, r)}<circle fill="#fff" cx="${x + r * 0.35}" cy="${y - r * 0.35}" r="${r * 0.35}"/>`;
const smile = (x: number, y: number, w = 1.2): string => thin(`M${x - w} ${y}q${w} ${w * 0.7} ${w * 2} 0`);

/** The pictures, keyed by code word. */
export const CODE_ANIMAL_ART: Readonly<Record<CodeWord, string>> = {
  // A lion: a round orange mane around a golden face.
  LION:
    `<circle ${O} fill="#d9822b" cx="12" cy="12.5" r="10"/>` +
    `<circle ${O} fill="#ffc857" cx="8" cy="7.6" r="1.9"/><circle ${O} fill="#ffc857" cx="16" cy="7.6" r="1.9"/>` +
    `<circle ${O} fill="#ffc857" cx="12" cy="13" r="6.6"/>` +
    `<ellipse fill="#fff0c9" cx="12" cy="15.8" rx="3.2" ry="2.2"/>` +
    eye(9.6, 12) + eye(14.4, 12) +
    `<path fill="#7a3b1e" d="M10.6 14.1h2.8L12 15.6z"/>` + thin("M12 15.6v1") + smile(12, 16.8),
  // A bear: round ears, a round brown face, a pale muzzle.
  BEAR:
    `<circle ${O} fill="#a0612f" cx="5.8" cy="6.4" r="3.2"/><circle ${O} fill="#a0612f" cx="18.2" cy="6.4" r="3.2"/>` +
    `<circle fill="#e0a877" cx="5.8" cy="6.4" r="1.5"/><circle fill="#e0a877" cx="18.2" cy="6.4" r="1.5"/>` +
    `<circle ${O} fill="#a0612f" cx="12" cy="13.2" r="8.4"/>` +
    `<ellipse ${O} fill="#e8c9a0" cx="12" cy="16.2" rx="4" ry="3"/>` +
    eye(8.6, 11.4) + eye(15.4, 11.4) +
    `<ellipse fill="${INK}" cx="12" cy="14.8" rx="1.6" ry="1.1"/>` + thin("M12 15.8v1.2") + smile(12, 17.2),
  // A wolf: grey, pointed ears, a long pale muzzle.
  WOLF:
    `<path ${O} fill="#8d97ab" d="M4 3.5 9.5 8 5 11z"/><path ${O} fill="#8d97ab" d="M20 3.5 14.5 8 19 11z"/>` +
    `<path fill="#f3c6cf" d="M5.3 5.6 8 8 5.8 9.6z"/><path fill="#f3c6cf" d="M18.7 5.6 16 8 18.2 9.6z"/>` +
    `<path ${O} fill="#8d97ab" d="M12 6.5c4.6 0 7.5 3 7.5 6.8 0 2.5-1.8 4.3-3.6 5.6L12 21.5l-3.9-2.6c-1.8-1.3-3.6-3.1-3.6-5.6 0-3.8 2.9-6.8 7.5-6.8z"/>` +
    `<path fill="#eef1f6" d="M12 13.2c1.6 0 3.2 1.6 3.4 3.3L12 20.2l-3.4-3.7c.2-1.7 1.8-3.3 3.4-3.3z"/>` +
    eye(8.9, 12) + eye(15.1, 12) +
    `<ellipse fill="${INK}" cx="12" cy="16.2" rx="1.4" ry="1"/>`,
  // A frog: green, eyes up on top, a wide smile.
  FROG:
    `<circle ${O} fill="#58c25a" cx="7" cy="8" r="3.6"/><circle ${O} fill="#58c25a" cx="17" cy="8" r="3.6"/>` +
    `<ellipse ${O} fill="#58c25a" cx="12" cy="14.6" rx="10" ry="6.6"/>` +
    `<circle fill="#fff" cx="7" cy="8" r="2.3"/><circle fill="#fff" cx="17" cy="8" r="2.3"/>` +
    eye(7.3, 8.3, 1.2) + eye(16.7, 8.3, 1.2) +
    `<circle fill="${INK}" cx="11" cy="12.4" r=".5"/><circle fill="${INK}" cx="13" cy="12.4" r=".5"/>` +
    thin("M7 15.4q5 3.6 10 0", 1.2) +
    `<circle fill="#ff9db0" cx="5" cy="15.2" r="1.2"/><circle fill="#ff9db0" cx="19" cy="15.2" r="1.2"/>`,
  // A gazelle: curved horns, side ears, a long tan face.
  DEER:
    limb("M9.4 6.4C8.4 4.4 8.2 2.8 9.4 1.6M14.6 6.4c1-2 1.2-3.6 0-4.8", "#7a5230", 1.3) +
    `<path ${O} fill="#c98d4f" d="M8 9.8C5 9.4 2.6 8 2 6.4c2-.6 5 .4 6.6 2.4z"/><path ${O} fill="#c98d4f" d="M16 9.8c3-.4 5.4-1.8 6-3.4-2-.6-5 .4-6.6 2.4z"/>` +
    `<path ${O} fill="#d9a066" d="M12 6c3.2 0 4.6 2.6 4.6 5.6 0 3.4-1.6 7.6-4.6 9.4-3-1.8-4.6-6-4.6-9.4C7.4 8.6 8.8 6 12 6z"/>` +
    `<ellipse fill="#fbeee0" cx="12" cy="17.6" rx="2.4" ry="2.2"/>` +
    eye(10, 11.6) + eye(14, 11.6) +
    `<ellipse fill="${INK}" cx="12" cy="16.8" rx="1.1" ry=".8"/>`,
  // A camel, side on: the hump says camel.
  CAMEL:
    limb("M6.5 17v4.4M9 17v4.4M14 17v4.4M16.4 17v4.4", "#d9a35c", 1.8) +
    limb("M3.7 13.2 2.7 16.4", "#d9a35c", 1.2) +
    `<path ${O} fill="#d9a35c" d="M3.5 14c0-2.6 1.8-4.2 4-4.2.6-2.9 2.2-4.3 4-4.3s3.4 1.4 4 4.3c1.6.2 2.5 1.5 2.5 3.4v.9c0 1.7-1.3 3-3 3H6.5c-1.7 0-3-1.4-3-3.1z"/>` +
    `<path ${O} fill="#d9a35c" d="M15.8 12.6 17.2 6h2.6l-.8 7.6z"/>` +
    `<path ${O} fill="#d9a35c" d="M16.8 6.6c0-1.6 1-2.6 2.5-2.6h1.4c1.1 0 1.8.8 1.8 1.8v.6c0 .8-.6 1.4-1.4 1.4h-4.3z"/>` +
    eye(19.4, 5.3, 0.8),
  // A falcon, side on: a hooked yellow beak and the dark mark under the eye.
  HAWK:
    `<path ${O} fill="#9c6a3c" d="M5 21c-1-5 0-11 4-14.5C11 4.8 13.5 4 15.8 4.6c2.4.6 4 2.6 4 5 0 1.5-.6 2.6-1.6 3.4L17.5 21z"/>` +
    `<path fill="#f3e3c3" d="M9.2 21c-.4-3.5.4-7 2.6-9 1.2 2 3.2 3 5.4 3l-.4 6z"/>` +
    `<path ${O} fill="#ffc83d" d="M19.4 9.2c1.6.2 2.8 1.3 2.8 2.8 0 .9-.5 1.6-1.2 2l-.3-1.6-2.4-.4z"/>` +
    `<circle fill="#fff" cx="15.8" cy="8.6" r="1.8"/>` + eye(16.1, 8.6) +
    `<path fill="none" stroke="#4a2f1a" stroke-width="1.4" stroke-linecap="round" d="M15 11.2l-.6 2.8"/>`,
  // A seal: a round grey face with no ears, big shiny eyes, whiskers, flippers.
  SEAL:
    `<path ${O} fill="#8aa0b8" d="M5 18.2c-2 .8-3 2.4-2.6 3.6 1.8.3 3.6-.6 4.6-2z"/><path ${O} fill="#8aa0b8" d="M19 18.2c2 .8 3 2.4 2.6 3.6-1.8.3-3.6-.6-4.6-2z"/>` +
    `<ellipse ${O} fill="#9fb3c8" cx="12" cy="12.4" rx="9" ry="8"/>` +
    `<circle fill="#e8eef5" cx="10.2" cy="15.2" r="2.4"/><circle fill="#e8eef5" cx="13.8" cy="15.2" r="2.4"/>` +
    shiny(8.4, 10.4, 1.6) + shiny(15.6, 10.4, 1.6) +
    `<ellipse fill="${INK}" cx="12" cy="13.4" rx="1.4" ry="1"/>` +
    `<circle fill="${INK}" cx="9.4" cy="15.4" r=".35"/><circle fill="${INK}" cx="10.6" cy="16.4" r=".35"/><circle fill="${INK}" cx="14.6" cy="15.4" r=".35"/><circle fill="${INK}" cx="13.4" cy="16.4" r=".35"/>`,
  // A crab from above: two claws up, eyes on stalks, legs out.
  CRAB:
    limb("M5 14 2 12.6M5 16.2 2 16.6M5.6 18 3.2 20M19 14l3-1.4M19 16.2l3 .4M18.4 18l2.4 2", "#e4572e", 1.4) +
    limb("M6.2 9.6 8 12M17.8 9.6 16 12", "#e4572e", 1.4) +
    `<path ${O} fill="#e4572e" d="M5.2 9.6C3 9.1 2 7.1 2.6 5.3c.6-1.6 2-2.3 3.4-1.8l-.8 2.4 2.1.6c.5 1.4-.3 2.8-2.1 3.1z"/>` +
    `<path ${O} fill="#e4572e" d="M18.8 9.6c2.2-.5 3.2-2.5 2.6-4.3-.6-1.6-2-2.3-3.4-1.8l.8 2.4-2.1.6c-.5 1.4.3 2.8 2.1 3.1z"/>` +
    limb("M10 10.6V8.6M14 10.6V8.6", "#e4572e", 1.2) +
    `<ellipse ${O} fill="#e4572e" cx="12" cy="15" rx="7.5" ry="5"/>` +
    `<circle ${O} fill="#fff" cx="10" cy="7.8" r="1.4"/><circle ${O} fill="#fff" cx="14" cy="7.8" r="1.4"/>` +
    eye(10.2, 7.9, 0.7) + eye(14.2, 7.9, 0.7) + smile(12, 16.4, 1.4),
  // A horse, side on: a long head, a dark mane, a pricked ear.
  HORSE:
    `<path ${O} fill="#5b3a24" d="M8.6 4.6c-2.5 1.5-4 4.5-4 8.5 0 3 .8 5.8 2 8.4h3.5L9.2 13z"/>` +
    `<path ${O} fill="#b9773e" d="M8 21.5c-.6-4-.4-8 1-11.2C10.6 6.6 13 4.5 15 4.5c1.4 0 2.2.8 2.6 1.8l3.2 6.4c.6 1.2.2 2.6-1 3.2-1 .5-2.2.2-2.8-.6l-1.8-2.2c-.7 2.2-1.1 5-1 8.4z"/>` +
    `<path ${O} fill="#b9773e" d="M13.4 5.4 13.8 2l2.2 3z"/>` +
    eye(14.6, 8.4) + `<circle fill="${INK}" cx="19.5" cy="13.4" r=".55"/>`,
  // A tiger: an orange face with dark stripes and a white muzzle.
  TIGER:
    `<circle ${O} fill="#f28c28" cx="5.8" cy="6.6" r="2.8"/><circle ${O} fill="#f28c28" cx="18.2" cy="6.6" r="2.8"/>` +
    `<circle fill="#ffd9b3" cx="5.8" cy="6.6" r="1.3"/><circle fill="#ffd9b3" cx="18.2" cy="6.6" r="1.3"/>` +
    `<circle ${O} fill="#f28c28" cx="12" cy="13.2" r="8.4"/>` +
    `<path fill="#fff4e3" d="M6.6 16.2c.6-2.6 2.6-3.6 5.4-3.6s4.8 1 5.4 3.6c-.6 2.8-2.8 4.4-5.4 4.4s-4.8-1.6-5.4-4.4z"/>` +
    thin("M12 5.2v2.6M9.6 5.6l.6 2.2M14.4 5.6l-.6 2.2M3.9 11.6l2.6.6M3.9 14.4l2.4-.2M20.1 11.6l-2.6.6M20.1 14.4l-2.4-.2", 1.3) +
    eye(8.8, 11.2) + eye(15.2, 11.2) +
    `<path fill="#e76f8a" d="M10.8 14.4h2.4L12 15.8z"/>` + thin("M12 15.8v.9") + smile(12, 16.9),
  // A whale, side on: a big blue body, a tail, a spout of water.
  WHALE:
    limb("M9 6.6V3.6M9 3.6 7 2.2M9 3.6l2-1.4", "#8fd8ff", 1.2) +
    `<path ${O} fill="#4a90d9" d="M2.5 13c0-3.6 3.4-6 8-6 4.8 0 8 2.6 8.8 5.6l1.9-2.4c.5-.6 1.4-.3 1.4.5v6.2c0 .8-.9 1.1-1.4.5l-1.9-2.3C18.4 19 15 20.5 10.5 20.5 5.6 20.5 2.5 17.4 2.5 13z"/>` +
    `<path fill="#bfe0ff" d="M3.6 15.6c1.4 2.4 4 3.7 6.9 3.7 3 0 5.4-1 6.8-2.8-3.6.6-9 .4-13.7-.9z"/>` +
    eye(7, 12.4) + thin("M4.4 14.4q1.6 1 3.2.2"),
  // A duckling, side on: yellow, an orange beak.
  DUCK:
    `<path ${O} fill="#ffd23f" d="M19.6 14.4l3-2.6.2 3.8z"/>` +
    `<ellipse ${O} fill="#ffd23f" cx="12.6" cy="16" rx="8.4" ry="5"/>` +
    `<circle ${O} fill="#ffd23f" cx="8.6" cy="8.6" r="4.5"/>` +
    `<path ${O} fill="#ff8c2b" d="M4.4 8.6c-1.2 0-2.4.4-2.9 1.1.6.8 1.9 1.2 3.2 1.1z"/>` +
    eye(7.4, 7.6) + `<circle fill="#ffa98c" cx="9.6" cy="10.2" r=".9"/>` +
    thin("M11 15.6q3 3 6.5.5", 1.2),
  // A fox: big pointed ears with dark insides, an orange face, white cheeks.
  FOX:
    `<path ${O} fill="#ef7d2d" d="M3 3 9.5 7.5 4.5 12z"/><path ${O} fill="#ef7d2d" d="M21 3l-6.5 4.5 5 4.5z"/>` +
    `<path fill="#5a3426" d="M4.4 5.3 7.8 7.7 5 10.1z"/><path fill="#5a3426" d="M19.6 5.3l-3.4 2.4 2.8 2.4z"/>` +
    `<path ${O} fill="#ef7d2d" d="M12 6.8c5 0 8.5 2.8 8.5 6 0 .9-.4 1.6-1.1 2.2L12 21.5 4.6 15c-.7-.6-1.1-1.3-1.1-2.2 0-3.2 3.5-6 8.5-6z"/>` +
    `<path fill="#fff6ea" d="M3.9 13.8c2.6-.4 5.4.6 8.1 3.6 2.7-3 5.5-4 8.1-3.6l-.6 1.2L12 21.2 4.5 15z"/>` +
    eye(8.8, 11.8) + eye(15.2, 11.8) +
    `<ellipse fill="${INK}" cx="12" cy="20.2" rx="1.3" ry=".9"/>`,
  // A dove, side on: white, a grey wing, a small beak, little feet.
  DOVE:
    limb("M11 19.4v2M14 19.4v2", "#f2a65a", 1) +
    `<path ${O} fill="#dfe6ef" d="M17.4 14.6l5.2 1.4-1 2.8-4.8-.8z"/>` +
    `<ellipse ${O} fill="#f7f9fc" cx="13" cy="15" rx="7.5" ry="4.6"/>` +
    `<circle ${O} fill="#f7f9fc" cx="7.5" cy="9.6" r="3.6"/>` +
    `<path ${O} fill="#f2a65a" d="M4 9.8l-2.1.8 2.3.7z"/>` +
    eye(6.6, 9.1, 0.9) +
    `<path ${O} fill="#c9d4e3" d="M10 13.6c2.6-2 6.6-2.2 9 .2-1.8 2.6-6 3.4-9-.2z"/>`,
  // A panda: a white face, black ears and eye patches.
  PANDA:
    `<circle ${O} fill="#2b2b33" cx="5.8" cy="6.2" r="3"/><circle ${O} fill="#2b2b33" cx="18.2" cy="6.2" r="3"/>` +
    `<circle ${O} fill="#fff" cx="12" cy="13.2" r="8.4"/>` +
    `<ellipse fill="#2b2b33" cx="8.6" cy="12.2" rx="2.2" ry="2.8" transform="rotate(25 8.6 12.2)"/>` +
    `<ellipse fill="#2b2b33" cx="15.4" cy="12.2" rx="2.2" ry="2.8" transform="rotate(-25 15.4 12.2)"/>` +
    `<circle fill="#fff" cx="8.9" cy="11.8" r=".8"/><circle fill="#fff" cx="15.1" cy="11.8" r=".8"/>` +
    `<ellipse fill="#2b2b33" cx="12" cy="15.6" rx="1.4" ry="1"/>` + thin("M12 16.4v.8") + smile(12, 17.4),
  // A bee: a round striped body, see-through wings, a little sting.
  BEE:
    `<ellipse ${O} fill="#dff4ff" cx="10.6" cy="6.8" rx="2.8" ry="3.8" transform="rotate(-20 10.6 6.8)"/>` +
    `<ellipse ${O} fill="#dff4ff" cx="15.6" cy="6.8" rx="2.8" ry="3.8" transform="rotate(20 15.6 6.8)"/>` +
    thin("M6.4 9.4 4.6 6M8.4 9 8 5.4", 1.1) +
    `<path ${O} fill="#2b2b33" d="M19.8 14.6l2.6-.6-.8 2z"/>` +
    `<ellipse ${O} fill="#ffd23f" cx="12" cy="14.6" rx="8" ry="6"/>` +
    `<path fill="none" stroke="#2b2b33" stroke-width="2" d="M12.6 8.7V20.5M16.4 9.6V19.6"/>` +
    `<ellipse fill="none" ${O} cx="12" cy="14.6" rx="8" ry="6"/>` +
    eye(7, 13.6) + smile(7.2, 16, 1),
  // A swan on the water, facing left: a full white body with its wing up, a slender curved neck, an orange beak.
  SWAN:
    `<path fill="none" stroke="#4cc3ff" stroke-width="1.6" stroke-linecap="round" d="M2 21.4q2.5-1.6 5 0t5 0 5 0 5 0"/>` +
    `<ellipse ${O} fill="#fbfcff" cx="13.4" cy="16.2" rx="8" ry="3.8"/>` +
    limb("M8.4 15.4C9.6 12.4 9.8 9.8 8.6 7.8S6.2 4.8 7.6 4", "#fbfcff", 2) +
    `<path ${O} fill="#eef2f8" d="M9.8 15c2-3.2 6.8-4.2 10.8-2l1.6-1.8c.3 3-.9 5.8-3.4 7-3 1.4-6.8.6-9-3.2z"/>` +
    `<circle ${O} fill="#fbfcff" cx="7.9" cy="4.6" r="1.9"/>` +
    `<path ${O} fill="#ff8c2b" d="M6.2 4.4l-2.8.9 2.6.9z"/>` +
    eye(7.5, 4.2, 0.55),
  // A cat: soft grey-lilac, pointed ears, whiskers.
  CAT:
    `<path ${O} fill="#c7c2d6" d="M4 3.2 10.2 7.6 4.4 11.6z"/><path ${O} fill="#c7c2d6" d="M20 3.2 13.8 7.6l5.8 4z"/>` +
    `<path fill="#ffb3c4" d="M5.3 5.4 8.6 7.7 5.5 9.8z"/><path fill="#ffb3c4" d="M18.7 5.4 15.4 7.7l3.1 2.1z"/>` +
    `<ellipse ${O} fill="#c7c2d6" cx="12" cy="13.6" rx="8.6" ry="7.4"/>` +
    `<path fill="none" stroke="#8a84a3" stroke-width="1.2" stroke-linecap="round" d="M12 6.6v2.4M10 7l.4 2M14 7l-.4 2"/>` +
    `<ellipse fill="${INK}" cx="8.8" cy="12.6" rx=".9" ry="1.3"/><ellipse fill="${INK}" cx="15.2" cy="12.6" rx=".9" ry="1.3"/>` +
    `<path fill="#ff8fab" d="M11 15h2l-1 1.2z"/>` + thin("M12 16.2v.8") + smile(12, 17.4) +
    thin("M2.6 14.6l4.6.4M2.8 17.2l4.4-.8M21.4 14.6l-4.6.4M21.2 17.2l-4.4-.8", 0.9),
  // A wasp: slim, a narrow waist, an orange striped body that ends in a point.
  WASP:
    `<ellipse ${O} fill="#e8f6ff" cx="10.4" cy="7" rx="1.8" ry="4.2" transform="rotate(-25 10.4 7)"/>` +
    `<ellipse ${O} fill="#e8f6ff" cx="13.6" cy="7" rx="1.8" ry="4.2" transform="rotate(20 13.6 7)"/>` +
    thin("M4 10.2 2.6 7.4M5.6 10 5.4 6.8M8 15l-1 3M10 15l.4 3", 1) +
    `<circle ${O} fill="#ffb703" cx="4.8" cy="12.6" r="2.6"/>` +
    `<ellipse ${O} fill="#2b2b33" cx="9" cy="12.8" rx="2.6" ry="2.3"/>` +
    `<path ${O} fill="#ffb703" d="M11.6 13c.8-2.4 3.4-3.6 6.2-2.8 2 .6 3.4 2 4 3.4-1.6.6-2.2 1.6-4 2.2-2.8.9-5.4-.2-6.2-2.8z"/>` +
    `<path fill="none" stroke="#2b2b33" stroke-width="1.5" d="M14.6 10.6c-.6 1.6-.6 3.6 0 5M17.6 10.4c-.5 1.8-.5 3.8 0 5.6"/>` +
    eye(4.2, 12.2, 0.8),
};

/**
 * The picture for a code word as inline SVG: hidden from screen readers
 * (the word beside it says the animal), sized by CSS (.code-animal).
 */
export function codeAnimalSvg(word: CodeWord, extraClass = ""): string {
  return `<svg class="code-animal ${extraClass}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${CODE_ANIMAL_ART[word]}</svg>`;
}
