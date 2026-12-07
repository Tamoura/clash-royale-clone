import { describe, expect, it } from "vitest";
import { DEFAULT_DECK, getCard, type CardId } from "../game/cards";
import { ARENAS } from "./arenas";
import {
  BANNERS_KEY,
  BANNER_CARDS,
  CARDS_FOR,
  RUN_TRIES,
  autoFillDecks,
  bannerPool,
  cardRole,
  cardsOwned,
  decksValid,
  endRun,
  freeCards,
  freshBanners,
  isRunNew,
  loadBanners,
  markOpened,
  nextFoe,
  openSizes,
  pendingOpenToasts,
  placeCard,
  recordBattle,
  refillRun,
  repairRun,
  runStatus,
  sanitizeBanners,
  saveBanners,
  startRun,
  storedBanners,
  type BannerRun,
} from "./fourBanners";
import { memoryKV } from "./kv";
import { applySave, decodeSave, encodeSave, gatherSave, type SaveStore } from "./saveCode";
import { isProgressKey, saveKeyDef } from "./saveKeys";

function device(seed: Record<string, string> = {}): SaveStore & { data: Record<string, string> } {
  const kv = memoryKV(seed);
  return {
    data: kv.data,
    getItem: kv.getItem,
    setItem: kv.setItem,
    removeItem: (k) => void delete kv.data[k],
    get length() {
      return Object.keys(kv.data).length;
    },
    key: (i) => Object.keys(kv.data)[i] ?? null,
  };
}

const cardsUpTo = (arena: number): CardId[] => ARENAS.slice(0, arena + 1).flatMap((a) => a.unlocks);
const ALL = cardsUpTo(10);

describe("which runs a collection opens", () => {
  it("counts the 44 found cards: never the Studio champion (round 11 added three)", () => {
    expect(BANNER_CARDS).toHaveLength(44);
    expect(BANNER_CARDS).not.toContain("champion");
    expect(cardsOwned([...ALL, "champion"])).toBe(44);
  });

  it("Two Banners at 16 cards, Four Banners at 32: enough for every deck with no card twice", () => {
    expect(CARDS_FOR).toEqual({ 2: 16, 4: 32 });
    expect(openSizes(DEFAULT_DECK)).toEqual([]);
    expect(openSizes(ALL.slice(0, 15))).toEqual([]);
    expect(openSizes(ALL.slice(0, 16))).toEqual([2]);
    expect(openSizes(ALL.slice(0, 31))).toEqual([2]);
    expect(openSizes(ALL.slice(0, 32))).toEqual([2, 4]);
    expect(openSizes(ALL)).toEqual([2, 4]);
  });
});

describe("Auto-fill", () => {
  it("builds every deck of eight with no card in two decks, from owned cards only", () => {
    for (const owned of [ALL.slice(0, 16), cardsUpTo(3), cardsUpTo(7), ALL]) {
      for (const n of [2, 4]) {
        const decks = autoFillDecks(bannerPool(owned), n);
        if (owned.length < n * 8) {
          expect(decks).toBeNull();
          continue;
        }
        expect(decks).not.toBeNull();
        expect(decksValid(decks!, n)).toBe(true);
        for (const id of decks!.flat()) expect(owned).toContain(id);
      }
    }
  });

  it("gives each deck something to attack with, something that hits the air and a spell (while there are enough)", () => {
    for (const owned of [ALL.slice(0, 16), cardsUpTo(3), ALL.slice(0, 32), ALL]) {
      const n = owned.length >= 32 ? 4 : 2;
      const spells = bannerPool(owned).filter((id) => cardRole(id) === "spell").length;
      for (const deck of autoFillDecks(bannerPool(owned), n)!) {
        const roles = deck.map(cardRole);
        expect(roles, deck.join()).toContain("attacker");
        expect(roles.some((r) => r === "air"), deck.join()).toBe(true);
        if (spells >= n) expect(roles.some((r) => r === "spell"), deck.join()).toBe(true);
        // At most one card of 6 Sparks or more.
        expect(deck.filter((id) => getCard(id).cost >= 6).length, deck.join()).toBeLessThanOrEqual(1);
      }
    }
  });

  it("gives the same decks for the same cards", () => {
    expect(autoFillDecks(bannerPool(ALL), 4)).toEqual(autoFillDecks(bannerPool([...ALL].reverse()), 4));
  });

  it("never uses the champion or a card the child does not own", () => {
    const decks = autoFillDecks(bannerPool([...cardsUpTo(7), "champion"]), 4)!;
    expect(decks.flat()).not.toContain("champion");
  });
});

