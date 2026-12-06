/**
 * Read-aloud on the screens (S53), in both editions: each place that has a
 * speaker reads exactly the words it shows (the coach's tip, card info, the
 * New cards sheet, an unlock moment, the attack and defense puzzles, the
 * Adventure Trail's battles and a Gatekeeper beaten, What's new); with
 * read-aloud Off nothing changes on any screen; with no voice of the
 * tablet's own every speaker is hidden; Auto reads the coach's tip as the
 * results card comes up.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AppCtx } from "../app/ctx";
import type { MatchEndPayload } from "../app/hooks";
import { DEFAULT_DECK, type CardId } from "../game/cards";
import { TUTORED_KEY } from "../game/tutorial";
import { GAME_MODES } from "../match/modes";
import { FakeEvent, installFakeDom, type FakeDocument, type FakeElement } from "./fakeDom.testkit";
import { MemStore, installFakeSpeech, localAr, localEn, netAr, netEn, type FakeSynth } from "./fakeSpeech.testkit";

// Settings and the tutorial overlay are not under test: keep their import chains out.
vi.mock("./screens/settings", () => ({ openSettings: () => {}, DIGIT_OPTIONS: [] }));
// Card art needs a real canvas.
vi.mock("./cardFrame", () => ({ makeCardCanvas: () => document.createElement("canvas") }));
vi.mock("../render3d/cardportraits", () => ({ cardPortrait: () => null, invalidatePortrait: () => {} }));
// The gift's coins fly to a real wallet: not here.
vi.mock("./components", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./components")>()),
  rewardBursts: () => Promise.resolve(),
}));
vi.mock("./screens/frame", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./screens/frame")>()),
  mountSubscreen: (ctx: AppCtx, o: { id: string; title: string; build: (b: HTMLElement) => void }) => {
    const root = document.createElement("div");
    root.dataset.screen = o.id;
    const body = document.createElement("div");
    root.appendChild(body);
    o.build(body);
    (ctx.pickerRoot as unknown as FakeElement).replaceChildren(root as unknown as FakeElement);
    return { root, body };
  },
  sfx: () => {},
}));

type Edition = "normal" | "arabic";
type Mode = "off" | "tap" | "auto";

let doc: FakeDocument;
let synth: FakeSynth;

async function boot(edition: Edition, mode: Mode, voices: "local" | "none" | "network" = "local") {
  vi.resetModules();
  doc = installFakeDom();
  const store = new MemStore();
  store.setItem("cr-clone-arena-theme", edition);
  store.setItem(TUTORED_KEY, "1");
  if (mode !== "off") store.setItem("cr-clone-read-aloud", mode);
  vi.stubGlobal("localStorage", store);
  vi.stubGlobal("sessionStorage", new MemStore());
  vi.stubGlobal("addEventListener", () => {});
  vi.stubGlobal("removeEventListener", () => {});
  vi.stubGlobal("navigator", { language: edition === "arabic" ? "ar-SA" : "en-GB", onLine: true });
  vi.stubGlobal("location", { search: "", hash: "", href: "http://localhost/", pathname: "/", hostname: "localhost", host: "localhost", protocol: "http:", origin: "http://localhost" });
  const own = edition === "arabic" ? localAr : localEn;
  const net = edition === "arabic" ? netAr : netEn;
  synth = installFakeSpeech(voices === "local" ? [net, own] : voices === "network" ? [net] : []);
  const i18n = await import("./i18n");
  const host = doc.createElement("div");
  doc.body.appendChild(host);
  return { tr: i18n.tr, host };
}

function ctxAt(tr: AppCtx["tr"], host: unknown, owned: CardId[] = DEFAULT_DECK.slice()): AppCtx {
  return {
    tr,
    sound: {},
    pickerRoot: host,
    meta: {
      profile: { trophies: 0, owned, gold: 0, shards: {}, levels: {}, deck: DEFAULT_DECK.slice() },
      achievements: { counters: { bestTrophies: 0, wins: 0, chests: 0 }, claimed: [] },
      season: { best: 0, key: "2026-12", history: [] },
      cardLevels: {},
      playerDeck: DEFAULT_DECK.slice(),
      gameMode: GAME_MODES[0],
      difficulty: "auto",
      towerTroop: "princess",
      abilityChoice: "rally",
    },
    openDeckPicker: vi.fn(),
    closeDeckPicker: vi.fn(),
    openAdventure: vi.fn(),
    startChallenge: vi.fn(),
    startPuzzle: vi.fn(),
    persistProfile: () => {},
  } as unknown as AppCtx;
}

const speakers = (root: FakeElement | FakeDocument): FakeElement[] => root.querySelectorAll(".ra-say");
const words = (el: FakeElement | null): string => (el?.textContent ?? "").replace(/\s+/g, " ").trim();

/** Tap a speaker; return what was said (and finish each piece). */
function hear(b: FakeElement): string[] {
  const before = synth.said.length;
  b.click();
  for (let i = 0; i < 20 && synth.speaking; i++) synth.finish();
  return synth.said.slice(before);
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval"] });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("card info", () => {
  for (const edition of ["normal", "arabic"] as const) {
    it(`(${edition}) reads the card's name and what it does, as shown`, async () => {
      const { tr, host } = await boot(edition, "tap");
      const { openCardInfo } = await import("./screens/cardInfo");
      openCardInfo(ctxAt(tr, host), "knight");
      const sheet = doc.querySelector(".v2-cardinfo-sheet") as FakeElement;
      const b = sheet.querySelector(".v2-ci-blurb .ra-say") as FakeElement;
      expect(b.hidden).toBe(false);
      const title = words(sheet.querySelector(".ui-sheet__title") as FakeElement);
      const line = words(sheet.querySelector(".v2-ci-blurb p") as FakeElement);
      expect(hear(b)).toEqual([title, line]);
      expect(synth.spoken.every((u) => u.voice?.localService === true)).toBe(true);
    });
  }

  it("Off: no speaker anywhere, and the description is where it always was", async () => {
    const { tr, host } = await boot("normal", "off");
    const { openCardInfo } = await import("./screens/cardInfo");
    openCardInfo(ctxAt(tr, host), "knight");
    expect(speakers(doc)).toEqual([]);
    const blurb = doc.querySelector(".v2-ci-blurb") as FakeElement;
    expect(blurb.children[0].tagName).toBe("P");
  });

  it("no voice of the tablet's own (only one that would send the words away): hidden, and silent", async () => {
    const { tr, host } = await boot("arabic", "auto", "network");
    const { openCardInfo } = await import("./screens/cardInfo");
    openCardInfo(ctxAt(tr, host), "knight");
    const b = doc.querySelector(".v2-ci-blurb .ra-say") as FakeElement;
    expect(b.hidden).toBe(true);
    b.click();
    expect(synth.spoken).toEqual([]);
  });
});

