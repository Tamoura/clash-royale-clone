/**
 * The Golden Age's Numbers choice (S65): ١٢٣ or 123, picked in Settings
 * (prefs.digits, ١٢٣ unless changed). Every number a child sees in the
 * Golden Age follows it: trophies, gold, the clock, Sparks, costs, tower
 * health, damage numbers, levels, quests, gifts, codes, dates and the
 * words a screen reader says. Classic always shows 123.
 *
 * Two halves:
 * - the formatters and the words that carry a number, run under both
 *   choices;
 * - a guard over the sources: a number can only be written in Arabic
 *   digits through src/ui/i18n.ts, which reads the choice. It fails on a
 *   new number formatter (Intl, toLocaleString, an "ar-" locale), on a
 *   hand-made Arabic digit (0x660 + d), and on Arabic digits typed into a
 *   string that does not pass through tr() or localDigits(). The short
 *   allowlists say why each entry is there.
 */
// @ts-expect-error -- "node:fs" has no type declarations here; Vitest runs in Node.
import { readdirSync, readFileSync } from "node:fs";
import ts from "typescript";
import { afterEach, describe, expect, it } from "vitest";
import { ABILITIES, type AbilityId } from "../game/abilities";
import { CHALLENGES, TRIAL_CHALLENGES, TUTORIAL_CHALLENGE } from "../game/challenges";
import { TOWER_TROOP_IDS } from "../game/towers";
import { chooseCoachTip, type DefeatFacts } from "../match/coachTips";
import { ACHIEVEMENTS } from "../meta/achievements";
import { QUEST_POOL } from "../meta/quests";
import { cardStatLines } from "../render/cardinfo";
import { CARD_BLURBS } from "../render/cardBlurbs";
import { challengeBlurbIn, challengeNameIn } from "../render/challengeText";
import { towerTroopBlurbIn, towerTroopNameIn } from "../render/towerTroopText";
import { glyphFace } from "../render3d/scene/fx/glyphs";
import { hpPlateLabel, levelBadgeLabel } from "../render3d/scene/views/troops";
import { hpPlateWidthPx } from "../render3d/towerHp";
import {
  arabicDigits,
  codeDigits,
  countAr,
  fmtNum,
  fmtTime,
  formatDate,
  formatInt,
  formatNum,
  formatTime,
  localDigits,
  measureAr,
  numberLocale,
  sparksAr,
  tr,
  trFirstVisit,
} from "./i18n";
import { passBarLine, passFraction } from "./passText";
import { setPrefs } from "./prefs";

/** Arabic-Indic and Eastern Arabic digits, and the Arabic thousands and decimal marks. */
const ARABIC_NUMERAL = /[٠-٩۰-۹٫٬]/;
const LATIN_DIGIT = /[0-9]/;

afterEach(() => {
  setPrefs({ digits: "arabic" });
});

describe("the Numbers choice, ١٢٣ (the default)", () => {
  it("is the default: node tests run the Golden Age with ١٢٣", () => {
    expect(arabicDigits()).toBe(true);
    expect(fmtNum(1250)).toBe("١٬٢٥٠");
    expect(fmtTime(150)).toBe("٢:٣٠");
  });

  it("Classic text is always 123", () => {
    expect(arabicDigits(false)).toBe(false);
    expect(formatNum(1250, false)).toBe("1,250");
    expect(codeDigits("LION498", false)).toBe("LION498");
  });
});

