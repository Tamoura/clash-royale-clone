// Render perf budget: boots the game, starts a bot battle and reports one
// frame's renderer counters, first for the empty battle and then for a fixed
// 12-card fight (6 per side), as JSON:
//
//   node tools/perf-budget.mjs [--url http://127.0.0.1:3101] [--edition arabic]
//                              [--arena <id>] [--view WxH[@dpr]] [--chrome <path>]
//                              [--max-calls N] [--max-empty-calls N]
//                              [--max-triangles N] [--max-empty-triangles N]
//                              [--max-textures N]
//   node tools/perf-budget.mjs --matrix [--url ...] [--arena <id>] [gate flags] [--zone]
//                              [--quality high|medium|low] [--seed '{"cr-clone-...": ...}']
//   npm run perf:budget            (the --matrix run on its own dev server)
//
// --quality pins the graphics level (default high, L0, the most expensive;
// low is L4, the cheapest). --seed puts progress in localStorage before the
// page loads (JSON: key -> value, a non-string value is stored as JSON), for
// example a player whose towers wear wardrobe looks (meta/wardrobe.ts).
//
// --festive ramadan|eid|none stages that day (S50) through the hook build's
// ?festive= (dev or hook builds only; the shipped game ignores it): ramadan
// puts up the Golden Age's extra lantern strings and dusk sky.
//
// --moment win|loss (S16) also reads one frame of the moment on the field
// after the fight ends: a win's crews cheering under their team confetti, or
// a loss's King on his tower's rubble. It is gated like the 12-card fight
// (calls, triangles, textures), whose troops are still on the field.
//
// Round 11: each run also reads a second fight, 5 s in: the field cleared,
// both lane shields' walls up, and the round 11 cards on both sides (four
// Toymakers winding up beetles, Lamp Keepers, Kite Flyers), gated like the
// 12-card fight ("newFight" in the output).
//
// --zone (report only, never a gate) also reads the empty battle with the
// placement map up (setZoneVisible(true) for a troop, as holding a Knight
// does) and reports emptyZone and its delta against the empty frame.
//
// {"edition":..,"view":..,"cast":..,"empty":{calls,triangles,geometries,textures},"fight":{...}}
//
// --matrix measures both editions (Classic and Golden Age) at 390x844@2 and
// 1440x900@1 in one browser and prints one table (Markdown) after the JSON
// lines. The page runs at ?quality=high (L0, the most expensive level).
//
// Every arena look, both editions (S10, S06): --matrix also measures each
// edition once per arena on the Trophy Trail (each stages its own look: the
// Golden Age's courtyard, oasis, dunes, souk, copper, Andalus, artisans,
// palace, Atlas, pomegranate orchards and medina; Classic's Kite Workshop up
// to the Kite Festival, each with its own far set and landmark) at 390x844@2,
// against the same gates, and lists them in the table by arena. --looks off leaves
// them out; --looks golden measures only the Golden Age's (at --view,
// 390x844@2 unless given); --looks classic and --looks all do the same for
// Classic's and for both editions'.
//
// --frame-time N (report only, never a gate) then holds the 12-card fight
// with the page's CPU slowed N times (Chromium's CPU throttling, a stand-in
// for an older tablet's processor) and reports the median time one
// Battle3D.render() call takes and the median gap between frames, over 60
// frames. Software GL makes the gap mostly raster time; the render() time is
// the processor's share, which is what draw calls cost an older tablet.
//
// Enforced gates (exit code 2 when any run exceeds one; art bible 11 and the
// art-direction shared rules 6). Pass "off" to a flag to switch that check off:
//   12-card fight   --max-calls 450   --max-triangles 850000   --max-textures 110
//   empty battle    --max-empty-calls 220   --max-empty-triangles 300000
// Targets (reported, not enforced): fight 400 calls / 750k triangles, empty
// 200 calls / 260k triangles.
//
// The bot is starved of elixir and the fight is read after 3 s of SIM time, so
// runs line up; ambient FX (dust, sparks, birds) still wobble a few calls.
// Every composer pass counts (bloom alone is ~10 full-screen draws), which is
// why renderer.info.autoReset is switched off and reset once per frame here.
// Triangles include the shadow pass (troop casters re-render it every frame
// on the top level). SwiftShader timings mean nothing: gate on the counters.
import { resolve } from "node:path";
import puppeteer from "puppeteer-core";

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const MATRIX = args.includes("--matrix");
const QUALITY = ["high", "medium", "low"].includes(opt("quality", "high")) ? opt("quality", "high") : "high";
const SEED = JSON.parse(opt("seed", "{}"));
const ZONE = args.includes("--zone");
const MOMENT = ["win", "loss"].includes(opt("moment", "")) ? opt("moment", "") : null;
const ARENA = opt("arena", null);
const LOOKS = ["golden", "classic", "all", "off"].includes(opt("looks", "")) ? opt("looks", "") : null;
const FRAME_TIME = Number(opt("frame-time", "0")) || 0;
/** The Trophy Trail's arenas in order; the Golden Age stages each in its own look (render3d/arenaLooks.ts). */
const TRAIL = [
  "training-camp", "goblin-stadium", "bone-pit", "barbarian-bowl", "pekka-playhouse", "spell-valley",
  "builders-workshop", "royal-arena", "frozen-peak", "jungle-arena", "legendary-peak",
];
const FESTIVE = ["ramadan", "eid", "none"].includes(opt("festive", "")) ? opt("festive", "") : null;
const limit = (name, fallback) => {
  const v = opt(name, String(fallback));
  return v === "off" ? null : Number(v);
};
const GATES = {
  fightCalls: limit("max-calls", 450),
  emptyCalls: limit("max-empty-calls", 220),
  fightTriangles: limit("max-triangles", 850_000),
  emptyTriangles: limit("max-empty-triangles", 300_000),
  fightTextures: limit("max-textures", 110),
};
const TARGETS = { fightCalls: 400, emptyCalls: 200, fightTriangles: 750_000, emptyTriangles: 260_000 };
const CHROME = opt("chrome", process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium");
const parseView = (v) => {
  const [, w = "390", h = "844", d = "2"] = /^(\d+)x(\d+)(?:@([\d.]+))?$/.exec(v ?? "") ?? [];
  return { width: Number(w), height: Number(h), deviceScaleFactor: Number(d) };
};
const viewName = (v) => `${v.width}x${v.height}@${v.deviceScaleFactor}`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// The same 12 cards every run, spread over both lanes so they meet mid-field.
const PLAYER = [
  ["knight", 4, 21], ["giant", 14, 21], ["musketeer", 6, 25],
  ["wizard", 12, 25], ["mini-pekka", 3, 19], ["archers", 15, 24],
];
const ENEMY = [
  ["valkyrie", 4, 11], ["pekka", 14, 11], ["archers", 6, 7],
  ["baby-dragon", 12, 7], ["hog-rider", 3, 12], ["witch", 15, 8],
];

// Round 11 review: a second fight with the round 11 cards (the Toymakers
// winding up their beetles, the Lamp Keepers, the Kite Flyers) and both
// lane shields' walls standing, measured 5 s in, gated like the first, so
// the gates cover what the newest cards and the wall cost to draw.
const NEW_PLAYER = [
  ["toymaker", 4, 21], ["toymaker", 14, 21], ["lamp-keeper", 6, 25],
  ["kite-flyer", 12, 25], ["toymaker", 3, 19], ["kite-flyer", 15, 24],
];
const NEW_ENEMY = [
  ["toymaker", 4, 11], ["lamp-keeper", 14, 11], ["kite-flyer", 6, 7],
  ["toymaker", 12, 7], ["lamp-keeper", 3, 12], ["kite-flyer", 15, 8],
];

const trailLooks = (edition, view) => TRAIL.map((arena) => ({ edition, view, arena }));
const goldenLooks = (view) => trailLooks("arabic", view);
const runs = LOOKS === "golden" || LOOKS === "classic" || LOOKS === "all"
  ? [
      ...(LOOKS === "classic" ? [] : goldenLooks(parseView(opt("view", "")))),
      ...(LOOKS === "golden" ? [] : trailLooks("normal", parseView(opt("view", "")))),
    ]
  : MATRIX
    ? [
        ...["normal", "arabic"].flatMap((edition) => ["390x844@2", "1440x900@1"].map((v) => ({ edition, view: parseView(v), arena: ARENA }))),
        ...(LOOKS === "off" || ARENA ? [] : [...goldenLooks(parseView("390x844@2")), ...trailLooks("normal", parseView("390x844@2"))]),
      ]
    : [{ edition: opt("edition", "clash") === "arabic" ? "arabic" : "normal", view: parseView(opt("view", "")), arena: ARENA }];

let server = null;
let base = opt("url", null);
if (!base) {
  const { createServer } = await import("vite");
  server = await createServer({
    root: resolve(import.meta.dirname, ".."),
    server: { port: 3198, strictPort: false },
    logLevel: "error",
  });
  await server.listen();
  base = server.resolvedUrls.local[0];
}
base = base.replace(/\/$/, "");

/** One measured battle in a fresh browser context (no shared storage). */
async function measure(browser, { edition, view, arena }, errors) {
  const ctx = await browser.createBrowserContext();
  try {
    const page = await ctx.newPage();
    await page.setViewport(view);
    await page.evaluateOnNewDocument((ed, seed) => {
      localStorage.setItem("cr-clone-arena-theme", ed);
      localStorage.setItem("cr-clone-tutored", "1");
      localStorage.setItem("cr-clone-newcards-seen", "1");
      for (const [k, v] of Object.entries(seed)) localStorage.setItem(k, typeof v === "string" ? v : JSON.stringify(v));
    }, edition, SEED);
    page.on("pageerror", (e) => errors.push(`${edition} ${viewName(view)}${arena ? ` ${arena}` : ""}: ${e.message}`));
    // The battle-start gate (main.ts) latches the cast for the whole battle,
    // so start only once the pack is in (DEV logs "cast: pack ready") or has
    // failed; a slow software-GL boot would otherwise measure the procedural
    // roster. `cast` in the output says which roster was measured.
    let castState = null;
    const castSettled = new Promise((done) => {
      page.on("console", (m) => {
        const text = m.text();
        if (text.startsWith("cast: pack ready")) done((castState = "cast"));
        else if (text.startsWith("cast: pack failed")) done((castState = "procedural"));
      });
    });
    await page.goto(`${base}/?quality=${QUALITY}${arena ? `&arena=${arena}` : ""}${FESTIVE ? `&festive=${FESTIVE}` : ""}`, { waitUntil: "load", timeout: 120000 });
    await page.waitForFunction(() => window.__cr, { timeout: 120000 });
    await Promise.race([castSettled, wait(45000)]);
    await wait(1500);
    await page.evaluate(() => document.querySelector(".home-battle")?.click());
    await wait(600);
    await page.evaluate(() =>
      document.querySelector('button[aria-label="Start a battle against the bot"]')?.click(),
    );
    await page.waitForFunction(() => window.__cr.phase() === "playing", { timeout: 120000 });

    // One frame = everything between two Battle3D.render() calls, so wrap the
    // instance's render and snapshot the counters it leaves behind.
    await page.evaluate(() => {
      const cr = window.__cr;
      const scene = cr.scene();
      const renderer = cr.renderer ?? scene.renderer;
      renderer.info.autoReset = false;
      const render = scene.render.bind(scene);
      scene.render = (dt) => {
        renderer.info.reset();
        render(dt);
        const { render: r, memory: m } = renderer.info;
        window.__perfFrame = { calls: r.calls, triangles: r.triangles, geometries: m.geometries, textures: m.textures };
      };
      // Keep the bot from deploying so every run draws the same field.
      const starve = () => {
        const b = cr.battle();
        if (b?.enemy) b.enemy.elixir = { amount: 0 };
        requestAnimationFrame(starve);
      };
      starve();
    });
    const frame = async () => {
      await page.evaluate(() => (window.__perfFrame = null));
      await page.waitForFunction(() => window.__perfFrame, { timeout: 60000 });
      return page.evaluate(() => window.__perfFrame);
    };

    await wait(1500);
    const empty = await frame();
    let emptyZone = null;
    if (ZONE) {
      // The placement map for a held troop: one plane (scene/deployOverlay.ts).
      await page.evaluate(() => window.__cr.scene().setZoneVisible(true, { kind: "troop" }));
      for (let i = 0; i < 3; i++) await frame(); // past its 0.12 s fade-in
      const z = await frame();
      emptyZone = { calls: z.calls, triangles: z.triangles, delta: { calls: z.calls - empty.calls, triangles: z.triangles - empty.triangles } };
      await page.evaluate(() => window.__cr.scene().setZoneVisible(false));
      for (let i = 0; i < 2; i++) await frame();
    }

    await page.evaluate(
      (player, enemy) => {
        for (const [id, x, y] of player) window.__cr.spawn("player", id, x, y);
        for (const [id, x, y] of enemy) window.__cr.spawn("enemy", id, x, y);
        window.__perfT0 = window.__cr.battle().time;
      },
      PLAYER,
      ENEMY,
    );
    await page.waitForFunction(() => window.__cr.battle().time >= window.__perfT0 + 3, {
      timeout: 180000,
      polling: 50,
    });
    const fight = await frame();
    // The round 11 fight: the field cleared of troops, both lane walls up, then the new cards.
    await page.evaluate(
      (player, enemy) => {
        const b = window.__cr.battle();
        b.entities = b.entities.filter((e) => e.kind !== "troop");
        b.shields = { player: { lane: "left", left: 60 }, enemy: { lane: "right", left: 60 } };
        for (const [id, x, y] of player) window.__cr.spawn("player", id, x, y);
        for (const [id, x, y] of enemy) window.__cr.spawn("enemy", id, x, y);
        window.__perfT1 = b.time;
      },
      NEW_PLAYER,
      NEW_ENEMY,
    );
    await page.waitForFunction(() => window.__cr.battle().time >= window.__perfT1 + 5, {
      timeout: 180000,
      polling: 50,
    });
    const newFight = await frame();
    let moment = null;
    if (MOMENT) {
      // End the fight: a King falls (the enemy's for a win, yours for a loss), then the moment plays.
      await page.evaluate((m) => {
        const loser = m === "win" ? "enemy" : "player";
        const b = window.__cr.battle();
        const k = b.entities.find((e) => e.kind === "king-tower" && e.side === loser);
        k.hp = 1;
        k.active = true;
        for (let i = 0; i < 4; i++) window.__cr.spawn(loser === "enemy" ? "player" : "enemy", "knight", 8 + i * 0.6, loser === "enemy" ? 6.2 : 25.8);
      }, MOMENT);
      await page.waitForFunction(() => window.__cr.scene().fieldMomentPlaying, { timeout: 60000, polling: 50 });
      // Into the moment: the first confetti in the air, the King up on his rubble.
      await wait(MOMENT === "win" ? 450 : 1100);
      moment = await frame();
    }
    // Whether Ramadan's decorations were up in the measured battle (S50).
    const festive = await page.evaluate(() => !!window.__cr.scene().festive);
    // The look the battle was staged in (render3d/arenaLooks.ts id).
    const look = await page.evaluate(() => window.__cr.scene().arenaLookId ?? null);
    let frameTime = null;
    if (FRAME_TIME > 0) {
      await page.emulateCPUThrottling(FRAME_TIME);
      frameTime = await page.evaluate(async (n) => {
        const scene = window.__cr.scene();
        const render = scene.render;
        const costs = [];
        const gaps = [];
        let last = 0;
        scene.render = (dt) => {
          const t = performance.now();
          render(dt);
          costs.push(performance.now() - t);
          if (last) gaps.push(t - last);
          last = t;
        };
        await new Promise((done) => {
          const tick = () => (costs.length >= n ? done() : requestAnimationFrame(tick));
          requestAnimationFrame(tick);
        });
        scene.render = render;
        const median = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)] ?? 0;
        return { renderMs: +median(costs).toFixed(2), frameMs: +median(gaps).toFixed(1), frames: costs.length };
      }, 60);
      frameTime.cpu = FRAME_TIME;
      await page.emulateCPUThrottling(1);
    }
    return { edition, view: viewName(view), ...(arena ? { arena } : {}), look, quality: QUALITY, cast: castState ?? "timeout", festive, empty, ...(emptyZone ? { emptyZone } : {}), fight, newFight, ...(moment ? { moment } : {}), ...(frameTime ? { frameTime } : {}) };
  } finally {
    await ctx.close();
  }
}

