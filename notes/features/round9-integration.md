# Round 9 integration

Branch `r9/integrate`, from 094879b (rounds 1 to 8, the published build).
This is a rebuild of round 9: the first build was lost with its machine.
Each track's own notes stay the record of what it built:
`classic-arenas.md` (with `golden-arenas.md`), `spell-pictures.md`,
`puzzles.md` and `adventure.md`, `four-banners.md`, `celebration.md`,
`family-replays.md`.

Status: merged, seams made whole, checks below. A fresh run continues from
the last commit on `r9/integrate`; "Still open" lists what is left.

## The merges, in order

1. `r9/classic-arenas` (contains `r9/golden-arenas`): a landmark in every
   arena's river or canal, Classic arenas as new places, the Trail's arena
   pictures, the S10 drawing merges and the per-arena speed check. No
   conflicts.
2. `r9/spell-pictures`: every spell card's 3D picture. Conflicts only in
   What's new (kept both items).
3. `r9/adventure` (contains `r9/puzzles`): attack puzzles and the Adventure
   Trail. Conflicts only in What's new.
4. `r9/four-banners`: Four Banners. Conflicts in the battle kinds
   (`hooks.ts`: `"adventure"` and `"banners"` both kept), `ctx.ts`,
   `main.ts` (OK and Leave go back to the trail after a trail battle and to
   the run after a banner battle; Play again's own words come from either),
   the HUD and results card (one field, `again`: a missed puzzle's "Try
   again", a trail battle's or a run's "Next battle"), the wardrobe (both
   tracks' looks: trims Bronze, Silver, Jade, Emerald; banners Kite,
   Pennants, Four squares; outfits Olive, Violet), the Trail tab (the
   Adventure tile first, then Four Banners) and What's new.
5. `r9/celebration`: the moment on the field and the results tunes.
   Conflicts in `main.ts` (the moment plus both return paths), the speed
   check tool (the per-arena runs, the frame-time report and `--moment`
   together) and What's new.
6. `r9/family-replays`: Family turns, Teach a grown-up, Watch again.
   Conflicts in `ctx.ts`, `main.ts` (taping, guest battles, the trail's
   computer and puzzle steps in one frame step), `rewards.ts` (a trail
   battle settles unless it is practice; a battle that counts for nobody
   pays no bonus), `saveKeys.ts` (all four new keys), the Trail tab's
   comment, the guided battle's ending (both the celebration's wait and the
   coach's lines) and What's new.

## Seams made whole (each with tests)

- **What's new, one sheet** (`src/ui/whatsNew.ts`, update
  `2026-12-round-9`). Each edition lists everything a child will notice:
  three rows with a line (the Adventure, Four Banners, "Your King
  celebrates with you" with "Tap anywhere to see your rewards."), then six
  small tiles, two to a row (Classic's new places or the Golden Age's
  landmarks, the spell pictures, attack puzzles in Challenges, the Trail's
  arena pictures, Watch again, Family turns). The puzzles line became the
  tile "Attack puzzles in Challenges" / «ألغاز الهجوم في التحديات»; the
  spell, landmark and places lines were dropped to make them tiles.
  Classic's places tile shows one place (the Kite Workshop). It fits one
  screen at 390x844 at every text size; at 320x640 with the biggest text
  it scrolls, and its Got it button now stays pinned at the foot
  (`whatsnew.css`). Tests: `whatsNew.test.ts` (round 9 in both editions:
  rows, tiles, words, pictures).
- **Watch again for each battle kind** (`src/match/kindTapes.ts`):
  - Four Banners battles: kept, and play back exactly (two decks, plain
    rules; the computer's moves are on the tape). Named "Two Banners" /
    "Four Banners" with the bot's name.
  - Adventure Trail battles: kept when nothing but the two sides' moves
    changes the battle: special decks, faster Sparks, other towers, the
    King's power, Mirror Match and every Gatekeeper (20 of the 30 normal
    versions, 24 gentler tries, 21 harder versions). Not kept: the trail's puzzles, battles with marching troops
    and battles with a weaker enemy King (those are changed outside the
    moves, so a replay would not play the same). Named by the trail
    battle, with the Gatekeeper's or the Adventure Bot's name.
  - Attack puzzles: not kept (the goal checker ends a try outside the
    battle rules, and the puzzle's King can start weaker).
  - Family turns and Teach a grown-up: not kept (they count for nobody).
  - Play again after watching a trail battle opens the Adventure screen.
  Tests: `kindTapes.test.ts` (which trail battles are kept, in every
  version; kept ones start exactly as the trail starts them; four trail
  battles and every Four Banners bot recorded and played back to the same
  end).
- **Sandbox and round 9's battles** (`src/match/soloRules.ts`): with the
  saved Battle setup on Sandbox, a Four Banners battle's computer slept,
  its battle counted as practice and Leave cost no try. Sandbox now applies
  to trophy battles and the older special kinds only; a trail or banner
  battle always meets its playing computer and counts. Test:
  `soloRules.test.ts`.
- **The field moment and results tune for each result kind**: every kind
  ends through the same finish, so the moment (cheer, shrug, wave) and the
  tune follow; Leave (puzzles, trail) shows no results and no moment; a
  Forfeit (banners) shows the card without a moment. Checked in the
  browser with the break reminder due: a puzzle solved, a trail battle and
  a Gatekeeper won, a banner battle lost, a Family turn won. Each results
  card holds its own card (puzzle hint, trail marks and look, banner
  planted or tries left, family total), the Watch again card where the
  battle was kept, and the break reminder.
- **The new screens** at 320x640 with the biggest text and at 1024x768:
  the Trail tab, Adventure, Challenges (attack puzzles), Four Banners,
  Family turns and Watch: no sideways scroll, nothing under 12 px. Home's
  Battle tab is unchanged; the Trail tab is longer (it scrolls).
- **Saved progress per player** (`src/meta/roundNineKeys.test.ts`):
  `cr-clone-puzzles`, `cr-clone-adventure`, `cr-clone-banners` and
  `cr-clone-replays` are each player's own (switching players keeps each
  one's), and a save code carries them to another tablet.
- **The Kite banner** (the last Gatekeeper's look) drew two crossed sticks
  in the wardrobe picture; it now has one cross-stick, as the towers draw
  it (`wardrobe.test.ts`).

## Choices made (and why)

- Rows in What's new go to the three things a child must go and find or
  will see every battle; the rest are tiles so the sheet fits a phone.
- Watch again keeps a battle only when its tape is certain to play the same:
  a replay that drifted would show a child something that did not happen.
- Sandbox is a trophy-battle setup: a Four Banners run won against a
  sleeping computer would make its looks meaningless.

## For the family's Arabic reader (new in integration)

- «ألغاز الهجوم في التحديات» (What's new tile: Attack puzzles in
  Challenges). Built from the puzzles track's «ألغاز الهجوم» and the
  game's «التحديات». Alternative: «ألغاز الهجوم في قسم التحديات».
- Kept battles on the Watch screen are named by the trail battle's own name
  (already on the Adventure track's list) or «رايتان» / «أربع رايات».

Every other Arabic word of round 9 is on the tracks' own checklists.

## How it was checked

Gates, in the worktree:

- `npx tsc --noEmit`: clean.
- `npx vitest run`: 328 files, 4,815 tests, all pass, exit 0, no
  "Unhandled" (094879b: 293 files, 4,220). The guards are inside it (i18n
  lint, tiny text, words per line, old names, ornaments, links out, the
  online switch's source guard, the save-key registry scan, the brand
  test), and so are the saved test battles (the golden match fixture and
  the replay tapes). Since the review fix pass the suite also holds two
  real tapes recorded by taps on 81b23b6 and 094879b
  (`src/match/fixtures/`, `realTapes.test.ts`); before it, the replay tests
  only built their own tapes in code.
- `npm run build:all`: passes; no `window.__cr` test hooks in the shipped
  bundle. dist 3,655,210 bytes in 30 files (round 8: 3,401,799);
  JavaScript 2,309,059 (gzip -9 736,047), CSS 304,102 (58,508).
- `npm audit`: 0 vulnerabilities.
- `git diff 81b23b6 -- src/game` and `-- server`: empty. SIM_VERSION 3,
  PROTOCOL_VERSION 3; nothing under `src/net` changed since 094879b.
- The speed check, `tools/perf-budget.mjs --matrix` (what `npm run
  perf:budget` runs) pointed with `--url` at a hook build of this branch on
  the production relay on this run's own port (the npm script opens its own
  server on port 3198, outside this run's range): all 26 runs within every
  gate, every arena look of both editions, with `--moment win` gating the
  moment on the field in every run too. Top level, 390x844@2: Classic 95
  calls / 254,568 triangles empty, 174 / 637,740 fight, moment 184 /
  608,860; Golden Age 92 / 252,444, 185 / 662,604, moment 195 / 641,968;
  the eleven Golden looks 91-98 calls empty and 184-192 in the fight, the
  eleven Classic places 92-97 and 171-176. 1440x900 empty battles are over
  the 260,000-triangle target (a target, not a gate), as before. Lowest
  level with `--moment loss`: all 4 runs within every gate (Classic 67 /
  111,359 empty, 125 / 213,170 fight, moment 146 / 225,835; Golden Age 63 /
  109,299, 137 / 227,190, moment 159 / 238,617).

Browser checks (hook build of this branch on the production relay, port
5491; every screenshot looked at; no page error and no console error in
any run):

- What's new, both editions, 390x844 (fits, every text size) and 320x640
  at the biggest text (scrolls, Got it pinned in view).
- The Trail tab and the new screens at 320x640 with the biggest text
  (Golden Age) and 1024x768 (Classic): Adventure, Four Banners, Challenges
  with the attack puzzles, Family turns, Watch. No sideways scroll, nothing
  under 12 px.
- Results with the break reminder due (45 minutes played): a puzzle solved
  (Classic 390x844: the moment, "Puzzle solved!", +30, the break card, the
  goal chip clear of the island); a trail battle and a Gatekeeper won and a
  banner battle lost (Golden Age 390x844; the Gatekeeper also at 320x640
  with the biggest text: the card scrolls, its buttons stay pinned); a
  Family turn won. Watch again shows for the trail, Gatekeeper and banner
  battles, never for the Family turn.
- Watch again end to end: the Triple Sparks trail battle played by real
  taps to a 3-crown win (106 s, 34 cards), then watched at double speed:
  the same end, the same checksum, no move refused.
- Friend games between this build and a hook build of 094879b, through one
  relay, both ways (this build hosting in the Golden Age with 094879b
  joining in Classic, and 094879b hosting): both sides reached the battle,
  the clocks moved together (182-193 ticks in 12 s) and the sync checks
  agreed (6 and 6); nothing was taped on either side. This build's guest
  view shows the landmark in the canal.

Production smoke (the shipped build, `npm run build:all`, on the production
relay, port 5494):

- A returning player, both editions at 390x844, from a real 094879b save
  (a trophy battle played on a 094879b build, then its whole storage
  opened on this build): round 9's What's new (nine items), trophies, gold
  and cards kept, the Trail tab with the Adventure and Four Banners tiles,
  and Watch again listing the older "Last trophy battle" with the five
  clips; it played to its results at 4x.
  The same at 320x640 with the biggest text and at 1024x768, both
  editions. (That save's own battle was ended through a test hook, so the
  replay played on to the clock rather than to that end; the same check
  with a real battle is in the family-replays notes.)
- A brand-new player, both editions at 390x844, 320x640 with the biggest
  text and 1024x768: the edition gate, the guided battle by real touches
  (taps and drags, the King's power), its victory card, then Home with the
  first gift and no What's new (a new player never meets it). At 320x640
  the gate scrolls to its Continue button. In the Golden Age at 320x640
  with the biggest text, one tap the script aimed at a lesson's glowing
  spot landed on the coach's card instead (see Still open).
- One battle of each new kind, played by real touches to its end, no
  test hooks in the page: an attack puzzle (First Crown, Golden Age: a miss
  at the clock, "Try again", no Watch again card, as designed); a trail
  battle (Triple Sparks, Golden Age: a loss, "Try again", then Watch again
  at double speed to the same end); a Four Banners battle (Classic, Wall
  Bot: a loss, "2 tries left", Watch again offered); a Family turn
  (Classic: the Family Bot, at Friendly, played and won, so the computer
  really plays; no Watch again card). No page or console error.

## Still open

- The opponent's name pill at 320x640 with the biggest text breaks even a
  short name inside the word ("سام/ي", "المدر/ب"). Two tracks saw it with
  long names; it is older than this round (src/ui/styles/hud.css, the
  two-line clamp with `overflow-wrap: anywhere`).
- Golden Age, 320x640 at the biggest text: in the guided battle the
  coach's card can sit over a lesson's glowing spot, so a tap on the spot
  can land on the card (once it opened "Skip the tutorial?", whose big
  button keeps learning). The same run on a 094879b build met the same
  question: older than this round (`src/ui/tutorialOverlay.ts`, the
  coach's placement).
- Older than this round and against the owner's rules, seen while
  checking: eight-point stars in the Golden courts' tile bands and the
  ten-fold floor rosette (round 7); the eight-pointed star in the Golden
  Rage and Heal marks on the battle ground (`scene/fx/atlas.ts`). (The gift
  line's star icon and the top arena's crescent name were fixed in the
  review fix pass, below.)
- Jade (a Gatekeeper's trim) and Emerald (Four Banners' trim) are both
  greens; they read differently side by side, but the family may want one
  of them changed.
- Nobody has heard the results tunes or watched the moment on a real
  tablet; no real older tablet was tried for speed.

## Review fix pass (after ed55448)

The four reviews (a child's eye, engineering, the Golden Age, game design)
found 5 major and 27 minor problems and 17 notes. Every major and minor
finding is fixed below, each with a test that fails without the fix,
except where "Left" says why. Commits, by area: results card; Family
turns; no stars, crosses or shrines; Adventure and puzzles; Four Banners;
older replays and engineering; show-me clips.

### Results card (KE-1, KE-2, KE-3, KE-5)

- KE-1 (major): each battle's own card comes first. `app/slots.ts`
  result extras now have places: `first` (the break reminder), `battle`
  (the puzzle hint, the trail's marks and look, the banner card, the family
  total), the rest (reward lines), `last` (Watch again). Registration order
  no longer decides it. Tests: `slots.test.ts`, and each kind's own test
  (`watch`, `puzzleHud`, `adventure`, `fourBanners`, `family`) registers a
  reward line before it and checks its card still comes first.
- KE-2: the pinned OK / Play again now cover the card's own bottom padding
  (`.res-actions` pinned at `bottom: -var(--res-pad-b)` with that much more
  padding), and the card's outline is a real border, so the backing never
  hides it. The browser check then still found the folded "Battle report"
  row half cut under the buttons when a card scrolled only a little (a
  draw at 390x844): the buttons only pin when there is more below them
  than that row. The row now sits above the buttons, so the buttons are
  always the card's last row and nothing scrolls into view under them.
  Tests: `render3d/result.test.ts` (the CSS rules, and the buttons are the
  last row).
- KE-3: on a Family turn, Play again says where it goes ("Next turn" /
  «الدور التالي», then "Family total" / «مجموع العائلة») through
  `againLabel`; the card's own duplicate button is gone. (A first try with
  "See the family total" / «شاهدوا مجموع العائلة» was cut off in the
  pinned button at 390 px; the short words fit at 320 px with the biggest
  text.) Test: `family.test.ts`.
- KE-5: a battle that counts for nobody (a Family turn, a replay, practice)
  no longer says "Trail reward ready" (`meta/settleExtras.ts`). Test:
  `settleExtras.test.ts`.

### Family turns and Teach a grown-up (S42 guards, FAM-1, KE-4, GA-5, GA-8)

- The turn is played from its plan: `match/familyTurns.ts turnStart(plan)`
  gives main.ts the battle kind, the turn's own ruleset (Normal), the deck
  and the computer at the member's own level; main.ts keeps the plan
  (`familyPlan`) and asks one place, `match/soloRules.ts`, both questions
  through `soloNow()`: `computerMoves` (the frame loop) and
  `countsForNobody` (the settle and the matchEnd flag). A saved Sandbox can
  no longer put the Family Bot to sleep, even if the party mode were lost.
  Tests: `match/familyGuards.test.ts` (Sandbox saved: the computer still
  places cards; the turn settles with no trophies, gold, quests or
  automatic level change; `turnBot` uses the member's own level; main.ts
  wires all of it). The reviewer's four mutants now fail tests.
- FAM-1: a turn's good moment is never a crown count: every tower kept,
  else its top card, else a brave try; a skipped turn reads "Sat this one
  out" / «استراحة هذه المرة». Tests: `familyTurns.test.ts`,
  `family.test.ts`.
- KE-4: every Teach a grown-up line calls the grown-up «مَن معك», never
  ساعده / أرِه / ويمكنه; the spell line speaks to both in the dual
  («ارميا معًا بطاقة … على المجموعة!»), the other three are the
  reviewer's lines. Test: `teachWords.test.ts` scans every line for a
  pronoun on the verb.
- GA-5: the child is «أنت المعلّم!» (not «المدرّب», the guided battle's
  opponent). GA-8: Sit out is «استرح» (the pair of «انضم», Join; «استرح هذا الدور»
  squeezed the badge name into single letters at 320 px with the biggest
  text); End family turns says
  «سيُمحى مجموع العائلة حتى الآن.»

### No stars, crosses or shrines (GA-1, GA-2, GA-3, GA-4, GA-9)

- GA-1 (major): the icon set's "star" (puzzle difficulty, the Trophy
  Trail's ready rewards, Profile, a new card in a gift line, a lobby note)
  is now a little sun: a round disc with eight short separate rays. The
  Trail-tab "events" icon (also a five-point star) is a pennant, and the
  "burst" icon (an eight-point star shape) is a puff of round clouds. The
  difficulty label is "Difficulty: 1 of 3" / «الصعوبة: ١ من ٣». The star
  guard (`ornaments.test.ts`) now reads every icon in `icons.ts`.
- GA-2 (major): the Atlas loom's three lozenges are all indigo. A new
  guard in `landmarks.test.ts` reads every box every landmark adds (both
  editions) and fails when two thin bars cross at right angles (a "+"),
  and checks the loom's lozenges' colour.
- GA-3: the Golden tower in the Four Banners lane picture has battlements
  and a team pennant, no dome (`bannersArt.ts`). Test: `ornaments.test.ts`.
- GA-4: the top Golden arena is «مدينة الفوانيس» (City of Lanterns); the
  guard now reads every arena name in both editions.
- GA-9: no pale dot in Dalia's or Lumen's night sky. Test:
  `ornaments.test.ts`.

### Adventure Trail and attack puzzles (ADV-1, ADV-3, ADV-4, KE-6, GA-6, PZ-1, PZ-2, KE-10f)

- ADV-1: the gentler try takes a second step after two more misses (four
  in all): the computer plays 1.2 below the battle's level, never below
  Warm-up (`adventureRun.ts foeLevel`, `adventureProgress.ts
  gentleSteps`). New test `adventureBalance4.test.ts`: a child who plays
  like the Friendly computer, with the part's typical deck, on seeds 700+
  (never used for tuning), wins every bot battle's gentlest try at least
  35% (measured 55% to 100%; Gate 6 55%, The Mending King 57%).
- ADV-3: a battle whose computer brings three or more flyers
  (`flyerBattle`: The Sky Show and Gate 5) tells a deck with fewer than two
  cards that hit flyers "They fly! Bring cards that hit flyers." with a
  Change deck button, on the trail's open row and on the miss card; the
  deck screen comes back to the trail (`DeckPickerOpts.back`). New test
  `adventureBalance5.test.ts`: a ground-only deck wins every other bot
  battle's gentlest try at least 35% (measured 45% to 100%).
- ADV-4: a puzzle's gentler try is gentler too: any card of its deck, two
  more cards in all, no tower that must stand, and a weak King at most
  1,000. Naive lane players: To the King 3/6 to 6/6, Four Cards and a
  Tower 1/6 to 3/6 (every left-lane player), Guard, Then Strike 4/6 to
  6/6. Test: `adventureTrail.test.ts` (each puzzle's gentler try wins at
  least as often, and more often when the normal one is missed).
- PZ-1: Defend, Then Strike and Guard, Then Strike allow six cards, so a
  left push to their King no longer counts as solved (left-lane naive
  players 3/3 and 18/20 before, 0/3 now). Guard, Then Strike's cards mark
  is now 5 and its harder version 5 cards. Tests: `puzzles.test.ts` (every
  two- or three-star lane puzzle is lost by naive players in the other
  lane), `adventureTrail.test.ts`.
- PZ-2: difficulty measured with a near-random child who keeps to the card
  rule (`puzzleSolver.testkit.ts randomChild`, 20 seeds): First Crown 100%,
  Tired King 100%, Both Towers 100% (now 1, gold 30), Four Cards 35% (now
  2, gold 40), Three Cards 0%, Break Through 0%, Six Cards 5%, Defend Then
  Strike 15% (stays 3: with its card limit it is hard). Total puzzle gold
  is unchanged (310). Both Towers and Defend Then Strike lost their clock,
  so no puzzle shows one. Test: `puzzles.test.ts` (1: at least 60%; 2 or
  3: under 50%; 3: at most 25%).
- KE-6: a locked stop dims its words and its lock icon, never the whole
  stop, so the path's dotted line no longer shows through a locked
  Gatekeeper's face. Test: `adventure.test.ts` (CSS).
- GA-6: "Play · +35 gold" / «العب · +٣٥ ذهب», with a no-break space between
  the number and its word, on the trail and in Challenges.
- KE-10 (f): "Every lane gets busy. Stay calm!"

### Four Banners (FB-1, FB-2, GA-7)

- FB-1 (major): Two Banners meets Wall Bot at Friendly and Sky Bot at
  Steady (were Steady and Fair); Four Banners' Giant Bot plays at Steady
  (was Fair). After a loss the same bot plays one step gentler until it is
  beaten (`meta/fourBanners.ts nextFoe`, saved as `softer` in the run; an
  older save reads as not gentler), and the miss card says "Next try is
  gentler. Or swap some cards."
- FB-2: kept the opening rule (exactly 16 and 32 cards) and softened the
  bots instead, then checked many collections: new tests
  `bannerBalance2.test.ts` and `bannerBalance4.test.ts` play every battle
  with the decks Auto-fill builds from the typical collections and seeded
  random ones (Two Banners 5 collections, Four Banners 4), 40 seeds each
  (1000+, never used to set the levels): a Steady-level child wins every
  first try at least 30%, a Friendly-level child at most 90% (no
  walkover), and a Friendly-level child wins the gentler second try at
  least 30%. Measured (Two Banners): Wall Bot, Steady child 85-98%,
  Friendly child 55-90%, then 90-100% after a loss; Sky Bot, Steady 30-78%,
  Friendly 10-40%, then 35-57%. Four Banners: Steady 45-83% on every bot,
  Friendly after a loss 57-93%. Why not open later: a child at 16 cards
  would then wait for cards to meet the run, and the softer bots with the
  gentler second try already keep every tested collection out of a wall.
- GA-7: the lane picture's Arabic name is «دربك: الرايات المغروسة ١ من ٢»
  (no plural after a two). Test: `fourBanners.test.ts`.

### Older replays and engineering

- legacy-tape-older-label-unwired: the older "Last trophy battle" row reads
  Older version, with no Watch, when `tapeAge` says so
  (`ctx.legacyReplayAge`), and `startReplay` refuses such a tape (opens
  Watch). `savedAge` is removed. Tests: `watch.test.ts`.
- legacy-tape-double-write: trophy battles no longer write
  `cr-clone-replay`; a saved one is still read and shown until a trophy
  battle is kept. Tests: `watch.test.ts`, `tapes.test.ts`,
  `partyWire.test.ts`.
- replay-fixtures-not-real: `src/match/fixtures/replay-81b23b6.json` and
  `replay-094879b.json` are the engineering reviewer's two real tapes
  (taps to the natural end; 2-1 win at 182.967 s, checksum 4201763882; 0-1
  loss at 180.033 s, checksum 464856391). `realTapes.test.ts` plays each
  in main.ts's order and must end the same. Found on the way (older than
  round 9): with Sandbox saved, an older tape's computer slept during
  playback; `computerMoves` now always moves for an older tape
  (`legacyReplay`), and the test plays each fixture with Sandbox saved too.
- tape-world-not-ended-on-trail-exit: `ctx.openAdventure`, `openBanners`,
  `openFamily` and `openWatch` end a watched tape first. Test:
  `watch.test.ts`.
- arena-look-shadow-leak: `disposeDeep` disposes lights (a light frees its
  shadow map), and `setArenaLook` already sends the old lights through it.
  Test: `dispose.test.ts`. Browser check below.
- spell-warmup-during-battle: the spell pictures wait while a battle is on
  screen and carry on in the menus. Test: `spellPictureWarm.test.ts`.
- PROG-1: a missed attack puzzle or trail battle no longer adds to Losses
  on the player card (`meta/lossRecord.ts`). Test: `lossRecord.test.ts`.
- tidy-ups: `rewardWords`' comment is back on it; `savedAge` removed
  (`lastBannerResult` stays, marked as the tests' own).
- KE-7: a show-me clip's opening banner holds its title and the one thing
  to watch for; the Cannon clip's picture shows the Giant beside the
  Cannon. Test: `watch.test.ts`.

### Left, and why

- KE-8 (stars on puzzle rows): fixed by GA-1 (the icon is a sun).
- KE-9 (NEW on the Adventure, Family turns and Watch tiles): optional; it
  needs a new saved "seen" record per player. Left for round 10.
- KE-10 (a) to (e): older than round 9 (the name pill's word breaks, the
  replay pill over the King's number, the Trophy Trail title at 320 px,
  the emote button's size, start cards over the far towers). Round 10.
- bundle-growth: no size gate added this pass (a gate needs an agreed
  number; loading Adventure, clips and spell builders later is a round 10
  job). The numbers are below.
- GA-10 (Classic Gatekeepers' old places), NOTE-1 (Gate 5 a little easier
  than Gates 3 and 4), NOTE-2 (each player's own level), NOTE-3 (grey
  unearned marks), NOTE-4 (free Leave not counting toward the gentler try,
  banner Crown Pass crowns, the 2:59 end, how Four Banners is found): the
  owner's calls; nothing changed.
- GA-11, GA-12, GA-13: on the Arabic reader's checklist below; no code
  change until the reader agrees.

### How the fix pass was checked

Gates, in the worktree after the last fix:

- `npx tsc --noEmit`: clean.
- `npx vitest run`: 335 files, 4,941 tests, all pass, exit 0, no
  "Unhandled" (before the fix pass: 328 files, 4,815).
- `npm run build:all`: passes; no `window.__cr` in the shipped bundle. dist
  3,658,633 bytes (3,655,210 before the pass); main script 1,566,327.
- `npm audit`: 0 vulnerabilities.
- `git diff 81b23b6 -- src/game` and `-- server`: empty. SIM_VERSION 3,
  PROTOCOL_VERSION 3; nothing under `src/net` changed since 094879b.
- The speed check, `tools/perf-budget.mjs --matrix --moment win` pointed
  with `--url` at a hook build on the production relay on port 5541 (the
  npm script's own server uses port 3198, outside this run's range): all
  26 runs within every gate (Golden Atlas look, the loom's: 92 calls /
  259,046 triangles empty, 186 / 669,282 fight). Lowest level with
  `--moment loss`: all 4 runs within every gate.
- Graphics memory across arena looks (hook build, 390x844, all 11 looks 4
  times): textures stay at 18 (Golden Age) and 17 (Classic) every cycle;
  before the fix they grew by 22 a cycle.

Browser checks (hook build on the production relay, port 5541; every
screenshot looked at; no page or console error in any run):

- Results, both editions, 390x844 with touch: a Gatekeeper win (the
  Gatekeeper's card first, its look line and look chip in view without
  scrolling; Watch again last; nothing below the buttons); the same with
  the break reminder due (the reminder first, the Gatekeeper's card next);
  a trophy battle draw (the Battle report row above the buttons, whole);
  a Family turn (its card first, Play again "Family total" / «مجموع
  العائلة», no Trail reward line). 320x640 with the biggest text: a Four
  Banners win (its card and "Banner 1 planted!" in view), a missed puzzle
  (the hint card first, its heading in view), a Family turn (Play again
  fits). 1024x768: a Gatekeeper win.
- Screens, both editions at 390x844 and 320x640 with the biggest text,
  Classic at 1024x768: the Cards tab names «مدينة الفوانيس»; Adventure
  with a ground-only deck shows the flyer tip on The Sky Show, Change deck
  opens the deck screen and Back returns to the trail; locked Gatekeepers'
  portraits are clean of the path's line; Challenges shows suns for
  difficulty («الصعوبة: ١ من ٣»); the Trophy Trail's ready rewards show
  suns; Four Banners' lane picture shows the fort with battlements and a
  pennant; Family turns' Sit out («استرح») keeps the badge name whole; Watch
  shows an older Last battle tape as Older version with no Watch, and the
  Cannon clip's picture with the Giant. The Golden Play button at 320 px
  with the biggest text wraps after the dot and keeps "+٣٥ ذهب" together.
- The Atlas loom at 6x (player view): three indigo lozenges on the red
  rug, no pale cross.
- A show-me clip's opening banner holds its title and its tip (13.9 px at
  320 px with the biggest text, 12.9 px at 390 px).
- Shipped build (`npm run build:all`, production relay, port 5542), both
  editions at 390x844: no test hooks; the Trail tab, Adventure and the
  attack puzzles open with no error.
- Friend games through one relay, both ways, between this build and a hook
  build of 094879b (port 5543): both reached the battle, the clocks moved
  together (169 and 167/165 ticks in 12 s), the sync checks agreed (5 and
  5), nothing taped.

Servers were stopped by their PIDs.

### For the family's Arabic reader (added in the fix pass)

- «مدينة الفوانيس» (the top arena, was «مدينة الأهلّة»). Alternatives:
  «مدينة الأنوار», «المدينة المضيئة».
- «أنت المعلّم!» (Teach a grown-up; and «العب المعركة الأولى مجددًا. أنت
  المعلّم!»). Alternatives: «أنت مَن يعلّم الآن!».
- Teach a grown-up: «ارميا معًا بطاقة … على المجموعة!» (dual: the child
  and the grown-up; «ساعد مَن معك على رمي بطاقة …» was too long), «الآن
  ساعد مَن معك ليضغط البقعة المضيئة!», «ليست بطاقة هذه المرة. أرِ مَن معك
  قوة الملك!», «ويمكن لمن معك أيضًا سحب البطاقة إلى هناك.» Alternative for
  «أرِ مَن معك»: «اعرض على مَن معك».
- Family turns: «استرح» (Sit out, beside «انضم»; alternatives «استرح هذا
  الدور» where there is room, «لن ألعب هذا
  الدور», «استراحة هذا الدور»), «سيُمحى مجموع العائلة حتى الآن.»
  (alternative «ستضيع تيجان العائلة حتى الآن.»), «استراحة هذه المرة» (a
  skipped turn's line).
- Adventure: «جنودهم يطيرون! أضِف بطاقات تصيب الطائرين.» and «غيّر
  التشكيلة» (the flyer tip); «العب · +٣٥ ذهب» (the Play button).
- Four Banners: «دربك: الرايات المغروسة ١ من ٢»; «المحاولة التالية ألطف.
  أو بدّل بعض البطاقات.»
- Puzzles: «الصعوبة: ١ من ٣».
- From the Golden Age review, for the reader to decide (no change yet):
  the شفاء flask's amber liquid (could look like a drink; try green herbs or
  a mortar), the حماسة naqqara at card size (one big drum with sticks), حسك
  (caltrops) drawn as ice (try «تجميد» or «جليد», with «أرض الحسك» and «زارع
  الحسك»); «المدد قادم» (try «النجدة قادمة»), «الملك المرمّم» (try «ملكهم
  يصلح أبراجه»), «يشم» (try «أخضر فاتح»), «دورة السيّافة» (try «دوران
  السيّافة»), «يكفي لها كلها» (try «يكفيها كلها»), «يلعب بطاقات سريعة ورخيصة
  كثيرة» (try «يلعب بطاقات كثيرة سريعة ورخيصة»); older: the four-point
  sparkles on legendary frames and the What's new title, «إنكشاري» and
  «أمير المماليك» (a real corps and a real title), and «بساتين الغوطة»
  (which recalls the war for adult readers).
