/**
 * The Adventure Trail on screen (S38), in both editions: the trail screen
 * (only the next battle open, a won battle's Play again and Harder, a
 * gentler try after two misses, the banner marks, each Gatekeeper's
 * portrait and name), the Trail tab's tile, the battle's start card, and
 * what the end of a battle says and pays (any win opens the next battle;
 * gold the first time; a Gatekeeper's look; a miss costs nothing).
 */
// @ts-expect-error -- "node:fs" has no type declarations here; Vitest runs in Node.
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AppCtx } from "../../app/ctx";
import type { MatchEndPayload } from "../../app/hooks";
import { installFakeDom, type FakeDocument, type FakeElement } from "../fakeDom.testkit";
import { memoryKV, type KV } from "../../meta/kv";

vi.mock("./frame", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./frame")>()),
  mountSubscreen: (ctx: AppCtx, o: { id: string; title: string; build: (b: HTMLElement) => void }) => {
    const root = document.createElement("div");
    root.dataset.screen = o.id;
    root.dataset.title = o.title;
    const body = document.createElement("div");
    body.className = "v2-screen-body";
    root.appendChild(body);
    o.build(body);
    (ctx.pickerRoot as unknown as FakeElement).replaceChildren(root as unknown as FakeElement);
    return { root, body };
  },
  sfx: () => {},
}));

let doc: FakeDocument;
let store: KV & { data: Record<string, string> };

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function load(edition: "normal" | "arabic", seed: Record<string, string> = {}) {
  vi.resetModules();
  doc = installFakeDom();
  store = memoryKV({ "cr-clone-arena-theme": edition, ...seed }) as KV & { data: Record<string, string> };
  vi.stubGlobal("localStorage", store);
  vi.stubGlobal("sessionStorage", memoryKV());
  vi.stubGlobal("addEventListener", () => {});
  vi.stubGlobal("removeEventListener", () => {});
  vi.stubGlobal("location", { search: "", hash: "", href: "http://localhost/", pathname: "/", hostname: "localhost", host: "localhost", protocol: "http:", origin: "http://localhost" });
  const screen = await import("./adventure");
  const content = await import("../../content/adventure");
  const run = await import("../../match/adventureRun");
  const play = await import("../../match/adventurePlay");
  const wire = await import("../adventureWire");
  const words = await import("../adventureWords");
  const i18n = await import("../i18n");
  const progress = await import("../../meta/adventureProgress");
  const host = doc.createElement("div");
  doc.body.appendChild(host);
  const ctx = { tr: i18n.tr, pickerRoot: host, sound: {} } as unknown as AppCtx;
  return { screen, content, run, play, wire, words, i18n, progress, ctx };
}

const stop = (id: string) => doc.querySelector(`.adv-stop[data-id="${id}"]`) as FakeElement;
const labels = (el: FakeElement) => el.querySelectorAll("button").map((b) => b.textContent);
/** How many times a piece of markup appears (pictures are inserted as markup). */
const count = (el: FakeElement, bit: string): number =>
  [el, ...el.querySelectorAll("*")].map((e) => e.innerHTML).join("").split(bit).length - 1;

