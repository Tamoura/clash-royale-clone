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
  the replay tapes: replays from 81b23b6 and 094879b play the same).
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
  Rage and Heal marks on the battle ground (`scene/fx/atlas.ts`); a small
  star icon beside a new card in a gift line (`giftLook.ts`); the top
  arena's name «مدينة الأهلّة» (the city of crescents).
- Jade (a Gatekeeper's trim) and Emerald (Four Banners' trim) are both
  greens; they read differently side by side, but the family may want one
  of them changed.
- Nobody has heard the results tunes or watched the moment on a real
  tablet; no real older tablet was tried for speed.
