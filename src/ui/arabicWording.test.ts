/**
 * The Golden Age wording pass: numbers agree with the nouns they count
 * ("١٠ جواهر", "٣١ يومًا"), gold is ذهب everywhere, a card's level reads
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
import { seasonLeftText } from "./passText";
import { CHEST_SKIP_GEMS } from "../meta/economy";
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
    expect(countAr(1, "gem")).toBe("جوهرة واحدة");
    expect(countAr(2, "gem")).toBe("جوهرتان");
    expect(countAr(2, "gem", "acc")).toBe("جوهرتين");
    expect(countAr(10, "gem")).toBe("١٠ جواهر");
    expect(countAr(31, "day")).toBe("٣١ يومًا");
    expect(countAr(5, "day")).toBe("٥ أيام");
    expect(countAr(100, "gem")).toBe("١٠٠ جوهرة");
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

  it("skipping a chest costs '١٠ جواهر', never '١٠ جوهرة'", () => {
    expect(CHEST_SKIP_GEMS).toBe(10);
    expect(countAr(CHEST_SKIP_GEMS, "gem", "acc")).toBe("١٠ جواهر");
    const chests = readFileSync(`${ROOT}src/ui/screens/chests.ts`, "utf8") as string;
    expect(chests).not.toMatch(/fmtNum\(CHEST_SKIP_GEMS\)\} جوهرة/);
    expect((chests.match(/countAr\(CHEST_SKIP_GEMS, "gem"/g) ?? []).length).toBe(5);
  });

  it("the Crown Pass says '٣١ يومًا' left, and 'ends tomorrow' on the last day", () => {
    expect(seasonLeftText(31, true)).toBe("باقٍ ٣١ يومًا");
    expect(seasonLeftText(7, true)).toBe("باقٍ ٧ أيام");
    expect(seasonLeftText(2, true)).toBe("باقٍ يومان");
    expect(seasonLeftText(1, true)).toBe("ينتهي غدًا");
    expect(seasonLeftText(31, false)).toBe("31 days left");
    expect(seasonLeftText(1, false)).toBe("ends tomorrow");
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