describe("the coach's tip after a lost battle", () => {
  const end = (battle: unknown): MatchEndPayload =>
    ({ kind: "ladder", winner: "enemy", mySide: "player", myCrowns: 0, theirCrowns: 1, trophyDelta: -10, online: false, battle, replay: false, sandbox: false }) as MatchEndPayload;

  for (const edition of ["normal", "arabic"] as const) {
    it(`(${edition}) its speaker reads "Coach tip" and the tip, as shown`, async () => {
      await boot(edition, "tap");
      const { installCoachTips } = await import("../match/coachTips");
      const { resultExtras } = await import("../app/slots");
      const { createBattle } = await import("../game/battle");
      const off = installCoachTips();
      const battle = createBattle();
      const [tip] = resultExtras(end(battle)) as unknown as FakeElement[];
      doc.body.appendChild(tip);
      const text = tip.querySelector(".ui-coach-tip__text") as FakeElement;
      const head = words(text.querySelector("b") as FakeElement);
      expect(head).toBe(edition === "arabic" ? "نصيحة المدرب" : "Coach tip");
      const said = hear(tip.querySelector(".ra-say") as FakeElement);
      // "Coach tip" (its speaker beside it), a line break, then the tip: two pieces, each word as shown.
      expect(text.children[1].className).toBe("ra-say");
      const shownTip = words(text.children[3]);
      expect(said).toEqual([head, shownTip]);
      expect(shownTip.length).toBeGreaterThan(10);
      off();
    });
  }

  it("Auto reads it as the results card comes up; Tap to hear waits for a tap", async () => {
    for (const mode of ["auto", "tap"] as const) {
      await boot("normal", mode);
      const { installCoachTips } = await import("../match/coachTips");
      const { resultExtras } = await import("../app/slots");
      const { emit } = await import("../app/hooks");
      const { createBattle } = await import("../game/battle");
      const off = installCoachTips();
      const battle = createBattle();
      const [tip] = resultExtras(end(battle)) as unknown as FakeElement[];
      doc.body.appendChild(tip);
      emit("resultShown", { battle });
      expect(synth.said.length > 0).toBe(mode === "auto");
      off();
    }
  });
});