describe("the trail screen", () => {
  for (const ed of ["normal", "arabic"] as const) {
    it(`${ed}: a new player sees six parts and thirty battles, only the first open`, async () => {
      const t = await load(ed);
      const start = vi.fn();
      t.screen.openAdventure(t.ctx, start);
      expect(doc.querySelectorAll(".adv-part")).toHaveLength(6);
      expect(doc.querySelectorAll(".adv-stop")).toHaveLength(30);
      expect(doc.querySelectorAll(".adv-stop.is-open").map((s) => s.dataset.id)).toEqual(["adv-first-steps"]);
      expect(doc.querySelectorAll(".adv-stop.is-locked")).toHaveLength(29);
      expect(doc.querySelectorAll(".adv-stop.is-won")).toHaveLength(0);
      const first = stop("adv-first-steps");
      const gold = t.i18n.fmtNum(30);
      expect(labels(first)).toEqual([ed === "arabic" ? `العب · +${gold}\u00a0ذهب` : `Play · +${gold}\u00a0gold`]);
      // A locked battle shows its name, but no line and no button.
      expect(stop("adv-little-ones").querySelector(".adv-stop-line")).toBeNull();
      expect(stop("adv-little-ones").querySelectorAll("button")).toHaveLength(0);
      // Nothing to do with a harder version or a gentler try yet.
      expect(doc.querySelectorAll(".adv-stop button").length).toBe(1);
      (first.querySelector("button") as FakeElement).click();
      expect(start).toHaveBeenCalledWith(t.content.TRAIL[0], "normal");
      const text = doc.querySelector('[data-screen="adventure"]')!.textContent!;
      expect(text).not.toMatch(/\bstars?\b|timer|energy|hurry|countdown|نجم|نجوم|طاقة/i);
      if (ed === "arabic") expect(text).not.toMatch(/[A-Za-z0-9]/);
    });

    it(`${ed}: each part ends at its Gatekeeper, with this edition's portrait and name`, async () => {
      const t = await load(ed);
      t.screen.openAdventure(t.ctx, vi.fn());
      const gates = doc.querySelectorAll(".adv-stop.is-gate");
      expect(gates).toHaveLength(6);
      const art = await import("../adventureArt");
      gates.forEach((g, i) => {
        const gk = t.content.GATEKEEPERS[i];
        expect(g.querySelector(".adv-node")!.innerHTML).toBe(art.gatekeeperPortrait(gk.id, ed === "arabic"));
        expect(g.textContent).toContain(ed === "arabic" ? gk.name[1] : gk.name[0]);
        expect(g.textContent).toContain(ed === "arabic" ? gk.title[1] : gk.title[0]);
      });
    });
  }

  it("a won battle offers Play again and Harder; the next one opens; its marks show", async () => {
    const t = await load("normal", {
      "cr-clone-adventure": JSON.stringify({ won: ["adv-first-steps"], hard: [], marks: { "adv-first-steps": ["towers"] }, misses: {} }),
    });
    const start = vi.fn();
    t.screen.openAdventure(t.ctx, start);
    const won = stop("adv-first-steps");
    expect(won.className).toContain("is-won");
    expect(labels(won)).toEqual(["Play again", "Harder"]);
    expect(won.querySelector(".adv-node")!.getAttribute("aria-label")).toBe("A weaker King: Won");
    expect(count(won, "adv-mark-art is-earned")).toBe(1);
    expect(count(won, 'class="adv-mark-art')).toBe(3);
    expect(won.querySelector(".adv-marks")!.getAttribute("aria-label")).toContain("Keep all 3 towers: done");
    expect(stop("adv-little-ones").className).toContain("is-open");
    const harder = won.querySelectorAll("button").find((b) => b.textContent === "Harder") as FakeElement;
    harder.click();
    expect(start).toHaveBeenCalledWith(t.content.TRAIL[0], "hard");
  });

  it("after two tries that missed, a gentler try is offered beside Play", async () => {
    const t = await load("arabic", {
      "cr-clone-adventure": JSON.stringify({ won: [], hard: [], marks: {}, misses: { "adv-first-steps": 2 } }),
    });
    const start = vi.fn();
    t.screen.openAdventure(t.ctx, start);
    const first = stop("adv-first-steps");
    expect(labels(first)[1]).toBe("محاولة ألطف");
    (first.querySelectorAll("button")[1] as FakeElement).click();
    expect(start).toHaveBeenCalledWith(t.content.TRAIL[0], "gentle");
  });
});

