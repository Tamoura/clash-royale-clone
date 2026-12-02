/**
 * The Golden Age's two card words. A child who reads only Arabic must tell
 * "my 8 battle cards" from "all my cards" at a glance, so each has its own
 * word, used everywhere:
 *
 * - the deck (the 8 cards a battle uses): تشكيلة, "line-up" (تشكيلتك,
 *   تشكيلة ١، ٢، ٣, رمز التشكيلة...);
 * - the collection (every card the child has): كل بطاقاتي, "all my cards"
 *   (كل بطاقاتك in a sentence to the child).
 *
 * The old word, مجموعة, meant both (and the Studio once called the deck
 * سطحك, "your rooftop"). A native reader confirms the final pair; when it
 * changes, change it here and in the strings together.
 *
 * Every tr(en, ar) call and every { en, ar } / { blurb, blurbAr } /
 * { name, nameAr } pair outside the locked battle code is read: an English
 * line about the deck must say تشكيلة in Arabic, one about the collection
 * must say كل بطاقات (and not the deck word), and the collection button
 * and screen are labelled كل بطاقاتي, never with the deck word.
 */
import ts from "typescript";
// Vitest blanks every stylesheet import (even ?raw), so files are read from
// disk. The project ships no Node typings (browser code only), hence the directive.
// @ts-expect-error -- "node:fs" has no type declarations here; Vitest runs in Node.
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/** The deck word's stem (تشكيلة, تشكيلتك, تشكيلات) and the collection words. */
const DECK_STEM = "تشكيل";
const COLLECTION_AR = "كل بطاقاتي";
const COLLECTION_STEM = "كل بطاقات";
/** Words that once meant the deck and must not come back as its name. */
const OLD_DECK_WORDS = ["مجموعتك", "مجموعتي", "المجموعة القتالية", "مجموعة المعركة", "سطحك"];

const ROOT = decodeURIComponent(new URL("../../", import.meta.url).pathname);

interface Pair {
  where: string;
  en: string;
  ar: string;
}

/** The fixed text of a string or template (its ${…} pieces read as "…"). */
function text(node: ts.Expression): string | null {
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
  if (ts.isTemplateExpression(node)) return [node.head.text, ...node.templateSpans.map((s) => s.literal.text)].join("…");
  return null;
}

const AR_KEY: Record<string, string> = { en: "ar", blurb: "blurbAr", name: "nameAr", title: "titleAr" };

/** Every English/Arabic pair in the app's sources (tests and the locked battle code left out). */
function pairs(): Pair[] {
  const out: Pair[] = [];
  for (const f of readdirSync(`${ROOT}src`, { recursive: true, encoding: "utf8" }) as string[]) {
    const name = f.replace(/\\/g, "/");
    if (!name.endsWith(".ts") || /\.test\.ts$|testkit\.ts$/.test(name) || name.startsWith("game/")) continue;
    const src = readFileSync(`${ROOT}src/${name}`, "utf8") as string;
    if (!/[؀-ۿ]/.test(src)) continue;
    const sf = ts.createSourceFile(name, src, ts.ScriptTarget.Latest, true);
    const at = (n: ts.Node): string => `src/${name}:${sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1}`;
    const visit = (n: ts.Node): void => {
      if (ts.isCallExpression(n) && n.arguments.length === 2) {
        const c = n.expression;
        const isTr = (ts.isIdentifier(c) && c.text === "tr") || (ts.isPropertyAccessExpression(c) && c.name.text === "tr");
        const en = isTr ? text(n.arguments[0]) : null;
        const ar = isTr ? text(n.arguments[1]) : null;
        if (en !== null && ar !== null) out.push({ where: at(n), en, ar });
      }
      if (ts.isObjectLiteralExpression(n)) {
        const props = new Map<string, ts.Expression>();
        for (const p of n.properties) if (ts.isPropertyAssignment(p) && ts.isIdentifier(p.name)) props.set(p.name.text, p.initializer);
        for (const [k, arKey] of Object.entries(AR_KEY)) {
          const en = props.has(k) ? text(props.get(k)!) : null;
          const ar = props.has(arKey) ? text(props.get(arKey)!) : null;
          if (en !== null && ar !== null) out.push({ where: at(n), en, ar });
        }
      }
      ts.forEachChild(n, visit);
    };
    visit(sf);
  }
  return out;
}

const ALL = pairs();
const DECK_EN = /\bdecks?\b/i;
const COLLECTION_EN = /\bcollection\b/i;

describe("the Golden Age says one word for the deck and another for the collection", () => {
  it("reads the app's strings", () => {
    expect(ALL.length).toBeGreaterThan(500);
    expect(ALL.some((p) => p.where.startsWith("src/ui/screens/deckPicker.ts"))).toBe(true);
    expect(ALL.some((p) => p.where.startsWith("src/match/modes.ts"))).toBe(true);
  });

  it("every line about the deck says تشكيلة", () => {
    const deck = ALL.filter((p) => DECK_EN.test(p.en));
    expect(deck.length).toBeGreaterThan(40);
    expect(deck.filter((p) => !p.ar.includes(DECK_STEM)).map((p) => `${p.where}: ${p.en} | ${p.ar}`)).toEqual([]);
  });

  it("every line about the collection says كل بطاقات, and not the deck word unless it names both", () => {
    const coll = ALL.filter((p) => COLLECTION_EN.test(p.en));
    expect(coll.length).toBeGreaterThanOrEqual(3);
    expect(coll.filter((p) => !p.ar.includes(COLLECTION_STEM)).map((p) => `${p.where}: ${p.en} | ${p.ar}`)).toEqual([]);
    const onlyColl = coll.filter((p) => !DECK_EN.test(p.en));
    expect(onlyColl.filter((p) => p.ar.includes(DECK_STEM)).map((p) => `${p.where}: ${p.en} | ${p.ar}`)).toEqual([]);
  });

  it("the collection button and screen read كل بطاقاتي, never the deck word", () => {
    const labels = ALL.filter((p) => p.en === "Collection");
    // The Edit deck screen's button and the Collection screen's title.
    expect(labels.map((p) => p.where.split(":")[0]).sort()).toEqual(["src/ui/screens/collection.ts", "src/ui/screens/deckPicker.ts"]);
    for (const p of labels) {
      expect(p.ar, p.where).toBe(COLLECTION_AR);
      expect(p.ar, p.where).not.toContain(DECK_STEM);
    }
  });

  it("no Arabic line names the deck with an old word (مجموعتك, سطحك...)", () => {
    const old = ALL.filter((p) => OLD_DECK_WORDS.some((w) => p.ar.includes(w)));
    expect(old.map((p) => `${p.where}: ${p.ar}`)).toEqual([]);
  });

  it("the children's guide uses the same two words", () => {
    for (const f of ["Kids-Presentation/slides-ar.md", "Kids-Presentation/game-guide-ar.md"]) {
      const guide = readFileSync(`${ROOT}${f}`, "utf8") as string;
      expect(guide, f).toContain(DECK_STEM);
      for (const w of ["مجموعة البطاقات", "بانِي المجموعة", "مجموعةً من"]) expect(guide, `${f}: ${w}`).not.toContain(w);
    }
    expect(readFileSync(`${ROOT}Kids-Presentation/game-guide-ar.md`, "utf8")).toContain(COLLECTION_AR);
  });
});
