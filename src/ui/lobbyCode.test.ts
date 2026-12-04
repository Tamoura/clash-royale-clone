import { describe, expect, it } from "vitest";
import { CODE_DIGITS, CODE_WORDS, RETIRED_CODE_WORDS, makeCodeGen, normalizeCode } from "../net/codewords";
import { CODE_PATTERN } from "../net/validate";
import { mulberry32 } from "../net/session";
import { cleanCode, opponentDisplayName, opponentFallbackName } from "../match/online";
import { NICK_COUNT, NO_NICK } from "../net/nicknames";
import { nicknameIn } from "./nickname";
import { CODE_BOX_CHARS, codeBoxEcho, pastedCode, sanitizeCode } from "./screens/lobby";
import { CODE_WORD_AR } from "../net/codeWordsAr";

describe("lobby code sanitizer", () => {
  it("drops dashes, spaces and case: 'carp-86 ' joins CARP86", () => {
    expect(sanitizeCode("carp-86 ")).toBe("CARP86");
    expect(sanitizeCode("lion-42 ")).toBe("LION42");
    expect(sanitizeCode(" Lion 42")).toBe("LION42");
    expect(sanitizeCode("w.a.s.p_94!")).toBe("WASP94");
    expect(sanitizeCode("")).toBe("");
  });

  it("reads O as 0 and I as 1 in the number, never in the word", () => {
    expect(CODE_DIGITS).not.toMatch(/[OI]/);
    expect(sanitizeCode("lion4o")).toBe("LION40");
    expect(sanitizeCode("LIONIO")).toBe("LION10");
    expect(sanitizeCode("fox-o7")).toBe("FOX07");
    // The words themselves keep their letters (LION, HORSE, DOVE, and the
    // retired GOAT, MOLE, TOAD, OWL… that older codes still use).
    for (const w of [...CODE_WORDS, ...RETIRED_CODE_WORDS]) expect(sanitizeCode(w.toLowerCase())).toBe(w);
  });

  it("reads Arabic-Indic and Eastern Arabic digits as the code's digits", () => {
    expect(sanitizeCode("LION٤٩٨")).toBe("LION498");
    expect(sanitizeCode("lion ٠٤٢")).toBe("LION042");
    expect(sanitizeCode("LION۴۹۸")).toBe("LION498"); // Persian/Urdu keyboards
    expect(sanitizeCode("carp-٨٦")).toBe("CARP86");
    expect(sanitizeCode("LION4٩8")).toBe("LION498"); // mixed keyboards
    expect(cleanCode("WASP٩٤")).toBe("WASP94");
    expect(cleanCode("?join=LION٤٩٨".slice(6))).toBe("LION498");
    // Every digit maps to its own value, and nothing else changes.
    for (let d = 0; d <= 9; d++) {
      expect(normalizeCode(`FOX${String.fromCharCode(0x0660 + d)}`)).toBe(`FOX${d}`);
      expect(normalizeCode(`FOX${String.fromCharCode(0x06f0 + d)}`)).toBe(`FOX${d}`);
    }
    // Changed on purpose (S46): an Arabic word is kept as typed while it is
    // written (it used to be dropped), and Join reads it as the Latin code.
    expect(sanitizeCode("أسد٤٩٨")).toBe("أسد٤٩٨");
    expect(cleanCode("أسد٤٩٨")).toBe("LION498");
  });

  it("keeps Arabic typing as typed, without markup, up to the box's size", () => {
    expect(sanitizeCode("الأسد ٤٩٨")).toBe("الأسد ٤٩٨");
    expect(sanitizeCode("أسد<b>٤٩٨")).toBe("أسدb٤٩٨");
    expect(Array.from(sanitizeCode("أ".repeat(40))).length).toBe(CODE_BOX_CHARS);
  });

  it("Join and invite links read the Arabic word as the Latin code, before anything is sent", () => {
    expect(cleanCode("أسد ٤٩٨")).toBe("LION498");
    expect(cleanCode("الأسد 498")).toBe("LION498");
    expect(cleanCode("٤٩٨ أسد")).toBe("LION498");
    expect(cleanCode("سلطعون ٠٠٧")).toBe("CRAB007");
    // ?join= with the Arabic word, as a link might carry it once decoded.
    expect(cleanCode(new URLSearchParams("join=%D8%A3%D8%B3%D8%AF498").get("join"))).toBe("LION498");
    // Not an animal on the list: nothing is sent (the number alone would be a wasted guess).
    expect(cleanCode("مرحبا ٤٩٨")).toBeNull();
    expect(cleanCode("مرحبا")).toBeNull();
    // Markup is still refused, Arabic or not.
    expect(cleanCode("أسد<script>")).toBeNull();
    for (const w of CODE_WORDS) expect(CODE_PATTERN.test(cleanCode(`${CODE_WORD_AR[w]} ١٢٣`)!), w).toBe(true);
  });

  it("the Golden Age's code box says what it has read: the animal, its word and the number", () => {
    expect(codeBoxEcho("")).toBeNull();
    expect(codeBoxEcho("مرحبا")).toBeNull();
    const e = codeBoxEcho("الاسد ٤٩٨")!;
    expect(e.word).toBe("أسد");
    expect(e.number).toBe("٤٩٨");
    expect(e.svg).toMatch(/^<svg class="code-animal lobby-echo__animal"/);
    // A Latin code reads too.
    expect(codeBoxEcho("lion498")!.word).toBe("أسد");
    expect(codeBoxEcho("goat42")).toBeNull(); // a retired word: no twin, nothing to echo
  });

  it("a whole Share message pasted in puts its code in the box; a short code pastes as it is", () => {
    // Longer than the box, which would cut it before the code: the code goes in.
    const golden = "نازلني! الرمز ذئب ٥٢٦ - WOLF526 https://example.test/game/?join=WOLF526";
    expect(golden.length).toBeGreaterThan(CODE_BOX_CHARS);
    expect(pastedCode(golden)).toBe("WOLF526");
    expect(pastedCode("Battle me! Code LION498 https://example.test/game/?join=LION498")).toBe("LION498");
    // What fits and already reads pastes as it is (the box shows the animal it read).
    expect(pastedCode("ذئب ٥٢٦ - WOLF526")).toBeNull();
    expect(codeBoxEcho("ذئب ٥٢٦ - WOLF526")?.word).toBe(CODE_WORD_AR.WOLF);
    expect(pastedCode("lion-498")).toBeNull();
    // A message with no one code pastes as it is too.
    expect(pastedCode("نازلني! تعال نلعب الآن يا صديقي العزيز")).toBeNull();
    expect(pastedCode("ذئب ٥٢٦ - LION526 and a long tail of words")).toBeNull();
  });

  it("an Arabic-digit code joins the same room as the Latin one (the relay sees one code)", () => {
    const gen = makeCodeGen(mulberry32(11));
    for (let i = 0; i < 200; i++) {
      const c = gen();
      const arabic = c.replace(/[0-9]/g, (d) => "٠١٢٣٤٥٦٧٨٩"[Number(d)]);
      expect(cleanCode(arabic)).toBe(c);
      expect(CODE_PATTERN.test(cleanCode(arabic)!)).toBe(true);
    }
  });

  it("leaves codes without a word alone (base32 has no O or I anyway)", () => {
    expect(sanitizeCode("7kq-2mx")).toBe("7KQ2MX");
    expect(sanitizeCode("r00io")).toBe("R00IO");
  });

  it("keeps every generated code unchanged", () => {
    const gen = makeCodeGen(mulberry32(3));
    for (let i = 0; i < 300; i++) {
      const c = gen();
      expect(normalizeCode(c)).toBe(c);
      expect(sanitizeCode(c.toLowerCase().replace(/(\d)/, "-$1"))).toBe(c);
    }
  });

  it("invite links and the join button use the same rules", () => {
    expect(cleanCode("carp-86 ")).toBe("CARP86");
    expect(cleanCode("lion4o")).toBe("LION40");
    expect(cleanCode("--")).toBeNull();
    expect(cleanCode(null)).toBeNull();
    expect(cleanCode("x".repeat(13))).toBeNull();
  });

  it("refuses markup in a link instead of stripping it into a code", () => {
    expect(cleanCode("<script>")).toBeNull();
    expect(cleanCode("LION42\"onload=x")).toBeNull();
    expect(cleanCode("a/b/c")).toBeNull();
    expect(cleanCode(" Lion 42 ")).toBe("LION42");
    expect(cleanCode("w.a.s.p_94")).toBe("WASP94");
  });
});