describe("new cards and new things", () => {
  for (const edition of ["normal", "arabic"] as const) {
    it(`(${edition}) an unlock moment reads its title and its line`, async () => {
      const { tr } = await boot(edition, "tap");
      const { buildMoment, MOMENT_WORDS } = await import("./unlockMoments");
      const root = buildMoment({ feature: "sandbox", tr, onShow: () => {} }) as unknown as FakeElement;
      doc.body.appendChild(root);
      const b = root.querySelector(".um-line .ra-say") as FakeElement;
      expect(hear(b)).toEqual([tr(...MOMENT_WORDS.sandbox.title), tr(...MOMENT_WORDS.sandbox.line)]);
    });

    it(`(${edition}) the New cards sheet: each card's speaker reads its name, its line and where it is found`, async () => {
      const { tr } = await boot(edition, "tap");
      const { buildNewCardsSheet } = await import("./newCards");
      const sheet = buildNewCardsSheet({
        tr,
        owned: () => new Set<CardId>(DEFAULT_DECK),
        trophies: () => 0,
        startTrial: () => {},
        store: null,
        portrait: () => document.createElement("canvas"),
      }).root as unknown as FakeElement;
      doc.body.appendChild(sheet);
      const rows = sheet.querySelectorAll(".nc-card");
      expect(rows.length).toBe(3);
      for (const row of rows) {
        const said = hear(row.querySelector(".ra-say") as FakeElement);
        const lock = row.querySelector(".nc-lock") as FakeElement | null;
        expect(said).toEqual([words(row.querySelector(".nc-name")), words(row.querySelector(".nc-blurb")), ...(lock ? [words(lock)] : [])]);
      }
    });
  }

  for (const edition of ["normal", "arabic"] as const) {
    it(`(${edition}) a gift's new card: the speaker beside its line on the summary (never during the tap-through) reads it`, async () => {
      const { tr } = await boot(edition, "tap");
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date", "performance"] });
      const { playChestReveal } = await import("./screens/chestReveal");
      const deck: CardId[] = ["knight", "archers", "giant", "musketeer", "fireball", "mini-pekka", "arrows", "baby-dragon"];
      const meta = { playerDeck: deck.slice(), profile: { levels: {}, shards: { knight: 12 }, gold: 100 } };
      const ctx = { tr, meta, sound: {}, persistProfile: () => {} } as unknown as AppCtx;
      void playChestReveal(ctx, { size: "small", rewards: { gold: 40, newCard: "skeletons", shards: { knight: 5, skeletons: 1 } } });
      const root = doc.querySelector(".rw-reveal") as FakeElement;
      for (let i = 0; i < 80 && root.dataset.stage !== "summary"; i++) {
        await vi.advanceTimersByTimeAsync(250);
        if (root.dataset.stage !== "summary") expect(speakers(root)).toEqual([]);
        const middle = (root.querySelector(".rw-card") ?? root) as FakeElement;
        middle.dispatchEvent(new FakeEvent("pointerdown", { pointerId: 1 }));
        middle.dispatchEvent(new FakeEvent("pointerup", { pointerId: 1 }));
        middle.dispatchEvent(new FakeEvent("click"));
      }
      expect(root.dataset.stage).toBe("summary");
      const offer = root.querySelector(".rw-summary__offer") as FakeElement;
      const b = offer.querySelector(".ra-say") as FakeElement;
      expect(hear(b)).toEqual([words(offer.querySelector(".rw-summary__offer-text"))]);
    });
  }

  it("Off: the New cards sheet and the moments look exactly as before", async () => {
    const { tr } = await boot("normal", "off");
    const { buildMoment } = await import("./unlockMoments");
    const root = buildMoment({ feature: "challenges", tr, onShow: () => {} }) as unknown as FakeElement;
    expect(speakers(root)).toEqual([]);
    expect(words(root.querySelector(".um-line"))).toBe("Small battles with gold for your first win.");
  });
});

