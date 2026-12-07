# Round 10 integration

Branch `r10/integrate`, from ddbfdfe (rounds 1 to 9, the published build).
Each track's own notes stay the record of what it built: `read-aloud.md`
(S53), `helper.md` (S55), `art-and-names.md`, `rough-spots.md`,
`lighter-start.md`.

Status: done. Merged, seams made whole with tests, full gates green, the
browser checks and the production smoke done in both editions at three
sizes (see "How it was checked"). "Still open" lists what is left for the
owner or a later round.

Nothing here changes a battle: `git diff 81b23b6 -- src/game` and
`-- server` are empty, SIM_VERSION 3, PROTOCOL_VERSION 3, nothing under
`src/net` changed since ddbfdfe, and the relay bundle is byte for byte the
one ddbfdfe builds.

## What children will notice (both editions unless named)

- What's new for round 10 (one sheet, once): the Golden Age's new names
  (حامل البندقية، فارس الرعد، بساتين الرمّان), the new Sparks picture,
  healing hearts and dizzy swirls in battle, and each edition's own new look
  (the Golden Age's bow lady; Classic's Gatekeepers in the new places).
- No star, sparkle, crescent or cross is drawn anywhere (art-and-names).
- The rough spots smoothed: the start card, the break reminder, the
  opponent's name, the guided battle's coach, the room labels, titles, the
  tablet's Home, the replay pill, the 44 px chat bubble and its tray, the
  clip tip, and a quiet NEW on the Adventure, Family turns and Watch again
  tiles until each is first opened (rough-spots).
- Screens that load when first opened, with a "Loading…" card or a kind
  message if they cannot (lighter-start). Nothing else changes.
- Only once a grown-up turns them on: speaker buttons that read the words
  on screen (read-aloud), and the Helper with Slower pace in battles
  against the computer (helper).

## What grown-ups will notice

- The Grown-ups corner ends with two rows for the player playing now: Read
  aloud (Off / Tap to hear / Auto), then Helper and slower pace (Allowed for
  this player). With two players or more, both rows say whose setting it is
  the same way, with the badge.
- The For grown-ups card names both: "Here in the corner, for each player:
  read-aloud, and a Helper and slower pace in games against the computer."
- Bring back keeps the last three removed players; the privacy page opens
  offline, from the corner too (rough-spots; the fix pass made the corner's
  row open the kept page).
- New tablet keys, each player's own, never in a save code:
  `cr-clone-read-aloud`, `cr-clone-helper`, `cr-clone-tiles-seen`.

## The merges, in order

1. `r10/read-aloud` (abacd7c): no conflicts.
2. `r10/helper` (a24203a): one conflict, `src/meta/saveKeys.ts`: both new
   keys kept.
3. `r10/art-and-names` (6f91ddc): one conflict, `src/ui/ornaments.test.ts`:
   both kept (the Helper's hand and crest checks, and the round 10 star,
   sparkle and cross guards).
4. `r10/rough-spots` (0112f38): conflicts in `src/ui/adventureWire.ts` and
   `src/ui/screens/adventure.ts`. A beaten Gatekeeper's results card keeps
   rough-spots' layout (the new look's line moved up beside the portrait,
   under the name) and read-aloud's speaker, which reads the card in the
   order the eye now meets it: "You beat Hazel!", the name, "A new look for
   your towers!", the look's chip, where to find it. The Adventure screen
   imports both read-aloud's speaker and the NEW mark's calls.
