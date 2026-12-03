import { describe, expect, it, vi } from "vitest";
import { sanitizePrefs } from "../ui/prefs";
import { memoryKV } from "./kv";
import { loadProfile, saveProfile } from "./progress";
import {
  CODE_MAX_CHARS,
  SAVE_BACKUP_KEY,
  SAVE_FORMAT,
  applySave,
  checkChar,
  checkOk,
  decodeSave,
  encodeSave,
  fromBase64Url,
  gatherSave,
  inflateRawJs,
  readBackup,
  readBackupSlot,
  readSaveJson,
  saveFileName,
  saveJson,
  storedProgressKeys,
  summarize,
  toBase64Url,
  undoLastLoad,
  type SaveData,
  type SaveStore,
} from "./saveCode";

/** A localStorage stand-in with removeItem, length and key(). */
function store(seed: Record<string, string> = {}): SaveStore & { data: Record<string, string> } {
  const kv = memoryKV(seed);
  return {
    data: kv.data,
    getItem: kv.getItem,
    setItem: kv.setItem,
    removeItem: (k) => {
      delete kv.data[k];
    },
    get length() {
      return Object.keys(kv.data).length;
    },
    key: (i) => Object.keys(kv.data)[i] ?? null,
  };
}

/** A device that has played: progress written by the game's own writer, plus device keys. */
function playedDevice(trophies = 640, gold = 1234): SaveStore & { data: Record<string, string> } {
  const s = store({
    "cr-clone-settings": JSON.stringify({ v: 1, master: 0.3, quality: "low", textScale: 1.3, playerName: "Zaid", crest: 5 }),
    "cr-clone-relay": "wss://example.test/relay",
    "cr-clone-replay": JSON.stringify({ tape: [1, 2, 3] }),
    "cr-clone-arena-theme": "arabic",
    "cr-clone-tutored": "1",
    "cr-clone-pass": JSON.stringify({ season: "2026-11", xp: 40, claimed: [1] }),
  });
  const p = loadProfile(s);
  saveProfile(s, { ...p, trophies, gold, owned: [...p.owned, "balloon", "witch"] });
  // A tablet still on the build before gifts: 77 gems, a free chest cooling down.
  s.setItem("cr-clone-gems", "77");
  s.setItem("cr-clone-free-chest-at", String(Date.parse("2099-01-01T00:00:00Z")));
  return s;
}

const LEFT_ALONE = ["cr-clone-relay", "cr-clone-replay"];

describe("check character", () => {
  it("catches every single wrong character", () => {
    const body = "CR1Zabc-_XYZ0123";
    const code = body + checkChar(body);
    expect(checkOk(code)).toBe(true);
    const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
    for (let i = 0; i < code.length; i++) {
      for (const c of alphabet) {
        if (c === code[i]) continue;
        const typo = code.slice(0, i) + c + code.slice(i + 1);
        expect(checkOk(typo), typo).toBe(false);
      }
    }
  });

  it("catches a missing character", () => {
    const body = "CR1Pqwerty";
    const code = body + checkChar(body);
    for (let i = 0; i < code.length; i++) expect(checkOk(code.slice(0, i) + code.slice(i + 1))).toBe(false);
  });
});

describe("base64url", () => {
  it("round trips every length", () => {
    for (let n = 0; n < 40; n++) {
      const bytes = Uint8Array.from({ length: n }, (_, i) => (i * 37 + n) & 255);
      const text = toBase64Url(bytes);
      expect(text).toMatch(/^[A-Za-z0-9_-]*$/);
      expect([...fromBase64Url(text)!]).toEqual([...bytes]);
    }
  });

  it("refuses characters outside the alphabet", () => {
    expect(fromBase64Url("ab+c")).toBeNull();
    expect(fromBase64Url("abcde")).toBeNull();
  });
});

