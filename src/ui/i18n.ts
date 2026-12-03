/**
 * Edition-aware UI strings for modules outside main.ts: English in the
 * Classic edition (id 'clash'), Arabic in the Golden Age edition.
 */
import { ARABIC, EDITION_CHOSEN } from "../render3d/theme";

export const tr = (en: string, ar: string): string => (ARABIC ? ar : en);

/** True when a language tag is Arabic ("ar", "ar-SA", "AR-ae"...). */
export function isArabicLanguage(lang: string): boolean {
  return /^ar(?:-|$)/i.test(lang);
}

/** The tablet's language (navigator.language), or "" when it cannot be read. */
export function tabletLanguage(): string {
  try {
    return (typeof navigator !== "undefined" && navigator.language) || "";
  } catch {
    return "";
  }
}

/**
 * tr() for words that can show before an edition is picked (the
 * ready-offline note over the first screen): the edition's language once it
 * is chosen, the tablet's language before that.
 */
export function trFirstVisit(
  en: string,
  ar: string,
  chosen: boolean = EDITION_CHOSEN,
  arabic: boolean = ARABIC,
  lang: string = tabletLanguage(),
): string {
  return (chosen ? arabic : isArabicLanguage(lang)) ? ar : en;
}

// Formatters are built once per locale (Intl construction is not free).
const numFmt = new Map<string, Intl.NumberFormat>();
function nf(arabic: boolean, opts?: Intl.NumberFormatOptions): Intl.NumberFormat {
  const locale = arabic ? "ar-EG" : "en";
  const key = `${locale}|${JSON.stringify(opts ?? {})}`;
  let f = numFmt.get(key);
  if (!f) numFmt.set(key, (f = new Intl.NumberFormat(locale, opts)));
  return f;
}

/** A number with grouping, in Arabic-Indic digits for the Islamic edition. */
export function formatNum(n: number, arabic: boolean): string {
  return nf(arabic).format(n);
}

/**
 * A whole number with no grouping, for a number that sits on its own
 * (a tower's HP plate): 2534 / ٢٥٣٤.
 */
export function formatInt(n: number, arabic: boolean): string {
  return nf(arabic, { useGrouping: false, maximumFractionDigits: 0 }).format(n);
}

/** Whole seconds as m:ss (negative reads as 0; callers round first). */
export function formatTime(sec: number, arabic: boolean): string {
  const s = Math.max(0, Math.floor(sec));
  const ss = nf(arabic, { minimumIntegerDigits: 2, useGrouping: false }).format(s % 60);
  return `${nf(arabic, { useGrouping: false }).format(Math.floor(s / 60))}:${ss}`;
}

/** formatNum in the current edition. */
export const fmtNum = (n: number): string => formatNum(n, ARABIC);

/** formatTime in the current edition. */
export const fmtTime = (sec: number): string => formatTime(sec, ARABIC);

/**
 * A count of Sparks (the battle resource; the sim calls it elixir) in
 * English: "1 spark", "4 sparks". Whole numbers only.
 */
export function sparksEn(n: number): string {
  return n === 1 ? "1 spark" : `${n} sparks`;
}

/**
 * A count of Sparks in Arabic, with the number agreement Arabic needs:
 * 1 شرارة واحدة, 2 شرارتان (شرارتين as an object or after a preposition,
 * `form` "acc"), 3 to 10 (by the last two digits) ٣ شرارات, and every other
 * count the singular, ١١ شرارة. Digits are Arabic-Indic. Whole numbers only.
 */
export function sparksAr(n: number, form: "nom" | "acc" = "nom"): string {
  if (n === 1) return "شرارة واحدة";
  if (n === 2) return form === "acc" ? "شرارتين" : "شرارتان";
  const tail = n % 100;
  return tail >= 3 && tail <= 10 ? `${formatNum(n, true)} شرارات` : `${formatNum(n, true)} شرارة`;
}