describe("puzzle and trail goals, and the Gatekeepers", () => {
  for (const edition of ["normal", "arabic"] as const) {
    it(`(${edition}) Challenges: an attack puzzle reads its name, its goal and rules, and its line`, async () => {
      const { tr, host } = await boot(edition, "tap");
      const { openChallenges } = await import("./screens/challenges");
      openChallenges(ctxAt(tr, host));
      const row = doc.querySelector(".v2-challenge.is-attack") as FakeElement;
      const chips = row.querySelectorAll(".v2-challenge-chips > *");
      const said = hear(row.querySelector(".ra-say") as FakeElement);
      expect(said).toEqual([words(row.querySelector(".challenge-name")), ...chips.map(words), words(row.querySelector(".challenge-blurb"))]);
      // The goal in words is among them ("Knock down…" / «أسقط…»).
      expect(said[1]).toMatch(edition === "arabic" ? /^أسقط/ : /^Knock down/);
      // Every puzzle and trial row has its own speaker.
      for (const r of doc.querySelectorAll(".v2-challenge")) expect(r.querySelectorAll(".ra-say")).toHaveLength(1);
    });

    it(`(${edition}) the Adventure Trail: an open battle reads its name and line; a Gatekeeper beaten reads its words`, async () => {
      const { tr, host } = await boot(edition, "tap");
      const { openAdventure } = await import("./screens/adventure");
      openAdventure(ctxAt(tr, host), () => {});
      const open = doc.querySelector(".adv-stop.is-open") as FakeElement;
      expect(hear(open.querySelector(".ra-say") as FakeElement)).toEqual([words(open.querySelector(".adv-stop-name")), words(open.querySelector(".adv-stop-line"))]);
      // Locked battles show no line, so they have no speaker.
      for (const l of doc.querySelectorAll(".adv-stop.is-locked")) expect(speakers(l)).toEqual([]);

      const { trailResultCard } = await import("./adventureWire");
      const { TRAIL, gatekeeperById } = await import("../content/adventure");
      const gate = TRAIL.find((b) => b.gate)!;
      const card = trailResultCard(
        { won: true, battle: gate, gate: gatekeeperById(gate.gate!), marks: [], first: true, next: null, finished: false, variant: "normal", gentle: false } as never,
        () => {},
      ) as unknown as FakeElement;
      doc.body.appendChild(card);
      const head = card.querySelector(".adv-result-gate") as FakeElement;
      const said = hear(head.querySelector(".ra-say") as FakeElement);
      expect(said.slice(0, 2)).toEqual(head.querySelectorAll("b, span").slice(0, 2).map(words));
      expect(said.join(" ")).toContain(words(card.querySelector(".adv-result-look")));
    });
  }
});

