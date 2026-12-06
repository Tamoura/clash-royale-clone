/**
 * Drawn UI icons (inline SVG) that replace emoji in the interface, so the
 * chrome looks the same on every device. Chunky flat shapes with a dark
 * outline, sized by the surrounding font (1em square).
 */
import { sparksCss } from "./sparksColors";

export type IconName =
  | "crown" | "sword" | "trophy" | "coin" | "home" | "cards"
  | "sound" | "mute" | "chest" | "gift" | "calendar" | "profile" | "events"
  | "shuffle" | "puzzle" | "hammer" | "book" | "tv" | "star" | "shield" | "play"
  | "heart" | "bomb"
  // UI glyphs
  | "elixir" | "check" | "lock" | "back" | "settings" | "share" | "copy"
  | "handshake" | "save" | "bolt" | "wrench" | "upgrade" | "flag" | "music"
  | "sfx" | "wifi" | "close"
  // Game glyphs
  | "crown-filled" | "crown-empty" | "skull" | "wing" | "snow" | "pause" | "info"
  // Profile crests (prefs.crest picks one)
  | `crest-${CrestIndex}`
  // Home and meta screens (home-meta-ux)
  | "target" | "burst" | "arrow" | "wave" | "tower" | "pencil" | "trash" | "gauge"
  | "users" | "sliders" | "clock" | "globe" | "vibrate" | "sparkle" | "palette"
  | "text" | "motion"
  // Battle clarity (replay speed, KING charging)
  | "fast" | "hourglass"
  // Placement: the verdict pip over the finger and the "lane opened" padlock
  | "place-yes" | "place-no" | "place-wait" | "unlock"
  // Card info stat pictures and the deck's pace (slow, medium, fast)
  | "boot" | "bow" | "feet" | "turtle" | "rabbit"
  // Settings: the Left-handed switch (an open left hand) and the Golden Age's Numbers choice (an abacus: counting with no writing)
  | "hand" | "abacus"
  // Champion Studio, How many: one figure, three, five (the picture draws the number)
  | "person" | "people-3" | "people-5"
  // Party modes (a string of little flags) and the Mixed-up deck (three fanned cards)
  | "bunting" | "mixed"
  // Seasonal decorations (S50): a fanoos lantern with a brass ball top
  | "lantern"
  // Settings, Sound (S59): the Music choice (a hand drum) and Calm sound (a soft cloud)
  | "drum" | "cloud";

export type CrestIndex = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11;

const O = 'stroke="#1a1030" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"';

/** The little sun's eight short rays (the "star" icon), each its own stroke. */
const SUN_RAYS = "M12 1.9v2.4M12 19.7v2.4M1.9 12h2.4M19.7 12h2.4M4.9 4.9l1.7 1.7M17.4 17.4l1.7 1.7M4.9 19.1l1.7-1.7M17.4 6.6l1.7-1.7";

/** One little figure: its head at (x, y), `s` its size (1: a "users" figure), `body` its shirt. */
const fig = (x: number, y: number, s: number, body: string): string => {
  const n = (v: number): number => Math.round(v * 100) / 100;
  const w = n(6 * s);
  return (
    `<path ${O} fill="${body}" d="M${n(x - w)} ${n(y + 11.5 * s)}a${w} ${n(5.5 * s)} 0 0 1 ${n(2 * w)} 0z"/>` +
    `<circle ${O} fill="#ffd9a8" cx="${x}" cy="${y}" r="${n(3.3 * s)}"/>`
  );
};

/** Line glyphs: a dark under-stroke with a light stroke on top, so thin shapes keep the outline. */
const line = (d: string, color = "#fff"): string =>
  `<path fill="none" stroke="#1a1030" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" d="${d}"/>` +
  `<path fill="none" stroke="${color}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" d="${d}"/>`;

