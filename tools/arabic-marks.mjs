// Picture check for Arabic with all its marks (harakat): boots a running
// build in the Golden Age edition, writes a fully vowelled line into the
// small text spots that are easiest to clip (card name ribbons, the deck
// title, card info, the "More on the road" strip, the bottom tabs), saves
// a picture of each screen and reports any spot whose text no longer fits
// its box. Look at the pictures: the marks above and below must show whole.
//
//   node tools/arabic-marks.mjs --url http://127.0.0.1:3110/ [--out arabic-marks] [--view 390x844] [--scale 1.3]
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import puppeteer from "puppeteer-core";

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const URL = opt("url", "http://127.0.0.1:3110/");
const OUT = resolve(opt("out", "arabic-marks"));
const SCALE = Number(opt("scale", "1"));
const CHROME = opt("chrome", process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium");
const [, vw = "390", vh = "844"] = /^(\d+)x(\d+)$/.exec(opt("view", "")) ?? [];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** "Tap the glowing card", with every mark written. */
const VOWELLED = "اِضْغَطْ عَلَى البِطَاقَةِ المُضِيئَةِ";
/** Short words for the short spots: "knight" and "the cards", with every mark. */
const NAME = "فَارِسٌ";
const TAB = "البِطَاقَاتُ";

mkdirSync(OUT, { recursive: true });
const browser = await puppeteer.launch({ executablePath: CHROME, args: ["--no-sandbox", "--use-angle=swiftshader"] });
const page = await browser.newPage();
await page.setViewport({ width: Number(vw), height: Number(vh), deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await page.evaluateOnNewDocument((scale) => {
  if (sessionStorage.getItem("__marks")) return;
  sessionStorage.setItem("__marks", "1");
  const set = (k, v) => localStorage.getItem(k) === null && localStorage.setItem(k, v);
  set("cr-clone-arena-theme", "arabic");
  set("cr-clone-meta-v1", "1");
  set("cr-clone-tutored", "1");
  set("cr-clone-tutorial", "done");
  set("cr-clone-newcards-seen", "1");
  set("cr-clone-seen-unlocks", JSON.stringify({ toasted: ["sandbox", "triple", "mega", "crazy"], seen: [] }));
  set("cr-clone-settings", JSON.stringify({ textScale: scale }));
}, SCALE);
await page.goto(URL, { waitUntil: "load" });
await page.waitForSelector(".v2-home", { timeout: 90000 });
await wait(4000);

/** Fill the spots with the vowelled line; return the ones that overflow their box. */
const fill = (selectors, text) =>
  page.evaluate(
    (sels, t) => {
      const out = [];
      for (const sel of sels) {
        const el = document.querySelector(sel);
        if (!el) continue;
        el.textContent = t;
        if (el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1) out.push(sel);
      }
      return out;
    },
    selectors,
    text,
  );
const clipped = [];
const tab = async (t) => {
  await page.click(`.home-tab[data-tab="${t}"]`);
  await wait(500);
};

await tab("cards");
clipped.push(...(await fill([".v2-grid .v2-tile-name"], NAME)));
clipped.push(...(await fill([".home-tab[data-tab='cards'] span"], TAB)));
clipped.push(...(await fill([".v2-deck h3"], VOWELLED)));
await page.screenshot({ path: join(OUT, "cards.png") });

await page.click(".v2-grid .v2-tile[data-card]");
await wait(800);
clipped.push(...(await fill([".v2-ci-blurb p", ".v2-ci-stat__head span", ".v2-ci-stat__num", ".cb-mini small"], VOWELLED)));
await page.screenshot({ path: join(OUT, "card-info.png") });
await page.keyboard.press("Escape");
await wait(500);

await tab("events");
clipped.push(...(await fill([".v2-road-strip__text b", ".v2-road-strip__text small", ".v2-event-text small"], VOWELLED)));
await page.screenshot({ path: join(OUT, "events.png") });

await browser.close();
console.log(clipped.length ? `Text that does not fit: ${clipped.join(", ")}` : "Every spot fits its line.");
console.log(`Pictures in ${OUT}`);
process.exit(clipped.length ? 1 : 0);
