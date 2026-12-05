/**
 * Round 8's players on one tablet (S61) where they meet the other round 8
 * pieces: removing a player goes through the grown-ups gate of the
 * Grown-ups corner (S51); the launch "Who is playing?" holds the start-up
 * messages the way Home's sheets do; a friend's deck link (S21) is read
 * after Who is playing?, so it lands with the player who picked their badge.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setMyGen } from "../../app/playersBoot";
import { addPlayer, readRoster, switchPlayer } from "../../meta/players";
import { fullGame, testStore, type TestStore } from "../../meta/players.testkit";
import { holdToasts, toast, toastsWaiting } from "../components";
import { FakeEvent, installFakeDom, type FakeDocument, type FakeElement } from "../fakeDom.testkit";
import { askGrownUp } from "../grownUpGate";
import { openRemovePlayer, openWhoIsPlaying, setGrownUpGate } from "./players";

const NOW = Date.parse("2026-12-04T10:00:00Z");
const tr = (en: string): string => en;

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

let doc: FakeDocument;
const q = (sel: string): FakeElement | null => doc.querySelector(sel) as unknown as FakeElement | null;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date", "performance"] });
  doc = installFakeDom();
  vi.stubGlobal("addEventListener", () => {});
  vi.stubGlobal("removeEventListener", () => {});
  setGrownUpGate(null);
});
afterEach(() => {
  setGrownUpGate(null);
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  setMyGen(0);
});

describe("removing a player goes through the grown-ups gate", () => {
  it("main.ts plugs the Grown-ups corner's gate into Remove a player", async () => {
    // @ts-expect-error -- "node:fs" has no type declarations here; Vitest runs in Node.
    const { readFileSync } = await import("node:fs");
    const main = readFileSync(decodeURIComponent(new URL("../../main.ts", import.meta.url).pathname), "utf8") as string;
    expect(main).toMatch(/import \{ askGrownUp \} from "\.\/ui\/grownUpGate";/);
    expect(main).toMatch(/setGrownUpGate\(\(done\) => void askGrownUp\(\)\.then\(done\)\);/);
  });

  it("asks first; a short tap opens nothing; after the 3 s hold the sheet removes with one tap, never the player playing now", async () => {
    const s = tablet(3);
    setGrownUpGate((done) => void askGrownUp().then(done));
    openRemovePlayer({ tr }, { store: s });
    expect(q(".gu-gate")).not.toBeNull();
    expect(q(".wp-backdrop")).toBeNull();
    const hold = q(".gu-hold")!;
    // A short press: nothing opens.
    hold.dispatchEvent(new FakeEvent("pointerdown", { pointerId: 1, button: 0 }));
    await vi.advanceTimersByTimeAsync(800);
    hold.dispatchEvent(new FakeEvent("pointerup", { pointerId: 1, button: 0 }));
    await vi.advanceTimersByTimeAsync(100);
    expect(q(".wp-backdrop")).toBeNull();
    // The full hold: the remove sheet, with the grown-up's plain Remove button.
    hold.dispatchEvent(new FakeEvent("pointerdown", { pointerId: 2, button: 0 }));
    await vi.advanceTimersByTimeAsync(3100);
    expect(q(".wp-backdrop")).not.toBeNull();
    const offered = Array.from(doc.body.querySelectorAll(".wp-player")).map((b) => (b as unknown as FakeElement).dataset.player);
    expect(offered).toEqual(["p2", "p3"]);
    // The finger lifting after the hold presses nothing under it...
    q('.wp-player[data-player="p2"]')!.click();
    expect(q(".wp-remove-yes")).toBeNull();
    // ...and once it is up, the sheet answers taps again.
    hold.dispatchEvent(new FakeEvent("pointerup", { pointerId: 2, button: 0 }));
    doc.dispatchEvent(new FakeEvent("pointerup", { pointerId: 2, button: 0 }));
    await vi.advanceTimersByTimeAsync(700);
    q('.wp-player[data-player="p3"]')!.click();
    expect(q(".wp-hold")).toBeNull();
    q(".wp-remove-yes")!.click();
    expect(readRoster(s)!.players.map((p) => p.id)).toEqual(["p1", "p2"]);
  });

  it("a gate closed without a grown-up removes nothing", async () => {
    const s = tablet(2);
    setGrownUpGate((done) => void askGrownUp().then(done));
    openRemovePlayer({ tr }, { store: s });
    doc.dispatchEvent(new FakeEvent("keydown", { key: "Escape" }));
    await vi.advanceTimersByTimeAsync(1000);
    expect(q(".gu-gate")).toBeNull();
    expect(q(".wp-backdrop")).toBeNull();
    expect(readRoster(s)!.players).toHaveLength(2);
  });
});

describe("the launch Who is playing? and the start-up messages", () => {
  it("holds them until a badge is picked, then lets them out", () => {
    const s = tablet(2);
    const session = testStore();
    let stayed = 0;
    openWhoIsPlaying({ tr }, { store: s, session, launch: true, onStay: () => stayed++ });
    toast("Ready to play offline!", "success");
    expect(toastsWaiting()).toBe(1);
    // The child taps their own badge: Who closes, the message shows.
    q('.wp-player[data-player="p1"]')!.click();
    expect(stayed).toBe(1);
    expect(toastsWaiting()).toBe(0);
  });

  it("holds nothing when it opens later from the Me tab", () => {
    const s = tablet(2);
    openWhoIsPlaying({ tr }, { store: s, session: testStore(), launch: false });
    toast("Saved.", "success");
    expect(toastsWaiting()).toBe(0);
  });

  it("another hold (Home's sheet) still keeps them after Who closes", () => {
    const s = tablet(2);
    const release = holdToasts();
    openWhoIsPlaying({ tr }, { store: s, session: testStore(), launch: true });
    toast("New season!", "success");
    q('.wp-player[data-player="p1"]')!.click();
    expect(toastsWaiting()).toBe(1);
    release();
    expect(toastsWaiting()).toBe(0);
  });
});

describe("a friend's deck link and Who is playing?", () => {
  it("is read on the first screen, after Who is playing?, so a switch's reload keeps it in the address bar", async () => {
    // @ts-expect-error -- "node:fs" has no type declarations here; Vitest runs in Node.
    const { readFileSync } = await import("node:fs");
    const main = readFileSync(decodeURIComponent(new URL("../../main.ts", import.meta.url).pathname), "utf8") as string;
    const first = main.indexOf("function firstScreen(settle: boolean): void {");
    const who = main.indexOf("if (EDITION_CHOSEN && whoIsPlayingDue())");
    expect(first).toBeGreaterThan(0);
    expect(who).toBeGreaterThan(first);
    // Called once, inside firstScreen (which runs after Who, or at once with one player).
    expect(main.match(/handleDeckLink\(ctx\);/g)).toHaveLength(1);
    const body = main.slice(first, who);
    expect(body).toContain("handleDeckLink(ctx);");
  });
});

describe("a battle left mid-way and Who is playing?", () => {
  it("main.ts settles it for the player who left it before the launch Who is playing? may switch", async () => {
    // @ts-expect-error -- "node:fs" has no type declarations here; Vitest runs in Node.
    const { readFileSync } = await import("node:fs");
    const main = readFileSync(decodeURIComponent(new URL("../../main.ts", import.meta.url).pathname), "utf8") as string;
    const who = main.indexOf("if (EDITION_CHOSEN && whoIsPlayingDue())");
    expect(who).toBeGreaterThan(0);
    const branch = main.slice(who, who + 400);
    // The settle starts at once (a returning player's left battle counts as a loss for them)...
    expect(branch).toMatch(/const settled = tutorialDone\(\) \? settleLeftMatch\(\) : Promise\.resolve\(\);/);
    // ...and the switch waits for it.
    expect(branch).toMatch(/before: \(\) => settled/);
  });

  it("a switch waits for a settle that ends late: until then the player who left the battle is still playing", async () => {
    const s = tablet(2);
    let settle: () => void = () => {};
    const late = new Promise<void>((res) => (settle = res));
    const reload = vi.fn();
    openWhoIsPlaying({ tr }, { store: s, session: testStore(), reload, launch: true, before: () => late });
    q('.wp-player[data-player="p2"]')!.click();
    await vi.advanceTimersByTimeAsync(2000);
    expect(readRoster(s)!.active).toBe("p1");
    expect(s.data["cr-clone-trophies"]).toBe("450");
    expect(reload).not.toHaveBeenCalled();
    settle();
    await vi.advanceTimersByTimeAsync(0);
    expect(readRoster(s)!.active).toBe("p2");
    expect(reload).toHaveBeenCalledTimes(1);
  });
});
