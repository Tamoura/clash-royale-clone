/**
 * What's new and Welcome back (S37) in a fake DOM: once per update, never
 * for a brand-new player, never before the guided battle, one sheet when
 * both are due, no gift and no "how long", and a warm-up match.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { installFakeDom, pressKey, type FakeDocument, type FakeElement } from "./fakeDom.testkit";
import { WORDS_PER_LINE, longestSentence } from "./wordCount";

vi.mock("./cardFrame", () => ({ makeCardCanvas: () => document.createElement("canvas") }));
vi.mock("../render3d/cardportraits", () => ({ cardPortrait: () => null }));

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

const TODAY = "2026-12-24";
const PLAYED = { "cr-clone-arena-theme": "normal", "cr-clone-tutorial": "done", "cr-clone-tutored": "1" };

let doc: FakeDocument;
let store: ReturnType<typeof memStorage>;

async function boot(init: Record<string, string> = {}) {
  vi.resetModules();
  doc = installFakeDom();
  store = memStorage(init);
  vi.stubGlobal("localStorage", store);
  vi.stubGlobal("sessionStorage", memStorage());
  // Modules that listen on window at import time.
  vi.stubGlobal("addEventListener", () => {});
  vi.stubGlobal("removeEventListener", () => {});
  vi.stubGlobal("location", { search: "", hash: "", href: "http://localhost/", pathname: "/", hostname: "localhost", host: "localhost", protocol: "http:", origin: "http://localhost" });
  const wn = await import("./whatsNew");
  const slots = await import("../app/slots");
  const comeback = await import("../meta/comeback");
  const tr = (await import("./i18n")).tr;
  const startWarmUp = vi.fn();
  let busy = false;
  wn.installHomeSheet({ tr, store, today: () => TODAY, busy: () => busy, startWarmUp });
  /** One visit to Home's Battle tab: renders the slot, returns its cleanup. */
  const visit = (): (() => void) => slots.renderHomeSlots("battle-top", doc.createElement("div") as unknown as HTMLElement);
  return { wn, comeback, visit, startWarmUp, setBusy: (b: boolean) => void (busy = b) };
}