5. `r10/lighter-start` (5c89e36): conflicts in `src/main.ts` (the Watch
   screen opened through its piece, and the Helper's state, both kept),
   `src/ui/adventureWire.ts` (read-aloud's speaker import, and the light
   `adventureTile.ts` for the flyer tip and mark words),
   `src/ui/screens/adventure.ts` (the tile moved out to `adventureTile.ts`)
   and `src/ui/screens/home.ts` (Party modes through its piece, and the NEW
   mark's `tileIsNew`). Following lighter-start's merge notes: rough-spots'
   quiet NEW on the Adventure tile moved into
   `src/ui/screens/adventureTile.ts` (the tile lives in the start; the
   screen loads on first use), and read-aloud's and the Helper's corner rows
   import `registerGrownUpRows` from the light `src/ui/grownUpRows.ts`, so
   the corner stays out of the start download (`src/app/pieces.test.ts`
   checks a real build).

## Seams made whole (each with tests)

- **One What's new sheet for round 10, both editions** (`src/ui/whatsNew.ts`,
  update `2026-12-round-10`). Golden Age: a row "New names" («أسماء جديدة»:
  حامل البندقية، فارس الرعد، بساتين الرمّان), then three small tiles: the new
  Sparks picture, "Healing hearts, dizzy swirls" («قلوب الشفاء ودوّامات
  الدُّوار», a heal's heart beside a stunned troop's swirl), and the bow
  lady's new look («صاحبة القوس بحلّة جديدة», her own card picture, kept
  inside its tile). Classic: three tiles: the new Sparks picture, the hearts
  and swirls, and "Gatekeepers in the new places" (Hazel's portrait at her
  lighthouse). It fits one screen with no scrolling at 390x844, at 320x640
  with the biggest text and at 1024x768, in both editions. Read-aloud and
  the Helper are not on it, on purpose: both are off until a grown-up turns
  them on, so a child would read about something they cannot use and ask
  for it; grown-ups find both in the corner and on the For grown-ups card.
  The lighter start and the rough spots have nothing new to find; the quiet
  NEW marks say themselves. Tests: `whatsNew.test.ts` (each edition's rows
  and tiles, words, pictures, never the retired names, no word about
  read-aloud or the Helper, the bow lady's picture inside its tile),
  `readAloudScreens.test.ts` (the one speaker reads the title and every
  item).
- **Read-aloud reads the new names**: card info in the Golden Age reads
  «حامل البندقية» and «فارس الرعد»; What's new reads them and «بساتين
  الرمّان»; the Adventure Trail's gate reads "Gatekeeper: Hazel, the
  Lighthouse Keeper"; none of the retired names is ever read. Tests:
  `readAloudScreens.test.ts` ("round 10 together"). In the browser, the
  Gatekeeper's start card read "Hazel, the Lighthouse Keeper" and «سامي،
  مزارع النخيل».
- **Speakers, the Helper's hand and the rough spots' fixes do not cover
  each other.** Measured in a Gatekeeper's trail battle with read-aloud on
  and the Helper allowed, both editions, at 390x844, 320x640 with the
  biggest text and 1024x768: the start card (where rough spots moved it)
  with its speaker inside it, every tower's health number, the Helper's
  sign, its hand over a card, the 44 px chat bubble and its open tray:
  nothing overlaps. One overlap was found and fixed: on phones the Helper's
  sign (both words, 172-175 px wide at 390 px) touched the King's health
  number (which starts at 163-169 px); it was the same on the helper
  branch alone. Under 430 px, Slower pace now shows its turtle alone (the
  Helper keeps its word), so the sign ends at 128-139 px
  (`src/ui/styles/helper.css`, test in `helperSetup.test.ts`).
- **Lazily loaded screens keep their speakers and NEW marks**: card info,
  Challenges and the Adventure loaded through their pieces each bring their
  speakers (`readAloudScreens.test.ts`); the Adventure tile (in the start)
  shows its quiet NEW until the screen, loaded through its piece, opens
  (`screens/adventure.test.ts`); Family turns' and Watch again's tiles are
  Home's own (`homeTabs.test.ts`).
- **The Helper is absent wherever it does not fit, lazily loaded screens
  included** (`src/match/assistWiring.test.ts`): main.ts arms it in one
  place (`armAssist`, inside `announceMatchStart`) from the flags each start
  path sets first (a replay or clip: watching; a Family turn and Teach a
  grown-up: guest battles; the guided battle: the tutorial challenge; a
  friend game's start clears it); no lazily loaded screen imports the
  Helper, and only main.ts makes one. In the browser, with the Helper
  allowed and on: the guided battle, a Family turn, Teach a grown-up and a
  show-me clip had neither; an attack puzzle only Slower pace; Four Banners,
  a trail battle and a trophy battle both; friend games neither.
- **The Grown-ups corner**: Read aloud, then "Helper and slower pace", side
  by side at the end of the corner (main.ts installs the Helper's row right
  after Read aloud's). With two players or more both name the player the
  same way, with the badge: "For the player playing now: Lion" («للاعب الذي
  يلعب الآن: أسد», `src/ui/playerNow.ts`); the Helper's row said "Player:
  Lion" before. With one player neither does. Tests:
  `round10Corner.test.ts`, `helperSetup.test.ts`, `grownUps.test.ts`.
- **Each new per-player setting is registered and stays with its player**
  (`src/meta/roundTenKeys.test.ts`): `cr-clone-read-aloud`,
  `cr-clone-helper` and `cr-clone-tiles-seen` are tablet keys kept for each
  player; switching players keeps each one's own (a new player starts with
  read-aloud off, the Helper not allowed and every NEW mark showing); a save
  code carries none of them.
- **The star guard** also reads the Helper's hand and crest and What's
  new's swirl (`ornaments.test.ts`).

## Choices made (and why)

- What's new leaves out read-aloud and the Helper (the owner's rule: off
  until a grown-up turns them on; a line would make a child ask for them).
- The corner's order: Read aloud first (it helps on every screen), then the
  Helper (battles only); one shared way of saying whose setting it is.
- On phones the Helper keeps its word and Slower pace shows its turtle: the
  word "Helper" is the one a child needs to see; the turtle already means
  slow in the game (card info's slow decks).
- The For grown-ups card's settings line names both new rows, so a parent
  knows they exist without hunting through the corner.

## For the family's Arabic reader (new in integration)

- «قلوب الشفاء ودوّامات الدُّوار» (What's new tile: "Healing hearts, dizzy
  swirls"). الدُّوار carries its damma so it never reads as دوّار
  (spinning). Alternatives: «قلوب للشفاء ودوّامات للدوخة», «قلوب الشفاء
  ودوائر الدوخة».
- «صاحبة القوس بحلّة جديدة» (What's new tile: the bow lady's new look).
  Alternatives: «مظهر جديد لصاحبة القوس», «زيّ جديد لصاحبة القوس».
- «حرّاس البوابات في الأماكن الجديدة» (Classic only, never shown; kept as
  every line has both).
- «للاعب الذي يلعب الآن:» now also heads the Helper's row (it was
  «اللاعب:»), the same words as Read aloud's row (read-aloud's checklist).
- For grown-ups card: «وهنا في ركن الكبار، لكل لاعب: القراءة بصوت عالٍ،
  والمساعد والسرعة الأبطأ في المعارك ضد الكمبيوتر.» Alternative: «وفي ركن
  الكبار هذا، لكل لاعب: …».

Every other Arabic word of round 10 is on the tracks' own checklists
(`read-aloud.md`, `helper.md`, `art-and-names.md`, `rough-spots.md`,
`lighter-start.md`).

## Waits for round 11 (the rules release)

From art-and-names (src/game is locked this round; children never see
these, because the UI gives its own lines):

- `src/game/tutorial.ts` (lines ~122 and ~147): the guided battle's defend
  and spell lines still say الإنكشاري.
- `src/game/challenges.ts` (mega-drop `blurbAr`, ~line 212) and
  `src/game/challenges.test.ts` (line 59): the Thunder Drop challenge's line
  still says أمير المماليك; change both together.

## How it was checked

All servers ran on this run's ports (5691 to 5696) and were stopped by
their process numbers.

**Gates** (in the worktree):

- `npx tsc --noEmit`: clean.
- `npx vitest run`: 357 files, 5,195 tests, all passing, exit 0, no
  "Unhandled" (ddbfdfe: 335 files, 4,941), on the final code. The guards ran inside it (i18n
  lint, tiny text, words per line, old names, ornaments, links out, the
  online switch's source guard, the save-key registry scan, the brand
  test), and so did the replay fixtures (the real tapes from 81b23b6 and
  ddbfdfe's round, and the helper's helped tape).
- `npm run build:all`: passes; no test hooks in the shipped files.
- `npm audit`: 0 vulnerabilities.
- `git diff 81b23b6 -- src/game` and `-- server`: empty. SIM_VERSION 3,
  PROTOCOL_VERSION 3; nothing under `src/net` changed.
- The speed check, `tools/perf-budget.mjs --matrix` (what `npm run
  perf:budget` runs) pointed with `--url` at this branch's hook build on
  port 5691 (the npm script opens its own server on port 3198, outside
  this run's range): 26 runs within every gate. Classic 390x844@2: 95
  calls / 254,568 triangles empty, 174 / 637,752 fight; Golden Age: 92 /
  251,740, 184 / 673,420. Four empty boards are over the 260,000 target
  (Classic ice and snow, both editions at 1440x900) but under the 300,000
  gate, as on the tracks.
- Shipped size: the main script is 1,367,175 bytes (gzip -9 479,057):
  199 KB under ddbfdfe's 1,566,327 and 35 KB over lighter-start's own
  1,332,302 (read-aloud, the Helper and the art are in the start). The
  stylesheet is 312,794 bytes; 33 files in `assets/`.

**Browser checks** (a hook build of this branch on the production relay,
port 5691; a hook build of ddbfdfe on 5692; every screenshot looked at):

- The battle seams above, both editions at three sizes (`battle.cjs`).
- What's new (fits, the speaker reads the title and every item with the
  edition's tablet voice) and the corner's two rows with two players
  (`screens.cjs`), both editions at three sizes.
- The Helper in every kind of battle (`kinds.cjs`): Classic 390x844 and the
  Golden Age at 320x640 with the biggest text.
- Friend games through one relay (a test proxy sends a ddbfdfe page's
  connection to this build's relay): this build hosting in the Golden Age
  with ddbfdfe joining in Classic, and ddbfdfe hosting with this build
  joining. Both reached the battle, the clocks moved together (288-299
  steps in 12 s), the sync checks agreed (9 and 9), both played a card,
  with read-aloud on Auto and the Helper allowed on both players: no
  Helper, no sign, no speaker and no words read on either side. (On this
  build's first tap the tablet's voice is opened with an empty line, at no
  volume: that is read-aloud's unlock for tablets that only speak after a
  tap, not words.)

**Production smoke** (the shipped build, `npm run build:all`, on the
production relay, port 5695; ddbfdfe's shipped build on 5696; real touches,
no test hooks):

- A brand-new player, both editions, at 390x844, 320x640 with the biggest
  text and 1024x768: the edition gate, the guided battle played through by
  taps to its victory and Home, with read-aloud off (no speaker, nothing
  read). With read-aloud turned on by a grown-up (the child skips the
  guided battle; Settings, the Grown-ups corner, the 3-second hold, Read
  aloud: Auto; Settings, Replay the tutorial): the guided battle again, its
  first lesson read by itself, every lesson read as it showed (11 lines),
  only by the edition's tablet voice, then Home. (A stand-in tablet voice:
  headless Chromium has none.)
- A returning player on a real ddbfdfe save (made on ddbfdfe's shipped
  build: the edition, the guided battle skipped, a trophy battle by touches
  and forfeited, Home; then its whole storage opened on this build), both
  editions at three sizes: round 10's What's new (Classic three tiles, the
  Golden Age the names row and three tiles), trophies and gold kept, the
  quiet NEW on the Adventure, Family turns and Watch again tiles (Watch
  again's gone after one visit), no speaker anywhere and no Helper in
  Battle setup. (After the guided battle is skipped, a "new thing" moment
  covers Home until a first tap, on ddbfdfe and on this build alike: as
  designed, not a change.)
- A grown-up allows the Helper (corner, hold, the switch); Battle setup
  shows Helper and Slower pace, both on; a trophy battle has the sign, its
  clock ran 9 s in 12 s (three quarters) in every run, and the Helper's
  hand came over a card as an enemy crossed (phone and tablet; at 320 px
  the computer did not cross within the minute watched, and the hand there
  was checked in the hook build with an enemy sent over); an attack puzzle
  had Slower pace only; a trail battle and Four Banners both; a Family turn
  and a show-me clip neither (the clip at normal speed: 8 s in 8.1-8.3 s).
  Both editions at 390x844, 320x640 with the biggest text and 1024x768.
- Offline (Classic 390x844 and 1024x768, the Golden Age 390x844 and 320x640
  with the biggest text): the first visit online until the worker held all
  33 files, then the network off and the page opened again: Home and every
  screen that loads on first use opened from the offline store (card info, the deck
  editor, the Studio, Play a friend, Settings, the Grown-ups corner, Load a
  save, the Adventure, Four Banners, Challenges, Party modes, Draft, Family
  turns, Watch again, the Trophy Trail, and the guided battle again), no
  failed request, no kind message.
- After the last fix (the bow lady's tile) the shipped build was built
  again and rechecked: the returning player at 320 px and the guided battle
  with read-aloud in the Golden Age.
- No page errors and no console errors in any run.

**Owner pictures** (deviceScaleFactor 2), in the round's scratch folder
`r10/int/owner/`: What's new in each edition, the Grown-ups corner's two
rows in each edition, a Gatekeeper's start card with its speaker beside the
Helper's sign in each edition, and the Helper's hand over a card in each
edition.

## Review fixes (after the round 10 review)

Four reviews looked at the integrated build: a child's eye, engineering,
the Golden Age, and safety and fairness. Every major finding and every
cheap, safe minor one is fixed below, each with a test that fails without
the fix (checked by undoing each fix once). Nothing here changes a battle:
`git diff 81b23b6 -- src/game` and `-- server` stay empty.

**Read-aloud** (both editions)

- KE10-1: the battle help card that stops a solo battle ("New! Skeletons /
  Beat it with: Arrows / OK!", a held enemy's card, the King tip) has a
  speaker beside the name (or at the King tip's end) that reads "New!", the
  name and "Beat it with:" and its card; with Auto it is read as the card
  opens (the battle waits, so nothing is missed) and the reading stops when
  the card goes. The King tip on a won battle's results has its speaker
  beside "Coach tip", like the lost battle's tip; with Auto it is read too,
  unless that battle's own coach tip is being read (it is about that
  battle). Tests: `readAloudScreens.test.ts` ("the battle help card and the
  King tip").
- KE10-3: Battle setup's "Help in battle" group has one speaker in its
  heading that reads the title, then each switch's name and line. Tests:
  `readAloudScreens.test.ts`.
- KE10-4 (owner's choice, built as the card suggested): each Watch again
  show-me clip row has a speaker at its title's end that reads the title and
  its line. Family turns, the break reminder and the kind "did not load"
  message stay without one (the idea card's list; they are not lessons).
- ENG-2: tests that a hidden tab or a closing page stops a reading at once
  (a reading started by itself with no line tied to it) and the music comes
  back up (`readAloudWire.test.ts`).
- ENG-6: in a friend game's battle a tap sends nothing to the voice, not
  even the silent first-tap line; the first tap after it does.

**The Helper** (both editions)

- KE10-2: when the child picks up the very card the Helper is showing, the
  Helper puts it away and rests its 2 seconds before it shows another, so
  the child plays first (`helper.test.ts`). Its sign on a card is no longer
  a loose white pointing glove and a glow (the guided battle's "tap this
  card"): it is the Helper's own teal crest as a small badge on the card's
  top corner, growing to full size over its second, and a thin teal frame
  (`helperSetup.test.ts`, `ornaments.test.ts`). Watch again is untouched: the
  Helper's plays are on the tape like taps.
- SF-1: turning "Allowed for this player" on asks the door-that-matters
  check (two sums right in a row, no hold), as removing a player does; the
  corner closes for it and opens again after. Turning it off asks nothing
  (`helperSetup.test.ts`).
- SF-5: the corner line is neutral: "For a child who wants a hand, in games
  against the computer." (it said "For the youngest").
- ENG-1: source checks in `assistWiring.test.ts` keep the Helper's links into
  the battle loop: its move played like a tap and taped at the same step,
  the loop telling it what the child touches, its place in the else-chain
  before the sim step, the clock through `clockRate`, the child's own plays
  telling it to step back, and every solo start counting steps from 0. Each
  of the review's five breaks now fails a test. A second helped tape, kept on
  the integrated build by the engineering review (12 taps, 15 Helper plays,
  Slower pace), plays back exactly (`fixtures/tape-helped-r10-integrated.json`,
  `helperTape.test.ts`).

**The Golden Age's look**

- GA-1: every Golden woman wears a full head cover in the backup figures too
  (the bow princess, the archers, the swordswoman, the firecracker, the war
  drummer, the tower princess and the duchess): a shell round the sides and
  back of the head open only at the face, a collar onto the shoulders, a cap
  unless a turban sits on top, each in her modelled cover's colour, and no
  hair under any of them. The bow princess also wears her modelled violet
  robe and gold crown. Test: `goldenWomenCover.test.ts` (no hair part by name
  or colour, cloth over the top, sides and back down to the jaw, each her
  own colour). Classic is unchanged (the firecracker keeps her ponytail
  there, `characters3d.test.ts`).
- GA-1 (second half): a new player's first guided battle waits for the
  modelled characters: the boot splash and that first battle start wait up
  to 10 s for the character pack (FIRST_CAST_WAIT_MS; it took about 6 s
  after the edition pick's reload), every later start keeps the 3 s wait.
  Both editions (the first battle should look like every later one). Test:
  `app/firstBattleCast.test.ts`.
- GA-2: What's new's "A new look for the Bow Lady" and "New names" pictures
  wait a moment for the modelled characters (up to 2.5 s, then the simpler
  figure) and are drawn again the moment the pack lands while the sheet is
  up (a new `castArrived` hook, after the old portraits are dropped). Tests:
  `whatsNew.test.ts`.
- GA-3: the Musket Bearer wears a cream turban with a gold jewel on a team
  middle roll, in both the modelled and the backup figure (the tall white
  felt hat is gone). Tests: `goldenOutfits.test.ts`, `characters3d.test.ts`.
- KE10-8: electric bursts (Zap, a broken war machine) and the older spark
  spray at a bolt's end or a tower's fall throw round beads and round hot
  dots, never thin streaks out of one point (`fx.test.ts`).

**Words**

- GA-4: «انضمت بطاقة … إلى تشكيلتك» (the verb agrees with بطاقة for every
  name), «لم تجدها بعد» for "Not found yet" (card info and the collection);
  guards in `arabicWording.test.ts`.
- KE10-6: the guided battle's nudges name the card after the glowing card,
  as Teach a grown-up does: «ليست هذه. استخدم البطاقة المضيئة: فارس!»,
  «اضغط على البطاقة المضيئة: فارس، ثم على البقعة!».
- KE10-9: Classic's What's new tile says "Gatekeepers have new jobs" (each
  title now fits its place).
- SF-3: the corner's read-aloud line says exactly what the game can know:
  "The game uses only a voice the tablet says works without the internet.
  To check, tap the speaker in flight mode."
- KE10-5: the For grown-ups card ends "To hear the first lessons read aloud,
  turn read-aloud on, then use Settings, Replay the tutorial." (the guided
  battle comes before the corner can be opened).

**Grown-ups corner and loading**

- SF-2: offline, the corner's Privacy page row asks the same two sums and
  opens the kept page from the offline store; the "needs the internet"
  toast shows only when the page is not kept (`grownUpsCorner.test.ts`).
- ENG-3: tests for a load that fails after the child moved to another
  screen (no message, `dropped` runs) and for the warm-up stopping when the
  page goes away mid-way (`pieceWait.test.ts`, `lazy.test.ts`).
- ENG-4: a solo battle under the kind "did not load" message waits (a
  sim hold), so a new player's guided battle whose file failed no longer
  runs its clock, empty, under it.
- GA-7 tidy-ups: the never-shown tower-fall list (with its crossed-swords
  emoji) is gone from main.ts (the emoji baseline lowered); the read-aloud
  notes use the Lighthouse Keeper title.

**Left, and why**

- ENG-4's other half (fetch the guided battle's file earlier with a
  modulepreload link): the boot already starts it as soon as the main
  script runs, and the file name is only known after the build; the gain
  is one round trip on a first visit.
- ENG-5 ("Reload the game" after a second failure): the window is small (a
  deploy between opening the page and first opening a screen, on a first
  visit or without the offline store), a reload fixes it, and a new reload
  path needs its own words and checks; left for the owner.
- ENG-7: nothing to do (smaller start download).
- GA-5, GA-6: on the Arabic reader's checklist below; nothing to change in
  code until the family's reader and tablet say so.
- GA-7: the internal look id `ghouta` stays (children never see it; renaming
  an id the arena code, tests and saved choices share is not worth the
  risk this round). Round 11: the old names in `src/game/tutorial.ts`,
  `src/game/challenges.ts` and `challenges.test.ts`, and the unused crossed-swords
  and heart emoji fields in `src/game/abilities.ts` (src/game is locked).
- SF-4 (the Helper's cards count toward the trail's few-cards mark): kept as
  the helper track chose (honest, and the mark stays as hard for everyone);
  owner's choice whether the trail row should say "Helper cards count too".

**Found and fixed while checking:** in a battle the backup tower princess's
and duchess's sand cap read like a bare head from the battle camera (the
cap is the same warm tone as skin at that size), and the backup tower crews
never got their side's colours. Their caps are now their side's cloth, and
the backup crews are painted with their side before they are baked
(`characters3d.ts`, `scene/views/towers.ts`; test in
`goldenWomenCover.test.ts`). Classic's crews have no team parts, so nothing
changes there.

**How the fix pass was checked** (ports 5741 to 5743, stopped by their
process numbers; every screenshot looked at)

- Gates on the final code: `npx tsc --noEmit` clean; `npx vitest run` 359
  files, 5,241 tests, all passing, exit 0, no "Unhandled" (the guards and
  the replay fixtures inside it, the new helped tape too); `npm run
  build:all` passes with no test hooks in the shipped files (main script
  1,369,474 bytes, gzip -9 480,023, about 2 KB more than before the fix
  pass); `npm audit` 0
  vulnerabilities; `git diff 81b23b6 -- src/game` and `-- server` empty,
  nothing under `src/net` changed since ddbfdfe, SIM_VERSION 3,
  PROTOCOL_VERSION 3.
- The speed check, `tools/perf-budget.mjs --matrix` (what `npm run
  perf:budget` runs) pointed at this branch's hook build on port 5742: 26
  runs within every gate. Classic 390x844@2: 95 calls / 254,568 triangles
  empty, 173 / 637,608 fight; Golden Age: 92 / 251,740, 186 / 665,672. The
  same four empty boards as before are over the 260,000 target and under
  the 300,000 gate.
- Owner pictures (deviceScaleFactor 2) in the round's scratch folder
  `r10/fx/owner/`: the Helper's badge on a card in each edition (and a close
  view), the battle help card with its speaker in each edition, the bow
  lady's What's new tile on the shipped build, the Musket Bearer's turban in
  card info, and the Golden backup figures on the field.

- A hook build of this branch on the production relay (5742) and the
  shipped build (`npm run build:all`, 5743).
- In a trophy battle with read-aloud on Auto and the Helper allowed (Classic
  390x844 and 1440x900 with a mouse, the Golden Age 320x640 with the biggest
  text and 1024x768): an enemy sent onto the child's half brings the
  Helper's crest badge onto the Knight card's corner, no loose glove; the
  child's tap on that card puts it away at once, and nothing else is shown
  for 58 to 60 steps (its 2 s rest), then the Archers. A long press on an
  enemy Giant opens the battle help card with its speaker beside the name,
  read by itself with the edition's tablet voice ("Giant", "Beat it with:
  Little Steel Guard"; «فيل الحرب», «اهزم العدو بهذه: مبارز»), the battle
  held; the speaker's tap reads it again and the card stays; OK closes it
  and the reading stops. No text under 12 px, nothing off the screen.
- Battle setup's Help in battle (Classic 390x844, the Golden Age 320x640
  with the biggest text): one speaker in the heading reads the title, then
  Helper, its line, Slower pace, its line; the switches are untouched.
- The Grown-ups corner (both editions): the new voice line and the neutral
  Helper line; "Allowed for this player" asks two sums with no hold, stays
  off after wrong answers, comes on after two right ones and the corner
  comes back; the For grown-ups card ends with the tutorial line.
- Watch again's five show-me clips each have one speaker that reads the
  title and the line (Classic 390x844, the Golden Age 320x640).
- What's new: Classic's tile reads "Gatekeepers have new jobs"; the Golden
  Age's bow lady and new names show the modelled characters on the hook and
  the shipped build (the tile waited for them for a moment, then drew them).
- The backup figures (the hook build's ?troops=rigs) in a Golden battle:
  every woman's head cover, front and back; the tower crews with their
  side's cap. The modelled Musket Bearer in card info wears his turban.
- A first visit on the shipped build with the character pack held back 5 s
  (no offline store): the splash stayed until 9.1 s (the pack was in at
  5.6 s) and the guided battle began with the modelled characters, in both
  editions; without the hold the splash went at 3.7 s, as before.
- Offline on the shipped build (Classic 390x844, the Golden Age 320x640):
  the corner's Privacy page row asked the two sums and opened the kept page
  (at its Arabic half in the Golden Age), with no toast.
- The guided battle's file blocked on a first visit (hook build, both
  editions): the kind message, the battle's clock at 0 s for 5 s under it,
  and Try again with the file back opened the guided battle.

**For the family's Arabic reader (new in the fix pass)**

- «ليست هذه. استخدم البطاقة المضيئة: فارس!» and «اضغط على البطاقة المضيئة:
  فارس، ثم على البقعة!» (the guided battle). Alternative: «ليست هذه. استخدم
  بطاقة الفارس المضيئة!» (needs the article added to each name).
- «انضمت بطاقة حامل البندقية إلى تشكيلتك» (card info's toast). Alternative:
  «أُضيفت بطاقة … إلى تشكيلتك».
- «لم تجدها بعد» ("Not found yet", card info and the collection).
  Alternatives: «لم يُعثَر عليها بعد»، «لم تحصل عليها بعد».
- «لحرّاس البوابات أعمال جديدة» (Classic only, never shown). Alternative:
  «حرّاس البوابات بأعمال جديدة».
- «لا تستخدم اللعبة إلا صوتًا يقول الجهاز إنه يعمل دون إنترنت. وللتأكد،
  اضغطوا زر السماعة في وضع الطيران.» (the corner). Alternative for the
  second sentence: «وللتحقق، جرّبوا زر السماعة والجهاز في وضع الطيران.»
- «ولسماع الدروس الأولى مقروءة، شغّلوا القراءة بصوت عالٍ، ثم اختاروا من
  الإعدادات «أعد الدرس التعليمي».» (For grown-ups).
- «لمن يحتاج إلى عون، في المعارك ضد الكمبيوتر.» (the Helper's corner line).
  Alternatives: «لمن يريد بعض العون»، «لمن يحب أن يُعان».
- From the Golden Age review (GA-5), to decide with the alternatives there:
  «حامل البندقية» beside «حامل الفأس» (a child reading only the first word
  may mix them; «صاحب البندقية»)؛ «البندقية» is also Venice's Arabic name؛
  «يتصدّيان معًا لفيل الحرب» for «يتعاونان على فيل الحرب»؛ «عند الضغط» or
  «اضغط لتسمع» for «بالضغط»؛ the dual «مسموحان» for «مسموح لهذا اللاعب».
- GA-6: listen on the family's tablet to how the voice says counted lines
  (it may say «ثلاثة شرارات»); if it sounds wrong, give those few lines a
  spoken form or recorded lines. The screen stays as it is.

## Still open

- Read-aloud has not been heard on a real tablet: whether the family's
  tablets have an offline Arabic voice is not known (iPads do; Android
  usually needs the voice downloaded once). The music dip and reading pace
  were set by reasoning (read-aloud's notes).
- A brand-new player's very first guided battle cannot be read aloud: the
  guided battle is the first screen and the corner opens only from Home. A
  grown-up turns read-aloud on afterwards and uses Settings, Replay the
  tutorial (checked above; the For grown-ups card now says so). The owner
  may still want a way to reach the corner before that first battle.
- The Helper's timings and the 0.75 pace are from the idea card, not tried
  with a young child (helper's notes).
- Owner choices left by the tracks: the tower princess's broad team band;
  the break reminder now above the crowns; the guided battle loading
  separately (art-and-names, rough-spots, lighter-start notes). (The musket
  bearer's tall hat was replaced in the fix pass.)
- Older than this round: in the Golden Age at 390 px with the biggest text
  the longest computer names end in "…" (the name pill's cap); the 1440x900
  battle's "Q" key hint; on a slow tablet a battle's start card can be up
  only about 3.5 s after loading.
