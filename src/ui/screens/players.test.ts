/**
 * Players on one tablet (S61), on screen: "Who is playing?" at the start of
 * a visit with two players or more (and never with one), switching, adding
 * a player who starts fresh, the Me tab's card, and removing a player
 * behind a long press (or the grown-ups gate once it is wired).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { on } from "../../app/hooks";
import { resetLeavingForTests, setMyGen, tabIsLeaving } from "../../app/playersBoot";
import { problemReport } from "../../app/problemLog";
import { addPlayer, readBundles, readRoster, removePlayer, removedPlayers, switchPlayer, type PlayerBundle } from "../../meta/players";
import { fullGame, testStore, type TestStore } from "../../meta/players.testkit";
import { gatherSave } from "../../meta/saveCode";
import { FakeEvent, installFakeDom, type FakeDocument, type FakeElement } from "../fakeDom.testkit";
import { longestSentence, WORDS_PER_LINE } from "../wordCount";
import { GIFT_PULSE_KEY } from "./chests";
import {
  AFTER_HOLD_MS,
  HOLD_TO_REMOVE_MS,
  PLAYER_PICKED_KEY,
  PLAYER_WORDS,
  WHO_AGAIN_AFTER_MS,
  WHO_SCREEN,
  bringBackRow,
  bringBackRows,
  bundleSaveStore,
  noteRecovery,
  onVisibility,
  openRemovePlayer,
  openWhoIsPlaying,
  playerLabel,
  playersCard,
  resetAwayForTests,
  setGrownUpGate,
  whoIsPlayingDue,
} from "./players";
import { otherPlayersLine } from "./saveSheet";
import { ARABIC } from "../../render3d/theme";
import { tr as trBoth } from "../i18n";

/** The words in the edition the tests run in (the Golden Age when there is no stored edition). */
const L = (pair: readonly [string, string]): string => pair[ARABIC ? 1 : 0];

vi.mock("../components", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../components")>()),
  toast: vi.fn(),
}));

const NOW = Date.parse("2026-12-04T10:00:00Z");
const tr = (en: string): string => en;

/** A tablet with `n` players, the first playing (450 trophies), the others with their own trophies. */
function tablet(n: number): TestStore {
  const s = testStore({ ...fullGame("A"), "cr-clone-trophies": "450" });
  for (let i = 1; i < n; i++) {
    const gen = readRoster(s)?.gen ?? 0;
    const added = addPlayer(s, i + 2, gen, NOW);
    if (!added.ok) throw new Error(added.reason);
    switchPlayer(s, added.id, { gen, now: NOW });
    s.setItem("cr-clone-trophies", String(i * 100));
  }
  if (n > 1) switchPlayer(s, "p1", { gen: readRoster(s)!.gen, now: NOW });
  setMyGen(readRoster(s)?.gen ?? 0);
  return s;
}

/** The kept game of the `i`th removed player (newest first). */
function readBundlesOfRemoved(s: TestStore, i: number): PlayerBundle {
  return removedPlayers(s)[i].bundle;
}

function session(): TestStore {
  return testStore();
}

const q = (doc: FakeDocument, sel: string): FakeElement | null => doc.querySelector(sel) as unknown as FakeElement | null;
const qa = (doc: FakeDocument, sel: string): FakeElement[] => Array.from(doc.body.querySelectorAll(sel)) as unknown as FakeElement[];
const flush = async (): Promise<void> => {
  for (let i = 0; i < 4; i++) await Promise.resolve();
};

let doc: FakeDocument;
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date", "performance"] });
  doc = installFakeDom();
  setGrownUpGate(null);
  resetAwayForTests();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  setMyGen(0);
  resetLeavingForTests();
});