// Profile crests: four outlines x twelve colours x twelve emblems. A crest
// is kept by its number (prefs.crest, save codes), so an emblem is redrawn
// in place, never moved: the flower and the fish took the place of a star
// and a crescent.
const CREST_SHAPES = [
  "M12 2 20.5 5v6.5c0 5-3.6 8.9-8.5 10.5-4.9-1.6-8.5-5.5-8.5-10.5V5z", // shield
  "M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20z", // roundel
  "M12 2l8.7 5v10L12 22l-8.7-5V7z", // hexagon
  "M4.5 2.5h15v19L12 17.5l-7.5 4z", // banner
];
const CREST_COLORS = [
  "#4f8cff", "#e8413b", "#3ee07a", "#b58aff", "#f2a31b", "#1aa3a0",
  "#ff5a8a", "#2d3b66", "#8a5a30", "#16807e", "#d9912b", "#6a7390",
];
const E = 'stroke="#1a1030" stroke-width="1.2" stroke-linejoin="round" stroke-linecap="round"';
const CREST_EMBLEMS = [
  // A flower: five round petals and a round middle (it was a five-point star: no star is drawn anywhere).
  `<circle ${E} fill="#fff6c9" cx="12.00" cy="8.50" r="2.3"/><circle ${E} fill="#fff6c9" cx="14.95" cy="10.64" r="2.3"/><circle ${E} fill="#fff6c9" cx="13.82" cy="14.11" r="2.3"/><circle ${E} fill="#fff6c9" cx="10.18" cy="14.11" r="2.3"/><circle ${E} fill="#fff6c9" cx="9.05" cy="10.64" r="2.3"/><circle ${E} fill="#ffd23f" cx="12" cy="11.6" r="1.9"/>`, // flower
  `<path ${E} fill="#ffd23f" d="M7 15 7.8 8.5l2.6 2.4L12 7.5l1.6 3.4 2.6-2.4L17 15z"/>`, // crown
  // A sword on a slant, its blade tapering to a point, a short guard and a round pommel (it stood
  // upright on a straight cross-guard, which drew a cross: no cross is drawn anywhere).
  `<path ${E} fill="#dfe7f2" d="M11 14.6 16.9 8.7 17.4 6.6 15.3 7.1 9.4 13z"/><path ${E} fill="#b87a2e" d="M10 15 8.4 16.6 7.4 15.6 9 14z"/><path ${E} fill="#ffd23f" d="M12.3 15.4 11.4 16.3 7.7 12.6 8.6 11.7z"/><circle ${E} fill="#ffd23f" cx="7.2" cy="16.8" r="1.1"/>`, // sword
  // A fish swimming (it was a crescent: no crescent is drawn anywhere).
  `<path ${E} fill="#ffb03a" d="M14.4 11.6 18 8.6v6z"/><ellipse ${E} fill="#ffb03a" cx="11" cy="11.6" rx="4.4" ry="2.9"/><circle fill="#1a1030" cx="9.1" cy="10.9" r="0.7"/>`, // fish
  `<path ${E} fill="#ffb03a" d="M12 5c1 3 4 4.5 4 8a4 4 0 0 1-8 0c0-2 1-3 2-4 0 1.5.6 2.3 1.4 2.6C11 10 11 7.5 12 5z"/>`, // flame
  `<path ${E} fill="#b8ffd2" d="M7 16C7 10 11 6.5 17 6.5c0 6-3.5 9.5-10 9.5z"/>`, // leaf
  `<path ${E} fill="#ffd23f" d="M13 5 8.5 12.5h3L10.5 18l5-7.5h-3z"/>`, // bolt
  `<path ${E} fill="#ffc2d6" d="M12 17 7.4 12.5A2.8 2.8 0 0 1 12 9.2a2.8 2.8 0 0 1 4.6 3.3z"/>`, // heart
  `<path ${E} fill="#f6e7c8" d="M8 18V9h1.6v1.6h1.6V9h1.6v1.6h1.6V9H16v9z"/>`, // tower
  `<path ${E} fill="#b8ffd2" d="M9 7.5h6l2.5 3.5L12 17l-5.5-6z"/>`, // gem
  `<circle ${E} fill="#ffd23f" cx="12" cy="11.5" r="2.8"/><circle fill="none" stroke="#ffd23f" stroke-width="1.6" stroke-dasharray="1.6 1.9" cx="12" cy="11.5" r="5"/>`, // sun
  `<path ${E} fill="#ff8fd0" d="M12 6c-1.7 2.6-3.6 4.6-3.6 6.9a3.6 3.6 0 0 0 7.2 0C15.6 10.6 13.7 8.6 12 6z"/>`, // drop
];
const crest = (i: CrestIndex): string =>
  `<path ${O} fill="${CREST_COLORS[i]}" d="${CREST_SHAPES[i % CREST_SHAPES.length]}"/>${CREST_EMBLEMS[i]}`;

