/**
 * A show-me clip's title and tip come after the countdown (round 10). At a
 * fixed 2.6 s they landed between two beats whenever the countdown started
 * late (measured on ddbfdfe, 390 x 844: on screen for under half a second,
 * then cut by "2" and never shown again).
 */
import { afterEach, describe, expect, it, vi } from "vitest";
// Vitest blanks stylesheet imports, so the files are read from disk (no Node typings here).
// @ts-expect-error -- "node:fs" has no type declarations here; Vitest runs in Node.
import { readFileSync } from "node:fs";
import { memoryKV } from "../meta/kv";
import { installFakeDom, type FakeElement } from "./fakeDom.testkit";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function setup() {
  vi.resetModules();
  vi.useFakeTimers();
  const doc = installFakeDom();
  vi.stubGlobal("localStorage", memoryKV());
  const host = doc.createElement("div");
  host.id = "banner";
  doc.body.appendChild(host);
  const banner = await import("./banner");
  const audio = { countdownBeep: () => {} } as unknown as Parameters<typeof banner.tickCountdown>[1];
  const head = (): string => (host as unknown as FakeElement).querySelector(".banner-head")?.textContent ?? "";
  return { banner, audio, head, host: host as unknown as FakeElement };
}

describe("a clip's banner waits for the countdown", () => {
  it("shows after FIGHT!, whole, however late the countdown started", async () => {
    const { banner, audio, head, host } = await setup();
    banner.startCountdown();
    banner.showBannerAfterCountdown("Giant and Archers, a team\nThe Giant walks in front", () => true);
    // The battle's first frame comes late (a busy tablet): nothing yet.
    vi.advanceTimersByTime(2600);
    expect(head()).toBe("");
    banner.tickCountdown(0, audio);
    expect(head()).toBe("3");
    vi.advanceTimersByTime(850);
    banner.tickCountdown(0.85, audio);
    expect(head()).toBe("2");
    vi.advanceTimersByTime(850);
    banner.tickCountdown(0.85, audio);
    vi.advanceTimersByTime(850);
    banner.tickCountdown(0.85, audio);
    expect(head()).toBe("FIGHT!");
    expect(banner.getPhase()).toBe("playing");
    // Behind FIGHT!, then the title with its tip line under it.
    vi.advanceTimersByTime(banner.AFTER_COUNTDOWN_POLL_MS + banner.BANNER_MIN_MS + 50);
    expect(head()).toBe("Giant and Archers, a team");
    expect(host.querySelector(".banner-line")?.textContent).toBe("The Giant walks in front");
  });

  it("left before the countdown ended (or the page went), it never shows", async () => {
    const { banner, audio, head } = await setup();
    let watching = true;
    banner.startCountdown();
    banner.showBannerAfterCountdown("Title\nTip", () => watching);
    banner.tickCountdown(0, audio);
    watching = false;
    for (let i = 0; i < 3; i++) {
      vi.advanceTimersByTime(850);
      banner.tickCountdown(0.85, audio);
    }
    vi.advanceTimersByTime(5000);
    expect(head()).toBe("FIGHT!");
  });

  it("the replay screen uses it for both a clip and a kept battle", () => {
    const main: string = readFileSync(new URL("../main.ts", import.meta.url), "utf8");
    expect(main).toContain("showBannerAfterCountdown(words, () => tapePlay?.tape === tape);");
    expect(main).not.toMatch(/if \(tapePlay\?\.tape === tape\) showBanner\(words\)/);
  });
});
