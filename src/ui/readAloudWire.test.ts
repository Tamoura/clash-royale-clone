/**
 * Read-aloud's wiring (S53): the Grown-ups corner row (Off / Tap to hear /
 * Auto for the player playing now, the no-voice line, the sample), and the
 * hooks that keep it quiet in a friend game's battle, stop it on a new
 * screen and lower the music (never under Music Off).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FakeEvent, installFakeDom, type FakeElement } from "./fakeDom.testkit";
import { MemStore, installFakeSpeech, localAr, localEn, netAr, netEn } from "./fakeSpeech.testkit";

let store: MemStore;

async function load(edition: "normal" | "arabic", seed: Record<string, string> = {}) {
  store = new MemStore();
  store.setItem("cr-clone-arena-theme", edition);
  for (const [k, v] of Object.entries(seed)) store.setItem(k, v);
  vi.stubGlobal("localStorage", store);
  vi.stubGlobal("sessionStorage", new MemStore());
  vi.stubGlobal("navigator", { language: edition === "arabic" ? "ar-SA" : "en-GB", onLine: true });
  vi.resetModules();
  const wire = await import("./readAloudWire");
  const ra = await import("./readAloud");
  const hooks = await import("../app/hooks");
  return { wire, ra, hooks };
}

const text = (el: FakeElement | null): string => el?.textContent ?? "";

beforeEach(() => {
  vi.useFakeTimers();
  installFakeDom();
  vi.stubGlobal("addEventListener", () => {});
  vi.stubGlobal("removeEventListener", () => {});
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("the Grown-ups corner row", () => {
  for (const edition of ["normal", "arabic"] as const) {
    it(`(${edition}) offers Off, Tap to hear and Auto, Off chosen, for the player playing now`, async () => {
      const { wire, ra } = await load(edition);
      installFakeSpeech(edition === "arabic" ? [localAr] : [localEn]);
      const g = wire.buildReadAloudGroup(store) as unknown as FakeElement;
      document.body.appendChild(g as unknown as HTMLElement);
      const opts = g.querySelectorAll(".ui-seg__opt");
      expect(opts.map((o) => o.textContent)).toEqual(
        edition === "arabic" ? ["إيقاف", "بالضغط", "تلقائي"] : ["Off", "Tap to hear", "Auto"],
      );
      expect(opts[0].getAttribute("aria-checked")).toBe("true");
      expect(text(g.querySelector(".v2-set-title"))).toBe(edition === "arabic" ? "القراءة بصوت عالٍ" : "Read aloud");
      // A voice is there: no "no voice" line, and the grown-up can hear a sample.
      expect((g.querySelector(".ra-none") as FakeElement).hidden).toBe(true);
      const sample = g.querySelector(".ra-say") as FakeElement;
      expect(sample.hidden).toBe(false);
      opts[2].click();
      expect(ra.readAloudMode()).toBe("auto");
      expect(store.getItem("cr-clone-read-aloud")).toBe("auto");
      opts[0].click();
      expect(store.getItem("cr-clone-read-aloud")).toBeNull();
    });

    it(`(${edition}) with no voice on the tablet for the edition: says so, and nothing can be heard`, async () => {
      const { wire } = await load(edition, { "cr-clone-read-aloud": "tap" });
      const synth = installFakeSpeech(edition === "arabic" ? [netAr, localEn] : [netEn, localAr]);
      const g = wire.buildReadAloudGroup(store) as unknown as FakeElement;
      document.body.appendChild(g as unknown as HTMLElement);
      const none = g.querySelector(".ra-none") as FakeElement;
      expect(none.hidden).toBe(false);
      expect(none.textContent).toBe(
        edition === "arabic"
          ? "لا يوجد على هذا الجهاز صوت عربي يعمل دون إنترنت، لذلك تبقى أزرار السماعة مخفية. يمكنكم إضافة صوت من إعدادات الجهاز."
          : "This tablet has no English voice that works without the internet, so the speaker buttons stay hidden. You can add one in the tablet's own settings.",
      );
      const sample = g.querySelector(".ra-say") as FakeElement;
      expect(sample.hidden).toBe(true);
      sample.click();
      expect(synth.spoken).toEqual([]);
      // The voice arrives (the tablet loaded it late): the line goes, the sample shows.
      synth.setVoices([edition === "arabic" ? localAr : localEn]);
      const { changed } = await import("./readAloud");
      changed();
      expect(none.hidden).toBe(true);
      expect(sample.hidden).toBe(false);
    });
  }

  it("the sample reads the row's own words, even with read-aloud still Off", async () => {
    const { wire } = await load("normal");
    const synth = installFakeSpeech([localEn]);
    const g = wire.buildReadAloudGroup(store) as unknown as FakeElement;
    document.body.appendChild(g as unknown as HTMLElement);
    (g.querySelector(".ra-say") as FakeElement).click();
    expect(synth.said).toEqual([wire.READ_ALOUD_WORDS.how[0]]);
  });

  // Round 10 review: "They never leave the tablet" promised more than the game
  // can know (it trusts what the tablet says about each voice).
  it("says only what the game can know about the voice, and how a grown-up can check", async () => {
    const { wire } = await load("normal");
    const [en, ar] = wire.READ_ALOUD_WORDS.how;
    expect(en).not.toMatch(/never/i);
    expect(en).toContain("the tablet says works without the internet");
    expect(en).toContain("flight mode");
    expect(ar).toContain("يقول الجهاز إنه يعمل دون إنترنت");
    expect(ar).toContain("وضع الطيران");
  });

  it("names the player it is for when the tablet has two players or more", async () => {
    const roster = { v: 1, gen: 1, active: "p2", next: 3, players: [{ id: "p1", crest: 0 }, { id: "p2", crest: 3 }] };
    const { wire } = await load("normal", { "cr-clone-players": JSON.stringify(roster) });
    installFakeSpeech([localEn]);
    const { badgeName } = await import("./screens/players");
    const g = wire.buildReadAloudGroup(store) as unknown as FakeElement;
    expect(text(g.querySelector(".ra-who"))).toBe(`For the player playing now: ${badgeName(3)}`);
    // One player: no name line.
    const one = await load("normal");
    expect((one.wire.buildReadAloudGroup(store) as unknown as FakeElement).querySelector(".ra-who")).toBeNull();
  });

  it("is in the corner once installed, after the corner's own groups", async () => {
    const { wire } = await load("arabic");
    installFakeSpeech([localAr]);
    const off = wire.installReadAloud();
    const { buildGrownUps } = await import("./screens/grownUps");
    const root = buildGrownUps(() => undefined) as unknown as FakeElement;
    const titles = root.querySelectorAll(".v2-set-title").map((t) => t.textContent);
    expect(titles.at(-1)).toBe("القراءة بصوت عالٍ");
    expect(titles.indexOf("المساعدة")).toBeLessThan(titles.length - 1);
    off();
    const again = buildGrownUps(() => undefined) as unknown as FakeElement;
    expect(again.querySelector(".ra-group")).toBeNull();
  });
});

describe("what keeps it quiet, and what stops it", () => {
  const battle = {} as never;
  const start = (online: boolean) => ({ kind: "ladder" as const, battle, mySide: "player" as const, online, replay: false });
  const end = (online: boolean) => ({
    kind: "ladder" as const,
    winner: "player" as const,
    mySide: "player" as const,
    myCrowns: 1,
    theirCrowns: 0,
    trophyDelta: 0,
    online,
    battle,
    replay: false,
    sandbox: false,
  });

  it("a friend game's battle: nothing reads from its start to its end", async () => {
    const { wire, ra, hooks } = await load("normal", { "cr-clone-read-aloud": "auto" });
    const synth = installFakeSpeech([localEn]);
    const off = wire.installReadAloud();
    hooks.emit("matchStart", start(true));
    expect(ra.say(["During the friend game"])).toBe(false);
    expect(ra.autoRead("tutorial.coach", ["During"])).toBe(false);
    // A screen over the battle (the deck picker) does not end the friend game.
    hooks.emit("screen", { id: "deck", sceneMode: "none" });
    expect(ra.say(["Still the friend game"])).toBe(false);
    hooks.emit("matchEnd", end(true));
    expect(ra.say(["After"])).toBe(true);
    // A solo battle reads as usual; Home after a friend game that never ended unblocks too.
    hooks.emit("matchStart", start(true));
    hooks.emit("screen", { id: "home", sceneMode: "diorama" });
    expect(ra.say(["Home"])).toBe(true);
    hooks.emit("matchStart", start(false));
    expect(ra.say(["Solo"])).toBe(true);
    expect(synth.said).toEqual(["After", "Home", "Solo"]);
    off();
  });

  it("a battle that ends, or a new screen, stops the reading", async () => {
    const { wire, ra, hooks } = await load("normal", { "cr-clone-read-aloud": "tap" });
    installFakeSpeech([localEn]);
    const off = wire.installReadAloud();
    ra.say(["A lesson"]);
    hooks.emit("matchEnd", end(false));
    expect(ra.isReading()).toBe(false);
    ra.say(["A card"]);
    hooks.emit("screen", { id: "collection", sceneMode: "none" });
    expect(ra.isReading()).toBe(false);
    off();
  });

  it("the music dips through the sound engine, and not at all under Music Off", async () => {
    const { wire, ra } = await load("normal", { "cr-clone-read-aloud": "tap" });
    const synth = installFakeSpeech([localEn]);
    const sound = await import("../audio/sound");
    const engine = { speechDuck: vi.fn() };
    vi.spyOn(sound, "existingSoundEngine").mockReturnValue(engine as never);
    const off = wire.installReadAloud();
    ra.say(["Hi"]);
    synth.finish();
    expect(engine.speechDuck.mock.calls).toEqual([
      [true, false],
      [false, false],
    ]);
    const { setPrefs } = await import("./prefs");
    setPrefs({ musicStyle: "off", calmSound: true });
    engine.speechDuck.mockClear();
    ra.say(["Hi"]);
    expect(engine.speechDuck).not.toHaveBeenCalledWith(true, expect.anything());
    off();
  });

  it("with Auto, the first tap opens the voice with an empty line (no words), once", async () => {
    const { wire } = await load("normal", { "cr-clone-read-aloud": "auto" });
    const synth = installFakeSpeech([netEn, localEn]);
    const listeners: ((e: unknown) => void)[] = [];
    vi.stubGlobal("addEventListener", (type: string, fn: (e: unknown) => void) => {
      if (type === "pointerdown") listeners.push(fn);
    });
    const off = wire.installReadAloud();
    expect(listeners).toHaveLength(1);
    listeners[0](new FakeEvent("pointerdown"));
    expect(synth.spoken).toHaveLength(1);
    expect(synth.spoken[0]).toMatchObject({ text: "", voice: localEn, volume: 0 });
    synth.voices = [netEn];
    expect(wire.openVoice()).toBe(false);
    off();
  });

  it("in a friend game's battle a tap sends nothing, not even the silent line; the first tap after it does", async () => {
    const { wire, hooks } = await load("normal", { "cr-clone-read-aloud": "auto" });
    const synth = installFakeSpeech([localEn]);
    const listeners: ((e: unknown) => void)[] = [];
    vi.stubGlobal("addEventListener", (type: string, fn: (e: unknown) => void) => {
      if (type === "pointerdown") listeners.push(fn);
    });
    const off = wire.installReadAloud();
    hooks.emit("matchStart", start(true));
    listeners.forEach((fn) => fn(new FakeEvent("pointerdown")));
    expect(synth.spoken).toEqual([]);
    hooks.emit("matchEnd", end(true));
    listeners.forEach((fn) => fn(new FakeEvent("pointerdown")));
    expect(synth.spoken).toHaveLength(1);
    expect(synth.spoken[0]).toMatchObject({ text: "", volume: 0 });
    off();
  });

  // A reading started by itself with no line tied to it (the 300 ms look
  // at its line cannot stop it): the tablet switched away, or the page
  // closing, stops it at once and the music comes back up.
  for (const how of ["visibilitychange", "pagehide"] as const) {
    it(`a ${how === "pagehide" ? "page that goes away" : "hidden tab"} stops a reading at once, and the music comes back up`, async () => {
      const { wire, ra } = await load("normal", { "cr-clone-read-aloud": "auto" });
      const synth = installFakeSpeech([localEn]);
      const sound = await import("../audio/sound");
      const engine = { speechDuck: vi.fn() };
      vi.spyOn(sound, "existingSoundEngine").mockReturnValue(engine as never);
      const win = new Map<string, ((e: unknown) => void)[]>();
      vi.stubGlobal("addEventListener", (type: string, fn: (e: unknown) => void) => win.set(type, [...(win.get(type) ?? []), fn]));
      const off = wire.installReadAloud();
      expect(ra.autoRead("coach.tip", ["A tip read by itself, with no line tied to it."])).toBe(true);
      expect(ra.isReading()).toBe(true);
      const cancels = synth.cancels;
      if (how === "visibilitychange") {
        (document as unknown as { hidden: boolean }).hidden = true;
        document.dispatchEvent(new FakeEvent("visibilitychange") as unknown as Event);
      } else for (const fn of win.get("pagehide") ?? []) fn(new FakeEvent("pagehide"));
      expect(ra.isReading()).toBe(false);
      expect(synth.cancels).toBeGreaterThan(cancels);
      expect(engine.speechDuck.mock.calls.at(-1)).toEqual([false, false]);
      off();
    });
  }

  it("a tab that is shown again (not hidden) keeps reading", async () => {
    const { wire, ra } = await load("normal", { "cr-clone-read-aloud": "tap" });
    installFakeSpeech([localEn]);
    const off = wire.installReadAloud();
    ra.say(["Still here"]);
    (document as unknown as { hidden: boolean }).hidden = false;
    document.dispatchEvent(new FakeEvent("visibilitychange") as unknown as Event);
    expect(ra.isReading()).toBe(true);
    off();
  });
});
