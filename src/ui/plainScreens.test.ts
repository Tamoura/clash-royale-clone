/**
 * Round 5, "the small things children trip over" (S26): Mirror's info says
 * what Mirror does, the Problem report keeps the test switch off the
 * screen, one card total everywhere, plain words, signal bars for the
 * connection, a next step on the server error, "Normal" for the default
 * mode, labelled setup chips, a big X on every sheet, Start in Battle
 * setup, and no dice picture anywhere.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
// The project ships no Node typings (browser code only); Vitest runs in Node.
// @ts-expect-error -- "node:fs" has no type declarations here.
import { readFileSync, readdirSync, statSync } from "node:fs";
import type { AppCtx } from "../app/ctx";
import { DECK, DEFAULT_DECK, type CardId } from "../game/cards";
import { TUTORED_KEY } from "../game/tutorial";
import { GAME_MODES } from "../match/modes";
import { cardTotals } from "../meta/collection";
import { cardStatsAtLevel } from "../render/cardinfo";
import { installFakeDom, type FakeDocument, type FakeElement } from "./fakeDom.testkit";

// Settings and the tutorial overlay are not under test: keep their import chains out.
vi.mock("./screens/settings", () => ({ openSettings: () => {} }));
vi.mock("./tutorialOverlay", () => ({ startTutorial: () => {}, HAND_SVG: "" }));
// Card art needs a real canvas.
vi.mock("./cardFrame", () => ({ makeCardCanvas: () => document.createElement("canvas") }));
vi.mock("../render3d/cardportraits", () => ({ cardPortrait: () => null, invalidatePortrait: () => {} }));

function memStorage(init: Record<string, string> = {}): Storage & { data: Record<string, string> } {
  const data: Record<string, string> = { ...init };
  return {
    data,
    get length() {
      return Object.keys(data).length;
    },
    key: (i: number) => Object.keys(data)[i] ?? null,
    getItem: (k: string) => data[k] ?? null,
    setItem: (k: string, v: string) => void (data[k] = String(v)),
    removeItem: (k: string) => void delete data[k],
    clear: () => Object.keys(data).forEach((k) => delete data[k]),
  } as Storage & { data: Record<string, string> };
}

let doc: FakeDocument;

/** Fresh modules on a tablet in one edition ("normal" = Classic, "arabic" = Golden Age). */
async function boot(edition: "normal" | "arabic", init: Record<string, string> = {}) {
  vi.resetModules();
  doc = installFakeDom();
  vi.stubGlobal("localStorage", memStorage({ "cr-clone-arena-theme": edition, [TUTORED_KEY]: "1", ...init }));
  vi.stubGlobal("sessionStorage", memStorage());
  vi.stubGlobal("addEventListener", () => {});
  vi.stubGlobal("removeEventListener", () => {});
  vi.stubGlobal("location", { search: "", hash: "", href: "http://localhost/", pathname: "/", hostname: "localhost", host: "localhost", protocol: "http:", origin: "http://localhost" });
  const i18n = await import("./i18n");
  return { tr: i18n.tr };
}

function ctxAt(tr: AppCtx["tr"], trophies = 0, owned: CardId[] = DEFAULT_DECK.slice()): AppCtx {
  return {
    tr,
    sound: {},
    meta: {
      profile: { trophies, owned, gold: 0, shards: {}, levels: {}, deck: DEFAULT_DECK.slice() },
      achievements: { counters: { bestTrophies: trophies, wins: 0, chests: 0 }, claimed: [] },
      season: { best: trophies, key: "2026-12", history: [] },
      cardLevels: {},
      playerDeck: DEFAULT_DECK.slice(),
      gameMode: GAME_MODES[0],
      difficulty: "auto",
      towerTroop: "princess",
      abilityChoice: "rally",
    },
    openChallenges: vi.fn(),
    openDeckPicker: vi.fn(),
    closeDeckPicker: vi.fn(),
    openLobby: vi.fn(),
    startLadder: vi.fn(),
    persistProfile: () => {},
  } as unknown as AppCtx;
}

