/**
 * Team up in Play a friend (S44), with a real session on the real hub (in
 * memory, through a stand-in WebSocket), in both editions: "How do you want
 * to play?", the first-time guide over the choices, the computer's level
 * (chosen together, remembered), a team game made here whose start names
 * the level for both, and a friend's first team game, where the guide comes
 * before the battle and the battle waits for its "Let's go!".
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AppCtx } from "../../app/ctx";
import { GUEST, GUEST_DECK, HOST, HOST_DECK, MemRelay } from "../../net/memRelay.testkit";
import { OnlineSession, type MatchInfo } from "../../net/session";
import { installFakeDom, type FakeDocument, type FakeElement } from "../fakeDom.testkit";
import { nicknameIn } from "../nickname";

// The in-match overlay is not part of these tests (and draws with markup the fake DOM does not parse).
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

// The battle's start is the app's: here it is only counted.
const begun: MatchInfo[] = [];
vi.mock("../../match/online", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../match/online")>()),
  beginOnlineMatch: (_ctx: unknown, m: MatchInfo) => void begun.push(m),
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

interface Scene {
  doc: FakeDocument;
  root: FakeElement;
  relay: MemRelay;
  store: Storage;
  q(sel: string): FakeElement | null;
}

const TEAM_GUIDE_KEY = "cr-clone-team-guide-seen";
const TEAM_LEVEL_KEY = "cr-clone-team-level";

/** Open Play a friend in one edition (a code joins straight away, like an invite link). */
async function openLobby(edition: "normal" | "arabic", seed: Record<string, string> = {}, code?: string): Promise<Scene> {
  const doc = installFakeDom();
  const store = memoryStorage({
    "cr-clone-arena-theme": edition,
    "cr-clone-settings": JSON.stringify({ v: 1, playerName: "Mira", crest: 4 }),
    ...seed,
  });
  vi.stubGlobal("localStorage", store);
  vi.stubGlobal("location", { search: "", protocol: "http:", hostname: "192.168.1.20", host: "192.168.1.20:3101", origin: "http://192.168.1.20:3101", pathname: "/" });
  vi.stubGlobal("addEventListener", () => undefined);
  const relay = new MemRelay();
  vi.stubGlobal("WebSocket", function FakeWebSocket() {
    return relay.connect();
  });
  vi.resetModules();
  const lobby = await import("./lobby");
  const root = doc.createElement("div");
  doc.body.appendChild(root);
  const ctx = {
    pickerRoot: root,
    meta: { gameMode: { id: "classic" }, towerTroop: "princess", abilityChoice: "rally" },
    openHome: vi.fn(),
    showPicker: vi.fn(),
    openLobby: vi.fn(),
  } as unknown as AppCtx;
  lobby.openFriendLobby(ctx, [...HOST_DECK], code ? { code } : {});
  relay.pump();
  return { doc, root, relay, store, q: (sel) => root.querySelector(sel) };
}

const words = (el: FakeElement | null): string => (el?.textContent ?? "").replace(/\s+/g, " ").trim();
const opts = (s: Scene, sel: string): FakeElement[] => (s.q(sel)?.querySelectorAll(".ui-seg__opt") ?? []) as FakeElement[];

