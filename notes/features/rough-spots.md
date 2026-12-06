# Rough spots

Round 10 smoothed the rough spots rounds 7 to 9 left (first section); round
8 smoothed round 6's (further down, unchanged).

## Round 10: rough spots from rounds 7 to 9 (work in progress)

Branch `r10/rough-spots`, from ddbfdfe. Nothing about how a battle plays
changes: `src/game` and `server` untouched since 81b23b6, SIM_VERSION and
PROTOCOL_VERSION stay 3.

Done so far (each with a test; browser numbers in "How it was checked"):

- Bring back keeps the last three removed players (newest first) instead of
  one (`src/meta/players.ts` KEPT_REMOVED; the Grown-ups corner lists each
  with badge, name and trophies). The key keeps its round 8 shape at the top
  (the newest), the older two in `older`, so an older tab still finds the
  newest.
- The privacy page is kept by the offline worker (`public/sw.js` PAGES) and
  opens offline from the Grown-ups corner's link; still script-free.
- A quiet NEW (standing still) on the Adventure, Family turns and Watch
  again tiles until each screen is first opened (`src/meta/tilesSeen.ts`,
  device key `cr-clone-tiles-seen`, each player's own, never in a save
  code). A player who already played the Adventure sees none there.
- A show-me clip's tip line is body-text size (16 px, 18 px in the Golden
  Age; it was 12.9 to 13.9 px): `BANNER_DETAIL_SIZE` in `src/ui/banner.ts`.
- The opponent's name in the battle's top band breaks only between words
  (at 320 px with the biggest text it was 27 px wide, "Cycl/er…").
- A Gatekeeper's or puzzle's start card moves to the nearest spot clear of
  every tower's bar and number and the top band's chips, keeping off the
  countdown where it can (`src/render3d/startCardSpot.ts`).
- The replay speed pill goes below the far King's number and bar.
- The chat bubble is 44 x 44 to the eye; with Crown Pass emotes the faces
  fill the tray in two rows on phones and wrap into rows of four on a
  tablet, never over your King's number.

- Results: the break reminder sits right under the verdict (before the
  crowns and a gift) and is compact; a Gatekeeper's "A new look for your
  towers!" sits beside the portrait. Both in view on a 390 phone; the break
  card in view at 320 with the biggest text and a gift.
- The guided battle's coach tightens or docks at the other end rather than
  cover the glowing tile, and its Skip link answers only a finger pressed on
  it.
- The room's step labels and every screen's title (the Trophy Trail's
  included) keep whole words at 320 with the biggest text.

Still to do in this round: Home's Battle button on a tablet after the
guided battle, the look-over, pictures and gates.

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