describe("when Who is playing? shows", () => {
  it("never with one player: the game opens straight to Home", () => {
    const s = testStore({ ...fullGame("A") });
    expect(whoIsPlayingDue({ store: s, session: session() })).toBe(false);
    expect(s.data["cr-clone-players"]).toBeUndefined();
  });

  it("with two players, once a session", () => {
    const s = tablet(2);
    const ses = session();
    expect(whoIsPlayingDue({ store: s, session: ses })).toBe(true);
    ses.setItem(PLAYER_PICKED_KEY, "1");
    expect(whoIsPlayingDue({ store: s, session: ses })).toBe(false);
  });

  it("main.ts asks it before the first screen, and opens Home straight away otherwise", async () => {
    // @ts-expect-error -- "node:fs" has no type declarations here; Vitest runs in Node.
    const { readFileSync } = await import("node:fs");
    const main = readFileSync(decodeURIComponent(new URL("../../main.ts", import.meta.url).pathname), "utf8") as string;
    const at = main.indexOf("if (EDITION_CHOSEN && whoIsPlayingDue())");
    expect(at).toBeGreaterThan(0);
    const branch = main.slice(at, at + 400);
    expect(branch).toMatch(/openWhoIsPlaying\(ctx, \{ launch: true, firstScreen: true, before: \(\) => settled, onStay: \(\) => firstScreen\(false\) \}\)/);
    expect(branch).toMatch(/\} else \{\s+firstScreen\(true\);/);
  });
});

describe("Who is playing? at the start of a visit", () => {
  it("shows every player's badge and trophies, and a tile to add one; no close button", () => {
    const s = tablet(2);
    openWhoIsPlaying({ tr }, { store: s, session: session(), launch: true });
    const players = qa(doc, ".wp-player:not(.wp-add)");
    expect(players.map((p) => p.dataset.player)).toEqual(["p1", "p2"]);
    expect(players[0].classList.contains("is-active")).toBe(true);
    expect(players[0].getAttribute("aria-label")).toBe(trBoth("Kite: 450 trophies", "طائرة ورقية، الكؤوس: ٤٥٠"));
    expect(players[1].getAttribute("aria-label")).toBe(trBoth("Lion: 100 trophies", "أسد، الكؤوس: ١٠٠"));
    expect(qa(doc, ".wp-add")).toHaveLength(1);
    expect(q(doc, ".wp-x")).toBeNull();
    expect(q(doc, ".wp-backdrop.is-launch")).not.toBeNull();
  });

  it("as the first screen of a visit, the arena does not draw behind it", () => {
    const s = tablet(2);
    const seen: { id: string; sceneMode: string }[] = [];
    const off = on("screen", (e) => void seen.push(e));
    openWhoIsPlaying({ tr }, { store: s, session: session(), launch: true, firstScreen: true });
    off();
    expect(seen).toEqual([{ id: WHO_SCREEN, sceneMode: "none" }]);
  });

  it("the player playing taps their badge: the game carries on, with no reload", () => {
    const s = tablet(2);
    const ses = session();
    const reload = vi.fn();
    const onStay = vi.fn();
    openWhoIsPlaying({ tr }, { store: s, session: ses, reload, launch: true, onStay });
    q(doc, '.wp-player[data-player="p1"]')!.click();
    expect(onStay).toHaveBeenCalledTimes(1);
    expect(reload).not.toHaveBeenCalled();
    expect(ses.data[PLAYER_PICKED_KEY]).toBe("1");
    expect(q(doc, ".wp-backdrop")).toBeNull();
    expect(readRoster(s)!.active).toBe("p1");
    expect(tabIsLeaving()).toBe(false);
  });

  it("another player taps theirs: the battle left mid-way is settled first, then the switch, then a reload", async () => {
    const s = tablet(2);
    const ses = session();
    ses.setItem(GIFT_PULSE_KEY, "1");
    const order: string[] = [];
    const reload = vi.fn(() => order.push("reload"));
    const before = vi.fn(async () => {
      order.push("settled");
      expect(readRoster(s)!.active).toBe("p1");
    });
    openWhoIsPlaying({ tr }, { store: s, session: ses, reload, before, launch: true });
    q(doc, '.wp-player[data-player="p2"]')!.click();
    await flush();
    expect(order).toEqual(["settled", "reload"]);
    // On its way out, the page writes no player's keys (the play clock's last tick would land in p2's game).
    expect(tabIsLeaving()).toBe(true);
    expect(readRoster(s)!.active).toBe("p2");
    expect(s.data["cr-clone-trophies"]).toBe("100");
    expect(ses.data[PLAYER_PICKED_KEY]).toBe("1");
    expect(ses.data[GIFT_PULSE_KEY]).toBeUndefined();
  });

  it("a tab another tab's switch left behind just reloads, changing nothing", async () => {
    const s = tablet(2);
    setMyGen(readRoster(s)!.gen - 1);
    const before = { ...s.data };
    const reload = vi.fn();
    openWhoIsPlaying({ tr }, { store: s, session: session(), reload, launch: true });
    q(doc, '.wp-player[data-player="p2"]')!.click();
    await flush();
    expect(reload).toHaveBeenCalledTimes(1);
    expect(s.data).toEqual(before);
    expect(tabIsLeaving()).toBe(false); // its own switch did not happen: the stale-tab guard handles it
  });
});

