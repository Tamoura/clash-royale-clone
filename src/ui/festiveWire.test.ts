/**
 * Ramadan and Eid at run time (S50): the wiring between the calendar, the
 * "Seasonal decorations" switch, the scene, Home's <html> mark and the Eid
 * crest. The switch takes the lanterns and the dusk down at once, the crest
 * is given once and kept, and Classic never changes.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

let golden = true;
vi.mock("../render3d/theme", async (orig) => {
  const real = await orig<Record<string, unknown>>();
  return {
    ...real,
    get ARABIC() {
      return golden;
    },
  };
});
const applyLooks = vi.fn();
vi.mock("./screens/wardrobe", () => ({ applyLooks: (...a: unknown[]) => applyLooks(...a) }));
const toast = vi.fn();
vi.mock("./components", () => ({ toast: (...a: unknown[]) => toast(...a) }));

function memStorage(init: Record<string, string> = {}): Storage & { data: Record<string, string> } {
  const data: Record<string, string> = { ...init };
  return {
    data,
    get length() {
      return Object.keys(data).length;
    },
    key: (i: number) => Object.keys(data)[i] ?? null,
    getItem: (k: string) => data[k] ?? null,
    setItem: (k: string, v: string) => void (data[k] = String(v)),
    removeItem: (k: string) => void delete data[k],
    clear: () => Object.keys(data).forEach((k) => delete data[k]),
  } as Storage & { data: Record<string, string> };
}

let store: ReturnType<typeof memStorage>;
let root: { dataset: Record<string, string> };

async function load(init: Record<string, string> = {}) {
  vi.resetModules();
  store = memStorage(init);
  root = { dataset: {} };
  vi.stubGlobal("localStorage", store);
  vi.stubGlobal("document", { documentElement: root });
  const wire = await import("./festiveWire");
  const festive = await import("../meta/festive");
  const prefs = await import("./prefs");
  const hooks = await import("../app/hooks");
  const keep = await import("../meta/keepsakes");
  const shown: boolean[] = [];
  const scene = { setFestive: (on: boolean) => void shown.push(on), refreshTowerLooks: vi.fn() };
  return { wire, festive, prefs, hooks, keep, scene, shown };
}

/** A fixed day, never today: 2027-02-20 is in Ramadan 1448 on the Umm al-Qura calendar. */
const IN_RAMADAN = new Date(2027, 1, 20, 10);
const PLAIN_DAY = new Date(2027, 0, 5, 10);

beforeEach(() => {
  golden = true;
  applyLooks.mockClear();
  toast.mockClear();
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Ramadan's decorations", () => {
  it("go up in the Golden Age in Ramadan, with the <html> mark for Home's dusk", async () => {
    const { wire, scene, shown } = await load();
    const s = wire.refreshFestive(scene, IN_RAMADAN);
    expect(s.festive?.day).toBe("ramadan");
    expect(s.decorations).toBe(true);
    expect(shown).toEqual([true]);
    expect(root.dataset.festive).toBe("ramadan");
  });

  it("stay down on a plain day", async () => {
    const { wire, scene, shown } = await load();
    wire.refreshFestive(scene, PLAIN_DAY);
    expect(shown).toEqual([false]);
    expect(root.dataset.festive).toBeUndefined();
  });

  it("come down at once when Seasonal decorations is turned off, and back up when it is turned on", async () => {
    const { wire, festive, prefs, scene, shown } = await load();
    festive.stageFestive({ day: "ramadan", id: "ramadan-1448" });
    wire.registerFestive({ scene } as never);
    expect(shown).toEqual([true]);
    prefs.setPrefs({ seasonal: false });
    expect(shown).toEqual([true, false]);
    expect(root.dataset.festive).toBeUndefined();
    prefs.setPrefs({ seasonal: true });
    expect(shown).toEqual([true, false, true]);
    expect(root.dataset.festive).toBe("ramadan");
    festive.stageFestive(undefined);
  });

  it("follow the calendar again each time Home shows (a tablet left open overnight)", async () => {
    const { wire, festive, hooks, scene, shown } = await load();
    festive.stageFestive(null);
    wire.registerFestive({ scene } as never);
    festive.stageFestive({ day: "ramadan", id: "ramadan-1448" });
    hooks.emit("screen", { id: "battle", sceneMode: "battle" });
    expect(shown).toEqual([false]);
    hooks.emit("screen", { id: "home", sceneMode: "diorama" });
    expect(shown).toEqual([false, true]);
    festive.stageFestive(undefined);
  });

  it("never in Classic, whatever the calendar says", async () => {
    golden = false;
    const { wire, scene, shown } = await load();
    const s = wire.refreshFestive(scene, IN_RAMADAN);
    expect(s).toEqual({ festive: null, allowed: false, decorations: false });
    expect(shown).toEqual([false]);
    expect(root.dataset.festive).toBeUndefined();
    expect(wire.festiveGreetingNow(store, IN_RAMADAN)).toBeNull();
  });
});