describe("the Trail tab's tile", () => {
  it("names the next battle, then says every gate is open", async () => {
    let t = await load("normal");
    const open = vi.fn();
    const tile = t.screen.adventureTile(t.ctx, open) as unknown as FakeElement;
    expect(tile.querySelector("b")!.textContent).toBe("Adventure");
    expect(tile.querySelector("small")!.textContent).toBe("Next: First Steps");
    expect(tile.querySelector(".adv-tile-art")!.innerHTML).toContain("adv-portrait-art");
    tile.click();
    expect(open).toHaveBeenCalledTimes(1);
    const all = JSON.stringify({ won: (await import("../../content/adventure")).TRAIL.map((b) => b.id), hard: [], marks: {}, misses: {} });
    t = await load("arabic", { "cr-clone-adventure": all });
    const done = t.screen.adventureTile(t.ctx, vi.fn()) as unknown as FakeElement;
    expect(done.querySelector("b")!.textContent).toBe("المغامرة");
    expect(done.querySelector("small")!.textContent).toBe("كل البوابات مفتوحة!");
  });
});

const endOf = (battle: MatchEndPayload["battle"], o: Partial<MatchEndPayload> = {}): MatchEndPayload => ({
  kind: "adventure",
  winner: "player",
  mySide: "player",
  myCrowns: 1,
  theirCrowns: 0,
  trophyDelta: 0,
  online: false,
  battle,
  replay: false,
  sandbox: false,
  ...o,
});

describe("the Trail tab's quiet NEW (round 10)", () => {
  for (const ed of ["normal", "arabic"] as const) {
    it(`${ed}: the tile says NEW, standing still, until the Adventure first opens`, async () => {
      const t = await load(ed);
      const tile = t.screen.adventureTile(t.ctx, vi.fn()) as unknown as FakeElement;
      const mark = tile.querySelector(".v2-new") as FakeElement;
      expect(mark.textContent).toBe(ed === "arabic" ? "جديد" : "NEW");
      expect(mark.className).toContain("v2-new--quiet");
      t.screen.openAdventure(t.ctx, vi.fn());
      expect(JSON.parse(store.data["cr-clone-tiles-seen"])).toEqual(["adventure"]);
      expect((t.screen.adventureTile(t.ctx, vi.fn()) as unknown as FakeElement).querySelector(".v2-new")).toBeNull();
    });
  }

  it("round 10 together: the tile lives in the start (adventureTile.ts) and the screen loads on first use; opening it through its piece clears the NEW", async () => {
    const t = await load("arabic");
    const tileMod = await import("./adventureTile");
    const tile = tileMod.adventureTile(t.ctx, vi.fn()) as unknown as FakeElement;
    expect((tile.querySelector(".v2-new") as FakeElement).className).toContain("v2-new--quiet");
    const { adventurePiece } = await import("../../app/pieces");
    const screen = await adventurePiece.load();
    // The screen's own tile is the light file's (one function, wherever it is called from).
    expect(screen.adventureTile).toBe(tileMod.adventureTile);
    screen.openAdventure(t.ctx, vi.fn());
    expect((tileMod.adventureTile(t.ctx, vi.fn()) as unknown as FakeElement).querySelector(".v2-new")).toBeNull();
  });

  it("a player who already played the trail sees no NEW", async () => {
    for (const progress of [
      { won: ["adv-first-steps"], hard: [], marks: {}, misses: {} },
      { won: [], hard: [], marks: {}, misses: { "adv-first-steps": 1 } },
    ]) {
      const t = await load("normal", { "cr-clone-adventure": JSON.stringify(progress) });
      expect((t.screen.adventureTile(t.ctx, vi.fn()) as unknown as FakeElement).querySelector(".v2-new")).toBeNull();
    }
  });
});

