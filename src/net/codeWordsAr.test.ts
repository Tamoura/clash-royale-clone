/**
 * Room codes an Arabic reader can say and type (S46): every code word has
 * one Arabic twin, every spelling a child may type reads back as the same
 * Latin code, and nothing about the codes the game server makes changes.
 */
// @ts-expect-error -- "node:fs" has no type declarations here; Vitest runs in Node.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CODE_NUMBER_DIGITS, CODE_WORDS, RETIRED_CODE_WORDS, makeCodeGen, normalizeCode } from "./codewords";
import {
  CODE_WORD_AR,
  CODE_WORD_AR_ALSO,
  codeParts,
  codeWordFromArabic,
  foldArabic,
  hasArabicLetter,
  readArabicCode,
  readRoomCode,
  sharedCode,
} from "./codeWordsAr";
import { mulberry32 } from "./session";

const ROOT = decodeURIComponent(new URL("../../", import.meta.url).pathname);
const AR = "٠١٢٣٤٥٦٧٨٩";
const FA = "۰۱۲۳۴۵۶۷۸۹";
const arabicDigits = (n: string): string => n.replace(/[0-9]/g, (d) => AR[Number(d)]);
const persianDigits = (n: string): string => n.replace(/[0-9]/g, (d) => FA[Number(d)]);

describe("the Arabic twins", () => {
  it("every one of the twenty code words has one, and no two are the same", () => {
    expect(Object.keys(CODE_WORD_AR).sort()).toEqual([...CODE_WORDS].sort());
    const folded = CODE_WORDS.map((w) => foldArabic(CODE_WORD_AR[w]));
    expect(new Set(folded).size).toBe(CODE_WORDS.length);
  });

  it("each twin, and each extra word, reads back as exactly its own code word", () => {
    for (const w of CODE_WORDS) expect(codeWordFromArabic(CODE_WORD_AR[w]), w).toBe(w);
    for (const [ar, w] of Object.entries(CODE_WORD_AR_ALSO)) expect(codeWordFromArabic(ar), ar).toBe(w);
    // No extra word is spelt like another animal's twin.
    const twins = new Map(CODE_WORDS.map((w) => [foldArabic(CODE_WORD_AR[w]), w]));
    for (const [ar, w] of Object.entries(CODE_WORD_AR_ALSO)) {
      const clash = twins.get(foldArabic(ar));
      expect(clash === undefined || clash === w, ar).toBe(true);
    }
  });

  it("uses the friendly words: crab is سلطعون, never the word that also names an illness", () => {
    expect(CODE_WORD_AR.CRAB).toBe("سلطعون");
    const all = [...Object.values(CODE_WORD_AR), ...Object.keys(CODE_WORD_AR_ALSO)].map(foldArabic);
    expect(all).not.toContain(foldArabic("سرطان"));
    // The words a child might hear as an insult or a bad omen are not codes at all.
    for (const bad of ["بغل", "تيس", "بومة", "حمار", "كلب", "خنزير", "غراب", "قرد"]) {
      expect(codeWordFromArabic(bad), bad).toBeNull();
    }
    expect(CODE_WORD_AR.LION).toBe("أسد");
    expect(CODE_WORD_AR.CAMEL).toBe("جمل");
    expect(CODE_WORD_AR.HAWK).toBe("صقر");
    expect(CODE_WORD_AR.HORSE).toBe("حصان");
    expect(CODE_WORD_AR.DEER).toBe("غزال");
  });

  it("are plain Arabic words: no Latin letters, no digits", () => {
    for (const w of CODE_WORDS) {
      expect(CODE_WORD_AR[w]).not.toMatch(/[A-Za-z0-9٠-٩]/);
      expect(hasArabicLetter(CODE_WORD_AR[w])).toBe(true);
    }
  });
});

