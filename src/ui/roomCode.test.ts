/**
 * How a room code shows (S46): in the Golden Age the animal's picture, its
 * Arabic word and the number in the Numbers choice's digits, with the
 * Latin code small under it; in Classic the code as it was. Node tests run
 * the Golden Age edition.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { CODE_WORDS } from "../net/codewords";
import { CODE_WORD_AR, readRoomCode } from "../net/codeWordsAr";
import { cleanCode } from "../match/online";
import { installFakeDom } from "./fakeDom.testkit";
import { setPrefs } from "./prefs";
import { fillRoomCode, roomCodeShared, roomCodeText } from "./roomCode";
import { inviteText } from "./tutorialOverlay";
import editionGateSource from "./screens/editionGate.ts?raw";

const LRI = "\u2066";
const RLI = "\u2067";
const PDI = "\u2069";

afterEach(() => {
  setPrefs({ digits: "arabic" });
  vi.unstubAllGlobals();
});

describe("a room code in a sentence", () => {
  it("the Golden Age says the animal word and then the number, held right to left like the Share message", () => {
    expect(roomCodeText("LION498")).toBe(`${RLI}أسد ٤٩٨${PDI}`);
    setPrefs({ digits: "western" });
    expect(roomCodeText("LION498")).toBe(`${RLI}أسد 498${PDI}`);
    // The same order as the Share message, once the direction marks are gone.
    expect(roomCodeText("LION498").slice(1, -1)).toBe(roomCodeShared("LION498").split(" - ")[0]);
  });

  it("Classic, and codes without one of the twenty words, show the code itself", () => {
    expect(roomCodeText("LION498", false)).toBe("LION498");
    expect(roomCodeText("GOAT42")).toBe(`${LRI}GOAT٤٢${PDI}`);
    expect(roomCodeText("7KQ2MX")).toBe(`${LRI}٧KQ٢MX${PDI}`);
  });

  it("a Share message gives the word and number, then the Latin code a Classic friend can type", () => {
    expect(roomCodeShared("CAMEL007")).toBe("جمل ٠٠٧ - CAMEL007");
    expect(roomCodeShared("7KQ2MX")).toBe("7KQ2MX");
  });

  it("what a friend reads off the screen joins the same room", () => {
    for (const w of CODE_WORDS) {
      const code = `${w}123`;
      const said = roomCodeText(code).replace(/[\u2066-\u2069]/g, "");
      expect(readRoomCode(said), said).toBe(code);
      expect(readRoomCode(roomCodeShared(code).split(" - ")[0])).toBe(code);
      // The whole Share line, and the whole Share sentence, as a friend pastes them.
      expect(cleanCode(roomCodeShared(code)), roomCodeShared(code)).toBe(code);
      expect(cleanCode(`نازلني! الرمز ${roomCodeShared(code)}`)).toBe(code);
    }
  });

  it("the invite sheet and the first screen's joining line name the animal", () => {
    const [en, ar] = inviteText("HORSE042");
    expect(en).toContain("HORSE042");
    expect(ar).toContain(`مباراة ${RLI}حصان ٠٤٢${PDI}`);
    // The joining line is built from markup (no DOM test kit parses it): its source names the game by its code through roomCodeText.
    expect(editionGateSource).toMatch(/ar\.textContent = `جار\u064D الانضمام إلى مباراة \$\{roomCodeText\(code, true\)\}…`/);
  });
});

describe("the room code on the Play a friend screen", () => {
  it("the Golden Age: the picture, the word and the number on one line, the Latin code under them", () => {
    const doc = installFakeDom();
    const box = doc.createElement("div");
    fillRoomCode(box as unknown as HTMLElement, "WHALE315");
    expect(box.dataset.code).toBe("WHALE315");
    expect(box.classList.contains("room-code--ar")).toBe(true);
    const say = box.querySelector(".room-code__say")!;
    expect(say.innerHTML).toMatch(/<svg class="code-animal room-code__animal"/);
    expect(box.querySelector(".room-code__word")!.textContent).toBe("حوت");
    expect(box.querySelector(".room-code__num")!.textContent).toBe("٣١٥");
    // The word and its number sit in one group, so a narrow phone wraps them together.
    const words = say.querySelector(".room-code__words")!;
    expect(words.querySelector(".room-code__word")!.textContent).toBe("حوت");
    expect(words.querySelector(".room-code__num")!.textContent).toBe("٣١٥");
    expect(box.querySelector(".room-code__latin")!.textContent).toBe("WHALE315");
    expect(box.getAttribute("aria-label")).toBe("حوت ٣١٥، WHALE315");
  });

  it("under the 123 choice the number shows in 0-9; the Latin line is the same", () => {
    setPrefs({ digits: "western" });
    const doc = installFakeDom();
    const box = doc.createElement("div");
    fillRoomCode(box as unknown as HTMLElement, "WHALE315");
    expect(box.querySelector(".room-code__num")!.textContent).toBe("315");
    expect(box.querySelector(".room-code__latin")!.textContent).toBe("WHALE315");
  });

  it("Classic shows the code as before; a code without a word shows as itself", () => {
    const doc = installFakeDom();
    const box = doc.createElement("div");
    fillRoomCode(box as unknown as HTMLElement, "WHALE315", false);
    expect(box.textContent).toBe("WHALE315");
    expect(box.classList.contains("room-code--ar")).toBe(false);
    fillRoomCode(box as unknown as HTMLElement, "7KQ2MX");
    expect(box.textContent).toBe("٧KQ٢MX");
    expect(box.dataset.code).toBe("7KQ2MX");
  });

  it("every one of the twenty codes words shows with its own picture and word", () => {
    const doc = installFakeDom();
    const seen = new Set<string>();
    for (const w of CODE_WORDS) {
      const box = doc.createElement("div");
      fillRoomCode(box as unknown as HTMLElement, `${w}001`);
      expect(box.querySelector(".room-code__word")!.textContent).toBe(CODE_WORD_AR[w]);
      seen.add(box.querySelector(".room-code__say")!.innerHTML);
    }
    expect(seen.size).toBe(CODE_WORDS.length);
  });
});
