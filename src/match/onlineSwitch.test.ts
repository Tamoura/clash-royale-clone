/**
 * Friend games switched off on a tablet (the Grown-ups corner, S51): no
 * session, no socket, invite links show a gentle note instead of joining,
 * and the ways in disappear. The friend's emotes can be hidden in every
 * friend game.
 */
// @ts-expect-error -- "node:fs" has no type declarations here; Vitest runs in Node.
import { readdirSync, readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AppCtx } from "../app/ctx";
import { installFakeDom, type FakeElement } from "../ui/fakeDom.testkit";

// The in-match overlay builds its card from HTML the test DOM cannot parse; it plays no part here.
vi.mock("../ui/onlineOverlay", () => ({
  OnlineOverlay: class {
    attach(): void {}
    detach(): void {}
    resultLine(): null {
      return null;
    }
  },
  opponentLeftBanner: () => "",
}));

class MemStore {
  m = new Map<string, string>();
  get length() {
    return this.m.size;
  }
  key(i: number) {
    return [...this.m.keys()][i] ?? null;
  }
  getItem(k: string) {
    return this.m.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.m.set(k, v);
  }
  removeItem(k: string) {
    this.m.delete(k);
  }
  clear() {
    this.m.clear();
  }
}

const sockets: string[] = [];

