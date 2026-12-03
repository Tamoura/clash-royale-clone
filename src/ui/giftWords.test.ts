/**
 * Gifts round (S31, S63): no chests and no gems in anything a player reads,
 * in either edition. Gems became gold and chests became gifts with our own
 * names (a Kite Parcel in Classic, a هدية in the Golden Age). Internal ids
 * (the "chest" icon name, the "chest-10" achievement id, CSS classes) are
 * not words on screen and are not checked here.
 */
import ts from "typescript";
// @ts-expect-error -- "node:fs" has no type declarations here; Vitest runs in Node.
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ACHIEVEMENTS } from "../meta/achievements";
import { giftCount, giftName, insideWords, leftLine, shardChip, shardWords } from "./giftLook";
import { readyLine } from "./screens/road";
import { fmtNum } from "./i18n";

const ROOT = decodeURIComponent(new URL("../../", import.meta.url).pathname);

/** Every string piece passed to tr(en, ar) in the app's sources (game/ has no screen words). */
function shownStrings(): { where: string; text: string }[] {
  const out: { where: string; text: string }[] = [];
  for (const f of readdirSync(`${ROOT}src`, { recursive: true, encoding: "utf8" }) as string[]) {
    const name = f.replace(/\\/g, "/");
    if (!name.endsWith(".ts") || /\.test\.ts$|testkit\.ts$/.test(name) || name.startsWith("game/")) continue;
    const src = readFileSync(`${ROOT}src/${name}`, "utf8") as string;
    const sf = ts.createSourceFile(name, src, ts.ScriptTarget.Latest, true);
    const pieces = (n: ts.Node, acc: string[]): void => {
      if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) acc.push(n.text);
      else if (ts.isTemplateExpression(n)) {
        acc.push(n.head.text);
        for (const span of n.templateSpans) acc.push(span.literal.text);
      }
      ts.forEachChild(n, (c) => pieces(c, acc));
    };
    const visit = (n: ts.Node): void => {
      if (ts.isCallExpression(n)) {
        const callee = n.expression;
        const nameOf = ts.isIdentifier(callee) ? callee.text : ts.isPropertyAccessExpression(callee) ? callee.name.text : "";
        if (nameOf === "tr" || nameOf === "trFirstVisit") {
          for (const arg of n.arguments.slice(0, 2)) {
            const acc: string[] = [];
            pieces(arg, acc);
            for (const text of acc) out.push({ where: `src/${name}:${sf.getLineAndCharacterOfPosition(arg.getStart(sf)).line + 1}`, text });
          }
        }
      }
      ts.forEachChild(n, visit);
    };
    visit(sf);
  }
  return out;
}

const SHOWN = shownStrings();
const WORDS = /\b(chests?|gems?|wooden)\b|صندوق|صناديق|جوهر|جواهر/i;

describe("gift words", () => {
  it("reads the app's shown strings", () => {
    expect(SHOWN.length).toBeGreaterThan(800);
  });

  it("no chest or gem word in any tr() string, in either edition (deck slots are a different thing)", () => {
    expect(SHOWN.filter((s) => WORDS.test(s.text)).map((s) => `${s.where}: ${s.text}`)).toEqual([]);
  });

  it("no chest or gem word in the achievements and quests", () => {
    for (const a of ACHIEVEMENTS) {
      expect(a.en, a.id).not.toMatch(WORDS);
      expect(a.ar, a.id).not.toMatch(WORDS);
    }
  });

  it("gifts have our own names in both editions", () => {
    const en = (e: string): string => e;
    const ar = (_e: string, a: string): string => a;
    expect(giftName("small", en)).toBe("Kite Parcel");
    expect(giftName("big", en)).toBe("Big Kite Parcel");
    expect(giftName("small", ar)).toBe("هدية");
    expect(giftName("big", ar)).toBe("هدية كبيرة");
  });

  it("the Season over card says how many Crown Pass rewards were waiting (S33)", () => {
    const en = (e: string): string => e;
    const ar = (_e: string, a: string): string => a;
    // Numbers go through fmtNum (the edition's digits).
    expect(leftLine(10, en)).toBe(`You also had ${fmtNum(10)} rewards waiting: here they are.`);
    expect(leftLine(1, en)).toBe("You also had 1 reward waiting: here it is.");
    expect(leftLine(3, en, false)).toBe(`You had ${fmtNum(3)} rewards waiting: here they are.`);
    expect(leftLine(10, ar)).toBe("وكانت لديك ١٠ مكافآت بانتظارك: ها هي.");
    expect(leftLine(2, ar)).toBe("وكانت لديك مكافأتان بانتظارك: ها هي.");
    expect(leftLine(1, ar)).toBe("وكانت لديك مكافأة واحدة بانتظارك: ها هي.");
    expect(giftCount(4, en)).toBe(`${fmtNum(4)} gifts`);
    expect(giftCount(1, ar)).toBe("هدية واحدة");
    expect(giftCount(3, ar)).toBe("٣ هدايا");
  });

  it("no countdown or days-left words in the reward screens", () => {
    const clocky = /\b(Next in|Ends in|days left|ends tomorrow)\b|التالي بعد|باقٍ|ينتهي غدًا/;
    expect(SHOWN.filter((s) => clocky.test(s.text)).map((s) => `${s.where}: ${s.text}`)).toEqual([]);
  });
});

describe("counted nouns in the gift and Trail words (S32)", () => {
  const ar = (_en: string, a: string): string => a;
  const en = (e: string): string => e;

  it("shards always say 'shards' on the chip, so +16 is never read as 16 new cards", () => {
    // (fmtNum writes the edition's digits; under Node that is the Golden Age.)
    expect(shardChip(16, en)).toBe(`+${fmtNum(16)} shards`);
    expect(shardChip(1, en)).toBe("+1 shard");
    expect(shardChip(16, ar)).toBe("+١٦ شظيةً");
    expect(shardChip(5, ar)).toBe("+٥ شظايا");
    expect(shardChip(2, ar)).toBe("شظيتان");
    expect(shardChip(1, ar)).toBe("شظية واحدة");
  });

  it("a gift's spoken words count the shards with the noun's right form", () => {
    expect(shardWords(18, ar)).toBe("١٨ شظيةً");
    expect(shardWords(3, ar)).toBe("٣ شظايا");
    const g = { gold: 120, card: null, shards: { knight: 10, archers: 8 } };
    expect(insideWords(g, ar)).toBe("١٢٠ ذهب، ١٨ شظيةً");
    expect(insideWords(g, en)).toBe(`${fmtNum(120)} gold, ${fmtNum(18)} shards`);
    expect(insideWords({ ...g, shards: { knight: 2 } }, ar)).toBe("١٢٠ ذهب، شظيتان");
  });

  it("the Trophy Trail card counts its waiting rewards with the noun's right form", () => {
    expect(readyLine(1, en)).toBe("1 reward!");
    expect(readyLine(23, en)).toBe(`${fmtNum(23)} rewards!`);
    expect(readyLine(1, ar)).toBe("مكافأة واحدة!");
    expect(readyLine(2, ar)).toBe("مكافأتان!");
    expect(readyLine(5, ar)).toBe("٥ مكافآت!");
    expect(readyLine(23, ar)).toBe("٢٣ مكافأةً!");
  });
});
