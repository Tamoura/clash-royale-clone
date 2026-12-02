# Round 4: battle feel (2026-12-02)

Round 4 went out in two parts on the working branch:

- Part one, f4df92a "Merge: round 4, part one (spells, sounds, defenders)",
  already published: spells, own sounds, the level-up moment and
  defenders behind your towers.
- Part two, 2cf88a1 "Merge: round 4, review fixes and the hand tray",
  merged `r4/integrate` (7ceadaa) on top of the card tips change (78a2710).
  Two commits after it fix where round 4's hand tray meets the card tips:
  5ee48fc and 4329aaf (see "Where the hand tray meets the card tips").

Eight ideas, named by their id and by what players see. The track notes
have the detail: `spells-fx.md` (S12, S03, S04),
`own-sounds-and-level-up.md` (S57, S35), `defenders-visible.md` (S05),
`hud-tray.md` (S27) and `overtime-rules.md` (S64).

## What changed

### Spells (both editions)

- **Spells land with their hit** (S12). A Fireball now falls in 0.13 s
  (was 0.32) and the Arrows fly in 0.13 s (was 0.55), so they land as the
  damage number and the health bar drop show. Measured at a true 60 frames
  a second: the Fireball lands on frame 7 to 9 (was 19 to 20), the last
  arrow on about frame 15 (was about 58). The Fireball's boom now waits
  for its landing. The battle still does the damage at the cast, as
  before.
- **Spells you can see land on towers** (S03). A spell that hits a crown
  tower bursts over the tower's roof, with a short ring and a few stone
  chips, so the tower never hides it. Fireball, Arrows, Zap, Tornado, Bone
  Barrel, Comet, the King's Salvo, the Lightning Wizard's landing and the
  Thunder Knight's slam all do this. Zap is a thicker bolt that stays lit a
  little longer, with a short blue flash on the ground. Over a roof the
  Zap's light starts just after the two-frame screen flash, so the King's
  keep no longer turns white for two frames. Spell bursts keep most of
  their pieces on the lowest graphics settings.
- **Swarm puffs** (S04). Bone Swarm, Skeletons, Bats and other small
  troops land and fall with a short puff in a soft version of their team
  colour (Classic adds three quick bones; the Golden Age keeps a sand puff
  with no bones). At most six show at once. This does not remove the
  "white cloud" of a big swarm: the pale mass is the troops' own bodies
  (cream skulls, white turbans). See "Still open".

### Sounds (both editions; measured, not heard)

- **Every spell and fall sounds like itself** (S57). Heal plays warm rising
  notes, Tornado a swirling wind, the Bone Barrel a wooden thunk, the
  Thunder Knight's slam a heavy thud; none of them borrows the Arrows
  sound any more. The Lightning Wizard's landing crackles, the Balloon
  drops its own bomb, the Little Steel Guard has its own voice. Buildings
  crunch when they fall; a side tower falls with a crown chime that rises
  when you take the crown and falls softly when you lose one; the King's
  tower falls in two steps. A ranged hit lands with a soft wooden tok, at
  most eight a second however big the fight.

### Your own towers and troops (both editions)

- **See your defenders behind your own towers** (S05). When one of your
  troops stands right behind one of your towers, the part of the tower in
  front of it thins out in a soft window shaped like the troop. The tower
  keeps its outline. Enemy towers never thin out, and the guest's turned
  board in a friend game works the same.

### The hand tray (S27, both editions)

- The Next card is bigger: 52 x 65 px on a 390 px phone (was 34 x 43), 40
  x 50 on a 320 px phone (was 25 x 31), with a small gold arrow pointing
  into the hand. Its label "Next" / "التالية" is 12 to 14 px.
- The chat bubble sits at the top of the tray's first column, up off the
  bottom corner where palms rest, with a 48 x 48 px touch area. On wide
  screens it is 48 x 48 and raised 24 px, with KING above it.
