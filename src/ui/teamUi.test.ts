/**
 * Team up (S44) on screen, in both editions: the first-time guide (three
 * steps, each read aloud by its speaker when a grown-up has read-aloud on,
 * and by itself with Auto), the overlay's calm team words (no clock while
 * a teammate gets ready, reconnects or decides to play again), the result
 * card that says the team won together, the HUD that shows the teammate's
 * crest and nickname beside ours and plays from our own seat, What's new's
 * line, and every new line kept to eight words a sentence.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { addTeammate, createTeamBattle } from "../game/team";
import { createBattle } from "../game/battle";
import { DEFAULT_DECK, type CardId } from "../game/cards";
import { installFakeDom, type FakeDocument, type FakeElement } from "./fakeDom.testkit";
import { MemStore, installFakeSpeech, localAr, localEn, type FakeSynth } from "./fakeSpeech.testkit";
import { longestSentence, WORDS_PER_LINE } from "./wordCount";
import type { SessionView } from "../net/session";

type Edition = "normal" | "arabic";

let doc: FakeDocument;
let synth: FakeSynth;

/** A page in one edition, read-aloud as asked, with the tablet's own voice. */
async function boot(edition: Edition, readAloud: "off" | "tap" | "auto" = "off"): Promise<void> {
  vi.resetModules();
  doc = installFakeDom();
  const store = new MemStore();
  store.setItem("cr-clone-arena-theme", edition);
  if (readAloud !== "off") store.setItem("cr-clone-read-aloud", readAloud);
  vi.stubGlobal("localStorage", store);
  vi.stubGlobal("sessionStorage", new MemStore());
  vi.stubGlobal("addEventListener", () => {});
  vi.stubGlobal("removeEventListener", () => {});
  synth = installFakeSpeech([edition === "arabic" ? localAr : localEn]);
}

const words = (el: FakeElement | null): string => (el?.textContent ?? "").replace(/\s+/g, " ").trim();

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval"] });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("the words", () => {
  it("every Team up line is eight words or fewer a sentence, in both languages", async () => {
    const { TEAM_WORDS } = await import("../match/teamPlay");
    for (const [k, [en, ar]] of Object.entries(TEAM_WORDS)) {
      expect(longestSentence(en), `${k}: ${en}`).toBeLessThanOrEqual(WORDS_PER_LINE);
      expect(longestSentence(ar), `${k}: ${ar}`).toBeLessThanOrEqual(WORDS_PER_LINE);
    }
  });

  for (const edition of ["normal", "arabic"] as const) {
    it(`(${edition}) the computer is named by its level, and every name says Bot`, async () => {
      await boot(edition);
      const t = await import("../match/teamPlay");
      expect(t.teamFoeName(1)).toBe(edition === "arabic" ? "روبوت ودود" : "Friendly Bot");
      expect(t.teamFoeName(0)).toBe(edition === "arabic" ? "روبوت إحماء" : "Warm-up Bot");
      for (const lv of t.TEAM_LEVELS) expect(t.teamFoeName(lv)).toMatch(edition === "arabic" ? /روبوت/ : /Bot$/);
      expect(t.withAgainst("Brave Lion 12", 3)).toBe(edition === "arabic" ? "مع Brave Lion 12 ضد روبوت متكافئ." : "With Brave Lion 12 against the Fair Bot.");
    });
  }

  it("the level and the guide are remembered for this player, and unreadable storage never nags", async () => {
    await boot("normal");
    const t = await import("../match/teamPlay");
    const store = new MemStore();
    expect(t.savedTeamLevel(store)).toBe(1);
    t.saveTeamLevel(3, store);
    expect(t.savedTeamLevel(store)).toBe(3);
    t.saveTeamLevel(9, store);
    expect(t.savedTeamLevel(store)).toBe(3);
    store.setItem(t.TEAM_LEVEL_KEY, "x");
    expect(t.savedTeamLevel(store)).toBe(1);
    expect(t.teamGuideSeen(store)).toBe(false);
    t.markTeamGuideSeen(store);
    expect(t.teamGuideSeen(store)).toBe(true);
    expect(t.teamGuideSeen(null)).toBe(true);
    const broken = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); } };
    expect(t.teamGuideSeen(broken)).toBe(true);
    expect(t.savedTeamLevel(broken)).toBe(1);
  });

  it("the computer at each level is the ladder's own tier", async () => {
    await boot("normal");
    const { teamFoeProfile } = await import("../match/teamPlay");
    const { DIFFICULTIES } = await import("../match/difficulty");
    expect(teamFoeProfile(0)).toBe(DIFFICULTIES.practice);
    expect(teamFoeProfile(4)).toBe(DIFFICULTIES.hard);
    expect(teamFoeProfile(99)).toBe(DIFFICULTIES.hard);
  });

  it("a team game is a friend game: never the Helper, never Slower pace", async () => {
    await boot("normal");
    const { helperFits, slowerFits } = await import("../match/assist");
    // main.ts armAssist asks with online true for every friend game, Team up included.
    const team = { kind: "ladder" as const, guest: false, trailPuzzle: null, online: true, tutorial: false, watching: false };
    expect(helperFits(team)).toBe(false);
    expect(slowerFits(team)).toBe(false);
  });
});

