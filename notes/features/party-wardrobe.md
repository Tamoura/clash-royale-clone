# Party modes and the Tower wardrobe (round 6: S40, S36)

Branch `r6/party-wardrobe`, from 6a916e7. The battle rules are not
touched: `git diff 6a916e7 -- src/game` is empty, SIM_VERSION 3,
PROTOCOL_VERSION 3, relay messages unchanged.

## What a child sees

### Party modes (S40)

- **Events** has a new tile, **Party modes**, between Challenges and
  Draft: "Every fun mode, any time". It is always open. No month, no
  rotation, no clock, no reward track, no sticker album.
- Tapping it opens one sheet: "Pick one for your next battle." with a row
  per mode: Triple Sparks, Mega Sparks, Mirror Match (the game mode where
  both sides get the same deck, not the Mirror card), Crazy mode, Draft
  and the new **Mixed-up deck**. One tap starts the battle.
- A party battle is a normal trophy battle in that mode and pays the
  normal rewards. It does not change the mode saved in Battle setup:
  Battle setup still has its Game mode chips. Play again repeats the
  party battle; the Home Battle button plays the saved setup again. A
  Mixed-up deck battle is in the Normal mode.
- Every fun mode is listed at once, as the card asks. A mode that is not
  open yet (Mirror opens at 700 trophies, Draft at 1,000) is a quiet row:
  its picture and name, and in place of its line the goal that opens it
  ("Reach Ember Forge · 700"), with no padlock and no play arrow. A tap
  says the goal and starts nothing; the unlock pace is unchanged. (Until
  the round 6 fix pass these rows were left off, with one "Next:" line.)