- The KING ring shows your own King's face, in a rim of your team colour
  (the colour-blind palette's too), with the power's icon as a small badge.
  Classic: the crowned king with the pink gem. Golden Age: the crown over a
  white turban. The ring pulses gently once charged (no pulse with reduced
  motion).
- The tray is no taller. The hand's four cards gave 4 px each to the
  wider Next column on a 390 px phone (63 px, was 67), so the tray is a
  few px shorter and the board keeps its size.

### Card info (S35, both editions)

- **A real level-up moment.** Upgrading a card in card info: the card
  hops, ten gold stars burst, the numbers that grew swell in green, and a
  rising three-note chime plays (the coin chime stays for rewards). With
  reduced motion a still "Level 2!" / "المستوى ٢!" stamp shows instead.
  It is over in 1.1 s and a tap ends it without buying a second upgrade.
  The review round gave the hop 14 px of room so the card's top edge is
  never cut, and keeps the Arabic stamp on one line.

### Other fixes from the review round

- A tower's health number no longer jumps to the other side of its bar
  for a frame when a Fireball shakes the screen.

### Written rules (S64)

- `overtime-rules.md` now says what the game does: 1 minute of overtime,
  triple Sparks all the way, troop and building hits on towers 3x,
  spells not tripled. The kids' guides and the README give no wrong
  numbers.

## Where the hand tray meets the card tips

The card tips change (78a2710, `card-tips.md`) and the hand tray (S27)
were built apart. Merged, three things needed fixing; each was measured
on a test build of the merge, then fixed with tests:

- **The card's info box over the side column** (5ee48fc). A finger hold
  (or a mouse rest) on the third or fourth card puts the box beside it,
  over the tray's first column. Its foot cut through the "Next" tab and its
  top through the chat bubble, so half a word and half a bubble peeked out
  at its edges. While the box overlaps either one, that one now steps out
  of sight (nothing moves) and comes back when the box goes.
- **"Sparks full! Play a card!" on a phone on its side** (4329aaf). The
  bigger Next card made the stacked hand panel taller, so the hint no
  longer fits above it and sits inside the panel's top, across the Next
  card's face, as if it meant that card. The Next card now steps out of
  sight while the hint is there.
- **The hint and the chat faces** (4329aaf). The chat bubble's menu of
  faces opens over the hand's start, where the hint sits on a phone; with
  both up they overlapped (also before round 4). The hint now waits out of
  sight while the faces are open.
- One test changed on purpose, and the merge says so: the card tips test
  that pinned the 390 px phone's box fully inside the tray now allows the
  modelled longest Golden Age line onto the tray's own 3 px top frame. The
  hand's cards are 4 px narrower for the bigger Next card, so the tray is
  5 px shorter. In the browser that box is three lines, 99 px, and stays
  10 px inside the tray.

Measured after the fixes (test build, the longest card lines in the hand,
every card held in turn):

- The info box never covers the board or a health number, at 320x640,
  360x740, 390x844, 430x932, 768x1024 (100 and 130% text), 844x390,
  1024x768, 1440x900 (100 and 130%) and 520x900 with a mouse, in both
  editions. In the tray it reaches at most 7 px over the tray's top edge
  (the board starts 21 px or more above the tray); in the wide layouts it
  sits above the hand panel over the scenery, or inside the panel, as the
  card tips notes describe.
- The hint, the chat faces, the KING ring and the Next card no longer
  overlap each other at 320x640, 390x844 (100 and 130%), 768x1024,
  844x390, 1024x768 and 1440x900, both editions.
- The tutorial coach never touches the Next card, the chat bubble, KING or
  the hint in any lesson step at 390x844, both editions.
- Card tips off: a 2.5 s hold shows nothing and the drag still places the
  card (shipped build, both editions).
- Board fit: both Kings' tops, every health number and the whole field
  stay clear of the top bar, the tray or hand panel, KING and the chat
  bubble at 320x640, 360x740, 390x844, 430x932, 844x390, 768x1024,
  1024x768 and 1440x900, both editions, 100 and 130% text, host and guest
  view. The field ends 21 to 59 px above the tray on tall screens.

## What stayed the same

- **Battle rules.** `git diff db75fc8 -- src/game` is empty. SIM_VERSION
  and PROTOCOL_VERSION stay 3, so replays recorded before round 4 play
  back the same. Results, the tie line and replays use the true numbers.
- **Saves.** No card id, storage key, cache name, data-edition value or
  save-code format changed, and round 4 added no stored key. An old save
  code made on the db75fc8 build loads on this one in both editions with
  trophies, gold, gems and losses unchanged.
- **Card tips.** Everything in `card-tips.md` holds: the small box, the
  0.8 s hold and 0.6 s rest, the Settings switch, the hint's rules and the
  tutorial coach's docking.

## How it was checked

- `npx tsc --noEmit`: clean. `npx vitest run`: 218 files, 3,301 tests, all
  passing (db75fc8: 210 files, 3,127 tests). `npm run build:all`: OK.
  `npm audit`: 0 vulnerabilities. The shipped bundle has no test hook.
- `git diff db75fc8 -- src/game`: empty. SIM_VERSION 3, PROTOCOL_VERSION 3.
- `npm run perf:budget` on test builds served by the production server:
  every run within every gate, db75fc8 then this branch. Draw calls, empty
  battle / 12-card fight: Classic 390x844@2 98 / 174 then 96 / 174;
  Classic 1440x900 102 / 178 then 102 / 180; Golden Age 390x844@2 105 /
  197 then 105 / 197; Golden Age 1440x900 111 / 201 then 111 / 203.
  Fight triangles 628,802 / 653,874 / 655,902 / 673,878 then 628,810 /
  654,066 / 655,906 / 674,066 (the empty battle is the same within 24).
- The shipped build (`NODE_ENV=production node dist-server/relay.mjs`),
  Playwright Chromium, both editions, no page or console errors anywhere:
  - A brand-new player: the edition gate, the whole tutorial played, Home,
    a bot battle (fast drags, press-pause-drag, tap then tap, a hold for a
    card's info, hold then drag), the Card info screen, Card tips off (a
    hold shows nothing, the drag still places) and on again.
  - Bot battles on a phone: a Knight behind your left tower (seen through
    it), Fireball and Zap on the enemy's side towers, Arrows on the King, a
    Bone Swarm at the bridge, the chat faces, KING tapped too early (its
    "Charging" bubble overlaps nothing) and again once charged (King's face
    shown, power used). Sandbox battles (Classic phone, Golden Age tablet)
    with the same spells ran into overtime at 0-0: banner and chip shown.
  - A card upgrade: Level 1 to 2, gold spent once, hop, 10 stars, the card's
    top 2.3 px inside the edge (was cut by 11.7 px), the three-note chime;
    the Golden Age still stamp on one line at 320 px with 130% text.
  - A two-page friend match per edition: both pages agree on clock and
    crowns; on the guest's turned board every health number is clear, the
    King's face shows, the guest's Knight shows through the guest's own
    tower, the host's Fireball hits it, and a held card's info sits in the
    tray with Next and the chat bubble out of sight. Two later plays waited
    out their 90 s for Sparks because the shared battle ran slowly on this
    loaded machine; the same plays were seen in the bot battles.
  - An old save code from the db75fc8 build loads in both editions.
- The seam measurements above ran on a test build of this branch (the
  hook is needed to read the field's place on screen), at DPR 1.
- Pictures for the owner (DPR 2, before = the published 78a2710, after =
  this branch): the hand tray on a phone and a tablet in both editions, a
  card's info on a phone (finger hold) and at 1440 (mouse rest), a Zap on
  the King (the frame that went white), the level-up hop and the Golden Age
  still stamp. The Fireball landing, defenders and the level-up moment
  from part one were not redone except where the review round changed
  them; the Bone Swarm did not change in part two.

## Sounds: measured, not heard

Nothing here was listened to: there is no speaker. Every new sound was
rendered offline through the game's own sound code and measured (peak,
loudness, length, spectrum, and against War Drums in its own band). No new
sound plays louder than the Fireball, every fall peaks lower than the old
collapse, and the 20-second battle mix is as loud as before with a lower
peak (`own-sounds-and-level-up.md` has the numbers). In the browser only
start times and notes were checked (the Fireball's boom 0.13 s after the
cast; the level-up chime's three notes). The family should listen to the
sampler, on a phone speaker too.

## Still open

- **A Bone Swarm still looks like one white cloud** (S04, needs an owner
  decision). The puffs are team-coloured now, but most of the pale mass is
  the swarm's own bodies: cream skulls in Classic, white turbans in the
  Golden Age, on a pale courtyard. Options: team-colour caps or helmets on
  swarm-sized troops, smaller or darker heads, or a team-colour ring under
  each one. Check any of them on the Golden Age courtyard at 320 px.
- The Mirror plays the sound of the card it copies (the battle reports it
  as that card; telling it apart needs a battle change).
- The Thunder Knight's slam sounds and shows at his deploy, while his body
  lands 0.26 to 0.35 s later (a troop's entrance, outside these ideas).
- The spell's damage still applies at the cast: the number and bar now
  show about 7 to 8 frames before the Fireball lands (was 19 to 20).
- Found while checking, also on the published build: at 320x640 with
  130% text in the Golden Age, "Sparks full!" falls back to the middle and
  covers one health number (no spot is free of numbers there); at 320x640
  with 130% text in Classic, the far King's number touches the bottom of
  the opponent's name banner; the open chat faces cover one health number
  on tall phones while the menu is open.
- The King's face is drawn once per battle start (one small offscreen
  picture). Not timed on a real low-end tablet, nor is the see-through
  window (S05).

## For the family's Arabic reader

Every Arabic line is best effort. English meaning in brackets.

- المستوى ٢! (Level 2!): the still level-up stamp shown with reduced
  motion; other levels read the same way, for example المستوى ١١!. It
  uses the card level line's words with an exclamation mark, and stays on
  one line (word and number together). Please check that it reads well,
  and say if a break between the word and the number would ever be
  acceptable.
- No other new Arabic words in round 4. The hand tray reuses التالية
  (Next) and الملك (KING); the card tips words are on the list in
  `card-tips.md`.