describe("the first-time guide", () => {
  for (const edition of ["normal", "arabic"] as const) {
    it(`(${edition}) three steps, Next, then Got it or Let's go`, async () => {
      await boot(edition);
      const { teamGuide } = await import("./teamGuide");
      const { TEAM_WORDS } = await import("../match/teamPlay");
      const w = (k: keyof typeof TEAM_WORDS): string => TEAM_WORDS[k][edition === "arabic" ? 1 : 0];
      for (const finish of ["gotIt", "go"] as const) {
        const done = vi.fn();
        const g = teamGuide({ crest: 4, finish, onDone: done });
        doc.body.appendChild(g.el as unknown as FakeElement);
        const el = g.el as unknown as FakeElement;
        const seen: string[] = [];
        for (let i = 0; i < 3; i++) {
          seen.push(words(el.querySelector(".tg-title")));
          expect(el.dataset.step).toBe(String(i + 1));
          const next = el.querySelector(".tg-next") as FakeElement;
          expect(words(next)).toBe(i < 2 ? w("next") : w(finish));
          expect(done).not.toHaveBeenCalled();
          next.click();
        }
        expect(seen).toEqual([w("step1Title"), w("step2Title"), w("step3Title")]);
        expect(done).toHaveBeenCalledTimes(1);
        g.dispose();
      }
    });

    it(`(${edition}) each step's speaker reads its title and line, as shown`, async () => {
      await boot(edition, "tap");
      const { teamGuide } = await import("./teamGuide");
      const g = teamGuide({ crest: 0, finish: "go", onDone: () => {} });
      const el = g.el as unknown as FakeElement;
      doc.body.appendChild(el);
      for (let i = 0; i < 3; i++) {
        const say = el.querySelector(".tg-say") as FakeElement;
        expect(say.hidden).toBe(false);
        const before = synth.spoken.length;
        say.click();
        for (let n = 0; n < 5 && synth.speaking; n++) synth.finish();
        expect(synth.spoken.slice(before).map((u) => u.text)).toEqual([words(el.querySelector(".tg-title")), words(el.querySelector(".tg-line"))]);
        expect(synth.spoken.every((u) => u.voice?.localService === true)).toBe(true);
        (el.querySelector(".tg-next") as FakeElement).click();
      }
      g.dispose();
    });
  }

  it("Auto reads each step as it shows; Off shows no speaker and says nothing", async () => {
    await boot("normal", "auto");
    let { teamGuide } = await import("./teamGuide");
    let g = teamGuide({ crest: 0, finish: "go", onDone: () => {} });
    doc.body.appendChild(g.el as unknown as FakeElement);
    expect(synth.spoken.map((u) => u.text)).toContain("Side by side");
    g.dispose();
    await boot("normal", "off");
    ({ teamGuide } = await import("./teamGuide"));
    g = teamGuide({ crest: 0, finish: "go", onDone: () => {} });
    doc.body.appendChild(g.el as unknown as FakeElement);
    expect((g.el as unknown as FakeElement).querySelector(".tg-say")).toBeNull();
    expect(synth.spoken).toEqual([]);
    g.dispose();
  });

  it("draws only plain shapes and the game's icons: no writing in its pictures", async () => {
    await boot("normal");
    const { TEAM_BOT_SVG } = await import("./teamGuide");
    expect(TEAM_BOT_SVG).not.toMatch(/<text|polygon|star/i);
    expect(TEAM_BOT_SVG).toMatch(/^<svg[^>]*aria-hidden="true"/);
  });
});

