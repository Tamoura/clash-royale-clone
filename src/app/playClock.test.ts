/**
 * Play time for the break reminder (S51), on an injected clock: never the
 * real date.
 */
import { describe, expect, it } from "vitest";
import { memoryKV } from "../meta/kv";
import { addPlayer, readRoster, switchPlayer } from "../meta/players";
import { fullGame, testStore } from "../meta/players.testkit";
import { PER_PLAYER_DEVICE_KEYS, isProgressKey, saveKeyDef } from "../meta/saveKeys";
import { GROWN_UPS_KEY } from "./grownUps";
import { BREAK_GAP_MS, IDLE_MS, MAX_STEP_MS, PLAY_CLOCK_KEY, PlayClock, breakDue } from "./playClock";

const MIN = 60_000;
const START = 1_800_000_000_000;

function setup(kv = memoryKV()) {
  let t = START;
  const clock = new PlayClock({ now: () => t, store: kv });
  /** Play (or sit) for `ms`, moving the clock in 15-second steps as the page does. */
  const pass = (ms: number, counting: boolean): void => {
    for (let left = ms; left > 0; left -= 15_000) {
      t += Math.min(15_000, left);
      clock.step(counting);
    }
  };
  const jump = (ms: number): void => {
    t += ms;
  };
  return { clock, kv, pass, jump, at: () => t };
}

describe("the play clock", () => {
  it("counts time that is played, and nothing else", () => {
    const { clock, pass } = setup();
    clock.step(true);
    pass(10 * MIN, true);
    expect(clock.played()).toBe(10 * MIN);
    // Hidden or left alone for a few minutes: nothing is added.
    clock.step(false);
    pass(5 * MIN, false);
    expect(clock.played()).toBe(10 * MIN);
    clock.step(true);
    pass(2 * MIN, true);
    expect(clock.played()).toBe(12 * MIN);
  });

  it("a break of ten minutes or more starts the count again", () => {
    const { clock, pass } = setup();
    clock.step(true);
    pass(30 * MIN, true);
    clock.step(false);
    pass(BREAK_GAP_MS - MIN, false);
    clock.step(true);
    pass(MIN, true);
    expect(clock.played()).toBe(31 * MIN);
    clock.step(false);
    pass(BREAK_GAP_MS, false);
    expect(clock.played()).toBe(0);
    clock.step(true);
    pass(MIN, true);
    expect(clock.played()).toBe(MIN);
  });

  it("a page that stood still (a sleeping tablet) adds no time, and a long sleep is a break", () => {
    const { clock, pass, jump } = setup();
    clock.step(true);
    pass(20 * MIN, true);
    jump(3 * MIN);
    clock.step(true);
    expect(clock.played()).toBe(20 * MIN + MAX_STEP_MS);
    jump(2 * 3_600_000);
    clock.step(true);
    expect(clock.played()).toBe(0);
  });

  it("keeps the count over a reload, and a closed game for ten minutes is a break", () => {
    const kv = memoryKV();
    const a = setup(kv);
    a.clock.step(true);
    a.pass(25 * MIN, true);
    // A new page five minutes later carries on.
    let t = a.at() + 5 * MIN;
    const b = new PlayClock({ now: () => t, store: kv });
    expect(b.played()).toBe(25 * MIN);
    b.step(true);
    t += 15_000;
    b.step(true);
    expect(b.played()).toBe(25 * MIN + 15_000);
    // Another page, half an hour later: a fresh count.
    t += 30 * MIN;
    const c = new PlayClock({ now: () => t, store: kv });
    expect(c.played()).toBe(0);
    c.step(true);
    t += 15_000;
    c.step(true);
    expect(c.played()).toBe(15_000);
  });

  it("after the reminder, the next one waits for another full stretch", () => {
    const { clock, pass } = setup();
    clock.step(true);
    pass(40 * MIN, true);
    expect(breakDue(clock.played(), 40)).toBe(true);
    clock.restart();
    expect(clock.played()).toBe(0);
    pass(39 * MIN, true);
    expect(breakDue(clock.played(), 40)).toBe(false);
    pass(MIN, true);
    expect(breakDue(clock.played(), 40)).toBe(true);
  });

  it("is due at the chosen minutes, never when off", () => {
    expect(breakDue(20 * MIN, 20)).toBe(true);
    expect(breakDue(20 * MIN - 1, 20)).toBe(false);
    expect(breakDue(59 * MIN, 60)).toBe(false);
    expect(breakDue(24 * 60 * MIN, 0)).toBe(false);
    expect(IDLE_MS).toBeLessThan(BREAK_GAP_MS);
  });

  it("reads a broken or impossible stored value as a fresh start", () => {
    const kv = memoryKV();
    kv.setItem(PLAY_CLOCK_KEY, "{oops");
    expect(new PlayClock({ now: () => START, store: kv }).played()).toBe(0);
    kv.setItem(PLAY_CLOCK_KEY, JSON.stringify({ v: 1, ms: -5, at: START }));
    expect(new PlayClock({ now: () => START, store: kv }).played()).toBe(0);
    kv.setItem(PLAY_CLOCK_KEY, JSON.stringify({ v: 1, ms: 9e12, at: START }));
    expect(new PlayClock({ now: () => START, store: kv }).played()).toBe(24 * 3_600_000);
    // No storage at all: it still counts, in memory.
    let t = START;
    const c = new PlayClock({ now: () => t, store: null });
    c.step(true);
    t += 30_000;
    c.step(true);
    expect(c.played()).toBe(30_000);
  });

  it("stays on this tablet: a device key, never in a save code", () => {
    expect(saveKeyDef(PLAY_CLOCK_KEY)?.cls).toBe("device");
    expect(isProgressKey(PLAY_CLOCK_KEY)).toBe(false);
  });
});

