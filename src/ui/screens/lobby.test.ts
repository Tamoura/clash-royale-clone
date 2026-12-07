/**
 * The Play a friend screen with a real session on the real hub (in memory,
 * through a stand-in WebSocket): the nickname friends see, the host's "Let
 * them in?" with two buttons of the same size, "Not now", and no clock while
 * anyone waits. Both editions.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AppCtx } from "../../app/ctx";
import { GUEST, GUEST_DECK, HOST_DECK, MemRelay } from "../../net/memRelay.testkit";
import { OnlineSession } from "../../net/session";
import { installFakeDom, type FakeDocument, type FakeElement } from "../fakeDom.testkit";
import { icon, type CrestIndex } from "../icons";
import { nicknameIn } from "../nickname";
import lobbySource from "./lobby.ts?raw";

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
  lobby: typeof import("./lobby");
  /** What the status card says right now. */
  line(): string;
  sub(): string | null;
  buttons(): FakeElement[];
}

/** Open Play a friend in one edition on a page whose relay is the in-memory hub. */
async function openLobby(edition: "normal" | "arabic"): Promise<Scene> {
  const doc = installFakeDom();
  const store = memoryStorage({
    "cr-clone-arena-theme": edition,
    "cr-clone-settings": JSON.stringify({ v: 1, playerName: "Mira", crest: 4 }),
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
  lobby.openFriendLobby(ctx, [...HOST_DECK]);
  const q = (sel: string): FakeElement | null => root.querySelector(sel);
  return {
    doc,
    root,
    relay,
    lobby,
    line: () => q(".lobby-status__line")?.textContent ?? "",
    sub: () => {
      const s = q(".lobby-status__sub");
      return s && !s.hidden ? s.textContent : null;
    },
    buttons: () => (q(".lobby-status__actions")?.children ?? []) as FakeElement[],
  };
}

/**
 * Tap Create a game; returns the room code once the relay has answered.
 * Changed on purpose (S46): the box keeps the code in data-code, since the
 * Golden Age shows it in its own words and digits ("ROOM١"); Classic
 * still shows the code as it is.
 */
function create(s: Scene): string {
  s.root.querySelector(".lobby-wide")!.click();
  s.relay.pump();
  const box = s.root.querySelector(".lobby-code")!;
  const code = box.dataset.code;
  expect(code).toMatch(/^ROOM\d+$/);
  return code;
}

/** Someone types the code on another tablet. */
function knock(s: Scene, code: string, nick = GUEST.nick): OnlineSession {
  const guest = new OnlineSession({ url: "mem", loadout: { ...GUEST, nick }, connect: s.relay.connect, now: () => s.relay.clock });
  guest.join(code, GUEST_DECK);
  s.relay.pump();
  return guest;
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval"] });
});
afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("Play a friend: who you are", () => {
  it("shows the typed name on this tablet and the nickname friends see; New nickname picks another", async () => {
    const s = await openLobby("normal");
    expect(s.root.querySelector(".lobby-me__name")!.textContent).toBe("Mira");
    const nickLine = s.root.querySelector(".lobby-me__nick-text")!;
    const nick = JSON.parse(localStorage.getItem("cr-clone-settings")!).nick as number;
    expect(nickLine.textContent).toBe(`Friends see you as ${nicknameIn(nick, false)}`);
    const reroll = s.root.querySelector(".lobby-me__reroll")!;
    expect(reroll.getAttribute("aria-label")).toBe("New nickname");
    reroll.click();
    const next = JSON.parse(localStorage.getItem("cr-clone-settings")!).nick as number;
    expect(next).not.toBe(nick);
    expect(nickLine.textContent).toBe(`Friends see you as ${nicknameIn(next, false)}`);
    // No new nickname in the middle of an attempt (it was already sent).
    create(s);
    expect(reroll.disabled).toBe(true);
  });
});

describe("Play a friend: Let them in?", () => {
  it("asks the host with the guest's crest and nickname, two buttons of the same size, no clock", async () => {
    const s = await openLobby("normal");
    const code = create(s);
    expect(s.line()).toBe("Waiting for your friend to join…");
    const guest = knock(s, code);
    const name = nicknameIn(GUEST.nick, false)!;
    expect(s.line()).toBe(`Someone joined: ${name}. Let them in?`);
    expect(s.sub()).toBe("Only let in a friend you know.");
    const card = s.root.querySelector(".lobby-found")!;
    expect(card.hidden).toBe(false);
    expect(card.classList.contains("lobby-found--knock")).toBe(true);
    expect(card.querySelector(".lobby-found__name")!.textContent).toBe(name);
    expect(card.querySelector(".lobby-found__crest")!.innerHTML).toBe(icon(`crest-${GUEST.crest as CrestIndex}`));
    // Exactly the two answers, same size and shape: no Cancel in between.
    const [yes, no, ...rest] = s.buttons();
    expect(rest).toEqual([]);
    expect(yes.dataset.answer).toBe("yes");
    expect(no.dataset.answer).toBe("no");
    expect(yes.textContent).toBe("Let them in");
    expect(no.textContent).toBe("Not now");
    expect(yes.classList.contains("ui-btn--lg") && no.classList.contains("ui-btn--lg")).toBe(true);
    expect(yes.classList.contains("lobby-answer") && no.classList.contains("lobby-answer")).toBe(true);
    expect(s.root.querySelector(".lobby-status__actions")!.classList.contains("lobby-status__actions--answer")).toBe(true);
    // The guest waits, and is told what the host sees.
    expect(guest.view()).toEqual({ t: "knocking" });
    // No clock or countdown anywhere on the screen, however long they wait.
    vi.advanceTimersByTime(60_000);
    s.relay.pump();
    expect(s.root.querySelector(".lobby-status__time")).toBeNull();
    expect(s.root.textContent).not.toMatch(/\d:\d\d/);
    expect(s.line()).toBe(`Someone joined: ${name}. Let them in?`);
  });

  it("'Not now': the guest gets the kind line, the host keeps the code, and a friend can then come in", async () => {
    const s = await openLobby("normal");
    const code = create(s);
    const stranger = knock(s, code);
    s.root.querySelector('[data-answer="no"]')!.click();
    s.relay.pump();
    expect(stranger.view()).toEqual({ t: "failed", reason: "not-now" });
    expect(s.lobby.failText("not-now", "join")).toBe("The other player said not now. Check the code with your friend.");
    expect(s.line()).toBe("OK, not now. Your code still works for your friend.");
    expect(s.root.querySelector(".lobby-code")!.textContent).toBe(code);
    expect(s.root.querySelector(".lobby-found")!.hidden).toBe(true);
    expect(s.buttons().map((b) => b.textContent)).toEqual(["Cancel"]);

    knock(s, code, 4321);
    const friendName = nicknameIn(4321, false)!;
    expect(s.line()).toBe(`Someone joined: ${friendName}. Let them in?`);
    s.root.querySelector('[data-answer="yes"]')!.click();
    s.relay.pump();
    expect(s.line()).toBe("Get ready!");
    const card = s.root.querySelector(".lobby-found")!;
    expect(card.classList.contains("lobby-found--knock")).toBe(false);
    expect(card.querySelector(".lobby-found__name")!.textContent).toBe(friendName);
  });

  it("someone who leaves before an answer: the question goes and the host waits again", async () => {
    const s = await openLobby("normal");
    const code = create(s);
    const guest = knock(s, code);
    guest.leave();
    s.relay.pump();
    expect(s.line()).toBe("They left. Waiting for your friend to join…");
    expect(s.root.querySelector('[data-answer="yes"]')).toBeNull();
  });

  it("the joiner's side: waiting to be let in, with the nickname to tell the friend", async () => {
    const s = await openLobby("normal");
    const relayHost = new OnlineSession({ url: "mem", loadout: { ...GUEST, nick: 5 }, connect: s.relay.connect, now: () => s.relay.clock });
    relayHost.create(HOST_DECK, { elixirRate: 1, mirror: false });
    s.relay.pump();
    const code = (relayHost.view() as { code: string }).code;
    const input = s.root.querySelector(".lobby-code-input")!;
    (input as unknown as { value: string }).value = code;
    s.root.querySelector(".lobby-join")!.dispatchEvent(new (await import("../fakeDom.testkit")).FakeEvent("submit"));
    s.relay.pump();
    const mine = JSON.parse(localStorage.getItem("cr-clone-settings")!).nick as number;
    expect(s.line()).toBe("Waiting for your friend to let you in…");
    expect(s.sub()).toBe(`Friends see you as ${nicknameIn(mine, false)}`);
    expect(s.buttons().map((b) => b.textContent)).toEqual(["Cancel"]);
    relayHost.answer(false);
    s.relay.pump();
    expect(s.line()).toBe("The other player said not now. Check the code with your friend.");
  });
});

describe("Play a friend in the Golden Age", () => {
  it("asks in Arabic with the nickname in Arabic words and digits", async () => {
    const s = await openLobby("arabic");
    expect(s.root.querySelector(".lobby-v2")!.dir).toBe("rtl");
    const code = create(s);
    knock(s, code);
    const name = nicknameIn(GUEST.nick, true)!;
    expect(name).toMatch(/[٠-٩]$/);
    expect(s.line()).toBe(`انضمّ أحدهم: ${name}. هل تسمح له بالدخول؟`);
    expect(s.sub()).toBe("أدخِل فقط صديقًا تعرفه.");
    expect(s.buttons().map((b) => b.textContent)).toEqual(["أدخِله", "ليس الآن"]);
    expect(s.root.querySelector(".lobby-me__nick-text")!.textContent).toMatch(/^يراك أصدقاؤك باسم .+ [٠-٩]+$/);
    s.root.querySelector('[data-answer="no"]')!.click();
    s.relay.pump();
    expect(s.line()).toBe("حسنًا، ليس الآن. رمزك ما زال يعمل لصديقك.");
  });
});

describe("Play a friend while the game server updates", () => {
  // A new page that meets a relay still being updated (same protocol
  // version) is answered "bad-message": the line says to wait, since a
  // reload does not help until the relay is new too.
  it("the bad-message line asks to wait a few minutes, in both editions", async () => {
    const en = await openLobby("normal");
    for (const flow of ["create", "join"] as const) {
      expect(en.lobby.failText("bad-message", flow)).toBe("The game server may be updating. Try again in a few minutes.");
    }
    const ar = await openLobby("arabic");
    expect(ar.lobby.failText("bad-message", "join")).toBe("ربما يجري تحديث خادم اللعبة. حاول مجددًا بعد بضع دقائق.");
  });
});

describe("Play a friend: no clock", () => {
  it("the screen keeps no ticking timer or elapsed-time display", () => {
    expect(lobbySource).not.toMatch(/setInterval|fmtTime|formatTime|lobby-status__time/);
  });
});

describe("Play a friend: a head start for the friend (S44)", () => {
  for (const edition of ["normal", "arabic"] as const) {
    it(`(${edition}) the maker chooses None, Small or Big; the friend who joins starts with it`, async () => {
      const s = await openLobby(edition);
      const { TWIST_WORDS: W } = await import("../twistWords");
      const { HEAD_STARTS } = await import("../../match/twists");
      const say = (w: readonly [string, string]): string => (edition === "arabic" ? w[1] : w[0]);
      expect(s.root.querySelector(".lobby-label--head")!.textContent).toBe(say(W.lobbyLabel));
      expect(s.root.querySelector(".lobby-note--head")!.textContent).toBe(say(W.lobbyNote));
      // Round 11 review: it says how to get one yourself (only the room's maker gives one).
      expect(s.root.querySelector(".lobby-note--head")!.textContent).toContain(edition === "arabic" ? "ليُنشئ صديقك المباراة" : "Your friend makes the game.");
      const opts = s.root.querySelectorAll(".lobby-headstart .ui-seg__opt");
      expect(opts.map((o) => o.textContent)).toEqual([say(W.sizeNone), say(W.sizeSmall), say(W.sizeBig)]);
      expect(opts[0].getAttribute("aria-checked")).toBe("true"); // none until chosen
      opts[2].click();
      const code = create(s);
      const guest = knock(s, code);
      const got: { sparks: number; rate: number | undefined }[] = [];
      guest.onMatch = (m) => got.push({ sparks: m.battle.enemy.elixir.amount, rate: m.battle.enemy.sparksRate });
      s.buttons()[0].click(); // Let them in
      s.relay.pump();
      expect(s.relay.rejected).toEqual([]);
      expect(got).toEqual([{ sparks: HEAD_STARTS[2].sparks, rate: HEAD_STARTS[2].sparksRate }]);
    });
  }

  it("with None, the friend game is the ordinary one (nothing extra is sent)", async () => {
    const s = await openLobby("normal");
    const { withHeadStart } = s.lobby;
    expect(withHeadStart({ elixirRate: 1, mirror: false }, 0)).toEqual({ elixirRate: 1, mirror: false });
    expect(withHeadStart({ elixirRate: 3, mirror: false }, 1)).toEqual({ elixirRate: 3, mirror: false, guestHeadStart: 1 });
  });
});
