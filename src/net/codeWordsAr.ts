/**
 * Room codes an Arabic reader can say and type (S46). Each of the twenty
 * code words has a friendly Arabic twin, an animal young Gulf children
 * know: the Golden Age shows "أسد ٤٩٨" with a lion picture where Classic
 * shows LION498. The game server still only knows LION498: whatever is
 * typed is turned into that Latin code on this tablet before anything is
 * sent, so the number of codes and the wrong-guess limit stay the same.
 *
 * The code box reads the Arabic word with or without ال, with any form of
 * alef or hamza, ة or ه, ى or ي, a stretched letter (ـ) or vowel marks,
 * with or without a space, before or after the number, and the number in
 * Arabic or Western digits. A few everyday Gulf words for the same animal
 * read too (بعير for a camel, بسّة or قطو for a cat, قبقب for a crab).
 * Every twin and every extra word reads as exactly one code word.
 *
 * Pure: no DOM. The relay never loads this file (server/relay.ts imports
 * codewords.ts only), so new codes are made exactly as before.
 */
import { CODE_WORDS, RETIRED_CODE_WORDS, normalizeCode, westernDigits } from "./codewords";

export type CodeWord = (typeof CODE_WORDS)[number];

/**
 * The Arabic twin of each code word, as the Golden Age shows it. A native
 * reader checks the list (notes/features/codes-numbers.md). Crab is
 * سلطعون: the other word for crab also means a grave illness, so it is
 * neither shown nor read. Fox (ثعلب) stays although the nicknames leave it
 * out (src/net/nicknames.ts): a nickname names the child, a room code only
 * names a game, and it shows with the fox's picture. The native reader
 * checks that too.
 */
export const CODE_WORD_AR: Readonly<Record<CodeWord, string>> = {
  LION: "أسد",
  BEAR: "دبّ",
  WOLF: "ذئب",
  FROG: "ضفدع",
  DEER: "غزال",
  CAMEL: "جمل",
  HAWK: "صقر",
  SEAL: "فقمة",
  CRAB: "سلطعون",
  HORSE: "حصان",
  TIGER: "نمر",
  WHALE: "حوت",
  DUCK: "بطّة",
  FOX: "ثعلب",
  DOVE: "حمامة",
  PANDA: "باندا",
  BEE: "نحلة",
  SWAN: "بجعة",
  CAT: "قطّة",
  WASP: "دبّور",
};

/**
 * Other words a child may type for the same animal: everyday Gulf words
 * and plain variants. They are read, never shown. The native reader
 * checks these too.
 */
export const CODE_WORD_AR_ALSO: Readonly<Record<string, CodeWord>> = {
  "بعير": "CAMEL",
  "ناقة": "CAMEL",
  "بسّة": "CAT",
  "قطو": "CAT",
  "قط": "CAT",
  "قبقب": "CRAB",
  "فرس": "HORSE",
  "ظبي": "DEER",
  "ضفدعة": "FROG",
  "بط": "DUCK",
  "يمامة": "DOVE",
  "نحل": "BEE",
  "زنبور": "WASP",
  "حصني": "FOX",
  "حصيني": "FOX",
  "قطوة": "CAT",
  "بزون": "CAT",
  "غزالة": "DEER",
  // A common slip: ظ for ض.
  "ظفدع": "FROG",
};

/** Bidi marks, zero-width joiners and the like: never part of what was typed. */
const INVISIBLE = /[\u200B-\u200F\u202A-\u202E\u2066-\u2069\u061C\uFEFF]/g;
/** Vowel marks, shadda, sukun and dagger alef; and the stretching ـ. */
const MARKS = /[\u064B-\u065F\u0670\u0640]/g;
/** An Arabic letter (base block, Persian letters, presentation forms). */
const ARABIC_LETTER = /[\u0621-\u063A\u0641-\u064A\u0671-\u06D3\u06FA-\u06FF\uFB50-\uFDFF\uFE70-\uFEFC]/;

/**
 * An Arabic word folded to one spelling, so every way a child may type it
 * compares equal: presentation forms to plain letters, marks and ـ gone,
 * every alef (أ إ آ ٱ) to ا, ؤ to و, ئ ى ی to ي, ء dropped, ة ۀ ھ to ه,
 * Persian ک to ك and پ to ب.
 */
export function foldArabic(s: string): string {
  return s
    .normalize("NFKC")
    .replace(INVISIBLE, "")
    .replace(MARKS, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ؤ/g, "و")
    .replace(/[ئىی]/g, "ي")
    .replace(/ء/g, "")
    .replace(/[ةۀھ]/g, "ه")
    .replace(/ک/g, "ك")
    .replace(/پ/g, "ب");
}

/** Every folded spelling the code box reads, and the code word it reads as. */
const READ: ReadonlyMap<string, CodeWord> = (() => {
  const m = new Map<string, CodeWord>();
  const add = (ar: string, w: CodeWord): void => {
    const k = foldArabic(ar);
    const had = m.get(k);
    if (had && had !== w) throw new Error(`code word twins: ${ar} reads as ${had} and ${w}`);
    m.set(k, w);
  };
  for (const w of CODE_WORDS) add(CODE_WORD_AR[w], w);
  for (const [ar, w] of Object.entries(CODE_WORD_AR_ALSO)) add(ar, w);
  return m;
})();