const sheet = (): FakeElement | null => doc.querySelector(".wn-backdrop");
const textOf = (el: FakeElement | null): string => {
  if (!el) return "";
  const parts: string[] = [];
  const walk = (n: FakeElement): void => {
    if (n.children.length === 0) parts.push(n.textContent ?? "");
    for (const c of n.children) walk(c);
  };
  walk(el);
  return parts.join(" ");
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("What's new", () => {
  it("shows once on this tablet for a child who played before, led by pictures", async () => {
    const { wn, visit } = await boot(PLAYED);
    visit();
    const shown = sheet();
    expect(shown).not.toBeNull();
    expect(shown!.querySelector(".wn-title")!.textContent).toBe("What's new");
    // Only the newest update shows (round 9, in both editions), led by pictures.
    expect(shown!.querySelectorAll(".wn-item").map((i) => i.dataset.pic)).toEqual(wn.newsItemsFor(wn.latestNews()!, false).map((i) => i.pic));
    expect(shown!.querySelectorAll(".wn-item").map((i) => i.dataset.pic)).toContain("spells");
    expect(shown!.querySelectorAll(".wn-item").map((i) => i.dataset.pic)).toContain("puzzles");
    expect(shown!.querySelectorAll(".wn-item").map((i) => i.dataset.pic)).toContain("banners");
    expect(shown!.querySelectorAll(".wn-item").map((i) => i.dataset.pic)).toContain("cheer");
    expect(shown!.querySelectorAll(".wn-item").map((i) => i.dataset.pic)).toContain("watch");
    for (const i of shown!.querySelectorAll(".wn-item")) expect(i.querySelector(".wn-pic")).not.toBeNull();
    (shown!.querySelector(".wn-done") as FakeElement).click();
    expect(sheet()).toBeNull();
    expect(store.data[wn.NEWS_SEEN_KEY]).toBe(wn.latestNews()!.id);
    visit();
    expect(sheet()).toBeNull();
  });

  it("round 6's sheet: new tabs, gifts and gold in rows, the smaller news as tiles", async () => {
    // Round 8 is now the newest, so round 6's sheet is built directly here
    // (a child who missed several updates sees the newest).
    const { wn } = await boot(PLAYED);
    const r6 = wn.NEWS.find((u) => u.id === "2026-12-tabs-and-gifts")!;
    const tr6 = (await import("./i18n")).tr;
    const s = wn.buildHomeSheet({ tr: tr6, startWarmUp: () => {} }, { kind: "news", news: r6 }, () => {}).root as unknown as FakeElement;
    expect(s.querySelector(".wn-title")!.textContent).toBe("What's new");
    const items = s!.querySelectorAll(".wn-item");
    expect(items.map((i) => i.dataset.pic)).toEqual(["tabs", "gift", "grow", "sparks", "camp", "party", "wardrobe"]);
    for (const i of items) expect(i.querySelector(".wn-pic")).not.toBeNull();
    // The changes a child must know get a row with a line; the smaller news
    // are small tiles (a picture and a few words) so it stays one screen.
    expect(s!.querySelector(".wn-list")!.querySelectorAll(".wn-item").map((i) => i.dataset.pic)).toEqual(["tabs", "gift", "grow"]);
    expect(s!.querySelector(".wn-more")!.querySelectorAll(".wn-item--small").map((i) => i.dataset.pic)).toEqual(["sparks", "camp", "party", "wardrobe"]);
    // Where things moved, gifts right away, one coin and no Shop.
    const text = textOf(s);
    // The new tab bar is drawn with its four names (no longer a line of text),
    // across the row under its title, Battle lit; the Sparks picture is the mint bar.
    const item = (pic: string): FakeElement => s!.querySelectorAll(".wn-item").find((i) => i.dataset.pic === pic)!;
    const tabsPic = item("tabs").querySelector(".wn-pic--tabs")!;
    expect(tabsPic.querySelectorAll(".wn-tab").map((t) => t.textContent)).toEqual(["Cards", "Battle", "Trail", "Me"]);
    expect(tabsPic.querySelectorAll(".wn-tab.is-on").map((t) => t.textContent)).toEqual(["Battle"]);
    expect(item("tabs").classList.contains("wn-item--wide")).toBe(true);
    expect(item("sparks").querySelector(".wn-pic--sparks")!.innerHTML).toContain("wn-sparkbar__fill");
    expect(text).toContain("The Crown Pass is in Trail.");
    expect(text).toContain("Just gold, no Shop");
    expect(text).toContain("You lost nothing.");
    expect(text).toContain("Gifts open right away");
    // The rest of this update: the Sparks colour, the camp's new name, Party modes, the wardrobe.
    expect(text).toContain("New Sparks colour");
    expect(text).toContain("New name: Bone Camp");
    expect(text).toContain("Party modes in Trail");
    expect(text).toContain("Tower wardrobe in Me");
    // No warm-up on a plain What's new.
    expect(s!.querySelector(".wn-warm")).toBeNull();
  });

  it("in the Golden Age: round 6's news in Arabic, without the Classic camp's new name", async () => {
    // Round 7 is now the newest in the Golden Age, so round 6's sheet is built
    // directly here (a Golden child who missed both sees round 7's).
    const { wn } = await boot({ ...PLAYED, "cr-clone-arena-theme": "arabic" });
    const r6 = wn.NEWS.find((u) => u.id === "2026-12-tabs-and-gifts")!;
    const tr = (await import("./i18n")).tr;
    const s = wn.buildHomeSheet({ tr, startWarmUp: () => {} }, { kind: "news", news: r6 }, () => {}).root as unknown as FakeElement;
    expect(s.querySelector(".wn-title")!.textContent).toBe("ما الجديد");
    expect(s.querySelectorAll(".wn-item").map((i) => i.dataset.pic)).toEqual(["tabs", "gift", "grow", "sparks", "party", "wardrobe"]);
    expect(wn.newsItemsFor(r6, true).some((i) => i.pic === "camp")).toBe(false);
    expect(wn.newsItemsFor(r6, false).some((i) => i.pic === "camp")).toBe(true);
    const text = textOf(s);
    for (const w of ["ذهب فقط، بلا متجر", "لم تخسر شيئًا.", "لون جديد للشرارات", "أنماط المرح في الرحلة", "خزانة الأبراج في قسم أنا"]) expect(text).toContain(w);
    expect(text).not.toMatch(/[A-Za-z]/);
  });

  it("round 7 in the Golden Age: the courts' colours and the Numbers choice, then two small tiles", async () => {
    const { wn, visit } = await boot({ ...PLAYED, "cr-clone-arena-theme": "arabic", "cr-clone-news-seen": "2026-12-tabs-and-gifts" });
    // A Golden child who saw round 6 now meets the newest update (round 7's
    // sheet is built directly below).
    visit();
    const shown = sheet()!;
    expect(shown.querySelectorAll(".wn-item").map((i) => i.dataset.pic)).toEqual(wn.newsItemsFor(wn.latestNews()!, true).map((i) => i.pic));
    (shown.querySelector(".wn-done") as FakeElement).click();
    expect(store.data[wn.NEWS_SEEN_KEY]).toBe(wn.latestNews()!.id);
    const r7 = wn.NEWS.find((u) => u.id === "2026-12-golden-colours-and-numbers")!;
    const trR7 = (await import("./i18n")).tr;
    const s = wn.buildHomeSheet({ tr: trR7, startWarmUp: () => {} }, { kind: "news", news: r7 }, () => {}).root as unknown as FakeElement;
    expect(s.querySelector(".wn-title")!.textContent).toBe("ما الجديد");
    expect(s.querySelector(".wn-list")!.querySelectorAll(".wn-item").map((i) => i.dataset.pic)).toEqual(["courts", "digits"]);
    expect(s.querySelector(".wn-more")!.querySelectorAll(".wn-item--small").map((i) => i.dataset.pic)).toEqual(["heads", "animals"]);
    const item = (pic: string): FakeElement => s.querySelectorAll(".wn-item").find((i) => i.dataset.pic === pic)!;
    // Three courts, each in its own colour from the arena looks, each with your team's circle.
    const courts = item("courts").querySelectorAll(".wn-court");
    expect(courts.map((c) => c.dataset.court)).toEqual(["courtyard", "oasis", "dunes"]);
    const looks = (await import("../render3d/arenaLooks")).ISLAMIC_LOOKS;
    expect(courts.map((c) => c.style.background)).toEqual(["courtyard", "oasis", "dunes"].map((id) => looks[id].islamic!.plaster));
    expect(new Set(courts.map((c) => c.style.background)).size).toBe(3);
    for (const c of courts) expect(c.querySelector(".wn-court__disc")).not.toBeNull();
    // Both choices, each in the digits it picks, whatever is picked now.
    expect(item("digits").querySelector(".wn-digits")!.children.map((c) => c.textContent)).toEqual(["١٢٣", "123"]);
    expect(item("animals").querySelector(".wn-pic--animals")!.innerHTML).toContain("code-animal");
    const text = textOf(s);
    for (const w of ["ساحات بألوان جديدة", "لكل ساحة لونها الخاص.", "الأرقام كما تحب", "اخترها من الإعدادات.", "لون فريقك على الرؤوس", "حيوانات في رموز المباريات"]) {
      expect(text).toContain(w);
    }
    expect(text).not.toMatch(/[A-Za-z]/);
    // Under 123 the picture still shows both choices, each in its own digits,
    // and the team colour follows the colour-blind pair when it is picked.
    const prefs = await import("./prefs");
    prefs.setPrefs({ digits: "western", teamPalette: "cb" });
    const tr = (await import("./i18n")).tr;
    const again = wn.buildHomeSheet({ tr, startWarmUp: () => {} }, { kind: "news", news: r7 }, () => {}).root as unknown as FakeElement;
    const chips = again.querySelectorAll(".wn-item").find((i) => i.dataset.pic === "digits")!.querySelector(".wn-digits")!.children;
    expect(chips.map((c) => c.textContent)).toEqual(["١٢٣", "123"]);
    expect(again.style["--wn-team"]).toBe("var(--team-player-cb)");
  });

  it("round 7 is the Golden Age's only: Classic never shows it, and meets round 8 next", async () => {
    const { wn, visit } = await boot({ ...PLAYED, "cr-clone-news-seen": "2026-12-tabs-and-gifts" });
    const r7 = wn.NEWS.find((u) => u.id === "2026-12-golden-colours-and-numbers")!;
    expect(wn.newsItemsFor(r7, false)).toEqual([]);
    expect(wn.newsItemsFor(r7, true).length).toBeGreaterThan(0);
    // Without round 8, Classic's newest is still round 6 (round 7 is skipped).
    const upToR7 = wn.NEWS.slice(0, wn.NEWS.indexOf(r7) + 1);
    expect(wn.latestNews(upToR7, false)!.id).toBe("2026-12-tabs-and-gifts");
    expect(wn.latestNews(upToR7, true)!.id).toBe("2026-12-golden-colours-and-numbers");
    // Round 8 was both editions' newest when it came; round 9 is now.
    const r8 = wn.NEWS.find((u) => u.id === "2026-12-friends-and-players")!;
    const upToR8 = wn.NEWS.slice(0, wn.NEWS.indexOf(r8) + 1);
    expect(wn.latestNews(upToR8, false)!.id).toBe("2026-12-friends-and-players");
    expect(wn.latestNews(upToR8, true)!.id).toBe("2026-12-friends-and-players");
    expect(wn.latestNews(wn.NEWS, false)!.id).toBe("2026-12-round-9");
    expect(wn.latestNews(wn.NEWS, true)!.id).toBe("2026-12-round-9");
    visit();
    const s = sheet()!;
    expect(s.querySelectorAll(".wn-item").map((i) => i.dataset.pic)).toEqual(wn.newsItemsFor(wn.latestNews()!, false).map((i) => i.pic));
  });

  it("round 8 in both editions: Play a friend on Home, players on one tablet, Load a save in the Grown-ups corner", async () => {
    for (const ed of ["normal", "arabic"] as const) {
      const golden = ed === "arabic";
      const { wn, visit } = await boot({ ...PLAYED, "cr-clone-arena-theme": ed, "cr-clone-news-seen": "2026-12-golden-colours-and-numbers" });
      visit();
      // Round 9 is the newest in both editions: its sheet shows that; round 8's is built directly.
      const r8 = wn.NEWS.find((u) => u.id === "2026-12-friends-and-players")!;
      const trR8 = (await import("./i18n")).tr;
      const s = wn.buildHomeSheet({ tr: trR8, startWarmUp: () => {} }, { kind: "news", news: r8 }, () => {}).root as unknown as FakeElement;
      expect(sheet()!.querySelectorAll(".wn-item").map((i) => i.dataset.pic)).toEqual(wn.newsItemsFor(wn.latestNews()!, golden).map((i) => i.pic));
      expect(s, ed).not.toBeNull();
      // One screen, led by pictures: two rows with a short line each, then a small tile.
      expect(s.querySelector(".wn-list")!.querySelectorAll(".wn-item").map((i) => i.dataset.pic), ed).toEqual(["friend", "players"]);
      expect(s.querySelector(".wn-more")!.querySelectorAll(".wn-item--small").map((i) => i.dataset.pic), ed).toEqual(["corner"]);
      const item = (pic: string): FakeElement => s.querySelectorAll(".wn-item").find((i) => i.dataset.pic === pic)!;
      // Play a friend: Home's two big buttons in their own words, wide, beside the square code.
      expect(item("friend").classList.contains("wn-item--wide"), ed).toBe(true);
      const btns = item("friend").querySelectorAll(".wn-homebtn");
      expect(btns.map((b) => b.textContent), ed).toEqual(golden ? ["قتال", "العب مع صديق"] : ["Battle", "Play a friend"]);
      expect(btns[1].classList.contains("wn-homebtn--friend")).toBe(true);
      expect(item("friend").querySelector(".wn-codebox")!.innerHTML).toContain("<svg");
      // Players: two of the players' own badges.
      expect(item("players").querySelector(".wn-pic--players")!.innerHTML.match(/class="wn-crest"/g), ed).toHaveLength(2);
      // The Grown-ups corner: Load a save's picture with the corner's lock.
      const corner = item("corner").querySelector(".wn-pic--corner")!.innerHTML;
      expect(corner, ed).toContain('class="wn-lockbadge"');
      expect(corner, ed).toContain("#3ee07a"); // Load a save's own green arrow
      const text = textOf(s);
      const words = golden
        ? ["العب مع صديق من الرئيسية", "صديقك يصوّر الرمز وينضمّ.", "لاعبون على جهاز واحد", "أضف لاعبًا من قسم «أنا».", "تحميل الحفظ: في ركن الكبار"]
        : ["Play a friend from Home", "Your friend can scan the code.", "Players on one tablet", "Add one in\u00a0Me.", "Load a save: in the Grown-ups corner"];
      for (const w of words) expect(text, ed).toContain(w);
      if (golden) expect(text).not.toMatch(/[A-Za-z]/);
      (sheet()!.querySelector(".wn-done") as FakeElement).click();
      expect(store.data[wn.NEWS_SEEN_KEY], ed).toBe("2026-12-round-9");
    }
  });

  it("round 9 in the Golden Age: a landmark in every arena, drawn, and the Trail's pictures", async () => {
    const { wn, visit } = await boot({ ...PLAYED, "cr-clone-arena-theme": "arabic", "cr-clone-news-seen": "2026-12-friends-and-players" });
    const r9 = wn.NEWS.find((u) => u.id === "2026-12-round-9")!;
    expect(wn.newsItemsFor(r9, false).map((i) => i.pic)).toEqual(expect.arrayContaining(["places", "trailpics"]));
    expect(wn.newsItemsFor(r9, true).map((i) => i.pic)).toEqual(expect.arrayContaining(["landmark", "trailpics"]));
    expect(wn.newsItemsFor(r9, false).map((i) => i.pic)).not.toContain("landmark");
    expect(wn.newsItemsFor(r9, true).map((i) => i.pic)).not.toContain("places");
    visit();
    const s = sheet()!;
    expect(s.querySelectorAll(".wn-item").map((i) => i.dataset.pic)).toEqual(expect.arrayContaining(["landmark", "trailpics"]));
    // The small tile: the Golden Age's first arena as the Trail draws it.
    const tile = s.querySelector(".wn-pic--trailpics")!.innerHTML;
    expect(tile).toContain('class="wn-arena"');
    expect(tile).not.toMatch(/<img|<text|href=/);
    // The picture: the canal between two bridges, the fountain on its island (drawn, no image file).
    const pic = s.querySelector(".wn-pic--landmark")!.innerHTML;
    expect(pic).toContain("<svg");
    expect(pic).not.toMatch(/<img|<text|href=/);
    const text = textOf(s);
    for (const w of ["لكل ساحة معلَمها", "في القناة بين الجسرين.", "صور الساحات في سلّم الكؤوس"]) expect(text).toContain(w);
    expect(text).not.toMatch(/[A-Za-z]/);
    (s.querySelector(".wn-done") as FakeElement).click();
    expect(store.data[wn.NEWS_SEEN_KEY]).toBe("2026-12-round-9");
  });

  it("round 9 in Classic: every arena a new place, three of them drawn wide, and the Trail's pictures", async () => {
    const { wn, visit } = await boot({ ...PLAYED, "cr-clone-news-seen": "2026-12-friends-and-players" });
    visit();
    const s = sheet()!;
    expect(s.querySelector(".wn-list")!.querySelectorAll(".wn-item").map((i) => i.dataset.pic)).toEqual(expect.arrayContaining(["places"]));
    expect(s.querySelector(".wn-more")!.querySelectorAll(".wn-item--small").map((i) => i.dataset.pic)).toEqual(expect.arrayContaining(["trailpics"]));
    const places = s.querySelectorAll(".wn-item").find((i) => i.dataset.pic === "places")!;
    expect(places.classList.contains("wn-item--wide")).toBe(true);
    expect(places.querySelector(".wn-pic--places")!.innerHTML.match(/class="wn-arena"/g)).toHaveLength(3);
    const text = textOf(s);
    for (const w of ["Every arena is a new place", "Look for its landmark in the river.", "Arena pictures on the Trophy Trail"]) expect(text).toContain(w);
    (s.querySelector(".wn-done") as FakeElement).click();
    expect(store.data[wn.NEWS_SEEN_KEY]).toBe("2026-12-round-9");
  });

  it("round 8's little Battle button keeps its dark ink on gold, not the row's pale line colour", async () => {
    // @ts-expect-error -- "node:fs" has no type declarations here; Vitest runs in Node.
    const { readFileSync } = await import("node:fs");
    const css = (readFileSync(new URL("./styles/whatsnew.css", import.meta.url), "utf8") as string).replace(/\/\*[\s\S]*?\*\//g, "");
    // The words sit in a span inside the row's text, where `.wn-item__text span` paints lines pale.
    expect(css).toMatch(/\.wn-item__text span \{[^}]*color: var\(--on-surface-dim/);
    // A rule that outranks it hands each button's own colour to its words.
    const rule = /\.wn-pic \.wn-homebtn span \{([^}]*)\}/.exec(css);
    expect(rule?.[1]).toMatch(/color: inherit/);
    expect(css).toMatch(/\.wn-homebtn--battle \{[^}]*color: #2e1a00/);
  });

  it("round 8 leaves out Play a friend while a grown-up has friend games off", async () => {
    const { wn, visit } = await boot({ ...PLAYED, "cr-clone-grown-ups": JSON.stringify({ v: 1, online: false, emoteMute: false, breakMinutes: 40 }) });
    const r8 = wn.NEWS.find((u) => u.id === "2026-12-friends-and-players")!;
    expect(wn.newsItemsFor(r8, false, false).map((i) => i.pic)).toEqual(["players", "corner"]);
    expect(wn.newsItemsFor(r8, true, true).map((i) => i.pic)).toEqual(["friend", "players", "corner"]);
    // Round 8's own sheet (round 9 is the newest now), with friend games off.
    const trNow = (await import("./i18n")).tr;
    const s = wn.buildHomeSheet({ tr: trNow, startWarmUp: () => {} }, { kind: "news", news: { ...r8, items: wn.newsItemsFor(r8, false, false) } }, () => {}).root as unknown as FakeElement;
    expect(s.querySelectorAll(".wn-item").map((i) => i.dataset.pic)).toEqual(["players", "corner"]);
    expect(textOf(s)).not.toContain("Play a friend");
    // The newest sheet (round 9) shows as usual.
    visit();
    expect(sheet()!.querySelectorAll(".wn-item").map((i) => i.dataset.pic)).toEqual(wn.newsItemsFor(wn.latestNews()!, false).map((i) => i.pic));
  });

  it("round 9 in both editions: new spell pictures, shown with two of the cards' own pictures", async () => {
    for (const ed of ["normal", "arabic"] as const) {
      const golden = ed === "arabic";
      const { wn, visit } = await boot({ ...PLAYED, "cr-clone-arena-theme": ed, "cr-clone-news-seen": "2026-12-friends-and-players" });
      visit();
      const s = sheet()!;
      expect(s, ed).not.toBeNull();
      const item = s.querySelectorAll(".wn-item").find((i) => i.dataset.pic === "spells")!;
      expect(item, ed).toBeTruthy();
      // Two card pictures: Classic shows the Fireball and the war horn, the Golden Age the war drums and the flask.
      expect(item.querySelector(".wn-pic--spells")!.children.length, ed).toBe(2);
      const text = textOf(s);
      for (const w of golden ? ["صور جديدة للحيل", "كل حيلة تُظهر ما تفعله."] : ["New spell pictures", "Each spell shows what it does."]) expect(text, ed).toContain(w);
      if (golden) expect(text).not.toMatch(/[A-Za-z]/);
      (s.querySelector(".wn-done") as FakeElement).click();
      expect(store.data[wn.NEWS_SEEN_KEY], ed).toBe("2026-12-round-9");
    }
  });

  it("round 9 in both editions: attack puzzles in Challenges, with a tower and the puzzle piece", async () => {
    for (const ed of ["normal", "arabic"] as const) {
      const golden = ed === "arabic";
      const { wn, visit } = await boot({ ...PLAYED, "cr-clone-arena-theme": ed, "cr-clone-news-seen": "2026-12-friends-and-players" });
      visit();
      const s = sheet()!;
      expect(s, ed).not.toBeNull();
      const item = s.querySelectorAll(".wn-item").find((i) => i.dataset.pic === "puzzles")!;
      expect(item, ed).toBeTruthy();
      const pic = item.querySelector(".wn-pic--puzzles")!.innerHTML;
      expect(pic, ed).toContain('class="wn-big"');
      expect(pic, ed).toContain('class="wn-lockbadge"');
      const text = textOf(s);
      for (const w of golden ? ["ألغاز الهجوم", "أسقط الأبراج في التحديات."] : ["Attack puzzles", "Knock down towers in Challenges."]) expect(text, ed).toContain(w);
      if (golden) expect(text).not.toMatch(/[A-Za-z]/);
      (s.querySelector(".wn-done") as FakeElement).click();
      expect(store.data[wn.NEWS_SEEN_KEY], ed).toBe("2026-12-round-9");
    }
  });

  it("round 9 in both editions: Four Banners in Trail, with four little banners", async () => {
    for (const ed of ["normal", "arabic"] as const) {
      const golden = ed === "arabic";
      const { wn, visit } = await boot({ ...PLAYED, "cr-clone-arena-theme": ed, "cr-clone-news-seen": "2026-12-friends-and-players" });
      visit();
      const s = sheet()!;
      expect(s, ed).not.toBeNull();
      const item = s.querySelectorAll(".wn-item").find((i) => i.dataset.pic === "banners")!;
      expect(item, ed).toBeTruthy();
      const pic = item.querySelector(".wn-pic--banners")!.innerHTML;
      expect(pic, ed).toContain('class="wn-big"');
      expect(pic, ed).toContain("fb-tile-art");
      const text = textOf(s);
      for (const w of golden
        ? ["أربع رايات في الرحلة", "أربع تشكيلات بلا بطاقة مكررة.", "اغرس الرايات!"]
        : ["Four Banners in Trail", "Four decks, no card twice.", "Plant banners!"])
        expect(text, ed).toContain(w);
      if (golden) expect(text).not.toMatch(/[A-Za-z]/);
      (s.querySelector(".wn-done") as FakeElement).click();
      expect(store.data[wn.NEWS_SEEN_KEY], ed).toBe("2026-12-round-9");
    }
  });

  it("round 9 in both editions: your King celebrates with you, and a tap skips to the rewards", async () => {
    for (const ed of ["normal", "arabic"] as const) {
      const golden = ed === "arabic";
      const { wn, visit } = await boot({ ...PLAYED, "cr-clone-arena-theme": ed, "cr-clone-news-seen": "2026-12-friends-and-players" });
      visit();
      const s = sheet()!;
      expect(s, ed).not.toBeNull();
      const item = s.querySelectorAll(".wn-item").find((i) => i.dataset.pic === "cheer")!;
      expect(item, ed).toBeTruthy();
      // The picture: a gold crown and the cheer emote's banner (drawn, no emoji, no writing).
      const pic = item.querySelector(".wn-pic--cheer")!;
      expect(pic.innerHTML, ed).toContain('class="wn-big"');
      expect(pic.innerHTML, ed).toContain('class="emote-art"');
      const text = textOf(s);
      for (const w of golden ? ["ملكك يحتفل معك", "اضغط في أي مكان لترى مكافآتك."] : ["Your King celebrates with you", "Tap anywhere to see your rewards."]) expect(text, ed).toContain(w);
      if (golden) expect(text).not.toMatch(/[A-Za-z]/);
      (s.querySelector(".wn-done") as FakeElement).click();
      expect(store.data[wn.NEWS_SEEN_KEY], ed).toBe("2026-12-round-9");
    }
  });

  it("round 9 in both editions: Watch again and Family turns, two small tiles with their pictures", async () => {
    for (const ed of ["normal", "arabic"] as const) {
      const golden = ed === "arabic";
      const { wn, visit } = await boot({ ...PLAYED, "cr-clone-arena-theme": ed, "cr-clone-news-seen": "2026-12-friends-and-players" });
      visit();
      const s = sheet()!;
      expect(s, ed).not.toBeNull();
      for (const pic of ["watch", "family"]) {
        const item = s.querySelectorAll(".wn-item").find((i) => i.dataset.pic === pic)!;
        expect(item, `${ed} ${pic}`).toBeTruthy();
        expect(item.querySelector(`.wn-pic--${pic}`)!.innerHTML, ed).toContain('class="wn-lockbadge"');
      }
      const text = textOf(s);
      for (const w of golden ? ["شاهد معاركك مجددًا", "أدوار العائلة في الرحلة"] : ["Watch your battles again", "Family turns in Trail"]) expect(text, ed).toContain(w);
      if (golden) expect(text).not.toMatch(/[A-Za-z]/);
      (s.querySelector(".wn-done") as FakeElement).click();
      expect(store.data[wn.NEWS_SEEN_KEY], ed).toBe("2026-12-round-9");
    }
  });

  it("round 9 in both editions: the Adventure, with the edition's own first Gatekeeper", async () => {
    for (const ed of ["normal", "arabic"] as const) {
      const golden = ed === "arabic";
      const { visit } = await boot({ ...PLAYED, "cr-clone-arena-theme": ed, "cr-clone-news-seen": "2026-12-friends-and-players" });
      visit();
      const s = sheet()!;
      const item = s.querySelectorAll(".wn-item").find((i) => i.dataset.pic === "adventure")!;
      expect(item, ed).toBeTruthy();
      const pic = item.querySelector(".wn-pic--adventure")!.innerHTML;
      expect(pic, ed).toContain("adv-portrait-art");
      expect(pic, ed).toContain('class="wn-lockbadge"');
      const { gatekeeperPortrait } = await import("./adventureArt");
      expect(pic, ed).toContain(gatekeeperPortrait("gk1", golden).slice(0, 300));
      const text = textOf(s);
      for (const w of golden ? ["المغامرة", "ثلاثون معركة وستة حراس في «الرحلة»."] : ["Adventure", "Thirty battles and six Gatekeepers in Trail."]) expect(text, ed).toContain(w);
      if (golden) expect(text).not.toMatch(/[A-Za-z]/);
    }
  });

  it("a newer update seen in one edition counts as seen in the other, so an older one never comes back", () => {
    const news = [
      { id: "a", items: [{ pic: "gift", title: ["A", "أ"] }] },
      { id: "b", items: [{ pic: "courts", title: ["B", "ب"], edition: "golden" }] },
    ] as const;
    const at = (seen: string | null) => ({ getItem: () => seen, setItem: () => {} }) as unknown as Storage;
    return import("./whatsNew").then((wn) => {
      const all = news as unknown as typeof wn.NEWS;
      // Golden child who saw "b": Classic's newest ("a") is older, so nothing.
      expect(wn.newsDue(at("b"), all, false)).toBeNull();
      // Classic child who saw "a": the Golden Age still has "b" to show.
      expect(wn.newsDue(at("a"), all, true)!.id).toBe("b");
      expect(wn.newsDue(at("a"), all, false)).toBeNull();
      // Nothing seen, or an id this build does not know: each edition's newest.
      expect(wn.newsDue(at(null), all, false)!.id).toBe("a");
      expect(wn.newsDue(at("older"), all, true)!.id).toBe("b");
    });
  });

  it("a brand-new player never sees it: nothing they know has changed", async () => {
    const { wn, visit } = await boot({ "cr-clone-arena-theme": "normal" });
    wn.settleNewsAtBoot(store, false);
    // The newest update of all, so neither edition has one waiting for them.
    expect(store.data[wn.NEWS_SEEN_KEY]).toBe(wn.NEWS[wn.NEWS.length - 1].id);
    expect(wn.newsDue(store, wn.NEWS, false)).toBeNull();
    expect(wn.newsDue(store, wn.NEWS, true)).toBeNull();
    store.data["cr-clone-tutorial"] = "done"; // the guided battle, then Home
    visit();
    expect(sheet()).toBeNull();
  });

  it("a child who played before keeps it waiting at boot", async () => {
    const { wn } = await boot(PLAYED);
    wn.settleNewsAtBoot(store, true);
    expect(store.data[wn.NEWS_SEEN_KEY]).toBeUndefined();
  });

  it("never shows before the guided battle is done (the tutorial and the edition gate come first)", async () => {
    const { visit } = await boot({ "cr-clone-arena-theme": "normal" });
    visit();
    expect(sheet()).toBeNull();
  });

  it("Escape, the close button or a tap outside close it, and it counts as seen", async () => {
    for (const how of ["escape", "x", "outside"] as const) {
      const { wn, visit } = await boot(PLAYED);
      visit();
      const s = sheet()!;
      if (how === "escape") pressKey(doc, "Escape");
      else if (how === "x") (s.querySelector(".wn-x") as FakeElement).click();
      else s.click();
      expect(sheet(), how).toBeNull();
      expect(store.data[wn.NEWS_SEEN_KEY], how).toBe(wn.latestNews()!.id);
    }
  });

  it("leaving Home under it takes it down unseen, and it comes back next time", async () => {
    const { wn, visit } = await boot(PLAYED);
    const cleanup = visit();
    expect(sheet()).not.toBeNull();
    cleanup();
    await Promise.resolve();
    expect(sheet()).toBeNull();
    expect(store.data[wn.NEWS_SEEN_KEY]).toBeUndefined();
    visit();
    expect(sheet()).not.toBeNull();
  });

  it("the boot's messages wait under it and show once it closes, in both editions", async () => {
    for (const ed of ["normal", "arabic"]) {
      const { visit } = await boot({ ...PLAYED, "cr-clone-arena-theme": ed });
      const { toast, toastsWaiting } = await import("./components");
      visit();
      const s = sheet()!;
      expect(s, ed).not.toBeNull();
      // "Ready to play offline!" and the new season arrive while the sheet is up.
      const offline = toast(ed === "arabic" ? "اللعبة جاهزة للعب بلا إنترنت!" : "Ready to play offline!", "success", 4000);
      const season = toast(ed === "arabic" ? "بدأ موسم ديسمبر ٢٠٢٦!" : "December 2026 season starts!", "success", 6000);
      expect(doc.querySelectorAll(".ui-toast"), ed).toHaveLength(0);
      expect(offline.isConnected).toBe(false);
      expect(toastsWaiting()).toBe(2);
      // Time passes under the sheet: they are still to come, not used up.
      vi.advanceTimersByTime(10_000);
      expect(toastsWaiting()).toBe(2);
      (s.querySelector(".wn-done") as FakeElement).click();
      expect(sheet()).toBeNull();
      expect(doc.querySelectorAll(".ui-toast").map((t) => t.textContent), ed).toEqual([offline.textContent, season.textContent]);
      expect(toastsWaiting()).toBe(0);
      // Each stays its whole time from when it shows.
      vi.advanceTimersByTime(3999);
      expect(offline.classList.contains("is-leaving")).toBe(false);
      vi.advanceTimersByTime(2400);
      expect(offline.isConnected).toBe(false);
      expect(season.isConnected).toBe(true);
      vi.advanceTimersByTime(1000);
      expect(season.isConnected).toBe(false);
      // With no sheet up, a message shows at once.
      expect(toast("Saved").isConnected).toBe(true);
    }
  });

  it("taken down unseen (Home left under it), the waiting messages show then", async () => {
    const { visit } = await boot(PLAYED);
    const { toast, toastsWaiting } = await import("./components");
    const cleanup = visit();
    const note = toast("Save loaded! Welcome back.", "success", 4000);
    expect(note.isConnected).toBe(false);
    cleanup();
    await Promise.resolve();
    expect(sheet()).toBeNull();
    expect(note.isConnected).toBe(true);
    expect(toastsWaiting()).toBe(0);
  });

  it("waits while the first-gift pointer or another sheet has the child", async () => {
    const { visit, setBusy } = await boot(PLAYED);
    setBusy(true);
    visit();
    expect(sheet()).toBeNull();
    setBusy(false);
    const other = doc.createElement("div");
    other.className = "nc-backdrop";
    doc.body.appendChild(other);
    visit();
    expect(sheet()).toBeNull();
    other.remove();
    visit();
    expect(sheet()).not.toBeNull();
  });
});

describe("one sheet at a time", () => {
  it("the New cards sheet waits for it (registered after it, as in main.ts), then comes on a later visit", async () => {
    const { wn, visit } = await boot(PLAYED);
    const nc = await import("./newCards");
    const tr = (await import("./i18n")).tr;
    nc.installNewCards({
      tr,
      store,
      owned: () => new Set(),
      trophies: () => 0,
      guiding: () => wn.homeSheetOpen(),
      startTrial: () => {},
      portrait: () => doc.createElement("canvas") as unknown as HTMLElement,
    });
    visit();
    expect(doc.querySelectorAll(".wn-backdrop")).toHaveLength(1);
    expect(doc.querySelector(".nc-backdrop")).toBeNull();
    (sheet()!.querySelector(".wn-done") as FakeElement).click();
    visit();
    expect(sheet()).toBeNull();
    expect(doc.querySelector(".nc-backdrop")).not.toBeNull();
  });

  it("main.ts registers it before the New cards sheet, which waits for it", async () => {
    // @ts-expect-error -- "node:fs" has no type declarations here; Vitest runs in Node.
    const { readFileSync } = await import("node:fs");
    const main = readFileSync(new URL("../main.ts", import.meta.url), "utf8") as string;
    expect(main.indexOf("registerHomeSheet(ctx);")).toBeGreaterThan(0);
    expect(main.indexOf("registerHomeSheet(ctx);")).toBeLessThan(main.indexOf("registerNewCards(ctx);"));
    const nc = readFileSync(new URL("./newCards.ts", import.meta.url), "utf8") as string;
    expect(nc).toMatch(/guiding: \(\) => [^\n]*homeSheetOpen\(\)/);
  });
});

describe("Welcome back", () => {
  async function away(days: number, names: [string, string][] | null = null) {
    const ctx = await boot(PLAYED);
    store.data[ctx.wn.NEWS_SEEN_KEY] = ctx.wn.latestNews()!.id;
    const d = new Date(Date.UTC(2026, 11, 24 - days));
    const day = d.toISOString().slice(0, 10);
    const now = ctx.wn.cardNamesNow(false);
    ctx.comeback.writeLastPlayed(store, ctx.comeback.lastPlayedNow(day, names ?? now, "normal"));
    return ctx;
  }

  it("a quiet visit just remembers the day on this tablet", async () => {
    const { comeback, visit } = await away(3);
    visit();
    expect(sheet()).toBeNull();
    expect(comeback.readLastPlayed(store)!.day).toBe(TODAY);
  });

  it("after 20 days: nothing; after 21: a welcome with a warm-up match", async () => {
    let w = await away(20);
    w.visit();
    expect(sheet()).toBeNull();
    w = await away(21);
    w.visit();
    const s = sheet()!;
    expect(s.querySelector(".wn-title")!.textContent).toBe("Welcome back!");
    expect(s.querySelector(".wn-warm")).not.toBeNull();
    expect(textOf(s)).toContain("No trophies.");
  });

  it("shows the cards and names that are new since then", async () => {
    const ctx = await boot(PLAYED);
    const now = ctx.wn.cardNamesNow(false);
    const before = now.filter(([id]) => id !== "digger").map(([id, n]) => [id, id === "knight" ? "Old Knight" : n] as [string, string]);
    store.data[ctx.wn.NEWS_SEEN_KEY] = ctx.wn.latestNews()!.id;
    ctx.comeback.writeLastPlayed(store, ctx.comeback.lastPlayedNow("2026-10-01", before, "normal"));
    ctx.visit();
    const s = sheet()!;
    expect(s.querySelectorAll(".wn-cardpic").map((c) => c.dataset.card)).toEqual(["digger"]);
    const renamed = s.querySelectorAll(".wn-name");
    expect(renamed.map((c) => c.dataset.card)).toEqual(["knight"]);
    expect(textOf(renamed[0])).toContain("Was: Old Knight");
  });

  it("never says how long the child was away, never says 'missed', and gives no gift", async () => {
    const { visit } = await away(400);
    visit();
    const text = textOf(sheet());
    expect(text).not.toMatch(/\d|[٠-٩]/);
    expect(text).not.toMatch(/\b(days?|weeks?|months?|years?|ago|missed|while|long)\b/i);
    expect(text).not.toMatch(/\b(gift|gold|reward|claim|collect|free)\b/i);
    expect(sheet()!.querySelector(".v2-claim, .rw-gift")).toBeNull();
  });

  it("the warm-up closes it, counts it as seen and starts the match", async () => {
    const { comeback, visit, startWarmUp } = await away(30);
    visit();
    (sheet()!.querySelector(".wn-warm") as FakeElement).click();
    expect(sheet()).toBeNull();
    expect(startWarmUp).toHaveBeenCalledTimes(1);
    expect(comeback.readLastPlayed(store)!.day).toBe(TODAY);
    visit();
    expect(sheet()).toBeNull();
  });

  it("when both are due: Welcome back first, What's new on a later visit, never straight after it", async () => {
    const ctx = await away(30);
    delete store.data[ctx.wn.NEWS_SEEN_KEY];
    const hooks = await import("../app/hooks");
    ctx.visit();
    expect(doc.querySelectorAll(".wn-backdrop")).toHaveLength(1);
    expect(sheet()!.querySelector(".wn-title")!.textContent).toBe("Welcome back!");
    expect(sheet()!.querySelectorAll(".wn-item")).toHaveLength(0);
    (sheet()!.querySelector(".wn-done") as FakeElement).click();
    expect(ctx.comeback.readLastPlayed(store)!.day).toBe(TODAY);
    // A redraw of the same visit to Home (a quest collected): nothing more.
    ctx.visit();
    expect(sheet()).toBeNull();
    // Off to a battle and back: now What's new.
    hooks.emit("screen", { id: "battle", sceneMode: "battle" });
    hooks.emit("screen", { id: "home", sceneMode: "diorama" });
    ctx.visit();
    expect(sheet()!.querySelector(".wn-title")!.textContent).toBe("What's new");
    (sheet()!.querySelector(".wn-done") as FakeElement).click();
    expect(store.data[ctx.wn.NEWS_SEEN_KEY]).toBe(ctx.wn.latestNews()!.id);
  });
});

describe("the sheets' words", () => {
  it("say eight words or fewer a sentence, in both languages", async () => {
    const { wn } = await boot(PLAYED);
    const lines = [
      ...wn.NEWS.flatMap((u) => u.items.flatMap((i) => [...i.title, ...(i.line ?? [])])),
      ...Object.values(wn.SHEET_WORDS).flat(),
    ];
    for (const l of lines) expect(longestSentence(l), l).toBeLessThanOrEqual(WORDS_PER_LINE);
  });

  it("never name chests or gems (they are gone), in either edition", async () => {
    const { wn } = await boot(PLAYED);
    const all = [...wn.NEWS.flatMap((u) => u.items.flatMap((i) => [...i.title, ...(i.line ?? [])])), ...Object.values(wn.SHEET_WORDS).flat()];
    for (const l of all) expect(l).not.toMatch(/\b(chests?|gems?)\b|صندوق|صناديق|جوهر|جواهر/i);
  });

  it("every update has its own id", async () => {
    const { wn } = await boot(PLAYED);
    const ids = wn.NEWS.map((u) => u.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(wn.latestNews()!.items.length).toBeGreaterThan(0);
  });
});
