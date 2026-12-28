// Filmstrip of a staged battle on a virtual clock: steps the real game 1/30 s
// at a time, so slow software drawing never skips an effect, and tiles the
// frames into one PNG. Needs a dev server (npx vite --port N).
//
//   node tools/filmstrip.mjs <out.png> <url> <WxH@dpr> <classic|arabic> <arena> <scenario.json>
//        [firstFrame=0] [every=2] [count=12] [clip x,y,w,h] [cols=4]
//   env: Q=high|medium|low  SCALE=1  EXTRA="&sky=1"  REDUCED=1
//
// Scenario: {"acts":[{"f":0,"starve":true,"units":[["player","knight",4,18]],
//   "spells":[["player","fireball",9,12]],"hp":[[["princess-tower","enemy",3.5],300]]}]}
// (f = frame; hp = [[kind, side, x?], new hp]; samples in tools/filmstrip/).
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import puppeteer from "puppeteer-core";
const [out, url, view, edition, arena, scen, first = "0", every = "2", count = "12", clipS = "", colsS = "4"] = process.argv.slice(2);
mkdirSync(dirname(out), { recursive: true });
const S = JSON.parse(readFileSync(scen, "utf8"));
const [, w, h, d] = /^(\d+)x(\d+)@([\d.]+)$/.exec(view);
const b = await puppeteer.launch({ executablePath: process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium", args: ["--enable-unsafe-swiftshader", "--no-sandbox", "--mute-audio", "--headless=new"] });
const p = await b.newPage();
if (process.env.REDUCED) await p.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
await p.setViewport({ width: +w, height: +h, deviceScaleFactor: +d });
await p.evaluateOnNewDocument((e) => {
  localStorage.setItem("cr-clone-arena-theme", e); localStorage.setItem("cr-clone-tutored", "1");
  const realNow = performance.now.bind(performance), realRaf = window.requestAnimationFrame.bind(window);
  let virt = false, t = 0; let q = [];
  performance.now = () => (virt ? t : realNow());
  window.requestAnimationFrame = (f) => { if (!virt) return realRaf(f); q.push(f); return 1e9 + q.length; };
  window.__virt = () => { t = realNow(); virt = true; };
  window.__step = (n, ms) => { for (let i = 0; i < n; i++) { t += ms; const r = q; q = []; for (const f of r) f(t); } return q.length; };
}, edition === "arabic" ? "arabic" : "normal");
const errs = []; p.on("pageerror", (e) => errs.push(e.message)); p.on("console", (m) => { if (m.text().startsWith("refused")) errs.push(m.text()); });
await p.goto(`${url}/?quality=${process.env.Q ?? "high"}&arena=${arena}${process.env.EXTRA ?? ""}`, { waitUntil: "load" });
await p.waitForFunction(() => window.__cr, { timeout: 60000 });
await new Promise((r) => setTimeout(r, 1000));
// The modelled figures, not the stand-ins a slow machine starts with.
await p.waitForFunction(() => import("/src/render3d/cast/loader.ts").then((m) => m.castLoaded()), { timeout: 120000, polling: 250 });
await p.evaluate(() => document.querySelector(".home-battle")?.click());
await p.waitForFunction(() => window.__cr.phase() === "playing", { timeout: 120000 });
await p.evaluate(() => window.__virt());
await new Promise((r) => setTimeout(r, 400));
await p.evaluate(() => window.__step(1, 33.333));
await p.evaluate(async () => { window.__g = await import("/src/game/battle.ts");
  window.__spell = (bt, side, id, x, y) => { const m = bt[side]; const h = m.hand; const k = Object.keys(h).find((k) => Array.isArray(h[k]) && h[k].length === 4); m.hand = { ...h, [k]: [id, ...h[k].slice(1)] }; const el = m.elixir; m.elixir = { ...el, amount: 10 }; const r = window.__g.deployCard(bt, side, id, x, y); m.hand = h; m.elixir = el; if (!r) console.error("refused " + id); }; });
await p.evaluate(() => window.__step(1, 33.333)); const frames = []; let fr = 0;
const acts = [...S.acts].sort((a, c) => a.f - c.f);
const total = +first + +every * +count;
const clip = clipS ? (([x, y, cw, ch]) => ({ x, y, width: cw, height: ch }))(clipS.split(",").map(Number)) : undefined;
for (; fr < total; fr++) {
  while (acts.length && acts[0].f <= fr) {
    const a = acts.shift();
    await p.evaluate((a) => {
      const bt = window.__cr.battle();
      if (a.starve) { for (const s of ["player", "enemy"]) { const o = bt[s]; o.elixir = { ...o.elixir, amount: 0 }; } }
      for (const [s, id, x, y] of a.units ?? []) window.__cr.spawn(s, id, x, y);
      for (const [s, id, x, y] of a.spells ?? []) window.__spell(bt, s, id, x, y);
      for (const [id, hp] of a.hp ?? []) { const e = bt.entities.find((e) => e.kind === id[0] && e.side === id[1] && (id[2] === undefined || Math.abs(e.x - id[2]) < 3)); if (e) e.hp = hp; }
    }, a);
  }
  await p.evaluate(() => window.__step(1, 33.333));
  if (fr >= +first && (fr - +first) % +every === 0) { let s = await p.screenshot({ clip, encoding: "base64" }); if (s.length < 9000) s = await p.screenshot({ clip, encoding: "base64" }); frames.push({ f: fr, d: s }); }
}
const cw = clip ? clip.width : +w, ch = clip ? clip.height : +h, cols = +colsS, sc = +(process.env.SCALE ?? 1);
const sheet = await b.newPage();
const url2 = await sheet.evaluate(async (fs, cw, ch, cols, sc) => {
  const c = document.createElement("canvas"); const rows = Math.ceil(fs.length / cols);
  c.width = cols * cw * sc; c.height = rows * ch * sc; const g = c.getContext("2d");
  for (let i = 0; i < fs.length; i++) { const im = new Image(); im.src = "data:image/png;base64," + fs[i].d; await im.decode(); const x = (i % cols) * cw * sc, y = Math.floor(i / cols) * ch * sc; g.drawImage(im, x, y, cw * sc, ch * sc); g.fillStyle = "#000a"; g.fillRect(x, y, 44, 16); g.fillStyle = "#fff"; g.font = "12px sans-serif"; g.fillText("f" + fs[i].f, x + 4, y + 12); g.strokeStyle = "#0008"; g.strokeRect(x, y, cw * sc, ch * sc); }
  return c.toDataURL("image/png");
}, frames, cw, ch, cols, sc);
writeFileSync(out, Buffer.from(url2.split(",")[1], "base64"));
console.log(out, "frames", frames.length, "errors", errs.slice(0, 4));
await b.close();