describe("save codes", () => {
  it("round trips a played device, packed and plain", async () => {
    const a = playedDevice();
    const data = gatherSave(a, 1_700_000_000_000);
    for (const compress of [true, false]) {
      const code = await encodeSave(data, { compress });
      expect(code.startsWith(`CR${SAVE_FORMAT}${compress ? "Z" : "P"}`)).toBe(true);
      expect(code).toMatch(/^[A-Za-z0-9_-]+$/);
      const back = await decodeSave(code);
      expect(back.ok).toBe(true);
      if (!back.ok) return;
      expect(back.data).toEqual(data);
      expect(back.dropped).toEqual([]);
    }
  });

  it("packs smaller than plain", async () => {
    const data = gatherSave(playedDevice());
    const z = await encodeSave(data);
    const p = await encodeSave(data, { compress: false });
    expect(z.length).toBeLessThan(p.length);
  });

  it("carries progress, the edition and who, never device keys", () => {
    const data = gatherSave(playedDevice());
    expect(data.keys["cr-clone-trophies"]).toBe("640");
    expect(data.keys["cr-clone-meta-v1"]).toBe("1");
    expect(data.keys["cr-clone-arena-theme"]).toBe("arabic");
    expect(data.keys["cr-clone-pass"]).toContain("2026-11");
    for (const k of [...LEFT_ALONE, "cr-clone-settings"]) expect(data.keys[k]).toBeUndefined();
    expect(data.who).toEqual({ name: "Zaid", crest: 5 });
  });

  it("forgives spaces and line breaks", async () => {
    const code = await encodeSave(gatherSave(playedDevice()));
    const wrapped = `  ${code.slice(0, 30)}\n${code.slice(30, 61)}\r\n ${code.slice(61)}\n`;
    expect((await decodeSave(wrapped)).ok).toBe(true);
  });

  it("catches a typo before reading anything", async () => {
    const code = await encodeSave(gatherSave(playedDevice()));
    const i = Math.floor(code.length / 2);
    const typo = code.slice(0, i) + (code[i] === "A" ? "B" : "A") + code.slice(i + 1);
    expect(await decodeSave(typo)).toEqual({ ok: false, reason: "typo" });
    expect(await decodeSave(code.slice(0, -5))).toEqual({ ok: false, reason: "typo" });
  });

  it("refuses another game's save", async () => {
    const json = JSON.stringify({ g: "other-game", v: 1, t: 0, k: { "cr-clone-trophies": "9" } });
    const body = "CR1P" + toBase64Url(new TextEncoder().encode(json));
    expect(await decodeSave(body + checkChar(body))).toEqual({ ok: false, reason: "wrong-game" });
  });

  it("politely refuses a newer format (the header or the JSON)", async () => {
    const newer = "CR2Zabcdef";
    expect(await decodeSave(newer + checkChar(newer))).toEqual({ ok: false, reason: "newer" });
    const json = JSON.stringify({ g: "crown-rush", v: SAVE_FORMAT + 1, t: 0, k: { "cr-clone-trophies": "9" } });
    const body = "CR1P" + toBase64Url(new TextEncoder().encode(json));
    expect(await decodeSave(body + checkChar(body))).toEqual({ ok: false, reason: "newer" });
  });

  it("says what kind of wrong a pasted thing is", async () => {
    expect(await decodeSave("")).toEqual({ ok: false, reason: "empty" });
    expect(await decodeSave("  \n ")).toEqual({ ok: false, reason: "empty" });
    expect(await decodeSave("hello there, this is not a code")).toEqual({ ok: false, reason: "not-a-code" });
    expect(await decodeSave("{\"g\":\"crown-rush\"}")).toEqual({ ok: false, reason: "not-a-code" });
    expect(await decodeSave("K7Q2-M9XA-3FB1")).toEqual({ ok: false, reason: "deck-code" });
    expect(await decodeSave("x".repeat(CODE_MAX_CHARS + 1))).toEqual({ ok: false, reason: "too-big" });
    expect(await decodeSave("C".repeat(CODE_MAX_CHARS * 2 + 1))).toEqual({ ok: false, reason: "too-big" });
  });

  it("calls garbage with a good check character damaged", async () => {
    for (const body of ["CR1Zzzzzzzzzzzzzzzzz", "CR1P" + toBase64Url(new TextEncoder().encode("not json")), "CR1Qabcd"]) {
      expect(await decodeSave(body + checkChar(body))).toEqual({ ok: false, reason: "damaged" });
    }
  });

  it("stops a code that unpacks into something huge", async () => {
    const big = { at: 0, keys: { "cr-clone-quests": JSON.stringify({ pad: "a".repeat(1_100_000) }) } };
    const code = await encodeSave(big);
    expect(code.length).toBeLessThan(CODE_MAX_CHARS);
    expect(await decodeSave(code)).toEqual({ ok: false, reason: "too-big" });
  });
});

/** True when two byte arrays hold the same bytes. */
function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

