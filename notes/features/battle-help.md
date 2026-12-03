# Round 5, battle help (S30, S66) and three seams

Branch `r5/battle-help` from 8fcfbcc. Only what is drawn, shown, said or
paused on screen changed: `git diff 8fcfbcc -- src/game` is empty,
SIM_VERSION and PROTOCOL_VERSION stay 3. One new device key
(`cr-clone-battle-help`) and one new setting (`leftHanded` in
`cr-clone-settings`); both are registered in `src/meta/saveKeys.ts` as
device data, so neither goes into a save code.

## What changed for children

### The first lesson teaches tap, tap (S30)

- Lesson 1 now says "Tap the Knight, then tap the glowing tile!" (Golden
  Age: اضغط على الفارس، ثم على المربع المضيء!). The glove taps the card,
  hops over and taps the tile; once the Knight is picked it taps only the
  tile. With reduced motion it rests on the next thing to tap.
- Lesson 2 (the Musketeer) adds a small line under the coach: "You can
  drag the card there too." Its glove still shows a drag. Dragging works
  in every lesson, as before.
- The dim-screen nudge says tap too: "Tap the glowing Musketeer card, then
  the spot!", or "Now tap the glowing spot!" when the card is already
  picked.
- The words live in the overlay's own STEP_TEXT; the locked sim keeps its
  old text (tutorial.ts is untouched).

### A new enemy's picture card (S30, solo battles only)

- The first time the computer plays a card the child has never met (not
  in their collection, never shown before), the battle pauses and a small
  card appears over the hand's tray: "New!", the enemy's picture and name,
  and "Beat it with:" with the picture and name of a card the child owns.
  A gold ring on the board shows which troop it is (for a spell, where it
  landed). OK, a tap anywhere, Enter, Space or Esc goes on.
- The card to name comes from the cards' own good-vs data
  (`cardBlurbs.ts`): first the cards listed as beating it, then the cards
  that list it as one they are good against; only cards the child owns,
  the ones in this battle's deck first. If the child owns none, a kind
  line instead: "Watch what it does, then try a card!"
- It never comes while a card is picked or dragged, or while a hand
  card's info is up: it waits (at most 6 s of battle time) for the hand to
  be free, and is otherwise left for that card's next play.
- How often: at most two new-enemy cards a battle, at least 20 seconds of
  battle time apart. A card held up by this is not marked as met, so it
  comes another time.
- Met cards are remembered on this tablet only (`cr-clone-battle-help`). On
  a new tablet a card may say "New!" once more; no harm.
- Challenges' scripted waves are not "played cards" (the sim spawns them
  without a play), so they bring no card; challenges have their own goal
  card.

### An enemy held still (S30, solo battles only)

- A finger (or mouse button) held still for 0.8 s on an enemy troop or
  building pauses the battle and shows the same picture card for it,
  without "New!". It picks the enemy under the finger when the press
  starts, so one that walks on a little during the hold is still the one
  shown. Nothing happens while a card is picked (the press then aims the
  card), on empty ground, on towers, or on a digger still underground.
- It does not clash with the hand cards' hold: that one is on the tray's
  cards, this one on the board, and only with no card picked. After a
  card closes, a new hold waits 1 s, so one long press never opens two.

### Waking the King by accident (S30)

- When the child's troop, spell or King power hits the enemy King while
  both side towers stand (he wakes up), a once-ever tip: "Hitting the King
  wakes him. Take a side tower first!" (ضرب الملك يوقظه. أسقط برجًا جانبيًا
  أولًا!). Taking a side tower also wakes him; that never brings the tip.
- In a solo battle it pauses for it, in the same small card with a crown,
  at most once ever (it keeps the 20 s gap from a new-enemy card). In a
  friend game, which never pauses, it waits for the result screen, in the
  coach tip's box. If a solo battle ends before it could show, the result
  screen carries it too.

### Never in a friend game or a replay

- Friend games never pause and show none of these cards (the King tip
  waits for the result screen). Replays and the guided first battle show
  nothing and remember nothing.
- The pause is a sim hold (the same one the battle menu uses) plus a
  frozen presentation: the battle clock and loop stop, nothing in the
  battle changes, and a replay plays back the same (a test runs a battle
  with and without a 3-second hold and gets the same checksum).

### The Card tips switch covers the new cards too (decided)

Settings, Feel, "Card tips" now also turns off the new-enemy card and the
enemy hold. Why: both are card info in battle, and the owner asked for
card tips that come only when asked and can be switched off; the
new-enemy card is the one card tip that comes unasked (rare and paused,
over the tray, never over the board), so a grown-up who switched card tips
off expects it off too. One switch, not two. The line under the switch
now reads "Hold a card or an enemy. Or rest the mouse on a card." The King
tip is a once-ever coach tip and is not covered.

### Left-handed (S66)

- Settings, Feel, "Left-handed" (off by default), with the line "KING
  and Next swap sides." On a phone or a tall tablet the tray mirrors:
  KING at the left end under the left thumb, Next and the chat bubble at
  the right end. The hand's four cards keep their order (keys 1 to 4).
