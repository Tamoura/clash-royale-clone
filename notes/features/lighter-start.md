# A lighter start download (round 10, track lighter-start)

Round 9 made the first download about 257 KB bigger (the main script went
from 1,336,273 to 1,566,327 bytes). This track wins it back without
changing what children see: the screens a child opens from Home load on
first use (dynamic `import()`), so the first download is what Home and the
first battle need. It is back under round 8's size: 1,332,318 bytes.

No battle rule changes: `git diff 81b23b6 -- src/game` and `-- server` are
empty, SIM_VERSION and PROTOCOL_VERSION stay 3. No new dependency. No new
saved key (nothing is stored by this change).

Status: done (see "How it was checked" for the gates and browser runs).

## What a family notices

Nothing, on purpose. Home, the first battle and every screen look and work
as before. Once Home is up, the screens that load on first use come in
quietly in idle time (never during a battle), so they open at once when
tapped. Only on a first visit with a very slow or broken connection can a
child tap a screen before it is in:

- it is still loading: taps are held at once (so a second tap never opens
  it twice) and after 0.3 s a small card shows the boot splash's moving
  bar and "Loading…" / "جارٍ التحميل…"; the screen opens when it is in;
- it cannot load (offline before the game was ready offline), or is still
  loading after 15 s: a kind message, "Oops! This part did not load" /
  "Check that the internet is on, then try again.", with **Try again** (the
  big button) and **Back**. Back leaves everything as it was; Try again
  loads it again. It is never an error page, and the slip goes in the
  local problem log (Settings > Help > Problem report), as `piece <name>`.
- a gift is never opened unseen: the gift reveal is loaded before the gift
  is paid; if it cannot load, the gift stays on the shelf for later.
- a first-time child's guided battle starts loading the moment the game
  opens, and the boot splash stays up until it is in, so the first battle
  starts as before (nothing in between).

Nothing changes for What's new: it is not on the What's new sheet (one line
per thing children notice; there is nothing to notice).

## How it works

- `src/app/lazy.ts`: a *piece* is one module loaded on first use. `now()` is
  the module once in (so a loaded piece opens at once, exactly as before:
  same call, same moment); `load()` loads it once, and a failed load is
  forgotten so the next try asks the network again (Chromium fetches a
  failed dynamic import again; checked). `warmPieces()` loads every piece
  quietly, one at a time in idle time, never while a battle is on screen,
  starting 2.5 s after boot; a piece that fails there is simply skipped.
- `src/app/pieces.ts`: the list of pieces, in warm-up order (likeliest
  first).
- `src/ui/pieceWait.ts`: `openPiece(piece, use)` (the wait and the kind
  message above), `lazyCall(piece, m => m.fn)` (a stand-in function, so the
  call sites stay as they were: `const openCardInfo = lazyCall(...)`),
  `pieceReady(piece)` (for a flow that must have the piece before it does
  anything: the gift reveal), and `warmUpPieces()`. A piece that lands after
  another screen took over (a battle started, an invite opened the lobby)
  does not open over it; Home drawn again under the wait is still Home.
- The offline store is unchanged: the build's service worker already
  precaches every file the build emits under `assets/` (the build fails if
  one is missing, `src/app/swStamp.ts`), so every piece is in it after the
  first visit, and an older page still finds its own files in its own
  build's cache (offline-and-boot notes). `src/app/pieces.test.ts` builds
  the game and checks the list against the files.

### The pieces (17 files, 3 KB to 55 KB each)