describe("the Numbers choice, 123", () => {
  const western = (): void => void setPrefs({ digits: "western" });

  it("every formatter writes 0-9 in Arabic text", () => {
    western();
    expect(arabicDigits()).toBe(false);
    expect(formatNum(1250, true)).toBe("1,250");
    expect(formatNum(2.5, true)).toBe("2.5");
    expect(formatInt(2534, true)).toBe("2534");
    expect(formatTime(179, true)).toBe("2:59");
    expect(fmtNum(30000)).toBe("30,000");
    expect(fmtTime(65)).toBe("1:05");
    expect(numberLocale(true)).toBe("ar-EG-u-nu-latn");
  });

  it("Arabic words keep their agreement, with 0-9", () => {
    western();
    expect(countAr(10, "gift")).toBe("10 هدايا");
    expect(countAr(31, "day")).toBe("31 يوم\u064Bا");
    expect(countAr(1000, "trophy")).toBe("1,000 كأس");
    expect(countAr(2, "gift")).toBe("هديتان"); // words, no digits
    expect(sparksAr(5)).toBe("5 شرارات");
    expect(measureAr(2.5, "tile")).toBe("2.5 مربع");
    expect(passFraction(2, 10, true)).toBe("2 من 10");
    expect(passBarLine(2, 10, 3, true)).not.toMatch(ARABIC_NUMERAL);
  });

  it("Arabic words with a number typed in show it in 0-9 (tr does it)", () => {
    western();
    expect(tr("Play 20 cards", "العب ٢٠ بطاقة")).toBe("العب 20 بطاقة");
    expect(tr("Reach 1,000 trophies", "اجمع ١٬٠٠٠ كأس")).toBe("اجمع 1,000 كأس");
    expect(localDigits("٠:٣٠ ۴۵ ٢٫٥")).toBe("0:30 45 2.5");
    expect(trFirstVisit("x", "١٢", true, true)).toBe("12");
    // Arabic commas and other marks stay: only numbers change.
    expect(localDigits("هدية، هدايا")).toBe("هدية، هدايا");
  });

  it("dates: the month in words, the year in 0-9", () => {
    western();
    const d = new Date(2026, 11, 4);
    expect(formatDate(d, true, { month: "long", year: "numeric" })).toBe("ديسمبر 2026");
    setPrefs({ digits: "arabic" });
    expect(formatDate(d, true, { month: "long", year: "numeric" })).toBe("ديسمبر ٢٠٢٦");
    expect(formatDate(d, false, { month: "long", year: "numeric" })).toBe("December 2026");
  });

  it("the battle's numbers: tower health, level shields and damage numbers", () => {
    western();
    expect(hpPlateLabel(2534)).toBe("2534");
    expect(levelBadgeLabel(11)).toBe("11");
    expect([..."0123456789"].map((d) => glyphFace(d)).join("")).toBe("0123456789");
    // Latin digits run wider: the plate is sized for them.
    expect(hpPlateWidthPx(4, true)).toBe(hpPlateWidthPx(4, false));
    setPrefs({ digits: "arabic" });
    expect(hpPlateLabel(2534)).toBe("٢٥٣٤");
    expect(levelBadgeLabel(11)).toBe("١١");
    expect([..."0123456789"].map((d) => glyphFace(d)).join("")).toBe("٠١٢٣٤٥٦٧٨٩");
    expect(hpPlateWidthPx(4, true)).toBeLessThan(hpPlateWidthPx(4, false));
  });

  it("codes show 0-9; with ١٢٣ their digits are Arabic and their letters stay", () => {
    expect(codeDigits("20ED-E6BP-CKHT")).toBe("٢٠ED-E٦BP-CKHT");
    western();
    expect(codeDigits("20ED-E6BP-CKHT")).toBe("20ED-E6BP-CKHT");
  });

  it("card info lines follow it", () => {
    western();
    const lines = cardStatLines("knight");
    expect(lines.join(" ")).toMatch(LATIN_DIGIT);
    for (const line of lines) expect(line, line).not.toMatch(ARABIC_NUMERAL);
  });

  it("the words the game keeps in tables follow it (challenges, tower troops, King's abilities, quests, achievements, card blurbs, coach tips)", () => {
    western();
    const shown: string[] = [];
    for (const ch of [...CHALLENGES, ...TRIAL_CHALLENGES, TUTORIAL_CHALLENGE]) {
      shown.push(challengeNameIn(ch, true), challengeBlurbIn(ch, true));
    }
    for (const id of TOWER_TROOP_IDS) shown.push(towerTroopNameIn(id, true), towerTroopBlurbIn(id, true));
    for (const id of Object.keys(ABILITIES) as AbilityId[]) shown.push(tr(ABILITIES[id].blurb, ABILITIES[id].blurbAr));
    for (const q of QUEST_POOL) shown.push(tr(q.en, q.ar));
    for (const a of ACHIEVEMENTS) shown.push(tr(a.en, a.ar));
    for (const b of Object.values(CARD_BLURBS)) if (b) shown.push(tr(b.en, b.ar));
    const leak = { elixirLeaked: 99 } as unknown as DefeatFacts;
    const tip = chooseCoachTip(leak);
    shown.push(tr(tip.en, tip.ar));
    for (const s of shown) expect(s, s).not.toMatch(ARABIC_NUMERAL);
    // And they did carry numbers: the choice had something to change.
    expect(shown.join(" ")).toMatch(LATIN_DIGIT);
  });
});

// ---- The guard over the sources ---------------------------------------------

const ROOT = decodeURIComponent(new URL("../../", import.meta.url).pathname);

/** The one file that writes numbers in Arabic digits, reading the choice. */
const FORMATTER = "src/ui/i18n.ts";

/**
 * Files that read Arabic digits a child types or pastes and turn them into
 * 0-9 (they never show them): a reader may name the digits it accepts.
 */