- In the wide layout (landscape, laptops) the two panels swap: the hand
  with Next on the left; the clock, the scores, KING and the chat bubble
  on the right, the clock at the screen's edge. A right-handed child
  already has KING under the left thumb there (the hand panel is on the
  right), so the switch gives the left hand the cards, the thing it taps
  most when a tablet on its side is held in both hands.
- The line under the switch first said "KING moves to the left side".
  That was true only on a phone or an upright tablet: on a tablet on its
  side KING moves to the right. A menu cannot know which layout the next
  battle uses (the tablet may turn), so the line now says what is true
  in both: KING and Next trade sides. leftHanded.test.ts reads the mirror
  rules for both layouts and checks the line against them. Owner choice
  if wanted later: keep KING on the left in the wide layout too (it would
  have to share the left side with the hand panel).
- What hangs off the tray follows: Next's arrow points into the hand from
  the other side, the chat bubble's tail and its faces turn round, KING's
  "Charging" bubble opens toward the middle, the Sparks hint's two ends
  swap, and a card's info box (it already sits on the side with more
  room) breaks a tie the other way, so the mirrored box is the exact
  mirror image (tested at 320, 390 and 820 wide, both editions, 100 and
  130% text). The new picture card sits across the tray or above the hand
  panel, on whichever side the panel is.
- The Golden Age, decided: the battle tray is laid out left to right in
  both editions today (KING on the right, under a right thumb), and
  handedness is about the hand, not the script. So the switch means the
  same in both: Left-handed puts KING at the left end. Flipping the tray by
  edition would put KING under a right-handed Arabic reader's left thumb.
  The words inside the boxes still read right to left.

### Three seams from round 4

- The open chat faces covered your King's health number on a tall phone.
  They now open inside the tray, hanging from the chat bubble beside the
  side column (over the Sparks rail and the cards' tops while a face is
  picked), never over the board. Measured: 4 px inside the tray's top at
  320 to 768 px wide.
