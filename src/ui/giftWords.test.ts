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
import { giftCount, giftName, leftLine } from "./giftLook";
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
