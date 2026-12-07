# Rough spots

Round 10 smoothed the rough spots rounds 7 to 9 left (first section); round
8 smoothed round 6's (further down, unchanged).

## Round 10: rough spots from rounds 7 to 9

Branch `r10/rough-spots`, from ddbfdfe. Nothing about how a battle plays
changed: `src/game` and `server` are untouched since 81b23b6, SIM_VERSION
and PROTOCOL_VERSION stay 3, so friend games and replays with ddbfdfe still
match. One new device key (below), no new progress key. Pictures for the
owner, before (ddbfdfe) and after, both editions, at DPR 2: see "Pictures".

### What changed for children and parents

1. **A Gatekeeper's (or puzzle's) start card keeps clear of the towers.**
   For its first five seconds the card sat over the far side towers' health
   bars (390 x 844: card 177-249 px, bars 193-205). It now moves to the
   nearest spot clear of every tower's bar and number and the top band's
   chips, keeping off the countdown where it can
   (`src/render3d/startCardSpot.ts`): on a 390 phone just above the far
   side towers' bars, under the far King's; at 320 x 640 with the biggest
   text there is no room up there, so it sits under the countdown, above
   your own towers. A tablet's card was already clear and stays put. Once
   placed it stays still while it is clear (no jumping about).
2. **Results with the break reminder due.** The reminder now comes right
   under the verdict (before the crowns, rewards and a gift) and is a
   compact card: a small picture beside the title, the line under both, the
   close X in the corner. A Gatekeeper's "A new look for your towers!"
   moved up beside the portrait. On a 390 phone both are in view without
   scrolling (before, in the Golden Age, the new-look line sat under the
   pinned buttons: 705-735 px against buttons from 733); at 320 x 640 with
   the biggest text and a gift, the break card is in view (before: 678-831
   px, under buttons from 530; now 216-344 Classic, 216-376 Golden Age).
3. **The opponent's name pill** in the battle's top band breaks only
   between words. At 320 x 640 with the biggest text it was squeezed to
   27 px and broke "Cycl/er"; now the name keeps its whole words (the
   clock's side padding and your own badge give way in that one-row band).
4. **The guided battle's coach never sits on the glowing spot.** In the
   Golden Age at 320 x 640 with the biggest text, the push lesson's line
   while waiting for Sparks grew the bubble (95-383 px) over the tile
   (338-396); a finger aimed at the tile landed on the bubble, and once the
   card was played the bubble moved under the finger and its click opened
   "Skip the tutorial?". Now, after every draw, a bubble that would cover
   the tile first tightens (no avatar, full width), then docks at the other
   end, and keeps the least overlap if neither is clear (never seen). The
   Skip link answers only a finger that went down on it (or a key), and a
   bubble that changes under a finger swallows that finger's click, as a
   step change already did.
5. **The room's four step labels** ("Connecting", "Waiting for friend",
   "Opponent found", "Syncing") keep whole words at 320 x 640 with the
   biggest text; in Classic their size follows the row's width (never
   under 12 px, never over the text setting's).
6. **Screen titles beside Back** (the Trophy Trail's was the cramped one)
   stay whole at 320 x 640 with the biggest text: they step down from the
   big title size toward the large size on a narrow phone, never under it.
7. **Home on a tablet right after the guided battle.** The first-gift
   pointer scrolled the whole panel to show the gift shelf, and Battle sat
   half under the arena's name card (Battle 309-385 px, card down to 346).
   On a two-column Home the scroll now stops before Battle leaves full view
   (Battle 354-430); the pointer shows the gift's top. Phones as before.
8. **Watch again's speed pill** goes below the far King's number and bar
   (on a 390 phone it sat on "4008" and its bar).
9. **The chat bubble** is at least 44 x 44 (it was 52 x 30 on a phone,
   40 x 30 at 320). **The full Crown Pass emote tray** (eleven faces) fills
   two rows on phones, from the bubble's own row, and wraps into rows of
   four on a tablet, so it never covers your King's health number (before
   it did at 320, 360 and on a tablet: 83 x 31, 64 x 24, 64 x 12 px of
   overlap). The five-face tray keeps its one row.
10. **A show-me clip's title and tip line.** The tip line is body-text
    size: 16 px in Classic, 18 px in the Golden Age (it was 12.9 to 13.9
    px). Found in the look-over: the clip's banner came at a fixed 2.6 s,
    and when the battle's first frame (so the countdown) started late it
    landed between two beats and the next beat cut it off (on screen under
    half a second, at DPR 2 not at all). It now waits for the countdown to
    end and shows right after FIGHT! for its whole time
    (`showBannerAfterCountdown` in `src/ui/banner.ts`); a kept battle's
    "REPLAY: tap 2x or 4x" line does the same.
