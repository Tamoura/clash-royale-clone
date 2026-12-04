import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NICK_COUNT, NO_NICK } from "../net/nicknames";

type PrefsModule = typeof import("./prefs");

/** A Map-backed Storage stand-in (vitest runs in node, without localStorage). */
function memoryStorage(seed: Record<string, string> = {}): Storage {
  const m = new Map(Object.entries(seed));
  return {
    get length() {
      return m.size;
    },
    clear: () => m.clear(),
    getItem: (k) => m.get(k) ?? null,
    key: (i) => [...m.keys()][i] ?? null,
    removeItem: (k) => void m.delete(k),
    setItem: (k, v) => void m.set(k, String(v)),
  };
}

const throwing: Storage = {
  length: 0,
  clear() {},
  key: () => null,
  getItem() {
    throw new Error("SecurityError");
  },
  setItem() {
    throw new Error("QuotaExceededError");
  },
  removeItem() {
    throw new Error("SecurityError");
  },
};

/** Fresh module instance, so the in-memory cache starts empty. */
async function fresh(store: Storage | undefined): Promise<PrefsModule> {
  vi.stubGlobal("localStorage", store);
  vi.resetModules();
  return import("./prefs");
}

beforeEach(() => {
  vi.unstubAllGlobals();
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("prefs", () => {
  it("starts from the documented defaults", async () => {
    const p = await fresh(memoryStorage());
    expect(p.getPrefs()).toEqual({
      v: 1,
      master: 1,
      music: 0.5,
      sfx: 0.8,
      muted: false,
      // Added on purpose (S59): the Music choice, the full music unless changed, and Calm sound, off.
      musicStyle: "full",
      calmSound: false,
      haptics: true,
      sparksHint: true,
      cardTips: true,
      // Added on purpose (S66): the Left-handed switch, off by default.
      leftHanded: false,
      // Added on purpose (S50): Seasonal decorations, on by default (shown in the Golden Age only).
      seasonal: true,
      reduceMotion: "auto",
      quality: "auto",
      teamPalette: "default",
      textScale: 1,
      playerName: "",
      crest: 0,
      nick: NO_NICK,
      // Added on purpose (S65): the Golden Age's Numbers choice, ١٢٣ unless changed.
      digits: "arabic",
    });
  });

  it("keeps the Music choice and Calm sound in the settings blob, and cleans anything else away (S59)", async () => {
    const store = memoryStorage();
    const a = await fresh(store);
    expect(a.setPrefs({ musicStyle: "rhythm", calmSound: true })).toMatchObject({ musicStyle: "rhythm", calmSound: true });
    // A reload keeps them: they live in 'cr-clone-settings' on this tablet.
    const b = await fresh(store);
    expect(b.getPrefs()).toMatchObject({ musicStyle: "rhythm", calmSound: true });
    expect(b.setPrefs({ musicStyle: "off" }).musicStyle).toBe("off");
    // Anything that is not a choice falls back to what was there.
    for (const bad of ["drums", "", 1, null, "FULL"]) {
      expect(b.sanitizePrefs({ musicStyle: bad, calmSound: "yes" }).musicStyle, String(bad)).toBe("full");
      expect(b.sanitizePrefs({ calmSound: "yes" }).calmSound).toBe(false);
    }
  });

  it("keeps the Golden Age's Numbers choice in the settings blob: ١٢٣ unless 123 is picked", async () => {
    const store = memoryStorage();
    const a = await fresh(store);
    expect(a.getPrefs().digits).toBe("arabic");
    a.setPrefs({ digits: "western" });
    expect(JSON.parse(store.getItem(a.PREFS_KEY)!)).toMatchObject({ digits: "western" });
    const b = await fresh(store);
    expect(b.getPrefs().digits).toBe("western");
    // An older settings blob (no choice yet) and junk both read as ١٢٣.
    expect(b.sanitizePrefs({ muted: true }).digits).toBe("arabic");
    expect(b.sanitizePrefs({ digits: "latin" }).digits).toBe("arabic");
    expect(b.sanitizePrefs({ digits: 123 }).digits).toBe("arabic");
  });

  it("keeps the 'Sparks full' hint switch, on unless turned off", async () => {
    const store = memoryStorage();
    const a = await fresh(store);
    expect(a.getPrefs().sparksHint).toBe(true);
    a.setPrefs({ sparksHint: false });
    const b = await fresh(store);
    expect(b.getPrefs().sparksHint).toBe(false);
    // An older settings blob (no switch yet) and junk both read as on.
    expect(b.sanitizePrefs({ muted: true }).sparksHint).toBe(true);
    expect(b.sanitizePrefs({ sparksHint: "no" }).sparksHint).toBe(true);
  });

  it("keeps the 'Card tips' switch in the settings blob, on unless turned off", async () => {
    const store = memoryStorage();
    const a = await fresh(store);
    expect(a.getPrefs().cardTips).toBe(true);
    a.setPrefs({ cardTips: false });
    const b = await fresh(store);
    expect(b.getPrefs().cardTips).toBe(false);
    // An older settings blob (no switch yet) and junk both read as on.
    expect(b.sanitizePrefs({ muted: true }).cardTips).toBe(true);
    expect(b.sanitizePrefs({ cardTips: "no" }).cardTips).toBe(true);
  });

  it("keeps the 'Left-handed' switch in the settings blob, off unless turned on, and marks :root for the tray's mirror", async () => {
    const store = memoryStorage();
    const root = { dataset: {} as Record<string, string>, style: { setProperty: () => {} } };
    vi.stubGlobal("document", { documentElement: root });
    const a = await fresh(store);
    expect(a.getPrefs().leftHanded).toBe(false);
    expect(root.dataset.hand).toBe("right");
    a.setPrefs({ leftHanded: true });
    expect(root.dataset.hand).toBe("left");
    const b = await fresh(store);
    expect(b.getPrefs().leftHanded).toBe(true);
    // An older settings blob (no switch yet) and junk both read as off.
    expect(b.sanitizePrefs({ muted: true }).leftHanded).toBe(false);
    expect(b.sanitizePrefs({ leftHanded: "yes" }).leftHanded).toBe(false);
  });

  it("keeps the 'Seasonal decorations' switch in the settings blob (this tablet only), on unless turned off", async () => {
    const store = memoryStorage();
    const a = await fresh(store);
    expect(a.getPrefs().seasonal).toBe(true);
    a.setPrefs({ seasonal: false });
    expect(JSON.parse(store.getItem(a.PREFS_KEY)!)).toMatchObject({ seasonal: false });
    const b = await fresh(store);
    expect(b.getPrefs().seasonal).toBe(false);
    // An older settings blob (no switch yet) and junk both read as on.
    expect(b.sanitizePrefs({ muted: true }).seasonal).toBe(true);
    expect(b.sanitizePrefs({ seasonal: "off" }).seasonal).toBe(true);
  });

  it("round-trips through storage", async () => {
    const store = memoryStorage();
    const a = await fresh(store);
    a.setPrefs({ music: 0.2, muted: true, quality: "low", teamPalette: "cb", textScale: 1.3, crest: 7 });
    expect(JSON.parse(store.getItem(a.PREFS_KEY)!)).toMatchObject({ music: 0.2, muted: true, crest: 7 });
    const b = await fresh(store);
    expect(b.getPrefs()).toMatchObject({
      music: 0.2,
      muted: true,
      quality: "low",
      teamPalette: "cb",
      textScale: 1.3,
      crest: 7,
      sfx: 0.8, // untouched keys keep their defaults
    });
  });

  it("sanitises patches and corrupt stored blobs", async () => {
    const p = await fresh(
      memoryStorage({
        "cr-clone-settings": JSON.stringify({ master: 4, sfx: "loud", quality: "ultra", crest: 99, textScale: 2 }),
      }),
    );
    expect(p.getPrefs()).toMatchObject({ master: 1, sfx: 0.8, quality: "auto", crest: 0, textScale: 1 });
    p.setPrefs({ music: -1, crest: 3.5 as number, reduceMotion: "sometimes" as never });
    expect(p.getPrefs()).toMatchObject({ music: 0, crest: 0, reduceMotion: "auto" });
    const garbage = await fresh(memoryStorage({ "cr-clone-settings": "{not json" }));
    expect(garbage.getPrefs()).toEqual(garbage.DEFAULT_PREFS);
  });

  it("cleans player names: letters, digits, space, _ and -, max 12", async () => {
    const p = await fresh(memoryStorage());
    expect(p.sanitizePlayerName("  Ali<script>  ")).toBe("Aliscript");
    expect(p.sanitizePlayerName("Zed_99 - pro!!")).toBe("Zed_99 - pro");
    expect(p.sanitizePlayerName("abcdefghijklmnop")).toBe("abcdefghijkl");
    expect(p.sanitizePlayerName("محمد ١٢٣")).toBe("محمد ١٢٣");
    expect(p.sanitizePlayerName("a\u{1F600}b")).toBe("ab");
    expect(p.sanitizePlayerName(42)).toBe("");
    p.setPrefs({ playerName: "  <b>Nour</b> " });
    expect(p.getPrefs().playerName).toBe("bNourb");
  });

  it("notifies subscribers until they unsubscribe", async () => {
    const p = await fresh(memoryStorage());
    const seen: number[] = [];
    const off = p.onPrefs((prefs) => seen.push(prefs.sfx));
    p.setPrefs({ sfx: 0.3 });
    off();
    p.setPrefs({ sfx: 0.4 });
    expect(seen).toEqual([0.3]);
  });

  it("survives a storage that throws on every call", async () => {
    const p = await fresh(throwing);
    expect(p.getPrefs()).toEqual(p.DEFAULT_PREFS);
    expect(() => p.setPrefs({ muted: true })).not.toThrow();
    expect(p.getPrefs().muted).toBe(true); // kept in memory for the session
  });

  it("picks a friend-game nickname once, keeps it, and New nickname always picks another", async () => {
    const store = memoryStorage();
    const a = await fresh(store);
    const nick = a.ownNick();
    expect(Number.isInteger(nick) && nick >= 0 && nick < NICK_COUNT).toBe(true);
    expect(a.ownNick()).toBe(nick);
    expect(JSON.parse(store.getItem(a.PREFS_KEY)!).nick).toBe(nick);
    const b = await fresh(store);
    expect(b.ownNick()).toBe(nick); // the same nickname after a reload
    // A roll that lands on the current id moves on to another.
    expect(b.newNick(() => (nick + 0.5) / NICK_COUNT)).not.toBe(nick);
    expect(b.getPrefs().nick).not.toBe(nick);
  });

  it("keeps a nickname id only when it is one, and never stores a name with it", async () => {
    for (const nick of [-2, NICK_COUNT, 3.5, "12", null]) {
      const p = await fresh(memoryStorage({ "cr-clone-settings": JSON.stringify({ nick }) }));
      expect(p.getPrefs().nick, String(nick)).toBe(NO_NICK);
    }
    const p = await fresh(memoryStorage({ "cr-clone-settings": JSON.stringify({ nick: 42, playerName: "Mira" }) }));
    expect(p.getPrefs()).toMatchObject({ nick: 42, playerName: "Mira" });
  });

  it("works with no storage at all", async () => {
    const p = await fresh(undefined);
    expect(p.setPrefs({ haptics: false }).haptics).toBe(false);
  });

  it("reducedMotion follows the pref, and the OS when set to auto", async () => {
    const p = await fresh(memoryStorage());
    let osReduce = true;
    vi.stubGlobal("matchMedia", (q: string) => ({ matches: q.includes("reduce") && osReduce }));
    expect(p.reducedMotion()).toBe(true);
    osReduce = false;
    expect(p.reducedMotion()).toBe(false);
    p.setPrefs({ reduceMotion: "on" });
    expect(p.reducedMotion()).toBe(true);
    osReduce = true;
    p.setPrefs({ reduceMotion: "off" });
    expect(p.reducedMotion()).toBe(false);
  });

  it("reducedMotion is false on 'auto' without matchMedia", async () => {
    const p = await fresh(memoryStorage());
    expect(p.reducedMotion()).toBe(false);
  });
});