describe("the overlay in a team game", () => {
  const card = async (edition: Edition, v: SessionView) => {
    await boot(edition);
    const { overlayCard } = await import("./onlineOverlay");
    return overlayCard(v, "playing", false, true);
  };

  it("a teammate getting ready: calm, no clock, a way out after a while", async () => {
    const early = await card("normal", { t: "teamWait", ms: 300 });
    expect(early).toBeNull();
    const c = (await card("normal", { t: "teamWait", ms: 4000 }))!;
    expect(c.title).toBe("Your teammate is getting ready…");
    expect(c.timer).toBeUndefined();
    expect(c.actions).toEqual([]);
    expect(c.blocking).toBe(false);
    expect((await card("normal", { t: "teamWait", ms: 60_000 }))!.actions).toEqual(["leave"]);
    expect((await card("arabic", { t: "teamWait", ms: 4000 }))!.title).toBe("زميلك يستعد…");
  });

  it("waiting, reconnecting, paused: the teammate's words and never a countdown", async () => {
    for (const edition of ["normal", "arabic"] as const) {
      const stalled = (await card(edition, { t: "stalled", ms: 2000 }))!;
      const dropped = (await card(edition, { t: "peerDropped", graceLeft: 17 }))!;
      const paused = (await card(edition, { t: "peerPaused" }))!;
      for (const c of [stalled, dropped, paused]) expect(c.timer).toBeUndefined();
      if (edition === "normal") {
        expect([stalled.title, dropped.title, paused.title]).toEqual(["Waiting for your teammate…", "Your teammate is reconnecting…", "Your teammate paused"]);
      } else {
        expect([stalled.title, dropped.title, paused.title]).toEqual(["بانتظار زميلك…", "زميلك يعيد الاتصال…", "أوقف زميلك اللعبة مؤقتًا"]);
      }
    }
  });

  it("a teammate who had to go: a calm card for five seconds once the battle shows, never over the results", async () => {
    await boot("normal");
    const { NoticeClock, NOTICE_MS } = await import("./onlineOverlay");
    const n = new NoticeClock();
    expect(n.at(0, false)).toBeNull();
    n.set("Your teammate had to go. Keep going!", "users");
    // The overlay first asks once the battle is on screen (after the guide): the five seconds start then.
    expect(n.at(60_000, false)).toEqual({ text: "Your teammate had to go. Keep going!", icon: "users" });
    expect(n.at(60_000 + NOTICE_MS - 100, false)).not.toBeNull();
    expect(n.at(60_000 + NOTICE_MS, false)).toBeNull();
    expect(n.at(60_000 + NOTICE_MS + 1, false)).toBeNull();
    expect(NOTICE_MS).toBeGreaterThanOrEqual(4000);
    // A battle that ends drops it: never over the result screen, and never back after.
    n.set("The connection dropped. Keep going on your own!", "wifi");
    expect(n.at(1, false)?.icon).toBe("wifi");
    expect(n.at(2, true)).toBeNull();
    expect(n.at(3, false)).toBeNull();
    // Leaving the room clears it.
    n.set("x", "users");
    n.clear();
    expect(n.at(4, false)).toBeNull();
  });

  it("the notice's first sentence is its title, and Keep going! sits under it, in both editions", async () => {
    for (const edition of ["normal", "arabic"] as const) {
      await boot(edition);
      const { noticeLines } = await import("./onlineOverlay");
      const { teamWord } = await import("../match/teamPlay");
      const left = noticeLines(teamWord("aloneLeft"));
      const lost = noticeLines(teamWord("aloneLost"));
      if (edition === "normal") {
        expect(left).toEqual({ title: "Your teammate had to go.", body: "Keep going!" });
        expect(lost).toEqual({ title: "The connection dropped.", body: "Keep going on your own!" });
      } else {
        expect(left).toEqual({ title: "اضطر زميلك إلى المغادرة.", body: "واصل اللعب!" });
        expect(lost).toEqual({ title: "انقطع الاتصال.", body: "واصل اللعب وحدك!" });
      }
      expect(noticeLines("One line")).toEqual({ title: "One line" });
    }
  });

  it("the card when one friend plays on alone says the computer slows down too, in both editions", async () => {
    for (const edition of ["normal", "arabic"] as const) {
      await boot(edition);
      const { noticeLines } = await import("./onlineOverlay");
      const { teamAloneLine } = await import("../match/teamPlay");
      const left = noticeLines(teamAloneLine("left"));
      const lost = noticeLines(teamAloneLine("lost"));
      const apart = noticeLines(teamAloneLine("desync"));
      if (edition === "normal") {
        expect(left).toEqual({ title: "Your teammate had to go.", body: "Keep going! The computer slows down too." });
        expect(lost.body).toBe("Keep going on your own! The computer slows down too.");
        expect(apart.body).toBe("Keep going! The computer slows down too.");
        expect(teamAloneLine("stalled")).toBe(teamAloneLine("left"));
      } else {
        expect(left).toEqual({ title: "اضطر زميلك إلى المغادرة.", body: "واصل اللعب! والكمبيوتر يبطئ أيضًا." });
        expect(lost.body).toBe("واصل اللعب وحدك! والكمبيوتر يبطئ أيضًا.");
      }
    }
  });

  it("a teammate who goes before the first battle is the teammate, never 'your opponent'", async () => {
    for (const edition of ["normal", "arabic"] as const) {
      await boot(edition);
      const { leftBeforeStart } = await import("./screens/lobby");
      if (edition === "normal") {
        expect(leftBeforeStart(true)).toBe("Your teammate left before the game started.");
        expect(leftBeforeStart(false)).toBe("Your opponent left before the match started.");
      } else {
        expect(leftBeforeStart(true)).toBe("غادر زميلك قبل بدء المباراة.");
        expect(leftBeforeStart(false)).toBe("غادر خصمك قبل بدء المباراة.");
      }
    }
  });

  it("Play again is calm: waiting for the teammate to tap it too, with Cancel", async () => {
    const c = (await card("normal", { t: "rematchWait" }))!;
    expect(c.title).toBe("Waiting for your teammate…");
    expect(c.body).toBe("They need to tap Play again too.");
    expect(c.actions).toEqual(["cancel"]);
    expect(c.timer).toBeUndefined();
  });

  it("the result line: the teammate wants to play again, or left (a new team game)", async () => {
    for (const edition of ["normal", "arabic"] as const) {
      await boot(edition);
      const { offerContent } = await import("./onlineOverlay");
      const again = offerContent("rematch", false, true)!;
      const left = offerContent("left", false, true)!;
      expect(again.action).toBe("rematch");
      expect(left.action).toBe("lobby");
      if (edition === "normal") {
        expect([again.text, again.button]).toEqual(["Your teammate wants to play again!", "Play again"]);
        expect([left.text, left.button]).toEqual(["Your teammate left the game", "New team game"]);
      } else {
        expect([again.text, again.button]).toEqual(["زميلك يريد اللعب مجددًا!", "العب مجددًا"]);
        expect([left.text, left.button]).toEqual(["غادر زميلك المباراة", "مباراة فريق جديدة"]);
      }
      // A friend game against each other keeps its own words.
      expect(offerContent("rematch", false)!.text).toBe(edition === "normal" ? "Your friend wants a rematch! Tap Rematch" : "صديقك يريد مباراة ثأرية! اضغط «مباراة ثأرية»");
    }
  });
});

