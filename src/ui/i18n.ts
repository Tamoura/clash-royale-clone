/**
 * Edition-aware UI strings for modules outside main.ts: English in the
 * Classic edition (id 'clash'), Arabic in the Golden Age edition.
 *
 * Numbers (S65): the Golden Age writes its numbers in ١٢٣ or in 123, as
 * the family picks in Settings (prefs.digits; ١٢٣ unless changed). This
 * file is the one place that decides which: every formatter here reads the
 * choice (arabicDigits), Arabic words that carry a number typed into the
 * text ("فُز في ٣ معارك") go through localDigits (tr does it for every
 * Arabic string), and codes show their digits through codeDigits. Classic
 * always writes 123. src/ui/numbersChoice.test.ts fails if a number is
 * formatted anywhere else.
 */
import { ARABIC, EDITION_CHOSEN } from "../render3d/theme";
import { getPrefs } from "./prefs";

/**
 * True when Arabic text should show its numbers in Arabic-Indic digits
 * (١٢٣): `arabic` is true (the Golden Age, or an Arabic line anywhere) and
 * the Numbers choice is not 123. Classic text (`arabic` false) never does.
 */
export function arabicDigits(arabic: boolean = ARABIC): boolean {
  return arabic && getPrefs().digits !== "western";
}

/** Arabic-Indic (U+0660-0669) and Eastern Arabic (U+06F0-06F9) digits, and the Arabic thousands and decimal marks. */
const ARABIC_NUMERALS = /[\u0660-\u0669\u06F0-\u06F9\u066B\u066C]/g;
const ARABIC_NUMERAL = /[\u0660-\u0669\u06F0-\u06F9\u066B\u066C]/;
const LATIN_DIGIT = /[0-9]/g;

/**
 * Arabic text as it should show under the Numbers choice: unchanged with
 * ١٢٣ (or `on` false), and with 123 every Arabic-Indic digit turned into
 * 0-9 (٬ into a comma, ٫ into a point). For Arabic words that carry a
 * number written into them ("العب ٢٠ بطاقة"); numbers made at run time come
 * from formatNum and its friends, which read the choice themselves.
 */
export function localDigits(text: string, on: boolean = !arabicDigits(true)): string {
  if (!on || !ARABIC_NUMERAL.test(text)) return text;
  return text.replace(ARABIC_NUMERALS, (c) => {
    if (c === "\u066B") return ".";
    if (c === "\u066C") return ",";
    return String(c.charCodeAt(0) & 0xf);
  });
}

/**
 * The digits in a code (a room code, a deck code: "LION498", "20ED-E6BP")
 * as the Numbers choice shows them: Arabic-Indic with ١٢٣ in Arabic text
 * (`arabic`, the Golden Age by default), else as they are. Display only:
 * what is copied, shared or sent stays the code itself, and every code box
 * reads both kinds of digit.
 */
export function codeDigits(code: string, arabic: boolean = ARABIC): string {
  if (!arabicDigits(arabic)) return code;
  return code.replace(LATIN_DIGIT, (d) => String.fromCharCode(0x0660 + Number(d)));
}

export const tr = (en: string, ar: string): string => (ARABIC ? localDigits(ar) : en);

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
  return (chosen ? arabic : isArabicLanguage(lang)) ? localDigits(ar) : en;
}

/**
 * The locale for numbers and dates in Arabic (`arabic`) or English text:
 * Arabic with ١٢٣ or, under the 123 choice, Arabic with Latin digits
 * ("ar-EG-u-nu-latn": 1,250 and "ديسمبر 2026"). `en` names the English one.
 */
export function numberLocale(arabic: boolean, en = "en"): string {
  if (!arabic) return en;
  return arabicDigits(true) ? "ar-EG" : "ar-EG-u-nu-latn";
}

// Formatters are built once per locale (Intl construction is not free).
const numFmt = new Map<string, Intl.NumberFormat>();
function nf(arabic: boolean, opts?: Intl.NumberFormatOptions): Intl.NumberFormat {
  const locale = numberLocale(arabic);
  const key = `${locale}|${JSON.stringify(opts ?? {})}`;
  let f = numFmt.get(key);
  if (!f) numFmt.set(key, (f = new Intl.NumberFormat(locale, opts)));
  return f;
}

/**
 * A number with grouping, for Arabic text (`arabic`: ١٬٢٥٠, or 1,250 under
 * the 123 choice) or English text (1,250).
 */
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

/**
 * A date (or date and time) in Arabic or English words, its numbers under
 * the Numbers choice: "ديسمبر ٢٠٢٦" or "ديسمبر 2026" / "December 2026".
 */
export function formatDate(at: Date | number, arabic: boolean, opts: Intl.DateTimeFormatOptions, en = "en"): string {
  return new Date(at).toLocaleString(numberLocale(arabic, en), opts);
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
 * count the singular, ١١ شرارة. Digits follow the Numbers choice. Whole numbers only.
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
  minute: { one: "دقيقة واحدة", two: "دقيقتان", twoAcc: "دقيقتين", few: "دقائق", many: "دقيقةً", hundred: "دقيقة" },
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
 * "١٠٠ جوهرة". Digits follow the Numbers choice and are grouped (١٬٠٠٠). Whole numbers only.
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