- **Mixed-up deck**: eight cards the child has *met*, shuffled, shown as
  big cards with one Go! button. "Met" means the card is in the child's
  collection (found in a chest, on the Trophy Trail or at the start), so
  they have seen it opened, have a level for it and can read about it on
  the Cards tab. Cards only seen in an enemy's hand do not count: the
  child has never played them. The Studio champion is left out (it is
  the child's own design, not a card to mix). At most two spells and one
  building go in so there are troops to send, and the starter deck fills
  any gap. A new mix each time the row is tapped. It never touches the
  child's saved deck.

### Tower wardrobe (S36)

- **Profile** has a new card under the player card: **Tower wardrobe**,
  "Trims, banners and outfits for your towers". It is its own card with
  its own sheet, so it does not depend on the tab's name.
- The sheet: a small picture of the tower in the chosen looks, the line
  "Looks only: your towers fight the same.", a **Surprise me** button and
  three rows: Trim, Banner, Crew outfit. Tapping an earned look wears it
  at once. A look not earned yet has a dashed border and says where it
  comes from ("Trophy Trail 2,000", "Win 8 challenges"); tapping it only
  shows that line. Nothing is sold, there is no currency, no rarity and
  nothing limited.
- Where looks come from:

  | Look | Earned by |
  |---|---|
  | Trim: Stone | from the start |
  | Trim: Gold | Trophy Trail 600, or Crown Pass tier 10 |
  | Trim: Gold and ruby | Trophy Trail 1,200, or Crown Pass tier 30 |
  | Trim: Copper | win 8 challenges |
  | Trim: Marble | Trophy Trail 2,000 |
  | Banner: Usual | from the start |
  | Banner: Stripes | Trophy Trail 200 |
  | Banner: Diamonds | win 2 challenges |
  | Banner: Arrows | Trophy Trail 1,000 |
  | Banner: Tree (a fir; a date palm in the Golden Age) | win 5 challenges |
  | Outfit: Usual | from the start |
  | Outfit: Forest | Trophy Trail 400 |
  | Outfit: Sea | win 3 challenges |
  | Outfit: Plum | Trophy Trail 1,600 |

  Trophy Trail counts the best trophies ever reached, so a season reset
  never takes a look away. The Gold and Gold-and-ruby trims are the
  tower decoration the trail and the Crown Pass already gave; the pass
  is only read, never changed.
- Until a child picks a trim, their towers look exactly as before (the
  best of Gold / Gold and ruby they have). Banner and outfit start as
  Usual.
- **Surprise me** picks one owned look per row, different from the
  current one where it can, and wears it. No reveal, no spin, no sound
  beyond the normal tap.
- In battle the looks are on **your** towers only. The computer's towers
  keep the arena's decoration as before. In a friend game each player
  sees their own looks on their side and the friend's towers plain;
  nothing new goes over the network.
- Golden Age trims and banner patterns are plain shapes (stripes,
  diamonds, arrows, a palm): no writing, no crescent, no religious mark.
  A test checks every trim and banner on both tower kinds for rings and
  crescent shapes. Outfits only recolour the crew's own clothes and add
  a soft collar; veils, hoods and long robes stay as they are. Outfit
  colours (green, teal, plum) stay away from both team colours and from
  the colour-blind palette's orange.

## Saves

- One new stored key: `cr-clone-wardrobe` (progress class, in
  `src/meta/saveKeys.ts`), holding only the choice, e.g.
  `{"banner":"chevrons","outfit":"plum"}`. Owning a look is worked out
  from progress the save already carries (trophies, best season,
  challenges won, the pass's flair), so nothing earned can be lost.
- Save codes carry the choice. Old codes (from 6a916e7) load: no choice,
  so the towers look as before. An older build given a new code drops
  the unknown key (the code's existing rule) and keeps everything else;
  that child sees the usual looks until they pick again.
- A hand-made choice the child does not own falls back to the default.
- Party modes store nothing new (the party battle lives in memory only).

## Drawing cost

`npm run perf:budget -- --matrix --arena training-camp`, 6a916e7 against
this branch, SwiftShader. "Seeded" is a player with every look owned and
wearing Gold-and-ruby, Arrows and Plum (base: the same player, pass flair
2). Draw calls / triangles:

| Level | View | Empty 6a916e7 | Empty branch | Fight 6a916e7 | Fight branch |
|---|---|---|---|---|---|
| Top (L0), no looks picked | Classic 390x844@2 | 98 / 251,234 | 96 / 251,210 | 174 / 634,254 | 174 / 634,258 |
| Top (L0), no looks picked | Classic 1440x900@1 | 102 / 276,302 | 102 / 276,302 | 180 / 659,518 | 180 / 659,510 |
| Top (L0), no looks picked | Golden 390x844@2 | 103 / 254,558 | 105 / 254,582 | 197 / 655,894 | 197 / 655,890 |
| Top (L0), no looks picked | Golden 1440x900@1 | 111 / 272,762 | 111 / 272,762 | 201 / 673,882 | 203 / 674,070 |
| Top (L0), seeded | Classic 390x844@2 | 98 / 259,266 | 98 / 257,234 | 175 / 642,414 | 175 / 640,378 |
| Top (L0), seeded | Classic 1440x900@1 | 102 / 282,094 | 102 / 282,302 | 180 / 665,314 | 179 / 665,454 |
| Top (L0), seeded | Golden 390x844@2 | 109 / 263,126 | 105 / 260,326 | 200 / 664,382 | 196 / 661,570 |
| Top (L0), seeded | Golden 1440x900@1 | 115 / 281,306 | 115 / 281,546 | 205 / 682,426 | 206 / 682,798 |
| Lowest (L4), seeded | Classic 390x844@2 | 65 / 111,069 | 67 / 111,237 | 127 / 212,992 | 128 / 213,058 |
| Lowest (L4), seeded | Classic 1440x900@1 | 69 / 131,117 | 71 / 131,781 | 129 / 233,018 | 131 / 233,682 |
| Lowest (L4), seeded | Golden 390x844@2 | 74 / 114,193 | 72 / 113,645 | 149 / 229,716 | 148 / 229,272 |
| Lowest (L4), seeded | Golden 1440x900@1 | 76 / 116,369 | 76 / 116,737 | 150 / 231,972 | 150 / 232,340 |

The looks add at most 0.5% triangles at either level (+664 at the
lowest level, Classic 1440), and some views get cheaper (an outfit collar
adds a few dozen per crew; a banner pattern replaces the Classic side
emblem). Draw calls move by 0 to 4 either way, the same spread two runs
of identical towers show (first block: no look picked, so both builds
draw the same towers). Empty frames over the 260,000-triangle target (a
target, not a gate) are over it in 6a916e7 as well.

Every run is inside every gate. The looks cost no extra draw calls: the
trim is vertex colour on the keep's one mesh, the banner pattern is part
of the banner mesh, and an outfit is a baked crew variant (the same
number of meshes). `tools/perf-budget.mjs` gained `--quality` and
`--seed` for this.

Shipped bundle (`dist` after `npm run build:all`): 3,240,404 bytes
against 3,216,629 for 6a916e7 (+23,775, +0.7%), all code and CSS; no new
pictures, fonts or sounds. No `window.__cr` in it.

## How it was checked

- Tests: new `src/match/party.test.ts`, `src/match/partyWire.test.ts`,
  `src/ui/screens/partyModes.test.ts`, `src/meta/wardrobe.test.ts`,
  `src/ui/screens/wardrobe.test.ts`, `src/render3d/cast/outfits.test.ts`,
  `src/render3d/scene/views/towerLooks.test.ts`, plus the ornament guard
  for every trim and banner. Two existing tests were updated on purpose:
  the tower flair shape now includes the trim colours, and the
  Mixed-up deck title.
- Browser (hook build on the production relay), both editions: 390x844
  and 320x640 with real touch, 1024x768 tablet with touch, 1440x900
  with a mouse. Party: tile order, all six rows, a Triple battle runs at
  triple Sparks and the saved mode stays unset, the Mixed-up deck's eight
  cards are exactly the battle hand, Go! sits below the cards. Wardrobe:
  earned and not-earned looks, the toast, picks stored, Surprise me only
  picks owned looks, a battle starts in the looks. A two-page friend game
  in each edition: each side saw its own trim and banner, the friend's
  towers plain. No page errors, no text under 12 px, no sideways scroll.
- Gates: `npx tsc --noEmit` clean; `npx vitest run` 239 files, 3,545
  tests, all pass (6a916e7: 232 files, 3,486 tests); `npm run build:all`
  passes; `git diff 6a916e7 -- src/game` empty.

## Choices made for the owner (easy to change)

- Modes not open yet are listed as quiet rows with their goal (no
  padlock, no play arrow) and still open at their arena. To change how
  they look: `openPartyModes` in `src/ui/screens/partyModes.ts` and
  `.v2-party-row.is-later` in `src/ui/styles/party.css`.
- "Met" cards = the collection (above). `metCards` in `src/match/party.ts`.
- The look list and where each is earned: `LOOKS` in
  `src/meta/wardrobe.ts`.
- Looks not earned yet are shown (dashed, with how to earn them) rather
  than hidden.
- The computer's towers keep the arena decoration; only a friend's towers
  go plain.

## Open

- Outfits are clear in the wardrobe picture and up close, but small in a
  phone battle: from the battle camera the crew shows mostly hood and
  cape (team colour, kept on purpose). A wider shoulder cape would read
  better; not done here.
- The Crown Pass screen still does not open the wardrobe, but since the
  round 6 merge its tiers 10 and 30, their claim note and the Season over
  card name the trims as the wardrobe does: "Gold trim" and "Gold and ruby
  trim" (they said "Gilded towers" and "Jeweled towers"). Since the fix
  pass the two tiers also show the trim as the wardrobe draws it (the
  ruby tells them apart), not a crown with "I" or "II". See passTrim in
  src/meta/wardrobe.ts, flairLabel and rewardArt in src/ui/screens/pass.ts.
- If the 3D cast fails to load and the plain fallback crew is used, it
  wears its usual clothes (trims and banners still show).

## Arabic words to check

New words only (mode names like الشرارات الثلاثية come from Battle setup
and are not new).

Party modes:

- أنماط المرح: Party modes (tile and sheet title)
- كل الأنماط الممتعة، في أي وقت: Every fun mode, any time (tile line)
- اختر واحدًا لمعركتك القادمة.: Pick one for your next battle.
- الشرارات تمتلئ أسرع بثلاث مرات.: Sparks fill three times as fast.
- الشرارات تمتلئ أسرع بسبع مرات!: Sparks fill seven times as fast!
- الطرفان بالتشكيلة نفسها.: Both sides get the same deck.
- كل بطاقة تتصرف بطريقة جديدة!: Every card acts in a new way!
- تشكيلة مخلوطة: Mixed-up deck (row and screen title)
- ثماني بطاقات تعرفها، مخلوطة معًا.: Eight cards you know, all mixed up.
- بطاقات تعرفها، مخلوطة معًا.: Cards you know, all mixed up.
- {name}: {goal}.: what a tap on a mode not open yet says, e.g. مباراة
  المرآة: ابلغ قلعة النحاس · ٧٠٠. (the road strip's wording; the old
  "التالي: {name}. {goal}." line is gone)
- (Go! هيا! and its screen-reader label are the Draft's, reused.)

Tower wardrobe:

- خزانة الأبراج: Tower wardrobe
- زينة ورايات وملابس لأبراجك: Trims, banners and outfits for your towers
- للمظهر فقط: أبراجك تقاتل كما هي.: Looks only: your towers fight the same.
- فاجئني: Surprise me
- فاجئني: اختر من مظاهرك: Surprise me: pick from your looks (screen readers)
- الزينة: Trim; الراية: Banner; ملابس الحماة: Crew outfit
- حجر: Stone; ذهب: Gold; ذهب وياقوت: Gold and ruby; نحاس: Copper;
  رخام: Marble
- المعتاد: Usual; خطوط: Stripes; معيّنات: Diamonds; أسهم: Arrows;
  شجرة: Tree
- غابة: Forest; بحر: Sea; برقوق: Plum
- لك منذ البداية: Yours from the start
- سلّم الكؤوس ٢٬٠٠٠: Trophy Trail 2,000 (the trail's existing name plus
  the number)
- اربح ٨ تحديات: Win 8 challenges (counted forms: تحدٍّ واحد، تحديين،
  تحديات، تحديًا، تحدٍّ)
- تذكرة التاج: Crown Pass
- أو: or (between two ways to earn a look)
- {name}: {how}. as a short message, e.g. رخام: سلّم الكؤوس ٢٬٠٠٠.
- زينة من ذهب / زينة من ذهب وياقوت: Gold trim / Gold and ruby trim (the
  Crown Pass tiers and the Season over card; were أبراج مذهّبة and أبراج
  مرصّعة). زينة من ذهب لأبراجك!: Gold trim for your towers! (claim note).