- Golden Age, 320 x 640, 130% text: "Sparks full!" fell back to the
  middle and covered your King's number. At the hand's ends the words now
  narrow to stop 4 px short of the number beside them, so the left end
  fits ("العب / بطاقة!" on two lines, 3 px clear of the King's number);
  if no spot is free at all, the words wait and the cheapest card's pulse
  and the full bar say it alone.
- Classic, 320 x 640, 130% text: the far King's number touched the bottom
  of the opponent's name chip (no side of its bar was clear). With no
  clear side, a plate now moves down just off the chip it meets (by at
  most one plate's height), keeping the usual 2 px. Plates that had a
  clear side are unchanged.

## How it was checked

- `npx tsc --noEmit`: clean. `npx vitest run`: 222 files, 3,363 tests, all
  passing (8fcfbcc: 218 files, 3,301). `npm run build:all`: OK. The
  shipped bundle has no test hook. `git diff 8fcfbcc -- src/game`: empty.
- New tests: `match/foeHelp.test.ts` (memory, new enemy, the counter from
  the good-vs data, the words, the rate limit, the King woken by a hit and
  by a side tower in the real sim), `ui/foeCard.test.ts` (the pause and
  sim hold, OK, keys, a tap, friend games, replays, the tutorial, Card
  tips off, the rate limit, a picked card, the long press, the King tip
  solo and on a friend game's result screen, a battle with and without a
  hold ends the same, where the card goes), `render3d/leftHanded.test.ts`,
  `render3d/chatFaces.test.ts`, and additions to `cardInfoSpot.test.ts`,
  `sparksHint.test.ts`, `towerHp.test.ts`, `prefs.test.ts`,
  `settings.test.ts`, `tutorialOverlay.test.ts`, `wordsPerLine.test.ts`.
- Tests changed on purpose (each commit says so): the two that pinned the
  old drag nudge; the Card tips line under the switch; the prefs defaults
  (new field); the hint's last resort (no spot instead of the middle).
- `npm run perf:budget` on hook builds served by the production relay,
  every run within every gate. Draw calls, empty battle / 12-card fight,
  8fcfbcc then this branch: Classic 390x844@2 98 / 175 then 98 / 175;
  Classic 1440x900 102 / 178 then 102 / 178; Golden Age 390x844@2 105 /
  195 then 105 / 196; Golden Age 1440x900 111 / 202 then 111 / 203. Fight
  triangles 628,930 / 653,874 / 655,702 / 674,014 then 628,942 / 653,878
  / 655,846 / 674,074; empty battles identical. Nothing new is drawn in 3D.
- Bundle: dist 3,149,201 bytes (8fcfbcc 3,130,698, +18.5 KB of script and
  style); no new fonts or pictures.
- Browser (Playwright Chromium, DPR 1 for checks):
  - The shipped build (`NODE_ENV=production node dist-server/relay.mjs`,
    no hook), real touch: Settings' Left-handed switch tapped on (Classic
    390, Golden Age 320 at 130%, Golden Age 768 tablet; 1440 with a
    mouse), the tray mirrored in battle; the bot then played a card the
    child had never met (Digger, Wizard, Elixir Collector): the card came,
    the clock stood still for 2 s, OK went on, the card was remembered.
    Card tips off: 40 s of battle, no card. Reduced motion with the
    colour-blind palette: the card and a still ring.
  - A two-page friend game on the shipped build (Classic and Golden Age):
    the host played a card the guest had never met (Golden Age: a Giant),
    the guest held the board and cast a Fireball on the host's King with
    both side towers up: no card, no pause, the clock ran; after the
    guest's forfeit the result screen showed the King tip, once; nothing
    was remembered as met. (In the Classic run the host's slow lockstep
    never afforded its card within 120 s, so only the King part ran.)
  - The guided first battle, new player, real touch, both editions: lesson
    1 said tap; tapping the Knight then the tile placed it; lesson 2 showed
    the drag line, and a real touch drag placed the Musketeer.
  - Hook builds (staged): a new enemy at 390x844, 320x640 Golden Age at
    130% (105 px tall card, 10 px over the tray's top edge, 11 px clear of
    the King's number), 768x1024 and 1440x900 (above the hand panel); a
    long press by touch and by mouse; the King tip (Esc closes it and does
    not open the battle menu); the left-handed tray, chat faces, KING too
    early and a held card's info at 390 (both editions), 768, 844x390 and
    1440; the three seams before and after.
- Pictures at DPR 2 for the owner (and the seams' before/after at DPR 1):
  the round 5 scratch folder `r5/scratch-battle-help/owner/`.

## Review fixes (after integration)

- The Left-handed line (see above): true in both layouts now, checked in
  a bot battle on the production build, both editions: at 390 x 844 KING
  goes from the right end to the left and Next from the left to the
  right; at 1024 x 768 KING goes from the left panel to the right and the
  hand panel with Next from the right to the left.
- The new-enemy card's Arabic line names the enemy (checklist below). On
  a hook build, Golden Age, 320 x 640, 130% text: the card is still 105 px
  tall and the line is one line.
- A Hud test now holds a card with the same room on both sides, with
  Left-handed on and off, in both editions, so the switch must reach the
  info box's placement (it failed when the HUD passed false instead).

## Still open

- Wide layout, a phone on its side (844 x 390): the chat faces still open
  sideways over the board and cover one side tower's number while the
  menu is open (also on 8fcfbcc; mirrored for the left hand). The panel
  has no room for four faces beside the bubble; a 2 x 2 menu above it
  would cover KING. Not fixed here.
- While a picture card is up, the tray's own things (cards, Next, the chat
  bubble, KING) wait out of sight under it, so nothing peeks out cut in
  half; they come back with the battle.
- At 320 x 640 with 130% text in the Golden Age the picture card is 105 px
  tall and reaches 10 px past the tray's top edge (over the board's rim,
  clear of every number). The battle is paused then.
- The King tip's ring and the long press were staged on hook builds; on
  the shipped build only the King tip's result-screen path ran (friend
  game).
- The counters come from the existing good-vs lists; a few pairs may read
  oddly to a grown-up (for example Imps for a Valkyrie). The lists are
  the place to change them.

## For the family's Arabic reader

Every Arabic line is best effort. English meaning in brackets.

- اضغط على الفارس، ثم على المربع المضيء! (Tap the Knight, then tap the glowing tile!)
- يمكنك أيضًا سحب البطاقة إلى هناك. (You can drag the card there too.)
- اضغط على بطاقة {name} المضيئة، ثم على البقعة! (Tap the glowing {name} card, then the spot!)
- الآن اضغط على البقعة المضيئة! (Now tap the glowing spot!)
- جديد! (New!)
- اهزم العدو بهذه: (Beat the enemy with this:), followed by the card's
  picture and name. Was اهزمه بهذه: ("beat him"), which read wrong under
  the many feminine Golden Age names (صاحبة القوس, سيّافة, طائرة نارية), so
  the line names the enemy instead of choosing him or her. A per-card
  gender (اهزمه / اهزمها) is the other way, if the reader prefers it.
- راقب ما يفعله العدو، ثم جرّب بطاقة! (Watch what the enemy does, then try a
  card!; was راقب ما يفعله، for the same reason).
- ضرب الملك يوقظه. أسقط برجًا جانبيًا أولًا! (Hitting the King wakes him. Take a side tower first!)
- حسنًا! (OK!) on the card's button.
- اضغط مطولًا على بطاقة أو عدو. أو أبقِ الفأرة فوق بطاقة. (Hold a card or an enemy. Or rest the mouse on a card.), the line under Card tips.
- اللعب باليد اليسرى (Left-handed; literally "playing with the left hand", chosen to fit a boy or a girl).
- يتبادل زر الملك والتالية مكانيهما. (KING and Next swap sides.) التالية
  is the tray's own label over the Next card. Please check that it reads
  well as a name here, or suggest a better line.
