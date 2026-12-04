/**
 * Play a friend from Home with a QR code (S21): after Create a game the code
 * shows very large beside a QR code of the same invite link that Copy link
 * and Share send (it reads back with the test reader); Home's Play a friend
 * is a second full-width button under Battle; after a friend match the
 * result line says "New friend game". Both editions.
 */
// @ts-expect-error -- "node:fs" has no type declarations here; Vitest runs in Node.
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AppCtx } from "../../app/ctx";
import { HOST_DECK, MemRelay } from "../../net/memRelay.testkit";
import { installFakeDom, type FakeElement } from "../fakeDom.testkit";
import { readQr, svgMatrix } from "../qrReader.testkit";

// The in-match card draws markup the fake DOM cannot parse; it plays no part in the lobby here.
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

const ROOT = decodeURIComponent(new URL("../../../", import.meta.url).pathname);
const src = (rel: string): string => readFileSync(`${ROOT}${rel}`, "utf8") as string;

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

async function lobbyIn(edition: "normal" | "arabic") {
  vi.resetModules();
  const doc = installFakeDom();
  vi.stubGlobal(
    "localStorage",
    memoryStorage({ "cr-clone-arena-theme": edition, "cr-clone-settings": JSON.stringify({ v: 1, playerName: "Mira", crest: 4 }) }),
  );
  vi.stubGlobal("location", { search: "", protocol: "http:", hostname: "192.168.1.20", host: "192.168.1.20:3101", origin: "http://192.168.1.20:3101", pathname: "/", hash: "" });
  vi.stubGlobal("addEventListener", () => undefined);
  vi.stubGlobal("fetch", () => Promise.resolve({ ok: true }));
  const relay = new MemRelay();
  vi.stubGlobal("WebSocket", function FakeWebSocket() {
    return relay.connect();
  });
  const lobby = await import("./lobby");
  const online = await import("../../match/online");
  const root = doc.createElement("div");
  doc.body.appendChild(root);
  const ctx = {
    pickerRoot: root,
    meta: { gameMode: { id: "classic" }, towerTroop: "princess", abilityChoice: "rally", playerDeck: [...HOST_DECK], profile: { owned: [...HOST_DECK] } },
    openHome: vi.fn(),
    showPicker: vi.fn(),
    openLobby: vi.fn(),
  } as unknown as AppCtx;
  lobby.openFriendLobby(ctx, [...HOST_DECK]);
  root.querySelector(".lobby-wide")!.click();
  relay.pump();
  const q = (s: string): FakeElement => root.querySelector(s)!;
  return { root, q, online };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval"] });
});
afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("after Create a game: the code very large, with a QR code", () => {
  for (const edition of ["normal", "arabic"] as const) {
    it(`the QR code holds the very invite link Copy link and Share send (${edition})`, async () => {
      const s = await lobbyIn(edition);
      const box = s.q(".lobby-code");
      const code = box.dataset.code;
      expect(code).toMatch(/^ROOM\d+$/);
      expect(box.classList.contains("lobby-code--big")).toBe(true);
      expect(s.q(".lobby-qr").hidden).toBe(false);
      const svg = s.q(".lobby-qr__art").innerHTML;
      const link = s.online.inviteLink(code);
      expect(link).toBe(`http://192.168.1.20:3101/?join=${code}`);
      expect(readQr(svgMatrix(svg)).text).toBe(link);
      expect(svg).toContain(edition === "normal" ? 'aria-label="QR code to join this game"' : 'aria-label="رمز QR للانضمام إلى هذه المباراة"');
      expect(s.q(".lobby-qr__note").textContent).toBe(
        edition === "normal" ? "Or your friend points their camera here." : "أو يوجّه صديقك كاميرا جهازه إلى هنا.",
      );
      // Copy link and Share are still there.
      expect(s.q(".lobby-invite__row").children).toHaveLength(2);
    });
  }

  it("the game draws the QR itself: no outside service, and never a camera", () => {
    const lobby = src("src/ui/screens/lobby.ts");
    const qr = src("src/ui/qr.ts");
    for (const text of [lobby, qr]) {
      expect(text).not.toMatch(/getUserMedia|mediaDevices|BarcodeDetector|https?:\/\/(?!www\.w3\.org\/2000\/svg)/);
    }
    expect(lobby).toMatch(/qrSvg\(inviteLink\(waitingCode\)/);
  });

  it("the QR is at least 168 px wide and keeps its white quiet zone (online.css)", () => {
    const css = src("src/ui/styles/online.css");
    expect(css).toMatch(/\.lobby-qr__art \{[^}]*width: clamp\(168px, 48vw, 240px\);/);
    expect(css).toMatch(/\.lobby-code\.lobby-code--big \{[^}]*font-size: min\(calc\(clamp\(44px, 13vw, 72px\) \* var\(--text-scale-display\)\), 15vw\);/);
  });
});

describe("Home: Play a friend is a second big button under Battle", () => {
  it("both take the whole width, one above the other", () => {
    const css = src("src/ui/styles/home.css");
    expect(css).toMatch(/\.home-play-row \{\s*display: grid;\s*grid-template-columns: minmax\(0, 1fr\);/);
    expect(css).toMatch(/#deckpicker \.home-play-row \.home-battle \{ width: 100%; \}/);
    expect(css).toMatch(/\.home-friend \{[^}]*width: 100%;\s*min-height: 56px;/);
    // Battle first, Play a friend after it, only while friend games are on.
    expect(src("src/ui/screens/home.ts")).toMatch(/play\.appendChild\(go\);\s*\/\/[^\n]*\n\s*if \(onlineAllowed\(\)\) play\.appendChild\(friendButton\(ctx\)\)/);
  });
});

describe("after a friend match: New friend game", () => {
  for (const edition of ["normal", "arabic"] as const) {
    it(`the result line's button says it is a game with a friend (${edition})`, async () => {
      vi.resetModules();
      vi.stubGlobal("localStorage", memoryStorage({ "cr-clone-arena-theme": edition }));
      const { offerContent } = await vi.importActual<typeof import("../onlineOverlay")>("../onlineOverlay");
      const want = edition === "normal" ? "New friend game" : "مباراة جديدة مع صديق";
      for (const o of ["gave-up", "left", "forfeit", "closed"] as const) expect(offerContent(o, false)?.button).toBe(want);
      expect(JSON.stringify(offerContent("left", false))).not.toMatch(/Find a new game|ابحث عن مباراة/);
    });
  }
});
