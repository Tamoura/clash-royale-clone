# Screens round 5: screens and words (2026-12-02)

Branch `r5/screens` from 8fcfbcc. Two ideas: S26 (the small things
children trip over) and S29 (see your drafted deck first, and a Studio
that feels like a toy). Only menus and words changed: `git diff 8fcfbcc --
src/game` is empty, SIM_VERSION and PROTOCOL_VERSION stay 3, no storage
key, card id, save-code field or cache name changed, and no new key.

## What changed for children

### S26: the small things

- **Mirror's info says what Mirror does.** No more "Area: 0 tiles",
  "Hits: Everything in the area" or an empty next-level number. Three
  picture lines instead: "Copies the last card you played.", "Costs that
  card's Sparks, plus 1.", "Play another card first." (battle.ts
  `effectiveCard`).
- **Rage and Heal help, they do not hit.** Their row says "Helps: Your
  troops in the area".
- **Speed has a picture** in card info: the turtle, boot or rabbit beside
  Slow, Medium or Fast.
- **The glitch test switch is off the screen.** The Problem report no
  longer tells readers to add a switch to the address bar.
  `notes/features/crash-shield.md` still describes it for builders.
- **One card total everywhere.** Profile said "Cards found 41/42" (it
  counted the unmade Studio champion) while the Cards tab said 41/41. Both
  use `cardTotals` (meta/collection.ts) now.