/** Round 11's new cards: left out of OWNED, so these runs keep the 33-card collection they were written for. */
const ROUND_11: readonly CardId[] = ["lamp-keeper", "toymaker", "kite-flyer"];
const OWNED = cardsUpTo(7).filter((id) => !ROUND_11.includes(id)); // 33 cards

function newRun(size: 2 | 4 = 4): BannerRun {
  const s = startRun(freshBanners(), size, OWNED);
  if (!s?.run) throw new Error("no run");
  return s.run;
}

describe("a run", () => {
  it("starts with Auto-fill's decks, three tries and no banner", () => {
    const s = startRun(freshBanners(), 4, OWNED)!;
    expect(s.run).toMatchObject({ id: 1, size: 4, planted: 0, tries: RUN_TRIES });
    expect(decksValid(s.run!.decks, 4)).toBe(true);
    expect(s.started).toBe(1);
    expect(runStatus(s.run!)).toBe("battle");
    expect(startRun(freshBanners(), 4, cardsUpTo(5))).toBeNull(); // 25 cards: too few
  });

  it("a win plants the next banner, a loss uses a try, a draw changes nothing", () => {
    let s = startRun(freshBanners(), 4, OWNED)!;
    s = recordBattle(s, 1, 0, "win");
    expect(s.run).toMatchObject({ planted: 1, tries: 3 });
    s = recordBattle(s, 1, 1, "loss");
    expect(s.run).toMatchObject({ planted: 1, tries: 2 });
    s = recordBattle(s, 1, 1, "draw");
    expect(s.run).toMatchObject({ planted: 1, tries: 2 });
  });

  it("after a loss the same bot plays one step gentler, until it is beaten (and an old save reads as not gentler)", () => {
    let s = startRun(freshBanners(), 4, OWNED)!;
    const first = nextFoe(s.run!);
    expect(first.tier).toBe("easy");
    expect(s.run!.softer).toBe(false);
    s = recordBattle(s, 1, 0, "loss");
    expect(s.run!.softer).toBe(true);
    expect(nextFoe(s.run!)).toMatchObject({ id: first.id, tier: "rookie", deck: first.deck });
    s = recordBattle(s, 1, 0, "draw");
    expect(s.run!.softer).toBe(true);
    s = recordBattle(s, 1, 0, "win");
    expect(s.run!.softer).toBe(false);
    expect(nextFoe(s.run!).tier).toBe("easy");
    // Kept in the save; a save from before has none.
    s = recordBattle(s, 1, 1, "loss");
    expect(sanitizeBanners(JSON.parse(JSON.stringify(s))).run!.softer).toBe(true);
    const old = JSON.parse(JSON.stringify(s));
    delete old.run.softer;
    expect(sanitizeBanners(old).run!.softer).toBe(false);
    // The gentlest bot stays the gentlest.
    expect(nextFoe({ size: 2, planted: 0, softer: true }).tier).toBe("practice");
  });

  it("ignores a result for another run or a banner already planted", () => {
    let s = startRun(freshBanners(), 2, OWNED)!;
    s = recordBattle(s, 1, 0, "win");
    expect(recordBattle(s, 1, 0, "win")).toBe(s); // banner 1 again
    expect(recordBattle(s, 7, 1, "win")).toBe(s); // another run
    expect(recordBattle(endRun(s), 1, 1, "win").run).toBeNull();
  });

  it("the last banner finishes the run and counts it, once", () => {
    let s = startRun(freshBanners(), 2, OWNED)!;
    s = recordBattle(s, 1, 0, "win");
    s = recordBattle(s, 1, 1, "win");
    expect(runStatus(s.run!)).toBe("won");
    expect(s.done).toEqual({ two: 1, four: 0 });
    expect(recordBattle(s, 1, 2, "win")).toBe(s);
    s = startRun(s, 4, OWNED)!;
    expect(s.run!.id).toBe(2);
    for (let i = 0; i < 4; i++) s = recordBattle(s, 2, i, "win");
    expect(s.done).toEqual({ two: 1, four: 1 });
  });

  it("is over with no tries left; banners planted stay planted", () => {
    let s = startRun(freshBanners(), 4, OWNED)!;
    s = recordBattle(s, 1, 0, "win");
    for (let i = 0; i < 3; i++) s = recordBattle(s, 1, 1, "loss");
    expect(s.run).toMatchObject({ planted: 1, tries: 0 });
    expect(runStatus(s.run!)).toBe("over");
    expect(recordBattle(s, 1, 1, "win")).toBe(s);
    expect(s.done).toEqual({ two: 0, four: 0 });
  });
});