describe("adding a player", () => {
  it("picks a badge nobody has, then starts fresh in the tablet's edition", async () => {
    const s = tablet(2);
    s.setItem("cr-clone-arena-theme", "arabic");
    const reload = vi.fn();
    openWhoIsPlaying({ tr }, { store: s, session: session(), reload, launch: true });
    q(doc, ".wp-add")!.click();
    const badges = qa(doc, ".wp-badge");
    // Kite (0) and Boat (3) are taken: six left.
    expect(badges.map((b) => Number(b.dataset.crest))).toEqual([1, 2, 4, 5, 6, 7]);
    const go = q(doc, ".wp-go")!;
    expect(go.disabled).toBe(true);
    go.click();
    expect(readRoster(s)!.players).toHaveLength(2);
    badges[3].click();
    expect(badges[3].getAttribute("aria-checked")).toBe("true");
    expect(go.disabled).toBe(false);
    go.click();
    await flush();
    const r = readRoster(s)!;
    expect(r.players.map((p) => p.crest)).toEqual([0, 3, 5]);
    expect(r.active).toBe("p3");
    expect(s.data["cr-clone-trophies"]).toBeUndefined();
    expect(s.data["cr-clone-tutored"]).toBeUndefined(); // the guided battle and the first-steps opponent come first
    expect(s.data["cr-clone-first-steps"]).toBeUndefined();
    expect(s.data["cr-clone-road"]).toBeUndefined();
    expect(s.data["cr-clone-arena-theme"]).toBe("arabic");
    expect(reload).toHaveBeenCalledTimes(1);
    expect(tabIsLeaving()).toBe(true); // nothing of the player before lands in the new player's game
  });

  it("the first time, today's game becomes the first player, kept whole", async () => {
    const A = fullGame("A");
    const s = testStore({ ...A });
    setMyGen(0);
    openWhoIsPlaying({ tr }, { store: s, session: session(), reload: vi.fn(), launch: false, adding: true });
    expect(qa(doc, ".wp-badge").map((b) => Number(b.dataset.crest))).toEqual([1, 2, 3, 4, 5, 6, 7]);
    qa(doc, ".wp-badge")[0].click();
    q(doc, ".wp-go")!.click();
    await flush();
    const r = readRoster(s)!;
    expect(r.players).toEqual([
      { id: "p1", crest: 0 },
      { id: "p2", crest: 1 },
    ]);
    const kept = readBundles(s).p1;
    for (const [k, v] of Object.entries(A)) expect({ ...kept.keys, ...kept.dev }[k], k).toBe(v);
  });

  it("four players is the most: no tile to add a fifth", () => {
    const s = tablet(4);
    openWhoIsPlaying({ tr }, { store: s, session: session(), launch: true });
    expect(qa(doc, ".wp-player")).toHaveLength(4);
    expect(qa(doc, ".wp-add")).toHaveLength(0);
  });
});