/** Gate failures for one run's counters. */
function overBudget(r) {
  const out = [];
  const check = (gate, value, what) => {
    if (gate !== null && value > gate) out.push(`${r.edition} ${r.view}${r.arena ? ` ${r.arena} (${r.look})` : ""}: ${what} ${value.toLocaleString("en")} is over its gate of ${gate.toLocaleString("en")}`);
  };
  check(GATES.emptyCalls, r.empty.calls, "empty battle draw calls");
  check(GATES.emptyTriangles, r.empty.triangles, "empty battle triangles");
  check(GATES.fightCalls, r.fight.calls, "12-card fight draw calls");
  if (r.moment) {
    check(GATES.fightCalls, r.moment.calls, "moment on the field draw calls");
    check(GATES.fightTriangles, r.moment.triangles, "moment on the field triangles");
    check(GATES.fightTextures, r.moment.textures, "moment on the field textures");
  }
  check(GATES.fightTriangles, r.fight.triangles, "12-card fight triangles");
  check(GATES.fightTextures, r.fight.textures, "12-card fight textures");
  check(GATES.fightCalls, r.newFight.calls, "round 11 fight (new cards, walls up) draw calls");
  check(GATES.fightTriangles, r.newFight.triangles, "round 11 fight (new cards, walls up) triangles");
  check(GATES.fightTextures, r.newFight.textures, "round 11 fight (new cards, walls up) textures");
  return out;
}