const en = (a: string): string => a;
const ar = (_a: string, b: string): string => b;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("Mirror's info says what Mirror does", () => {
  it("three picture lines, the true cost rule, and no stat bars", async () => {
    await boot("normal");
    const { howItWorks } = await import("./screens/cardInfo");
    const lines = howItWorks("mirror", en)!;
    expect(lines.map((l) => l.text)).toEqual(["Copies the last card you played.", "Costs that card's Sparks, plus 1.", "Play another card first."]);
    expect(lines.map((l) => l.icon)).toEqual(["copy", "elixir", "hourglass"]);
    expect(howItWorks("mirror", ar)!.map((l) => l.text).join(" ")).toMatch(/شرار/);
    for (const id of DECK) if (id !== "mirror") expect(howItWorks(id, en), id).toBeNull();
  });

  it("the sheet has no radius row, no 'Everything in the area' and no next-level column", async () => {
    const { tr } = await boot("normal");
    const { openCardInfo } = await import("./screens/cardInfo");
    openCardInfo(ctxAt(tr, 3000, [...DEFAULT_DECK, "mirror"]), "mirror");
    const info = doc.querySelector(".v2-cardinfo")!;
    expect(info.querySelector(".v2-ci-statgrid")).toBeNull();
    expect(info.querySelectorAll(".v2-ci-how li").length).toBe(3);
    const text = info.textContent;
    expect(text).not.toMatch(/Area|tiles|Radius|Everything in the area|Hits/);
    expect(text).toContain("Costs that card's Sparks, plus 1.");
    // Other cards keep their pictures.
    doc = installFakeDom();
    openCardInfo(ctxAt(tr), "knight");
    expect(doc.querySelector(".v2-cardinfo .v2-ci-statgrid")).not.toBeNull();
  });

  it("Rage and Heal help your own troops: their row never says they hit", async () => {
    const { targetsRow } = await import("./screens/cardInfo");
    for (const id of ["rage", "heal"] as CardId[]) {
      const row = targetsRow(id, cardStatsAtLevel(id, 1), en);
      expect(row.label, id).toBe("Helps");
      expect(row.words, id).toBe("Your troops in the area");
    }
    expect(targetsRow("fireball", cardStatsAtLevel("fireball", 1), en).label).toBe("Hits");
    expect(targetsRow("freeze", cardStatsAtLevel("freeze", 1), en).label).toBe("Hits");
    expect(targetsRow("knight", cardStatsAtLevel("knight", 1), en).words).toBe("Ground");
  });

  it("speed gets a picture beside its word (turtle, boot or rabbit)", async () => {
    const { tr } = await boot("normal");
    const { openCardInfo } = await import("./screens/cardInfo");
    openCardInfo(ctxAt(tr), "giant");
    const speed = doc.querySelector('.v2-ci-stat[data-stat="speed"] .v2-ci-stat__num')!;
    expect(speed.innerHTML).toContain("v2-ci-pace");
    expect(speed.textContent).toBe("Slow");
  });
});

