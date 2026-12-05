/**
 * Waking the game server (S22), on the real Play a friend screen with a real
 * session and the real hub behind a stand-in WebSocket (net/memRelay.testkit):
 *
 * - opening the screen sends one plain request to the relay's /healthz, and
 *   nothing else: never at start-up, never with friend games off;
 * - a try that never reaches the server shows "Waking up the game server…"
 *   (never the red error), tries again by itself a little later each time
 *   for about 75 seconds, keeps the typed code, and stops on Cancel, on
 *   Play the bot, or when the screen closes;
 * - after that a calm line with Try again.
 *
 * The clock and every timer are fake: nothing here depends on the real time.
 */
// @ts-expect-error -- "node:fs" has no type declarations here; Vitest runs in Node.
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AppCtx } from "../../app/ctx";
import { HOST_DECK, MemRelay } from "../../net/memRelay.testkit";
import { installFakeDom, FakeElement as FE, FakeEvent, type FakeElement } from "../fakeDom.testkit";

vi.mock("../onlineOverlay", () => ({
  OnlineOverlay: class {
    attach(): void {}
    detach(): void {}
    resultLine(): null {
      return null;
    }
  },
  opponentLeftBanner: () => "",
}));

function memoryStorage(seed: Record<string, string>): Storage {
  const m = new Map(Object.entries(seed));
  return {
    get length() {
      return m.size;
    },
    clear: () => m.clear(),
    getItem: (k) => m.get(k) ?? null,
    key: (i) => [...m.keys()][i] ?? null,
    removeItem: (k) => void m.delete(k),
    setItem: (k, v) => void m.set(k, String(v)),
  };
}

interface Fetched {
  url: string;
  init: RequestInit | undefined;
}

async function setup(opts: { edition?: "normal" | "arabic"; online?: boolean } = {}) {
  vi.resetModules();
  const doc = installFakeDom();
  const store = memoryStorage({
    "cr-clone-arena-theme": opts.edition ?? "normal",
    "cr-clone-settings": JSON.stringify({ v: 1, playerName: "Mira", crest: 4 }),
    "cr-clone-grown-ups": JSON.stringify({ v: 1, online: opts.online ?? true, emoteMute: false, breakMinutes: 40 }),
  });
  vi.stubGlobal("localStorage", store);
  vi.stubGlobal("location", { search: "", protocol: "http:", hostname: "192.168.1.20", host: "192.168.1.20:3101", origin: "http://192.168.1.20:3101", pathname: "/", hash: "" });
  vi.stubGlobal("addEventListener", () => undefined);
  vi.stubGlobal("navigator", { onLine: true });
  const relay = new MemRelay();
  const sockets: string[] = [];
  vi.stubGlobal("WebSocket", function FakeWebSocket(url: string) {
    sockets.push(url);
    return relay.connect();
  });
  const fetched: Fetched[] = [];
  vi.stubGlobal("fetch", (url: string, init?: RequestInit) => {
    fetched.push({ url, init });
    return Promise.resolve({ ok: true });
  });
  const hooks = await import("../../app/hooks");
  const lobby = await import("./lobby");
  const root = doc.createElement("div");
  doc.body.appendChild(root);
  const ctx = {
    pickerRoot: root,
    meta: {
      gameMode: { id: "classic" },
      towerTroop: "princess",
      abilityChoice: "rally",
      playerDeck: [...HOST_DECK],
      profile: { owned: [...HOST_DECK] },
    },
    openHome: vi.fn(),
    showPicker: vi.fn(),
    openLobby: vi.fn(),
    openDeckPicker: vi.fn(),
    closeDeckPicker: vi.fn(),
    startLadder: vi.fn(),
  } as unknown as AppCtx;
  const q = (sel: string): FakeElement | null => root.querySelector(sel);
  const scene = {
    doc,
    root,
    relay,
    sockets,
    fetched,
    ctx,
    hooks,
    lobby,
    open: (code?: string) => lobby.openFriendLobby(ctx, [...HOST_DECK], code ? { code } : {}),
    line: () => q(".lobby-status__line")?.textContent ?? "",
    sub: () => {
      const s = q(".lobby-status__sub");
      return s && !s.hidden ? s.textContent : null;
    },
    tone: () => q(".lobby-status")?.dataset.tone,
    statusShown: () => !(q(".lobby-status")?.hidden ?? true),
    buttons: () => ((q(".lobby-status__actions")?.children ?? []) as FakeElement[]).map((b) => b.textContent),
    press: (label: string) => {
      const b = ((q(".lobby-status__actions")?.children ?? []) as FakeElement[]).find((x) => x.textContent === label);
      if (!b) throw new Error(`no button ${label}`);
      b.click();
    },
    panelHidden: () => q(".lobby-panel--friend")!.hidden,
    wakeArt: () => !q(".lobby-wake")!.hidden,
    stepsShown: () => !q(".lobby-steps")!.hidden,
    codeBox: () => q(".lobby-code-input") as unknown as { value: string },
    join: (code: string) => {
      (q(".lobby-code-input") as unknown as { value: string }).value = code;
      q(".lobby-join")!.dispatchEvent(new FakeEvent("submit"));
    },
  };
  return scene;
}

