/**
 * A head start in a friend game (S44): the friend who makes the game may
 * give the friend who joins one. It goes through the real relay rules (the
 * in-memory hub with the production parser) to both tablets, and both build
 * the same battle from it: the guest's side starts with more Sparks and its
 * bar fills faster, the host's does not. Nothing changes without one.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HEAD_STARTS } from "../match/twists";
import { MODE, pair } from "./memRelay.testkit";
import { buildOnlineBattle } from "./session";
import { cleanStartMsg } from "./validate";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval"] });
});
afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
});

describe("a friend game with a head start", () => {
  for (const size of [1, 2] as const) {
    it(`size ${size}: both tablets get it, and both build the guest's head start into the battle`, () => {
      const p = pair({ ...MODE, guestHeadStart: size });
      expect(p.relay.rejected).toEqual([]);
      const [h] = p.matches.host;
      const [g] = p.matches.guest;
      expect(h).toBeDefined();
      expect(g).toBeDefined();
      for (const m of [h, g]) {
        expect(m.battle.enemy.elixir.amount).toBe(HEAD_STARTS[size].sparks);
        expect(m.battle.enemy.sparksRate).toBe(HEAD_STARTS[size].sparksRate);
        expect(m.battle.player.elixir.amount).toBe(5);
        expect(m.battle.player.sparksRate).toBeUndefined();
      }
    });
  }

  it("the two tablets stay in step through the battle (the sync checks agree)", () => {
    const p = pair({ ...MODE, guestHeadStart: 2 });
    for (let i = 0; i < 30 * 12; i++) p.frame();
    expect(p.host.agreedSyncs).toBeGreaterThan(0);
    expect(p.guest.agreedSyncs).toBe(p.host.agreedSyncs);
  });

  it("without one, the battle is the ordinary one", () => {
    const p = pair(MODE);
    const [h] = p.matches.host;
    expect(h.battle.enemy.elixir.amount).toBe(5);
    expect(h.battle.enemy.sparksRate).toBeUndefined();
  });

  it("the page keeps only a size it knows from the relay's start (both pages alike)", () => {
    const start = {
      role: "host",
      hostDeck: ["knight", "archers", "giant", "fireball", "musketeer", "mini-pekka", "baby-dragon", "arrows"],
      guestDeck: ["wizard", "witch", "skeletons", "gargoyles", "valkyrie", "hog-rider", "cannon", "zap"],
      mode: { elixirRate: 1, mirror: false, seed: 9 },
      hostLoadout: null,
      guestLoadout: null,
    };
    expect(cleanStartMsg({ ...start, mode: { ...start.mode, guestHeadStart: 2 } })!.mode.guestHeadStart).toBe(2);
    for (const bad of [3, 0, "1", -1, null]) {
      const m = cleanStartMsg({ ...start, mode: { ...start.mode, guestHeadStart: bad } })!;
      expect(m.mode.guestHeadStart).toBeUndefined();
      expect(buildOnlineBattle(m).enemy.sparksRate).toBeUndefined();
    }
  });
});