describe("the end of a trail battle", () => {
  async function runOf(t: Awaited<ReturnType<typeof load>>, id: string, v: "normal" | "hard" | "gentle" = "normal") {
    const b = t.content.trailBattle(id)!;
    const r = new t.run.TrailRun(t.run.trailSetup(b, v, { deck: t.content.TYPICAL_DECKS[0], ...t.run.STARTER_LOADOUT }));
    t.play.setCurrentTrail(r);
    return r;
  }

  it("a win records it, pays its gold once, opens the next battle and says so; Play again reads Next battle", async () => {
    const t = await load("normal");
    const r = await runOf(t, "adv-first-steps");
    r.battle.result = { winner: "player", playerCrowns: 1, enemyCrowns: 0 };
    const pay = vi.fn();
    const res = t.play.settleTrail(r.battle, pay)!;
    expect(pay).toHaveBeenCalledWith(30);
    expect(res.won).toBe(true);
    expect(res.first).toBe(true);
    expect(res.next?.id).toBe("adv-little-ones");
    expect(res.marks).toEqual([
      { id: "towers", earned: true },
      { id: "crowns", earned: false },
      { id: "hard", earned: false },
    ]);
    expect(t.progress.loadAdventure().won).toEqual(["adv-first-steps"]);
    // Settled once: a second call gives the same answer and pays nothing more.
    expect(t.play.settleTrail(r.battle, pay)).toBe(res);
    expect(pay).toHaveBeenCalledTimes(1);
    expect(t.wire.trailAgainLabel(r.battle)).toBe("Next battle");
    const card = t.wire.trailResultCard(res, vi.fn()) as unknown as FakeElement;
    expect(card.textContent).toContain("Banner marks");
    expect(card.textContent).toContain("Keep all 3 towers");
    expect(card.textContent).toContain("Next battle open: Little Ones");
    expect(card.textContent).toContain("A harder battle is open here now.");
    expect(count(card, "adv-mark-art is-earned")).toBe(1);
    // Winning it again pays nothing: the gold is for the first win only.
    const again = await runOf(t, "adv-first-steps");
    again.battle.result = { winner: "player", playerCrowns: 1, enemyCrowns: 0 };
    expect(t.play.settleTrail(again.battle, pay)!.gold).toBe(0);
    expect(pay).toHaveBeenCalledTimes(1);
  });

  it("the harder version's first win pays a little and earns its mark", async () => {
    const t = await load("normal", { "cr-clone-adventure": JSON.stringify({ won: ["adv-first-steps"], hard: [], marks: {}, misses: {} }) });
    const r = await runOf(t, "adv-first-steps", "hard");
    r.battle.result = { winner: "player", playerCrowns: 1, enemyCrowns: 0 };
    const pay = vi.fn();
    const res = t.play.settleTrail(r.battle, pay)!;
    expect(pay).toHaveBeenCalledWith(t.content.HARD_GOLD);
    expect(res.marks.find((m) => m.id === "hard")?.earned).toBe(true);
    expect(t.progress.loadAdventure().hard).toEqual(["adv-first-steps"]);
  });

  for (const ed of ["normal", "arabic"] as const) {
    it(`${ed}: beating a Gatekeeper the first time shows them, and the look they give`, async () => {
      const t = await load(ed, {
        "cr-clone-adventure": JSON.stringify({ won: ["adv-first-steps", "adv-little-ones", "adv-big-push", "adv-help-coming"], hard: [], marks: {}, misses: {} }),
      });
      const r = await runOf(t, "adv-gate-1");
      r.battle.result = { winner: "player", playerCrowns: 3, enemyCrowns: 0 };
      r.battle.player.crowns = 3;
      const res = t.play.settleTrail(r.battle, vi.fn())!;
      expect(res.gate?.id).toBe("gk1");
      expect(res.next?.id).toBe("adv-triple");
      const card = t.wire.trailResultCard(res, vi.fn()) as unknown as FakeElement;
      const art = await import("../adventureArt");
      expect(card.querySelector(".adv-result-gate")!.innerHTML).toContain(art.gatekeeperPortrait("gk1", ed === "arabic"));
      const text = card.textContent!;
      if (ed === "arabic") {
        expect(text).toContain("هزمت سامي!");
        expect(text).toContain("ملابس الحماة: زيتوني");
        expect(text).not.toMatch(/[A-Za-z]/);
      } else {
        expect(text).toContain("You beat Hazel!");
        expect(text).toContain("Crew outfit: Olive");
      }
      // "A new look for your towers!" sits beside the portrait, under the name,
      // and its chip right under the portrait (round 10: a line higher, so a
      // phone shows it with the break reminder above).
      const head = card.querySelector(".adv-result-gate")!;
      expect(head.textContent).toContain(ed === "arabic" ? "مظهر جديد لأبراجك!" : t.i18n.tr(...t.words.RESULT_WORDS.newLook));
      expect(card.children.indexOf(card.querySelector(".adv-result-look")!)).toBe(card.children.indexOf(head) + 1);
      // The look is owned now: the wardrobe reads the Gatekeepers beaten.
      expect(t.progress.loadGatesBeaten()).toEqual(["gk1"]);
    });
  }

  it("a miss costs nothing and is counted; after two, the card offers a gentler try", async () => {
    const t = await load("arabic");
    const pay = vi.fn();
    const startGentle = vi.fn();
    const first = await runOf(t, "adv-first-steps");
    first.battle.result = { winner: "enemy", playerCrowns: 0, enemyCrowns: 1 };
    const r1 = t.play.settleTrail(first.battle, pay)!;
    expect(r1.won).toBe(false);
    expect(r1.gentle).toBe(false);
    expect(t.wire.trailResultCard(r1, startGentle)).toBeNull();
    expect(t.wire.trailAgainLabel(first.battle)).toBe("حاول مجددًا");
    const second = await runOf(t, "adv-first-steps");
    second.battle.result = { winner: "enemy", playerCrowns: 0, enemyCrowns: 1 };
    const r2 = t.play.settleTrail(second.battle, pay)!;
    expect(r2.gentle).toBe(true);
    expect(pay).not.toHaveBeenCalled();
    expect(t.progress.loadAdventure().won).toEqual([]);
    const card = t.wire.trailResultCard(r2, startGentle) as unknown as FakeElement;
    expect(card.textContent).toContain("هل تريد محاولة ألطف؟");
    (card.querySelector("button") as FakeElement).click();
    expect(startGentle).toHaveBeenCalledWith(r2.battle, "gentle");
    // Play again after a miss is the same battle, the same version.
    expect(t.play.againTarget(r2)).toEqual({ battle: r2.battle, variant: "normal" });
  });

  it("the results line shows only for a trail battle that was played", async () => {
    const t = await load("normal");
    const slots = await import("../../app/slots");
    const offLine = slots.registerResultExtra(() => document.createElement("p") as unknown as HTMLElement);
    const off = t.wire.registerAdventureResults(vi.fn());
    const r = await runOf(t, "adv-first-steps");
    r.battle.result = { winner: "player", playerCrowns: 1, enemyCrowns: 0 };
    t.play.settleTrail(r.battle, vi.fn());
    // The trail's card comes before a reward line registered earlier.
    const both = slots.resultExtras(endOf(r.battle)) as unknown as FakeElement[];
    expect(both.map((e) => e.tagName.toLowerCase())).toEqual(["div", "p"]);
    offLine();
    expect(slots.resultExtras(endOf(r.battle)).length).toBe(1);
    expect(slots.resultExtras(endOf(r.battle, { replay: true }))).toHaveLength(0);
    expect(slots.resultExtras(endOf(r.battle, { kind: "ladder" }))).toHaveLength(0);
    off();
  });
});

