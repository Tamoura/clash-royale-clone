# Round 5, tablet menus (S28)

Branch `r5/tablet-menus` from 8fcfbcc. Menus that use the whole tablet
screen. Only what is drawn and shown changed: `git diff 8fcfbcc -- src/game`
is empty, SIM_VERSION and PROTOCOL_VERSION stay 3, no stored key, setting,
card id, cache name or save format changed, and there are no new words.

## What changed for children

On a screen at least 760 px wide and 600 px tall (every tablet either way
up, and laptops; never a phone, upright or on its side). Phones look and
work exactly as before.

- **The arena fills the window.** Home's arena picture now spans the whole
  window instead of a phone-wide column with dark bands beside it. On a
  tablet on its side the far corners of the arena world fade softly into
  the menu colour (the world is a square of ground about as wide as the
  arena and its trees or houses). On an upright tablet the window onto the
  arena is taller (46% of the screen, was 38%), so the arena shows bigger.
- **Two columns.** Home's tabs lay their parts side by side: Battle (the
  Battle button, its setup and the Crown Pass, Trophy Trail and free chest
  tiles) beside the chest slots and daily quests; Shop's workshop beside
  the chests; Events' tiles beside the Crown Pass track; Profile's player
  card beside the achievements. In the Golden Age the first column is on
  the right.
- **Cards: deck beside collection.** The Cards tab shows the deck (and the
  Studio) beside the whole collection, each column scrolling on its own.
  The deck editor does the same, so a picked card and the spot to swap it
  into are both in view. On a tablet on its side the deck's column is the
  narrower one. On an upright tablet the deck shows three a row, as big as
  the collection's cards beside it (see "Review fixes" below).
- **Main buttons low.** Edit sits under the deck's cards, big (56 px), and
  stays in sight even when bigger text makes the deck taller than its
  column. Measured at the six sizes, both editions, 100% and 130% text:
  Battle's top edge at 46-54% of the screen's height, Edit at 46-79%, the
  deck editor's Save at 79-88%. The tab bar is at the foot as before.
- **Words one step larger.** Menu text is one step up the Settings text
  size: Normal reads as Large, Large as Larger, and Larger stays Larger (the
  top of the scale). Arabic keeps its own step on top, as before. The
  smallest menu text measured on a tablet was 13.2 px.
- **Chest slots keep their size.** The four slots under Battle no longer
  grow into 140 x 147 boxes with small "Empty" labels: they are 84-108 px
  tall with a bigger label (16 px Classic, 18 px Golden Age at 100%). The
  chest room shows its four slots in one row; the Shop's slots have the
  bigger label too.
- **Other screens** (Collection, Challenges, the deck editor, the chest
  room, Trophy Trail, Crown Pass) span the window with their content kept
  to the middle; Challenges sit side by side; sheets are up to 640 px wide.
- **A still arena on Low graphics.** On the Low level (picked in Settings,
  or Auto at its bottom level), with the tablet menus, the arena picture
  draws as usual for 1.5 s and then stops: it is a still picture, so weaker
  tablets do no work behind the menus. Turning the tablet, a settings
  change or a restored GPU draws it again, the same picture. Phones and the
  battle are unchanged.
- **The battle screen is exactly as before.** Every tablet rule is off
  while a battle is on screen.

- **The Champion Studio on a tablet**: its choices column beside the
  preview grows with the one-step-larger text (300 px times the menu text
  size), so the picture cards keep whole words ("Surprise" broke inside
  the word at the larger size). Added when round 5 was put together.

## How it is built

- `src/ui/tabletMenus.ts`: the size (760 x 600), its media query, and the
  Battle tab's window height on an upright tablet (the arena is framed for
  it in `screens/home.ts`, which frames it again when the tablet turns).
- `src/ui/styles/tablet.css`, imported last in `main.ts` so it wins over
  the phone rules. Outside the tablet size it only says that the two
  columns are `display: contents`, so on a phone the parts read in the same
  order as before. The menu-only rules key on `:root:not([data-layout])`
  (layoutWire.ts sets `data-layout` while a battle is on screen).
- `src/ui/tokens.css`: the type tokens follow `--text-scale-menu`, which is
  the Settings size unless the tablet stylesheet lifts it.
  `index.html` has the same `#app` rule for the first paint.
- `splitColumns`, `columnScroll`, `restoreColumnScroll` and `scrollerOf`
  in `src/ui/screens/frame.ts`. Home, Profile and the deck editor fill the
  two columns in the order the parts had.
- `src/app/lifecycle.ts`: the frame pacer's still mode (`STILL_SETTLE`,
  `STILL_REDRAWS`, `stillDiorama`).

## How it was checked

- `npx tsc --noEmit` clean. `npx vitest run`: 220 files, 3,330 tests, all
  passing (8fcfbcc: 218 / 3,301). New: `src/ui/tabletMenus.test.ts` (the
  sizes, phones and the battle untouched, the text step, the window height
  twin, the layout rules, the import order), `src/ui/tabletColumns.test.ts`
  (the column helpers), and the still mode in `src/app/lifecycle.test.ts`.
- `npm run build:all` OK. Shipped `dist`: 3,130,702 bytes at 8fcfbcc,
  3,136,619 now (+5.9 kB; no new pictures or fonts).