describe("the Me tab's Players card", () => {
  it("one player: a line and Add a player, nothing else", () => {
    const s = testStore({ ...fullGame("A") });
    const card = playersCard({ tr }, () => undefined, { store: s }) as unknown as FakeElement;
    expect(card.querySelector(".wp-card-lead")?.textContent).toBe(L(PLAYER_WORDS.shareLead));
    expect(card.querySelectorAll(".ui-btn").map((b) => b.textContent)).toEqual([L(PLAYER_WORDS.addPlayer)]);
  });

  it("two players: who is playing, Switch, Add, Change badge, Remove", () => {
    const s = tablet(2);
    const card = playersCard({ tr }, () => undefined, { store: s }) as unknown as FakeElement;
    expect(card.querySelector(".wp-me")?.getAttribute("aria-label")).toBe(trBoth("Playing now: Kite", "يلعب الآن: طائرة ورقية"));
    expect(card.querySelectorAll(".ui-btn").map((b) => b.textContent)).toEqual(
      [PLAYER_WORDS.switchPlayer, PLAYER_WORDS.addPlayer, PLAYER_WORDS.changeBadge, PLAYER_WORDS.removePlayer].map(L),
    );
    (card.querySelector(".wp-switch") as FakeElement).click();
    expect(q(doc, ".wp-backdrop:not(.is-launch)")).not.toBeNull();
    expect(q(doc, ".wp-x")).not.toBeNull(); // from the Me tab it can be closed
  });

  it("four players: no Add", () => {
    const s = tablet(4);
    const card = playersCard({ tr }, () => undefined, { store: s }) as unknown as FakeElement;
    expect(card.querySelector(".wp-add-btn")).toBeNull();
  });
});