describe("swapping a card", () => {
  it("a free card replaces the one in the slot", () => {
    const run = newRun();
    const free = freeCards(run, OWNED);
    expect(free).toHaveLength(1);
    const res = placeCard(run, 2, 3, free[0], OWNED);
    if (!("run" in res)) throw new Error("refused");
    expect(res.run.decks[2][3]).toBe(free[0]);
    expect(res.swappedWith).toBeNull();
    expect(freeCards(res.run, OWNED)).toEqual([run.decks[2][3]]);
    expect(decksValid(res.run.decks, 4)).toBe(true);
  });

  it("a card from another banner changes places, so no card is in two decks", () => {
    const run = newRun();
    const card = run.decks[3][5];
    const res = placeCard(run, 1, 0, card, OWNED);
    if (!("run" in res)) throw new Error("refused");
    expect(res.swappedWith).toBe(3);
    expect(res.run.decks[1][0]).toBe(card);
    expect(res.run.decks[3][5]).toBe(run.decks[1][0]);
    expect(decksValid(res.run.decks, 4)).toBe(true);
    expect(run.decks[3][5]).toBe(card); // the old run is not changed
  });

  it("a planted banner's deck never changes, and its cards stay there", () => {
    let s = startRun(freshBanners(), 4, OWNED)!;
    s = recordBattle(s, 1, 0, "win");
    const run = s.run!;
    expect(placeCard(run, 0, 0, freeCards(run, OWNED)[0], OWNED)).toEqual({ refused: "planted" });
    expect(placeCard(run, 1, 0, run.decks[0][2], OWNED)).toEqual({ refused: "locked" });
    expect(placeCard(run, 1, 0, run.decks[1][4], OWNED)).toEqual({ refused: "same" });
    expect(placeCard(run, 1, 0, "champion", OWNED)).toEqual({ refused: "unknown" });
    expect(placeCard(run, 1, 0, "comet", OWNED)).toEqual({ refused: "unknown" }); // not owned
  });

  it("Auto-fill again keeps the planted decks", () => {
    let s = startRun(freshBanners(), 4, ALL)!;
    s = recordBattle(s, 1, 0, "win");
    const swapped = placeCard(s.run!, 2, 0, s.run!.decks[3][0], ALL);
    if (!("run" in swapped)) throw new Error("refused");
    const again = refillRun(swapped.run, ALL)!;
    expect(again.decks[0]).toEqual(s.run!.decks[0]);
    expect(decksValid(again.decks, 4)).toBe(true);
    expect(again.decks.slice(1).flat()).not.toContain(s.run!.decks[0][0]);
  });

  it("a loaded run with a card the child does not have is filled again", () => {
    const run = newRun(2);
    expect(repairRun(run, OWNED)).toBe(run);
    const fewer = OWNED.filter((id) => id !== run.decks[1][0]);
    const fixed = repairRun(run, fewer)!;
    expect(fixed.decks.flat()).not.toContain(run.decks[1][0]);
    expect(decksValid(fixed.decks, 2)).toBe(true);
    expect(repairRun(run, OWNED.slice(0, 10))).toBeNull();
  });
});