| Piece | Module | Light part kept in the start |
|---|---|---|
| card info | `ui/screens/cardInfo.ts` (+ `levelUp`, `cardRefs`) | `cardProgress.ts` (a tile's level and upgrade state) |
| deck editor | `ui/screens/deckPicker.ts` (+ `qr`) | `deckSlots.ts` (the 1 / 2 / 3 switcher on the Cards tab) |
| gift reveal | `ui/screens/chestReveal.ts` (+ `deckSwap`) | `rewardFeel.ts` (stings, buzz, rarity words) |
| settings | `ui/screens/settings.ts` + the Grown-ups corner (`grownUps.ts`, its privacy words `grownUpsWords.ts`, `problemReport.ts`) | `digitOptions.ts`, `grownUpRows.ts` (the corner's row registry) |
| adventure | `ui/screens/adventure.ts` | `adventureTile.ts` (Trail tile, mark words, flyer tip) |
| banners | `ui/screens/fourBanners.ts` | `fourBannersTile.ts` (tile, words, next battle) |
| challenges | `ui/screens/challenges.ts` (attack puzzles and challenges) | |
| watch | `ui/screens/watch.ts` + the show-me clips (`content/clips*`) | `ui/watchAgain.ts` (results card, clip banner) |
| family | `ui/screens/family.ts` | `ui/familyWire.ts` (hooks, results card, Play again) |
| trophy trail | `ui/screens/road.ts` | `roadTile.ts` (the Trail card) |
| party modes | `ui/screens/partyModes.ts` | `partyTile.ts` (the tile's NEW) |
| draft | `ui/screens/draft.ts` | |
| saves | `ui/screens/saveSheet.ts` | `saveWords.ts` (flag, error words, Load picture) |
| keep safe | `ui/screens/keepSafeSheet.ts` | |
| studio | `ui/screens/studio.ts` | |
| lobby | `ui/screens/lobby.ts` + the friend-game machinery (`net/session`, `roomClient`, `lockstep`, `validate`, `ui/onlineOverlay`, via `match/onlineKit.ts`) | `match/online.ts` stays (it only makes a session once the lobby handed it the machinery) |
| tutorial | `ui/tutorialOverlay.ts` (+ `teachWords`, `cardGender`) | `handArt.ts` (the glove the gift shelf points with) |

Each heavy module re-exports its moved light parts, so tests and other
code that import them from the old place still work.

### What stays in the start, and why

- **What's new** (`ui/whatsNew.ts`): it is the first screen after every
  update for a returning child (it opens over Home at once).
- **Who is playing?** (`ui/screens/players.ts`): the first screen on a
  tablet with two or more players.
- **The edition gate** (`ui/screens/editionGate.ts`): the first screen on a
  first visit.
- Home's own tabs (Battle setup's chips, the Crown Pass track, the wardrobe
  entry, the collection): drawn the moment a tab is tapped.
- The results tunes (`audio/music.ts`, about 2 KB of notes): they play the
  moment a battle ends; loading them later could mean a silent result for
  almost no gain.
- Everything the arena and the first battle draw (three.js, the scene, the
  troops, the sounds).

### Nothing starts in a different order

Moving a module out of the start can change the order the rest starts in
(Rollup runs modules in import order), and with it the order of hooks,
results cards and styles. Where a moved module was the first to bring
something into the start, the importer keeps bare imports of those
modules, in the same order, with a comment (`main.ts`, `frame.ts`,
`collection.ts`, `chests.ts`, `players.ts`, `rewardsWire.ts`,
`fourBannersWire.ts`, `online.ts`). Checked on every step by a scratch tool
that compares the start's module order with ddbfdfe's: the same 311
modules run in the same order (only the 15 new light files are new), and
the built stylesheet is byte for byte ddbfdfe's apart from the wait card's
rules.

### For whoever merges round 10 (important)

The tracks built beside this one import some light parts from the old,
heavy modules. That compiles (the heavy modules re-export them) but puts
the whole screen back in the start. `src/app/pieces.test.ts` fails and
names the import to change. Known ones:

- `src/ui/readAloudWire.ts` (read-aloud) and `src/ui/helperWire.ts`
  (helper): `registerGrownUpRows` from `./screens/grownUps` → import it from
  `./grownUpRows`.
- `src/ui/readAloudWire.ts`: `badgeName` from `./screens/players` (players
  stays in the start, so this one is fine).
- rough-spots added a NEW badge to `adventureTile()`: that function now
  lives in `src/ui/screens/adventureTile.ts` (port its two lines there,
  with its `tileIsNew` / `quietNewBadge` imports).
- read-aloud's speaker button in the Adventure screen (`stopRow`), card
  info, challenges, the tutorial and the gift reveal: those stay in their
  (now lazy) modules; no change needed.
- A new eager import of any piece module, or a piece importing a
  stylesheet no start module imports, fails the same test (one stylesheet).
- Any merge that touches the bare "same order" imports: run the full test
  suite; the order itself is checked by hand with the scratch tool (not in
  the repo).

## Numbers

Shipped build (`npm run build:all`), bytes; gzip -9 in brackets. ddbfdfe
built the same way on this machine.

| | ddbfdfe | this branch | change |
|---|---|---|---|
| main script | 1,566,327 (540,412) | 1,332,318 (466,311) | −234,009 (−74,101) |
| the first screen's files (page, main, three.js, stylesheet) | 2,504,224 (762,189) | 2,271,337 (688,257) | −232,887 (−73,932) |
| stylesheet | 304,761 | 305,883 | +1,122 (the wait card) |
| all JavaScript (every file) | 2,311,823 (737,533) | 2,327,690 (757,296) | +15,867 (the split's small overhead) |
| dist (files) | 3,658,633 (30) | 3,676,165 (48) | +17,532 |

Round 8's main script was 1,336,273: the start is back under it.

TIME_TO_HOME_TABLE

## How it was checked

HOW_CHECKED

## Arabic checklist (for the family's native reader)

- **جارٍ التحميل…** ("Loading…"), on the short wait card. Chosen because it
  is the usual phrase children see in Arabic apps. Alternatives: «لحظة من
  فضلك…» ("one moment, please"), «يُحمَّل الآن…».
- **عذرًا! لم يُحمَّل هذا الجزء** ("Oops! This part did not load"), the
  kind message's title. «عذرًا!» matches the game's other kind messages (the
  Oops card, the no-3D card). Alternatives: «عذرًا! تعذّر تحميل هذا الجزء»,
  «لم يصل هذا الجزء بعد».
- **تأكَّد أن الإنترنت يعمل، ثم حاول مرة أخرى.** ("Check that the internet
  is on, then try again."). Alternatives: «تأكّد من اتصال الإنترنت، ثم
  حاول مجددًا.»
- **حاول مجددًا** ("Try again"), the same words the Adventure screen uses
  (`TRY_AGAIN`); **رجوع** ("Back"), the same as every Back button.