11. **A quiet NEW** (still, no pulse) on the Adventure, Family turns and
    Watch again tiles on the Trail tab, for each player until they first
    open that screen. A player who already played the Adventure sees none
    there. Kept in a device key, `cr-clone-tiles-seen`, each player's own
    (it moves with them on this tablet), never in a save code.
12. **The privacy page opens offline.** The offline worker keeps it with
    each build (`public/sw.js` PAGES) and serves the kept copy, refreshing
    it in the background; the page stays script-free.
13. **Bring back keeps the last three removed players**, newest first, each
    a row in the Grown-ups corner with badge, name and trophies and its own
    Bring back button. Words: "Removed from this tablet." under each, and
    "The last three removed can come back." on the remove question. The key
    keeps its round 8 shape for the newest, with the two before it in
    `older`, so a tab still on an older build finds the newest; a full
    storage keeps fewer rather than none.

### The look-over

Home (Battle, Cards, Trail, Me), Settings, the room, results and a battle,
at 320 x 640 (biggest text), 390 x 844 and 1024 x 768, both editions, with
a script that lists overlapping controls, text off the screen and text
under 12 px, then each screenshot looked at. Besides the spots above
(found again there and fixed), nothing overlapped: the script's few hits
at 320 were content scrolled under the tab bar and the Settings sheet over
the page, both as meant.

### Choices made, and why

- **Three removed players, not one.** A family with several children can
  remove two by mistake in one sitting; three covers that while staying
  small (each kept player is their progress keys only, and on a full
  storage the oldest go first). The words now say "the last three".
- **The NEW marks are a device key, not progress.** They are about this
  tablet's screens, not a child's game, so a save code never carries them
  and a restored player sees NEW once on a new tablet, which is right.
- **The break reminder leads the results.** It is the one line a grown-up
  wants seen; it is shorter now, and the verdict and buttons are unmoved.
  No timer, no number, still closed by its X.
- **The start card moves rather than shrinks or waits:** the words stay
  readable for their five seconds, and a still card is calmer than one
  that fades in late.
- **The coach tightens before it moves:** the child's eye stays where the
  lesson started; docking at the other end is the fallback.

### Tests (each fails without its change)

- `src/meta/players.test.ts`, `src/ui/screens/players.test.ts`: three
  kept, newest first; the key's old shape still read by an older reader;
  bringing back any one; a full storage keeps fewer; one row each.
- `src/app/sw.test.ts`: the privacy page kept at install, served offline,
  script-free; an open privacy page never holds an older build's cache.
- `src/meta/tilesSeen.test.ts`, `src/ui/homeTabs.test.ts`,
  `src/ui/screens/adventure.test.ts`, `family.test.ts`, `watch.test.ts`:
  the quiet NEW shows until the first visit, per player.
- `src/ui/banner.test.ts`: the clip's tip line size;
  `src/ui/clipBanner.test.ts`: the clip's banner after FIGHT!, never once
  the replay is left.
- `src/render3d/scoreboardCss.test.ts`: the name pill's whole words.
- `src/render3d/startCardSpot.test.ts`: the browser-measured scenes (390
  phone, 320 biggest text, tablet) and the countdown's box.
- `src/render3d/replayPill.test.ts`: the pill below the far King's number.
- `src/render3d/hudTray.test.ts`, `chatFaces.test.ts`,
  `emoteTrayRows.test.ts`: the 44 px bubble and the tray's rows.
- `src/app/slots.test.ts`, `src/render3d/result.test.ts`,
  `src/ui/breakReminder.test.ts`: the break line first, as its own lead.
- `src/ui/tutorialCoach.test.ts`: the coach against the measured tile;
  Skip only for its own finger.
- `src/ui/screens/lobbySteps.test.ts`, `src/ui/screenTitles.test.ts`, and
  `src/ui/homeTabs.test.ts` (shelfScrollBy): labels, titles, the tablet's
  Battle.

### How it was checked

Gates, in the worktree at the last code commit: `npx tsc --noEmit` clean;
`npx vitest run` 342 files / 4994 tests, all passing, exit 0, no
"Unhandled"; `npm run build:all` builds; `npm audit` 0 vulnerabilities;
`git diff 81b23b6 -- src/game` and `-- server` empty; `npm run
perf:budget` 26 runs, all within every gate (two Classic looks, ice and
snow, over the empty-board target but under its gate; nothing 3D changed
in this branch).

Browser, real touch on phones and the tablet, a mouse at 1440 x 900:

- Before and after on hook builds (ddbfdfe and this branch, DEV hooks to
  win a battle at once), both editions: the start card against every bar
  and number at 390 x 844, 320 x 640 with the biggest text and 1024 x
  768; the replay pill; the name pill with every bot name at 320, 360 and
  390; the bubble and the full tray against your King's number at 320,
  360, 390 and the tablet; results with the break reminder due (a
  Gatekeeper win, a trophy win with a gift) at 390 and 320; the guided
  battle played through by taps at 320 (biggest text) and 390 (no tap
  ever landed on the coach or opened "Skip the tutorial?"; before, it did
  at 320 in the Golden Age); the room's labels and every title at 320;
  Home on the tablet right after the guided battle; a clip's banner traced
  frame by frame.
- The shipped build (`npm run build:all`, the production relay), both
  editions, at 390 x 844, 320 x 640 (biggest text), 1024 x 768 and 1440 x
  900: Home with no text under 12 px and nothing past the edge; the quiet
  NEW on Family turns and Watch again (none on the Adventure for a player
  who already played it), Watch again's gone after one visit; the Trophy
  Trail title whole; the room's labels whole; the Grown-ups corner, past
  the hold, listing three players to bring back with their own buttons; a
  Gatekeeper's start card covering no tower number (390: 115-187 px, 320:
  272-387, tablet: 161-233); the full tray never over your King's number,
  bubble 52 x 52 or more; the privacy page opened offline from the kept
  copy (no scripts); no errors in the console.

### Pictures

Kept outside the repo (the round's scratch folder, handed over with the
report), DPR 2, `-before` from ddbfdfe and `-after` from this branch:
01 start card (390 Classic, 320 Golden Age), 02 results with the break
reminder (Gatekeeper at 390, gift at 320, both editions), 03 the name band
at 320, 04 the full emote tray (320 both editions, tablet), 05 the replay
pill, 06 a clip's title and tip line (before: not on screen at all at DPR
2), 07 the guided battle's coach (Golden Age, 320, biggest text; before
also the Skip dialog it opened), 08 the room's labels, 09 the Trophy Trail
title, 10 the tablet's Home after the guided battle, 11 the quiet NEW
marks.

### Still open

- In the Golden Age at 390 with the biggest text, the longest opponent
  names ("روبوت المعركة اليومية") end in "…" in the top band (the pill's
  20-character cap, as before round 10); whole words otherwise.
- The emote tray's four-point sparkle face belongs to the art-names track.
- On a 320 phone right after the guided battle, Home scrolls to the gift
  shelf under the pointer, as designed (one column, Battle above).
- A clip's banner is up 1.6 s like every short banner; its title and tip
  are also on the clip's row and its end sheet.
- Seen in the pictures, not changed here: the Golden Age tray's top
  ornament (two four-point stars round a diamond) and the Sparks icon's
  four-ray spark on cards still waiting for Sparks. Both are changed on
  this round's art-and-names branch, so they go when it is merged.

### Arabic to check

- «أُزيل من هذا الجهاز.» (under each player to bring back; alternative
  «حُذف من هذا الجهاز.»). Masculine as the generic form.
- «يمكن إعادة آخر ثلاثة لاعبين أُزيلوا.» (the remove question;
  alternatives «يمكن إرجاع آخر ثلاثة لاعبين أُزيلوا.» or «نحتفظ بآخر ثلاثة
  لاعبين أُزيلوا.»).
- The NEW mark uses the existing «جديد».

## Round 6 rough spots, smoothed (round 8)

Five small things children ran into after round 6, plus a look over Home,
Settings and the battle at the smallest phone and a tablet with round 7 in.
Nothing about how a battle plays changed: `src/game` and `server` are
untouched since 81b23b6, SIM_VERSION and PROTOCOL_VERSION stay 3, so friend
games and replays with 81b23b6 still match. No new saved keys, no new or
changed words in either edition.

### What changed for children and parents

1. **Home on a small phone (320 x 640).** All three quests now fit on the
   Battle tab without scrolling, at every text size, in both editions.
   Before, the Golden Age at 130% needed a scroll for the third quest (26 px
   under the tab bar); now it clears the tab bar by 39 px. Only phones under
   720 px tall close up a little: smaller gaps, a slightly shorter Battle
   button, tighter setup chips and quest rows. No word gets smaller and
   every quest's Collect button stays 44 px tall. 390 x 844 and tablets look
   as before.