describe("removing a player (for grown-ups)", () => {
  it("asks for a long press until the grown-ups gate is wired: a tap does nothing", async () => {
    const s = tablet(2);
    const onDone = vi.fn();
    openRemovePlayer({ tr }, { store: s, onDone });
    // The player playing now is never offered.
    expect(qa(doc, ".wp-player").map((p) => p.dataset.player)).toEqual(["p2"]);
    q(doc, '.wp-player[data-player="p2"]')!.click();
    expect(q(doc, ".wp-copy")).not.toBeNull(); // their save code is offered first
    const hold = q(doc, ".wp-hold")!;
    hold.dispatchEvent(new FakeEvent("pointerdown"));
    await vi.advanceTimersByTimeAsync(HOLD_TO_REMOVE_MS / 2);
    hold.dispatchEvent(new FakeEvent("pointerup"));
    await vi.advanceTimersByTimeAsync(HOLD_TO_REMOVE_MS);
    expect(readRoster(s)!.players).toHaveLength(2);
    hold.dispatchEvent(new FakeEvent("pointerdown"));
    await vi.advanceTimersByTimeAsync(HOLD_TO_REMOVE_MS + 100);
    expect(readRoster(s)!.players.map((p) => p.id)).toEqual(["p1"]);
    expect(readBundles(s)).toEqual({});
    // The finger is still down: the sheet stays, so the lift's click lands on the
    // hold button, never on what the sheet covers (the Me tab's Add a player).
    await vi.advanceTimersByTimeAsync(1500);
    expect(q(doc, ".wp-hold")).not.toBeNull();
    expect(onDone).not.toHaveBeenCalled();
    hold.dispatchEvent(new FakeEvent("pointerup"));
    expect(q(doc, ".wp-hold")).not.toBeNull();
    await vi.advanceTimersByTimeAsync(AFTER_HOLD_MS + 50);
    expect(q(doc, ".wp-backdrop")).toBeNull();
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it("closes anyway when the lift never comes", async () => {
    const s = tablet(2);
    openRemovePlayer({ tr }, { store: s });
    q(doc, '.wp-player[data-player="p2"]')!.click();
    q(doc, ".wp-hold")!.dispatchEvent(new FakeEvent("pointerdown"));
    await vi.advanceTimersByTimeAsync(HOLD_TO_REMOVE_MS + 100);
    expect(q(doc, ".wp-backdrop")).not.toBeNull();
    await vi.advanceTimersByTimeAsync(5000);
    expect(q(doc, ".wp-backdrop")).toBeNull();
  });

  it("goes through the grown-ups gate once it is wired, and not past a no; the last step is still a hold", async () => {
    const s = tablet(3);
    let answer = false;
    const gate = vi.fn((done: (ok: boolean) => void) => done(answer));
    setGrownUpGate(gate);
    openRemovePlayer({ tr }, { store: s });
    expect(gate).toHaveBeenCalledTimes(1);
    expect(q(doc, ".wp-backdrop")).toBeNull();
    answer = true;
    openRemovePlayer({ tr }, { store: s });
    q(doc, '.wp-player[data-player="p3"]')!.click();
    // One stray tap after the gate removes nobody.
    q(doc, ".wp-remove-yes")!.click();
    expect(readRoster(s)!.players).toHaveLength(3);
    q(doc, ".wp-remove-yes")!.dispatchEvent(new FakeEvent("pointerdown"));
    await vi.advanceTimersByTimeAsync(HOLD_TO_REMOVE_MS + 100);
    expect(readRoster(s)!.players.map((p) => p.id)).toEqual(["p1", "p2"]);
  });

  it("says a grown-up can bring them back, and the Grown-ups corner's row does", async () => {
    const s = tablet(3);
    openRemovePlayer({ tr }, { store: s, now: () => NOW });
    q(doc, '.wp-player[data-player="p3"]')!.click();
    const lines = qa(doc, ".wp-remove .wp-lead").map((p) => p.textContent);
    expect(lines).toContain(L(PLAYER_WORDS.removeBack));
    expect(lines).toContain(L(PLAYER_WORDS.removeOnce));
    expect(bringBackRow({ store: s })).toBeNull(); // nothing removed yet
    q(doc, ".wp-hold")!.dispatchEvent(new FakeEvent("pointerdown"));
    await vi.advanceTimersByTimeAsync(HOLD_TO_REMOVE_MS + 100);
    expect(readRoster(s)!.players).toHaveLength(2);
    const after = vi.fn();
    const row = bringBackRow({ store: s, after }) as unknown as FakeElement;
    expect(row).not.toBeNull();
    const go = row.querySelector(".wp-bring__go") as FakeElement;
    expect(go.getAttribute("aria-label")).toBe(`${L(PLAYER_WORDS.bringBackBtn)}: ${trBoth("Falcon", "صقر")}`);
    go.click();
    expect(after).toHaveBeenCalledTimes(1);
    const r = readRoster(s)!;
    expect(r.players).toHaveLength(3);
    expect(readBundles(s)[r.players[2].id].keys["cr-clone-trophies"]).toBe("200");
    expect(bringBackRow({ store: s })).toBeNull(); // brought back once
  });

  it("lists the last three removed, newest first, each brought back on its own", () => {
    const s = tablet(4);
    let gen = readRoster(s)!.gen;
    expect(removePlayer(s, "p2", gen, NOW).ok).toBe(true); // crest 3, 100 trophies
    expect(removePlayer(s, "p4", gen, NOW + 1).ok).toBe(true); // crest 5, 300 trophies
    expect(removePlayer(s, "p3", gen, NOW + 2).ok).toBe(true); // crest 4, 200 trophies
    const rows = bringBackRows({ store: s }) as unknown as FakeElement[];
    expect(rows.map((r) => r.dataset.removed)).toEqual(["p3", "p4", "p2"]);
    // Each row names its player (badge and trophies) so a grown-up picks the right one.
    expect(rows[0].textContent).toContain(playerLabel(4, readBundlesOfRemoved(s, 0)));
    expect(rows[2].textContent).toContain(playerLabel(3, readBundlesOfRemoved(s, 2)));
    expect(rows[0].textContent).toContain(L(PLAYER_WORDS.bringBackHow));
    const after = vi.fn();
    (bringBackRows({ store: s, after })[1].querySelector(".wp-bring__go") as unknown as FakeElement).click();
    expect(after).toHaveBeenCalledTimes(1);
    gen = readRoster(s)!.gen;
    const back = readRoster(s)!.players[1];
    expect(readBundles(s)[back.id].keys["cr-clone-trophies"]).toBe("300");
    expect((bringBackRows({ store: s }) as unknown as FakeElement[]).map((r) => r.dataset.removed)).toEqual(["p3", "p2"]);
    expect(bringBackRow({ store: s })).not.toBeNull();
  });

  it("the Bring back row waits while the tablet has four players", () => {
    const s = tablet(4);
    const gen = readRoster(s)!.gen;
    expect(removePlayer(s, "p4", gen, NOW).ok).toBe(true);
    expect(addPlayer(s, 7, gen, NOW).ok).toBe(true);
    const row = bringBackRow({ store: s }) as unknown as FakeElement;
    expect((row.querySelector(".wp-bring__go") as FakeElement).disabled).toBe(true);
    expect(row.textContent).toContain(L(PLAYER_WORDS.fourMost));
  });

  it("their save code holds their game and name", () => {
    const s = tablet(2);
    const b = readBundles(s).p2;
    b.prefs.playerName = "Yusuf";
    const data = gatherSave(bundleSaveStore(b), NOW);
    expect(data.keys["cr-clone-trophies"]).toBe("100");
    expect(data.who).toEqual({ name: "Yusuf", crest: 0 });
  });
});

describe("back after a long time away", () => {
  const deps = (s: TestStore, hidden: { v: boolean }, open: () => void, busy = false) => ({
    store: s,
    hidden: () => hidden.v,
    busy: () => busy,
    open,
    now: () => Date.now(),
  });

  it("asks again on Home after twenty minutes, not sooner, not in a battle, not with one player", () => {
    const s = tablet(2);
    const open = vi.fn();
    const hidden = { v: true };
    resetAwayForTests("home");
    onVisibility(deps(s, hidden, open));
    vi.advanceTimersByTime(WHO_AGAIN_AFTER_MS - 1000);
    hidden.v = false;
    expect(onVisibility(deps(s, hidden, open))).toBe(false);
    hidden.v = true;
    onVisibility(deps(s, hidden, open));
    vi.advanceTimersByTime(WHO_AGAIN_AFTER_MS);
    hidden.v = false;
    expect(onVisibility(deps(s, hidden, open))).toBe(true);
    expect(open).toHaveBeenCalledTimes(1);

    for (const [screen, match, store, busy] of [
      ["battle", false, s, false],
      ["home", true, s, false],
      ["home", false, testStore(fullGame("A")), false],
      ["home", false, s, true],
    ] as const) {
      resetAwayForTests(screen, match);
      hidden.v = true;
      onVisibility(deps(store, hidden, open, busy));
      vi.advanceTimersByTime(WHO_AGAIN_AFTER_MS + 1000);
      hidden.v = false;
      expect(onVisibility(deps(store, hidden, open, busy)), `${screen} ${match} ${busy}`).toBe(false);
    }
  });
});

describe("a switch finished at the start", () => {
  it("leaves one line in the local problem log, and none on a plain start", () => {
    const record = vi.fn();
    expect(noteRecovery("none", { record })).toBe(false);
    expect(noteRecovery("tidied", { record })).toBe(false);
    expect(noteRecovery("finished", { record })).toBe(true);
    expect(noteRecovery("undone", { record })).toBe(true);
    expect(record).toHaveBeenCalledTimes(2);
    expect(String(record.mock.calls[0][1])).toContain("finished");
  });
});

describe("words", () => {
  it("eight words or fewer a sentence, in both languages", () => {
    for (const [en, ar] of Object.values(PLAYER_WORDS)) {
      expect(longestSentence(en), en).toBeLessThanOrEqual(WORDS_PER_LINE);
      expect(longestSentence(ar), ar).toBeLessThanOrEqual(WORDS_PER_LINE);
    }
  });

  it("a player's label names the badge, the name if typed, and the trophies", () => {
    expect(playerLabel(4, null)).toBe(trBoth("Falcon: 0 trophies", "صقر، الكؤوس: ٠"));
    expect(playerLabel(0, { at: 0, keys: { "cr-clone-trophies": "1" }, dev: {}, prefs: { playerName: "Sara", crest: 0, nick: -1, leftHanded: false } })).toBe(
      trBoth("Kite, Sara: 1 trophy", "طائرة ورقية، Sara، الكؤوس: ١"),
    );
  });

  it("the load and undo confirm say only this player changes, with two players or more", () => {
    expect(otherPlayersLine(testStore(fullGame("A")))).toBe("");
    expect(otherPlayersLine(tablet(2))).toBe(` ${trBoth("Only this player's game changes.", "تتغيّر لعبة هذا اللاعب فقط.")}`);
  });

  it("the problem report counts the players, and says nothing else about them", () => {
    const header = { build: "b", browser: "x", screen: "1x1", quality: "q", edition: "classic", now: 0 };
    expect(problemReport([], { ...header, players: 3 })).toContain("Players on this tablet: 3");
    expect(problemReport([], header)).not.toContain("Players");
  });
});