/** The platform's own deflate-raw (what a modern browser puts in a "Z" code). */
async function deflate(bytes: Uint8Array): Promise<Uint8Array> {
  const s = new Blob([bytes as BlobPart]).stream().pipeThrough(new CompressionStream("deflate-raw" as CompressionFormat));
  return new Uint8Array(await new Response(s).arrayBuffer());
}

describe("unpacking on a tablet without DecompressionStream", () => {
  it("reads stored, fixed and dynamic blocks exactly as the platform wrote them", async () => {
    const text = (s: string) => new TextEncoder().encode(s);
    let seed = 7;
    const noise = Uint8Array.from({ length: 3000 }, () => (seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) >>> 24);
    const samples = [
      text("hello hello hello"),
      Uint8Array.from({ length: 60 }, (_, i) => 255 - (i % 3)), // high literals (9-bit fixed codes)
      text(saveJson(gatherSave(playedDevice()))),
      noise,
      text(""),
      text("ab".repeat(40_000) + "the end"),
    ];
    const types = new Set<number>();
    for (const raw of samples) {
      const packed = await deflate(raw);
      types.add((packed[0] >> 1) & 3); // the first block's type
      const back = inflateRawJs(packed, 1_000_000);
      expect(back).toBeInstanceOf(Uint8Array);
      expect(sameBytes(back as Uint8Array, raw)).toBe(true);
    }
    expect([...types].sort()).toEqual([0, 1, 2]); // stored, fixed and dynamic all covered
  });

  it("follows back-references across the whole window, at every length (a long-played save)", async () => {
    let seed = 31;
    const rnd = (): number => (seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) >>> 24;
    // (a) A random block, then the same block again: one run of long copies
    // per distance band, from 4 KB to the 32 KB edge of the window.
    const bands: number[] = [];
    for (const d of [5_000, 7_000, 8_193, 9_000, 13_000, 20_000, 30_000]) {
      const block = Array.from({ length: d }, rnd);
      bands.push(...block, ...block);
    }
    // (b) Copies of every length (3..258) from all over the window, with a
    // few random letters between them so each copy ends where it was cut.
    const mixed: number[] = Array.from({ length: 2_000 }, rnd);
    while (mixed.length < 120_000) {
      const len = 3 + (rnd() % 256);
      const back = 1 + ((rnd() << 8) | rnd()) % Math.min(mixed.length, 30_000);
      const from = mixed.length - back;
      for (let i = 0; i < len; i++) mixed.push(mixed[from + i]);
      for (let i = 1 + (rnd() % 4); i > 0; i--) mixed.push(rnd());
    }
    for (const raw of [Uint8Array.from(bands), Uint8Array.from(mixed)]) {
      const packed = await deflate(raw);
      expect(packed.length).toBeLessThan(raw.length * 0.75); // the copies really were packed as copies
      const back = inflateRawJs(packed, 1_000_000);
      expect(back).toBeInstanceOf(Uint8Array);
      expect(sameBytes(back as Uint8Array, raw)).toBe(true);
    }
  });

  it("opens a packed code, and still stops a bomb, with no DecompressionStream at all", async () => {
    const data = gatherSave(playedDevice());
    const code = await encodeSave(data);
    const bomb = await encodeSave({ at: 0, keys: { "cr-clone-quests": JSON.stringify({ pad: "a".repeat(1_100_000) }) } });
    expect(code.startsWith("CR1Z")).toBe(true);
    vi.stubGlobal("DecompressionStream", undefined);
    try {
      const back = await decodeSave(code);
      expect(back.ok).toBe(true);
      if (back.ok) expect(back.data).toEqual(data);
      expect(await decodeSave(bomb)).toEqual({ ok: false, reason: "too-big" });
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("stops at the cap, calls a broken stream damaged, and never throws", async () => {
    const zeros = await deflate(new Uint8Array(500_000));
    expect(inflateRawJs(zeros, 100_000)).toBe("too-big");
    expect(inflateRawJs(zeros.subarray(0, zeros.length - 3), 1_000_000)).toBe("damaged");
    expect(inflateRawJs(new Uint8Array(0), 1000)).toBe("damaged");
    expect(inflateRawJs(Uint8Array.of(0xff, 0xff), 1000)).toBe("damaged"); // block type 3 does not exist
    // A stored block: "abc", then the same block with a length check that does not match.
    expect(sameBytes(inflateRawJs(Uint8Array.of(0x01, 3, 0, 0xfc, 0xff, 0x61, 0x62, 0x63), 1000) as Uint8Array, Uint8Array.of(0x61, 0x62, 0x63))).toBe(true);
    expect(inflateRawJs(Uint8Array.of(0x01, 3, 0, 0, 0, 0x61, 0x62, 0x63), 1000)).toBe("damaged");
    let seed = 99;
    for (let n = 0; n < 300; n++) {
      const junk = Uint8Array.from({ length: 1 + (n % 60) }, () => (seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) >>> 24);
      const r = inflateRawJs(junk, 10_000);
      expect(r === "damaged" || r === "too-big" || r instanceof Uint8Array).toBe(true);
    }
  });
});

describe("reading a save safely", () => {
  it("keeps only registered progress keys with values that fit", () => {
    const r = readSaveJson({
      g: "crown-rush",
      v: 1,
      t: 5,
      k: {
        "cr-clone-trophies": "300",
        "cr-clone-gold": "lots", // not a number
        "cr-clone-owned": "[broken", // not JSON
        "cr-clone-settings": "{}", // device
        "cr-clone-relay": "wss://evil.test", // device
        "cr-clone-made-up": "1", // unknown
        "cr-clone-quests": { not: "a string" },
        "cr-clone-achievements": "x".repeat(200_000), // too long
        "cr-clone-arena-theme": "neon", // not an edition
        __proto__: "1",
      },
      w: { n: "<b>Rim</b>!!", c: 99 },
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.data.keys).toEqual({ "cr-clone-trophies": "300" });
    expect(r.dropped.sort()).toEqual(
      [
        "cr-clone-achievements",
        "cr-clone-arena-theme",
        "cr-clone-gold",
        "cr-clone-made-up",
        "cr-clone-owned",
        "cr-clone-quests",
        "cr-clone-relay",
        "cr-clone-settings",
      ].sort(),
    );
    expect(r.data.who).toEqual({ name: "bRimb", crest: 0 });
  });

  it("refuses a save with nothing usable in it", () => {
    expect(readSaveJson({ g: "crown-rush", v: 1, k: { "cr-clone-relay": "x" } })).toEqual({ ok: false, reason: "empty-save" });
    expect(readSaveJson({ g: "crown-rush", v: 1, k: [] })).toEqual({ ok: false, reason: "damaged" });
    expect(readSaveJson({ g: "crown-rush", v: "1", k: {} })).toEqual({ ok: false, reason: "damaged" });
    expect(readSaveJson(null)).toEqual({ ok: false, reason: "damaged" });
  });
});

describe("loading onto a device, with a backup and undo", () => {
  it("replaces progress, keeps device keys, and backs up first", async () => {
    const a = playedDevice(910, 5000);
    const code = await encodeSave(gatherSave(a));
    const b = store({
      "cr-clone-settings": JSON.stringify({ v: 1, master: 0.9, quality: "high", textScale: 1.15, playerName: "Mira", crest: 2 }),
      "cr-clone-relay": "ws://localhost:3000",
      "cr-clone-replay": "{\"tape\":[9]}",
      "cr-clone-arena-theme": "normal",
      "cr-clone-streak": "{\"wins\":2,\"losses\":0}", // B only: removed by the load
    });
    saveProfile(b, { ...loadProfile(b), trophies: 120, gold: 80 });
    const before = { ...b.data };

    const dec = await decodeSave(code);
    expect(dec.ok).toBe(true);
    if (!dec.ok) return;
    expect(applySave(b, dec.data, 42)).toEqual({ ok: true });

    // The game reads A's progress after the reload.
    const p = loadProfile(b);
    expect(p.trophies).toBe(910);
    expect(p.gold).toBe(5000);
    expect(p.owned).toContain("balloon");
    expect(b.data["cr-clone-arena-theme"]).toBe("arabic");
    expect(b.data["cr-clone-streak"]).toBeUndefined();
    // Device keys untouched; settings keep their values, only name and crest move.
    for (const k of LEFT_ALONE) expect(b.data[k]).toBe(before[k]);
    const s = JSON.parse(b.data["cr-clone-settings"]);
    expect(s).toMatchObject({ master: 0.9, quality: "high", textScale: 1.15, playerName: "Zaid", crest: 5 });

    // The backup holds B as it was.
    const backup = readBackup(b);
    expect(backup?.at).toBe(42);
    expect(backup?.keys["cr-clone-trophies"]).toBe("120");
    expect(backup?.who).toEqual({ name: "Mira", crest: 2 });

    // Undo puts B back exactly, and keeps the loaded progress in the slot.
    // (The settings blob comes back with the same values, written out in full.)
    const loaded = gatherSave(b, 43);
    expect(undoLastLoad(b, 50)).toEqual({ ok: true });
    const { "cr-clone-settings": settingsNow, [SAVE_BACKUP_KEY]: slotNow, ...restNow } = b.data;
    const { "cr-clone-settings": settingsBefore, ...restBefore } = before;
    expect(restNow).toEqual(restBefore);
    expect(sanitizePrefs(JSON.parse(settingsNow))).toEqual(sanitizePrefs(JSON.parse(settingsBefore)));
    expect(slotNow).toBeDefined();
    expect(readBackupSlot(b)).toEqual({ kind: "undo", data: { ...loaded, at: 50 } });
  });

  it("an undo can be undone: nothing won since the load is ever lost", () => {
    const b = store({ "cr-clone-meta-v1": "1", "cr-clone-trophies": "260", "cr-clone-gold": "40" });
    expect(applySave(b, { at: 1, keys: { "cr-clone-meta-v1": "1", "cr-clone-trophies": "900", "cr-clone-gold": "500" } }, 1)).toEqual({
      ok: true,
    });
    expect(readBackupSlot(b)?.kind).toBe("load");
    // Two weeks of play on the loaded save.
    saveProfile(b, { ...loadProfile(b), trophies: 1160, gold: 3471 });
    const played = gatherSave(b).keys;

    // Undo: back to before the load; the two weeks wait in the slot.
    expect(undoLastLoad(b, 2)).toEqual({ ok: true });
    expect(loadProfile(b).trophies).toBe(260);
    expect(readBackupSlot(b)?.kind).toBe("undo");
    expect(readBackup(b)?.keys).toEqual(played);

    // Redo: the two weeks come back, and the slot holds before-the-load again.
    expect(undoLastLoad(b, 3)).toEqual({ ok: true });
    expect(gatherSave(b).keys).toEqual(played);
    expect(loadProfile(b).trophies).toBe(1160);
    expect(readBackupSlot(b)?.kind).toBe("load");
    expect(readBackup(b)?.keys["cr-clone-trophies"]).toBe("260");
  });

  it("a tablet that had not played yet can still undo a load", () => {
    const b = store({ "cr-clone-settings": JSON.stringify({ v: 1, master: 0.5 }) });
    expect(applySave(b, { at: 1, keys: { "cr-clone-trophies": "900" } })).toEqual({ ok: true });
    expect(readBackup(b)?.keys).toEqual({});
    expect(undoLastLoad(b)).toEqual({ ok: true });
    expect(storedProgressKeys(b)).toEqual([]);
    expect(readBackup(b)?.keys).toEqual({ "cr-clone-trophies": "900" });
  });

  it("a tablet that never changed a setting gets its own name and crest back on undo", () => {
    const b = store({ "cr-clone-trophies": "0" });
    expect(gatherSave(b).who).toEqual({ name: "", crest: 0 }); // the defaults the game shows
    const prefs = () => sanitizePrefs(JSON.parse(b.data["cr-clone-settings"]));
    expect(applySave(b, { at: 1, keys: { "cr-clone-trophies": "1400" }, who: { name: "Yusuf", crest: 7 } })).toEqual({ ok: true });
    expect(prefs()).toMatchObject({ playerName: "Yusuf", crest: 7 });
    expect(readBackup(b)?.who).toEqual({ name: "", crest: 0 });
    expect(undoLastLoad(b)).toEqual({ ok: true });
    expect(prefs()).toMatchObject({ playerName: "", crest: 0 });
    expect(b.data["cr-clone-trophies"]).toBe("0");
    // And a redo brings the loaded name and crest back with the progress.
    expect(undoLastLoad(b)).toEqual({ ok: true });
    expect(prefs()).toMatchObject({ playerName: "Yusuf", crest: 7 });
    // A settings blob that does not parse reads as the defaults too.
    expect(gatherSave(store({ "cr-clone-settings": "{broken" })).who).toEqual({ name: "", crest: 0 });
  });

  it("an undo with no backup, or a broken one, changes nothing", () => {
    const b = store({ "cr-clone-trophies": "5" });
    expect(undoLastLoad(b)).toEqual({ ok: false, reason: "no-backup" });
    b.data[SAVE_BACKUP_KEY] = "{broken";
    expect(undoLastLoad(b)).toEqual({ ok: false, reason: "no-backup" });
    expect(b.data["cr-clone-trophies"]).toBe("5");
  });

  it("an undo that runs out of room half way puts the tablet and the slot back", () => {
    const b = store({ "cr-clone-trophies": "5", "cr-clone-gold": "10" });
    applySave(b, { at: 1, keys: { "cr-clone-trophies": "50", "cr-clone-gold": "999" } });
    const before = { ...b.data };
    let writes = 0;
    const flaky: SaveStore = {
      getItem: b.getItem,
      removeItem: b.removeItem,
      setItem: (k, v) => {
        writes++;
        if (writes === 3) throw new Error("QuotaExceededError"); // slot, trophies, then gold fails
        b.setItem(k, v);
      },
    };
    expect(undoLastLoad(flaky)).toEqual({ ok: false, reason: "storage" });
    expect(b.data).toEqual(before);
  });

  it("leaves the edition alone when the save has none", () => {
    const b = store({ "cr-clone-arena-theme": "arabic", "cr-clone-trophies": "5" });
    const data: SaveData = { at: 1, keys: { "cr-clone-trophies": "50" } };
    expect(applySave(b, data)).toEqual({ ok: true });
    expect(b.data["cr-clone-arena-theme"]).toBe("arabic");
    expect(b.data["cr-clone-trophies"]).toBe("50");
  });

  it("changes nothing when the backup cannot be written", () => {
    const b = store({ "cr-clone-trophies": "5" });
    const full: SaveStore = {
      ...b,
      getItem: b.getItem,
      removeItem: b.removeItem,
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
    };
    expect(applySave(full, { at: 1, keys: { "cr-clone-trophies": "50" } })).toEqual({ ok: false, reason: "storage" });
    expect(b.data).toEqual({ "cr-clone-trophies": "5" });
  });

  it("puts this device back when storage fills up half way", () => {
    const b = store({ "cr-clone-trophies": "5", "cr-clone-gold": "10" });
    let writes = 0;
    const flaky: SaveStore = {
      getItem: b.getItem,
      removeItem: b.removeItem,
      setItem: (k, v) => {
        writes++;
        if (writes === 3) throw new Error("QuotaExceededError"); // backup, trophies, then gold fails
        b.setItem(k, v);
      },
    };
    const r = applySave(flaky, { at: 1, keys: { "cr-clone-trophies": "50", "cr-clone-gold": "999" } });
    expect(r).toEqual({ ok: false, reason: "storage" });
    expect(b.data["cr-clone-trophies"]).toBe("5");
    expect(b.data["cr-clone-gold"]).toBe("10");
    expect(b.data[SAVE_BACKUP_KEY]).toBeDefined();
  });

  it("lists only progress keys that are stored", () => {
    const s = store({ "cr-clone-trophies": "1", "cr-clone-settings": "{}", other: "x" });
    expect(storedProgressKeys(s)).toEqual(["cr-clone-trophies"]);
  });
});

describe("summary for the confirm screen", () => {
  it("reads trophies, arena, cards, gold and gifts the way the game will (old gems shown as the gold they become)", () => {
    const sum = summarize(gatherSave(playedDevice(640, 1234)));
    expect(sum.trophies).toBe(640);
    expect(sum.arena).toBeGreaterThan(0);
    expect(sum.gold).toBe(1234 + 77 * 10);
    expect(sum.gifts).toBe(0);
    expect("gems" in sum).toBe(false);
    expect(sum.cards).toBe(loadProfile(playedDevice()).owned.length);
    expect(sum.name).toBe("Zaid");
    expect(sum.edition).toBe("arabic");
  });

  it("shows a fresh device as a fresh profile", () => {
    const sum = summarize({ keys: {} });
    expect(sum.trophies).toBe(0);
    expect(sum.arena).toBe(0);
    expect(sum.cards).toBeGreaterThanOrEqual(8);
    expect(sum.edition).toBeNull();
  });

  it("names the file by date", () => {
    expect(saveFileName(new Date(2026, 10, 3))).toBe("banner-lanes-save-2026-11-03.txt");
  });

  it("writes the game name and format into the JSON", () => {
    const json = JSON.parse(saveJson({ at: 7, keys: { "cr-clone-gold": "1" } }));
    expect(json).toEqual({ g: "crown-rush", v: SAVE_FORMAT, t: 7, k: { "cr-clone-gold": "1" } });
  });
});
