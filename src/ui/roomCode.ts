/**
 * How a room code shows (S46). Classic shows the code as it is (LION498).
 * The Golden Age shows the animal's picture, its Arabic word and the
 * number in the Numbers choice's digits ("أسد ٤٩٨"), with the Latin code
 * small under it for a Classic friend. On the code card the code reads
 * left to right: the word on the left and the number on its right, like
 * LION and 498 in the Latin line under them. Inside an Arabic sentence,
 * where there is no Latin line to match, it reads as Arabic does, the word
 * first and the number after it ("أسد ٤٩٨"), as the Share message does.
 * The code box reads the number on either side, so either way gets in.
 *
 * Display only: what is copied, shared as a link or sent to the game
 * server is always the Latin code.
 */
import { CODE_WORD_AR, codeParts } from "../net/codeWordsAr";
import { ARABIC } from "../render3d/theme";
import { codeAnimalSvg } from "./codeAnimals";
import { codeDigits } from "./i18n";

/** Left-to-right (U+2066) and right-to-left (U+2067) isolates, closed by U+2069. */
const LRI = "\u2066";
const RLI = "\u2067";
const PDI = "\u2069";

/**
 * The code as words in a sentence. In Arabic text (`arabic`, the Golden
 * Age by default): "أسد ٤٩٨" held together right to left, the word first
 * and then the number, as the Share message reads; a code without one of
 * the twenty words (Latin letters) shows as itself, held left to right,
 * its digits in the choice's digits. In English text: the code.
 */
export function roomCodeText(code: string, arabic: boolean = ARABIC): string {
  if (!arabic) return code;
  const { word, rest } = codeParts(code);
  if (!word) return `${LRI}${codeDigits(code, true)}${PDI}`;
  return `${RLI}${CODE_WORD_AR[word]} ${codeDigits(rest, true)}${PDI}`;
}

/**
 * The code in a Share message from the Golden Age: the Arabic word and
 * number, then the Latin code a Classic friend can type ("أسد ٤٩٨ -
 * LION498"). Plain text, no direction marks: other apps show it.
 */
export function roomCodeShared(code: string): string {
  const { word, rest } = codeParts(code);
  if (!word) return code;
  return `${CODE_WORD_AR[word]} ${codeDigits(rest, true)} - ${code}`;
}

/**
 * Fill `box` with the code as the screen shows it: in the Golden Age the
 * picture, the Arabic word and the number on one line and the Latin code
 * small under it; in Classic the code alone (as before). The box's label
 * (for a screen reader) says the word and the number, then the Latin code.
 */
export function fillRoomCode(box: HTMLElement, code: string, arabic: boolean = ARABIC): void {
  box.dataset.code = code;
  const { word, rest } = codeParts(code);
  if (!arabic || !word) {
    box.classList.remove("room-code--ar");
    box.textContent = arabic ? codeDigits(code, true) : code;
    box.removeAttribute("aria-label");
    return;
  }
  box.classList.add("room-code--ar");
  const part = (tag: string, cls: string, text?: string): HTMLElement => {
    const e = document.createElement(tag);
    e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  };
  const say = part("span", "room-code__say");
  say.innerHTML = codeAnimalSvg(word, "room-code__animal");
  // The word and its number stay together; on a narrow phone they go under the picture.
  const words = part("span", "room-code__words");
  words.append(part("bdi", "room-code__word", CODE_WORD_AR[word]), part("bdi", "room-code__num", codeDigits(rest, true)));
  say.append(words);
  box.replaceChildren(say, part("bdi", "room-code__latin", code));
  box.setAttribute("aria-label", `${CODE_WORD_AR[word]} ${codeDigits(rest, true)}، ${code}`);
}
