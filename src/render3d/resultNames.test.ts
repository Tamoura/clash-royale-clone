/**
 * The result screen names the friend once. In a friend game the top band
 * holds the friend's nickname twice, in full and short (a small phone's band
 * shows the short one, styles/hud.css); the result rows read the full one
 * only, never both run together ("Brave Lynx 59Lynx 59").
 *
 * The Hud runs in the fake DOM, as in cardTips.test.ts.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createBattle } from "../game/battle";
import { installFakeDom, type FakeDocument, type FakeEvent } from "../ui/fakeDom.testkit";
import type { Hud, HudCallbacks } from "./hud";

type Listener = (e: FakeEvent) => void;

let doc: FakeDocument;
let HudClass: typeof Hud;

function rig(cb: Partial<HudCallbacks>): Hud {
  const top = doc.createElement("div");
  const wrap = doc.createElement("div");
  const bottom = doc.createElement("div");
  const overlay = doc.createElement("div");
  wrap.appendChild(bottom);
  doc.body.append(top, wrap, overlay);
  return new HudClass(top as never, bottom as never, overlay as never, {
    onSelectCard: () => {},
    onDeployAt: () => {},
    onRestart: () => {},
    ...cb,
  });
}

/** The names on the result screen's rows, once it has come up. */
function resultNames(hud: Hud): string[] {
  const b = createBattle();
  hud.update(b, "player");
  b.result = { winner: "player", playerCrowns: 1, enemyCrowns: 0 };
  hud.update(b, "player");
  vi.advanceTimersByTime(10_000);
  return doc.querySelectorAll(".res-name").map((n) => n.textContent);
}

beforeEach(async () => {
  vi.resetModules();
  HudClass = (await import("./hud")).Hud;
  vi.useFakeTimers();
  doc = installFakeDom();
  const listeners = new Map<string, Listener[]>();
  vi.stubGlobal("addEventListener", (type: string, fn: Listener) => {
    listeners.set(type, [...(listeners.get(type) ?? []), fn]);
  });
  vi.stubGlobal("removeEventListener", () => {});
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("the result screen after a friend game", () => {
  it("names the friend once, in full, when the band also holds a short form", () => {
    const hud = rig({ isOnline: () => true, opponentLabel: () => ({ name: "Brave Lynx 59", short: "Lynx 59" }) });
    // The band carries both forms (the phone's CSS picks one)...
    expect(doc.querySelector(".pname-full")?.textContent).toBe("Brave Lynx 59");
    expect(doc.querySelector(".pname-short")?.textContent).toBe("Lynx 59");
    // ...the result row shows the full name only.
    const names = resultNames(hud);
    expect(names).toContain("Brave Lynx 59");
    expect(names.join("|")).not.toContain("Lynx 59Lynx");
    expect(names.join("|")).not.toContain("59Lynx");
  });

  it("a name with no short form is shown as it is", () => {
    const hud = rig({ isOnline: () => true, opponentLabel: () => ({ name: "Brave Lynx 59" }) });
    expect(resultNames(hud)).toContain("Brave Lynx 59");
  });
});
