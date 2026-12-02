/**
 * Friendly, unambiguous animal words kids can read aloud and type: what new
 * room codes are made of. Twenty words, so the number of codes stays 20,000.
 */
export const CODE_WORDS = [
  "LION",
  "BEAR",
  "WOLF",
  "FROG",
  "DEER",
  "CAMEL",
  "HAWK",
  "SEAL",
  "CRAB",
  "HORSE",
  "TIGER",
  "WHALE",
  "DUCK",
  "FOX",
  "DOVE",
  "PANDA",
  "BEE",
  "SWAN",
  "CAT",
  "WASP",
] as const;

/**
 * Words older codes used that new codes leave out: in Arabic some read as
 * an insult or a bad omen (mule, goat, owl), toad and frog are one word,
 * and few young children know the Arabic for lynx, puma, carp or mole.
 * Each gave its place in {@link CODE_WORDS} to an animal every child knows.
 * A code made with one of them still joins (normalizeCode reads them).
 */
export const RETIRED_CODE_WORDS = ["GOAT", "LYNX", "MOLE", "TOAD", "OWL", "PUMA", "MULE", "CARP"] as const;

/** Every word a code the relay may still hold can start with: new and retired. */
const KNOWN_CODE_WORDS: readonly string[] = [...CODE_WORDS, ...RETIRED_CODE_WORDS];

/** Digits after the word in a new room code (LION042). */
export const CODE_NUMBER_DIGITS = 3;

/**
 * A room-code generator: a word from {@link CODE_WORDS} plus three digits
 * (LION042), which gives 20,000 distinct codes. Together with the relay's
 * wrong-code limit (server/joinGuard.ts) that makes a waiting room's code
 * impractical to guess. Randomness is injected.
 *
 * Codes used to have two digits (LION42). Any digit count still joins: the
 * relay looks codes up exactly, and normalizeCode, cleanCode and the code
 * box (12 characters) all take 3 digits, including on pages cached before
 * this change.
 */
export function makeCodeGen(rand: () => number): () => string {
  const span = 10 ** CODE_NUMBER_DIGITS;
  return () => {
    const word = CODE_WORDS[Math.floor(rand() * CODE_WORDS.length)];
    const n = Math.floor(rand() * span);
    return word + String(n).padStart(CODE_NUMBER_DIGITS, "0");
  };
}

/** The word part of a code (LION042 -> LION); v1 clients get bare words. */
export function wordPart(code: string): string {
  return code.replace(/\d+$/, "");
}

/** Crockford base32: no I, L, O or U, so codes read aloud unambiguously. */
const BASE32 = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

/** Fallback code of `len` base32 characters, used when the words run out. */
export function base32Code(rand: () => number, len: number): string {
  let out = "";
  for (let i = 0; i < len; i++) out += BASE32[Math.floor(rand() * BASE32.length)];
  return out;
}

/** The number part of a word code (the 042 in LION042): plain digits only. */
export const CODE_DIGITS = "0123456789";

/** Letters kids type for the digits they look like. */
const LOOKALIKE_DIGITS: Readonly<Record<string, string>> = { O: "0", I: "1" };

/**
 * Arabic-Indic digits (٠١٢٣٤٥٦٧٨٩, U+0660-0669) and Eastern Arabic ones
 * (۰۱۲۳۴۵۶۷۸۹, U+06F0-06F9, Persian and Urdu keyboards) as 0-9: what an
 * Arabic keyboard types for the number in LION498.
 */
export function westernDigits(raw: string): string {
  return raw.replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) & 0xf));
}

/**
 * A room code as a kid might type or paste it ("lion-42 ", "Carp 86",
 * "LION4O", "lion ٤٩٨"), made canonical: Arabic digits read as 0-9, every
 * character that is not a letter or digit goes, the rest is upper-cased,
 * and in the number after a code word an O reads as 0 and an I as 1. The
 * word itself is left alone (LION has both), and so is any code without a
 * word (base32 codes have no O or I at all).
 */
export function normalizeCode(raw: string): string {
  const up = westernDigits(raw).toUpperCase().replace(/[^A-Z0-9]/g, "");
  const word = KNOWN_CODE_WORDS.find((w) => up.startsWith(w));
  if (!word) return up;
  const digits = up
    .slice(word.length)
    .replace(/[A-Z]/g, (c) => (!CODE_DIGITS.includes(c) && LOOKALIKE_DIGITS[c]) || c);
  return word + digits;
}
