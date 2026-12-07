/**
 * Read-aloud (S53): only the tablet's own voices, in the edition's
 * language; buttons hide with none; exactly the words on screen; one
 * reading at a time; it stops when its line goes; the music dips under it;
 * never in a friend game's battle; off until a grown-up turns it on.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { installFakeDom, type FakeElement } from "./fakeDom.testkit";
import { MemStore, installFakeSpeech, localAr, localEn, netAr, netEn } from "./fakeSpeech.testkit";

type RA = typeof import("./readAloud");

/** A fresh page in `edition`, with read-aloud set to `mode` for the player playing now. */
async function load(edition: "normal" | "arabic", mode: "off" | "tap" | "auto" | null, extra: Record<string, string> = {}): Promise<{ ra: RA; store: MemStore }> {
  const store = new MemStore();
  store.setItem("cr-clone-arena-theme", edition);
  if (mode) store.setItem("cr-clone-read-aloud", mode);
  for (const [k, v] of Object.entries(extra)) store.setItem(k, v);
  vi.stubGlobal("localStorage", store);
  vi.stubGlobal("navigator", { language: edition === "arabic" ? "ar-SA" : "en-GB", onLine: true });
  vi.resetModules();
  const ra = await import("./readAloud");
  return { ra, store };
}

/** A line on the page, as a screen builds it. */
function line(text: string): FakeElement {
  const p = document.createElement("p") as unknown as FakeElement;
  p.textContent = text;
  document.body.appendChild(p as unknown as HTMLElement);
  return p;
}

function tap(b: Element | null): void {
  (b as unknown as FakeElement).click();
}

