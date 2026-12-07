/**
 * Watch again (S43): the Watch screen lists the kept battles (newest
 * first, older-rules ones labelled and not playable) and the show-me
 * clips; the results screen's card offers normal and double speed.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AppCtx } from "../../app/ctx";
import { SIM_VERSION } from "../../game/version";
import helpedR10 from "../../match/fixtures/tape-helped-r10.json";
import type { Tape } from "../../match/tape";
import { REPLAYS_KEY } from "../../meta/replays";
import { installFakeDom, type FakeDocument, type FakeElement } from "../fakeDom.testkit";
import { WORDS_PER_LINE, longestSentence } from "../wordCount";

vi.mock("../cardFrame", () => ({ makeCardCanvas: () => document.createElement("canvas") }));
vi.mock("./settings", () => ({ openSettings: () => {} }));
vi.mock("../tutorialOverlay", () => ({ startTutorial: () => {}, HAND_SVG: "" }));
vi.mock("../../render3d/cardportraits", () => ({ cardPortrait: () => null }));
vi.mock("./frame", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./frame")>()),
  mountSubscreen: (ctx: AppCtx, o: { id: string; title: string; build: (b: HTMLElement) => void }) => {
    const root = document.createElement("div");
    root.dataset.screen = o.id;
    root.dataset.title = o.title;
    const body = document.createElement("div");
    root.appendChild(body);
    o.build(body);
    (ctx.pickerRoot as unknown as FakeElement).replaceChildren(root as unknown as FakeElement);
    return { root, body };
  },
}));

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

function tape(o: Partial<Tape> & { winner?: "player" | "enemy" | "draw" } = {}): Tape {
  const { winner = "player", ...rest } = o;
  return {
    v: 4,
    sim: SIM_VERSION,
    kind: "ladder",
    mode: "classic",
    foe: "beatdown",
    arena: "training-camp",
    setup: { decks: [[], []], levels: [{}, {}], elixirRate: 1, towers: ["princess", "princess"], abilities: [null, null] },
    moves: [],
    end: { winner, crowns: [2, 1], sum: 1, steps: 100 },
    ...rest,
  };
}

let doc: FakeDocument;
let host: FakeElement;

function ctx(hasLegacy = false, legacyAge: "current" | "older" = "current"): AppCtx {
  return {
    tr: (en: string, ar: string) => uiTr(en, ar),
    sound: {},
    pickerRoot: host,
    meta: { profile: { trophies: 0 } },
    hasReplay: () => hasLegacy,
    legacyReplayAge: () => (hasLegacy ? legacyAge : null),
    watchTape: vi.fn(),
    watchClip: vi.fn(),
    startReplay: vi.fn(),
    closeDeckPicker: vi.fn(),
  } as unknown as AppCtx;
}

async function load(list: { id: number; tape: Tape }[] = []) {
  vi.resetModules();
  doc = installFakeDom();
  host = doc.createElement("div");
  vi.stubGlobal("localStorage", memStorage({ [REPLAYS_KEY]: JSON.stringify({ v: 1, next: 9, list }) }));
  vi.stubGlobal("sessionStorage", memStorage());
  vi.stubGlobal("addEventListener", () => {});
  vi.stubGlobal("removeEventListener", () => {});
  const w = await import("./watch");
  uiTr = (await import("../i18n")).tr;
  return w;
}
/** The edition's words, from the same fresh modules as the screen. */
let uiTr: (en: string, ar: string) => string = (en) => en;

