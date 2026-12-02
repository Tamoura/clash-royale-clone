# Banner Lanes

Banner Lanes (درب الرايات in the Golden Age edition) is a free, ad-free
browser 3D lane-battle card game for kids, an original game by Pebble Kite
Games, built with TypeScript + Three.js. The repository, its web addresses
and the Render service keep the project's first name, clash-royale-clone,
so saved progress and links keep working. You play against an AI bot in a
3-minute, two-lane tower-defense battle, with fully synthesized sound. The
art is procedural low-poly work of our own plus a CC0 character cast (see
[Assets and licences](#assets-and-licences)); the audio is Web Audio
synthesis. No third-party game assets are used.

## Gameplay

- One arena: two lanes, a river, two bridges.
- Each side has 2 side towers and 1 King tower (the King sleeps until
  damaged or a side tower falls, and wakes with a war-horn, shockwave and
  screen shake). Towers show a live numeric HP readout and collapse into
  rubble with a camera shake when they fall.
- Sparks fill up over time (max 10, Double Sparks in the last 60 s); every
  card costs some.
- About forty cards to collect and a 4-card rotating hand. In the
  Classic edition: Knight, Archers, Firecracker, Arrow Mage, Giant,
  Musketeer, Little Steel Guard, Steel Guard, Skeletons, Wizard, Witch,
  Boar Rider, Balloon, Baby Dragon, Gargoyles, Imps, Bats, Valkyrie, Prince,
  Thunder Knight, Lightning Wizard, Cannon Giant, Axe Bearer, Bone Swarm,
  Bone Barrel, Cannon, Tombstone, Spark Well, Fireball, Arrows, Zap, Rage,
  Freeze and more. The Golden Age edition gives the same cards
  Islamic-history names and looks.
- Lane-battle mechanics: flying units (straight paths, only air-targeters
  can hit them), splash damage, the Prince's charge (2x damage after a
  run-up), deployable buildings that decay and bait building-seekers, a 1 s
  deploy freeze, spawner troops (the Witch summons skeleton waves),
  river-jumpers (the Boar Rider skips the bridges), bursts on falling (the
  Balloon blasts its killers), stuns (Zap roots everything it hits), rage
  zones (friendly troops move and attack faster), piercing shots (the Arrow
  Mage's arrow damages everything in a line), recoil (the Firecracker kicks
  herself backward after each shot), target persistence (an engaged
  attacker keeps hammering its current foe instead of chasing a newly
  deployed nearer one), and spells dealing reduced damage to towers.
- Destroy the enemy King tower for an instant win, otherwise most crowns
  when the clock runs out (sudden-death overtime on a tie, then a
  lowest-tower-HP tiebreak). The result screen shows damage dealt and
  Sparks spent per side.
- The opponent is a Sparks-aware AI bot: it holds spells for clusters worth
  more than they cost, defends with troops that can actually hit the
  invader (air-targeters vs flyers, never building-seekers), and saves
  Sparks when it has no good answer.
- The battle simulation keeps its canonical card names and calls Sparks
  "elixir" in code (`src/game/` is pinned by its tests); names on screen
  come from the display layer (`src/render/cardNames.ts`).

## Stack

- TypeScript, Vite (dev server on port **3101**), Vitest for tests,
  Three.js for rendering, Web Audio for synthesized SFX/music (the
  battle tune speeds up and gains percussion in Double Sparks and
  overtime).
- Game simulation is pure, deterministic, and fully unit-tested
  (`src/game/`); the 3D renderer, DOM HUD, and audio (`src/render3d/`,
  `src/audio/`, `src/main.ts`) are a thin shell driven by the sim's
  event stream.

## Development

```sh
npm install
npm run dev      # http://localhost:3101
npm test         # run the simulation test suite
npm run build    # typecheck + production build
npm run perf:budget  # draw-call, triangle and texture gates, both editions, phone and desktop (needs Chromium)
```

## Play a friend on your Wi-Fi (1v1)

```sh
npm run play     # starts the game + a small relay, prints a link to share
```

Open the printed `http://<your-ip>:3101` link on each device (same Wi-Fi),
then tap the sliders row under **Battle** → **Play online** → **Play a friend**.
One player taps **Create a game** and reads the code aloud; the other types it
in and taps **Join**. The player who made the game then sees "Someone joined:
Brave Lion 12. Let them in?" and taps **Let them in** (or **Not now**); the
match starts only on a yes. If **Play online** is greyed out, take the Champion
out of your deck (it is for bot battles only). Online play is friends-only:
there is no matching with strangers, only room codes (a word plus three
digits, like `LION042`) shared with people you know. In friend games each
player shows as their crest and a nickname from a list ("Brave Lion 12", or
its Arabic twin in the Golden Age); the name typed in Profile never leaves
the tablet.

Both devices run the identical, fully-deterministic simulation in lockstep —
the relay (`server/relay.ts`) only forwards each player's deploys, never the
game state. See `notes/features/online-1v1.md` for the design.

## Play online: one click on Render (easiest)

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/tamoura/clash-royale-clone/tree/claude/game-visuals-character-balance-w122wb)