/** How a counted noun reads after each kind of Arabic number. */
export interface ArabicNoun {
  /** 1: the noun and "one" ("جوهرة واحدة"). */
  one: string;
  /** 2, as a subject ("جوهرتان")... */
  two: string;
  /** ...and as an object or after a preposition ("جوهرتين"). */
  twoAcc: string;
  /** 3 to 10 (by the last two digits): the plural ("٣ جواهر"). */
  few: string;
  /** 11 to 99 (by the last two digits): the singular with -an ("٣١ يومًا"). */
  many: string;
  /** 100, 200, 1,000... (last two digits 0, 1 or 2): the plain singular ("١٠٠ جوهرة"). */
  hundred: string;
}

/** The counted nouns the Golden Age says with a number (a native reader checks them). */
export const AR_NOUNS = {
  gift: { one: "هدية واحدة", two: "هديتان", twoAcc: "هديتين", few: "هدايا", many: "هديةً", hundred: "هدية" },
  reward: { one: "مكافأة واحدة", two: "مكافأتان", twoAcc: "مكافأتين", few: "مكافآت", many: "مكافأةً", hundred: "مكافأة" },
  day: { one: "يوم واحد", two: "يومان", twoAcc: "يومين", few: "أيام", many: "يومًا", hundred: "يوم" },
  trophy: { one: "كأس واحدة", two: "كأسان", twoAcc: "كأسين", few: "كؤوس", many: "كأسًا", hundred: "كأس" },
  shard: { one: "شظية واحدة", two: "شظيتان", twoAcc: "شظيتين", few: "شظايا", many: "شظيةً", hundred: "شظية" },
  tile: { one: "مربع واحد", two: "مربعان", twoAcc: "مربعين", few: "مربعات", many: "مربعًا", hundred: "مربع" },
  second: { one: "ثانية واحدة", two: "ثانيتان", twoAcc: "ثانيتين", few: "ثوانٍ", many: "ثانيةً", hundred: "ثانية" },
  challenge: { one: "تحدٍّ واحد", two: "تحديان", twoAcc: "تحديين", few: "تحديات", many: "تحديًا", hundred: "تحدٍّ" },
} as const satisfies Record<string, ArabicNoun>;

export type ArabicNounId = keyof typeof AR_NOUNS;

/**
 * The noun form that follows a written number `n` (for a label that keeps
 * the digits, "−٥ كؤوس", "١٢ كأسًا"): the plural for 3 to 10, the -an
 * singular for 11 to 99, the plain singular otherwise.
 */
export function nounAfterAr(n: number, noun: ArabicNounId): string {
  const w = AR_NOUNS[noun];
  const tail = Math.abs(Math.trunc(n)) % 100;
  if (tail >= 3 && tail <= 10) return w.few;
  if (tail >= 11) return w.many;
  return w.hundred;
}

/**
 * A count of a noun in Arabic with the agreement it needs: "جوهرة واحدة",
 * "جوهرتان" ("جوهرتين" with `form` "acc"), "١٠ جواهر", "٣١ يومًا",
 * "١٠٠ جوهرة". Digits are Arabic-Indic and grouped (١٬٠٠٠). Whole numbers only.
 */
export function countAr(n: number, noun: ArabicNounId, form: "nom" | "acc" = "nom"): string {
  const w = AR_NOUNS[noun];
  if (n === 1) return w.one;
  if (n === 2) return form === "acc" ? w.twoAcc : w.two;
  return `${formatNum(n, true)} ${nounAfterAr(n, noun)}`;
}

/**
 * A measure in Arabic (a range in tiles, a time in seconds): a whole number
 * agrees like countAr ("مربعان", "٣ مربعات"); a number with a fraction
 * takes the singular ("٢٫٥ مربع", "كل ١٫١ ثانية"). A written number and
 * its noun are joined by a no-break space, so a narrow line never splits them.
 */
export function measureAr(v: number, noun: ArabicNounId, form: "nom" | "acc" = "nom"): string {
  if (!Number.isInteger(v)) return `${formatNum(v, true)}\u00a0${AR_NOUNS[noun].hundred}`;
  const words = countAr(v, noun, form);
  return v === 1 || v === 2 ? words : words.replace(" ", "\u00a0");
}

/** A count of Sparks in the current edition ("3 sparks" / "٣ شرارات"). */
export const sparks = (n: number, form: "nom" | "acc" = "nom"): string => tr(sparksEn(n), sparksAr(n, form));
