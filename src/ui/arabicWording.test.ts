/**
 * The Golden Age wording pass: numbers agree with the nouns they count
 * ("٣ هدايا", "٣١ يومًا"), gold is ذهب everywhere, a card's level reads
 * "مستوى ١", and big numbers carry the same thousands separator (١٬٠٠٠)
 * wherever they are typed into the text.
 */
import ts from "typescript";
// Vitest blanks every stylesheet import (even ?raw), so files are read from
// disk. The project ships no Node typings (browser code only), hence the directive.
// @ts-expect-error -- "node:fs" has no type declarations here; Vitest runs in Node.
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { AR_NOUNS, countAr, formatNum, measureAr, nounAfterAr } from "./i18n";
import { ACHIEVEMENTS } from "../meta/achievements";

const ROOT = decodeURIComponent(new URL("../../", import.meta.url).pathname);

/** Every fixed string piece (literals and template pieces) in the app's sources, by file. */
function literals(): { where: string; text: string }[] {
  const out: { where: string; text: string }[] = [];
  for (const f of readdirSync(`${ROOT}src`, { recursive: true, encoding: "utf8" }) as string[]) {
    const name = f.replace(/\\/g, "/");
    if (!name.endsWith(".ts") || /\.test\.ts$|testkit\.ts$/.test(name) || name.startsWith("game/")) continue;
    const src = readFileSync(`${ROOT}src/${name}`, "utf8") as string;
    if (!/[؀-ۿ]/.test(src)) continue;
    const sf = ts.createSourceFile(name, src, ts.ScriptTarget.Latest, true);
    const visit = (n: ts.Node): void => {
      if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n) || ts.isTemplateHead(n) || ts.isTemplateMiddle(n) || ts.isTemplateTail(n)) {
        out.push({ where: `src/${name}:${sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1}`, text: n.text });
      }
      ts.forEachChild(n, visit);
    };
    visit(sf);
  }
  return out;
}

const ALL = literals();

describe("Arabic counts agree with their nouns", () => {
  it("one, two, three to ten, eleven to ninety-nine, hundreds", () => {
    expect(countAr(1, "gift")).toBe("هدية واحدة");
    expect(countAr(2, "gift")).toBe("هديتان");
    expect(countAr(2, "gift", "acc")).toBe("هديتين");
    expect(countAr(10, "gift")).toBe("١٠ هدايا");
    expect(countAr(31, "day")).toBe("٣١ يومًا");
    expect(countAr(5, "day")).toBe("٥ أيام");
    expect(countAr(100, "gift")).toBe("١٠٠ هدية");
    expect(countAr(10, "reward")).toBe("١٠ مكافآت");
    expect(countAr(12, "reward")).toBe("١٢ مكافأةً");
    expect(countAr(103, "shard")).toBe("١٠٣ شظايا");
    expect(countAr(111, "shard")).toBe("١١١ شظيةً");
    expect(countAr(1000, "trophy")).toBe("١٬٠٠٠ كأس");
    expect(countAr(12, "trophy", "acc")).toBe("١٢ كأسًا");
  });

  it("the noun after a written number (labels that keep the digits)", () => {
    expect(nounAfterAr(1, "trophy")).toBe("كأس");
    expect(nounAfterAr(5, "trophy")).toBe("كؤوس");
    expect(nounAfterAr(25, "trophy")).toBe("كأسًا");
    expect(nounAfterAr(300, "trophy")).toBe("كأس");
    expect(nounAfterAr(-7, "trophy")).toBe("كؤوس");
  });

  it("ranges and times agree with their number, a fraction taking the singular", () => {
    // Card info used to say "٢ مربعات" and "٢٫٥ مربعات", and "ث" for seconds.
    expect(measureAr(2, "tile")).toBe("مربعان");
    expect(measureAr(1, "tile")).toBe("مربع واحد");
    expect(measureAr(3, "tile")).toBe("٣\u00a0مربعات");
    expect(measureAr(11, "tile")).toBe("١١\u00a0مربعًا");
    expect(measureAr(2.5, "tile")).toBe("٢٫٥\u00a0مربع");
    expect(measureAr(5.5, "tile")).toBe("٥٫٥\u00a0مربع");
    expect(measureAr(1.1, "second", "acc")).toBe("١٫١\u00a0ثانية");
    expect(measureAr(2, "second", "acc")).toBe("ثانيتين");
    expect(measureAr(3, "second", "acc")).toBe("٣\u00a0ثوانٍ");
  });

  it("every noun has all six forms", () => {
    for (const [id, w] of Object.entries(AR_NOUNS)) {
      for (const form of ["one", "two", "twoAcc", "few", "many", "hundred"] as const) expect(w[form], `${id}.${form}`).toMatch(/[؀-ۿ]/);
    }
  });

  it("there are no gems and no chests in anything a player reads (gifts round)", () => {
    // Gems became gold and chests became gifts: no word for either is left
    // in the app's strings (the old save keys are ids, not words).
    expect(ALL.filter((l) => /جوهر|جواهر|صندوق|صناديق/.test(l.text)).map((l) => `${l.where}: ${l.text}`)).toEqual([]);
    expect("gem" in AR_NOUNS).toBe(false);
  });

  it("no days-left count anywhere: the Crown Pass names its month only", () => {
    expect(ALL.filter((l) => /باقٍ|days left|ends tomorrow|ينتهي غدًا/.test(l.text)).map((l) => `${l.where}: ${l.text}`)).toEqual([]);
  });
});