describe("the team's result card", () => {
  for (const edition of ["normal", "arabic"] as const) {
    it(`(${edition}) a win together counts for both; a loss is a kind word; alone says so`, async () => {
      await boot(edition);
      const { teamResultCard } = await import("../match/online");
      const mate = { nick: 12, crest: 7, tower: "princess" as const, ability: null };
      const win = teamResultCard("win", mate, 1, false) as unknown as FakeElement;
      const lines = (el: FakeElement): string[] => (el.querySelector(".res-team__words") as FakeElement).children.map((c) => words(c));
      const ar = edition === "arabic";
      expect(lines(win)[0]).toBe(ar ? "فزتما معًا!" : "You won together!");
      expect(lines(win)[1]).toMatch(ar ? /ضد روبوت ودود\.$/ : /against the Friendly Bot\.$/);
      expect(lines(win)[2]).toBe(ar ? "يُحتسب الفوز لكليكما." : "The win counts for both of you.");
      const { icon } = await import("./icons");
      expect((win.querySelector(".res-team__crests") as FakeElement).innerHTML).toBe(icon("crest-0") + icon("crest-7"));
      const loss = teamResultCard("loss", mate, 1, false) as unknown as FakeElement;
      expect(lines(loss)).toHaveLength(2);
      expect(lines(loss)[0]).toBe(ar ? "محاولة جميلة يا فريق!" : "Good try, team!");
      const alone = teamResultCard("win", mate, 1, true) as unknown as FakeElement;
      expect(lines(alone)[2]).toBe(ar ? "أنهيت المباراة وحدك." : "You finished on your own.");
    });
  }
});