/**
 * The code rules as a page cached before the 3-digit change runs them
 * (2054fdb: src/net/codewords.ts normalizeCode, src/match/online.ts cleanCode,
 * and the lobby's code box with maxLength 12). Frozen here on purpose: a
 * kid with that old page must still be able to type a new code.
 */
const OLD_WORDS = ["LION", "BEAR", "WOLF", "FROG", "DEER", "GOAT", "HAWK", "SEAL", "CRAB", "LYNX", "MOLE", "TOAD", "DUCK", "FOX", "OWL", "PUMA", "MULE", "SWAN", "CARP", "WASP"];
function oldNormalize(raw: string): string {
  const up = raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const word = OLD_WORDS.find((w) => up.startsWith(w));
  if (!word) return up;
  const look: Record<string, string> = { O: "0", I: "1" };
  return word + up.slice(word.length).replace(/[A-Z]/g, (c) => (!"0123456789".includes(c) && look[c]) || c);
}
function oldClean(raw: string): string | null {
  if (/[<>"'`&\\/=;(){}]/.test(raw)) return null;
  const c = oldNormalize(raw);
  return /^[A-Z0-9]{3,12}$/.test(c) ? c : null;
}
const OLD_MAX_LENGTH = 12;

describe("three-digit room codes", () => {
  const gen = makeCodeGen(mulberry32(11));
  const codes = Array.from({ length: 400 }, gen);

  it("are what new rooms get (LION042, CAMEL042)", () => {
    for (const c of codes) expect(c).toMatch(/^[A-Z]{3,5}\d{3}$/);
    // The words that replaced retired ones (CAMEL for GOAT…) start with no
    // old word, so a page cached before the change leaves them as typed.
    for (const w of CODE_WORDS) {
      if (OLD_WORDS.includes(w)) continue;
      for (const old of OLD_WORDS) expect(w.startsWith(old), `${w} starts with ${old}`).toBe(false);
    }
    expect(codes.some((c) => !OLD_WORDS.some((w) => c.startsWith(w)))).toBe(true);
  });

  it("pass the code box, the Join button, invite links and the relay unchanged", () => {
    for (const c of codes) {
      expect(sanitizeCode(c)).toBe(c);
      expect(sanitizeCode(` ${c.toLowerCase().replace(/(\d)/, "-$1")} `)).toBe(c);
      expect(cleanCode(c)).toBe(c);
      expect(c.length).toBeLessThanOrEqual(12);
      expect(CODE_PATTERN.test(c)).toBe(true);
    }
    expect(sanitizeCode("lion-o4i")).toBe("LION041");
  });

  it("still work on a page cached before the change (old rules, 12-character box)", () => {
    for (const c of codes) {
      const typed = ` ${c.toLowerCase().replace(/(\d)/, "-$1")} `;
      expect(oldNormalize(typed)).toBe(c);
      expect(oldNormalize(typed).slice(0, OLD_MAX_LENGTH)).toBe(c);
      expect(oldClean(c)).toBe(c);
      expect(oldClean(typed)).toBe(c);
    }
  });

  it("old two-digit codes are still accepted everywhere (a room made just before an update)", () => {
    expect(sanitizeCode("lion-42")).toBe("LION42");
    expect(cleanCode("LION42")).toBe("LION42");
    expect(CODE_PATTERN.test("LION42")).toBe(true);
  });
});

describe("opponent names", () => {
  it("a quick-match stranger is 'Opponent', a friend's game says 'Friend'", () => {
    // Node tests run the Golden Age edition, so these are the Arabic words.
    expect(opponentFallbackName(true)).toBe("خصم");
    expect(opponentFallbackName(false)).toBe("صديق");
  });

  it("a friend is shown by their nickname in this edition's words, never anything typed", () => {
    // Node tests run the Golden Age edition: Arabic words and digits.
    expect(opponentDisplayName({ nick: 12 })).toBe(nicknameIn(12, true));
    expect(opponentDisplayName({ nick: 12 })).toMatch(/[٠-٩]$/);
    for (const bad of [null, undefined, { nick: NO_NICK }, { nick: NICK_COUNT }]) {
      expect(opponentDisplayName(bad)).toBe("صديق");
      expect(opponentDisplayName(bad, true)).toBe("خصم");
    }
  });
});