describe("What's new", () => {
  for (const edition of ["normal", "arabic"] as const) {
    it(`(${edition}) one speaker by the title reads the title, then each line in turn`, async () => {
      const { tr } = await boot(edition, "tap");
      const wn = await import("./whatsNew");
      const news = wn.latestNews()!;
      const s = wn.buildHomeSheet({ tr, startWarmUp: () => {} }, { kind: "news", news }, () => {}).root as unknown as FakeElement;
      doc.body.appendChild(s);
      expect(speakers(s)).toHaveLength(1);
      const b = s.querySelector(".wn-head .ra-say") as FakeElement;
      const lines = s
        .querySelectorAll(".wn-item__text")
        .flatMap((t) => t.children.filter((c) => c.tagName === "B" || (c.tagName === "SPAN" && !c.className)));
      const shown = [words(s.querySelector(".wn-title")), ...lines.map(words)];
      // The title, then every item's words (round 10: three tiles in Classic, a row and three tiles in the Golden Age).
      const items = wn.newsItemsFor(news, edition === "arabic");
      expect(shown.length).toBe(1 + items.length + items.filter((i) => i.line).length);
      expect(shown.length).toBeGreaterThan(3);
      expect(hear(b)).toEqual(shown);
    });
  }

  it("Off: the sheet's head is the picture, the title and the close button, as before", async () => {
    const { tr } = await boot("arabic", "off");
    const wn = await import("./whatsNew");
    const s = wn.buildHomeSheet({ tr, startWarmUp: () => {} }, { kind: "news", news: wn.latestNews()! }, () => {}).root as unknown as FakeElement;
    expect((s.querySelector(".wn-head") as FakeElement).children.map((c) => c.className)).toEqual(["wn-mark", "wn-title", "wn-x"]);
  });

  it("closing the sheet stops its reading", async () => {
    const { tr } = await boot("normal", "tap");
    const wn = await import("./whatsNew");
    const ra = await import("./readAloud");
    const s = wn.buildHomeSheet({ tr, startWarmUp: () => {} }, { kind: "news", news: wn.latestNews()! }, () => {}).root as unknown as FakeElement;
    doc.body.appendChild(s);
    (s.querySelector(".ra-say") as FakeElement).click();
    expect(ra.isReading()).toBe(true);
    (s.querySelector(".wn-done") as FakeElement).click();
    vi.advanceTimersByTime(ra.OWNER_CHECK_MS);
    expect(ra.isReading()).toBe(false);
  });
});

describe("the guided battle's coach", () => {
  it("a new step is a new line; the Sparks wait joining the same line is not", async () => {
    await boot("normal", "auto");
    const { spokenKey, TUTORIAL_LINES } = await import("./tutorialOverlay");
    const step: [string, string] = ["Drag the Knight to the glow!", ""];
    const hint: [string, string] = ["Hold and drag.", ""];
    expect(spokenKey(`${step[0]} ${TUTORIAL_LINES.waitSparks[0]}`, hint, false)).toBe(spokenKey(step[0], hint, false));
    expect(spokenKey(step[0], hint, true)).not.toBe(spokenKey(step[0], hint, false));
    expect(spokenKey("Now the Giant!", null, false)).not.toBe(spokenKey(step[0], null, false));
  });
});

// ============================================================================
// Round 10 integration: read-aloud with the other tracks of the round. It
// reads the new names (art and names), its speakers come with the screens
// that now load on first use (lighter start), and a Gatekeeper's results
// card reads in the order the eye meets it now that the new look sits under
// the name (rough spots).
// ============================================================================

/** Names this round took away: never read again. */
const RETIRED = /إنكشاري|المماليك|الغوطة|Meadow Warden|Fossil Finder|Forge Master|Tinker/;

