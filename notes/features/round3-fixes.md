# Round 3: fixes after the two reviews (2026-12-02)

Branch `r3/integrate`, after the round's merge (a064965). Two reviews (a
child's eye and an engineer's) found 25 things; this pass fixed them or
says below why not. The battle rules (`src/game`) did not change,
SIM_VERSION and PROTOCOL_VERSION stay 3, no stored key was added, and old
saves and old room codes keep working.

## Fixed

- **Phase banners with the tablet's own reduced motion** (S11). The
  tablet setting cut every animation to almost nothing, so "Last minute!"
  and "OVERTIME!" ended on their last, invisible frame. They now keep their
  3.4 s as a fade with no movement; the 3-2-1 and FIGHT! too (1.6 s).
- **Overtime chip on a 320 px phone** (integration). It covered the right
  far tower's bar just when the next tower wins. The scene now reports
  where every bar is (`hpBarBoxes`), and the chip drops what matters least
  until it ends above them: the tie line, then the Sparks rate (the Sparks
  bar's tag says x3), then one text step (`render3d/chipFit.ts`). What it
  drops is still read out. Its little clock no longer sits on the line
  below.
- **Opponent names on small phones** (S52, S60, integration). On the
  one-row scoreboard the name takes two lines, so "Builder Bot" keeps
  "Bot". A friend shows as animal and number there ("Whale 1"), in full
  where the band gives the name its own row. In overtime the clock is only
  as wide as its word; at 320 px with bigger text it shows only the time
  (the chip under it says overtime), so the name stays whole.
- **Card names under tiles** (S18). Fitted by their measured width, down to
  12 px, two lines, breaking only between words. Phones under 350 px show
  three tiles a row.
- **Cards tab at 320 px** (S45). Pace and Edit move under the deck title
  when they do not fit; slot tabs put the number over the name; the trophy
  number sits on its own dark pill (S67), and the goal drops where the bar
  is too short.
- **Sparks hint** (S15). On phones it takes the first spot that covers no
  tower number (middle, else either end of the hand); at an end it says
  only "Play a card!".
- **Card info** (S18, S48). Speed lights 1, 3 or 5 for slow, medium, fast.
  Who a card hits is said once (the Hits row). The battle bubble builds its
  Good vs / Watch out row with the same code. Golden Age: tiles and seconds
  agree with their number, seconds in full, and the Arabic comma after the
  damage number (a middle dot there read as a zero).
- **Good try line** (S60). The damage number is grouped in Classic too
  ("1,520").
- **Events tab** (S34's Daily tile part). No clock: "Today's battle: +100
  gold", then "Done today. A new one tomorrow!". The tab keeps no timer.
- **First screen** (S47). On a short phone the offline note sits above
  Continue instead of on its label (`meetsToastSpot`).
- **"Graphics set to Low" note** (S19). Shows only on Home, on a visit
  nothing else has taken (a new thing's moment, the New cards sheet, the
  first-chest pointer, a sheet, the chest reveal), and after any other
  message has faded.
- **Play a friend** (S25, S52). Every lobby line keeps to eight words, and
  `wordsPerLine.test.ts` now reads them. A bad-message answer (a new page
  meeting a server that is still updating) says "The game server may be
  updating. Try again in a few minutes." `docs/deploy-multiplayer.md` (i)
  names both messages players see during a deploy.
- **Room codes** (S46 stop-gap). New codes leave out MULE, GOAT, OWL, TOAD,
  LYNX, PUMA, CARP and MOLE; CAMEL, HORSE, TIGER, WHALE, DOVE, PANDA, BEE
  and CAT take their places. Still 20 words and 20,000 codes; the
  wrong-code limit is unchanged; codes with the old words still join.
- **Tests**: five trophy battles before the New cards sheet is written out
  (S19); the calm Home tests cover the graphics note.

## Not done, and why

- **Troop outlines on weaker tablets** (S01, item 2). Timed only in
  software rendering (about +35% triangles, +40% frame time; see
  `battle-read.md`). Needs one real low-end tablet to decide. Open for the
  owner.
- **Arabic room-code words with pictures** (S46, next step). Needs the
  native reader's animal list. FOX (ثعلب) is still a code word; the
  nickname list left fox out, so ask the reader.
- **Far king's number at the largest text** (S17). On a 390 px phone it
  moves beside its bar, not above it, at 130% text. Kept: room above it
  would shrink the board. No plate overlaps a chip.
- **Browser checks in CI** (S23). `npm run arabic-marks` and
  `npm run tile-names` are run by hand against a running build. The deploy
  workflow runs only tsc and the tests and has no browser; adding one
  would let a flaky browser block a deploy. The tiny-text lint is
  automatic.
- **Other clocks**: the chest slots and the free chest still count down
  (S31), and the Crown Pass still shows days left (S34). Both are their own
  ideas, not this pass.

## Words for the native reader (new in this pass)

- Card info: "مربع واحد", "مربعان", "٣ مربعات", "٢٫٥ مربع"; "كل ١٫١ ثانية";
  "٢٥٢، كل ١٫١ ثانية"; speed words unchanged (بطيء، متوسط، سريع).
- Tutorial and its blurb: "وضع الجنود" in place of "النشر" ("انتصار! تعرف
  الآن وضع الجنود والدفاع والحِيَل والفوز…", "تعلّم وضع الجنود…").
- Good try: "ألحقتَ بأبراجهم ضررًا قدره ١٬٥٢٠!"
- Events: "معركة اليوم: +١٠٠ ذهب", "أُنجزت اليوم. الجديدة غدًا!"
- Lobby: "قال اللاعب الآخر: ليس الآن. تأكّد من الرمز مع صديقك.";
  "ربما يجري تحديث خادم اللعبة. حاول مجددًا بعد بضع دقائق."
- Sparks hint at the hand's end: "العب بطاقة!"
- For the next room-code step, the new words' Arabic twins: جمل، حصان، نمر،
  حوت، حمامة، باندا، نحلة، قطة.

## Checked

Production build on the relay and the dev server, DPR 1, both editions:
the overtime scoreboard at 320x640 (100%, 115%, 130% text), 360x740 and
390x844 (no chip over a bar, clock badge clear of the line below, names
whole); the phase banner and the countdown under the tablet's reduced
motion; `npm run tile-names` at 320x640, 100% and 130% (every name fits,
slot names whole, Edit on screen); the Sparks hint at 320, 390 and 1024;
card info at 320 and 130%; the first screen at 320, 390 and 1024; the
Events tab (nothing changes on screen while it is open); a two-page friend
game at 320 (Not now, then Let them in; a five-letter code fits the code
box). No page errors.