describe("the start card", () => {
  it("a Gatekeeper's: their portrait, full name and line; a battle's: its twist, name and line", async () => {
    const t = await load("arabic");
    const art = await import("../adventureArt");
    const gate = new t.run.TrailRun(t.run.trailSetup(t.content.trailBattle("adv-gate-2")!, "normal", { deck: t.content.TYPICAL_DECKS[1], ...t.run.STARTER_LOADOUT }));
    const c = t.wire.trailStartCard(gate);
    expect(c.art).toBe(art.gatekeeperPortrait("gk2", true));
    expect(c.head).toBe("ريم، قائدة القافلة");
    expect(c.sub).toBe(t.content.GATEKEEPERS[1].line[1]);
    expect(c.hint).toBeNull();
    const b = t.content.trailBattle("adv-triple")!;
    const hard = new t.run.TrailRun(t.run.trailSetup(b, "hard", { deck: t.content.TYPICAL_DECKS[1], ...t.run.STARTER_LOADOUT }));
    const h = t.wire.trailStartCard(hard);
    expect(h.head).toBe(b.name[1]);
    expect(h.sub).toBe(b.blurb[1]);
    expect(h.hint).toBe("المعركة الأصعب!");
    expect(t.wire.trailOpponentName(b)).toBe("روبوت المغامرة");
    expect(t.wire.trailOpponentName(t.content.trailBattle("adv-gate-2")!)).toBe("ريم");
    expect(t.wire.trailOpponentName(t.content.trailBattle("adv-big-push")!)).toBe("الهجوم الكبير");
  });

  it("a puzzle battle shows its goal chip; a gentler try shows its hint, the battle itself does not", async () => {
    const t = await load("normal");
    const b = t.content.trailBattle("adv-four-cards")!;
    const mk = (v: "normal" | "gentle") => new t.run.TrailRun(t.run.trailSetup(b, v, { deck: t.content.TYPICAL_DECKS[3], ...t.run.STARTER_LOADOUT }));
    const normal = t.wire.trailPuzzleClock(mk("normal"))!;
    expect(normal.clock).toBe(false);
    expect(normal.start.head).toBe("Knock down the left tower");
    expect(normal.start.hint).toBeNull();
    expect(t.wire.trailPuzzleClock(mk("gentle"))!.start.hint).toBe(b.puzzle!.hint[0]);
    expect(t.wire.trailPuzzleClock(new t.run.TrailRun(t.run.trailSetup(t.content.TRAIL[0], "normal", { deck: t.content.TYPICAL_DECKS[0], ...t.run.STARTER_LOADOUT })))).toBeNull();
  });
});