2. **The Season over card is compact.** The trophy, the title and the
   Collect button share one row; the line about waiting rewards and the
   leftover chips run across the card's full width under it. Every word
   stays and it is still one tap. With ten rewards waiting it went from
   205-489 px tall to 122-248 px on a phone (text size 100% to 130%). While
   it waits, the quest board on a phone closes up too. At 390 x 844 all
   three quests now stay in view under it at every text size in both
   editions (before, the third quest went under the tab bar in Classic at
   130% and in the Golden Age at 115% and 130%). On a tablet the card is
   shorter too (Golden Age at 115% and 130%: 255 to 157 px).
3. **Crew outfits show in battle.** The outfit a child picked in the Tower
   wardrobe never reached the battle: the battle's gate in front of the crew
   maker dropped it, so every crew fought in its usual clothes and only the
   wardrobe picture changed. That is fixed. The battle camera sees your
   crews from above and behind, where the big team hood or headgear and the
   team cape fill the view, so the outfit now also has a wide mantle in its
   colour over the shoulders, flaring past the head. At 390 x 844 it reads
   as a ring of green, teal or purple round each crew. Hood, headgear and
   cape keep the side's colour, and the outfit colours stay out of both
   teams' colour families (and away from the colour-blind palette's
   orange), so team colours mean what they meant. The wardrobe's picture
   draws the same mantle.
4. **Camp scraps read on every floor.** When the Classic Bone Camp folds up
   (and its Golden Age counterpart, the camp tent, which had the same
   problem on the sand courts), it now throws big scraps of canvas with an
   ink rim and stitches. A few are its own accent cloth (the Bone Camp's
   green patches, the tent's turquoise band), and a few lie on the ground a
   moment where it stood. Before, small plain cream petals vanished on the
   sand floors. Same particle pool, no new draw call, kept at the lowest
   graphics level too.
5. **Start-up messages wait for What's new.** "Ready to play offline!", the
   new season's line and "Save loaded!" no longer sit over the bottom of
   Home's sheet (What's new, Welcome back, the Ramadan and Eid greetings)
   and its Got it button. They wait, then show for their whole time once
   the sheet closes, or at once if Home is left under it. Both editions.
6. **Settings at 320 px (found in the look-over).** The three volume rows
   pushed "100%" past the sheet's edge (the right edge in Classic, the left
   in the Golden Age); the slider now gives way instead. In the Golden Age
   at 130%, Graphics' four choices did not fit one row and the last spilled
   past its box; a choice too wide for one row now wraps onto a second row
   inside its box. Where it fits, nothing moves.

### How it was checked

- Tests: 23cf772 has 265 files / 3866 tests, all passing on a quiet
  machine; this branch has 266 files / 3888 tests, all passing. Each new
  test fails without its change:
  - `src/ui/homeFit.test.ts`: the short-phone block only applies under
    720 px tall and never shrinks text or Collect buttons; the compact
    card's layout; the card keeps its words and one button in both
    editions; the volume row fits 320 px; Settings' choices wrap.
  - `src/ui/components.test.ts`, `src/ui/whatsNew.test.ts`: messages wait
    while held and show for their whole time; the sheet holds them and lets
    go when it closes or is taken down unseen, both editions.
  - `src/render3d/scene/views/towerLooks.test.ts`: the battle's gate hands
    the outfit on; the scene builds its crew provider with that gate.
  - `src/render3d/cast/outfits.test.ts`, `src/ui/screens/wardrobe.test.ts`:
    the mantle is wider than every crew's head piece in both editions,
    shows well over twice the old collar to the camera from behind, takes
    the outfit's colour; the wardrobe picture matches.
  - `src/render3d/campLooks.test.ts`: the scrap cell, sizes and ground
    layer; on every arena look (round 7's Golden courts included) the
    scraps' cloth or ink rim stands at least 3:1 off the floor and the lane;
    each edition's accent cloth.
- Browser, shipped build on the production relay, real touch on phones:
  a returning player with What's new due and last month's season. At
  390 x 844, 320 x 640 (100% and 130%), 1024 x 768 (100% and 130%) with
  touch, and 1440 x 900 with a mouse, both editions: no message showed
  while the sheet was up, both showed after Got it; the Season over card
  went with one tap; no Settings value or choice past its box; a battle
  started; no errors.
- Home measured at 320 x 640, 390 x 844 and 1024 x 768, both editions,
  100% / 115% / 130% text, with and without the Season over card (ten
  rewards waiting), on 23cf772 and on this branch. Smallest text 12 px.
- Crews in each outfit at 390 x 844 in battle, both editions, before (no
  outfit at all) and after (a clear ring of colour); the camp folding on
  the sand floors in both editions, before and after.
- Look-over of Home's tabs, Settings and a battle at 320 x 640 (100% and
  130%) and 1024 x 768, both editions, with round 7 in: the two Settings
  spills above were the only ones found, now fixed; otherwise no sideways
  scroll, nothing cut off, nothing under 12 px, no buttons on top of each
  other. Seen but older than round 7 and left as it is: at 130% text on a
  320 px phone the opponent's name in the battle's top band is cut with an
  ellipsis mid-word ("Buil de...").
