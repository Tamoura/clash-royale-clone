/**
 * Friend-game nicknames: a crest plus "adjective animal number" from fixed
 * lists, such as "Brave Lion 12" in Classic and "أسد شجاع ١٢" in the
 * Golden Age. Only a small whole number (the nickname id) travels to the
 * game server and the friend; each tablet turns it into words in its own
 * edition (src/ui/nickname.ts). The name a child types in Profile never
 * leaves the tablet.
 *
 * The two lists are the same words in two languages, entry for entry, so a
 * Classic friend and a Golden Age friend read the same nickname. Every
 * Arabic word is masculine, so the adjectives agree with every animal.
 * Left out on purpose: animals used as insults or bad omens in Arabic
 * (mule, donkey, goat, owl, dog, pig, crow, monkey, fox, parrot, peacock and
 * the like). A native reader checks both lists. The room codes keep fox
 * (ثعلب, src/net/codeWordsAr.ts) on purpose: a nickname names the child,
 * a room code only names a game, shown with the fox's picture.
 *
 * Pure data and index maths, no DOM: the relay bundles it to check ids.
 * The id layout is part of the wire format: changing a list's length, or
 * the order of its entries, changes what every id means on tablets that
 * have not updated, so it must come with a way to turn older pages away
 * (src/net/protocol.ts). Swapping one word for its own better spelling or
 * translation keeps the layout.
 */

/** [English, Arabic] adjectives. */
export const NICK_ADJECTIVES: readonly (readonly [string, string])[] = [
  ["Brave", "شجاع"],
  ["Happy", "سعيد"],
  ["Swift", "سريع"],
  ["Clever", "ذكيّ"],
  ["Kind", "لطيف"],
  ["Calm", "هادئ"],
  ["Lucky", "محظوظ"],
  ["Strong", "قويّ"],
  ["Jolly", "مرح"],
  ["Lively", "نشيط"],
  ["Noble", "نبيل"],
  ["Shiny", "لامع"],
  ["Wise", "حكيم"],
  ["Cheerful", "بشوش"],
  ["Friendly", "ودود"],
  ["Golden", "ذهبيّ"],
];

/** [English, Arabic] animals young children know. */
export const NICK_ANIMALS: readonly (readonly [string, string])[] = [
  ["Lion", "أسد"],
  ["Tiger", "نمر"],
  ["Cheetah", "فهد"],
  ["Falcon", "صقر"],
  ["Eagle", "نسر"],
  ["Camel", "جمل"],
  ["Horse", "حصان"],
  ["Gazelle", "غزال"],
  ["Elephant", "فيل"],
  ["Dolphin", "دلفين"],
  ["Whale", "حوت"],
  ["Penguin", "بطريق"],
  ["Squirrel", "سنجاب"],
  ["Hedgehog", "قنفذ"],
  ["Octopus", "أخطبوط"],
  ["Kangaroo", "كنغر"],
];

/** The number on the end runs 1..NICK_NUMBERS. */
export const NICK_NUMBERS = 99;

/** How many nickname ids there are: ids are 0..NICK_COUNT-1. */
export const NICK_COUNT = NICK_ADJECTIVES.length * NICK_ANIMALS.length * NICK_NUMBERS;

/** "No nickname" on this tablet (a broken or missing id): shown as "Friend". */
export const NO_NICK = -1;

export interface NickParts {
  adjective: number;
  animal: number;
  /** 1..NICK_NUMBERS */
  number: number;
}

/** True for a whole number that names a nickname. */
export function isNickId(v: unknown): v is number {
  return typeof v === "number" && Number.isInteger(v) && v >= 0 && v < NICK_COUNT;
}

/** The three parts of a nickname id, or null when it is not one. */
export function nickParts(id: number): NickParts | null {
  if (!isNickId(id)) return null;
  const number = (id % NICK_NUMBERS) + 1;
  const rest = Math.floor(id / NICK_NUMBERS);
  return { adjective: Math.floor(rest / NICK_ANIMALS.length), animal: rest % NICK_ANIMALS.length, number };
}

/** The id for three parts (the inverse of {@link nickParts}). */
export function nickId(p: NickParts): number {
  return (p.adjective * NICK_ANIMALS.length + p.animal) * NICK_NUMBERS + (p.number - 1);
}

/** A random nickname id; `avoid` (the current one) is never picked again. */
export function randomNickId(rng: () => number = Math.random, avoid: number = NO_NICK): number {
  const pick = Math.min(NICK_COUNT - 1, Math.max(0, Math.floor(rng() * NICK_COUNT)));
  return pick === avoid ? (pick + 1 + Math.floor(rng() * (NICK_COUNT - 1))) % NICK_COUNT : pick;
}
