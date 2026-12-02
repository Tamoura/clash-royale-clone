// Browser check for the card names under tiles: boots a running build,
// opens the Cards tab, Edit deck and the collection, and reports every name
// that is cut at the side or runs past its two lines (screens/nameFit.ts
// fits them by their real width, never under 12 px). On the Cards tab it
// also checks the head: the deck slot names whole, the Edit button on
// screen, and the trophy bar's number on one line. Run it at the smallest
// phone, in both editions, at the normal and the largest text size:
//
//   node tools/tile-names.mjs --url http://127.0.0.1:3110/ [--view 320x640] [--scale 1.3] [--edition golden] [--out tile-names]
//
// It exits 1 when a name does not fit, and saves a picture of each screen.
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import puppeteer from "puppeteer-core";

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const URL = opt("url", "http://127.0.0.1:3110/");
const OUT = resolve(opt("out", "tile-names"));
const SCALE = Number(opt("scale", "1"));
const GOLDEN = opt("edition", "classic") === "golden";
const CHROME = opt("chrome", process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium");
const [, vw = "320", vh = "640"] = /^(\d+)x(\d+)$/.exec(opt("view", "")) ?? [];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// The longest names in both editions are in here (owned ones show on the
// Cards tab and in Edit deck; the rest show locked in the collection).
const OWNED = ["knight", "archers", "giant", "musketeer", "fireball", "arrows", "minions", "mini-pekka", "skeletons", "zap", "cannon", "tombstone", "valkyrie", "bats", "stone-golem", "hog-rider", "wizard", "gargoyles", "digger", "prince", "elixir-collector", "witch", "freeze", "rage", "firecracker", "baby-dragon"];
const DECK = ["knight", "musketeer", "firecracker", "tombstone", "fireball", "elixir-collector", "gargoyles", "stone-golem"];

mkdirSync(OUT, { recursive: true });
const browser = await puppeteer.launch({ executablePath: CHROME, args: ["--no-sandbox", "--use-angle=swiftshader"] });
const page = await browser.newPage();
await page.setViewport({ width: Number(vw), height: Number(vh), deviceScaleFactor: 1, isMobile: true, hasTouch: true });
await page.evaluateOnNewDocument(
  (scale, golden, owned, deck) => {
    if (sessionStorage.getItem("__names")) return;
    sessionStorage.setItem("__names", "1");
    const set = (k, v) => localStorage.setItem(k, v);
    set("cr-clone-arena-theme", golden ? "arabic" : "normal");
    set("cr-clone-meta-v1", "1");
    set("cr-clone-tutored", "1");
    set("cr-clone-tutorial", "done");
    set("cr-clone-newcards-seen", "1");
    set("cr-clone-trophies", "5150");
    set("cr-clone-owned", JSON.stringify(owned));
    set("cr-clone-deck", JSON.stringify(deck));
    set("cr-clone-first-steps", JSON.stringify({ battles: 40, wins: 22, veteran: true }));
    set("cr-clone-seen-unlocks", JSON.stringify({ toasted: ["sandbox", "triple", "mega", "crazy", "challenges", "draft", "daily", "online"], seen: ["sandbox", "triple", "mega", "crazy", "challenges", "draft", "daily", "online"] }));
    set("cr-clone-settings", JSON.stringify({ v: 1, textScale: scale, quality: "low" }));
  },
  SCALE,
  GOLDEN,
  OWNED,
  DECK,
);
await page.goto(URL, { waitUntil: "load" });
await page.waitForSelector(".home-battle", { timeout: 90000 });
await wait(2000);

/** The names on screen that do not fit: cut at the side, or more than two lines. */
const misfits = (where) =>
  page.evaluate((where) => {
    const out = [];
    for (const n of document.querySelectorAll(".v2-tile-name")) {
      if (!n.getBoundingClientRect().width) continue;
      const r = document.createRange();
      r.selectNodeContents(n);
      const lines = new Set([...r.getClientRects()].filter((x) => x.width > 0).map((x) => Math.round(x.top))).size;
      if (n.scrollWidth > n.clientWidth + 1 || n.scrollHeight > n.clientHeight + 1 || lines > 2) {
        out.push(`${where}: "${n.textContent}" (${getComputedStyle(n).fontSize}, ${n.scrollWidth}/${n.clientWidth} px wide, ${lines} lines)`);
      }
    }
    return out;
  }, where);

const bad = [];
await page.click('.home-tab[data-tab="cards"]');
await wait(1200);
bad.push(...(await misfits("Cards tab")));
bad.push(
  ...(await page.evaluate(() => {
    const out = [];
    for (const n of document.querySelectorAll(".v2-deck .dq-slot__name")) {
      if (n.scrollWidth > n.clientWidth + 1) out.push(`Cards tab: deck slot "${n.textContent}" is cut`);
    }
    const edit = document.querySelector(".v2-deck-tools .ui-btn")?.getBoundingClientRect();
    if (!edit || edit.left < 0 || edit.right > innerWidth) out.push("Cards tab: the Edit button is not all on screen");
    const num = document.querySelector(".home-road > span");
    const bar = document.querySelector(".home-road");
    if (num && bar && num.getBoundingClientRect().height > bar.clientHeight + 1) out.push(`Cards tab: the trophy bar's number takes two lines ("${num.textContent.trim()}")`);
    return out;
  })),
);
await page.screenshot({ path: join(OUT, "cards.png") });
await page.click(".v2-deck-tools .ui-btn");
await wait(1200);
bad.push(...(await misfits("Edit deck")));
await page.screenshot({ path: join(OUT, "edit-deck.png") });
const opened = await page.evaluate((label) => {
  const b = [...document.querySelectorAll("#deckpicker button")].find((x) => x.textContent.includes(label));
  b?.click();
  return !!b;
}, GOLDEN ? "كل بطاقاتي" : "Collection");
if (opened) {
  await wait(1200);
  bad.push(...(await misfits("Collection")));
  await page.screenshot({ path: join(OUT, "collection.png") });
}

await browser.close();
console.log(bad.length ? `Names that do not fit:\n${bad.join("\n")}` : "Every name fits under its card.");
console.log(`Pictures in ${OUT}`);
process.exit(bad.length || !opened ? 1 : 0);
