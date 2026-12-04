import { describe, expect, it, vi } from "vitest";
import { memoryKV } from "../meta/kv";
import { isProgressKey, saveKeyDef } from "../meta/saveKeys";
import {
  BREAK_CHOICES,
  GROWN_UPS_KEY,
  GROWN_UP_DEFAULTS,
  friendEmotesMuted,
  grownUps,
  onGrownUps,
  onlineAllowed,
  sanitizeGrownUps,
  setGrownUps,
} from "./grownUps";

describe("the grown-ups' switches (S51)", () => {
  it("start with friend games on, friends' emotes showing and the break reminder at 40 minutes", () => {
    const kv = memoryKV();
    expect(grownUps(kv)).toEqual({ v: 1, online: true, emoteMute: false, breakMinutes: 40 });
    expect(onlineAllowed(kv)).toBe(true);
    expect(friendEmotesMuted(kv)).toBe(false);
    expect(GROWN_UP_DEFAULTS.breakMinutes).toBe(40);
    expect([...BREAK_CHOICES]).toEqual([0, 20, 40, 60]);
  });

  it("save a change at once, and every reader sees it", () => {
    const kv = memoryKV();
    setGrownUps({ online: false }, kv);
    expect(onlineAllowed(kv)).toBe(false);
    expect(JSON.parse(kv.getItem(GROWN_UPS_KEY)!)).toEqual({ v: 1, online: false, emoteMute: false, breakMinutes: 40 });
    setGrownUps({ emoteMute: true, breakMinutes: 20 }, kv);
    expect(grownUps(kv)).toEqual({ v: 1, online: false, emoteMute: true, breakMinutes: 20 });
    expect(friendEmotesMuted(kv)).toBe(true);
    setGrownUps({ breakMinutes: 0 }, kv);
    expect(grownUps(kv).breakMinutes).toBe(0);
  });

  it("tell subscribers, and stop when they leave", () => {
    const kv = memoryKV();
    const heard = vi.fn();
    const off = onGrownUps(heard);
    setGrownUps({ online: false }, kv);
    expect(heard).toHaveBeenLastCalledWith({ v: 1, online: false, emoteMute: false, breakMinutes: 40 });
    off();
    setGrownUps({ online: true }, kv);
    expect(heard).toHaveBeenCalledTimes(1);
  });

  it("read nonsense, a broken blob or a blocked storage as the defaults, never as off", () => {
    expect(sanitizeGrownUps({ online: "no", emoteMute: 1, breakMinutes: 45 })).toEqual(GROWN_UP_DEFAULTS);
    expect(sanitizeGrownUps(null)).toEqual(GROWN_UP_DEFAULTS);
    const broken = memoryKV();
    broken.setItem(GROWN_UPS_KEY, "{not json");
    expect(grownUps(broken)).toEqual(GROWN_UP_DEFAULTS);
    const blocked = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    };
    expect(onlineAllowed(blocked)).toBe(true);
    // A write that fails still reaches this page's subscribers.
    const heard = vi.fn();
    const off = onGrownUps(heard);
    expect(setGrownUps({ online: false }, blocked).online).toBe(false);
    expect(heard).toHaveBeenCalledTimes(1);
    off();
    expect(grownUps(null)).toEqual(GROWN_UP_DEFAULTS);
  });

  it("stay on this tablet: a device key, never in a save code", () => {
    expect(saveKeyDef(GROWN_UPS_KEY)?.cls).toBe("device");
    expect(isProgressKey(GROWN_UPS_KEY)).toBe(false);
  });
});
