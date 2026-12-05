/**
 * The battle emotes: a friendly set, and the bot's manners.
 *
 * EMOTES is the wire table: the index is the emote id online frames carry
 * (0..7, see net/lockstep.ts and net/validate.ts EMOTE_COUNT, which every
 * build since the friend games shipped accepts). An older build closes the
 * friend match on an id of 8 or more, so the set stays on these eight ids
 * and needs no protocol bump. An id a build has no picture for shows
 * nothing (match/online.ts emoteGlyphFor), so the newest, cheer (7), is
 * simply not shown to a friend on an older build: nothing breaks.
 *
 * Each entry names a picture drawn in the game's own inked style
 * (ui/emoteArt.ts), the same on every tablet; the bubble paints it
 * (render3d/scene/fx/pool.ts) and the tray shows it as SVG. No emoji.
 * The laughing (0), crying (1) and angry (3) faces are retired: their
 * slots are empty, so this build shows nothing when an old one sends them.
 */
import type { EmoteArt } from "./emoteArt";

/** Wire id -> picture ("" = retired: never shown). */
export const EMOTES: readonly (EmoteArt | "")[] = [
  "", // 0: laughing face, retired
  "", // 1: crying face, retired
  "thumbs", // 2: thumbs up
  "", // 3: angry face, retired
  "wave", // 4: a waving hand (hello, good game)
  "wow", // 5: a sparkle burst (wow)
  "heart", // 6: a heart
  "cheer", // 7: a banner held high (older builds show nothing)
];

/** Wire ids of the retired faces (laughing, crying, angry). */
export const RETIRED_EMOTES: readonly number[] = [0, 1, 3];

/** Named wire ids. */
export const EMOTE_ID = {
  thumbsUp: 2,
  hello: 4,
  wow: 5,
  heart: 6,
  cheer: 7,
} as const;

export interface PickerEmote {
  /** Wire id (index into EMOTES). */
  id: number;
  /** What a screen reader says: [English, Arabic]. */
  label: [string, string];
}

/** The picker, in tray order: five friendly emotes. */
export const EMOTE_PICKER: readonly PickerEmote[] = [
  { id: EMOTE_ID.hello, label: ["Hello!", "مرحبًا!"] },
  { id: EMOTE_ID.thumbsUp, label: ["Nice!", "أحسنت!"] },
  { id: EMOTE_ID.wow, label: ["Wow!", "واو!"] },
  { id: EMOTE_ID.heart, label: ["Love it!", "أعجبني!"] },
  { id: EMOTE_ID.cheer, label: ["Let's go!", "هيّا!"] },
];

/** The picture for a wire id, or null when it is retired or unknown. */
export function emoteArtFor(id: number): EmoteArt | null {
  return Number.isInteger(id) ? EMOTES[id] || null : null;
}

/** Something the bot may react to. */
export type BotMoment =
  /**
   * A tower fell; `byKid` is true when the kid took it. `matchOver` is
   * true when that tower ended the match (the King, or a sudden-death
   * crown): the end-of-match emote speaks for it then.
   */
  | { type: "crown"; byKid: boolean; matchOver?: boolean }
  /** The match ended; `kidWon` is null for a draw. */
  | { type: "end"; kidWon: boolean | null };

/**
 * The bot's reaction (a wire id), or null to stay quiet. The bot is a
 * good sport: it never laughs, gloats or celebrates the kid's loss. It
 * says wow when the kid takes its tower, gives a thumbs up when the kid
 * wins and waves a friendly 'good game' at the end otherwise. One emote
 * per moment: the tower that ends the match gets only the end's emote.
 * It never raises the cheer banner (that could read as cheering its own win).
 */
export function botReaction(m: BotMoment): number | null {
  if (m.type === "crown") return m.byKid && !m.matchOver ? EMOTE_ID.wow : null;
  return m.kidWon === true ? EMOTE_ID.thumbsUp : EMOTE_ID.hello;
}