const calls = (fn: unknown) => (fn as { mock: { calls: unknown[][] } }).mock.calls;

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("the Watch screen", () => {
  it("opening it takes the quiet NEW off the Trail tab's Watch again tile", async () => {
    const w = await load();
    expect(localStorage.getItem("cr-clone-tiles-seen")).toBeNull();
    w.openWatch(ctx());
    expect(JSON.parse(localStorage.getItem("cr-clone-tiles-seen")!)).toEqual(["watch"]);
  });

  it("lists the kept battles newest first, with what they were and how they ended", async () => {
    const w = await load([
      { id: 8, tape: tape({ kind: "challenge", setup: { ...tape().setup, challenge: { id: "x", name: "First Defense", nameAr: "الدفاع الأول", blurb: "", blurbAr: "", deck: [], surviveFor: 30, waves: [], goldReward: 0 } }, winner: "enemy" }) },
      { id: 7, tape: tape() },
    ]);
    const c = ctx();
    w.openWatch(c);
    const rows = host.querySelectorAll(".watch-row[data-tape]");
    expect(rows.map((r) => r.dataset.tape)).toEqual(["8", "7"]);
    expect(rows[0].querySelector(".challenge-name")!.textContent).toBe("First Defense");
    expect(rows[0].textContent).toContain(uiTr("Good try", "محاولة جميلة"));
    expect(rows[1].querySelector(".challenge-name")!.textContent).toBe(uiTr("Trophy battle", "معركة كؤوس"));
    expect(rows[1].textContent).toContain(uiTr("You won", "فزت"));
    (rows[1].querySelector("button") as FakeElement).click();
    expect(calls(c.watchTape)).toEqual([[7, 1]]);
  });

  it("an older-version battle is labelled and has no Watch button", async () => {
    const w = await load([{ id: 3, tape: tape({ sim: SIM_VERSION + 1 }) }]);
    w.openWatch(ctx());
    const row = host.querySelector('.watch-row[data-tape="3"]')!;
    expect(row.textContent).toContain(uiTr("Older version", "إصدار أقدم"));
    expect(row.querySelector("button")).toBeNull();
  });

  it("battles kept before the rules update (sim 3, a real kept tape) are labelled Older version, kept, and never played; this build's own play", async () => {
    const old = helpedR10.tape as unknown as Tape;
    expect(old.sim).toBe(3);
    const w = await load([
      { id: 5, tape: tape() },
      { id: 4, tape: old },
    ]);
    const c = ctx();
    w.openWatch(c);
    const older = host.querySelector('.watch-row[data-tape="4"]')!;
    expect(older.textContent).toContain(uiTr("Older version", "إصدار أقدم"));
    expect(older.textContent).toContain(uiTr("Played with older rules, so it can't be shown.", "لُعبت بقواعد أقدم، فلا يمكن عرضها."));
    // Still shown as it ended: who won, and the crowns.
    expect(older.textContent).toContain(uiTr("You won", "فزت"));
    expect(older.querySelector("button")).toBeNull();
    const current = host.querySelector('.watch-row[data-tape="5"]')!;
    (current.querySelector("button") as FakeElement).click();
    expect(calls(c.watchTape)).toEqual([[5, 1]]);
  });

  it("with nothing kept: a gentle line, and the clips are always there", async () => {
    const w = await load();
    const c = ctx();
    w.openWatch(c);
    expect(host.querySelector(".watch-empty")!.textContent).toBe(uiTr("Play a battle, and it shows here.", "العب معركة، وستظهر هنا."));
    const clips = host.querySelectorAll(".watch-clip");
    expect(clips.length).toBeGreaterThanOrEqual(3);
    (clips[0].querySelector("button") as FakeElement).click();
    expect(calls(c.watchClip)).toEqual([[clips[0].dataset.clip]]);
  });

  it("the older Last battle tape shows until a trophy battle of this build is kept", async () => {
    let w = await load();
    let c = ctx(true);
    w.openWatch(c);
    const legacy = host.querySelector('.watch-row[data-tape="last"]')!;
    expect(legacy.textContent).toContain(uiTr("Last trophy battle", "آخر معركة كؤوس"));
    (legacy.querySelector("button") as FakeElement).click();
    expect(calls(c.startReplay)).toHaveLength(1);
    expect(calls(c.closeDeckPicker)).toHaveLength(1);
    w = await load([{ id: 1, tape: tape() }]);
    c = ctx(true);
    w.openWatch(c);
    expect(host.querySelector('.watch-row[data-tape="last"]')).toBeNull();
  });

  it("an older Last battle tape (other rules, another computer) reads Older version, with no Watch", async () => {
    const w = await load();
    const c = ctx(true, "older");
    w.openWatch(c);
    const legacy = host.querySelector('.watch-row[data-tape="last"]')!;
    expect(legacy.textContent).toContain(uiTr("Older version", "إصدار أقدم"));
    expect(legacy.querySelector("button")).toBeNull();
  });

  it("main.ts never plays an older Last battle tape, and no longer writes that old tape", async () => {
    // @ts-expect-error -- "node:fs" has no type declarations here; Vitest runs in Node.
    const { readFileSync } = await import("node:fs");
    const main = readFileSync(decodeURIComponent(new URL("../../main.ts", import.meta.url).pathname), "utf8") as string;
    const start = main.slice(main.indexOf("function startReplay(): void {"), main.indexOf("\n}\n", main.indexOf("function startReplay(): void {")));
    expect(start).toMatch(/if \(tapeAge\(rep\) !== "current"\) \{\s*openWatch\(ctx\);\s*return;/);
    expect(main).toMatch(/legacyReplayAge: \(\) => \{[\s\S]*?return rep \? tapeAge\(rep\) : null;/);
    // Read, for a returning player's last battle, but never written: Watch again keeps trophy battles now.
    expect(main).not.toMatch(/setItem\(REPLAY_KEY/);
    expect(main).toContain("localStorage.getItem(REPLAY_KEY)");
  });

  it("leaving a watched battle for the trail, a run, Family turns or Watch ends the watching first (main.ts)", async () => {
    // @ts-expect-error -- "node:fs" has no type declarations here; Vitest runs in Node.
    const { readFileSync } = await import("node:fs");
    const main = readFileSync(decodeURIComponent(new URL("../../main.ts", import.meta.url).pathname), "utf8") as string;
    for (const name of ["openAdventure", "openBanners", "openFamily", "openWatch"]) {
      expect(main, name).toMatch(new RegExp(`\\n  ${name}: \\(\\) => \\{\\n    endTape\\(\\);`));
    }
    expect(main).toMatch(/function openHome\(\): void \{\n  endTape\(\);/);
  });

  it("a clip says what to watch for from its start, and the Cannon's clip pictures the Giant it pulls", async () => {
    const w = await load();
    const { clipById } = await import("../../content/clips");
    const cannon = clipById("cannon-pull")!;
    const text = w.clipBannerText(cannon);
    expect(text.split("\n")).toEqual([uiTr(...cannon.spec.title), uiTr(...cannon.spec.line)]);
    w.openWatch(ctx());
    const row = host.querySelector('.watch-clip[data-clip="cannon-pull"]')!;
    expect(row.querySelectorAll(".watch-clip__card")).toHaveLength(2);
    // @ts-expect-error -- "node:fs" has no type declarations here; Vitest runs in Node.
    const { readFileSync } = await import("node:fs");
    const main = readFileSync(decodeURIComponent(new URL("../../main.ts", import.meta.url).pathname), "utf8") as string;
    expect(main).toContain("const words = clip ? clipBannerText(clip) :");
  });

  it("keeps its lines short", async () => {
    const w = await load([{ id: 1, tape: tape() }]);
    w.openWatch(ctx());
    for (const p of host.querySelectorAll(".v2-hint, .challenge-blurb, .watch-empty")) {
      expect(longestSentence(p.textContent!), p.textContent!).toBeLessThanOrEqual(WORDS_PER_LINE);
    }
  });
});

describe("the results screen's Watch again card", () => {
  it("normal or double speed", async () => {
    const w = await load();
    const go = vi.fn();
    const card = w.watchAgainCard(go) as unknown as FakeElement;
    const [again, fast] = card.querySelectorAll("button");
    expect(again.textContent).toContain(uiTr("Watch again", "شاهد مجددًا"));
    again.click();
    fast.click();
    expect(calls(go)).toEqual([[1], [2]]);
  });

  it("shows only where the game can play the battle back: never for a friend game", async () => {
    const w = await load();
    const { resultExtras } = await import("../../app/slots");
    const off = w.registerWatchAgain((b) => (b === kept ? () => {} : null));
    const kept = {} as never;
    const base = { kind: "ladder" as const, winner: "player" as const, mySide: "player" as const, myCrowns: 1, theirCrowns: 0, trophyDelta: 0, replay: false, sandbox: false };
    expect(resultExtras({ ...base, online: false, battle: kept })).toHaveLength(1);
    expect(resultExtras({ ...base, online: true, battle: kept })).toHaveLength(0);
    expect(resultExtras({ ...base, online: false, battle: {} as never })).toHaveLength(0);
    off();
  });

  it("comes after every other line, so a battle's own news is seen first on a phone", async () => {
    const w = await load();
    const slots = await import("../../app/slots");
    const offs = [
      w.registerWatchAgain(() => () => {}),
      slots.registerResultExtra(() => document.createElement("p") as unknown as HTMLElement),
      slots.registerResultExtra(() => document.createElement("section") as unknown as HTMLElement, { battle: true }),
    ];
    const base = { kind: "adventure" as const, winner: "player" as const, mySide: "player" as const, myCrowns: 1, theirCrowns: 0, trophyDelta: 0, replay: false, sandbox: false, online: false, battle: {} as never };
    const out = slots.resultExtras(base) as unknown as FakeElement[];
    expect(out.map((e) => e.tagName.toLowerCase())).toEqual(["section", "p", "div"]);
    expect(out[2].classList.contains("watch-again")).toBe(true);
    for (const off of offs) off();
  });
});