describe("storage", () => {
  it("is progress: each player's own, and in save codes", () => {
    expect(saveKeyDef(BANNERS_KEY)?.cls).toBe("progress");
    expect(isProgressKey(BANNERS_KEY)).toBe(true);
  });

  it("a save code carries the run (and the runs finished) to another tablet; a code from before leaves no run", async () => {
    const run = recordBattle(startRun(freshBanners(), 4, OWNED)!, 1, 0, "win");
    const a = device({ "cr-clone-trophies": "1700", "cr-clone-owned": JSON.stringify(OWNED) });
    saveBanners({ ...run, done: { two: 2, four: 0 } }, a);
    const back = await decodeSave(await encodeSave(gatherSave(a, 1_800_000_000_000)));
    expect(back.ok).toBe(true);
    if (!back.ok) return;
    expect(back.dropped).toEqual([]);
    const b = device({ "cr-clone-trophies": "5" });
    expect(applySave(b, back.data).ok).toBe(true);
    expect(loadBanners(b)).toEqual({ ...run, done: { two: 2, four: 0 } });
    // A tablet with a run loads a code that has none: its run goes with the rest of its progress.
    const c = device({ [BANNERS_KEY]: b.data[BANNERS_KEY] });
    const old = await decodeSave(await encodeSave(gatherSave(device({ "cr-clone-trophies": "40" }), 1_800_000_000_000)));
    if (!old.ok) throw new Error("bad code");
    expect(applySave(c, old.data).ok).toBe(true);
    expect(loadBanners(c).run).toBeNull();
  });

  it("saves and loads a run whole", () => {
    const kv = memoryKV();
    expect(storedBanners(kv)).toBeNull();
    const s = recordBattle(startRun(freshBanners(), 4, OWNED)!, 1, 0, "win");
    saveBanners(s, kv);
    expect(loadBanners(kv)).toEqual(s);
  });

  it("drops anything odd: a deck with a repeat, an unknown card, a wrong size", () => {
    const run = newRun(2);
    const bad = (decks: unknown) => sanitizeBanners({ run: { ...run, decks } }).run;
    expect(bad([run.decks[0], run.decks[0]])).toBeNull();
    expect(bad([run.decks[0], [...run.decks[1].slice(0, 7), "dragon-king"]])).toBeNull();
    expect(bad([run.decks[0]])).toBeNull();
    expect(sanitizeBanners({ run: { ...run, size: 3 } }).run).toBeNull();
    expect(sanitizeBanners({ run: { ...run, planted: 9, tries: 99 } }).run).toMatchObject({ planted: 2, tries: 3 });
    expect(sanitizeBanners("x")).toEqual(freshBanners());
    expect(sanitizeBanners({ done: { two: -1, four: "x" }, toasted: [2, 2, 5], opened: [4] })).toMatchObject({
      done: { two: 0, four: 0 },
      toasted: [2],
      opened: [4],
    });
  });
});

describe("telling the child", () => {
  it("a player who already had the cards gets no toast (What's new tells them); the tile shows NEW", () => {
    const { sizes, state } = pendingOpenToasts(null, ALL);
    expect(sizes).toEqual([]);
    expect(state.toasted).toEqual([2, 4]);
    expect(isRunNew(state, ALL)).toBe(true);
    expect(isRunNew(markOpened(state, ALL), ALL)).toBe(false);
  });

  it("a run that opens later is told once", () => {
    const seeded = pendingOpenToasts(null, ALL.slice(0, 20)).state;
    expect(seeded.toasted).toEqual([2]);
    const later = pendingOpenToasts(seeded, ALL.slice(0, 32));
    expect(later.sizes).toEqual([4]);
    expect(pendingOpenToasts(later.state, ALL.slice(0, 32)).sizes).toEqual([]);
  });

  it("the NEW badge returns when Four Banners opens after Two Banners was opened", () => {
    const opened = markOpened(freshBanners(), ALL.slice(0, 20));
    expect(isRunNew(opened, ALL.slice(0, 20))).toBe(false);
    expect(isRunNew(opened, ALL.slice(0, 32))).toBe(true);
    expect(isRunNew(freshBanners(), ALL.slice(0, 10))).toBe(false);
  });
});
