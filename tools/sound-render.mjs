// Offline renders of the game's own sound engine, measured with ffmpeg's EBU R128 meter (dev aid, not shipped).
//
//   npx vite --port 3101 &                       (the dev server serves tools/sound-render.html)
//   node tools/sound-render.mjs --url http://127.0.0.1:3101 --out /some/scratch/dir [--only results]
//
// Each scene is rendered in headless Chromium on an OfflineAudioContext (tools/sound-render.html), written as a WAV
// (the speaker output at the given settings) and an MP3 made louder by one fixed gain for listening, and measured:
// integrated loudness (LUFS) over a window, its loudest 400 ms (M max), true peak (dBTP), and, for Rhythm only, the
// share of 400 ms windows below -45 LUFS ("quiet"). A scene may name `engine` to render another copy of sound.ts
// (for a before/after, put the older copy beside it, e.g. src/audio/sound.old.ts, and remove it afterwards).
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import puppeteer from "puppeteer-core";

const args = process.argv.slice(2);
const opt = (name, dflt) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : dflt;
};
const URL_BASE = opt("url", "http://127.0.0.1:3101");
const OUT = opt("out", "sound-renders");
const ONLY = opt("only", "");
const CHROME = opt("chrome", process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium");
const LISTEN_GAIN_DB = 10;
mkdirSync(OUT, { recursive: true });

/** When the card comes after a finish at FINISH (the moment on the field: 1.1 s + 2.4 s). */
const FINISH = 0.5;
const CARD = FINISH + 3.5;
/** The card's chimes and coin ticks for a win with `crowns` crowns (render3d/result.ts timings). */
const cardSounds = (crowns) => {
  const ev = [];
  for (let i = 0; i < crowns; i++) ev.push([CARD + 0.44 + i * 0.25, "crownChime", i]);
  const count = CARD + 0.44 + crowns * 0.25;
  for (let f = 0; f <= 36; f++) ev.push([count + f / 60, "coinTick", f / 36]);
  return ev;
};

const scenes = [];
for (const edition of ["classic", "golden"]) {
  for (const [style, calm] of [["full", false], ["rhythm", false], ["full", true], ["rhythm", true]]) {
    const settings = { musicStyle: style, calmSound: calm, sfx: 0 }; // the music alone
    const tag = `${style}${calm ? "-calm" : ""}`;
    // Each measured over the tune itself (victory 6.4 s, warm 8.6 s), the menu over 12 s.
    for (const [tune, call, span] of [["victory", "win", 6.5], ["warm", "lose", 8.7]]) {
      scenes.push({ group: "results", name: `${edition}-${tune}-${tag}`, edition, settings, seconds: 13, from: CARD + 0.05, span, events: [[CARD, "playResults", call]] });
    }
    scenes.push({ group: "results", name: `${edition}-menu-${tag}`, edition, settings, seconds: 13, from: 1, span: 12, events: [[0, "playMusic", "menu"]] });
  }
  // The finish and the card as a child hears them at default settings: the jingle, then the tune, chimes and ticks.
  for (const [winner, call, crowns] of [["player", "win", 2], ["enemy", "lose", 0]]) {
    scenes.push({
      group: "card",
      name: `${edition}-finish-${call}`,
      edition,
      settings: {},
      seconds: 14,
      from: FINISH,
      events: [[FINISH, "onEvent", { type: "finish", winner }], [CARD, "playResults", call], ...cardSounds(crowns)],
    });
  }
  // The card's chimes and coin ticks alone (no music), against the tune's level above.
  scenes.push({ group: "fx", name: `${edition}-crown-chimes`, edition, settings: { music: 0 }, seconds: 2.5, from: 0.4, span: 1.5, events: [0, 1, 2].map((i) => [0.5 + i * 0.25, "crownChime", i]) });
  scenes.push({ group: "fx", name: `${edition}-coin-ticks`, edition, settings: { music: 0 }, seconds: 2, from: 0.45, span: 0.7, events: [...Array(37)].map((_, f) => [0.5 + f / 60, "coinTick", f / 36]) });
  // The loss jingle alone (Calm: no crowd), this build and the one before.
  for (const engine of ["/src/audio/sound.ts", "/src/audio/sound.old.ts"]) {
    scenes.push({
      group: "jingle",
      name: `${edition}-loss-jingle-${engine.includes(".old") ? "before" : "now"}`,
      edition,
      settings: { calmSound: true, music: 0 },
      engine,
      seconds: 3,
      from: 0.4,
      // Its end (from the fourth note on): how loud, and how much of it is buzz (1-4 kHz) and boom (below 120 Hz).
      tail: 1.0,
      events: [[0.5, "onEvent", { type: "finish", winner: "enemy" }]],
    });
  }
}

/** ffmpeg's EBU R128 log of `file` from `from` seconds on (the meter writes to stderr). */
function measure(file, from, span) {
  const len = span ? ["-t", String(span)] : [];
  const r = spawnSync("ffmpeg", ["-hide_banner", "-nostats", "-loglevel", "verbose", "-ss", String(from), ...len, "-i", file, "-af", "ebur128=peak=true", "-f", "null", "-"], { encoding: "utf8" });
  return `${r.stdout}${r.stderr}`;
}

/** Mean level (dBFS) of `file` from `from` seconds on, whole or through a band-pass (lo..hi Hz). */
function level(file, from, lo = 0, hi = 0) {
  const af = lo ? `highpass=f=${lo},highpass=f=${lo},lowpass=f=${hi},lowpass=f=${hi},volumedetect` : "volumedetect";
  const r = spawnSync("ffmpeg", ["-hide_banner", "-nostats", "-ss", String(from), "-i", file, "-af", af, "-f", "null", "-"], { encoding: "utf8" });
  return Number(/mean_volume:\s*(-?[\d.]+) dB/.exec(r.stderr)?.[1]);
}

function parse(log) {
  const lines = log.split("\n");
  const ms = lines.map((l) => /M:\s*(-?[\d.]+|-inf)/.exec(l)).filter(Boolean).map((m) => Number(m[1]));
  const I = Number(/I:\s+(-?[\d.]+) LUFS/.exec(log.slice(log.lastIndexOf("Summary")))?.[1]);
  const TP = Number(/Peak:\s+(-?[\d.]+) dBFS/.exec(log.slice(log.lastIndexOf("Summary")))?.[1]);
  const finite = ms.filter((v) => Number.isFinite(v));
  const mMax = finite.length ? Math.max(...finite) : -Infinity;
  const quiet = ms.length ? ms.filter((v) => !(v > -45)).length / ms.length : 0;
  return { I, TP, mMax, quiet };
}

const browser = await puppeteer.launch({ executablePath: CHROME, args: ["--no-sandbox", "--autoplay-policy=no-user-gesture-required"], protocolTimeout: 600000 });
const rows = [];
try {
  const page = await browser.newPage();
  page.on("pageerror", (e) => console.error("PAGEERROR", e.message));
  for (const s of scenes) {
    if (ONLY && s.group !== ONLY) continue;
    await page.goto(`${URL_BASE}/tools/sound-render.html`, { waitUntil: "load" });
    await page.waitForFunction(() => window.__ready === true, { timeout: 120000 });
    const r = await page.evaluate((s) => window.renderScene(s), s);
    const wavFile = join(OUT, `${s.name}.wav`);
    writeFileSync(wavFile, Buffer.from(r.wav, "base64"));
    execFileSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-i", wavFile, "-af", `volume=${LISTEN_GAIN_DB}dB`, "-b:a", "192k", join(OUT, `${s.name}.mp3`)]);
    const m = parse(measure(wavFile, s.from, s.span));
    const row = { scene: s.name, I: m.I, Mmax: m.mMax, TP: m.TP, quiet: Math.round(m.quiet * 100), nodesPerSec: Math.round((r.nodes / s.seconds) * 10) / 10 };
    if (s.tail !== undefined) {
      row.tail = level(wavFile, s.tail);
      row.tailBuzz = level(wavFile, s.tail, 1000, 4000);
      row.tailBoom = level(wavFile, s.tail, 20, 120);
    }
    rows.push(row);
    console.log(JSON.stringify(row));
  }
} finally {
  await browser.close();
}
writeFileSync(join(OUT, "loudness.json"), JSON.stringify(rows, null, 1));
