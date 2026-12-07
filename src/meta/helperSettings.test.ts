/**
 * The Helper and Slower pace switches (S55, meta/helperSettings.ts): off
 * for every player until a grown-up allows them; once allowed, the child's
 * two switches start on and the child can turn either off; each player's
 * own on this tablet, never in a save code.
 */
import { describe, expect, it } from "vitest";
import {
  HELPER_DEFAULTS,
  HELPER_KEY,
  helperOn,
  helperSettings,
  onHelperSettings,
  sanitizeHelper,
  setHelperAllowed,
  setHelperSwitch,
  slowerOn,
} from "./helperSettings";
import { PER_PLAYER_DEVICE_KEYS, PROGRESS_KEYS, isProgressKey, saveKeyDef } from "./saveKeys";

function memStore(seed: Record<string, string> = {}) {
  const mem = new Map(Object.entries(seed));
  return { mem, getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) };
}

describe("off until a grown-up allows it", () => {
  it("a new player, a blank tablet, a broken or a blocked store: both off", () => {
    expect(HELPER_DEFAULTS.allowed).toBe(false);
    for (const store of [
      memStore(),
      memStore({ [HELPER_KEY]: "not json" }),
      memStore({ [HELPER_KEY]: JSON.stringify({ allowed: "yes", helper: 1 }) }),
      null,
      {
        getItem: () => {
          throw new Error("blocked");
        },
        setItem: () => undefined,
      },
    ]) {
      expect(helperOn(store)).toBe(false);
      expect(slowerOn(store)).toBe(false);
      expect(helperSettings(store).allowed).toBe(false);
    }
  });

  it("the child's switches alone turn nothing on", () => {
    const store = memStore();
    setHelperSwitch("helper", true, store);
    setHelperSwitch("slower", true, store);
    expect(helperOn(store)).toBe(false);
    expect(slowerOn(store)).toBe(false);
  });
});

describe("once allowed", () => {
  it("both come on, and the child can turn each off and on again", () => {
    const store = memStore();
    setHelperAllowed(true, store);
    expect(helperOn(store)).toBe(true);
    expect(slowerOn(store)).toBe(true);
    setHelperSwitch("helper", false, store);
    expect(helperOn(store)).toBe(false);
    expect(slowerOn(store)).toBe(true);
    setHelperSwitch("slower", false, store);
    expect(slowerOn(store)).toBe(false);
    setHelperSwitch("helper", true, store);
    expect(helperOn(store)).toBe(true);
  });

  it("a grown-up who turns it off turns both off; allowing again turns both on again", () => {
    const store = memStore();
    setHelperAllowed(true, store);
    setHelperSwitch("slower", false, store);
    setHelperAllowed(false, store);
    expect(helperOn(store)).toBe(false);
    expect(slowerOn(store)).toBe(false);
    setHelperAllowed(true, store);
    expect(helperOn(store)).toBe(true);
    expect(slowerOn(store)).toBe(true);
  });

  it("allowing what is already allowed keeps the child's choices", () => {
    const store = memStore();
    setHelperAllowed(true, store);
    setHelperSwitch("helper", false, store);
    setHelperAllowed(true, store);
    expect(helperOn(store)).toBe(false);
    expect(slowerOn(store)).toBe(true);
  });

  it("every change is heard on this page", () => {
    const store = memStore();
    const heard: boolean[] = [];
    const off = onHelperSettings((s) => heard.push(s.allowed));
    setHelperAllowed(true, store);
    setHelperAllowed(false, store);
    off();
    setHelperAllowed(true, store);
    expect(heard).toEqual([true, false]);
  });

  it("reads anything stored as plain switches", () => {
    expect(sanitizeHelper({ allowed: true, helper: false, slower: "x" })).toEqual({ v: 1, allowed: true, helper: false, slower: true });
    expect(sanitizeHelper(null)).toEqual(HELPER_DEFAULTS);
  });
});

describe("where it is kept", () => {
  it("this tablet only, each player's own: never in a save code", () => {
    const def = saveKeyDef(HELPER_KEY);
    expect(def?.cls).toBe("device");
    expect(def?.perPlayer).toBe(true);
    expect(isProgressKey(HELPER_KEY)).toBe(false);
    expect(PROGRESS_KEYS).not.toContain(HELPER_KEY);
    expect(PER_PLAYER_DEVICE_KEYS).toContain(HELPER_KEY);
  });
});