/** The code word a typed Arabic word reads as (ال or no ال), or null. */
export function codeWordFromArabic(word: string): CodeWord | null {
  const k = foldArabic(word).replace(/\s+/g, "");
  return READ.get(k) ?? (k.startsWith("ال") ? READ.get(k.slice(2)) ?? null : null);
}

/**
 * A room code typed with its Arabic word ("أسد ٤٩٨", "الأسد498",
 * "٤٩٨ أسد"), as the Latin code the server knows ("LION498"); null when
 * the text has no Arabic word, or one the list does not know. Anything
 * between the word and the number (spaces, dashes) is left out, and the
 * number may come before the word or after it (an Arabic reader may read
 * it first), even typed a digit at a time ("أسد ٤ ٩ ٨").
 */
export function readArabicCode(raw: string): string | null {
  const text = westernDigits(foldArabic(raw));
  if (!ARABIC_LETTER.test(text) || /[A-Za-z]/.test(text)) return null;
  // Words and numbers, in order; spaces, dashes and other marks only separate.
  const bits = text.match(/[0-9]+|[^\s0-9\p{P}\p{S}]+/gu) ?? [];
  const isNumber = (b: string): boolean => /^[0-9]+$/.test(b);
  const first = bits.findIndex((b) => !isNumber(b));
  let last = first;
  while (last + 1 < bits.length && !isNumber(bits[last + 1])) last++;
  // One word ("ال أسد" is one: a lone ال joins the word after it), with the number on one side only.
  const words = bits.slice(first, last + 1);
  const word = words.length === 1 ? words[0] : words.length === 2 && words[0] === "ال" ? words.join("") : null;
  const before = bits.slice(0, first);
  const after = bits.slice(last + 1);
  if (!word || after.some((b) => !isNumber(b)) || (before.length > 0 && after.length > 0)) return null;
  const latin = codeWordFromArabic(word);
  return latin ? latin + [...before, ...after].join("") : null;
}

/**
 * What the code box (and an invite link) turns any typing into: an Arabic
 * word and its number as the Latin code; else the Latin rules
 * (normalizeCode: case, dashes, Arabic digits, O for 0). Text with Arabic
 * letters that hold no one word and number of their own may still carry
 * the Latin code: the Golden Age's own Share message ("نازلني! الرمز أسد
 * ٤٩٨ - LION498") pasted whole (sharedCode). Arabic letters that give no
 * code read as nothing (""), so the number alone is never sent as a guess.
 */
export function readRoomCode(raw: string): string {
  return readArabicCode(raw) ?? (hasArabicLetter(raw) ? sharedCode(raw) ?? "" : normalizeCode(raw));
}

/** Every word a code can start with (new and retired), longest first. */
const LATIN_WORDS: readonly string[] = [...CODE_WORDS, ...RETIRED_CODE_WORDS].sort((a, b) => b.length - a.length);

/**
 * The one Latin word code inside a longer text, such as the Share message
 * ("أسد ٤٩٨ - LION498", with or without its first words and its link), or
 * null. Each run of Latin letters and digits is read on its own; it counts
 * when it is a code word and its number (LION498; "LION 498" does not).
 * Null when two different codes are there, or when an Arabic word beside
 * it names another animal or another number ("ذئب ٥٢٦ - LION498"), so a
 * mixed-up message never joins the wrong game.
 */
export function sharedCode(raw: string): string | null {
  const found = new Set<string>();
  const bare = westernDigits(raw);
  for (const run of bare.match(/[A-Za-z0-9]+/g) ?? []) {
    const c = normalizeCode(run);
    const word = LATIN_WORDS.find((w) => c.startsWith(w));
    if (word && /^[0-9]{1,4}$/.test(c.slice(word.length))) found.add(c);
  }
  if (found.size !== 1) return null;
  const [code] = found;
  const word = LATIN_WORDS.find((w) => code.startsWith(w))!;
  const number = code.slice(word.length);
  // What is left once the Latin words are gone: the Arabic words, and the
  // numbers beside them. An Arabic code word there must be the same animal,
  // and a number right beside it the same number.
  const rest = westernDigits(foldArabic(raw.replace(/[A-Za-z0-9]*[A-Za-z][A-Za-z0-9]*/g, " ")));
  const bits = rest.match(/[0-9]+|[^\s0-9\p{P}\p{S}]+/gu) ?? [];
  const isNumber = (b: string | undefined): b is string => b !== undefined && /^[0-9]+$/.test(b);
  for (let i = 0; i < bits.length; i++) {
    const named = isNumber(bits[i]) ? null : codeWordFromArabic(bits[i]);
    if (!named) continue;
    if (named !== word) return null;
    const beside = [bits[i - 1], bits[i + 1]].filter(isNumber);
    if (beside.length > 0 && !beside.includes(number)) return null;
  }
  return code;
}

/** True when the text holds an Arabic letter (a child is typing the Arabic word). */
export function hasArabicLetter(raw: string): boolean {
  return ARABIC_LETTER.test(raw);
}

/**
 * A code split for showing: its code word (when it starts with one of the
 * twenty: never a retired word or a base32 code) and the number after it;
 * with no word, `rest` is the whole code.
 */
export function codeParts(code: string): { word: CodeWord | null; rest: string } {
  const word = CODE_WORDS.find((w) => code.startsWith(w) && /^[0-9]*$/.test(code.slice(w.length))) ?? null;
  return { word, rest: word ? code.slice(word.length) : code };
}