describe("the HUD in a team game", () => {
  it("plays from our own seat: our hand and Sparks, the team's crowns and King's power", async () => {
    await boot("normal");
    const { hudModel } = await import("../render3d/hudModel");
    const b = createBattle(DEFAULT_DECK, DEFAULT_DECK, {}, 1, {}, { player: "rally" });
    const guestDeck: CardId[] = ["valkyrie", "hog-rider", "skeletons", "zap", "cannon", "wizard", "minions", "tombstone"];
    addTeammate(b, "player", guestDeck);
    b.player.elixir = { amount: 9 };
    b.player.mate!.elixir = { amount: 2 };
    b.player.crowns = 1;
    b.player.abilityCharge = 1;
    const mine = hudModel(b, "player");
    const theirs = hudModel(b, "player", 0, undefined, 1);
    expect(mine.elixirInt).toBe(9);
    expect(theirs.elixirInt).toBe(2);
    expect(theirs.hand.map((h) => h.id).every((id) => guestDeck.includes(id))).toBe(true);
    expect(mine.hand.map((h) => h.id).every((id) => DEFAULT_DECK.includes(id))).toBe(true);
    expect(theirs.crowns.me).toBe(1);
    expect(theirs.ability).toEqual({ id: "rally", pct: 100, ready: true });
    // A cheap card lights up only from the seat's own bar.
    const cheap = theirs.hand.find((h) => (h.cost ?? 99) <= 2);
    if (cheap) expect(cheap.affordable).toBe(true);
    expect(theirs.hand.filter((h) => (h.cost ?? 0) > 2).every((h) => !h.affordable)).toBe(true);
  });

  it("our banner shows the teammate's crest and nickname beside ours, and dims them once they have gone", async () => {
    await boot("normal");
    vi.stubGlobal("addEventListener", () => {});
    const { Hud } = await import("../render3d/hud");
    const top = doc.createElement("div");
    const wrap = doc.createElement("div");
    const bottom = doc.createElement("div");
    const overlay = doc.createElement("div");
    wrap.appendChild(bottom);
    doc.body.append(top, wrap, overlay);
    let away = false;
    const hud = new Hud(top as never, bottom as never, overlay as never, {
      onSelectCard: () => {},
      onDeployAt: () => {},
      onRestart: () => {},
      isOnline: () => true,
      opponentLabel: () => ({ name: "Friendly Bot" }),
      teammateLabel: () => ({ name: "Brave Lion 12", short: "Lion 12", crest: 7, away }),
      seat: () => 1,
    });
    const { battle } = createTeamBattle({ hostDeck: DEFAULT_DECK, guestDeck: DEFAULT_DECK, foe: { thinkInterval: 4, pushAt: 10 }, seed: 3 });
    hud.update(battle, "player");
    const mine = top.querySelector(".crowns.player") as FakeElement;
    const mateBadge = mine.querySelector(".hud-mate") as FakeElement;
    expect(mateBadge.hidden).toBe(false);
    const { icon } = await import("./icons");
    expect(mateBadge.innerHTML).toBe(icon("crest-7"));
    expect(words(mine.querySelector(".pmate .pname-full"))).toBe("Brave Lion 12");
    expect(words(mine.querySelector(".pmate .pname-short"))).toBe("Lion 12");
    expect(mine.getAttribute("aria-label")).toBe("You and Brave Lion 12: crowns");
    expect(words(top.querySelector(".crowns.enemy .pname"))).toBe("Friendly Bot");
    expect(mine.classList.contains("mate-away")).toBe(false);
    away = true;
    hud.setCallbacks({});
    expect(mine.classList.contains("mate-away")).toBe(true);
    // Any other battle: no teammate on the banner.
    hud.setCallbacks({ teammateLabel: () => null });
    expect(mateBadge.hidden).toBe(true);
    expect((mine.querySelector(".pmate") as FakeElement).hidden).toBe(true);
  });
});

describe("What's new", () => {
  for (const edition of ["normal", "arabic"] as const) {
    it(`(${edition}) round 11 says Team up while friend games are on, and not when they are off`, async () => {
      await boot(edition);
      const { NEWS, newsItemsFor } = await import("./whatsNew");
      const r11 = NEWS.find((n) => n.id === "2026-12-round-11")!;
      const on = newsItemsFor(r11, edition === "arabic", true).map((i) => i.pic);
      const off = newsItemsFor(r11, edition === "arabic", false).map((i) => i.pic);
      expect(on).toContain("team");
      expect(off).not.toContain("team");
      const item = r11.items.find((i) => i.pic === "team")!;
      expect(item.title).toEqual(["Team up with a friend", "العبا معًا كفريق"]);
      for (const s of [...item.title, ...(item.line ?? [])]) expect(longestSentence(s)).toBeLessThanOrEqual(WORDS_PER_LINE);
    });
  }
});