describe("one card total everywhere", () => {
  it("found counts real cards; the total is every findable card, plus the champion once made", () => {
    const findable = DECK.filter((id) => id !== "champion");
    expect(cardTotals(findable)).toEqual({ found: findable.length, total: findable.length });
    expect(cardTotals([...findable, "champion"])).toEqual({ found: DECK.length, total: DECK.length });
    // A stray id from an old save never pushes found past the total.
    expect(cardTotals(["knight", "not-a-card" as CardId])).toEqual({ found: 1, total: findable.length });
  });

  it("Profile and the Cards tab show the same numbers", async () => {
    const { tr } = await boot("normal");
    const owned = DECK.filter((id) => id !== "champion");
    const ctx = ctxAt(tr, 3000, owned);
    const { buildCollectionGroups } = await import("./screens/collection");
    const host = doc.createElement("div") as unknown as HTMLElement;
    buildCollectionGroups(ctx, host, () => {});
    const cardsTab = (host as unknown as FakeElement).querySelector(".v2-found .v2-count")!.textContent;
    expect(cardsTab).toBe(`${owned.length} / ${owned.length}`);
    // Profile reads the same helper (not DECK.length, which counts the unmade champion).
    const profileSrc = readFileSync(new URL("./screens/profile.ts", import.meta.url), "utf8") as string;
    expect(profileSrc).toContain("countFraction(cards.found, cards.total, ARABIC)");
    expect(profileSrc).not.toMatch(/DECK\.length/);
  });

  it("Me's stats show no skull: Losses wear a gentle shield", () => {
    const profileSrc = readFileSync(new URL("./screens/profile.ts", import.meta.url), "utf8") as string;
    expect(profileSrc).not.toMatch(/stat\("skull"/);
    expect(profileSrc).toContain('stat("shield", fmtNum(loadLosses())');
  });
});

describe("plain words", () => {
  const source = (p: string): string => readFileSync(new URL(p, import.meta.url), "utf8") as string;

  it("trophy battles and the first win bonus, never 'ladder' or 'first clear' on screen", () => {
    const home = source("./screens/home.ts");
    // The Shop's "Your gifts" card is gone (S20): the Gifts screen says it.
    expect(source("./screens/chests.ts")).toContain('"Every win brings a gift. ');
    expect(home).toContain('"Puzzles with a first win bonus"');
    // The last trophy battle's older tape is listed on the Watch screen (S43).
    expect(source("./screens/watch.ts")).toContain('"Last trophy battle"');
    expect(source("../match/rewards.ts")).toContain("First win bonus! +");
    // No player-facing string says ladder, first clear or cleared (comments may).
    const shown = /tr\(\s*[`"][^`"]*\b(ladder|first[- ]clear|Cleared)\b/i;
    for (const file of ["./screens/home.ts", "./screens/challenges.ts", "../match/rewards.ts", "../meta/rewardsWire.ts", "./screens/road.ts", "./screens/watch.ts"]) {
      expect(source(file), file).not.toMatch(shown);
    }
  });

  it("English numbers have a thousands separator too", () => {
    // Every English line that puts a raw ${number} before a counted word.
    // Read over the whole file, so a tr( whose words start on the next line is seen too.
    // A deck's locked cards are at most eight (deckPicker.ts codeLockedText), never a thousand.
    const raw = /tr\(\s*`[^`]*\$\{(?!fmtNum|fmtTime|en\(|formatNum|names\.length\})[^}]*\}\s*(trophies|gold|gems|shards|HP|damage|wins|cards|sparks)\b/g;
    const files: string[] = [];
    const walk = (dir: URL): void => {
      for (const name of readdirSync(dir) as string[]) {
        const u = new URL(name, dir);
        if (statSync(u).isDirectory()) walk(new URL(`${name}/`, dir));
        else if (name.endsWith(".ts") && !name.endsWith(".test.ts") && !name.endsWith(".testkit.ts")) files.push(u.pathname);
      }
    };
    walk(new URL("./", import.meta.url));
    walk(new URL("../meta/", import.meta.url));
    walk(new URL("../match/", import.meta.url));
    files.push(new URL("../render/cardinfo.ts", import.meta.url).pathname, new URL("../render3d/hudModel.ts", import.meta.url).pathname);
    const bad: string[] = [];
    for (const f of files) {
      const text = readFileSync(f, "utf8") as string;
      for (const m of text.matchAll(raw)) bad.push(`${f.split("/src/")[1]}:${text.slice(0, m.index).split("\n").length}`);
    }
    expect(bad).toEqual([]);
    // The scan sees a tr( split over lines (the season card's "best 3,200 trophies" is one).
    const split = "tr(\n      `${seasonName(item.key)}: best ${item.best} trophies`,";
    expect([...split.matchAll(raw)].length).toBe(1);
    expect(source("../meta/rewardsWire.ts")).toContain("best ${fmtNum(item.best)} trophies");
  });

  it("'best 3,200 trophies', '1,000 gold': English groups thousands", async () => {
    const { tr } = await boot("normal");
    const { fmtNum } = await import("./i18n");
    expect(fmtNum(3200)).toBe("3,200");
    const { cardTile } = await import("./screens/collection");
    // A locked card's goal names its trophies with a separator.
    const tile = cardTile(ctxAt(tr, 0, ["knight"]), "mega-knight", () => {}) as unknown as FakeElement;
    expect(tile.getAttribute("aria-label")).toMatch(/Unlocks at \d{1,3},\d{3} trophies\.|It can drop/);
  });

  it("card info says 'hits a whole group', never the lone word 'splash'", async () => {
    await boot("normal");
    const { cardStatLines } = await import("../render/cardinfo");
    const { cardInfoTraits } = await import("./screens/cardInfo");
    for (const id of DECK) expect(cardInfoTraits(cardStatLines(id)).join(" · "), id).not.toMatch(/splash/i);
    // The Wizard's fireballs hit everyone around their target.
    expect(cardInfoTraits(cardStatLines("wizard")).join(" · ")).toContain("hits a whole group");
    await boot("arabic");
    const arLines = (await import("../render/cardinfo")).cardStatLines("wizard").join(" ");
    expect(arLines).toContain("يضرب مجموعة كاملة");
    expect(arLines).not.toContain("ضرر منطقة");
  });

  it("one shard is a shard: '1 more shard needed', 'Craft 1 shard'; more are shards", async () => {
    const { tr } = await boot("normal");
    const { openCardInfo } = await import("./screens/cardInfo");
    const { upgradeCost } = await import("../meta/economy");
    const need = upgradeCost("common", 1)!.shards;
    const sheet = (have: number): { hint: string; craft: string } => {
      doc = installFakeDom();
      const ctx = ctxAt(tr);
      (ctx.meta.profile as { shards: Record<string, number> }).shards = { knight: have };
      openCardInfo(ctx, "knight");
      const info = doc.querySelector(".v2-cardinfo")!;
      const craft = info.querySelectorAll("button").find((b) => /Craft/.test(b.textContent));
      return { hint: info.querySelector(".v2-ci-hint")!.textContent, craft: craft?.textContent ?? "" };
    };
    const one = sheet(need - 1);
    expect(one.hint).toBe("1 more shard needed. Open gifts, or craft it with gold.");
    expect(one.craft).toMatch(/^Craft 1 shard \(/);
    const three = sheet(need - 3);
    expect(three.hint).toBe("3 more shards needed. Open gifts, or craft them with gold.");
    expect(three.craft).toMatch(/^Craft 3 shards \(/);
  });

  it("the server error says what to do next", async () => {
    await boot("normal");
    const lobby = await import("./screens/lobby");
    expect(lobby.failText("unreachable", "join")).toBe("Couldn't reach the game server. Ask a grown-up to check the Wi-Fi.");
    await boot("arabic");
    const lobbyAr = await import("./screens/lobby");
    expect(lobbyAr.failText("unreachable", "create")).toContain("الواي فاي");
  });
});

describe("the connection as 1 to 3 bars", () => {
  it("bars, not milliseconds", async () => {
    await boot("normal");
    const { connectionBars, connectionWords } = await import("./onlineOverlay");
    expect(connectionBars(40)).toBe(3);
    expect(connectionBars(180)).toBe(2);
    expect(connectionBars(900)).toBe(1);
    expect(connectionBars(-1)).toBe(0);
    expect(connectionWords(3)).toBe("Connection: good, 3 of 3 bars");
    expect(connectionWords(0)).toBe("Connection lost");
    for (const n of [0, 1, 2, 3] as const) expect(connectionWords(n)).not.toMatch(/ms|millisecond/);
    const src = readFileSync(new URL("./onlineOverlay.ts", import.meta.url), "utf8") as string;
    expect(src).not.toMatch(/ms`|م\.ث|ملّي/);
  });
});

describe("Normal, and setup chips that say what they are", () => {
  it("the default mode is Normal in both editions, everywhere it is named", async () => {
    for (const edition of ["normal", "arabic"] as const) {
      const { tr } = await boot(edition);
      const setup = await import("./screens/battleSetup");
      const { GAME_MODES: modes } = await import("../match/modes");
      expect(setup.modeLabel(ctxAt(tr), modes[0])).toBe(edition === "normal" ? "Normal" : "عادي");
      expect(modes[0].id).toBe("classic"); // the saved choice keeps its id
      expect(modes[0].name).toBe("Normal");
    }
  });

  it("the chip row names the tower troop and the King's ability in words", async () => {
    const { tr } = await boot("normal");
    const setup = await import("./screens/battleSetup");
    const ctx = ctxAt(tr, 99_999);
    const row = setup.setupChipRow(ctx, () => {}) as unknown as FakeElement;
    expect(row.innerHTML).toContain("Normal");
    expect(row.innerHTML).toContain(setup.towerChipLabel(ctx, "princess"));
    expect(row.innerHTML).toContain("King: Royal Rally");
    expect(row.innerHTML).toMatch(/^<span class="v2-setup-chips">/);
    expect(row.innerHTML).not.toContain("is-icon");
    // Nothing new here: the sliders button carries no NEW pill.
    expect(row.querySelector(".v2-setup-more")!.querySelector(".v2-new")).toBeNull();
    await boot("arabic");
    const setupAr = await import("./screens/battleSetup");
    const { towerTroopName } = await import("../render/towerTroopText");
    const { tr: trAr } = await import("./i18n");
    expect(setupAr.towerChipLabel(ctxAt(trAr), "princess")).toBe(`البرج: ${towerTroopName("princess")}`);
    expect(setupAr.kingChipLabel(ctxAt(trAr), "rally")).toMatch(/^الملك: /);
  });
});

describe("new setup options say NEW in words (S20: a red dot means something to collect)", () => {
  it("the sliders button carries a NEW pill, never a dot", async () => {
    for (const edition of ["normal", "arabic"] as const) {
      // A record with nothing seen yet: every setup option unlocked here is new.
      const { tr } = await boot(edition, { "cr-clone-seen-unlocks": JSON.stringify({ toasted: [], seen: [] }) });
      const setup = await import("./screens/battleSetup");
      const frame = await import("./screens/frame");
      const ctx = ctxAt(tr, 99_999);
      expect(frame.isFeatureNew(ctx, "abilities")).toBe(true);
      const row = setup.setupChipRow(ctx, () => {}) as unknown as FakeElement;
      const more = row.querySelector(".v2-setup-more")!;
      const pill = more.querySelector(".v2-new")!;
      expect(pill).not.toBeNull();
      expect(pill.textContent).toBe(edition === "normal" ? "NEW" : "جديد");
      expect(row.getAttribute("aria-description")).toBe(edition === "normal" ? "New options unlocked" : "خيارات جديدة مفتوحة");
    }
    const css = (readFileSync(new URL("./styles/home.css", import.meta.url), "utf8") as string).replace(/\/\*[\s\S]*?\*\//g, "");
    expect(css).not.toMatch(/\.v2-setup-more\.has-new::after/);
    expect(css).toMatch(/\.v2-setup-more \.v2-new \{/);
  });
});

describe("a big X on every sheet, and Start in Battle setup", () => {
  it("every kit sheet has a 48 px X that closes it", async () => {
    await boot("normal");
    const { sheet } = await import("./components");
    let closed = 0;
    const s = sheet({ title: "Anything", content: doc.createElement("div") as unknown as HTMLElement, onClose: () => closed++ });
    const x = (s.el as unknown as FakeElement).querySelector(".ui-sheet__close")!;
    expect(x).not.toBeNull();
    expect(x.getAttribute("aria-label")).toBe("Close");
    expect(x.innerHTML).toContain("ui-icon");
    x.click();
    vi.advanceTimersByTime(500);
    expect(closed).toBe(1);
  });

  it("Battle setup has Start: it closes the sheet and starts the battle with the saved setup", async () => {
    const { tr } = await boot("normal");
    const setup = await import("./screens/battleSetup");
    const ctx = ctxAt(tr);
    setup.openBattleSetup(ctx);
    const sheetEl = doc.querySelector(".v2-setup-sheet")!;
    expect(sheetEl.querySelector(".ui-sheet__close")).not.toBeNull();
    const start = sheetEl.querySelector(".v2-setup-start")!;
    expect(start.textContent).toBe("Start");
    start.click();
    expect(ctx.startLadder).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(500);
    expect(doc.querySelector(".v2-setup-sheet")).toBeNull();
  });

  it("an unplayable deck opens the deck editor instead of a battle", async () => {
    const { tr } = await boot("normal");
    const setup = await import("./screens/battleSetup");
    const ctx = ctxAt(tr, 0, ["knight"]);
    setup.startSetupBattle(ctx);
    expect(ctx.startLadder).not.toHaveBeenCalled();
    expect(ctx.openDeckPicker).toHaveBeenCalledWith({ mode: "battle" });
  });
});

describe("no dice anywhere", () => {
  it("no screen asks for a dice picture", () => {
    const files: string[] = [];
    const walk = (dir: URL): void => {
      for (const name of readdirSync(dir) as string[]) {
        const u = new URL(name, dir);
        if (statSync(u).isDirectory()) walk(new URL(`${name}/`, dir));
        else if (name.endsWith(".ts") && !name.endsWith(".test.ts")) files.push(u.pathname);
      }
    };
    walk(new URL("../", import.meta.url));
    const bad = files.filter((f) => /["']dice["']|🎲/.test(readFileSync(f, "utf8") as string));
    expect(bad).toEqual([]);
  });
});