const browser = await puppeteer.launch({
  executablePath: CHROME,
  args: ["--enable-unsafe-swiftshader", "--no-sandbox", "--mute-audio"],
  protocolTimeout: 600000,
});
const errors = [];
const results = [];
try {
  for (const run of runs) {
    const r = await measure(browser, run, errors);
    results.push(r);
    console.log(JSON.stringify(r));
  }
} finally {
  await browser.close();
  await server?.close();
}

if (MATRIX || (LOOKS && LOOKS !== "off")) {
  const fmt = (n) => n.toLocaleString("en");
  const mark = (v, target) => (v > target ? `${fmt(v)} (over target)` : fmt(v));
  const lines = [
    "",
    `| View | Edition | Arena (look) | Roster | Empty calls | Empty tris | Fight calls | Fight tris | Fight textures | New-card fight calls / tris / textures |${FRAME_TIME ? " Render ms (CPU /" + FRAME_TIME + ") |" : ""}`,
    `|---|---|---|---|---|---|---|---|---|---|${FRAME_TIME ? "---|" : ""}`,
    ...results.map(
      (r) =>
        `| ${r.view} | ${r.edition === "arabic" ? "Golden Age" : "Classic"} | ${r.arena ? `${r.arena} (${r.look})` : "trophies' own"} | ${r.cast} | ${mark(r.empty.calls, TARGETS.emptyCalls)} | ${mark(r.empty.triangles, TARGETS.emptyTriangles)} | ${mark(r.fight.calls, TARGETS.fightCalls)} | ${mark(r.fight.triangles, TARGETS.fightTriangles)} | ${r.fight.textures} | ${fmt(r.newFight.calls)} / ${fmt(r.newFight.triangles)} / ${r.newFight.textures} |${r.frameTime ? ` ${r.frameTime.renderMs} |` : ""}`,
    ),
    "",
    ...(MOMENT
      ? [
          `The moment on the field after a ${MOMENT} (gated like the fight): ` +
            results.map((r) => `${r.view} ${r.edition === "arabic" ? "Golden Age" : "Classic"} ${fmt(r.moment.calls)} calls, ${fmt(r.moment.triangles)} tris, ${r.moment.textures} textures`).join("; "),
          "",
        ]
      : []),
    ...(ZONE
      ? [
          "Placement map held (report only): " +
            results.map((r) => `${r.view} ${r.edition === "arabic" ? "Golden Age" : "Classic"} ${r.emptyZone.delta.calls >= 0 ? "+" : ""}${r.emptyZone.delta.calls} calls, ${r.emptyZone.delta.triangles >= 0 ? "+" : ""}${fmt(r.emptyZone.delta.triangles)} tris`).join("; "),
          "",
        ]
      : []),
    `Gates: empty ${GATES.emptyCalls ?? "off"} calls / ${GATES.emptyTriangles === null ? "off" : fmt(GATES.emptyTriangles)} tris; fight ${GATES.fightCalls ?? "off"} calls / ${GATES.fightTriangles === null ? "off" : fmt(GATES.fightTriangles)} tris / ${GATES.fightTextures ?? "off"} textures. Targets: empty ${TARGETS.emptyCalls} / ${fmt(TARGETS.emptyTriangles)}, fight ${TARGETS.fightCalls} / ${fmt(TARGETS.fightTriangles)}.`,
  ];
  console.log(lines.join("\n"));
}
if (errors.length) {
  console.error("page errors:\n  " + errors.join("\n  "));
  process.exit(1);
}
const over = results.flatMap(overBudget);
if (over.length) {
  console.error(over.join("\n"));
  process.exit(2);
}
console.error(`perf-budget: ${results.length} run(s) within every gate`);