describe("a flyer battle and a deck that cannot reach flyers (review: a ground deck made it a wall)", () => {
  const GROUND = ["knight", "giant", "mini-pekka", "valkyrie", "hog-rider", "prince", "fireball", "skeletons"] as const;

  it("the trail knows its flyer battles, and the typical decks never get the tip", async () => {
    const t = await load("normal");
    const flyers = t.content.TRAIL.filter((b) => t.content.flyerBattle(b)).map((b) => b.id);
    expect(flyers).toEqual(expect.arrayContaining(["adv-sky-show", "adv-gate-5"]));
    expect(t.content.airHitters([...GROUND])).toBe(0);
    for (const b of t.content.TRAIL) {
      expect(t.content.needsAirHitters(b, t.content.TYPICAL_DECKS[b.chapter]), b.id).toBe(false);
      expect(t.content.needsAirHitters(b, [...GROUND]), b.id).toBe(flyers.includes(b.id));
    }
  });

  it("before the battle: the open row says so, with Change deck, which comes back to the trail", async () => {
    for (const edition of ["normal", "arabic"] as const) {
      const t = await load(edition, { "cr-clone-adventure": JSON.stringify({ won: t0Won(), hard: [], marks: {}, misses: {} }) });
      const openDeckPicker = vi.fn();
      const openAdventure = vi.fn();
      const ctx = { ...t.ctx, meta: { playerDeck: [...GROUND] }, openDeckPicker, openAdventure } as unknown as AppCtx;
      t.screen.openAdventure(ctx, vi.fn());
      const row = stop("adv-sky-show");
      expect(row.classList.contains("is-open")).toBe(true);
      const tip = row.querySelector(".adv-flyer-tip") as FakeElement;
      expect(tip.textContent).toContain(t.i18n.tr(...t.words.FLYER_WORDS.tip));
      (tip.querySelector("button") as FakeElement).click();
      const [opts] = openDeckPicker.mock.calls[0] as [{ mode: string; back: () => void }];
      expect(opts.mode).toBe("deck");
      opts.back();
      expect(openAdventure).toHaveBeenCalledTimes(1);
      // With cards that hit flyers, no tip.
      const ok = { ...ctx, meta: { playerDeck: [...t.content.TYPICAL_DECKS[2]] } } as unknown as AppCtx;
      t.screen.openAdventure(ok, vi.fn());
      expect(stop("adv-sky-show").querySelector(".adv-flyer-tip")).toBeNull();
    }
  });

  it("after a miss: the card says why and offers Change deck, even before the gentler try", async () => {
    const t = await load("arabic");
    const b = t.content.trailBattle("adv-sky-show")!;
    const run = new t.run.TrailRun(t.run.trailSetup(b, "normal", { deck: [...GROUND], ...t.run.STARTER_LOADOUT }));
    t.play.setCurrentTrail(run);
    run.battle.result = { winner: "enemy", playerCrowns: 0, enemyCrowns: 1 };
    const r = t.play.settleTrail(run.battle, vi.fn())!;
    expect(r.gentle).toBe(false);
    const changeDeck = vi.fn();
    const card = t.wire.trailResultCard(r, vi.fn(), { deck: () => [...GROUND], changeDeck }) as unknown as FakeElement;
    expect(card.textContent).toContain("جنودهم يطيرون! أضِف بطاقات تصيب الطائرين.");
    (card.querySelector(".adv-flyer-change") as FakeElement).click();
    expect(changeDeck).toHaveBeenCalledTimes(1);
    // A deck with flyer hitters: nothing to say yet.
    expect(t.wire.trailResultCard(r, vi.fn(), { deck: () => t.content.TYPICAL_DECKS[2], changeDeck })).toBeNull();
  });
});