const READERS: Readonly<Record<string, string>> = {
  "src/meta/deckCode.ts": "the deck code box reads ٠-٩ and ۰-۹ as 0-9",
  "src/net/codewords.ts": "the room code box reads ٠-٩ and ۰-۹ as 0-9",
  "src/meta/saveCode.ts": "a pasted save code reads ٠-٩ and ۰-۹ as 0-9",
};

/**
 * Files that read a date with Intl.DateTimeFormat and show no number: the
 * parts come back in Latin digits ("-nu-latn") and are only compared.
 */
const CALENDAR_READERS: Readonly<Record<string, string>> = {
  "src/meta/festive.ts": "reads the tablet's Islamic date for Ramadan and Eid (S50); nothing it reads is shown",
};

/**
 * Data tables whose Arabic words carry a number typed in, each shown only
 * through tr() or localDigits() (the runtime half of this file shows every
 * one of them under 123).
 */
const TABLES: Readonly<Record<string, string>> = {
  "src/meta/quests.ts": "QUEST_POOL: Home shows tr(def.en, def.ar)",
  "src/meta/achievements.ts": "ACHIEVEMENTS: Profile shows tr(def.en, def.ar)",
  "src/match/coachTips.ts": "the result screen shows tr(tip.en, tip.ar)",
  "src/render/cardBlurbs.ts": "CARD_BLURBS: card info shows tr(b.en, b.ar)",
  "src/render/challengeText.ts": "challengeNameIn and challengeBlurbIn pass the Arabic through localDigits",
  "src/render/towerTroopText.ts": "towerTroopNameIn and towerTroopBlurbIn pass the Arabic through localDigits",
  "src/ui/screens/studio.ts": "capText shows tr(labels[cap][0], labels[cap][1])",
};

/**
 * Single strings that must show Arabic digits whatever is picked, as
 * "file: text".
 */
const KEEP_ARABIC = new Set<string>([
  // The Numbers choice itself: each option is the digits it picks (its own
  // light file, since Settings loads on first use).
  "src/ui/digitOptions.ts: ١٢٣",
  "src/ui/digitOptions.ts: الساعة ٢:٣٠ والذهب ١٬٢٥٠",
]);

/** Calls whose arguments may carry Arabic digits: they write them under the choice. */
const CHOICE_CALLS = new Set(["tr", "trFirstVisit", "localDigits"]);

/** Every non-test .ts file in src, outside the locked battle sim (src/game). */
function sourceFiles(): { file: string; sf: ts.SourceFile }[] {
  const all = readdirSync(`${ROOT}src`, { recursive: true, encoding: "utf8" }) as string[];
  return all
    .map((f) => f.replace(/\\/g, "/"))
    .filter((f) => f.endsWith(".ts") && !/\.test\.ts$|testkit\.ts$|\.d\.ts$/.test(f) && !f.startsWith("game/"))
    .map((f) => {
      const file = `src/${f}`;
      return { file, sf: ts.createSourceFile(file, readFileSync(`${ROOT}${file}`, "utf8") as string, ts.ScriptTarget.Latest, true) };
    });
}

function calleeName(c: ts.CallExpression): string | null {
  const e = c.expression;
  if (ts.isIdentifier(e)) return e.text;
  if (ts.isPropertyAccessExpression(e)) return e.name.text;
  return null;
}

/** True when `n` sits inside an argument of tr(), trFirstVisit() or localDigits(). */
function underChoice(n: ts.Node): boolean {
  for (let p: ts.Node | undefined = n.parent, child: ts.Node = n; p; child = p, p = p.parent) {
    if (ts.isCallExpression(p) && p.arguments.includes(child as ts.Expression)) {
      const name = calleeName(p);
      if (name && CHOICE_CALLS.has(name)) return true;
    }
  }
  return false;
}

const where = (file: string, sf: ts.SourceFile, n: ts.Node): string => `${file}:${sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1}`;