describe("the code box reads every spelling as the same Latin code", () => {
  it("every word, every number, round-trips: shown in Arabic, typed back, the same code", () => {
    const gen = makeCodeGen(mulberry32(46));
    for (let i = 0; i < 400; i++) {
      const code = gen();
      const { word, rest } = codeParts(code);
      expect(word).not.toBeNull();
      const ar = CODE_WORD_AR[word!];
      for (const typed of [`${ar} ${arabicDigits(rest)}`, `${ar}${rest}`, `${arabicDigits(rest)} ${ar}`, `ال${ar} ${persianDigits(rest)}`]) {
        expect(readRoomCode(typed), typed).toBe(code);
      }
    }
  });

  it("all twenty words, with each kind of digit", () => {
    for (const w of CODE_WORDS) {
      const ar = CODE_WORD_AR[w];
      expect(readArabicCode(`${ar} ٤٩٨`)).toBe(`${w}498`);
      expect(readArabicCode(`${ar} 498`)).toBe(`${w}498`);
      expect(readArabicCode(`${ar} ۴۹۸`)).toBe(`${w}498`);
      expect(readArabicCode(`${ar}٠٤٢`)).toBe(`${w}042`);
    }
  });

  it("with or without ال, and ال typed apart", () => {
    expect(readArabicCode("الأسد ٤٩٨")).toBe("LION498");
    expect(readArabicCode("ال أسد ٤٩٨")).toBe("LION498");
    expect(readArabicCode("الجمل 120")).toBe("CAMEL120");
    expect(readArabicCode("السلطعون٧")).toBe("CRAB7");
  });

  it("with any alef or hamza form", () => {
    for (const lion of ["أسد", "اسد", "إسد", "آسد", "ٱسد"]) expect(readArabicCode(`${lion} ٤٩٨`), lion).toBe("LION498");
    // ذئب: hamza on its seat, the Gulf spelling ذيب, and a bare hamza seat.
    for (const wolf of ["ذئب", "ذيب", "ذىب"]) expect(readArabicCode(`${wolf} ١٢٣`), wolf).toBe("WOLF123");
  });

  it("with ة or ه at the end, and ى or ي", () => {
    for (const cat of ["قطة", "قطه", "قط\u0651ة"]) expect(readArabicCode(`${cat} ٥٥٥`), cat).toBe("CAT555");
    for (const seal of ["فقمة", "فقمه"]) expect(readArabicCode(`${seal} ١`), seal).toBe("SEAL1");
    expect(readArabicCode("ظبى ٣٣٣")).toBe("DEER333");
    expect(readArabicCode("ظبي ٣٣٣")).toBe("DEER333");
  });

  it("with a stretched letter (ـ) or vowel marks", () => {
    expect(readArabicCode("أســـــد ٤٩٨")).toBe("LION498");
    expect(readArabicCode("أ\u064Eس\u064Eد\u064C ٤٩٨")).toBe("LION498");
    expect(readArabicCode("ح\u0650ص\u064Eان\u064C ٠٠٧")).toBe("HORSE007");
    expect(readArabicCode("د\u064Fب\u064C\u0651 ٩٩")).toBe("BEAR99");
  });

  it("with or without a space, a dash, or other marks between the word and the number", () => {
    for (const t of ["أسد٤٩٨", "أسد ٤٩٨", "أسد  ٤٩٨", "أسد-٤٩٨", "أسد_٤٩٨", "أسد، ٤٩٨", " أسد ٤٩٨ ", "أسد ٤ ٩ ٨"]) {
      expect(readArabicCode(t), t).toBe("LION498");
    }
  });

  it("with the number before the word (an Arabic reader may read it first)", () => {
    expect(readArabicCode("٤٩٨ أسد")).toBe("LION498");
    expect(readArabicCode("498أسد")).toBe("LION498");
  });

  it("from the presentation forms some keyboards and pastes send, and with direction marks", () => {
    expect(readArabicCode("\uFE83\uFEB4\uFEAA ٤٩٨")).toBe("LION498"); // أسد in presentation forms
    expect(readArabicCode("\u2067أسد\u2069 \u200F٤٩٨")).toBe("LION498");
  });

  it("everyday Gulf words for the same animals", () => {
    expect(readArabicCode("بعير ١٠")).toBe("CAMEL10");
    expect(readArabicCode("بس\u0651ة ٢٠")).toBe("CAT20");
    expect(readArabicCode("قطو ٢٠")).toBe("CAT20");
    expect(readArabicCode("قبقب ٣٠")).toBe("CRAB30");
    expect(readArabicCode("حصني ٤٠")).toBe("FOX40");
    // Spellings a Gulf child may type: the feminine cat, the other cat word,
    // the feminine gazelle, a longer fox, and ظ slipped in for ض.
    expect(readArabicCode("قطوة ٢٠")).toBe("CAT20");
    expect(readArabicCode("قطوه ٢٠")).toBe("CAT20");
    expect(readArabicCode("البزون ٢٠")).toBe("CAT20");
    expect(readArabicCode("غزالة ٥٠")).toBe("DEER50");
    expect(readArabicCode("غزاله ٥٠")).toBe("DEER50");
    expect(readArabicCode("الحصيني ٤٠")).toBe("FOX40");
    expect(readArabicCode("ظفدع ٦٠")).toBe("FROG60");
  });

  it("refuses what is not one known word and one number", () => {
    expect(readArabicCode("")).toBeNull();
    expect(readArabicCode("٤٩٨")).toBeNull(); // digits alone: the Latin rules
    expect(readArabicCode("LION ٤٩٨")).toBeNull(); // a Latin word: the Latin rules
    expect(readArabicCode("مرحبا ٤٩٨")).toBeNull(); // not an animal on the list
    expect(readArabicCode("أسد نمر ٤٩٨")).toBeNull(); // two words
    expect(readArabicCode("١٢ أسد ٤٩٨")).toBeNull(); // numbers on both sides
    expect(readArabicCode("أ س د ٤٩٨")).toBeNull(); // the word in pieces
  });

  it("Arabic letters that are not one of the words read as nothing, so no number is sent alone", () => {
    expect(readRoomCode("مرحبا ٤٩٨")).toBe("");
    expect(readRoomCode("أ س د ٤٩٨")).toBe("");
    expect(readRoomCode("٤٩٨")).toBe("498"); // digits alone: the Latin rules, as before
  });

  it("a word alone reads as the bare word, like a Latin one does", () => {
    expect(readArabicCode("أسد")).toBe("LION");
    expect(normalizeCode("lion")).toBe("LION");
  });
});