/** Let the stand-in sockets fail or open (they settle on a microtask), and the clock run on. */
async function wait(ms: number): Promise<void> {
  await vi.advanceTimersByTimeAsync(ms);
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "performance", "Date"] });
});
afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("waking the game server when Play a friend opens", () => {
  it("one plain GET to the relay's /healthz, carrying nothing, and no socket until the child taps", async () => {
    const s = await setup();
    expect(s.fetched).toEqual([]);
    s.open();
    expect(s.fetched).toHaveLength(1);
    expect(s.fetched[0].url).toBe("http://192.168.1.20:3110/healthz");
    expect(s.fetched[0].init).toEqual({ method: "GET", mode: "no-cors", cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer" });
    expect(s.fetched[0].init).not.toHaveProperty("body");
    expect(s.fetched[0].init).not.toHaveProperty("headers");
    expect(s.sockets).toEqual([]);
  });

  it("at most once a minute however often the screen opens", async () => {
    const s = await setup();
    s.open();
    await wait(30_000);
    s.open();
    expect(s.fetched).toHaveLength(1);
    await wait(31_000);
    s.open();
    expect(s.fetched).toHaveLength(2);
  });

  it("an invite link that opens the screen wakes it too (the join itself follows at once)", async () => {
    const s = await setup();
    s.relay.refuse = true;
    s.open("LION042");
    expect(s.fetched).toHaveLength(1);
    expect(s.sockets).toHaveLength(1);
  });

  it("with friend games off, nothing at all: no request, no socket", async () => {
    const s = await setup({ online: false });
    s.open();
    expect(s.fetched).toEqual([]);
    s.root.querySelector(".lobby-wide")!.click();
    await wait(10_000);
    expect(s.fetched).toEqual([]);
    expect(s.sockets).toEqual([]);
    const wake = await import("../../match/wakeUp");
    wake.resetWakeForTests();
    expect(wake.wakeServer({ relayUrl: "wss://relay.example/ws" })).toBe(false);
    expect(s.fetched).toEqual([]);
  });

  it("offline (the tablet knows it has no network): no request", async () => {
    const s = await setup();
    vi.stubGlobal("navigator", { onLine: false });
    s.open();
    expect(s.fetched).toEqual([]);
  });

  it("never at start-up: loading the app's online modules and handling a page with no invite sends nothing", async () => {
    const s = await setup();
    const online = await import("../../match/online");
    await import("../../match/wakeUp");
    online.handleJoinLink({ variant: "clash", openLobby: s.ctx.openLobby } as unknown as AppCtx);
    s.hooks.emit("screen", { id: "home", sceneMode: "diorama" });
    await wait(120_000);
    expect(s.fetched).toEqual([]);
    expect(s.sockets).toEqual([]);
  });

  it("the wake-up is called from the lobby only, inside the screen's opening (not at load)", () => {
    const ROOT = decodeURIComponent(new URL("../../../", import.meta.url).pathname);
    const lobby = readFileSync(`${ROOT}src/ui/screens/lobby.ts`, "utf8") as string;
    const main = readFileSync(`${ROOT}src/main.ts`, "utf8") as string;
    expect(lobby.match(/wakeServer\(/g)).toHaveLength(1);
    const opening = lobby.indexOf("export function openFriendLobby(");
    expect(opening).toBeGreaterThan(0);
    expect(lobby.indexOf("wakeServer(")).toBeGreaterThan(opening);
    expect(main).not.toMatch(/wakeServer|healthz/);
  });
});

describe("a try that never reaches the server, while it wakes", () => {
  it("Create a game: the gentle waking line, never the red box; tries again by itself, a little later each time", async () => {
    const s = await setup();
    s.relay.refuse = true;
    s.open();
    s.root.querySelector(".lobby-wide")!.click();
    await wait(0);
    expect(s.line()).toBe("Waking up the game server… this can take a minute.");
    expect(s.sub()).toBe("The game keeps trying by itself.");
    expect(s.tone()).toBe("waking");
    expect(s.wakeArt()).toBe(true);
    expect(s.stepsShown()).toBe(false);
    expect(s.panelHidden()).toBe(true);
    expect(s.buttons()).toEqual(["Play the bot while you wait", "Cancel"]);
    expect(s.root.querySelector(".lobby-status__actions")!.classList.contains("lobby-status__actions--stack")).toBe(true);
    // Tries at 0, 2, 5, 10, 18, 30, 45, 60 and 75 seconds, then a calm stop.
    expect(s.relay.connects).toHaveLength(1);
    const at: number[] = [0];
    let last = 1;
    for (let t = 500; t <= 90_000; t += 500) {
      await wait(500);
      if (s.relay.connects.length !== last) {
        at.push(t);
        last = s.relay.connects.length;
      }
      if (t < 75_000) {
        expect(s.tone(), `at ${t}`).toBe("waking");
        expect(s.line()).not.toMatch(/Couldn't reach/);
      }
    }
    expect(s.relay.connects).toHaveLength(9);
    expect(at).toEqual([0, 2000, 5000, 10_000, 18_000, 30_000, 45_000, 60_000, 75_000]);
    expect(s.tone()).toBe("calm");
    expect(s.line()).toBe("The game server is still waking up.");
    expect(s.sub()).toBe("Try again in a minute. A grown-up can check the Wi-Fi.");
    expect(s.buttons()).toEqual(["Try again", "Play the bot while you wait", "OK"]);
    expect(s.root.querySelector(".lobby-status")!.dataset.tone).not.toBe("error");
    // Nothing more by itself.
    await wait(120_000);
    expect(s.relay.connects).toHaveLength(9);
  });

  it("once the server is up, the next try gets a code and the waiting ends", async () => {
    const s = await setup();
    s.relay.refuse = true;
    s.open();
    s.root.querySelector(".lobby-wide")!.click();
    await wait(2000);
    await wait(3000);
    expect(s.relay.connects).toHaveLength(3);
    s.relay.refuse = false;
    await wait(5000);
    s.relay.pump();
    await wait(0);
    expect(s.relay.connects).toHaveLength(4);
    expect(s.tone()).toBe("busy");
    expect(s.line()).toBe("Waiting for your friend to join…");
    expect(s.stepsShown()).toBe(true);
    expect(s.wakeArt()).toBe(false);
    expect(s.root.querySelector(".lobby-code")!.dataset.code).toMatch(/^ROOM\d+$/);
    // No more tries now it is up.
    await wait(60_000);
    expect(s.relay.connects).toHaveLength(4);
  });

  it("joining: the typed code is kept and every try sends that code", async () => {
    const s = await setup({ edition: "arabic" });
    s.relay.refuse = true;
    s.open();
    s.join("أسد ٤٩٨");
    await wait(0);
    expect(s.line()).toBe("جارٍ إيقاظ خادم اللعبة… قد يستغرق هذا دقيقة.");
    expect(s.sub()).toBe("تواصل اللعبة المحاولة وحدها.");
    expect(s.buttons()).toEqual(["العب ضد الروبوت وأنت تنتظر", "إلغاء"]);
    await wait(2000);
    expect(s.relay.connects).toHaveLength(2);
    expect(s.codeBox().value).toBe("أسد ٤٩٨");
    // The server is up: the next try reaches it and asks for that code.
    const join = vi.spyOn(s.relay.hub, "join");
    s.relay.refuse = false;
    await wait(3000);
    s.relay.pump();
    await wait(0);
    expect(join).toHaveBeenCalledTimes(1);
    expect(join.mock.calls[0][1]).toBe("LION498");
    // The relay answered (no such room here): a real answer, so the waking is over.
    expect(s.tone()).toBe("error");
    expect(s.line()).toBe("لا توجد مباراة بهذا الرمز. تحقّق منه وحاول مجددًا.");
    expect(s.codeBox().value).toBe("أسد ٤٩٨");
    join.mockRestore();
  });

  it("Cancel stops the tries and brings the panel back with the code still in the box", async () => {
    const s = await setup();
    s.relay.refuse = true;
    s.open();
    s.join("LION042");
    await wait(0);
    s.press("Cancel");
    expect(s.statusShown()).toBe(false);
    expect(s.panelHidden()).toBe(false);
    expect(s.codeBox().value).toBe("LION042");
    await wait(120_000);
    expect(s.relay.connects).toHaveLength(1);
  });

  it("closing the screen stops the tries", async () => {
    const s = await setup();
    s.relay.refuse = true;
    s.open();
    s.root.querySelector(".lobby-wide")!.click();
    await wait(2000);
    expect(s.relay.connects).toHaveLength(2);
    s.hooks.emit("screen", { id: "home", sceneMode: "diorama" });
    await wait(120_000);
    expect(s.relay.connects).toHaveLength(2);
  });

  it("Play the bot while you wait: the tries stop and a bot battle starts with the saved deck", async () => {
    const s = await setup();
    s.relay.refuse = true;
    s.open();
    s.root.querySelector(".lobby-wide")!.click();
    await wait(0);
    s.press("Play the bot while you wait");
    expect(s.ctx.startLadder).toHaveBeenCalledTimes(1);
    expect(s.ctx.closeDeckPicker).toHaveBeenCalledTimes(1);
    await wait(120_000);
    expect(s.relay.connects).toHaveLength(1);
  });

  it("Play the bot with a deck that cannot be played opens the deck editor instead", async () => {
    const s = await setup();
    (s.ctx.meta as unknown as { profile: { owned: string[] } }).profile.owned = ["knight"];
    s.relay.refuse = true;
    s.open();
    s.root.querySelector(".lobby-wide")!.click();
    await wait(0);
    s.press("Play the bot while you wait");
    expect(s.ctx.startLadder).not.toHaveBeenCalled();
    expect(s.ctx.openDeckPicker).toHaveBeenCalledWith({ mode: "battle" });
  });

  it("Try again after the calm stop: a fresh run of tries with the same code", async () => {
    const s = await setup();
    s.relay.refuse = true;
    s.open();
    s.join("LION042");
    await wait(80_000);
    expect(s.tone()).toBe("calm");
    const before = s.relay.connects.length;
    s.press("Try again");
    await wait(0);
    expect(s.relay.connects).toHaveLength(before + 1);
    expect(s.tone()).toBe("waking");
    await wait(2000);
    expect(s.relay.connects).toHaveLength(before + 2);
    s.press("Cancel");
  });

  it("a connection that worked and then broke is not a waking server: the old message stays", async () => {
    const s = await setup();
    s.open();
    s.root.querySelector(".lobby-wide")!.click();
    s.relay.pump();
    await wait(0);
    expect(s.line()).toBe("Waiting for your friend to join…");
    [...s.relay.sockets.values()][0].kill();
    s.relay.pump();
    await wait(0);
    expect(s.tone()).toBe("error");
    expect(s.line()).toBe("Couldn't reach the game server. Ask a grown-up to check the Wi-Fi.");
    await wait(60_000);
    expect(s.relay.connects).toHaveLength(1);
  });

  it("with less motion the waking picture stands still", async () => {
    const s = await setup();
    localStorage.setItem("cr-clone-settings", JSON.stringify({ v: 1, playerName: "Mira", crest: 4, reduceMotion: "on" }));
    s.relay.refuse = true;
    s.open();
    s.root.querySelector(".lobby-wide")!.click();
    await wait(0);
    expect(s.root.querySelector(".lobby-status")!.classList.contains("is-still")).toBe(true);
    const css = readFileSync(`${decodeURIComponent(new URL("../../../", import.meta.url).pathname)}src/ui/styles/online.css`, "utf8") as string;
    expect(css).toMatch(/\.lobby-status\.is-still \.lobby-wake__rise,\s*\.lobby-status\.is-still \.lobby-wake__rays \{\s*animation: none;/);
  });
});

describe("the wake-up rules", () => {
  it("waits a little longer each time, and stops after about 75 seconds of trying", async () => {
    const w = await import("../../match/wakeUp");
    expect([0, 1, 2, 3, 4, 5, 6, 9].map(w.retryDelay)).toEqual([2000, 3000, 5000, 8000, 12_000, 15_000, 15_000, 15_000]);
    expect(w.wakeRetry(1000, 1000 + 74_999, 3)).toEqual({ retryIn: 8000 });
    expect(w.wakeRetry(1000, 1000 + 75_000, 3)).toBeNull();
    expect(w.WAKE_WINDOW_MS).toBe(75_000);
  });

  it("the health address is the relay's own, http for ws and https for wss", async () => {
    const w = await import("../../match/wakeUp");
    expect(w.healthUrl("wss://relay.example.com/ws")).toBe("https://relay.example.com/healthz");
    expect(w.healthUrl("ws://192.168.1.20:3110")).toBe("http://192.168.1.20:3110/healthz");
    expect(w.healthUrl("wss://host.example:8443/game/ws")).toBe("https://host.example:8443/healthz");
    expect(w.healthUrl("https://relay.example.com/ws")).toBeNull();
    expect(w.healthUrl("not a url")).toBeNull();
    expect(w.healthUrl(null)).toBeNull();
  });

  it("the wake-up's words keep to eight words a line in both editions", async () => {
    const { longestSentence, WORDS_PER_LINE } = await import("../wordCount");
    for (const edition of ["normal", "arabic"] as const) {
      const s = await setup({ edition });
      for (const k of ["waking", "asleep"] as const) {
        const w = s.lobby.wakeLines(k);
        expect(longestSentence(w.line)).toBeLessThanOrEqual(WORDS_PER_LINE);
        expect(longestSentence(w.sub)).toBeLessThanOrEqual(WORDS_PER_LINE);
      }
      expect(longestSentence(s.lobby.playBotLabel())).toBeLessThanOrEqual(WORDS_PER_LINE);
    }
  });

  it("the waking picture is drawn here: shapes only, no writing, no outside art", async () => {
    const s = await setup();
    expect(s.lobby.WAKE_ART).toMatch(/^<svg class="lobby-wake__art" viewBox="0 0 96 64" aria-hidden="true">/);
    expect(s.lobby.WAKE_ART).not.toMatch(/<text|<image|href=|url\(/);
  });

  it("one request a minute, and none without a relay", async () => {
    const w = await import("../../match/wakeUp");
    w.resetWakeForTests();
    const sent: string[] = [];
    const f = ((u: string) => {
      sent.push(u);
      return Promise.resolve(new Response(null));
    }) as unknown as typeof fetch;
    expect(w.wakeServer({ relayUrl: "wss://r.example/ws", fetch: f, now: () => 0, allowed: () => true })).toBe(true);
    expect(w.wakeServer({ relayUrl: "wss://r.example/ws", fetch: f, now: () => 59_999, allowed: () => true })).toBe(false);
    expect(w.wakeServer({ relayUrl: "wss://r.example/ws", fetch: f, now: () => 60_000, allowed: () => true })).toBe(true);
    expect(w.wakeServer({ relayUrl: null, fetch: f, now: () => 999_999, allowed: () => true })).toBe(false);
    expect(sent).toEqual(["https://r.example/healthz", "https://r.example/healthz"]);
  });
});


describe("the screen while the game waits (S21, S22)", () => {
  it("the code and its QR come to the top of the screen: the You card and the modes fold away", async () => {
    const s = await setup();
    const scrolled: string[] = [];
    (FE.prototype as unknown as { scrollIntoView: (o: ScrollIntoViewOptions) => void }).scrollIntoView = function (this: FakeElement, o) {
      scrolled.push(`${this.className}|${o.block}`);
    };
    s.open();
    expect(s.root.querySelector(".lobby-me")!.hidden).toBe(false);
    s.root.querySelector(".lobby-wide")!.click();
    s.relay.pump();
    await wait(0);
    expect(s.line()).toBe("Waiting for your friend to join…");
    expect(s.root.querySelector(".lobby-invite")!.hidden).toBe(false);
    expect(s.root.querySelector(".lobby-me")!.hidden).toBe(true);
    expect(s.root.querySelector(".lobby-modes")!.hidden).toBe(true);
    expect(scrolled).toContain("lobby-invite|start");
    // The card pops in smaller than it ends: once the pop is over it comes to the top again (once).
    const invite = s.root.querySelector(".lobby-invite")!;
    const before = scrolled.length;
    invite.dispatchEvent(new FakeEvent("animationend"));
    expect(scrolled.slice(before)).toEqual(["lobby-invite|start"]);
    invite.dispatchEvent(new FakeEvent("animationend"));
    expect(scrolled.length).toBe(before + 1);
    // Cancel: back to the start, the You card too.
    s.press("Cancel");
    expect(s.root.querySelector(".lobby-me")!.hidden).toBe(false);
    delete (FE.prototype as unknown as { scrollIntoView?: unknown }).scrollIntoView;
  });

  it("start-up messages wait while the QR is on screen; the child's own Copy link answers at once", async () => {
    const s = await setup();
    const components = await import("../components");
    vi.stubGlobal("navigator", { onLine: true, clipboard: { writeText: () => Promise.resolve() } });
    s.open();
    s.root.querySelector(".lobby-wide")!.click();
    s.relay.pump();
    await wait(0);
    components.toast("Ready to play offline!", "success", 4000);
    expect(components.toastsWaiting()).toBe(1);
    const copy = (s.root.querySelectorAll(".lobby-invite__row .ui-btn") as FakeElement[])[0];
    copy.click();
    await wait(0);
    expect(components.toastsWaiting()).toBe(1);
    expect(s.doc.body.textContent).toContain("Link copied");
    // The QR goes (Cancel): the waiting message shows.
    s.press("Cancel");
    expect(components.toastsWaiting()).toBe(0);
    expect(s.doc.body.textContent).toContain("Ready to play offline!");
  });

  it("the calm 'still waking up' card stands alone: Create and Join stay folded until OK", async () => {
    const s = await setup();
    s.relay.refuse = true;
    s.open();
    s.root.querySelector(".lobby-wide")!.click();
    await wait(80_000);
    expect(s.tone()).toBe("calm");
    expect(s.panelHidden()).toBe(true);
    expect(s.root.querySelector(".lobby-modes")!.hidden).toBe(true);
    expect(s.root.querySelector(".lobby-me")!.hidden).toBe(true);
    s.press("OK");
    expect(s.panelHidden()).toBe(false);
    expect(s.root.querySelector(".lobby-me")!.hidden).toBe(false);
  });
});