async function load(opts: { online: boolean; search?: string }) {
  vi.resetModules();
  vi.stubEnv("DEV", false);
  vi.stubEnv("VITE_RELAY_URL", "same-origin");
  const doc = installFakeDom();
  vi.stubGlobal("addEventListener", () => {});
  vi.stubGlobal("removeEventListener", () => {});
  const store = new MemStore();
  store.setItem("cr-clone-grown-ups", JSON.stringify({ v: 1, online: opts.online, emoteMute: false, breakMinutes: 40 }));
  vi.stubGlobal("localStorage", store);
  vi.stubGlobal("location", {
    search: opts.search ?? "",
    protocol: "http:",
    hostname: "127.0.0.1",
    host: "127.0.0.1:4111",
    origin: "http://127.0.0.1:4111",
    pathname: "/",
    hash: "",
  });
  vi.stubGlobal("history", { state: null, replaceState: vi.fn() });
  sockets.length = 0;
  vi.stubGlobal(
    "WebSocket",
    class {
      constructor(url: string) {
        sockets.push(url);
      }
      send() {}
      close() {}
    },
  );
  const online = await import("./online");
  // The session and its overlay load with the lobby (./onlineKit.ts), as when a child opens it.
  await import("./onlineKit");
  const grown = await import("../app/grownUps");
  const openLobby = vi.fn();
  const ctx = {
    variant: "clash",
    openLobby,
    meta: { towerTroop: "princess", abilityChoice: null },
  } as unknown as AppCtx;
  return { online, grown, ctx, openLobby, doc, store };
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe("friend games switched off", () => {
  it("makes no session and opens no socket", async () => {
    const { online, ctx } = await load({ online: false });
    expect(online.newOnlineSession(ctx)).toBeNull();
    expect(sockets).toEqual([]);
  });

  it("an invite link joins nothing: a gentle note instead, and the code leaves the address bar", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      const { online, ctx, openLobby, doc } = await load({ online: false, search: "?join=LION042" });
      const { emit } = await import("../app/hooks");
      online.handleJoinLink(ctx);
      expect(openLobby).not.toHaveBeenCalled();
      expect(sockets).toEqual([]);
      expect(vi.mocked(history.replaceState)).toHaveBeenCalledTimes(1);
      // The note waits for the first drawn frame (the boot splash lifts then), so it is seen.
      vi.advanceTimersByTime(5000);
      expect(doc.querySelector(".ui-toast")).toBeNull();
      emit("frame", { dt: 0.016, presentDt: 0.016, alpha: 0, phase: "menu", battle: null });
      vi.advanceTimersByTime(599);
      expect(doc.querySelector(".ui-toast")).toBeNull();
      vi.advanceTimersByTime(1);
      expect((doc.querySelector(".ui-toast") as FakeElement).textContent).toBe("Friend games are off on this tablet.");
      // Once only: later frames bring no second note.
      emit("frame", { dt: 0.016, presentDt: 0.016, alpha: 0, phase: "menu", battle: null });
      vi.advanceTimersByTime(1000);
      expect(doc.querySelectorAll(".ui-toast")).toHaveLength(1);
      expect(openLobby).not.toHaveBeenCalled();
      expect(sockets).toEqual([]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("switched on (the default), the same link opens the lobby with the code", async () => {
    const { online, ctx, openLobby } = await load({ online: true, search: "?join=LION042" });
    online.handleJoinLink(ctx);
    expect(openLobby).toHaveBeenCalledWith({ code: "LION042" });
    // A session is made only for the lobby, and no socket opens until it dials.
    const s = online.newOnlineSession(ctx);
    expect(s).not.toBeNull();
    expect(sockets).toEqual([]);
  });

  it("switching friend games off closes a lobby's session at once", async () => {
    const { online, grown, ctx } = await load({ online: true });
    const s = online.newOnlineSession(ctx)!;
    const leave = vi.spyOn(s, "leave");
    grown.setGrownUps({ online: false });
    expect(leave).toHaveBeenCalledTimes(1);
  });
});

describe("the friend's emotes, muted by a grown-up", () => {
  it("hides only the other side's emotes, and only while muted", async () => {
    const { online } = await load({ online: true });
    expect(online.emoteShows("enemy", "player", true)).toBe(false);
    expect(online.emoteShows("player", "player", true)).toBe(true);
    expect(online.emoteShows("enemy", "player", false)).toBe(true);
    expect(online.emoteShows("player", "enemy", true)).toBe(false);
  });

  it("reads the grown-ups' switch by default", async () => {
    const { online, grown } = await load({ online: true });
    expect(online.emoteShows("enemy", "player")).toBe(true);
    grown.setGrownUps({ emoteMute: true });
    expect(online.emoteShows("enemy", "player")).toBe(false);
  });

  it("covers the drawn emotes of round 8 too, the new cheer included, picture and sound alike", async () => {
    const { online } = await load({ online: true });
    const { EMOTES, EMOTE_ID } = await import("../ui/emotes");
    // The friend's cheer (wire id 7) is a picture this build draws...
    expect(online.emoteGlyphFor(EMOTES, EMOTE_ID.cheer)).toBe("cheer");
    // ...and every picture from the friend goes through the one check, before
    // the bubble is drawn and before its sound plays.
    const src = readFileSync(decodeURIComponent(new URL("./online.ts", import.meta.url).pathname), "utf8") as string;
    const at = src.indexOf("function showOnlineEmote(");
    expect(at).toBeGreaterThan(0);
    const body = src.slice(at, src.indexOf("\n}\n", at));
    const check = body.indexOf("emoteShows(side, session.side)");
    expect(check).toBeGreaterThan(0);
    expect(body.indexOf("ctx.scene.showEmote(")).toBeGreaterThan(check);
    expect(body.indexOf("ctx.sound.emotePop(")).toBeGreaterThan(check);
    // It is the only place a friend's emote is drawn.
    expect(src.match(/ctx\.scene\.showEmote\(/g)).toHaveLength(1);
  });
});

describe("every way in asks first", () => {
  const ROOT = decodeURIComponent(new URL("../../", import.meta.url).pathname);
  const src = (rel: string): string => readFileSync(`${ROOT}${rel}`, "utf8") as string;

  /** Every app source (not tests), relative to the repo root. */
  function sources(): string[] {
    return (readdirSync(`${ROOT}src`, { recursive: true, encoding: "utf8" }) as string[])
      .map((f) => `src/${f.replace(/\\/g, "/")}`)
      .filter((f) => f.endsWith(".ts") && !/\.test\.ts$|testkit\.ts$/.test(f));
  }

  it("Home's Play a friend, Battle setup's friend row, the lobby, the invite sheet and the gate's Joining line ask onlineAllowed()", () => {
    expect(src("src/ui/screens/home.ts")).toMatch(/if \(onlineAllowed\(\)\) play\.appendChild\(friendButton\(ctx\)\)/);
    expect(src("src/ui/screens/battleSetup.ts")).toMatch(/if \(onlineAllowed\(\)\) \{\s*const online = link\(/);
    expect(src("src/main.ts")).toMatch(/openLobby: \(opts\) => \{\s*\/\/[^\n]*\n\s*if \(!onlineAllowed\(\)\) \{\s*friendGamesOffNote\(\);\s*return;/);
    expect(src("src/ui/tutorialOverlay.ts")).toMatch(/ctx\.variant && onlineAllowed\(\)\) \{\s*offerInvite/);
    expect(src("src/ui/screens/editionGate.ts")).toMatch(/if \(code && onlineAllowed\(\)\) head\.appendChild\(joiningChip\(code\)\)/);
  });

  it("switched in the corner, Home under it is drawn again at once (its Play a friend comes or goes)", () => {
    expect(src("src/main.ts")).toMatch(
      /onGrownUps\(\(\) => \{\s*const now = onlineAllowed\(\);\s*if \(now === onlineShown\) return;\s*onlineShown = now;\s*if \(screenNow === "home"\) drawAgainInPlace\(openHome\);\s*\}\);/,
    );
  });

  it("only the friend-game session opens a connection, and only newOnlineSession makes one (after asking)", () => {
    const NET = /\bnew WebSocket\(|\bfetch\(|\bsendBeacon\(|\bnew XMLHttpRequest\(|\bnew EventSource\(/;
    for (const f of sources()) {
      const text = src(f);
      if (!NET.test(text)) continue;
      // A new place that talks to a server must ask the grown-ups' switch too.
      if (f === "src/net/session.ts") continue;
      expect(text, `${f} talks to a server: it must ask onlineAllowed() first`).toMatch(/onlineAllowed\(\)/);
    }
    const makers = sources().filter((f) => /new OnlineSession\(/.test(src(f)));
    expect(makers).toEqual(["src/match/online.ts"]);
    expect(src("src/match/online.ts")).toMatch(/leaveOnline\(\);\s*if \(!onlineAllowed\(\)\) return null;\s*const url = relayTarget\(\)\.url;/);
  });
});