- `npm run perf:budget` on test-hook builds of 8fcfbcc and of this branch,
  run one after the other on the same machine: all runs within every gate
  and the same within the usual ambient wobble. Draw calls, Classic 390 /
  Classic 1440 / Golden Age 390 / Golden Age 1440: empty battle 96 / 102 /
  105 / 111 (8fcfbcc 98 / 102 / 105 / 111), fight 174 / 179 / 196 / 202
  (8fcfbcc 175 / 179 / 196 / 203). Triangles within 0.02% (empty 251,210 /
  276,302 / 254,582 / 272,762; fight 628,806 / 654,018 / 655,830 /
  674,018). The battle draws nothing new: the only drawing change is the
  still arena behind the menus.
- Production build served by the production relay, Playwright Chromium:
  - Phones unchanged: every box in every Home tab and the deck editor (size,
    place, font size) compared with the 8fcfbcc build, with real touch for
    the tabs and Edit, at 320 x 640, 390 x 844, 430 x 932 and a phone on its
    side (844 x 390), both editions, 100% text; and 320 x 640 and 390 x 844
    at 130%: identical. The page column and the canvas are the same too.
  - The battle unchanged: HUD and tray boxes, font sizes, the canvas size
    and the layout mode compared with 8fcfbcc in a bot battle at 768 x 1024,
    820 x 1180, 1024 x 768, 1180 x 820, 1366 x 1024 and 1440 x 900, both
    editions: identical (leaving out the Sparks fill, the clock and the name
    chips, which differ from battle to battle).
  - The six tablet sizes (1440 x 900 with a mouse), both editions, 100% and
    130%: no sideways page scroll, nothing under 12 px (smallest 13.2 px),
    the columns mirrored in the Golden Age (the deck's column on the right),
    the button heights above, chest slots 84-108 px tall.
  - Real touch at 768 x 1024 (both editions), 820 x 1180 (Golden Age),
    1024 x 768 (Classic), 1180 x 820 (Golden Age) and 1366 x 1024 (Classic),
    a mouse at 1440 x 900 (both editions), and real touch on phones at
    320 x 640 and 390 x 844 (both editions): Cards,
    Edit, pick a card, swap it into the deck (the swap prompt and the deck
    both in view without scrolling on every tablet), Save (the deck is
    saved); a chest slot opens the chest room, its four slots in one row on
    a tablet and two rows on a phone, as before. No page or console errors.
  - Low graphics: at 1024 x 768 and 820 x 1180 the arena picture does not
    change between 3 s and 6 s (0 pixels), at Medium it does, and on a
    390 phone at Low it still moves. Turning the tablet draws it again,
    framed for the new window.
  - The edition gate on a tablet is centred as before, with the bigger text.
- Pictures for the owner (DPR 2, before | after): Home's Battle tab and the
  Cards tab at 1024 x 768, 820 x 1180 and 1440 x 900, both editions, in the
  scratch folder `r5/scratch-tablet-menus` (`owner2-<edition>-<size>-<tab>.png`).

## Review fixes (after integration)

- **Upright tablet: bigger deck cards.** Four a row in its half made the
  deck phone-sized (82 x 130 at 820 x 1180; 8fcfbcc had 134 x 178) with
  about 400 px of its column empty. It now takes three a row, the size of
  the collection's cards beside it: 112 x 160 at 820 x 1180 (Golden Age
  112 x 168), 103 x 151 at 768 x 1024. On its side the deck stays four a
  row.
- **No deck card under Edit.** The earlier line "at 1024 x 768 all eight
  cards and Edit fit in both editions" held only in Classic: in the Golden
  Age the second row's two-line names ended 4 px under the pinned Edit row
  (39 px at 130% text, 5 px at 1180 x 820 with 130%). Now, wherever the
  deck would end under the pinned Edit, its pictures get a little shorter
  (`src/ui/screens/tileFit.ts`, called from the Cards tab in `home.ts`:
  the grid gets `--tile-art`, the picture is cropped to its middle, never
  under 0.7 of its width). Square wherever there is room; phones never.
  Measured with the reviewers' probe on the production build, the six
  tablet sizes, both editions, 100% and 130%: 0 px hidden everywhere
  (Golden Age 1024 x 768: pictures at 0.93 of their width at 100%, 0.70
  at 130%).
- Tests: `tabletMenus.test.ts` (the upright rule, the picture rule) and
  `src/ui/screens/tileFit.test.ts` (where Edit sits once pinned, a fit with
  the measured Golden Age numbers, phones untouched).

## Still open

- The arena world is small: on a tablet on its side its corners are hidden
  by the fade, not by more scenery. A wider world would need new set
  dressing (render3d, and the battle's budget).
- Home's tab panels are not checked whole in a unit test (the test DOM does
  not parse HTML); the browser comparison above covers their order.
- Not tried on a real tablet: Safari's `:has()` (the Cards panel's own
  scroll) needs iOS 15.4 or later; older ones scroll the panel as a whole,
  which still works.
- Closed when round 5 was put together: the Events tab's Draft tile no
  longer uses a dice picture (the screens part gave it the cards picture).

## Arabic words to check

None: this round adds no words in either language.