- **Plain words.** "trophy battles" (was "ladder battles" and "ladder
  match"), "first win bonus" (was "first-clear gold" and "First clear!"),
  a won challenge says "Won" (was "Cleared"). English numbers get a
  thousands separator wherever a count of trophies, gold, gems, shards,
  health or damage is written into a line ("best 3,200 trophies").
- **Signal bars, not milliseconds.** In a friend game the connection shows
  1 to 3 bars like a phone's signal (it said "12 ms"). The spoken label is
  "Connection: good / OK / slow".
- **A next step on the server error.** "Couldn't reach the game server.
  Ask a grown-up to check the Wi-Fi."
- **"Normal" everywhere.** The default mode is "Normal" / "عادي" on Home,
  in Battle setup and in Play a friend. "Classic" is an edition's name, so
  on a Golden Age Home it read as if the edition had changed. The saved
  id stays `classic`.
- **Chips in words.** Under the Battle button the two picture-only chips
  now say "Tower: Princess" and "King: Royal Rally" in the edition's own
  names. The row wraps to a second line (a third on a 320 px phone).
- **A big X on every sheet** (48 px, top corner at the inline end, so on
  the left in Arabic), from the sheet kit itself. The New cards sheet's
  small "×" is the same X picture now.
- **Start in Battle setup.** A Start button at the sheet's foot closes the
  sheet and starts the battle as set up (the Home Battle button's own
  path, `startSetupBattle`).
- **No dice anywhere.** The dice picture is gone from the icon set. Crazy
  mode and the new-nickname button show two crossing arrows; the Draft
  tile and the draft result line show cards; the Studio's Surprise shows a
  sparkle.

### S29: the drafted deck and the Studio

- **Your deck, then Go!** After the 8th draft pick the game no longer jumps
  into battle. The screen says "Your deck" and shows the eight cards as
  big pictures with cost and name, and one Go! button. Go! starts the
  battle once, however fast it is tapped. The bot's cards stay secret.
- **Presets are picture cards**: Tank, Sniper, Swarm, Surprise (sparkle).
- **Sliders are three picture steps**: how many (1, 3, 5), health and
  damage (small, medium, big; the picture grows), hits (slow, medium,
  fast: turtle, boot, rabbit). Each step is one exact stored value
  (`src/ui/screens/studioSteps.ts`); the middle steps are the default
  champion's own numbers.
- **Drop-downs are big chips**: reach (close up, 3 to 8 tiles: every value
  the list had), speed, headgear, weapon, face.
- **The preview is the champion as the battle builds it**: the cast
  character from the same variant and bake (`makeChampionUnit` in
  render3d/cast), and the procedural rig for a flyer, as the battle does.
  Bakes of looks tried and not saved are dropped when the look changes or
  the Studio closes. With reduced motion the preview stands still.
- **Champions saved before load unchanged.** Nothing snaps an older
  value: a value between steps shows the nearest step outlined (dashed),
  not chosen, and saving without touching writes the same text.
- Section titles in plain words: "Pick a hero type", "How strong?",
  "Powers (each costs more Sparks)", "Look (free!)"; "health" for HP in the
  line under the preview.

## How it was checked

- `npx tsc --noEmit`: clean. `npx vitest run`: 221 files, 3,332 tests,
  all passing (8fcfbcc: 218 files, 3,301 tests). New tests:
  `src/ui/plainScreens.test.ts` (S26, including a scan for English counts
  without a separator and for any dice in the source),
  `src/ui/screens/draftDeck.test.ts`, `src/ui/screens/studioSteps.test.ts`
  (with four champions as 8fcfbcc saved them: slider values, the old
  Tank, an old Surprise with a 1.2000000000000002 s hit, an Arabic name, a
  flyer, the default). Updated on purpose: the Problem report test (it
  pinned the line this change removes) and the icons test (it listed
  "dice").
- `npm run build:all`: OK. Shipped `dist` 3,130,669 bytes at 8fcfbcc,
  3,140,896 now (+10 KB: JS +6.7 KB raw, +1.9 KB gzip; CSS +3.5 KB). No
  new assets.
- `perf:budget` not run: nothing drawn in the battle's 3D scene changed
  (the only battle-time change is the friend-game pip, which is page
  text).
- Production build on the production relay, Playwright Chromium, seeded
  players (3,200 trophies, 20 cards), real touch through CDP on phones,
  mouse at 1440 x 900, no page or console errors anywhere:
  - 390 x 844, both editions: Home chips ("Auto, Normal, Tower: Princess,
    King: Royal Rally" / "تلقائي، عادي، البرج: الأميرة، الملك: النفير
    الملكي"), no "Classic" on Home, Battle setup X (closes it) and Start
    (starts a battle), Mirror and Rage card info, Profile "20/41" equals
    the Cards tab "20 / 41", the Problem report with no test line, Events
    words, a full 8-pick draft to "Your deck" and Go! into a battle, the
    Studio (presets, steps, chips, no sliders or drop-downs, cast preview,
    Tank and Surprise), Play a friend (Normal, crossing arrows).
  - A champion saved as on 8fcfbcc ("Rocky", 1,750 health): the Studio
    showed the nearest steps outlined, and Save without changes left
    `cr-clone-champion` byte for byte the same, both editions.
  - 320 x 640 and 820 x 1180 (touch) and 1440 x 900 (mouse), both
    editions: Home, Battle setup, Mirror, draft deck, Studio. No sideways
    scroll, nothing under 12 px (smallest seen: 12 px Classic, 13 px
    Golden Age).
  - Two pages in a friend game (Classic host, Golden Age guest): the pip
    showed bars (1 of 3 on this loaded machine) with the spoken label,
    no milliseconds.

## Found while searching

Sheets and close buttons:
- Every kit sheet now has the X: Battle setup, Settings, card info, the
  Problem report, save code and load sheets, the keep-safe sheets, deck
  code share/enter/rename, the Crown Pass card pick, the battle menu and
  the tutorial's friend-invite sheet.
- The New cards sheet had a small text "×"; it is the X picture now.
- Dialogs that keep their own way out (no X added): confirm dialogs (OK /
  Cancel), the deck swap strip ("Keep my deck"), the unlock moments ("Show
  me" / "Later"), the chest reveal (tap to go on), the result screen, the
  glitch screen and the friend-game cards (Home / New match).

Other words a child could see, left as they are:
- "bot": "The bot grabs one of the others!" (draft), "Your Champion is for
  bot battles only", "The bot is getting smarter!", and the Battle
  button's spoken label "Start a battle against the bot" (tools/perf-budget
  and tools/visual-sheet find the button by that label). The opponents are
  named "Teddy Bot" and so on, so the word is the game's own.
- "Tier" on the Crown Pass.
- "Build", "Browser", "Screen" in the copied Problem report (for grown-ups).
- "recoil kick" and "charges (2x)" among a card's traits in card info.
- The battle tooltip text still says "radius" and "HP", but card info only
  shows its trait lines, so neither reaches the screen.

## Review fixes (after integration)

- **Your deck fits above Go! on a short phone.** The line above ("Classic
  fits") was true only when no name wrapped: at 320 x 640 a two-line name
  (Stone Golem, Lightning Wizard, most Golden Age names) pushed the last
  row 9 to 25 px under Go! in Classic, and up to 68 px in the Golden Age.
  The pictures now get shorter until every row fits
  (`src/ui/screens/tileFit.ts`, from `draft.ts`; cropped to the middle,
  keeping the top of a head; never under 0.6 of the width), and the rows
  close up under 700 px of height. Measured on the production build at
  320 x 640 with four two-line names forced in: Classic 100% and 130% and
  Golden Age 100% all end 6 px or more above Go!. A 390 x 844 phone keeps
  square pictures.
- **How many draws its number.** 1, 3 and 5 all showed the same
  two-person picture; they now show one figure, three and five (new icons
  `person`, `people-3`, `people-5`), all 40 px.
- **Golden Age line under the Studio preview**: the Arabic comma between
  its parts. The " · " dot is the shape of the Arabic zero, so
  "٢٦٠ · ضرر" read as ٢٦٠٠. It now reads "×٢، ١٬٧٥٠ صحة، ٢٦٠ ضرر".
  Classic keeps its dots.
- **Card info**: the lone trait "splash" reads "hits a whole group"; one
  missing shard reads "1 more shard needed. Win chests, or craft it with
  gold." and "Craft 1 shard".
- **Tests that could not see a bug**: the English thousands check now
  reads whole files (a `tr(` with its words on the next line, like the
  season card's "best 3,200 trophies", slipped past it), and a new
  `studioScreen.test.ts` opens the real Studio with each champion saved on
  8fcfbcc, presses Save untouched and checks the stored text is byte for
  byte the same, both editions (a Studio that rounded a saved value on
  open now fails it).
- Gates after all the round 5 review fixes (battle help, tablet menus and
  these): `npx tsc --noEmit` clean; `npx vitest run` 232 files, 3,486
  tests, all passing; `npm run build:all` OK; `git diff 8fcfbcc --
  src/game` empty. Shipped `dist` 3,216,629 bytes (8fcfbcc 3,130,698;
  the review fixes add no pictures or fonts: the new figures are inline
  drawings). `perf:budget` on a hook build of the fixed source: all four
  runs within every gate; draw calls empty 98 / 102 / 105 / 111 and fight
  176 / 180 / 197 / 203 (Classic 390, Classic 1440, Golden Age 390, Golden
  Age 1440; 8fcfbcc 98 / 102 / 105 / 111 and 176 / 178 / 197 / 203);
  triangles empty identical, fight within 1% (Classic +5.4k, the swarm
  hoods from earlier in round 5).

## Still open

- Mirror can still be upgraded for gold, though its level changes nothing
  (the copy fights at your own level of the copied card). That is an
  economy rule, not a word: left for the owner.
- At 320 x 640 with 130% text in the Golden Age the pictures reach their
  floor and the last row of "Your deck" still ends 37 px under Go!: its
  pictures show, its names are under the bar, and the deck scrolls.
- The Studio's power chip still says "Splash" / "ضرر منطقة"; card info
  now says "hits a whole group". Left as the chip's short name.
- The Studio preview under reduced motion was not checked in a browser.
- The preset numbers moved onto the steps, so their prices changed: Tank
  4 Sparks (was 4), Sniper 3 (was 2), Swarm 4 (was 3).

## For the family's Arabic reader

Every Arabic line is best effort. English meaning in brackets.

Card info
- تنسخ آخر بطاقة لعبتها. (Copies the last card you played.)
- تكلّف شرارات تلك البطاقة وشرارةً إضافية. (Costs that card's Sparks, plus 1.)
- العب بطاقة أخرى أولًا. (Play another card first.)
- يساعد (Helps); جنودك في المنطقة (Your troops in the area)

Words
- انتصر في معارك الكؤوس لتربح الصناديق (Win trophy battles to earn chests; was معارك السلّم)
- ألغاز ومكافأة أول فوز (Puzzles with a first win bonus)
- شاهد آخر معركة كؤوس (Watch your last trophy battle); العب معركة كؤوس لتسجيلها (Play a trophy battle to record one)
- مكافأة أول فوز! (First win bonus!, was أول إنجاز!)
- فزت (Won, a won challenge's chip; was أُنجز)
- تعذّر الوصول إلى خادم اللعبة. اطلب من أحد الكبار أن يتفقّد الواي فاي. (… Ask a grown-up to check the Wi-Fi.)
- الاتصال: جيد / مقبول / بطيء (Connection: good / OK / slow, spoken)
- عادي (Normal, the default mode; was كلاسيكي)
- البرج: … (Tower: …); الملك: … (King: …)
- إغلاق (Close, the X's spoken label)
- ابدأ (Start); ابدأ معركة ضد الكمبيوتر (Start a battle against the computer, spoken)

Draft
- تشكيلتك (Your deck, the screen title); هذه البطاقات الثماني تقاتل معك. (These eight cards fight for you.)
- هيا! (Go!); هيا! قاتل بهذه التشكيلة (Go! Battle with this deck, spoken)

Card info (review fixes)
- يضرب مجموعة كاملة (hits a whole group; was ضرر منطقة, "area damage")

Champion Studio
- The line under the preview now parts its pieces with the Arabic comma،
  for example "×٢، ١٬٧٥٠ صحة، ٢٦٠ ضرر" and "كل ١٫٧ ثانية، المدى ٤، سريع"
  (was " · ", which looks like the Arabic zero). Please check it reads well.
- اختر نوع البطل (Pick a hero type); ما مدى قوته؟ (How strong?)
- كم واحدًا (How many); الضربات (Hits)
- صغير / متوسط / كبير (Small / Medium / Big); بطيئة / متوسطة / سريعة (Slow / Medium / Fast hits, feminine for ضربات)
- قريب (Close up, also in the line under the preview, was التحام); المدى ٤ (reach 4)
- القدرات (كل قدرة تزيد الشرارات) (Powers: each costs more Sparks)
- المظهر (مجاني!) (Look: free!)
- قريب من قيمة بطلك (Close to your champion's own value, spoken on an outlined step)
- الكلفة بالشرارات: محسوبة من التصميم (Cost in Sparks: worked out from the design)
- يستحق …، والحد الأقصى ١٠. اختر الأصغر للحفظ. (Worth …, but the bar holds 10. Pick smaller to save; was خفّف القوة للحفظ)