beforeEach(() => {
  begun.length = 0;
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval"] });
});
afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("Play a friend: Each other or Team up", () => {
  for (const edition of ["normal", "arabic"] as const) {
    const ar = edition === "arabic";
    it(`(${edition}) Team up the first time: the guide over the choices, then the level, chosen together`, async () => {
      const s = await openLobby(edition);
      expect(words(s.q(".lobby-way .lobby-label"))).toBe(ar ? "كيف تريدان اللعب؟" : "How do you want to play?");
      const [versus, team] = opts(s, ".lobby-way");
      expect([words(versus), words(team)]).toEqual(ar ? ["ضد بعضكما", "فريق واحد"] : ["Each other", "Team up"]);
      // Each other is as before: the modes, Create a game.
      expect(s.q(".lobby-modes")!.hidden).toBe(false);
      expect(s.q(".lobby-level")!.hidden).toBe(true);
      expect(words(s.q(".lobby-wide"))).toBe(ar ? "أنشئ مباراة" : "Create a game");
      team.click();
      // The guide, alone on the screen until Got it.
      const guide = s.root.querySelector(".team-guide") as FakeElement;
      expect(guide).not.toBeNull();
      expect(s.q(".lobby-panel--friend")!.hidden).toBe(true);
      expect(s.q(".lobby-level")!.hidden).toBe(true);
      for (let i = 0; i < 3; i++) (guide.querySelector(".tg-next") as FakeElement).click();
      expect(s.root.querySelector(".team-guide")).toBeNull();
      expect(s.store.getItem(TEAM_GUIDE_KEY)).toBe("1");
      // The level: five, Friendly first, remembered.
      expect(s.q(".lobby-level")!.hidden).toBe(false);
      expect(s.q(".lobby-modes")!.hidden).toBe(true);
      const levels = opts(s, ".lobby-level");
      expect(levels.map(words)).toEqual(ar ? ["إحماء", "ودود", "متمهّل", "متكافئ", "قوي"] : ["Warm-up", "Friendly", "Steady", "Fair", "Tough"]);
      expect(levels[1].getAttribute("aria-checked")).toBe("true");
      levels[3].click();
      expect(s.store.getItem(TEAM_LEVEL_KEY)).toBe("3");
      expect(words(s.q(".lobby-level__line"))).toBe(ar ? "اختاراه معًا." : "Choose it together.");
      expect(words(s.q(".lobby-wide"))).toBe(ar ? "أنشئ مباراة فريق" : "Create a team game");
      // Picking Team up again: the guide is not shown twice; "How we play together" opens it.
      versus.click();
      team.click();
      expect(s.root.querySelector(".team-guide")).toBeNull();
      (s.q(".lobby-how") as FakeElement).click();
      expect(s.root.querySelector(".team-guide")).not.toBeNull();
    });
  }

  it("a team game made here: the friend's start names the level, the status says teammate, the found card who with", async () => {
    const s = await openLobby("normal", { [TEAM_GUIDE_KEY]: "1", [TEAM_LEVEL_KEY]: "2" });
    opts(s, ".lobby-way")[1].click();
    (s.q(".lobby-wide") as FakeElement).click();
    s.relay.pump();
    const code = s.q(".lobby-code")!.dataset.code;
    expect(s.root.querySelectorAll(".lobby-step__label").map(words)).toEqual(["Connecting", "Waiting for teammate", "Teammate found", "Syncing"]);
    const friend = new OnlineSession({ url: "mem", loadout: GUEST, connect: s.relay.connect, now: () => s.relay.clock });
    const friendMatches: MatchInfo[] = [];
    friend.onMatch = (m) => friendMatches.push(m);
    friend.join(code, GUEST_DECK);
    s.relay.pump();
    (s.q('[data-answer="yes"]') as FakeElement).click();
    s.relay.pump();
    expect(friendMatches[0].team).toEqual({ level: 2, seat: 1, mate: expect.objectContaining({ nick: expect.any(Number), crest: 4 }) });
    expect(words(s.q(".lobby-status__line"))).toBe("Get ready!");
    expect(words(s.q(".lobby-status__sub"))).toBe(`With ${nicknameIn(GUEST.nick, false)} against the Steady Bot.`);
    expect(s.q(".lobby-found")!.classList.contains("lobby-found--team")).toBe(true);
    // The guide was seen: the battle starts after the short hold, as a friend game's does.
    vi.advanceTimersByTime(1200);
    expect(begun).toHaveLength(1);
    expect(begun[0].team?.seat).toBe(0);
  });

  it("Each other stays a game against each other: no level reaches the relay", async () => {
    const s = await openLobby("normal", { [TEAM_GUIDE_KEY]: "1" });
    (s.q(".lobby-wide") as FakeElement).click();
    s.relay.pump();
    const friend = new OnlineSession({ url: "mem", loadout: GUEST, connect: s.relay.connect, now: () => s.relay.clock });
    const got: MatchInfo[] = [];
    friend.onMatch = (m) => got.push(m);
    friend.join(s.q(".lobby-code")!.dataset.code, GUEST_DECK);
    s.relay.pump();
    (s.q('[data-answer="yes"]') as FakeElement).click();
    s.relay.pump();
    expect(got[0].team).toBeNull();
    expect(got[0].mode).not.toHaveProperty("teamFoe");
  });
});

describe("a friend's first team game", () => {
  for (const edition of ["normal", "arabic"] as const) {
    it(`(${edition}) the guide comes before the battle, which waits for Let's go`, async () => {
      // The maker's tablet: a team room at Friendly.
      const relayHolder: { relay?: MemRelay } = {};
      const s = await openLobby(edition, {}, undefined);
      relayHolder.relay = s.relay;
      const maker = new OnlineSession({ url: "mem", loadout: HOST, connect: s.relay.connect, now: () => s.relay.clock });
      maker.create(HOST_DECK, { elixirRate: 1, mirror: false, teamFoe: 1 });
      s.relay.pump();
      const v = maker.view();
      const code = v.t === "waiting" ? v.code : "";
      // This tablet types the code (in Each other: the room decides).
      const input = s.q(".lobby-code-input") as FakeElement & { value: string };
      input.value = code;
      (s.q(".lobby-join") as FakeElement).dispatchEvent({ type: "submit", preventDefault() {} } as never);
      s.relay.pump();
      maker.answer(true);
      s.relay.pump();
      // The guide, in the status card; the battle has not begun.
      const guide = s.root.querySelector(".lobby-guide .team-guide") as FakeElement;
      expect(guide).not.toBeNull();
      // Who with (the maker's nickname, in this tablet's words) and against which computer.
      expect(words(s.q(".lobby-status__sub"))).toBe(
        edition === "arabic" ? `مع ${words(s.q(".lobby-found__name"))} ضد روبوت ودود.` : `With ${nicknameIn(HOST.nick, false)} against the Friendly Bot.`,
      );
      expect(s.root.querySelectorAll(".lobby-step__label").map(words)[2]).toBe(edition === "arabic" ? "وجدنا زميلك" : "Teammate found");
      vi.advanceTimersByTime(30_000);
      expect(begun).toHaveLength(0);
      const next = (): FakeElement => guide.querySelector(".tg-next") as FakeElement;
      next().click();
      next().click();
      expect(words(next())).toBe(edition === "arabic" ? "هيا بنا!" : "Let's go!");
      next().click();
      expect(begun).toHaveLength(1);
      expect(begun[0].team).toEqual({ level: 1, seat: 1, mate: expect.objectContaining({ nick: HOST.nick }) });
      expect(s.store.getItem(TEAM_GUIDE_KEY)).toBe("1");
      expect(s.root.querySelector(".lobby-guide .team-guide")).toBeNull();
    });
  }
});