beforeEach(() => {
  vi.useFakeTimers();
  installFakeDom();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("which voice reads", () => {
  it("only a voice on the tablet, in the edition's language; never one that sends the words away", async () => {
    const { ra } = await load("normal", "tap");
    expect(ra.pickVoice([], "en")).toBeNull();
    expect(ra.pickVoice([netEn], "en")).toBeNull();
    expect(ra.pickVoice([netEn, localAr], "en")).toBeNull();
    expect(ra.pickVoice([netEn, localEn], "en")).toBe(localEn);
    expect(ra.pickVoice([netAr, localEn], "ar")).toBeNull();
    expect(ra.pickVoice([netAr, localAr, localEn], "ar")).toBe(localAr);
    // Language tags as tablets write them.
    const under = { name: "a", lang: "ar_EG", localService: true };
    expect(ra.pickVoice([under], "ar")).toBe(under);
    expect(ra.pickVoice([{ name: "b", lang: "arn-CL", localService: true }], "ar")).toBeNull();
    // A voice whose localService is not exactly true is not trusted.
    expect(ra.pickVoice([{ name: "c", lang: "en", localService: "yes" as unknown as boolean }], "en")).toBeNull();
  });

  it("among the tablet's voices: its own language tag first, then its default", async () => {
    const { ra } = await load("normal", "tap");
    const us = { name: "US", lang: "en-US", localService: true };
    const gb = { name: "GB", lang: "en-GB", localService: true };
    const def = { name: "AU", lang: "en-AU", localService: true, default: true };
    expect(ra.pickVoice([us, def, gb], "en", "en-gb")).toBe(gb);
    expect(ra.pickVoice([us, def, gb], "en", "en-nz")).toBe(def);
    expect(ra.pickVoice([us, gb], "en", "")).toBe(us);
  });

  it("the edition picks the language: English for Classic, Arabic for the Golden Age", async () => {
    let { ra } = await load("normal", "tap");
    installFakeSpeech([localAr]);
    expect(ra.editionLang()).toBe("en");
    expect(ra.voiceReady()).toBe(false);
    ({ ra } = await load("arabic", "tap"));
    installFakeSpeech([localAr]);
    expect(ra.editionLang()).toBe("ar");
    expect(ra.voiceReady()).toBe(true);
  });
});

describe("speaker buttons show and hide", () => {
  it("off (the default): no button at all, so every screen looks as before", async () => {
    const { ra } = await load("normal", null);
    installFakeSpeech([localEn]);
    expect(ra.readAloudMode()).toBe("off");
    expect(ra.speakerButton({ id: "x", read: () => ["Hi"] })).toBeNull();
  });

  it("no voices: the button is hidden and a tap says nothing", async () => {
    const { ra } = await load("normal", "tap");
    const synth = installFakeSpeech([]);
    const p = line("Drag the Knight to the glowing spot!");
    const b = ra.speakerButton({ id: "x", read: () => [p as unknown as Element] })!;
    expect(b.hidden).toBe(true);
    tap(b);
    expect(synth.spoken).toEqual([]);
  });

  it("only a voice that would send the words away: hidden, and nothing is ever spoken with it", async () => {
    const { ra } = await load("arabic", "auto");
    const synth = installFakeSpeech([netAr, netEn]);
    const p = line("اسحب الفارس إلى المكان المضيء!");
    const b = ra.speakerButton({ id: "x", read: () => [p as unknown as Element] })!;
    expect(b.hidden).toBe(true);
    tap(b);
    expect(ra.say(["كلمات"])).toBe(false);
    expect(ra.autoRead("tutorial", [p as unknown as Element])).toBe(false);
    expect(synth.spoken).toEqual([]);
  });

  it("a voice of the other language only: hidden", async () => {
    const { ra } = await load("arabic", "tap");
    installFakeSpeech([localEn]);
    const b = ra.speakerButton({ id: "x", read: () => ["أهلًا"] })!;
    expect(b.hidden).toBe(true);
  });

  it("a voice on the tablet: shown; and voices that arrive late show the buttons already on screen", async () => {
    const { ra } = await load("normal", "tap");
    const synth = installFakeSpeech([]);
    const b = ra.speakerButton({ id: "x", read: () => ["Hello"] })!;
    document.body.appendChild(b);
    expect(b.hidden).toBe(true);
    synth.voices = [netEn, localEn];
    ra.changed();
    expect(b.hidden).toBe(false);
    // The grown-up turns it off: the buttons on screen hide at once.
    ra.setReadAloudMode("off");
    expect(b.hidden).toBe(true);
  });

  it("the button names itself in the edition's language, and is never in a save", async () => {
    let { ra } = await load("normal", "tap");
    installFakeSpeech([localEn]);
    expect(ra.speakerButton({ id: "x", read: () => [] })!.getAttribute("aria-label")).toBe("Read aloud");
    ({ ra } = await load("arabic", "tap"));
    installFakeSpeech([localAr]);
    expect(ra.speakerButton({ id: "x", read: () => [] })!.getAttribute("aria-label")).toBe("اقرأ لي");
    const { saveKeyDef } = await import("../meta/saveKeys");
    expect(saveKeyDef(ra.READ_ALOUD_KEY)).toMatchObject({ cls: "device", perPlayer: true });
  });
});

describe("the words read are exactly the words on screen", () => {
  it("a tap reads its line's words, with the tablet's voice in its language", async () => {
    const { ra } = await load("normal", "tap");
    const synth = installFakeSpeech([netEn, localEn]);
    const p = line("Drag the Knight to the glowing spot!");
    const b = ra.speakerButton({ id: "tutorial", read: () => [p as unknown as Element] })!;
    document.body.appendChild(b);
    tap(b);
    expect(synth.said).toEqual(["Drag the Knight to the glowing spot!"]);
    expect(synth.spoken[0].voice).toBe(localEn);
    expect(synth.spoken[0].lang).toBe("en-GB");
    expect(b.getAttribute("aria-pressed")).toBe("true");
    synth.finish();
    expect(b.getAttribute("aria-pressed")).toBe("false");
  });

  it("leaves out pictures, hidden parts, decorations and the speaker itself; adds nothing", async () => {
    const { ra } = await load("normal", "tap");
    const box = document.createElement("div") as unknown as FakeElement;
    const head = document.createElement("b") as unknown as FakeElement;
    head.textContent = "Coach tip";
    const svg = document.createElement("svg") as unknown as FakeElement;
    svg.textContent = "crown picture";
    const deco = document.createElement("span") as unknown as FakeElement;
    deco.setAttribute("aria-hidden", "true");
    deco.textContent = "★";
    const hidden = document.createElement("span") as unknown as FakeElement;
    hidden.hidden = true;
    hidden.textContent = "secret";
    const br = document.createElement("br") as unknown as FakeElement;
    const say = document.createElement("button") as unknown as FakeElement;
    say.className = "ra-say";
    say.textContent = "Read aloud";
    box.append(svg, head, deco, br, "Defend first, then\n  attack!", hidden, say);
    expect(ra.wordsOf(box as unknown as Element)).toEqual(["Coach tip", "Defend first, then attack!"]);
    // Blocks are pieces too (a short pause between a title and its line).
    const card = document.createElement("section") as unknown as FakeElement;
    const h = document.createElement("h2") as unknown as FakeElement;
    h.textContent = "New: Sandbox!";
    const l = document.createElement("p") as unknown as FakeElement;
    l.textContent = "Try any card, with no winning or losing.";
    card.append(h, l);
    expect(ra.piecesOf([card as unknown as Element])).toEqual(["New: Sandbox!", "Try any card, with no winning or losing."]);
  });

  it("Golden Age numbers read as the Numbers choice shows them: ١٢٣, or 123", async () => {
    let { ra } = await load("arabic", "tap");
    let synth = installFakeSpeech([localAr]);
    const { tr, fmtNum } = await import("./i18n");
    let p = line(tr("", `أول فوز! +${fmtNum(30)} ذهب`));
    let b = ra.speakerButton({ id: "x", read: () => [p as unknown as Element] })!;
    tap(b);
    expect(synth.said).toEqual(["أول فوز! +٣٠ ذهب"]);

    ({ ra } = await load("arabic", "tap", { "cr-clone-settings": JSON.stringify({ v: 1, digits: "western" }) }));
    synth = installFakeSpeech([localAr]);
    const i18n = await import("./i18n");
    p = line(i18n.tr("", `أول فوز! +${i18n.fmtNum(30)} ذهب`));
    b = ra.speakerButton({ id: "x", read: () => [p as unknown as Element] })!;
    tap(b);
    expect(synth.said).toEqual(["أول فوز! +30 ذهب"]);
  });

  it("drops the invisible direction marks the screen puts around numbers (they are not words)", async () => {
    const { ra } = await load("arabic", "tap");
    expect(ra.spokenText("⁨١٢⁩ / ‏٢٠")).toBe("١٢ / ٢٠");
  });

  it("reads the words as they are at the tap, not as they were when the button was made", async () => {
    const { ra } = await load("normal", "tap");
    const synth = installFakeSpeech([localEn]);
    const p = line("Step one");
    const b = ra.speakerButton({ id: "x", read: () => [p as unknown as Element] })!;
    p.textContent = "Step two";
    tap(b);
    expect(synth.said).toEqual(["Step two"]);
  });
});

describe("one reading at a time, and it stops when it should", () => {
  it("a new reading stops the last; never two at once", async () => {
    const { ra } = await load("normal", "tap");
    const synth = installFakeSpeech([localEn]);
    expect(ra.say(["First line"])).toBe(true);
    expect(ra.say(["Second line"])).toBe(true);
    expect(synth.cancels).toBe(1);
    expect(synth.said).toEqual(["First line", "Second line"]);
    expect(synth.speaking?.text).toBe("Second line");
  });

  it("a second tap on the same button stops it", async () => {
    const { ra } = await load("normal", "tap");
    const synth = installFakeSpeech([localEn]);
    const b = ra.speakerButton({ id: "x", read: () => ["Hello there"] })!;
    document.body.appendChild(b);
    tap(b);
    expect(ra.isReading(b)).toBe(true);
    tap(b);
    expect(ra.isReading()).toBe(false);
    expect(synth.cancels).toBe(1);
    expect(synth.said).toEqual(["Hello there"]);
  });

  it("pieces follow one another; an old piece's end after a stop does nothing", async () => {
    const { ra } = await load("normal", "tap");
    const synth = installFakeSpeech([localEn]);
    ra.say(["Coach tip", "Defend first!"]);
    const first = synth.speaking!;
    synth.finish();
    expect(synth.said).toEqual(["Coach tip", "Defend first!"]);
    synth.finish();
    expect(ra.isReading()).toBe(false);
    first.onend?.({});
    expect(synth.said).toHaveLength(2);
  });

  it("the line's step changes: the reading stops and, with Auto, the new words are read", async () => {
    const { ra } = await load("normal", "auto");
    const synth = installFakeSpeech([localEn]);
    const coach = line("Tap the Knight card.");
    const voice = new ra.LineVoice("tutorial.coach");
    expect(voice.shown("step1", () => [coach as unknown as Element], coach as unknown as Element)).toBe(true);
    // The same words drawn again (the bubble moved): nothing new.
    expect(voice.shown("step1", () => [coach as unknown as Element])).toBe(false);
    coach.textContent = "Now drag it to the glow!";
    expect(voice.shown("step2", () => [coach as unknown as Element])).toBe(true);
    expect(synth.cancels).toBe(1);
    expect(synth.said).toEqual(["Tap the Knight card.", "Now drag it to the glow!"]);
  });

  it("with Tap to hear, a step change stops a tapped reading and reads nothing by itself", async () => {
    const { ra } = await load("normal", "tap");
    const synth = installFakeSpeech([localEn]);
    const coach = line("Tap the Knight card.");
    const voice = new ra.LineVoice("tutorial.coach");
    expect(voice.shown("step1", () => [coach as unknown as Element])).toBe(false);
    const b = ra.speakerButton({ id: "tutorial.coach", read: () => [coach as unknown as Element] })!;
    tap(b);
    expect(ra.isReading()).toBe(true);
    voice.shown("step2", () => [coach as unknown as Element]);
    expect(ra.isReading()).toBe(false);
    expect(synth.said).toEqual(["Tap the Knight card."]);
  });

  it("its line leaves the screen (a sheet closes): the reading stops", async () => {
    const { ra } = await load("normal", "tap");
    const synth = installFakeSpeech([localEn]);
    const sheet = document.createElement("div") as unknown as FakeElement;
    sheet.className = "ui-sheet is-open";
    document.body.appendChild(sheet as unknown as HTMLElement);
    const b = ra.speakerButton({ id: "card", read: () => ["A brave fighter."] })!;
    sheet.appendChild(b as unknown as FakeElement);
    tap(b);
    vi.advanceTimersByTime(ra.OWNER_CHECK_MS);
    expect(ra.isReading()).toBe(true);
    // The sheet starts to slide away: stop then, not once it is gone.
    sheet.classList.remove("is-open");
    vi.advanceTimersByTime(ra.OWNER_CHECK_MS);
    expect(ra.isReading()).toBe(false);
    expect(synth.cancels).toBe(1);
  });

  it("a piece that never says it ended is let go, and its timer does nothing once the page is gone", async () => {
    const { ra } = await load("normal", "tap");
    installFakeSpeech([localEn]);
    ra.say(["Hi"]);
    vi.advanceTimersByTime(2 * 110 + ra.PIECE_SPARE_MS);
    expect(ra.isReading()).toBe(false);
    ra.say(["Hello"]);
    vi.unstubAllGlobals();
    expect(() => vi.advanceTimersByTime(60_000)).not.toThrow();
  });
});

describe("the music dips while it reads", () => {
  it("down as the reading starts, back up when it ends or is stopped", async () => {
    const { ra } = await load("normal", "tap");
    const synth = installFakeSpeech([localEn]);
    const ducks: boolean[] = [];
    const off = ra.setReadAloudDuck((on) => ducks.push(on));
    ra.say(["One"]);
    expect(ducks).toEqual([true]);
    synth.finish();
    expect(ducks).toEqual([true, false]);
    ra.say(["Two"]);
    ra.stopReading();
    expect(ducks).toEqual([true, false, true, false]);
    // A new reading over an old one: the music never comes up in between for long (down, up, down).
    ra.say(["Three"]);
    ra.say(["Four"]);
    expect(ducks.slice(4)).toEqual([true, false, true]);
    off();
  });
});

describe("when it may read", () => {
  it("never during a friend game's battle", async () => {
    const { ra } = await load("normal", "auto");
    const synth = installFakeSpeech([localEn]);
    ra.say(["Before"]);
    ra.setReadAloudBlocked(true);
    expect(ra.isReading()).toBe(false);
    expect(ra.say(["During"])).toBe(false);
    expect(ra.autoRead("tutorial", ["During"])).toBe(false);
    const b = ra.speakerButton({ id: "x", read: () => ["During"] })!;
    tap(b);
    ra.setReadAloudBlocked(false);
    expect(ra.say(["After"])).toBe(true);
    expect(synth.said).toEqual(["Before", "After"]);
  });

  it("Auto reads by itself only with Auto, and not while the game is muted; a tap still reads", async () => {
    let { ra } = await load("normal", "tap");
    let synth = installFakeSpeech([localEn]);
    expect(ra.autoRead("tutorial", ["Tap the card."])).toBe(false);
    ({ ra } = await load("normal", "auto", { "cr-clone-settings": JSON.stringify({ v: 1, muted: true }) }));
    synth = installFakeSpeech([localEn]);
    expect(ra.autoRead("tutorial", ["Tap the card."])).toBe(false);
    expect(ra.say(["Tap the card."])).toBe(true);
    expect(synth.said).toEqual(["Tap the card."]);
  });

  it("an automatic reading never cuts off a line the child asked for", async () => {
    const { ra } = await load("normal", "auto");
    const synth = installFakeSpeech([localEn]);
    ra.say(["Asked for"]);
    expect(ra.autoRead("coach", ["By itself"])).toBe(false);
    expect(synth.said).toEqual(["Asked for"]);
  });

  it("not in a hidden tab", async () => {
    const { ra } = await load("normal", "tap");
    installFakeSpeech([localEn]);
    (document as unknown as { hidden: boolean }).hidden = true;
    expect(ra.say(["Hi"])).toBe(false);
  });

  it("Calm sound reads a little slower and softer; the main volume sets how loud, never silent on a tap", async () => {
    let { ra } = await load("normal", "tap");
    let synth = installFakeSpeech([localEn]);
    ra.say(["Hi"]);
    expect(synth.spoken[0]).toMatchObject({ rate: ra.SPEECH_RATE, volume: 1 });
    ({ ra } = await load("normal", "tap", { "cr-clone-settings": JSON.stringify({ v: 1, calmSound: true, master: 0 }) }));
    synth = installFakeSpeech([localEn]);
    ra.say(["Hi"]);
    expect(synth.spoken[0].rate).toBe(ra.CALM_RATE);
    expect(synth.spoken[0].volume).toBeCloseTo(ra.MIN_VOLUME * ra.CALM_VOLUME, 5);
  });
});

describe("the choice", () => {
  it("is each player's own key: off by default, and Off removes it", async () => {
    const { ra, store } = await load("normal", null);
    expect(ra.readAloudMode(store)).toBe("off");
    ra.setReadAloudMode("auto", store);
    expect(store.getItem("cr-clone-read-aloud")).toBe("auto");
    expect(ra.readAloudMode(store)).toBe("auto");
    ra.setReadAloudMode("off", store);
    expect(store.getItem("cr-clone-read-aloud")).toBeNull();
    store.setItem("cr-clone-read-aloud", "loud");
    expect(ra.readAloudMode(store)).toBe("off");
  });

  it("turning it off stops a reading at once", async () => {
    const { ra } = await load("normal", "tap");
    installFakeSpeech([localEn]);
    ra.say(["Hello"]);
    ra.setReadAloudMode("off");
    expect(ra.isReading()).toBe(false);
  });
});

describe("recorded lines (a seam for later)", () => {
  it("are empty today", async () => {
    const { ra } = await load("normal", "tap");
    expect(ra.RECORDED_LINES.size).toBe(0);
  });

  it("play only for a line whose words are exactly the recording's; otherwise the voice reads", async () => {
    const { ra } = await load("normal", "tap");
    const synth = installFakeSpeech([localEn]);
    const played: string[] = [];
    let end = (): void => undefined;
    const offPlayer = ra.useFilePlayer((file, _v, done) => {
      played.push(file);
      end = done;
      return () => undefined;
    });
    const offRec = ra.useRecordings(new Map([["en:tutorial.drag", { file: "voice/en/drag.mp3", words: "Drag the Knight!" }]]));
    ra.say(["Drag the Knight!"], { id: "tutorial.drag" });
    expect(played).toEqual(["voice/en/drag.mp3"]);
    expect(synth.spoken).toEqual([]);
    end();
    expect(ra.isReading()).toBe(false);
    // The words on screen changed: the old recording no longer fits, the voice reads.
    ra.say(["Drag the Giant!"], { id: "tutorial.drag" });
    expect(played).toHaveLength(1);
    expect(synth.said).toEqual(["Drag the Giant!"]);
    offRec();
    offPlayer();
  });

  it("with a recording for every piece, a line plays even on a tablet with no voice", async () => {
    const { ra } = await load("arabic", "tap");
    const synth = installFakeSpeech([netAr]);
    const played: string[] = [];
    const offPlayer = ra.useFilePlayer((file, _v, done) => {
      played.push(file);
      setTimeout(done, 10);
      return () => undefined;
    });
    const offRec = ra.useRecordings(new Map([["ar:hello", { file: "voice/ar/hello.mp3", words: "أهلًا" }]]));
    expect(ra.say(["أهلًا"], { id: "hello" })).toBe(true);
    expect(ra.say(["مرحبا"], { id: "other" })).toBe(false);
    expect(played).toEqual(["voice/ar/hello.mp3"]);
    expect(synth.spoken).toEqual([]);
    offRec();
    offPlayer();
  });
});

describe("a browser that speaks only after the first tap", () => {
  it("a lesson refused before it is read again on that tap, if it is still on screen", async () => {
    const { ra } = await load("normal", "auto");
    const synth = installFakeSpeech([localEn]);
    const coach = line("Tap the Knight card.");
    expect(ra.autoRead("tutorial.coach", [coach as unknown as Element], coach as unknown as Element)).toBe(true);
    // The browser refuses: no activation yet.
    synth.speaking!.onerror?.({ error: "not-allowed" });
    synth.speaking = null;
    expect(ra.isReading()).toBe(false);
    expect(ra.retryRefused()).toBe(true);
    expect(synth.said).toEqual(["Tap the Knight card.", "Tap the Knight card."]);
    // Only once.
    expect(ra.retryRefused()).toBe(false);
  });

  it("not when its line has gone, and not over another reading", async () => {
    const { ra } = await load("normal", "auto");
    const synth = installFakeSpeech([localEn]);
    const coach = line("Tap the Knight card.");
    ra.autoRead("tutorial.coach", [coach as unknown as Element], coach as unknown as Element);
    synth.speaking!.onerror?.({ error: "not-allowed" });
    coach.remove();
    expect(ra.retryRefused()).toBe(false);
    const again = line("Now the Giant!");
    ra.autoRead("tutorial.coach", [again as unknown as Element], again as unknown as Element);
    synth.speaking!.onerror?.({ error: "not-allowed" });
    synth.speaking = null;
    ra.say(["Asked for"]);
    expect(ra.retryRefused()).toBe(false);
    expect(synth.said).toEqual(["Tap the Knight card.", "Now the Giant!", "Asked for"]);
  });
});
