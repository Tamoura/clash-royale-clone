/**
 * Friend games switched off by a grown-up (S51): Home's Play a friend and
 * Battle setup's friend row are gone, Battle takes the whole row, and
 * everything else stays as it was. On (the default), both are there.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AppCtx } from "../app/ctx";
import { DEFAULT_DECK } from "../game/cards";
import { GAME_MODES } from "../match/modes";
import { installFakeDom, type FakeDocument, type FakeElement } from "./fakeDom.testkit";

vi.mock("./screens/settings", () => ({ openSettings: () => {} }));
vi.mock("./tutorialOverlay", () => ({ startTutorial: () => {}, HAND_SVG: "" }));
vi.mock("./cardFrame", () => ({ makeCardCanvas: () => document.createElement("canvas") }));
vi.mock("../render3d/cardportraits", () => ({ cardPortrait: () => null }));
vi.mock("./screens/chestReveal", () => ({ playChestReveal: async () => {}, buzz: () => {}, rewardSound: () => {} }));

function memStorage(init: Record<string, string> = {}): Storage {
  const data: Record<string, string> = { ...init };
  return {
    get length() {
      return Object.keys(data).length;
    },
    key: (i: number) => Object.keys(data)[i] ?? null,
    getItem: (k: string) => data[k] ?? null,
    setItem: (k: string, v: string) => void (data[k] = String(v)),
    removeItem: (k: string) => void delete data[k],
    clear: () => Object.keys(data).forEach((k) => delete data[k]),
  } as Storage;
}

let doc: FakeDocument;

async function boot(online: boolean, edition: "normal" | "arabic" = "normal") {
  vi.resetModules();
  doc = installFakeDom();
  const grown = JSON.stringify({ v: 1, online, emoteMute: false, breakMinutes: 40 });
  vi.stubGlobal("localStorage", memStorage({ "cr-clone-arena-theme": edition, "cr-clone-grown-ups": grown }));
  vi.stubGlobal("sessionStorage", memStorage());
  vi.stubGlobal("addEventListener", () => {});
  vi.stubGlobal("removeEventListener", () => {});
  vi.stubGlobal("requestAnimationFrame", () => 0);
  vi.stubGlobal("location", { search: "", hash: "", href: "http://localhost/", pathname: "/", hostname: "localhost", host: "localhost", protocol: "http:", origin: "http://localhost" });
  const i18n = await import("./i18n");
  const home = await import("./screens/home");
  const setup = await import("./screens/battleSetup");
  const deck = DEFAULT_DECK.slice();
  const ctx = {
    tr: i18n.tr,
    sound: {},
    meta: {
      profile: { trophies: 0, owned: deck.slice(), gold: 100, shards: {}, levels: {}, deck },
      achievements: { counters: { bestTrophies: 0, wins: 0, chests: 0 }, claimed: [] },
      season: { best: 0, key: "2026-12", history: [] },
      quests: { date: "", active: [], progress: {}, claimed: [] },
      cardLevels: {},
      playerDeck: deck,
      gameMode: GAME_MODES[0],
      difficulty: "auto",
      towerTroop: "princess",
      abilityChoice: "rally",
    },
    openChests: vi.fn(),
    openDeckPicker: vi.fn(),
    openLobby: vi.fn(),
    persistProfile: vi.fn(),
  } as unknown as AppCtx;
  return { home, setup, ctx };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("Home's Battle row", () => {
  for (const edition of ["normal", "arabic"] as const) {
    it(`${edition}: Play a friend sits beside Battle while friend games are on`, async () => {
      const { home, ctx } = await boot(true, edition);
      const panel = document.createElement("div") as unknown as FakeElement;
      home.battleTab(ctx, panel as unknown as HTMLElement, () => {});
      const row = panel.querySelector(".home-play-row")!;
      expect(row.querySelector(".home-battle")).not.toBeNull();
      expect(row.querySelector(".home-friend")).not.toBeNull();
      expect(row.classList.contains("home-play-row--solo")).toBe(false);
    });

    it(`${edition}: with friend games off, Battle has the row to itself`, async () => {
      const { home, ctx } = await boot(false, edition);
      const panel = document.createElement("div") as unknown as FakeElement;
      home.battleTab(ctx, panel as unknown as HTMLElement, () => {});
      const row = panel.querySelector(".home-play-row")!;
      expect(row.querySelector(".home-battle")).not.toBeNull();
      expect(panel.querySelector(".home-friend")).toBeNull();
      expect(row.classList.contains("home-play-row--solo")).toBe(true);
    });
  }
});

describe("Battle setup's friend row", () => {
  it("is there while friend games are on, and gone when they are off", async () => {
    const on = await boot(true);
    on.setup.openBattleSetup(on.ctx);
    const rows = () => doc.querySelectorAll(".v2-setup-links .v2-link-row").map((b) => b.textContent);
    expect(rows().some((t) => t.includes("Play online"))).toBe(true);
    const off = await boot(false);
    off.setup.openBattleSetup(off.ctx);
    expect(rows().some((t) => t.includes("Play online"))).toBe(false);
    expect(rows().some((t) => t.includes("Edit deck"))).toBe(true);
  });
});