describe("the Share message pasted whole joins its game (S46)", () => {
  const shared = (code: string, digits: (n: string) => string = arabicDigits): string => {
    const word = CODE_WORDS.find((w) => code.startsWith(w))!;
    return `${CODE_WORD_AR[word]} ${digits(code.slice(word.length))} - ${code}`;
  };

  it("the word, the number and the Latin code, for every code word", () => {
    for (const w of CODE_WORDS) {
      for (const n of ["000", "498", "526"]) {
        const code = `${w}${n}`;
        expect(readRoomCode(shared(code)), code).toBe(code);
        expect(readRoomCode(shared(code, (x) => x)), `${code} in 123`).toBe(code);
        // The whole sentence, with its first words and the link after it.
        expect(readRoomCode(`نازلني! الرمز ${shared(code)}`), code).toBe(code);
        expect(sharedCode(`نازلني! الرمز ${shared(code)} https://example.test/game/?join=${code}`), code).toBe(code);
      }
    }
  });

  it("the Classic Share message and a bare link give their code too", () => {
    expect(sharedCode("Battle me! Code LION498")).toBe("LION498");
    expect(sharedCode("https://example.test/game/?join=WOLF526")).toBe("WOLF526");
    expect(sharedCode("Battle me! Code GOAT42")).toBe("GOAT42"); // a retired word still joins
  });

  it("a mixed-up message never joins the wrong game", () => {
    expect(readRoomCode("ذئب ٥٢٦ - LION526")).toBe(""); // another animal
    expect(readRoomCode("أسد ٤٩٩ - LION498")).toBe(""); // another number beside the word
    expect(readRoomCode("٤٩٩ أسد - LION498")).toBe("");
    expect(sharedCode("LION498 WOLF526")).toBeNull(); // two codes
    expect(sharedCode("نازلني!")).toBeNull(); // no code at all
    expect(readRoomCode("مرحبا LION 498")).toBe(""); // a word and a number apart are not a code
  });

  it("the text without Arabic letters keeps the old Latin rules", () => {
    expect(readRoomCode("lion-498")).toBe("LION498");
    expect(readRoomCode("LION4O8")).toBe("LION408");
  });
});

describe("nothing the game server sees changes", () => {
  it("readRoomCode leaves every Latin code to the old rules, so every older code still joins", () => {
    const gen = makeCodeGen(mulberry32(81));
    for (let i = 0; i < 200; i++) {
      const c = gen();
      expect(readRoomCode(c)).toBe(c);
      expect(readRoomCode(c.toLowerCase())).toBe(c);
      expect(readRoomCode(arabicDigits(c))).toBe(c);
    }
    // Every retired word (codes made before they were retired) and two-digit codes.
    for (const w of RETIRED_CODE_WORDS) expect(readRoomCode(`${w.toLowerCase()}-42`)).toBe(`${w}42`);
    expect(readRoomCode("carp-86 ")).toBe("CARP86");
    expect(readRoomCode("lion4o")).toBe("LION40");
    expect(readRoomCode("7kq-2mx")).toBe("7KQ2MX");
  });

  it("the number of codes stays 20,000: twenty words, three digits", () => {
    expect(CODE_WORDS.length * 10 ** CODE_NUMBER_DIGITS).toBe(20_000);
    // Every Arabic spelling lands on one of the same 20,000 codes: never a new one.
    for (const w of CODE_WORDS) expect(CODE_WORDS).toContain(codeWordFromArabic(CODE_WORD_AR[w]));
  });

  it("the game server never loads the Arabic words: it imports the Latin list only", () => {
    const relay = readFileSync(`${ROOT}server/relay.ts`, "utf8") as string;
    expect(relay).toMatch(/from "\.\.\/src\/net\/codewords"/);
    expect(relay).not.toMatch(/codeWordsAr/);
    const rooms = readFileSync(`${ROOT}src/net/rooms.ts`, "utf8") as string;
    expect(rooms).not.toMatch(/codeWordsAr/);
  });
});

describe("codeParts", () => {
  it("splits a code into its word and number; a code without one of the twenty words stays whole", () => {
    expect(codeParts("LION498")).toEqual({ word: "LION", rest: "498" });
    expect(codeParts("FOX07")).toEqual({ word: "FOX", rest: "07" });
    expect(codeParts("GOAT42")).toEqual({ word: null, rest: "GOAT42" });
    expect(codeParts("7KQ2MX")).toEqual({ word: null, rest: "7KQ2MX" });
  });
});