describe("round 10 together", () => {
  it("(arabic) card info reads the Golden Age's new card names, never the old ones", async () => {
    const want: Record<string, string> = { musketeer: "حامل البندقية", "mega-knight": "فارس الرعد" };
    for (const [id, name] of Object.entries(want)) {
      const { tr, host } = await boot("arabic", "tap");
      const { openCardInfo } = await import("./screens/cardInfo");
      openCardInfo(ctxAt(tr, host, [...DEFAULT_DECK, id as CardId]), id as CardId);
      const sheet = doc.querySelector(".v2-cardinfo-sheet") as FakeElement;
      const said = hear(sheet.querySelector(".v2-ci-blurb .ra-say") as FakeElement);
      expect(said[0], id).toBe(name);
      expect(said.join(" "), id).not.toMatch(RETIRED);
    }
  });

  it("(arabic) What's new reads the new names and the new arena name", async () => {
    const { tr } = await boot("arabic", "tap");
    const wn = await import("./whatsNew");
    const s = wn.buildHomeSheet({ tr, startWarmUp: () => {} }, { kind: "news", news: wn.latestNews()! }, () => {}).root as unknown as FakeElement;
    doc.body.appendChild(s);
    const said = hear(s.querySelector(".wn-head .ra-say") as FakeElement).join(" ");
    for (const w of ["حامل البندقية", "فارس الرعد", "بساتين الرمّان"]) expect(said).toContain(w);
    expect(said).not.toMatch(RETIRED);
  });

  it("(normal) the Adventure Trail reads each Gatekeeper by the new title (Hazel, the Lighthouse Keeper)", async () => {
    const { tr, host } = await boot("normal", "tap");
    const { TRAIL } = await import("../content/adventure");
    const { recordTrailWin } = await import("../meta/adventureProgress");
    // Every battle of the first part won but its gate: the gate is open, with its speaker.
    const firstGate = TRAIL.findIndex((b) => b.gate);
    for (const b of TRAIL.slice(0, firstGate)) recordTrailWin(b.id, false, [], localStorage as never);
    const { openAdventure } = await import("./screens/adventure");
    openAdventure(ctxAt(tr, host), () => {});
    const gate = doc.querySelectorAll(".adv-stop.is-open").find((s) => s.querySelector(".adv-stop-who")) as FakeElement;
    expect(gate).toBeTruthy();
    const said = hear(gate.querySelector(".ra-say") as FakeElement);
    expect(said[1]).toBe("Gatekeeper: Hazel, the Lighthouse Keeper");
    expect(said.join(" ")).not.toMatch(RETIRED);
  });

  for (const edition of ["normal", "arabic"] as const) {
    it(`(${edition}) a Gatekeeper beaten: the speaker reads the name, then the new look under it, then its chip and where to find it`, async () => {
      await boot(edition, "tap");
      const { trailResultCard } = await import("./adventureWire");
      const { TRAIL, gatekeeperById } = await import("../content/adventure");
      const gate = TRAIL.find((b) => b.gate)!;
      const card = trailResultCard(
        { won: true, battle: gate, gate: gatekeeperById(gate.gate!), marks: [], first: true, next: null, finished: false, variant: "normal", gentle: false } as never,
        () => {},
      ) as unknown as FakeElement;
      doc.body.appendChild(card);
      const head = card.querySelector(".adv-result-gate") as FakeElement;
      // Beside the portrait: the beaten line, the name, and (rough spots) the new look's line.
      const besidePortrait = (head.children.find((c) => c.tagName === "DIV") as FakeElement).children.map(words);
      expect(besidePortrait).toHaveLength(3);
      const at = card.children.findIndex((c) => c.className === "adv-result-look");
      const chip = words(card.children[at]);
      const find = words(card.children[at + 1]);
      expect(find.length).toBeGreaterThan(5);
      expect(hear(head.querySelector(".ra-say") as FakeElement)).toEqual([...besidePortrait, chip, find]);
    });
  }

  for (const edition of ["normal", "arabic"] as const) {
    it(`(${edition}) screens that load on first use bring their speakers with them`, async () => {
      const { tr, host } = await boot(edition, "tap");
      const { cardInfoPiece, challengesPiece, adventurePiece } = await import("../app/pieces");
      const info = await cardInfoPiece.load();
      info.openCardInfo(ctxAt(tr, host), "knight");
      expect(speakers(doc.querySelector(".v2-cardinfo-sheet") as FakeElement).length, "card info").toBe(1);
      const ch = await challengesPiece.load();
      ch.openChallenges(ctxAt(tr, host));
      expect(doc.querySelectorAll(".v2-challenge").every((r) => r.querySelectorAll(".ra-say").length === 1), "challenges").toBe(true);
      const adv = await adventurePiece.load();
      adv.openAdventure(ctxAt(tr, host), () => {});
      expect(speakers(doc.querySelector(".adv-stop.is-open") as FakeElement).length, "adventure").toBe(1);
    });
  }
});