describe("the same words and numbers everywhere", () => {
  it("reads the app's strings", () => {
    expect(ALL.length).toBeGreaterThan(1000);
  });

  it("gold is ذهب, never ذهبة", () => {
    expect(ALL.filter((l) => /ذهبة/.test(l.text)).map((l) => `${l.where}: ${l.text}`)).toEqual([]);
  });

  it("a card's level reads 'مستوى', never the bare letter م", () => {
    expect(ALL.filter((l) => /(^|[\s(])م $/.test(l.text) || /(^|[\s(])م $/.test(l.text)).map((l) => `${l.where}: ${l.text}`)).toEqual([]);
    const collection = readFileSync(`${ROOT}src/ui/screens/collection.ts`, "utf8") as string;
    expect(collection).toContain("`مستوى\\u00a0${fmtNum(p.level)}`");
  });

  it("no typed Arabic number of four digits or more goes without the thousands separator", () => {
    // The digit tables that read typed codes ("٠١٢٣٤٥٦٧٨٩") are not numbers.
    const shown = ALL.filter((l) => l.text !== "٠١٢٣٤٥٦٧٨٩");
    expect(shown.filter((l) => /[٠-٩]{4,}/.test(l.text)).map((l) => `${l.where}: ${l.text}`)).toEqual([]);
    expect(formatNum(1000, true)).toBe("١٬٠٠٠");
    const k = ACHIEVEMENTS.find((a) => a.id === "trophies-1k")!;
    expect(k.ar).toBe("اجمع ١٬٠٠٠ كأس");
    expect(k.en).toBe("Reach 1,000 trophies");
  });
});

/**
 * Round 10 review: two older lines that name a card. «انضمت حامل البندقية
 * إلى تشكيلتك» put a feminine verb before a masculine name (فارس، فيل الحرب
 * too): the verb goes before «بطاقة», which every card is. And «لم تُعثر
 * عليها» is not Arabic (the passive of عثر على is impersonal, «لم يُعثَر
 * عليها»): the line is «لم تجدها بعد» ("you have not found it yet").
 */
describe("lines that name a card agree with it", () => {
  it("a verb before a card's name goes before «بطاقة»", () => {
    // A piece ending in the verb and a space is followed by a name filled in (a button's «انضم» alone is the imperative).
    const bare = ALL.filter((l) => /(?:انضمت|انضم|وصلت|وصل) $/.test(l.text));
    expect(bare.map((l) => `${l.where}: ${l.text}`)).toEqual([]);
  });

  it("never «لم تُعثر»", () => {
    expect(ALL.filter((l) => /تُعثر|تعثر عليها/.test(l.text)).map((l) => l.where)).toEqual([]);
  });
});
