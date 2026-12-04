// SQUINT SHEET, run by hand each art round (not a CI gate: a person looks at it).
//
// Every troop card's unit as a battle draws it, at phone size (a 390 px phone, 21.7 px a tile), Classic and the
// Golden Age side by side: as drawn, blurred like half-closed eyes in colour, and blurred as a plain outline. Two
// cards that still look alike when you squint (the two steel guards, say) are the ones a 6-year-old mixes up.
// The script also ranks the most alike pairs per edition (shape overlap of the blurred outlines, and the same
// weighted by colour) as a starting point for the person reviewing; the ranking is a hint, the eyes decide.
//
//   node tools/squint-sheet.mjs --out <folder outside the repo>
//        [--url <running dev server>] [--port 3198] [--palette cb] [--blur 2] [--scale 3] [--chrome <path>]
//
// Writes into --out: squint-sheet.png, squint-pairs.png (the most alike pairs, squinted side by side) and
// squint-pairs.json. It never writes into the repo: --out is required and must be outside it.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, relative, resolve, isAbsolute } from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const outArg = opt("out", null);
if (!outArg) {
  console.error("squint-sheet: pass --out <folder> (outside the repo); the pictures never go into the repo.");
  process.exit(2);
}
const OUT = resolve(outArg);
const rel = relative(REPO, OUT);
if (rel === "" || (!rel.startsWith("..") && !isAbsolute(rel))) {
  console.error(`squint-sheet: --out ${OUT} is inside the repo; pick a folder outside it.`);
  process.exit(2);
}
const CHROME = opt("chrome", process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium");
const PALETTE = opt("palette", "default") === "cb" ? "cb" : "default";
const BLUR = Number(opt("blur", "2"));
const SCALE = Number(opt("scale", "3"));

let server = null;
let base = opt("url", null);
if (!base) {
  const { createServer } = await import("vite");
  server = await createServer({ root: REPO, server: { port: Number(opt("port", "3198")), strictPort: false }, logLevel: "error" });
  await server.listen();
  base = server.resolvedUrls.local[0].replace(/\/$/, "");
}
base = base.replace(/\/$/, "");
mkdirSync(OUT, { recursive: true });

const browser = await puppeteer.launch({
  executablePath: CHROME,
  args: ["--enable-unsafe-swiftshader", "--no-sandbox", "--mute-audio"],
});
const errors = [];
try {
  const editions = [];
  for (const edition of ["classic", "golden"]) {
    const page = await browser.newPage();
    await page.setViewport({ width: 400, height: 300, deviceScaleFactor: 1 });
    page.on("pageerror", (e) => errors.push(`${edition}: ${e.message}`));
    await page.goto(`${base}/tools/squintview.html?edition=${edition}${PALETTE === "cb" ? "&palette=cb" : ""}`, { waitUntil: "load" });
    await page.waitForFunction(() => window.__done === true, { timeout: 240000, polling: 500 });
    editions.push(await page.evaluate(() => window.__squint));
    await page.close();
  }
  const page = await browser.newPage();
  await page.goto(`${base}/tools/squintview.html?compose=1`, { waitUntil: "load" });
  await page.waitForFunction(() => window.__ready === true, { timeout: 60000 });
  const res = await page.evaluate((eds, o) => window.composeSheet(eds, o), editions, { blur: BLUR, scale: SCALE });
  const png = (dataUrl) => Buffer.from(dataUrl.split(",")[1], "base64");
  writeFileSync(`${OUT}/squint-sheet.png`, png(res.sheet));
  writeFileSync(`${OUT}/squint-pairs.png`, png(res.pairsSheet));
  const { ranked, byBoth, byShape, byDesign, missing } = res;
  writeFileSync(`${OUT}/squint-pairs.json`, JSON.stringify({ palette: PALETTE, blur: BLUR, ranked, byBoth, byDesign, byShape, missing }, null, 2));
  console.log(`squint-sheet: wrote ${OUT}/squint-sheet.png, squint-pairs.png, squint-pairs.json`);
  console.log("(as drawn: blurred outline overlap x colour likeness; same design: the same, with both scaled to one height)");
  for (const ed of ["classic", "golden"]) {
    console.log(`\nMost alike (${ed}): as drawn / same design`);
    for (const p of ranked.filter((x) => x.edition === ed).slice(0, 10)) {
      console.log(`  ${p.a} / ${p.b}  (${p.aName} / ${p.bName})  ${p.both.toFixed(2)} / ${p.design.toFixed(2)}`);
    }
  }
  const same = byBoth.filter((p) => p.sameUnit);
  if (same.length) console.log(`\nSame unit by design (not ranked): ${same.map((p) => `${p.edition}:${p.a}/${p.b}`).join(", ")}`);
  if (missing.length) console.log(`\nNot drawn: ${missing.join("; ")}`);
} finally {
  await browser.close();
  await server?.close();
}
if (errors.length) {
  console.error(`\nPage errors:\n${errors.join("\n")}`);
  process.exitCode = 1;
}
