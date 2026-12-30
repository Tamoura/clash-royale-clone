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
// Whether the modelled characters (the pack) are in: yes, unless a test says not yet.
const cast = vi.hoisted(() => ({ loaded: true }));
vi.mock("../render3d/cast/index", async (orig) => ({ ...(await orig<typeof import("../render3d/cast/index")>()), castLoaded: () => cast.loaded }));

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

/**
 * An older update's sheet, put on the page as Home puts one (a newer update
 * is the one Home shows now). Closing it takes it down, as on Home.
 */
async function showUpdate(wn: typeof import("./whatsNew"), id: string): Promise<FakeElement> {
  const tr = (await import("./i18n")).tr;
  const news = wn.NEWS.find((u) => u.id === id)!;
  const h = wn.buildHomeSheet({ tr, startWarmUp: () => {} }, { kind: "news", news }, () => {});
  doc.body.appendChild(h.root as unknown as FakeElement);
  return h.root as unknown as FakeElement;
}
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
    // Only the newest update shows (round 14, in both editions), led by pictures.
    expect(shown!.querySelectorAll(".wn-item").map((i) => i.dataset.pic)).toEqual(wn.newsItemsFor(wn.latestNews()!, false).map((i) => i.pic));
    expect(shown!.querySelectorAll(".wn-item").map((i) => i.dataset.pic)).toContain("hello");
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
    // Round 8 was both editions' newest when it came, then round 9; round 10 is now.
    const r8 = wn.NEWS.find((u) => u.id === "2026-12-friends-and-players")!;
    const upToR8 = wn.NEWS.slice(0, wn.NEWS.indexOf(r8) + 1);
    expect(wn.latestNews(upToR8, false)!.id).toBe("2026-12-friends-and-players");
    expect(wn.latestNews(upToR8, true)!.id).toBe("2026-12-friends-and-players");
    const r9 = wn.NEWS.find((u) => u.id === "2026-12-round-9")!;
    const upToR9 = wn.NEWS.slice(0, wn.NEWS.indexOf(r9) + 1);
    expect(wn.latestNews(upToR9, false)!.id).toBe("2026-12-round-9");
    expect(wn.latestNews(upToR9, true)!.id).toBe("2026-12-round-9");
    const r10 = wn.NEWS.find((u) => u.id === "2026-12-round-10")!;
    const upToR10 = wn.NEWS.slice(0, wn.NEWS.indexOf(r10) + 1);
    expect(wn.latestNews(upToR10, false)!.id).toBe("2026-12-round-10");
    expect(wn.latestNews(upToR10, true)!.id).toBe("2026-12-round-10");
    const r11 = wn.NEWS.find((u) => u.id === "2026-12-round-11")!;
    const upToR11 = wn.NEWS.slice(0, wn.NEWS.indexOf(r11) + 1);
    expect(wn.latestNews(upToR11, false)!.id).toBe("2026-12-round-11");
    expect(wn.latestNews(upToR11, true)!.id).toBe("2026-12-round-11");
    const r12 = wn.NEWS.find((u) => u.id === "2026-12-round-12")!;
    const upToR12 = wn.NEWS.slice(0, wn.NEWS.indexOf(r12) + 1);
    expect(wn.latestNews(upToR12, false)!.id).toBe("2026-12-round-12");
    expect(wn.latestNews(upToR12, true)!.id).toBe("2026-12-round-12");
    const r13 = wn.NEWS.find((u) => u.id === "2026-12-round-13")!;
    const upToR13 = wn.NEWS.slice(0, wn.NEWS.indexOf(r13) + 1);
    expect(wn.latestNews(upToR13, false)!.id).toBe("2026-12-round-13");
    expect(wn.latestNews(upToR13, true)!.id).toBe("2026-12-round-13");
    expect(wn.latestNews(wn.NEWS, false)!.id).toBe("2026-12-round-14");
    expect(wn.latestNews(wn.NEWS, true)!.id).toBe("2026-12-round-14");
    visit();
    const s = sheet()!;
    expect(s.querySelectorAll(".wn-item").map((i) => i.dataset.pic)).toEqual(wn.newsItemsFor(wn.latestNews()!, false).map((i) => i.pic));
  });

  it("round 8 in both editions: Play a friend on Home, players on one tablet, Load a save in the Grown-ups corner", async () => {
    for (const ed of ["normal", "arabic"] as const) {
      const golden = ed === "arabic";
      const { wn, visit } = await boot({ ...PLAYED, "cr-clone-arena-theme": ed, "cr-clone-news-seen": "2026-12-golden-colours-and-numbers" });
      visit();
      // Round 12 is the newest in both editions: its sheet shows that; round 8's is built directly.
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
      expect(store.data[wn.NEWS_SEEN_KEY], ed).toBe(wn.latestNews()!.id);
    }
  });

  it("round 9: one sheet in each edition, three rows with a line, then small tiles, two to a row", async () => {
    for (const ed of ["normal", "arabic"] as const) {
      const golden = ed === "arabic";
      const { wn } = await boot({ ...PLAYED, "cr-clone-arena-theme": ed, "cr-clone-news-seen": "2026-12-friends-and-players" });
      // Round 10 is newer, so round 9's sheet is built directly here.
      const r9 = wn.NEWS.find((u) => u.id === "2026-12-round-9")!;
      const trR9 = (await import("./i18n")).tr;
      const s = wn.buildHomeSheet({ tr: trR9, startWarmUp: () => {} }, { kind: "news", news: r9 }, () => {}).root as unknown as FakeElement;
      expect(s, ed).not.toBeNull();
      // Everything children will notice this round, once: the new things to
      // play or watch for in rows, the rest as tiles.
      expect(s.querySelector(".wn-list")!.querySelectorAll(".wn-item").map((i) => i.dataset.pic), ed).toEqual(["adventure", "banners", "cheer"]);
      expect(s.querySelector(".wn-more")!.querySelectorAll(".wn-item--small").map((i) => i.dataset.pic), ed).toEqual([
        golden ? "landmark" : "places",
        "spells",
        "puzzles",
        "trailpics",
        "watch",
        "family",
      ]);
      // Six tiles: three full rows of two, nothing left alone on a row.
      expect(s.querySelectorAll(".wn-more > .wn-item--small").length % 2, ed).toBe(0);
      for (const i of s.querySelectorAll(".wn-item")) expect(i.querySelector(".wn-pic"), `${ed} ${i.dataset.pic}`).not.toBeNull();
      const text = textOf(s);
      const words = golden
        ? ["المغامرة", "ثلاثون معركة وستة حراس في «الرحلة».", "أربع رايات في الرحلة", "أربع تشكيلات بلا بطاقة مكررة.", "اغرس الرايات!", "ملكك يحتفل معك", "اضغط في أي مكان لترى مكافآتك.", "لكل ساحة معلَمها", "صور جديدة للحيل", "ألغاز الهجوم في التحديات", "صور الساحات في سلّم الكؤوس", "شاهد معاركك مجددًا", "أدوار العائلة في الرحلة"]
        : ["Adventure", "Thirty battles and six Gatekeepers in Trail.", "Four Banners in Trail", "Four decks, no card twice.", "Plant banners!", "Your King celebrates with you", "Tap anywhere to see your rewards.", "Every arena is a new place", "New spell pictures", "Attack puzzles in Challenges", "Arena pictures on the Trophy Trail", "Watch your battles again", "Family turns in Trail"];
      for (const w of words) expect(text, ed).toContain(w);
      if (golden) expect(text).not.toMatch(/[A-Za-z]/);
      // Each edition's own: the landmark tile is the Golden Age's, the new places Classic's.
      expect(text, ed).not.toContain(golden ? "كل ساحة مكان جديد" : "Each arena has its own landmark");
    }
  });

  it("round 9's pictures: each drawn in the game's own art, no image file and no writing", async () => {
    for (const ed of ["normal", "arabic"] as const) {
      const golden = ed === "arabic";
      const { wn } = await boot({ ...PLAYED, "cr-clone-arena-theme": ed, "cr-clone-news-seen": "2026-12-friends-and-players" });
      const r9 = wn.NEWS.find((u) => u.id === "2026-12-round-9")!;
      const trR9 = (await import("./i18n")).tr;
      const s = wn.buildHomeSheet({ tr: trR9, startWarmUp: () => {} }, { kind: "news", news: r9 }, () => {}).root as unknown as FakeElement;
      const pic = (name: string): FakeElement => s.querySelector(`.wn-pic--${name}`)!;
      // The first Gatekeeper, this edition's own, with the trail's flag.
      const { gatekeeperPortrait } = await import("./adventureArt");
      expect(pic("adventure").innerHTML, ed).toContain("adv-portrait-art");
      expect(pic("adventure").innerHTML, ed).toContain(gatekeeperPortrait("gk1", golden).slice(0, 300));
      // Four little banners on a hill; a gold crown with the cheer emote.
      expect(pic("banners").innerHTML, ed).toContain("fb-tile-art");
      expect(pic("cheer").innerHTML, ed).toContain('class="emote-art"');
      // Two of the new spell pictures, as their cards show them.
      expect(pic("spells").children.length, ed).toBe(2);
      // A tower with the puzzle piece; the Trail's TV; two badges and a crown.
      for (const n of ["puzzles", "watch", "family"]) expect(pic(n).innerHTML, `${ed} ${n}`).toContain('class="wn-lockbadge"');
      // Arena pictures as the Trail draws them; the Golden Age's canal and fountain.
      expect(pic("trailpics").innerHTML, ed).toContain('class="wn-arena"');
      if (golden) expect(pic("landmark").innerHTML).toContain("<svg");
      else expect(pic("places").innerHTML).toContain('class="wn-arena"');
      for (const n of ["trailpics", golden ? "landmark" : "places"]) expect(pic(n).innerHTML, `${ed} ${n}`).not.toMatch(/<img|<text|href=/);
    }
  });

  it("round 10, one sheet for the round: the Golden Age's new names in a row; the Sparks picture, hearts and swirls, and each edition's own look as tiles", async () => {
    for (const ed of ["normal", "arabic"] as const) {
      const golden = ed === "arabic";
      const { wn } = await boot({ ...PLAYED, "cr-clone-arena-theme": ed, "cr-clone-news-seen": "2026-12-round-9" });
      // Round 11 is newer, so round 10's sheet is shown directly here.
      const s = await showUpdate(wn, "2026-12-round-10");
      expect(s, ed).not.toBeNull();
      expect(s.querySelectorAll(".wn-list .wn-item").map((i) => i.dataset.pic), ed).toEqual(golden ? ["names"] : []);
      expect(s.querySelectorAll(".wn-more .wn-item--small").map((i) => i.dataset.pic), ed).toEqual(golden ? ["sparks", "effects", "bowlook"] : ["sparks", "effects", "keepers"]);
      const text = textOf(s);
      if (golden) {
        for (const w of ["أسماء جديدة", "حامل البندقية، فارس الرعد، بساتين الرمّان.", "صورة جديدة للشرارات", "قلوب الشفاء ودوّامات الدُّوار", "صاحبة القوس بحلّة جديدة"]) expect(text).toContain(w);
        expect(text).not.toMatch(/[A-Za-z]/);
        // The two renamed cards' own pictures; the bow lady's own card picture.
        expect(s.querySelector(".wn-pic--names")!.children.length).toBe(2);
        expect(s.querySelector(".wn-pic--bowlook")!.children.length).toBe(1);
        // Never the old names.
        expect(text).not.toMatch(/إنكشاري|المماليك|الغوطة/);
      } else {
        for (const w of ["A new Sparks picture", "Healing hearts, dizzy swirls", "Gatekeepers have new jobs"]) expect(text).toContain(w);
        // Round 10 review: "in the new places" did not tell a child what changed.
        expect(text).not.toContain("new places");
        // Hazel's portrait as the Trail draws her now.
        expect(s.querySelector(".wn-pic--keepers")!.innerHTML).toContain("<svg");
      }
      // Read-aloud and the Helper stay off until a grown-up turns them on: no line tells a child about them.
      expect(text).not.toMatch(/read|helper|slower|القراءة|المساعد|أبطأ/i);
      // The Sparks picture is the new icon: a flame of mint light, no four-ray spark.
      expect(s.querySelector(".wn-pic--sparks")!.innerHTML).toContain("wn-sparkdrop");
      // A heart and a swirl, drawn (no image, no writing).
      const fx = s.querySelector(".wn-pic--effects")!.innerHTML;
      expect(fx.match(/<svg/g)?.length).toBe(2);
      expect(fx).not.toMatch(/<img|<text|href=/);
      (s.querySelector(".wn-done") as FakeElement).click();
      expect(sheet()).toBeNull();
    }
  });

  // Round 10 review: the sheet was drawn before the modelled characters were
  // in, so the bow lady's "new look" tile showed her old look (and the new
  // names their simpler figures), and kept it.
  it("round 10's character pictures wait for the modelled characters, and are drawn again the moment they land", async () => {
    cast.loaded = false;
    try {
      const { wn } = await boot({ ...PLAYED, "cr-clone-arena-theme": "arabic", "cr-clone-news-seen": "2026-12-round-9" });
      const hooks = await import("../app/hooks");
      const s = await showUpdate(wn, "2026-12-round-10");
      const bow = s.querySelector(".wn-pic--bowlook") as FakeElement;
      const names = s.querySelector(".wn-pic--names") as FakeElement;
      // Still coming: the box keeps its place, empty, for a moment.
      expect(bow.children.length).toBe(0);
      expect(names.children.length).toBe(0);
      hooks.emit("castArrived", {});
      expect(bow.children.length).toBe(1);
      expect(names.children.length).toBe(2);
      // Not drawn twice for the same arrival.
      const first = bow.children[0];
      vi.advanceTimersByTime(wn.CAST_PICTURE_WAIT_MS + 10);
      expect(bow.children[0]).toBe(first);
    } finally {
      cast.loaded = true;
    }
  });

  it("round 10's character pictures: the pack slow, the simpler figure shows after a moment, then the modelled one when it lands; a closed sheet is left alone", async () => {
    cast.loaded = false;
    try {
      const { wn } = await boot({ ...PLAYED, "cr-clone-arena-theme": "arabic", "cr-clone-news-seen": "2026-12-round-9" });
      const hooks = await import("../app/hooks");
      const bow = (await showUpdate(wn, "2026-12-round-10")).querySelector(".wn-pic--bowlook") as FakeElement;
      vi.advanceTimersByTime(wn.CAST_PICTURE_WAIT_MS - 100);
      expect(bow.children.length).toBe(0);
      vi.advanceTimersByTime(200);
      expect(bow.children.length).toBe(1);
      const simpler = bow.children[0];
      hooks.emit("castArrived", {});
      expect(bow.children.length).toBe(1);
      expect(bow.children[0]).not.toBe(simpler);

      // Closed before the pack lands: nothing is drawn into it after.
      const again = await boot({ ...PLAYED, "cr-clone-arena-theme": "arabic", "cr-clone-news-seen": "2026-12-round-9" });
      const hooks2 = await import("../app/hooks");
      const s2 = await showUpdate(again.wn, "2026-12-round-10");
      const bow2 = s2.querySelector(".wn-pic--bowlook") as FakeElement;
      (s2.querySelector(".wn-done") as FakeElement).click();
      expect(sheet()).toBeNull();
      vi.advanceTimersByTime(again.wn.CAST_PICTURE_WAIT_MS + 10);
      expect(bow2.children.length).toBe(0);
      hooks2.emit("castArrived", {});
      expect(bow2.children.length).toBe(0);
    } finally {
      cast.loaded = true;
    }
  });

  it("round 11, the rules update: both players need the newest version to play each other (only while friend games are on)", async () => {
    for (const ed of ["normal", "arabic"] as const) {
      const golden = ed === "arabic";
      const { wn } = await boot({ ...PLAYED, "cr-clone-arena-theme": ed, "cr-clone-news-seen": "2026-12-round-10" });
      const r11 = wn.NEWS.find((u) => u.id === "2026-12-round-11")!;
      const item = r11.items.find((i) => i.title[0] === "Playing a friend?")!;
      expect(item).toMatchObject({ pic: "friend", online: true });
      expect(item.edition).toBeUndefined();
      // Without friend games, a child never reads about them.
      expect(wn.newsItemsFor(r11, golden, false)).not.toContain(item);
      const s = await showUpdate(wn, "2026-12-round-11");
      expect(s, ed).not.toBeNull();
      expect(s.querySelectorAll(".wn-item").map((i) => i.dataset.pic), ed).toContain("friend");
      const text = textOf(s);
      if (golden) {
        for (const w of ["تلعب مع صديق؟", "يحتاج كلاكما إلى أحدث إصدار."]) expect(text).toContain(w);
        expect(text).not.toMatch(/[A-Za-z]/);
      } else {
        for (const w of ["Playing a friend?", "You both need the newest version."]) expect(text).toContain(w);
      }
      for (const line of item.line!) expect(longestSentence(line)).toBeLessThanOrEqual(WORDS_PER_LINE);
      (s.querySelector(".wn-done") as FakeElement).click();
    }
  });

  it("round 11's one sheet: every track's news once, in order; friend-game news only while friend games are on", async () => {
    for (const ed of ["normal", "arabic"] as const) {
      const golden = ed === "arabic";
      const { wn } = await boot({ ...PLAYED, "cr-clone-arena-theme": ed, "cr-clone-news-seen": "2026-12-round-10" });
      const r11 = wn.NEWS.find((u) => u.id === "2026-12-round-11")!;
      // With friend games on: what the update means for friend games, the
      // new cards and Team up in rows; the twists and the forts as tiles.
      expect(wn.newsItemsFor(r11, golden, true).map((i) => i.pic), ed).toEqual(["friend", "newcards", "team", "shieldlane", "finale", "headstart", "themebots", "fort"]);
      // With friend games off, nothing about them: no friend line, no Team
      // up, no head start for a friend. Four tiles, two full rows.
      expect(wn.newsItemsFor(r11, golden, false).map((i) => i.pic), ed).toEqual(["newcards", "shieldlane", "finale", "themebots", "fort"]);
      for (const item of r11.items) {
        expect(item.edition, item.pic).toBeUndefined();
        for (const t of item.title) expect(longestSentence(t), t).toBeLessThanOrEqual(WORDS_PER_LINE);
        for (const l of item.line ?? []) expect(longestSentence(l), l).toBeLessThanOrEqual(WORDS_PER_LINE);
      }
      const s = await showUpdate(wn, "2026-12-round-11");
      expect(s.querySelector(".wn-list")!.querySelectorAll(".wn-item").map((i) => i.dataset.pic), ed).toEqual(["friend", "newcards", "team"]);
      expect(s.querySelector(".wn-more")!.querySelectorAll(".wn-item--small").map((i) => i.dataset.pic), ed).toEqual(["shieldlane", "finale", "headstart", "themebots", "fort"]);
      for (const i of s.querySelectorAll(".wn-item")) expect(i.querySelector(".wn-pic"), `${ed} ${i.dataset.pic}`).not.toBeNull();
      if (golden) expect(textOf(s)).not.toMatch(/[A-Za-z]/);
      (s.querySelector(".wn-done") as FakeElement).click();
    }
  });

  it("round 11's three new cards: their pictures and names, in both editions (also with friend games off)", async () => {
    for (const ed of ["normal", "arabic"] as const) {
      const golden = ed === "arabic";
      const { wn } = await boot({ ...PLAYED, "cr-clone-arena-theme": ed, "cr-clone-news-seen": "2026-12-round-10" });
      const r11 = wn.NEWS.find((u) => u.id === "2026-12-round-11")!;
      const item = r11.items.find((i) => i.pic === "newcards")!;
      expect(item.online).toBeUndefined();
      expect(item.edition).toBeUndefined();
      expect(wn.newsItemsFor(r11, golden, false)).toContain(item);
      expect([...wn.ROUND_11_CARDS]).toEqual(["lamp-keeper", "toymaker", "kite-flyer"]);
      const s = await showUpdate(wn, "2026-12-round-11");
      expect(s.querySelectorAll(".wn-item").map((i) => i.dataset.pic), ed).toContain("newcards");
      const text = textOf(s);
      if (golden) {
        for (const w of ["ثلاث بطاقات جديدة", "عالم الفلك والمهندسة والصقّار."]) expect(text).toContain(w);
        expect(text).not.toMatch(/[A-Za-z]/);
      } else {
        for (const w of ["Three new cards", "Lamp Keeper, Toymaker and Kite Flyer."]) expect(text).toContain(w);
      }
      for (const line of item.line!) expect(longestSentence(line)).toBeLessThanOrEqual(WORDS_PER_LINE);
      (s.querySelector(".wn-done") as FakeElement).click();
    }
  });

  it("round 11, the content track: new puzzles and forts to break, a small tile in both editions", async () => {
    for (const ed of ["normal", "arabic"] as const) {
      const golden = ed === "arabic";
      const { wn } = await boot({ ...PLAYED, "cr-clone-arena-theme": ed, "cr-clone-news-seen": "2026-12-round-10" });
      const r11 = wn.NEWS.find((u) => u.id === "2026-12-round-11")!;
      const item = r11.items.find((i) => i.pic === "fort")!;
      expect(item.title).toEqual(["New puzzles: break a fort!", "ألغاز جديدة: اقتحم الحصن!"]);
      // A small tile in both editions, with friend games on or off.
      expect(item.line).toBeUndefined();
      expect(item.edition).toBeUndefined();
      expect(wn.newsItemsFor(r11, golden, false)).toContain(item);
      for (const t of item.title) expect(longestSentence(t)).toBeLessThanOrEqual(WORDS_PER_LINE);
      const s = await showUpdate(wn, "2026-12-round-11");
      expect(s.querySelectorAll(".wn-item").map((i) => i.dataset.pic), ed).toContain("fort");
      expect(textOf(s)).toContain(item.title[golden ? 1 : 0]);
      (s.querySelector(".wn-done") as FakeElement).click();
    }
  });

  it("round 11 review: the three new cards' pictures fit their 64 px box, a little over each other", async () => {
    // @ts-expect-error -- "node:fs" has no type declarations here; Vitest runs in Node.
    const { readFileSync } = await import("node:fs");
    const css = (readFileSync(new URL("./styles/whatsnew.css", import.meta.url), "utf8") as string).replace(/\/\*[\s\S]*?\*\//g, "");
    const box = Number(/\.wn-pic \{[^}]*width: (\d+)px/.exec(css)![1]);
    const size = Number(/\.wn-pic--newcards canvas \{[^}]*width: (\d+)px/.exec(css)![1]);
    const overlap = -Number(/\.wn-pic--newcards canvas \+ canvas \{[^}]*margin-inline-start: (-?\d+)px/.exec(css)![1]);
    const gap = Number(/\.wn-pic--newcards \{[^}]*gap: (\d+)/.exec(css)?.[1] ?? "0");
    expect(3 * size - 2 * overlap + 2 * gap).toBeLessThanOrEqual(box);
    // Big enough to tell apart.
    expect(size).toBeGreaterThanOrEqual(22);
  });

  it("round 11 review: a head start's tile is the white rabbit alone; a badge sits small in its corner on a small tile", async () => {
    for (const ed of ["normal", "arabic"] as const) {
      const { wn } = await boot({ ...PLAYED, "cr-clone-arena-theme": ed, "cr-clone-news-seen": "2026-12-round-10" });
      const s = await showUpdate(wn, "2026-12-round-11");
      const head = s.querySelector('.wn-item[data-pic="headstart"] .wn-pic')!;
      expect(head.innerHTML, ed).not.toContain("wn-lockbadge");
      expect(head.classList.contains("wn-pic--badged")).toBe(false);
      expect(head.innerHTML).toContain("#f6f1e6"); // the white rabbit
      for (const pic of ["finale", "fort"]) {
        const box = s.querySelector(`.wn-item[data-pic="${pic}"] .wn-pic`)!;
        expect(box.innerHTML, pic).toContain("wn-lockbadge");
        expect(box.classList.contains("wn-pic--badged"), pic).toBe(true);
      }
      (s.querySelector(".wn-done") as FakeElement).click();
    }
    // @ts-expect-error -- "node:fs" has no type declarations here; Vitest runs in Node.
    const { readFileSync } = await import("node:fs");
    const css = (readFileSync(new URL("./styles/whatsnew.css", import.meta.url), "utf8") as string).replace(/\/\*[\s\S]*?\*\//g, "");
    const badge = Number(/\.wn-item--small \.wn-pic--badged \.wn-lockbadge \{[^}]*width: (\d+)px/.exec(css)![1]);
    const big = Number(/\.wn-item--small \.wn-pic--badged \.wn-big \{[^}]*width: (\d+)px/.exec(css)![1]);
    // On a 44 px tile: the picture in one corner, the badge in the other, overlapping by a few pixels at most.
    expect(badge + big).toBeLessThanOrEqual(44 + 6);
  });

  it("round 12: one line in each edition, this edition's own new castle in the team's colour, and it says the rules stay the same", async () => {
    const pics: string[] = [];
    for (const ed of ["normal", "arabic"] as const) {
      const golden = ed === "arabic";
      const { wn } = await boot({ ...PLAYED, "cr-clone-arena-theme": ed, "cr-clone-news-seen": "2026-12-round-11" });
      const r12 = wn.NEWS.find((u) => u.id === "2026-12-round-12")!;
      // Shown whether or not friend games are on.
      expect(wn.newsItemsFor(r12, golden, false).map((i) => i.pic)).toEqual(["battlelook"]);
      const s = await showUpdate(wn, "2026-12-round-12");
      expect(s.querySelectorAll(".wn-item").map((i) => i.dataset.pic), ed).toEqual(["battlelook"]);
      const pic = s.querySelector(".wn-pic--battlelook")!.innerHTML;
      expect(pic).toContain("var(--wn-team");
      pics.push(pic);
      const text = textOf(s);
      if (golden) {
        for (const w of ["المعارك بحلّة جديدة", "والقواعد\u00a0كما\u00a0هي."]) expect(text).toContain(w);
        expect(text).not.toMatch(/[A-Za-z]/);
      } else {
        for (const w of ["Battles have a new look", "Same\u00a0rules."]) expect(text).toContain(w);
      }
      for (const words of [...r12.items[0].title, ...r12.items[0].line!]) expect(longestSentence(words), words).toBeLessThanOrEqual(WORDS_PER_LINE);
      (s.querySelector(".wn-done") as FakeElement).click();
    }
    expect(pics[0]).not.toBe(pics[1]);
  });

  it("round 13: one line in each edition, over this edition's own lit street at night", async () => {
    const pics: string[] = [];
    for (const ed of ["normal", "arabic"] as const) {
      const golden = ed === "arabic";
      const { wn } = await boot({ ...PLAYED, "cr-clone-arena-theme": ed, "cr-clone-news-seen": "2026-12-round-12" });
      const r13 = wn.NEWS.find((u) => u.id === "2026-12-round-13")!;
      // Shown whether or not friend games are on.
      expect(wn.newsItemsFor(r13, golden, false).map((i) => i.pic)).toEqual(["nightstreet"]);
      const s = await showUpdate(wn, "2026-12-round-13");
      expect(s.querySelectorAll(".wn-item").map((i) => i.dataset.pic), ed).toEqual(["nightstreet"]);
      const pic = s.querySelector(".wn-pic--nightstreet")!.innerHTML;
      // A drawing, never writing; and no window bars, which could make a cross.
      expect(pic).toContain("<svg");
      expect(pic).not.toContain("<text");
      pics.push(pic);
      const text = textOf(s);
      if (golden) {
        for (const w of ["أُضيئت الأنوار!", "شوارع مضيئة وقلاع لامعة وساحات أجمل."]) expect(text).toContain(w);
        expect(text).not.toMatch(/[A-Za-z]/);
      } else {
        for (const w of ["Lights on!", "Lit streets, shiny castles and prettier arenas."]) expect(text).toContain(w);
      }
      for (const words of [...r13.items[0].title, ...r13.items[0].line!]) expect(longestSentence(words), words).toBeLessThanOrEqual(WORDS_PER_LINE);
      (s.querySelector(".wn-done") as FakeElement).click();
    }
    expect(pics[0]).not.toBe(pics[1]);
  });

  it("round 14: one line in each edition, over this edition's own waving troop in the team's colour", async () => {
    const pics: string[] = [];
    for (const ed of ["normal", "arabic"] as const) {
      const golden = ed === "arabic";
      const { wn, visit } = await boot({ ...PLAYED, "cr-clone-arena-theme": ed, "cr-clone-news-seen": "2026-12-round-13" });
      const r14 = wn.NEWS.find((u) => u.id === "2026-12-round-14")!;
      expect(wn.latestNews(wn.NEWS, golden)).toBe(r14);
      // Shown whether or not friend games are on.
      expect(wn.newsItemsFor(r14, golden, false).map((i) => i.pic)).toEqual(["hello"]);
      visit();
      const s = sheet()!;
      expect(s.querySelectorAll(".wn-item").map((i) => i.dataset.pic), ed).toEqual(["hello"]);
      const pic = s.querySelector(".wn-pic--hello")!.innerHTML;
      expect(pic).toContain("var(--wn-team");
      expect(pic).not.toContain("<text");
      pics.push(pic);
      const text = textOf(s);
      if (golden) {
        for (const w of ["جنودك يلقون عليك التحية!", "يلوّحون ويبتسمون ولهم وجوه مضحكة."]) expect(text).toContain(w);
        expect(text).not.toMatch(/[A-Za-z]/);
      } else {
        for (const w of ["Your troops say hello!", "They wave, smile and pull funny faces."]) expect(text).toContain(w);
      }
      for (const words of [...r14.items[0].title, ...r14.items[0].line!]) expect(longestSentence(words), words).toBeLessThanOrEqual(WORDS_PER_LINE);
      (s.querySelector(".wn-done") as FakeElement).click();
      expect(store.data[wn.NEWS_SEEN_KEY], ed).toBe("2026-12-round-14");
    }
    expect(pics[0]).not.toBe(pics[1]);
  });

  it("round 11 review: while the sheet can still scroll, a fade and a small arrow over Got it say there is more", async () => {
    const { wn, visit } = await boot({ ...PLAYED, "cr-clone-news-seen": "2026-12-round-10" });
    visit();
    const s = sheet()!;
    const hint = s.querySelector(".wn-foot .wn-more-hint")!;
    expect(hint).not.toBeNull();
    expect(hint.getAttribute("aria-hidden")).toBe("true");
    expect(wn.hasMoreBelow({ scrollHeight: 900, scrollTop: 0, clientHeight: 640 })).toBe(true);
    expect(wn.hasMoreBelow({ scrollHeight: 900, scrollTop: 258, clientHeight: 640 })).toBe(false);
    expect(wn.hasMoreBelow({ scrollHeight: 600, scrollTop: 0, clientHeight: 600 })).toBe(false);
    // @ts-expect-error -- "node:fs" has no type declarations here; Vitest runs in Node.
    const { readFileSync } = await import("node:fs");
    const css = (readFileSync(new URL("./styles/whatsnew.css", import.meta.url), "utf8") as string).replace(/\/\*[\s\S]*?\*\//g, "");
    expect(css).toMatch(/\.wn-more-hint \{ display: none; \}/);
    expect(css).toMatch(/\.wn-sheet\.is-more \.wn-more-hint \{[^}]*display: grid/);
    expect(css).toMatch(/\.wn-sheet\.is-more \.wn-foot::before \{[^}]*linear-gradient/);
    (s.querySelector(".wn-done") as FakeElement).click();
  });

  it("round 10's bow lady card picture stays inside its small tile's picture box", async () => {
    // @ts-expect-error -- "node:fs" has no type declarations here; Vitest runs in Node.
    const { readFileSync } = await import("node:fs");
    const css = (readFileSync(new URL("./styles/whatsnew.css", import.meta.url), "utf8") as string).replace(/\/\*[\s\S]*?\*\//g, "");
    expect(css).toMatch(/\.wn-pic--bowlook \{[^}]*overflow: hidden/);
    expect(css).toMatch(/\.wn-pic--bowlook canvas \{[^}]*width: 100%;[^}]*height: 100%;[^}]*object-fit: cover/);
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