const PATHS: Record<IconName, string> = {
  crown: `<path ${O} fill="#ffd23f" d="M3 17 4.5 7l4.5 4 3-6 3 6 4.5-4L21 17z"/><rect ${O} fill="#f2a31b" x="3" y="17" width="18" height="3.4" rx="1"/><circle fill="#e8413b" cx="12" cy="18.7" r="1.1"/>`,
  sword: `<path ${O} fill="#dfe7f2" d="M14.5 3H21v6.5L10.5 20 4 13.5z"/><path ${O} fill="#b87a2e" d="m3 15 6 6-2 1.5L1.5 17z"/><path ${O} fill="#ffd23f" d="m6.5 11 6.5 6.5-1.8 1.8L4.7 12.8z"/>`,
  trophy: `<path ${O} fill="#ffd23f" d="M7 3h10v5a5 5 0 0 1-10 0z"/><path ${O} fill="none" d="M7 5H4v2a3 3 0 0 0 3 3M17 5h3v2a3 3 0 0 1-3 3"/><path ${O} fill="#f2a31b" d="M10 13h4v3h-4zM7.5 17h9v4h-9z"/>`,
  coin: `<circle ${O} fill="#ffd23f" cx="12" cy="12" r="9"/><circle fill="none" stroke="#f2a31b" stroke-width="1.6" cx="12" cy="12" r="6"/><path fill="#fff6c9" d="M9 7.5a6 6 0 0 1 4-1.3l-.4 1.8A4 4 0 0 0 10 9z"/>`,
  home: `<path ${O} fill="#e8413b" d="M2.5 11.5 12 3l9.5 8.5z"/><path ${O} fill="#f6e7c8" d="M5 11h14v10H5z"/><path ${O} fill="#8a5a30" d="M10 14h4v7h-4z"/>`,
  cards: `<rect ${O} fill="#4f8cff" x="3" y="5" width="11" height="15" rx="2" transform="rotate(-10 8.5 12.5)"/><rect ${O} fill="#ffd23f" x="10" y="4" width="11" height="15" rx="2" transform="rotate(8 15.5 11.5)"/>`,
  sound: `<path ${O} fill="#dfe7f2" d="M3 9h4l5-4v14l-5-4H3z"/><path ${O} fill="none" d="M15.5 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12"/>`,
  mute: `<path ${O} fill="#dfe7f2" d="M3 9h4l5-4v14l-5-4H3z"/><path ${O} fill="none" stroke="#e8413b" d="m15.5 9 5 6m0-6-5 6"/>`,
  chest: `<path ${O} fill="#b87a2e" d="M3 11h18v9H3z"/><path ${O} fill="#d99a42" d="M3 11a9 6 0 0 1 18 0z"/><path ${O} fill="#ffd23f" d="M10 10h4v5h-4zM3 11h18v1.8H3z"/>`,
  // A gift: a wrapped box with a ribbon and a bow (our own reward look, never a chest).
  gift: `<path ${O} fill="#4f8cff" d="M4.5 11h15v10h-15z"/><path ${O} fill="#7fb0ff" d="M3 8h18v3.5H3z"/><path ${O} fill="#ffd23f" d="M10.6 8h2.8v13h-2.8z"/><path ${O} fill="#ffd23f" d="M12 8C10 4.2 6 3.8 6 6.1S9.6 8 12 8zM12 8c2-3.8 6-4.2 6-1.9S14.4 8 12 8z"/>`,
  calendar: `<rect ${O} fill="#f6f1e6" x="3" y="5" width="18" height="16" rx="2"/><path ${O} fill="#e8413b" d="M3 5h18v4.5H3z"/><path ${O} fill="none" d="M8 3v4M16 3v4"/><path fill="#1a1030" d="M7 12h3v3H7zM11 12h3v3h-3zM15 12h3v3h-3zM7 16h3v3H7z"/>`,
  profile: `<circle ${O} fill="#ffd9a8" cx="12" cy="8.5" r="4.5"/><path ${O} fill="#4f8cff" d="M3.5 21a8.5 7 0 0 1 17 0z"/>`,
  // A festival pennant on its pole (it was a five-point star: the game draws no stars).
  events: `${line("M5.5 3v18", "#dfe7f2")}<path ${O} fill="#b58aff" d="M6.5 4h13l-3.5 4.5 3.5 4.5h-13z"/>`,
  // Mixed-up cards (Crazy mode) and a new nickname: two crossing arrows.
  // There is no dice picture anywhere: dice look like gambling.
  shuffle: line("M3.5 7h3.5c4.5 0 6.5 10 11 10h2.5M3.5 17h3.5c4.5 0 6.5-10 11-10h2.5M18 4l3 3-3 3M18 14l3 3-3 3", "#7fd8ff"),
  puzzle: `<path ${O} fill="#3ee07a" d="M4 8h4a2.5 2.5 0 1 1 5 0h4v4a2.5 2.5 0 1 1 0 5v4H4z"/>`,
  hammer: `<path ${O} fill="#b87a2e" d="m11 10 2.2 2.2L5 20.4 2.8 18.2z"/><path ${O} fill="#9aa7b8" d="m10 4 5-1.5 6.5 6.5L20 14l-3-1-2 2-5-5 2-2z"/>`,
  book: `<path ${O} fill="#4f8cff" d="M4 4h9a3 3 0 0 1 3 3v14a3 3 0 0 0-3-3H4z"/><path ${O} fill="#e8413b" d="M20 4h-4v17a3 3 0 0 1 3-3h1z"/>`,
  tv: `<rect ${O} fill="#2d3b66" x="2.5" y="6" width="19" height="13" rx="2.5"/><path ${O} fill="none" d="m8 2 4 4 4-4"/><path fill="#ffd23f" d="m10 9.5 5 3-5 3z"/>`,
  // The id stays "star" (puzzle difficulty, the Trail's ready rewards,
  // Profile, a new card in a gift): it is drawn as a little sun, a round
  // disc with short separate rays. The game draws no stars (the owner's rule).
  star: `<path fill="none" stroke="#1a1030" stroke-width="3.8" stroke-linecap="round" d="${SUN_RAYS}"/><path fill="none" stroke="#ffb03a" stroke-width="1.9" stroke-linecap="round" d="${SUN_RAYS}"/><circle ${O} fill="#ffd23f" cx="12" cy="12" r="5.3"/><path fill="#fff6c9" d="M9.3 10.4a3.3 3.3 0 0 1 2.5-1.8l-.1 1.3a2.1 2.1 0 0 0-1.4 1z"/>`,
  shield: `<path ${O} fill="#4f8cff" d="M12 2 20 5v6c0 5-3.5 9-8 11-4.5-2-8-6-8-11V5z"/><path fill="#ffd23f" d="M12 6v12c-3-1.7-5-4.4-5-7.5V8z"/>`,
  heart: `<path ${O} fill="#ff5a8a" d="M12 20.5 3.8 12.6A5 5 0 0 1 12 6.4a5 5 0 0 1 8.2 6.2z"/><path fill="#ffc2d6" d="M7 8.5a2.5 2.5 0 0 1 3 .2l-1 1.4a1 1 0 0 0-1.4 0z"/>`,
  bomb: `<circle ${O} fill="#2d3348" cx="11" cy="14" r="7"/><path ${O} fill="#9aa7b8" d="m14.5 6.5 3 3 1.8-1.8-3-3z"/><path ${O} fill="none" stroke="#b87a2e" d="M18.4 5.6c1-1.6 2.6-1.8 3.3-.6"/><circle fill="#ffd23f" cx="21.6" cy="4.6" r="1.3"/><circle fill="#6a7390" cx="8.5" cy="11.5" r="1.6"/>`,
  play: `<circle ${O} fill="#3ee07a" cx="12" cy="12" r="9.5"/><path fill="#fff" stroke="#1a1030" stroke-width="1.4" stroke-linejoin="round" d="m10 7.5 6.5 4.5-6.5 4.5z"/>`,
  // ---- UI glyphs ----
  // Sparks (the battle resource; the id stays "elixir"): a little flame of
  // mint light, pointed at the top and round below, with a paler heart and a
  // round glint (it was a four-ray spark: the game draws no star or
  // sparkle). In the game's own Sparks mint (sparksColors.ts).
  elixir: `<path ${O} fill="${sparksCss("mid")}" d="M12 1.8c1.4 3.6 7.2 7.4 7.2 12.6a7.2 7.2 0 0 1-14.4 0C4.8 9.2 10.6 5.4 12 1.8z"/><path fill="${sparksCss("light")}" d="M12 9.2c.9 2.3 4 4.2 4 6.9a4 4 0 0 1-8 0c0-2.7 3.1-4.6 4-6.9z"/><circle fill="${sparksCss("rim")}" cx="9.4" cy="15.4" r="1.4"/>`,
  check: line("m4.5 12.5 5 5 10-11", "#3ee07a"),
  lock: `${line("M8 10.5V7.5a4 4 0 0 1 8 0v3", "#9aa7b8")}<rect ${O} fill="#ffd23f" x="5" y="10" width="14" height="11" rx="2"/><path fill="#1a1030" d="M12 13.2a1.7 1.7 0 0 0-.9 3.1V18h1.8v-1.7a1.7 1.7 0 0 0-.9-3.1z"/>`,
  back: line("M19 12H6m5-6-6 6 6 6"),
  // Every sheet's big X (components.ts sheet): a bold cross, not a letter.
  close: line("M6.5 6.5l11 11M17.5 6.5l-11 11"),
  settings: `<path ${O} fill="#9aa7b8" d="M19.4 10.1 22.1 10.3 22.1 13.7 19.4 13.9 18.5 15.9 20.3 17.9 17.9 20.3 15.9 18.5 13.9 19.4 13.7 22.1 10.3 22.1 10.1 19.4 8.1 18.5 6.1 20.3 3.7 17.9 5.5 15.9 4.6 13.9 1.9 13.7 1.9 10.3 4.6 10.1 5.5 8.1 3.7 6.1 6.1 3.7 8.1 5.5 10.1 4.6 10.3 1.9 13.7 1.9 13.9 4.6 15.9 5.5 17.9 3.7 20.3 6.1 18.5 8.1z"/><circle ${O} fill="#2d3b66" cx="12" cy="12" r="3.4"/>`,
  share: `${line("m7 12 10-5.5M7 12l10 5.5", "#dfe7f2")}<circle ${O} fill="#4f8cff" cx="6" cy="12" r="3"/><circle ${O} fill="#3ee07a" cx="18" cy="6" r="3"/><circle ${O} fill="#ffd23f" cx="18" cy="18" r="3"/>`,
  copy: `<rect ${O} fill="#9aa7b8" x="3.5" y="3" width="12" height="14" rx="2"/><rect ${O} fill="#dfe7f2" x="8.5" y="7" width="12" height="14" rx="2"/>`,
  handshake: `<path ${O} fill="#4f8cff" d="M1.5 9.5 6 7l3 7-4.5 2.5z"/><path ${O} fill="#e8413b" d="M22.5 9.5 18 7l-3 7 4.5 2.5z"/><path ${O} fill="#ffd9a8" d="M7 9.5c2-1.5 4-2 5.5-1.5L17 9.5l-1.8 5.6c-.9 1.8-3 2.4-4.7 1.4L7.8 15z"/><path fill="none" stroke="#1a1030" stroke-width="1.3" stroke-linecap="round" d="m10.5 12.2 2 1.6M12 10.8l2.2 1.7"/>`,
  save: `<path ${O} fill="#4f8cff" d="M4 3h13l3 3v15H4z"/><path ${O} fill="#dfe7f2" d="M7.5 3h8v5.5h-8z"/><path ${O} fill="#f6f1e6" d="M7 13h10v8H7z"/>`,
  bolt: `<path ${O} fill="#ffd23f" d="M13.5 2 4.5 13.5h6L9.5 22l9-12h-6z"/>`,
  wrench: `<path ${O} fill="#9aa7b8" d="M14.5 3.2a5 5 0 0 0-5.3 6.6L3 16a2.1 2.1 0 0 0 3 3l6.2-6.2a5 5 0 0 0 6.6-5.3l-3 3-2.8-.8-.8-2.8z"/>`,
  upgrade: `<path ${O} fill="#3ee07a" d="M12 2.5 20.5 11h-5v9.5h-7V11h-5z"/><path fill="#b8ffd2" d="M12 5.2 7.6 9.6h2.2z"/>`,
  flag: `<rect ${O} fill="#9aa7b8" x="4" y="2.5" width="2.4" height="19" rx="1"/><path ${O} fill="#e8413b" d="M6.4 4H19l-3 4 3 4H6.4z"/>`,
  music: `<rect ${O} fill="#b58aff" x="9" y="6.5" width="2.2" height="12" rx=".6"/><rect ${O} fill="#b58aff" x="17.3" y="4" width="2.2" height="12" rx=".6"/><path ${O} fill="#b58aff" d="M9 6.5 19.5 3.5v3.2L9 9.6z"/><ellipse ${O} fill="#b58aff" cx="7.8" cy="18.4" rx="3" ry="2.3"/><ellipse ${O} fill="#b58aff" cx="16.1" cy="16" rx="3" ry="2.3"/>`,
  // Sound effects: the speaker and three round pops beside it, small to big (it was a four-point sparkle).
  sfx: `<path ${O} fill="#dfe7f2" d="M3 9h4l5-4v14l-5-4H3z"/><circle ${O} fill="#ffd23f" cx="15.4" cy="15.6" r="1.4"/><circle ${O} fill="#ffd23f" cx="18.4" cy="11.4" r="1.8"/><circle ${O} fill="#ffd23f" cx="20" cy="5.8" r="2.3"/>`,
  wifi: `${line("M3 9.5a13 13 0 0 1 18 0M6.2 13a8.5 8.5 0 0 1 11.6 0M9.4 16.4a4 4 0 0 1 5.2 0", "#3ee07a")}<circle ${O} fill="#3ee07a" cx="12" cy="19.5" r="1.6"/>`,
  // ---- Game glyphs ----
  "crown-filled": `<path ${O} fill="#ffd23f" d="M3 18 4 7.5l4.8 4.2L12 5l3.2 6.7L20 7.5 21 18z"/><path fill="#fff6c9" d="M5 9.5 5.6 14l1.4-.6z"/><circle ${O} fill="#4f8cff" cx="12" cy="14.6" r="1.6"/>`,
  "crown-empty": `<path stroke="#6a7390" stroke-width="1.6" stroke-linejoin="round" fill="#2d3348" d="M3 18 4 7.5l4.8 4.2L12 5l3.2 6.7L20 7.5 21 18z"/>`,
  skull: `<path ${O} fill="#f6f1e6" d="M12 2.5a8 8 0 0 0-8 8c0 2.6 1.2 4.5 3 5.6V20.5h10v-4.4c1.8-1.1 3-3 3-5.6a8 8 0 0 0-8-8z"/><circle fill="#1a1030" cx="8.8" cy="11" r="2"/><circle fill="#1a1030" cx="15.2" cy="11" r="2"/><path fill="#1a1030" d="M12 13.4 13.2 16h-2.4z"/><path stroke="#1a1030" stroke-width="1.3" d="M10 17.5v3M14 17.5v3"/>`,
  wing: `<path ${O} fill="#dfe7f2" d="M3 6c4 0 9 1.5 12 4.5 2 2 3.5 4.5 6 6.5-3.5 1.5-8 1-11-1C7 14 4.5 10.5 3 6z"/><path fill="none" stroke="#9aa7b8" stroke-width="1.3" stroke-linecap="round" d="M7 9.5c2.5.8 4.5 2 6 3.5M8.5 13c2 .6 3.8 1.5 5 2.6"/>`,
  snow: line("M12 2.5v19M3.8 7.2l16.4 9.6M3.8 16.8l16.4-9.6M9.5 4.5 12 7l2.5-2.5M9.5 19.5 12 17l2.5 2.5", "#8fd8ff"),
  pause: `<circle ${O} fill="#4f8cff" cx="12" cy="12" r="9.5"/><rect fill="#fff" stroke="#1a1030" stroke-width="1.4" x="8" y="7.5" width="2.8" height="9" rx="1"/><rect fill="#fff" stroke="#1a1030" stroke-width="1.4" x="13.2" y="7.5" width="2.8" height="9" rx="1"/>`,
  info: `<circle ${O} fill="#4f8cff" cx="12" cy="12" r="9.5"/><circle fill="#fff" stroke="#1a1030" stroke-width="1" cx="12" cy="7.4" r="1.7"/><rect fill="#fff" stroke="#1a1030" stroke-width="1" x="10.7" y="10.2" width="2.6" height="7.6" rx="1.2"/>`,
  // ---- Profile crests ----
  "crest-0": crest(0),
  "crest-1": crest(1),
  "crest-2": crest(2),
  "crest-3": crest(3),
  "crest-4": crest(4),
  "crest-5": crest(5),
  "crest-6": crest(6),
  "crest-7": crest(7),
  "crest-8": crest(8),
  "crest-9": crest(9),
  "crest-10": crest(10),
  "crest-11": crest(11),
  // ---- Home and meta screens (home-meta-ux) ----
  target: `<circle ${O} fill="#e8413b" cx="12" cy="12" r="9.5"/><circle ${O} fill="#fff" cx="12" cy="12" r="6"/><circle ${O} fill="#e8413b" cx="12" cy="12" r="2.4"/>`,
  // A puff of a blast: round clouds and a bright middle (it was an
  // eight-point burst, which reads as a star).
  burst: `<circle ${O} fill="#ffb03a" cx="8" cy="10.5" r="4.6"/><circle ${O} fill="#ffb03a" cx="15.8" cy="9.6" r="4.4"/><circle ${O} fill="#ffb03a" cx="12.2" cy="15.6" r="5"/><circle fill="#ffb03a" cx="12" cy="12" r="4.4"/><circle fill="#ffe07a" cx="12" cy="12.4" r="3"/><circle ${O} fill="#ffe07a" cx="4" cy="4.5" r="1.3"/><circle ${O} fill="#ffe07a" cx="20" cy="19.5" r="1.2"/>`,
  arrow: `${line("M4.5 19.5 17 7", "#d99a42")}<path ${O} fill="#dfe7f2" d="M21 3l-8.2 1.8 6.4 6.4z"/>${line("M4.5 19.5 3.6 15.8M4.5 19.5l3.7.9", "#e8413b")}`,
  wave: line("M2.5 9c2.4-2.4 4.4-2.4 6.6 0s4.2 2.4 6.4 0 4.2-2.4 6 0M2.5 15.5c2.4-2.4 4.4-2.4 6.6 0s4.2 2.4 6.4 0 4.2-2.4 6 0", "#4fc3ff"),
  tower: `<path ${O} fill="#f6e7c8" d="M5 21.5V6.5h3v2.2h2.4V6.5h3.2v2.2H16V6.5h3v15z"/><path ${O} fill="#8a5a30" d="M10 21.5v-4.2a2 2 0 0 1 4 0v4.2z"/><path fill="#1a1030" d="M11 11.5h2v2.6h-2z"/>`,
  pencil: `<path ${O} fill="#ffd23f" d="M15.2 4.8 19.2 8.8 8.5 19.5 3.5 20.5l1-5z"/><path ${O} fill="#ff8fb0" d="M15.2 4.8l1.9-1.9a1.4 1.4 0 0 1 2 0l2 2a1.4 1.4 0 0 1 0 2l-1.9 1.9z"/><path fill="#1a1030" d="M3.5 20.5l.5-2.6 2.1 2.1z"/>`,
  trash: `<path ${O} fill="#9aa7b8" d="M5.8 7.5h12.4l-1.1 13.5H6.9z"/><path ${O} fill="#dfe7f2" d="M3.8 5h16.4v2.6H3.8zM9.4 2.6h5.2V5H9.4z"/><path fill="none" stroke="#1a1030" stroke-width="1.4" stroke-linecap="round" d="M10 10.5v7.5M14 10.5v7.5"/>`,
  gauge: `<path ${O} fill="#2d3b66" d="M2.5 17.5a9.5 9.5 0 0 1 19 0z"/><path fill="#3ee07a" d="M4.6 16.5a7.4 7.4 0 0 1 2.9-5.9l1.3 1.6a5.4 5.4 0 0 0-2.2 4.3z"/><path fill="#ffd23f" d="M8.7 9.8a7.4 7.4 0 0 1 6.6 0l-.9 1.8a5.4 5.4 0 0 0-4.8 0z"/><path fill="#e8413b" d="M16.5 10.6a7.4 7.4 0 0 1 2.9 5.9h-2a5.4 5.4 0 0 0-2.2-4.3z"/>${line("M12 16.5l3.6-4.6")}`,
  users: `<circle ${O} fill="#ffd9a8" cx="8.5" cy="8" r="3.3"/><path ${O} fill="#e8413b" d="M2.5 19.5a6 5.5 0 0 1 12 0z"/><circle ${O} fill="#ffd9a8" cx="16" cy="9.3" r="3"/><path ${O} fill="#4f8cff" d="M10.8 20.5a5.6 5 0 0 1 11.2 0z"/>`,
  sliders: `${line("M4 7h16M4 17h16", "#9aa7b8")}<circle ${O} fill="#ffd23f" cx="9" cy="7" r="2.8"/><circle ${O} fill="#4f8cff" cx="15" cy="17" r="2.8"/>`,
  clock: `<circle ${O} fill="#f6f1e6" cx="12" cy="12" r="9.5"/><path fill="none" stroke="#1a1030" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" d="M12 6.5V12l3.6 2.4"/>`,
  globe: `<circle ${O} fill="#4f8cff" cx="12" cy="12" r="9.5"/><path fill="#3ee07a" d="M6.5 5.2c1.6 1.2 1.9 2.6.9 3.6s-2.8.6-3.4 2.4c-.4 1.3.9 2.6 2.4 3.4 1 .6.8 2.4.4 3.6A9.5 9.5 0 0 1 6.5 5.2zM14.5 3c-.7 1.6.3 2.8 1.9 3.3s2.6 1.9 2 3.4c-.5 1.2-2 1.3-2.4 2.6-.4 1.4.8 2.8 2.3 3.2l1.3.3A9.5 9.5 0 0 0 14.5 3z"/><circle fill="none" stroke="#1a1030" stroke-width="1.6" cx="12" cy="12" r="9.5"/>`,
  vibrate: `<rect ${O} fill="#2d3b66" x="7.5" y="2.8" width="9" height="18.4" rx="2.2"/><rect fill="#8fd8ff" x="9.1" y="5.2" width="5.8" height="11.6" rx=".8"/>${line("M3.6 8.5v7M20.4 8.5v7", "#ffd23f")}`,
  // "Something new", Surprise and the like (the id stays "sparkle"): a party
  // popper going off, its cone striped, round confetti and a curly streamer
  // (it was two four-point sparkles: the game draws no star or sparkle).
  sparkle: `<path fill="none" stroke="#1a1030" stroke-width="3.2" stroke-linecap="round" d="M12.4 9.6c-.6-2.6 2.6-3 1.6-5.6"/><path fill="none" stroke="#b58aff" stroke-width="1.6" stroke-linecap="round" d="M12.4 9.6c-.6-2.6 2.6-3 1.6-5.6"/><path ${O} fill="#ffd23f" d="M2.8 21.2 8.2 8.4l7.4 7.4z"/><path fill="#e8413b" d="M5 16.1l1.6-3.8 5.1 5.1-3.8 1.6z"/><path fill="none" ${O} d="M2.8 21.2 8.2 8.4l7.4 7.4z"/><circle ${O} fill="#4f8cff" cx="17" cy="6.6" r="1.6"/><circle ${O} fill="#3ee07a" cx="20.4" cy="11.8" r="1.4"/><circle ${O} fill="#ff5a8a" cx="19.6" cy="2.9" r="1.1"/><circle ${O} fill="#ffd23f" cx="16.6" cy="16.4" r="1.2"/>`,
  palette: `<path ${O} fill="#f6e7c8" d="M12 3a9 9 0 0 0 0 18c1.6 0 2.1-1.1 1.5-2.3-.6-1.3.3-2.4 1.6-2.4H17a4 4 0 0 0 4-4C21 6.9 17 3 12 3z"/><circle fill="#e8413b" cx="7.4" cy="11.4" r="1.7"/><circle fill="#4f8cff" cx="9.6" cy="7.2" r="1.7"/><circle fill="#3ee07a" cx="14.4" cy="6.8" r="1.7"/><circle fill="#ffd23f" cx="17.4" cy="10.6" r="1.7"/>`,
  // Text size: a letter and a small arrow up beside it (it had a plus sign, which draws a cross).
  text: `<path ${O} fill="#dfe7f2" d="M2.5 19.5 7.6 4.5h3l5.1 15h-3.2l-1.1-3.4H6.8l-1.1 3.4zm5.2-6.2h3.3L9.1 7.6z"/><path ${O} fill="#ffd23f" d="M18.5 7.5l4 4.6h-2.4v5.4h-3.2v-5.4h-2.4z"/>`,
  motion: `${line("M2.5 8h5.5M1.8 12h6.5M2.5 16h5.5", "#8fd8ff")}<circle ${O} fill="#ffd23f" cx="15.5" cy="12" r="6.2"/><path fill="#fff6c9" d="M12.6 10a3.4 3.4 0 0 1 2.6-1.9l.3 1.4a2 2 0 0 0-1.5 1.1z"/>`,
  // ---- Battle clarity ----
  fast: `<path ${O} fill="#ffd23f" d="M2.5 5.5 11.5 12l-9 6.5z"/><path ${O} fill="#ffd23f" d="M12 5.5 21 12l-9 6.5z"/>`,
  hourglass: `<path ${O} fill="#f6e7c8" d="M6 3h12v2.2c0 3-2.4 4.9-4.6 6.8 2.2 1.9 4.6 3.8 4.6 6.8V21H6v-2.2c0-3 2.4-4.9 4.6-6.8C8.4 10.1 6 8.2 6 5.2z"/><path fill="#ffd23f" d="M8.4 19.4c.4-1.8 2-3 3.6-4.2 1.6 1.2 3.2 2.4 3.6 4.2zM9.2 6.4h5.6c-.6 1.2-1.6 2.1-2.8 3-1.2-.9-2.2-1.8-2.8-3z"/><path fill="none" stroke="#1a1030" stroke-width="1.6" stroke-linecap="round" d="M4.5 3h15M4.5 21h15"/>`,
  // ---- Placement (shapes carry the meaning; colour is only a second cue) ----
  // Yes: a white tick on the player's blue (--pip-yes follows the colour-blind palette).
  "place-yes": `<circle cx="12" cy="12" r="10.5" style="fill:var(--pip-yes,#2463d6)" stroke="#1f1a2e" stroke-width="2"/><path fill="none" stroke="#fff" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" d="m6.8 12.4 3.4 3.4 7-7.6"/>`,
  // No: a no-entry sign (white disc, red ring and slash, ink outer ring).
  "place-no": `<circle cx="12" cy="12" r="10.8" fill="#fff" stroke="#1f1a2e" stroke-width="1.6"/><circle cx="12" cy="12" r="7.6" fill="none" stroke="#d81f2a" stroke-width="3"/><path stroke="#d81f2a" stroke-width="3" d="M6.6 6.6 17.4 17.4"/>`,
  // Wait (the spot is fine, the Sparks are not there yet): a white hourglass on deep Sparks mint.
  "place-wait": `<circle cx="12" cy="12" r="10.5" fill="${sparksCss("deep")}" stroke="#1f1a2e" stroke-width="2"/><path fill="none" stroke="#fff" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" d="M8 6.2h8M8 17.8h8M9 6.2c0 3 3 4 3 5.8s-3 2.8-3 5.8M15 6.2c0 3-3 4-3 5.8s3 2.8 3 5.8"/><path fill="#fff" d="M9.8 17.3c.5-1.4 1.3-2 2.2-2.6.9.6 1.7 1.2 2.2 2.6z"/>`,
  // The lock with its shackle lifted and swung open: a lane opened.
  unlock: `${line("M14 10V6a4 4 0 0 1 8 0v2", "#9aa7b8")}<rect ${O} fill="#ffd23f" x="2.5" y="10" width="14" height="11" rx="2"/><path fill="#1a1030" d="M9.5 13.2a1.7 1.7 0 0 0-.9 3.1V18h1.8v-1.7a1.7 1.7 0 0 0-.9-3.1z"/>`,
  // ---- Card info stats and deck pace ----
  // Speed: a walking boot.
  boot: `<path ${O} fill="#b87a2e" d="M7 3h6v9.5l6.2 2.3c1.3.5 2.3 1.6 2.3 3V20H3.5v-3.2L7 15z"/><path ${O} fill="#8a5a30" d="M3.5 18h18v2.5h-18z"/><path fill="none" stroke="#1a1030" stroke-width="1.3" stroke-linecap="round" d="M13 9h-2.5M13 11.5h-2.5"/>`,
  // Range: a drawn bow with its arrow.
  bow: `${line("M6 3.5c6.5 1.5 10 5 11.5 11.5", "#b87a2e")}${line("M6 3.5 17.5 15", "#dfe7f2")}${line("M3.5 20.5 15.5 8.5", "#d99a42")}<path ${O} fill="#dfe7f2" d="M19.5 4.5l-5.8 1.6 4.2 4.2z"/>`,
  // Ground targets: two footprints.
  feet: `<ellipse ${O} fill="#ffd9a8" cx="8" cy="15" rx="3" ry="4.6"/><ellipse ${O} fill="#ffd9a8" cx="16" cy="9.5" rx="3" ry="4.6"/><g fill="#ffd9a8" stroke="#1a1030" stroke-width="1"><circle cx="6.4" cy="9" r="1.1"/><circle cx="9.2" cy="8.8" r="1.1"/><circle cx="14.4" cy="3.6" r="1.1"/><circle cx="17.2" cy="3.4" r="1.1"/></g>`,
  // A slow deck: a turtle.
  turtle: `<ellipse ${O} fill="#8fd18f" cx="20" cy="15" rx="2.6" ry="2.2"/><path ${O} fill="#8fd18f" d="M5 17.5v3h3v-3zM14 17.5v3h3v-3z"/><path ${O} fill="#3ea35b" d="M2.5 17.5a8.5 8 0 0 1 17 0z"/><path fill="none" stroke="#1a1030" stroke-width="1.2" d="M7 17.5l2-4.5h4l2 4.5M9 13l2-3.5 2 3.5"/><circle fill="#1a1030" cx="20.6" cy="14.4" r=".7"/>`,
  // Left-handed (Settings): an open left hand, its thumb on the right as you look at it.
  hand: `<path ${O} fill="#ffd9a8" d="M6 12.5V6.2a1.5 1.5 0 0 1 3 0v4.3V4.4a1.5 1.5 0 0 1 3 0v6.1V5.2a1.5 1.5 0 0 1 3 0v6.6l1.9-2.4a1.6 1.6 0 0 1 2.5 2l-3.6 5.4A6.5 6.5 0 0 1 10.6 21H10a4 4 0 0 1-4-4z"/>`,
  // The Numbers choice: a little abacus, three rods of beads in a wooden frame.
  abacus: `<rect ${O} fill="#c98a4b" x="2.5" y="3.5" width="19" height="17" rx="2"/><rect fill="#fff4dc" x="5" y="6" width="14" height="12" rx="1"/><path fill="none" stroke="#1a1030" stroke-width="1.2" d="M5 9h14M5 12h14M5 15h14"/><circle ${O} fill="#ff6b6b" cx="7.5" cy="9" r="1.6"/><circle ${O} fill="#ff6b6b" cx="10.5" cy="9" r="1.6"/><circle ${O} fill="#ffd23f" cx="7.5" cy="12" r="1.6"/><circle ${O} fill="#ffd23f" cx="15.5" cy="12" r="1.6"/><circle ${O} fill="#4cc3ff" cx="10.5" cy="15" r="1.6"/><circle ${O} fill="#4cc3ff" cx="13.5" cy="15" r="1.6"/><circle ${O} fill="#4cc3ff" cx="16.5" cy="15" r="1.6"/>`,
  // Champion Studio, How many: the number of figures is the number (1, 3, 5).
  person: fig(12, 7.4, 1.15, "#e8413b"),
  "people-3": fig(6.4, 6.8, 0.8, "#4f8cff") + fig(17.6, 6.8, 0.8, "#3ea35b") + fig(12, 10.4, 0.95, "#e8413b"),
  "people-5":
    fig(8, 4.8, 0.62, "#4f8cff") + fig(16, 4.8, 0.62, "#3ea35b") +
    fig(5, 11.6, 0.66, "#ffd23f") + fig(19, 11.6, 0.66, "#b77be8") + fig(12, 12, 0.72, "#e8413b"),
  // Party modes: a string of three little flags, no writing on them.
  bunting: `<path fill="none" stroke="#1a1030" stroke-width="2.6" stroke-linecap="round" d="M1.5 4.6c6.8 3.4 14.2 3.4 21 0"/><path fill="none" stroke="#f6ecd6" stroke-width="1.1" stroke-linecap="round" d="M1.5 4.6c6.8 3.4 14.2 3.4 21 0"/><path ${O} fill="#e8413b" d="M2.6 5.5 9 7.3 5.4 16z"/><path ${O} fill="#ffd23f" d="M9.3 7.5h5.4L12 18z"/><path ${O} fill="#3ee07a" d="M15 7.3l6.4-1.8-2.8 10.5z"/>`,
  // Seasonal decorations (S50): a lantern, its brass ball top, cap, glowing
  // body in a gold frame and its base. No crescent, no star.
  lantern: `<circle ${O} fill="#f2c14e" cx="12" cy="3.2" r="1.5"/><path ${O} fill="#f2c14e" d="M7.8 8.6 12 4.8l4.2 3.8z"/><rect ${O} fill="#ffcf7a" x="7.4" y="8.6" width="9.2" height="10" rx="3"/><path fill="none" stroke="#b8862a" stroke-width="1.2" d="M10.2 8.8v9.6M13.8 8.8v9.6"/><rect ${O} fill="#f2c14e" x="8.4" y="18.4" width="7.2" height="2.4" rx="1"/>`,
  // The Music choice (S59): a hand drum, its skin on top and its lacing round the side.
  drum: `<path ${O} fill="#c98a4b" d="M4 9.2v6.6c0 2.3 3.6 4.2 8 4.2s8-1.9 8-4.2V9.2"/><ellipse ${O} fill="#f6ecd6" cx="12" cy="9.2" rx="8" ry="3.6"/><path fill="none" stroke="#1a1030" stroke-width="1.1" stroke-linecap="round" d="M6.2 13.4l1.8 5M10.2 14.2l-1.6 5.4M13.8 14.2l1.6 5.4M17.8 13.4l-1.8 5"/>`,
  // Calm sound (S59): a soft cloud.
  cloud: `<path ${O} fill="#dfe7f2" d="M6.6 18.6h10.8c2.3 0 4.1-1.8 4.1-4s-1.8-4-4-4c-.5-2.9-3-5-5.9-5-2.6 0-4.8 1.7-5.6 4.1-2.4.3-4.2 2.3-4.2 4.6 0 2.5 2.1 4.3 4.8 4.3z"/>`,
  // The Mixed-up deck: three cards fanned out, each its own colour.
  mixed: `<rect ${O} fill="#3ee07a" x="3.6" y="5.5" width="9" height="13" rx="1.8" transform="rotate(-18 8.1 18.5)"/><rect ${O} fill="#ffd23f" x="11.4" y="5.5" width="9" height="13" rx="1.8" transform="rotate(18 15.9 18.5)"/><rect ${O} fill="#4f8cff" x="7.5" y="4" width="9" height="13.5" rx="1.8"/>`,
  // A fast deck: a running rabbit.
  rabbit: `<path ${O} fill="#f6f1e6" d="M13.5 9.5c-.8-3-.2-6 1-6.5s1.5 2.5 1.3 6.3"/><path ${O} fill="#f6f1e6" d="M16 9.6c.3-3.2 1.4-5.6 2.6-5.6s1.2 3-.4 6"/><ellipse ${O} fill="#f6f1e6" cx="10" cy="15.5" rx="7" ry="4.5"/><circle ${O} fill="#f6f1e6" cx="16.5" cy="11.5" r="3.6"/><circle fill="#1a1030" cx="17.6" cy="11" r=".8"/><circle ${O} fill="#ffc2d6" cx="3.4" cy="14" r="1.6"/><path ${O} fill="#f6f1e6" d="M6 18.5 3.5 21h4l1.5-2zM13 19l1 2h3.5l-1.5-2.5z"/>${line("M1.5 9.5h4M1 12h3", "#8fd8ff")}`,
};

/** An inline SVG icon, 1em square, for innerHTML use. */
export function icon(name: IconName, extraClass = ""): string {
  return `<svg class="ui-icon ${extraClass}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${PATHS[name]}</svg>`;
}

/** Every icon name, in map order (for pickers and tests). */
export const ICON_NAMES = Object.keys(PATHS) as IconName[];