/** Every battle before the Sky Show, won. */
function t0Won(): string[] {
  return ["adv-first-steps", "adv-little-ones", "adv-help-coming", "adv-gate-1", "adv-triple", "adv-cannon-towers", "adv-mirror", "adv-gate-2"];
}

describe("the trail's small fixes", () => {
  it("the Play button keeps its number with its word (a no-break space), the same layout in both languages", async () => {
    const t = await load("arabic");
    const [en, ar] = t.words.playWithGold(35);
    expect(en).toBe(`Play · +${t.i18n.fmtNum(35)}\u00a0gold`);
    expect(ar).toBe(`العب · +${t.i18n.fmtNum(35)}\u00a0ذهب`);
    expect(ar).not.toMatch(/[()]/);
    const challenges = readFileSync(decodeURIComponent(new URL("./challenges.ts", import.meta.url).pathname), "utf8") as string;
    expect(challenges).not.toContain("ذهب)");
  });

  it("a locked stop never goes see-through: the path's line must not cross a Gatekeeper's face", () => {
    const css = (readFileSync(decodeURIComponent(new URL("../styles/adventure.css", import.meta.url).pathname), "utf8") as string).replace(/\/\*[\s\S]*?\*\//g, "");
    const locked = css.match(/\.adv-stop\.is-locked \{([^}]*)\}/)?.[1] ?? "";
    expect(locked).not.toMatch(/opacity/);
    expect(css).toMatch(/\.adv-stop\.is-locked > \.adv-stop-body \{[^}]*opacity/);
    // The path runs behind the stops, and the node is solid.
    expect(css).toMatch(/\.adv-node \{[^}]*z-index: 1;[^}]*background:/);
  });

  it("the trail's words are plain for young readers (no idioms)", async () => {
    const t = await load("normal");
    const all = t.content.TRAIL.flatMap((b) => [b.blurb[0], b.name[0]]).join(" ");
    expect(all).not.toMatch(/Keep your head/);
    expect(t.content.trailBattle("adv-last-march")!.blurb[0]).toBe("Every lane gets busy. Stay calm!");
  });
});