Sign up at Render with GitHub, click the button, and wait for the build. You get
one free address (`https://<name>.onrender.com`) that serves the game *and* the
online server: both kids open it and tap the sliders row under **Battle** →
**Play online** → **Play a friend**. Steps, the free-plan sleep, and what to do
if the button cannot find `render.yaml`:
[docs/deploy-multiplayer.md](docs/deploy-multiplayer.md#easiest-one-click-on-render).

On any other Node host (or your own computer) it is the same two steps:

```sh
npm ci --include=dev && npm run build:all   # the game + the relay bundle
npm start                                   # both on $PORT (default 3110)
```

It only lets in pages from its own address; add others with `ALLOWED_ORIGINS`.

## Other ways to play online

To keep the game on GitHub Pages and run only the relay elsewhere:

```sh
npm run build:relay   # bundle the relay into dist-server/relay.mjs
npm run relay:prod    # run it, relay only (or deploy the Dockerfile / fly.toml)
```

[docs/deploy-multiplayer.md](docs/deploy-multiplayer.md) walks through it
step by step. It covers a free 5-minute test through a Cloudflare tunnel, a
permanent Fly.io deploy, wiring GitHub Pages with the `RELAY_URL` variable,
and troubleshooting. `node tools/relay-smoke.mjs wss://<relay>/ws` checks a
running relay end to end.

## Keeping progress safe (save codes)

Progress lives in the browser, per web address: the Render address and the
GitHub Pages address (`https://tamoura.github.io/clash-royale-clone/`) each
keep their own. **Settings → Backup & move** copies a save code (or saves a
`banner-lanes-save-<date>.txt` file; files saved before the rename as
`crown-rush-save-<date>.txt` still load) and loads one on the other address or a
new tablet, with a summary to check first and an undo. On an iPhone or iPad
the Home Screen icon keeps its own save too, so copy the code in Safari
first. Nothing is sent to any server. See [docs/deploy-multiplayer.md](docs/deploy-multiplayer.md#easiest-one-click-on-render)
("Two addresses, two saves") and `notes/features/save-backup.md`.

## Assets and licences

- **Characters**: every humanoid card and the tower crews are built from the
  CC0 [KayKit Adventurers](https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0)
  and [KayKit Skeletons](https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Skeletons-1.0)
  character packs 1.0 by Kay Lousberg, packed by `tools/troop-pack.mjs` into
  `public/models/troops/` (about 0.8 MB, loaded at boot and precached by the
  service worker). Each card is a variant baked at run time: hats, capes,
  weapons, palette and a Golden Age overlay on the same rigs. Sources, commits
  and SHA-256 hashes are in that folder's `CREDITS.txt`.
- **Everything else is procedural**: towers, ground, river and bridges, the
  tournament court and its crowd, creatures, mounts, card buildings and every
  effect are built in code (`src/render3d/`).
- **Fonts**: Lilita One and Baloo Bhaijaan 2 (SIL OFL 1.1) for headings, Atkinson Hyperlegible and a lighter Baloo Bhaijaan 2 (SIL OFL 1.1) for sentences, from `@fontsource`.
- **Libraries**: three.js and its meshopt decoder (MIT); `ws` for the relay (MIT).
- The full list, with versions and hashes, is in
  [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). Every folder under
  `public/models/` must carry a `CREDITS.txt` with the source URL, version,
  licence and SHA-256 of what was read; only CC0 packs and our own procedural
  art go in. The art direction behind the look is in
  `notes/features/art-direction-2026-11.md`.
- Dev A/B: `?troops=rigs` (dev server only) plays a battle with the
  procedural roster instead of the cast.

## Project conventions

- TDD (red-green-refactor); simulation logic never touches the DOM.
- Feature notes live in `notes/features/`.
