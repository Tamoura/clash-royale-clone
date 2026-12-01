/**
 * Few words per line: beginning readers lose the thread after a few words,
 * so coach tips, tutorial steps, challenges and sheets keep every sentence
 * to WORDS_PER_LINE words or fewer (src/ui/wordsPerLine.test.ts checks
 * them). The same count works for Arabic: words are what spaces separate,
 * so a word with و or بـ joined to it counts once.
 */

/** The most words one sentence may have on these screens. */
export const WORDS_PER_LINE = 8;

/** A sentence ends at . ! ? ؟ or … (and at a line break). */
export function sentences(text: string): string[] {
  return text
    .split(/(?<=[.!?؟…])\s+|\n+/u)
    .map((s) => s.trim())
    .filter((s) => /[\p{L}\p{N}]/u.test(s));
}

/** Words in a piece of text: runs between spaces that hold a letter or a digit ("0:40" is one). */
export function wordCount(text: string): number {
  return text.split(/\s+/u).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
}

/** The longest sentence in `text`, in words. */
export function longestSentence(text: string): number {
  return Math.max(0, ...sentences(text).map(wordCount));
}