describe("only src/ui/i18n.ts writes Arabic digits, and it reads the Numbers choice", () => {
  const files = sourceFiles();

  it("reads the app's sources", () => {
    const names = files.map((f) => f.file);
    for (const f of [FORMATTER, "src/main.ts", "src/render3d/hud.ts", "src/ui/screens/lobby.ts"]) expect(names).toContain(f);
  });

  it("no other number or date formatter (Intl, toLocaleString, an Arabic locale)", () => {
    const bad: string[] = [];
    for (const { file, sf } of files) {
      if (file === FORMATTER) continue;
      const visit = (n: ts.Node): void => {
        if (ts.isPropertyAccessExpression(n)) {
          const name = n.name.text;
          if (/^toLocale(Date|Time)?String$/.test(name)) bad.push(`${where(file, sf, n)}: .${name}()`);
          const readsDate = CALENDAR_READERS[file] !== undefined && name === "DateTimeFormat";
          if (ts.isIdentifier(n.expression) && n.expression.text === "Intl" && !readsDate) bad.push(`${where(file, sf, n)}: Intl.${name}`);
        }
        if ((ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) && /^ar(-[a-z]{2,4})?(-u-|$)|-u-nu-/i.test(n.text) && n.text !== "ar") {
          bad.push(`${where(file, sf, n)}: locale "${n.text}"`);
        }
        ts.forEachChild(n, visit);
      };
      visit(sf);
    }
    expect(bad).toEqual([]);
  });

  it("no hand-made Arabic digit (a character code from ٠ to ٩ or ۰ to ۹)", () => {
    const bad: string[] = [];
    for (const { file, sf } of files) {
      if (file === FORMATTER || READERS[file]) continue;
      const visit = (n: ts.Node): void => {
        if (ts.isNumericLiteral(n)) {
          const v = Number(n.text.replace(/_/g, ""));
          if ((v >= 0x660 && v <= 0x669) || (v >= 0x6f0 && v <= 0x6f9)) bad.push(`${where(file, sf, n)}: ${n.text}`);
        }
        ts.forEachChild(n, visit);
      };
      visit(sf);
    }
    expect(bad).toEqual([]);
  });

  it("Arabic digits typed into a string go through tr() or localDigits() (or a table this file checks)", () => {
    const bad: string[] = [];
    for (const { file, sf } of files) {
      if (file === FORMATTER || READERS[file] || TABLES[file]) continue;
      const visit = (n: ts.Node): void => {
        const pieces = ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)
          ? [n.text]
          : ts.isTemplateExpression(n)
            ? [n.head.text, ...n.templateSpans.map((s) => s.literal.text)]
            : [];
        if (pieces.some((t) => ARABIC_NUMERAL.test(t)) && !underChoice(n) && !KEEP_ARABIC.has(`${file}: ${pieces.join("…")}`)) {
          bad.push(`${where(file, sf, n)}: ${JSON.stringify(pieces.join("…"))}`);
        }
        if (!ts.isTemplateExpression(n)) ts.forEachChild(n, visit);
        else n.templateSpans.forEach((s) => visit(s.expression));
      };
      visit(sf);
    }
    expect(bad).toEqual([]);
  });

  it("the sim's Arabic blurbs (with their numbers) are read through tr() or localDigits()", () => {
    const bad: string[] = [];
    for (const { file, sf } of files) {
      const visit = (n: ts.Node): void => {
        if (ts.isPropertyAccessExpression(n) && n.name.text === "blurbAr" && !underChoice(n)) bad.push(where(file, sf, n));
        ts.forEachChild(n, visit);
      };
      visit(sf);
    }
    expect(bad).toEqual([]);
  });

  it("its allowlists name files that exist and still need the entry", () => {
    const names = new Set(files.map((f) => f.file));
    for (const f of [...Object.keys(READERS), ...Object.keys(TABLES)]) expect(names, f).toContain(f);
    for (const k of KEEP_ARABIC) expect(names, k).toContain(k.slice(0, k.indexOf(": ")));
    const src = (f: string): string => files.find((x) => x.file === f)!.sf.text;
    for (const f of Object.keys(TABLES)) expect(src(f), f).toMatch(ARABIC_NUMERAL);
    // A calendar reader still reads with Intl, and only ever in Latin digits.
    for (const f of Object.keys(CALENDAR_READERS)) {
      expect(names, f).toContain(f);
      expect(src(f), f).toMatch(/new Intl\.DateTimeFormat\(/);
      expect(src(f), f).toMatch(/-nu-latn`/);
      expect(src(f), f).not.toMatch(/\.format\(|toLocale/);
    }
  });
});

describe("the guard catches what it is for", () => {
  it("a string with Arabic digits outside tr() is flagged; inside tr() it is not", () => {
    const sf = ts.createSourceFile("x.ts", 'a.textContent = "العب ٢٠ بطاقة"; b.textContent = tr("Play 20", "العب ٢٠");', ts.ScriptTarget.Latest, true);
    const found: string[] = [];
    const visit = (n: ts.Node): void => {
      if (ts.isStringLiteral(n) && ARABIC_NUMERAL.test(n.text)) found.push(underChoice(n) ? "ok" : "flagged");
      ts.forEachChild(n, visit);
    };
    visit(sf);
    expect(found).toEqual(["flagged", "ok"]);
  });

});