- Shipped size against 23cf772: main script +1.8 KB (+0.6 KB gzipped),
  styles +1.7 KB (+0.3 KB gzipped).
- perf:budget, `--matrix` (both editions, 390x844@2 and 1440x900@1), hook
  builds of 23cf772 and this branch on the production relay. Draw calls /
  triangles, empty battle and 12-card fight:

  | Level, player | View | Empty 23cf772 | Empty branch | Fight 23cf772 | Fight branch |
  |---|---|---|---|---|---|
  | Top, no outfit | Classic 390 | 96 / 251,210 | 98 / 251,234 | 175 / 634,378 | 175 / 634,378 |
  | Top, no outfit | Classic 1440 | 102 / 276,302 | 102 / 276,302 | 179 / 659,450 | 179 / 659,446 |
  | Top, no outfit | Golden 390 | 103 / 254,558 | 105 / 254,582 | 195 / 656,310 | 195 / 656,306 |
  | Top, no outfit | Golden 1440 | 111 / 272,762 | 111 / 272,762 | 203 / 674,514 | 202 / 674,606 |
  | Top, Plum, first arena | Classic 390 | 98 / 259,266 | 100 / 262,554 | 175 / 642,410 | 178 / 645,602 |
  | Top, Plum, first arena | Classic 1440 | 102 / 284,334 | 106 / 287,646 | 179 / 667,482 | 183 / 670,798 |
  | Top, Plum, first arena | Golden 390 | 105 / 260,086 | 109 / 267,350 | 196 / 661,942 | 199 / 669,078 |
  | Top, Plum, first arena | Golden 1440 | 115 / 281,306 | 111 / 282,490 | 206 / 683,174 | 201 / 684,214 |
  | Lowest, no outfit | Classic 390 | 65 / 107,053 | 65 / 107,053 | 128 / 209,046 | 126 / 208,902 |
  | Lowest, no outfit | Golden 1440 | 76 / 113,241 | 76 / 113,241 | 149 / 229,024 | 150 / 229,128 |
  | Lowest, Plum, 2100 trophies | Classic 390 | 71 / 121,269 | 73 / 122,389 | 134 / 223,114 | 138 / 224,406 |
  | Lowest, Plum, 2100 trophies | Golden 1440 | 76 / 116,631 | 76 / 117,439 | 148 / 232,338 | 149 / 233,222 |

  Every run above is within every gate (the lowest level's other two
  views too). Without an outfit nothing changes. With one, your three
  crews now really wear it, which costs about 1,000 to 7,500 triangles and
  up to 7 draw calls at the top level, about 1,000 triangles at the lowest
  (the 23cf772 column has no outfit in battle at all, because of the
  dropped outfit). One run is over a gate on both builds: the top level at
  2100 trophies (its own arena) in Classic at 1440x900, empty battle,
  302,554 triangles on 23cf772 and 305,866 here (gate 300,000). It was
  over before this round; see Still open.

### Fix pass (after the round 8 review)

**Home on a short phone with the Season over card.** The review found
that at 320 x 640 and 130% the Season over card left 0 of 3 quests in view
(Golden Age) or 1 of 3 (Classic). On phones under 720 px tall, while the
card waits, Battle, Play a friend, the setup chips and the quest board now
come first and the card follows them, one short scroll down (a CSS order
on Home's short-phone block; 390 x 844 and tablets keep the card first).
Checked at DPR 1, both editions, 320 x 640 at 100%, 115% and 130%: all
three quests above the tab bar every time (the Golden Age at 130%: the
board's lower edge 1 px from the tab bar, its rows inside it), the card
right under the board. A test pins the order on short phones only.

### Still open

- On a short phone the Season over card is one scroll down while it waits
  (above); its Collect is the same one tap once there.
- The New cards sheet and a new thing's moment do not hold messages; they
  open on a later visit to Home, not at start-up.
- The empty battle on the 2100-trophy arena in Classic at 1440x900, top
  graphics level, is about 2,500 triangles over the 300,000 gate on
  23cf772 already, and about 5,900 over with an outfit worn. The arena,
  not the crews, is most of it; trimming it is for the arena's owner.
- The opponent's name at 130% on a 320 px phone (see the look-over).

### Arabic to check

No new or changed Arabic words.