describe("the play clock with several players on one tablet (S61)", () => {
  it("is each player's own: a switch puts one child's play time aside and brings the other's back", () => {
    expect(PER_PLAYER_DEVICE_KEYS).toContain(PLAY_CLOCK_KEY);
    // The grown-ups' choice (the break minutes, friend games) stays the tablet's.
    expect(PER_PLAYER_DEVICE_KEYS).not.toContain(GROWN_UPS_KEY);
    const grownUps = JSON.stringify({ v: 1, online: true, emoteMute: false, breakMinutes: 20 });
    const p1Clock = JSON.stringify({ v: 1, ms: 35 * MIN, at: START });
    const s = testStore({ ...fullGame("A"), [PLAY_CLOCK_KEY]: p1Clock, [GROWN_UPS_KEY]: grownUps });
    const added = addPlayer(s, 3, 0, START);
    if (!added.ok) throw new Error(added.reason);
    expect(switchPlayer(s, added.id, { gen: 0, now: START }).ok).toBe(true);
    // The second child starts with no play counted, under the same grown-up setting.
    expect(s.getItem(PLAY_CLOCK_KEY)).toBeNull();
    expect(s.getItem(GROWN_UPS_KEY)).toBe(grownUps);
    const p2Clock = JSON.stringify({ v: 1, ms: 5 * MIN, at: START + 5 * MIN });
    s.setItem(PLAY_CLOCK_KEY, p2Clock);
    expect(switchPlayer(s, "p1", { gen: readRoster(s)!.gen, now: START }).ok).toBe(true);
    expect(s.getItem(PLAY_CLOCK_KEY)).toBe(p1Clock);
    expect(s.getItem(GROWN_UPS_KEY)).toBe(grownUps);
    expect(switchPlayer(s, added.id, { gen: readRoster(s)!.gen, now: START }).ok).toBe(true);
    expect(s.getItem(PLAY_CLOCK_KEY)).toBe(p2Clock);
  });
});
