/**
 * The Grown-ups corner (S51): one row in Settings behind the gate; Load a
 * save, its Undo, the Problem report and the grown-ups' switches inside;
 * making a backup stays where the child can reach it.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FakeEvent, installFakeDom, type FakeDocument, type FakeElement } from "../fakeDom.testkit";

function memStore(seed: Record<string, string> = {}) {
  const mem = new Map(Object.entries(seed));
  return {
    mem,
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => void mem.set(k, v),
    removeItem: (k: string) => void mem.delete(k),
    get length() {
      return mem.size;
    },
    key: (i: number) => [...mem.keys()][i] ?? null,
  };
}

let doc: FakeDocument;
let store: ReturnType<typeof memStore>;

function setup(seed: Record<string, string> = {}): void {
  vi.resetModules();
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date", "performance"] });
  doc = installFakeDom();
  // As in a browser, a class name with a space in it is refused (a real
  // classList throws), so a sheet given two classes in one string fails here too.
  const list = Object.getPrototypeOf((doc.createElement("div") as unknown as FakeElement).classList) as { add(...n: string[]): void };
  const add = list.add;
  vi.spyOn(list, "add").mockImplementation(function (this: unknown, ...names: string[]) {
    if (names.some((n) => /\s/.test(n))) throw new Error(`InvalidCharacterError: "${names.join(" ")}"`);
    add.apply(this, names);
  });
  vi.stubGlobal("addEventListener", () => {});
  vi.stubGlobal("removeEventListener", () => {});
  store = memStore(seed);
  vi.stubGlobal("localStorage", store);
  vi.stubGlobal("sessionStorage", memStore());
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const acts = (root: FakeElement) => root.querySelectorAll("[data-act]").map((b) => b.dataset.act);
const passGate = async () => {
  const hold = doc.querySelector(".gu-hold") as FakeElement;
  expect(hold).not.toBeNull();
  hold.dispatchEvent(new FakeEvent("pointerdown", { pointerId: 1, button: 0 }));
  await vi.advanceTimersByTimeAsync(3100);
};

describe("Settings and the Grown-ups corner row", () => {
  for (const edition of ["normal", "arabic"] as const) {
    it(`(${edition}) keeps backups with the child and moves loading, undo and the Problem report behind the gate`, async () => {
      setup({ "cr-clone-arena-theme": edition });
      const { buildSettings } = await import("./settings");
      const root = buildSettings() as unknown as FakeElement;
      doc.body.appendChild(root);
      const all = acts(root);
      expect(all).toContain("save-copy");
      expect(all).toContain("save-file");
      expect(all).toContain("replay-tutorial");
      expect(all).toContain("grown-ups");
      for (const gone of ["save-load", "save-undo", "problem-report", "privacy"]) expect(all).not.toContain(gone);
      // The corner's row has a group of its own, after Help, before the credits.
      const groups = root.children.map((g) => g.querySelector(".v2-set-title")?.textContent ?? g.className);
      const at = groups.indexOf(edition === "arabic" ? "للكبار" : "Grown-ups");
      expect(at).toBeGreaterThan(groups.indexOf(edition === "arabic" ? "المساعدة" : "Help"));
      expect(root.children[at + 1].querySelector(".v2-set-credits")).not.toBeNull();
      // Round 7's rows stay where they were (the Golden Age's Display group).
      if (edition === "arabic") {
        expect(root.querySelector('[data-pref="digits"]')).not.toBeNull();
        expect(root.querySelector('.v2-switch[data-pref="seasonal"]')).not.toBeNull();
      }
    });
  }

  it("the row closes Settings, asks for a grown-up, and opens the corner once the gate is passed", async () => {
    setup();
    const { grownUpsGroup } = await import("./grownUps");
    const before = vi.fn();
    const cancelled = vi.fn();
    const g = grownUpsGroup(before, cancelled) as unknown as FakeElement;
    doc.body.appendChild(g);
    (g.querySelector('[data-act="grown-ups"]') as FakeElement).click();
    expect(before).toHaveBeenCalledTimes(1);
    expect(doc.querySelector(".gu-gate")).not.toBeNull();
    expect(doc.querySelector(".gu-corner")).toBeNull();
    await passGate();
    expect(doc.querySelector(".gu-corner")).not.toBeNull();
    expect(cancelled).not.toHaveBeenCalled();
  });

  it("a gate closed without a grown-up opens nothing and gives Settings back", async () => {
    setup();
    const { grownUpsGroup } = await import("./grownUps");
    const cancelled = vi.fn();
    const g = grownUpsGroup(undefined, cancelled) as unknown as FakeElement;
    doc.body.appendChild(g);
    (g.querySelector('[data-act="grown-ups"]') as FakeElement).click();
    (doc.querySelector(".ui-sheet__close") as FakeElement).click();
    await vi.advanceTimersByTimeAsync(600);
    expect(doc.querySelector(".gu-corner")).toBeNull();
    expect(cancelled).toHaveBeenCalledTimes(1);
  });
});

describe("inside the corner", () => {
  beforeEach(() => setup());

  it("holds the card, the privacy page, friend games, play time, saves and the Problem report", async () => {
    const { buildGrownUps } = await import("./grownUps");
    const root = buildGrownUps(() => {}) as unknown as FakeElement;
    expect(acts(root)).toEqual(["about", "privacy", "save-load", "problem-report"]);
    expect(root.querySelector('.v2-switch[data-grown-up="online"]')!.getAttribute("aria-checked")).toBe("true");
    expect(root.querySelector('.v2-switch[data-grown-up="emoteMute"]')!.getAttribute("aria-checked")).toBe("false");
    const opts = root.querySelectorAll('[data-grown-up="breakMinutes"] .ui-seg__opt');
    expect(opts.map((o) => o.textContent)).toEqual(["Off", "20 min", "40 min", "60 min"]);
    expect(opts.map((o) => o.getAttribute("aria-label"))).toEqual([null, "20 minutes", "40 minutes", "60 minutes"]);
    expect(opts.map((o) => o.getAttribute("aria-checked"))).toEqual(["false", "false", "true", "false"]);
    // No contact line while none is set.
    expect(root.querySelector(".gu-contact")).toBeNull();
  });

  it("its switches write the grown-ups' settings on this tablet", async () => {
    const { buildGrownUps } = await import("./grownUps");
    const { grownUps, onlineAllowed } = await import("../../app/grownUps");
    const root = buildGrownUps(() => {}) as unknown as FakeElement;
    const before = new Map(store.mem);
    (root.querySelector('.v2-switch[data-grown-up="online"]') as FakeElement).click();
    expect(onlineAllowed()).toBe(false);
    expect(JSON.parse(store.mem.get("cr-clone-grown-ups")!).online).toBe(false);
    (root.querySelector('.v2-switch[data-grown-up="emoteMute"]') as FakeElement).click();
    expect(grownUps().emoteMute).toBe(true);
    root.querySelectorAll('[data-grown-up="breakMinutes"] .ui-seg__opt')[1].click();
    expect(grownUps().breakMinutes).toBe(20);
    root.querySelectorAll('[data-grown-up="breakMinutes"] .ui-seg__opt')[0].click();
    expect(grownUps().breakMinutes).toBe(0);
    // Only the grown-ups' own device key changed: nothing a save code carries.
    const changed = [...store.mem.keys()].filter((k) => store.mem.get(k) !== before.get(k));
    expect(changed).toEqual(["cr-clone-grown-ups"]);
  });

  it("opens the privacy page outside the game after two sums, and offline says where the same words are", async () => {
    const { buildGrownUps } = await import("./grownUps");
    vi.spyOn(Math, "random").mockReturnValue(0); // every sum is 21 + 3
    const open = vi.fn();
    const close = vi.fn();
    let online = true;
    let kept = false;
    const root = buildGrownUps(close, { open, online: () => online, pageKept: () => Promise.resolve(kept) }) as unknown as FakeElement;
    (root.querySelector('[data-act="privacy"]') as FakeElement).click();
    // The way out of the game: the corner closes and a sum-only gate asks first (no hold to follow).
    expect(close).toHaveBeenCalledTimes(1);
    expect(open).not.toHaveBeenCalled();
    expect(doc.querySelector(".gu-gate")).not.toBeNull();
    expect(doc.querySelector(".gu-hold")).toBeNull();
    const submit = (v: string): void => {
      (doc.querySelector(".gu-sum__input") as FakeElement & { value: string }).value = v;
      doc.querySelector(".gu-sum")!.dispatchEvent(new FakeEvent("submit"));
    };
    submit("24");
    expect(open).not.toHaveBeenCalled();
    // Opened inside the answer's own submit (a browser may refuse a page opened later).
    submit("24");
    expect(open).toHaveBeenCalledTimes(1);
    expect(open.mock.calls[0][0]).toMatch(/privacy\.html$/);
    await vi.advanceTimersByTimeAsync(500);
    // The corner is back.
    expect(doc.querySelector(".gu-corner")).not.toBeNull();
    online = false;
    (root.querySelector('[data-act="privacy"]') as FakeElement).click();
    await vi.advanceTimersByTimeAsync(0);
    expect(open).toHaveBeenCalledTimes(1);
    expect(doc.querySelector(".ui-toast")!.textContent).toContain("needs the internet");
  });

  // Round 10 review: offline, the corner said the page needed the internet,
  // though the offline store keeps it once the game has been open online.
  it("offline with the page kept for offline use: the same two sums, then it opens from the offline store", async () => {
    const { buildGrownUps } = await import("./grownUps");
    vi.spyOn(Math, "random").mockReturnValue(0); // every sum is 21 + 3
    const open = vi.fn();
    const close = vi.fn();
    const root = buildGrownUps(close, { open, online: () => false, pageKept: () => Promise.resolve(true) }) as unknown as FakeElement;
    (root.querySelector('[data-act="privacy"]') as FakeElement).click();
    await vi.advanceTimersByTimeAsync(0);
    expect(doc.querySelector(".ui-toast")).toBeNull();
    expect(close).toHaveBeenCalledTimes(1);
    expect(doc.querySelector(".gu-gate--sums")).not.toBeNull();
    const submit = (v: string): void => {
      (doc.querySelector(".gu-sum__input") as FakeElement & { value: string }).value = v;
      doc.querySelector(".gu-sum")!.dispatchEvent(new FakeEvent("submit"));
    };
    submit("24");
    submit("24");
    expect(open).toHaveBeenCalledTimes(1);
    expect(open.mock.calls[0][0]).toMatch(/privacy\.html$/);
  });

  it("offers to bring back the last player removed, and nothing while none is kept", async () => {
    const { buildGrownUps } = await import("./grownUps");
    const players = await import("../../meta/players");
    const { fullGame } = await import("../../meta/players.testkit");
    for (const [k, v] of Object.entries(fullGame("A"))) store.setItem(k, v);
    expect((buildGrownUps(() => {}) as unknown as FakeElement).querySelector(".wp-bring")).toBeNull();
    const added = players.addPlayer(store, 5, 0, 1);
    expect(added.ok).toBe(true);
    expect(players.removePlayer(store, added.ok ? added.id : "", 0, 2).ok).toBe(true);
    const root = buildGrownUps(() => {}) as unknown as FakeElement;
    const row = root.querySelector(".wp-bring") as FakeElement;
    expect(row).not.toBeNull();
    (row.querySelector(".wp-bring__go") as FakeElement).click();
    expect(players.readRoster(store)!.players).toHaveLength(2);
    expect(doc.querySelector(".ui-toast")!.textContent).toContain("They are back!");
  });

  it("shows the contact line once one is set", async () => {
    const { buildGrownUps, buildGrownUpsCard } = await import("./grownUps");
    const root = buildGrownUps(() => {}, { contact: "family@example.org" }) as unknown as FakeElement;
    expect(root.querySelector(".gu-contact")!.textContent).toBe("Questions or worries? Write to: family@example.org");
    expect(buildGrownUpsCard("x@example.org").querySelector(".gu-contact")).not.toBeNull();
    expect(buildGrownUpsCard().querySelector(".gu-contact")).toBeNull();
  });

  it("offers Undo only while a backup exists, and Load a save closes the corner first", async () => {
    const { buildGrownUps } = await import("./grownUps");
    const { applySave } = await import("../../meta/saveCode");
    applySave(store, { v: 1, at: 1, keys: { "cr-clone-meta-v1": "1", "cr-clone-trophies": "200" } } as never);
    let closed = 0;
    const root = buildGrownUps(() => closed++) as unknown as FakeElement;
    expect(acts(root)).toEqual(["about", "privacy", "save-load", "save-undo", "problem-report"]);
    (root.querySelector('[data-act="save-load"]') as FakeElement).click();
    expect(closed).toBe(1);
    await vi.advanceTimersByTimeAsync(100);
    expect(doc.querySelector(".v2-save-paste")).not.toBeNull();
  });

  it("with players on one tablet, Undo from the corner says it changes only the player playing now", async () => {
    const { buildGrownUps } = await import("./grownUps");
    const { applySave } = await import("../../meta/saveCode");
    const { addPlayer, readRoster } = await import("../../meta/players");
    const { setMyGen } = await import("../../app/playersBoot");
    const { tr: trBoth } = await import("../i18n");
    store.setItem("cr-clone-trophies", "450");
    applySave(store, { v: 1, at: 1, keys: { "cr-clone-meta-v1": "1", "cr-clone-trophies": "200" } } as never);
    const added = addPlayer(store, 3, 0, Date.now());
    expect(added.ok).toBe(true);
    setMyGen(readRoster(store)?.gen ?? 0);
    const root = buildGrownUps(() => {}) as unknown as FakeElement;
    doc.body.appendChild(root);
    (root.querySelector('[data-act="save-undo"]') as FakeElement).click();
    await vi.advanceTimersByTimeAsync(100);
    const body = doc.querySelector(".v2-save-confirm .v2-save-intro") as FakeElement;
    expect(body).not.toBeNull();
    expect(body.textContent).toContain(trBoth("Only this player's game changes.", "تتغيّر لعبة هذا اللاعب فقط."));
    setMyGen(0);
  });

  it("the card opens in place of the corner, and closing it brings the corner back", async () => {
    const { openGrownUps } = await import("./grownUps");
    openGrownUps();
    await vi.advanceTimersByTimeAsync(100);
    (doc.querySelector('[data-act="about"]') as FakeElement).click();
    await vi.advanceTimersByTimeAsync(600);
    expect(doc.querySelector(".gu-corner")).toBeNull();
    const items = doc.querySelectorAll(".gu-card__item");
    expect(items).toHaveLength(7);
    expect(items[3].textContent).toContain("Friend games pass moves through our game server, which sees your internet address.");
    (doc.querySelector(".gu-card-sheet .ui-sheet__close") as FakeElement).click();
    await vi.advanceTimersByTimeAsync(600);
    expect(doc.querySelector(".gu-corner")).not.toBeNull();
  });

  it("has room for later switches (read-aloud, the Helper): rows other features register", async () => {
    const { buildGrownUps, registerGrownUpRows } = await import("./grownUps");
    const off = registerGrownUpRows((host) => {
      const g = document.createElement("section");
      g.className = "later-switches";
      host.appendChild(g);
    });
    expect((buildGrownUps(() => {}) as unknown as FakeElement).querySelector(".later-switches")).not.toBeNull();
    off();
    expect((buildGrownUps(() => {}) as unknown as FakeElement).querySelector(".later-switches")).toBeNull();
  });
});

describe("the corner in the Golden Age", () => {
  beforeEach(() => setup({ "cr-clone-arena-theme": "arabic" }));

  it("reads in Arabic, minutes in the Numbers choice, and the card names the Numbers choice", async () => {
    const { buildGrownUps, buildGrownUpsCard } = await import("./grownUps");
    const prefs = await import("../prefs");
    const root = buildGrownUps(() => {}) as unknown as FakeElement;
    const opts = () => root.querySelectorAll('[data-grown-up="breakMinutes"] .ui-seg__opt').map((o) => o.textContent);
    expect(opts()).toEqual(["إيقاف", "٢٠ د", "٤٠ د", "٦٠ د"]);
    // A screen reader says the minutes, never the letter د on its own.
    const spoken = root.querySelectorAll('[data-grown-up="breakMinutes"] .ui-seg__opt').map((o) => o.getAttribute("aria-label"));
    expect(spoken).toEqual([null, "٢٠ دقيقةً", "٤٠ دقيقةً", "٦٠ دقيقةً"]);
    // The Golden Age opens the privacy page at its Arabic half.
    const { openPrivacyPage } = await import("./grownUps");
    const open = vi.fn();
    openPrivacyPage(open);
    expect(open.mock.calls[0][0]).toMatch(/privacy\.html#ar$/);
    expect(root.querySelector('.v2-switch[data-grown-up="online"]')!.getAttribute("aria-label")).toBe("مباريات الأصدقاء");
    const card = buildGrownUpsCard() as unknown as FakeElement;
    expect(card.querySelector('[data-line="access"]')!.textContent).toContain("اختيار شكل الأرقام");
    prefs.setPrefs({ digits: "western" });
    const again = buildGrownUps(() => {}) as unknown as FakeElement;
    expect(again.querySelectorAll('[data-grown-up="breakMinutes"] .ui-seg__opt').map((o) => o.textContent)[1]).toBe("20 د");
    prefs.setPrefs({ digits: "arabic" });
  });
});