describe("the Eid crest at run time", () => {
  it("is given the first time the game opens at Eid, once, and kept after Eid", async () => {
    const { wire, festive, keep, scene, shown } = await load();
    festive.stageFestive({ day: "eid", id: "eid-1448-10" });
    wire.refreshFestive(scene);
    expect(keep.loadKeepsakes(store)[keep.EID_CREST]).toBe("eid-1448-10");
    expect(shown).toEqual([false]); // no lanterns at Eid
    festive.stageFestive({ day: "eid", id: "eid-1448-12" });
    wire.refreshFestive(scene);
    expect(keep.loadKeepsakes(store)[keep.EID_CREST]).toBe("eid-1448-10"); // once
    festive.stageFestive(null);
    wire.refreshFestive(scene);
    expect(keep.keepsakesOwned(store)).toEqual([keep.EID_CREST]); // kept
    festive.stageFestive(undefined);
  });

  it("is not given with Seasonal decorations off, nor in Classic", async () => {
    const a = await load({ "cr-clone-settings": JSON.stringify({ v: 1, seasonal: false }) });
    a.festive.stageFestive({ day: "eid", id: "eid-1448-10" });
    a.wire.refreshFestive(a.scene);
    expect(store.data["cr-clone-keepsakes"]).toBeUndefined();
    a.festive.stageFestive(undefined);
    golden = false;
    const b = await load();
    b.festive.stageFestive({ day: "eid", id: "eid-1448-10" });
    b.wire.refreshFestive(b.scene);
    expect(store.data["cr-clone-keepsakes"]).toBeUndefined();
    b.festive.stageFestive(undefined);
  });

  it("a crest already given stays when the switch goes off", async () => {
    const { wire, festive, prefs, keep, scene } = await load({ "cr-clone-keepsakes": JSON.stringify({ "eid-crest": "eid-1447-12" }) });
    festive.stageFestive({ day: "eid", id: "eid-1448-10" });
    wire.registerFestive({ scene } as never);
    prefs.setPrefs({ seasonal: false });
    wire.refreshFestive(scene, PLAIN_DAY);
    expect(keep.loadKeepsakes(store)[keep.EID_CREST]).toBe("eid-1447-12");
    festive.stageFestive(undefined);
  });

  it("Put it on my towers: the wardrobe's banner becomes the crest, the towers redraw, a short note says so", async () => {
    const { wire, scene } = await load({ "cr-clone-keepsakes": JSON.stringify({ "eid-crest": "eid-1448-10" }) });
    const tr = (en: string, ar: string) => (golden ? ar : en);
    wire.wearEidCrest({ scene, tr } as never);
    expect(JSON.parse(store.data["cr-clone-wardrobe"] ?? "{}").banner).toBe("crest");
    expect(applyLooks).toHaveBeenCalledTimes(1);
    expect(scene.refreshTowerLooks).toHaveBeenCalledTimes(1);
    expect(toast).toHaveBeenCalledWith("شعار العيد يرفرف على أبراجك.", "success");
  });
});
