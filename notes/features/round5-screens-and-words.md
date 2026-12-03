# Round 5: screens and words (2026-12-03)

Round 5 went onto the working branch as one merge: 3f1af08 "Merge: round 5,
screens and words" merged `r5/integrate` (0e2cb1b) onto 8fcfbcc, the
published end of round 4. The branch had not moved since 8fcfbcc.

Eight ideas, named by their id and by what players see. Five tracks built
them; their notes have the detail:

- `cards-look.md`: S09 (rarity gems and frames) and S24 (the reading font).
- `screens-round5.md`: S26 (the small things) and S29 (Your deck after a
  draft, and the Champion Studio).
- `tablet-menus.md`: S28 (menus that use the whole tablet screen).
- `battle-help.md`: S30 (help in battle), S66 (Left-handed) and three
  seams left over from round 4.
- `swarm-read.md`: the S04 follow-up (a swarm you can read).

Everything here changes what is drawn, written or paused on screen. Nothing
changes what happens in a battle.

## What changed

### Cards show how rare they are (S09, both editions)

- Every card picture has 1 to 4 small gems in its bottom corner, on the
  side where reading ends (right in Classic, left in the Golden Age):
  common 1, rare 2, epic 3, legendary 4. The count is the cue, so a child
  who cannot tell the colours apart can still read it. The gems are on
  the Cards tab, the deck builder, card info, the chest reveal and its
  summary, draft picks and Your deck, the pass, the new cards sheet, the
  trials, the shop, the new-enemy picture card and every card in the
  battle hand. They never cover the cost, the name or the level. The Next
  card and the small "Beat it with" chip have none (too small to count).
- Rare is copper now (was amber), so it no longer looks like legendary
  gold, also for colour-blind children.
- Rare, epic and legendary cards get frames of our own, paint only:
  ribbon bands in Classic, a border of small two-tone diamonds (zellige)
  in the Golden Age, with no script and no crescents. The turning rainbow
  ring is gone. On the lowest graphics level the battle hand's legendary
  frame is a plain gold border; the menu-only light sweep stops there and
  with calm motion.
- Card info says what a rarity means: "Found often." / "Special: found
  less often." / "Special: found rarely." / "Very special: hardest to
  find." Nothing says stronger.

### Sentences in an easy reading font (S24, both editions)

- Coach tips, card descriptions, sheet text, hints, challenge lines and
  the help lines under the settings read in a plain font. Headings, names,
  numbers and buttons keep the chunky fonts.
- Classic: Atkinson Hyperlegible. Golden Age: Baloo Bhaijaan 2 in a
  lighter weight (500), the family the headings already use.
- Both fonts ship with the game (39.5 KB), work offline and are listed
  with their licence (SIL Open Font License 1.1) in
  THIRD_PARTY_NOTICES.md, the in-game credits and the README.

### The small things (S26, both editions)

- Mirror's info says what Mirror does, in three picture lines, with no
  empty numbers. Rage and Heal "Help" your troops; they do not "Hit".
  Speed has a picture: turtle, boot or rabbit.
- Plain words: "trophy battles", "first win bonus", a won challenge says
  "Won", "Normal" (not "Classic") for the default mode in both editions,
  and the chips under Battle say "Tower: ..." and "King: ...".
- English numbers get a thousands separator ("best 3,200 trophies").
- Splash reads "hits a whole group"; one missing shard is "1 more shard".
- A friend game shows 1 to 3 signal bars, not milliseconds. The server
  error adds "Ask a grown-up to check the Wi-Fi."
- Every sheet has a big X (48 px). Battle setup has a Start button.
- No dice pictures anywhere: Crazy mode and a new nickname show crossing
  arrows, the Draft tile shows cards, the Studio's Surprise a sparkle.
- Profile and the Cards tab count cards the same way. The Problem report
  no longer shows a builders' test switch.

### Your deck after a draft, and the Champion Studio (S29, both editions)

- After the 8th draft pick the screen says "Your deck", shows the eight
  cards big, and has one Go! button that starts the battle once. On a
  short phone the pictures get shorter so every row fits above Go!.
- The Champion Studio is picture choices, not sliders and lists: preset
  cards (Tank, Sniper, Swarm, Surprise), three steps for how many (the
  picture shows 1, 3 or 5 figures), health, damage and hit speed, and big
  chips for reach, speed and the look. The preview is the champion as the
  battle draws it. A champion saved before keeps its exact numbers: the
  nearest step is outlined, not chosen, and saving it untouched writes the
  same text.

### Menus that use the whole tablet (S28, both editions)

- On screens at least 760 x 600 (every tablet, either way up, and
  laptops), Home's arena fills the window, the tabs use two columns side
  by side (in the Golden Age the first column is on the right), and menu
  text is one step larger. The main buttons sit in the lower two-thirds.
  Chest slots are smaller with bigger labels; the chest room shows four
  in a row.
- On the Cards tab the deck sits beside the whole collection, each
  scrolling on its own. Upright, the deck cards are three a row, the size
  of the collection's cards; no deck card ever hides under Edit.
- On the Low graphics level the arena behind the tablet menus draws for
  1.5 s and then stays still.
- Phones and the battle screen are unchanged (box for box against
  8fcfbcc).

### Help in battle (S30, both editions)

- The first lesson teaches tap, then tap: "Tap the Knight, then tap the
  glowing tile!", with the glove showing both taps. Lesson 2 adds "You can
  drag the card there too."
- In a battle against the computer, the first time it plays a card the
  child has never met, the battle pauses for a small picture card over the
  hand's tray: "New!", the enemy's picture and name, and a card the child
  owns to beat it with. At most two a battle, 20 s apart. OK, a tap or a
  key closes it.
- Holding a finger (0.8 s) on an enemy troop or building shows the same
  card, without "New!".
- Hitting the enemy King while both side towers stand wakes him: a
  once-ever tip says so ("Hitting the King wakes him. Take a side tower
  first!").
- A pause stops the clock and the loop and nothing else. Friend games and
  replays never pause; a friend game keeps the King tip for the result
  screen. The Card tips switch turns off the enemy cards too.

### Left-handed (S66, both editions)

- Settings > Feel > "Left-handed" (off by default). On a phone KING moves
  to the left end and Next with the chat bubble to the right. On a wide
  screen the two panels swap sides, so the cards are under the left hand.
  The line under the switch says "KING and Next swap sides.", true on
  every screen.

### A swarm you can read (S04 follow-up, both editions)

- Skeletons and Bone Swarm wear their team's colour on their heads: a
  soft hood in Classic, a turban around the sand roll in the Golden Age,
  with slightly smaller heads. The pale cloud became many small blue or
  red soldiers, and a Giant behind them shows more. The colour-blind
  palette works too. Positions, sizes and hit areas are unchanged.

### Three seams left from round 4 (both editions)

- On tall phones the chat faces open inside the tray, not over the King's
  health number.
- Golden Age, 320 px with 130% text: "Sparks full!" no longer covers the
  King's number (when there is no free spot, the words wait and the card
  pulse says it).
- Classic, 320 px with 130% text: the far King's number no longer touches
  the opponent's name.

## What stayed the same

- **Battle rules.** `git diff 8fcfbcc -- src/game` is empty. SIM_VERSION
  and PROTOCOL_VERSION stay 3, so battles, results and replays recorded
  on 8fcfbcc play back the same. The new pauses hold the battle and stop
  the clock and the loop; they never change a result or a replay.
- **Saves.** No card id, cr-clone-* key, save-code format, cache name or
  data-edition value changed. Two new things are stored, both on the
  device only and both in `src/meta/saveKeys.ts`: `cr-clone-battle-help`
  (which enemies were met, and whether the King tip was shown) and the
  `leftHanded` settings field (settings never travel in save codes). An
  old save code made on 8fcfbcc loads in both editions. A champion saved
  on 8fcfbcc loads and saves byte for byte the same.
- **Card tips.** Still small, only when asked, never over the battle,
  with the off switch; the switch now also covers the enemy cards.

## How it was checked

On the merged branch (3f1af08 and the notes commits after it):

- `npm ci`, then `npx tsc --noEmit`: clean. `npx vitest run`: 232 files,
  3,486 tests, all passing (8fcfbcc: 218 files, 3,301 tests).
  `npm run build:all`: OK. `npm audit`: 0 vulnerabilities. The shipped
  bundle has no test hook.
- `git diff 8fcfbcc -- src/game`: empty. SIM_VERSION 3, PROTOCOL_VERSION 3.
- Shipped `dist`: 3,216,629 bytes (8fcfbcc 3,130,698; +85,931). The two
  reading fonts are 39,532 of it (Atkinson 17,208, Baloo Bhaijaan 2 at 500
  22,324), both in the service worker's precache list; the rest is code
  and styles. No other pictures, fonts or sounds were added.
- `npm run perf:budget` on test builds served by the production server,
  8fcfbcc then this branch, one after the other: all 4 runs within every
  gate both times. Draw calls, empty battle / 12-card fight: Classic
  390x844@2 98 / 175 then 98 / 175; Classic 1440x900 102 / 179 then 102 /
  178; Golden Age 390x844@2 105 / 196 then 105 / 196; Golden Age 1440x900
  111 / 202 then 111 / 202. Empty-battle triangles are identical. Fight
  triangles 628,938 / 654,014 / 655,830 / 674,010 then 634,378 / 659,322 /
  655,814 / 674,018: Classic's +5.4k is the swarm hoods.
- The shipped build (`NODE_ENV=production node dist-server/relay.mjs`),
  Playwright Chromium, both editions, real touch on phones and tablets, a
  mouse at 1440x900. No page or console errors in any run.
  - A brand-new player, from the edition gate (390x844 both editions,
    Golden Age 1024x768, Classic 320x640): lesson 1 tap the Knight, then
    tap the tile (the Knight was picked and placed); lesson 2 shows "You
    can drag the card there too." and a real drag places the Musketeer;
    the Giant and KING lessons, Victory, Home. Coach lines in the reading
    font. No new-enemy card in the tutorial.
  - Menus at 390x844 and on tablets (1024x768 both editions, 820x1180
    Golden Age): all 49 tiles on the Cards tab have the right number of
    gems, none over a name or cost; frames on rare, epic and legendary;
    card info's rarity line and description in the reading font, its
    title chunky, its 48 px X closes it; a rare chest from Home, the
    chest room (four slots in a row on tablets), the reveal and its
    summary; a draft to "Your deck" / "تشكيلتك", eight tiles with gems,
    none under Go!, and Go! starts the battle; the Studio with a champion
    saved on 8fcfbcc (nearest steps outlined, none chosen, no sliders or
    lists) and Save leaves `cr-clone-champion` byte for byte the same;
    Settings with the Left-handed and Card tips lines, the X; Battle
    setup's X and Start. Home chips Auto / Normal / Tower: Princess / King:
    Royal Rally and the Golden Age words. No dice, no sideways scroll;
    smallest text 12 px (Classic phone), 13 px (Golden Age phone), 13.8 px
    on tablets. On a tablet the deck column sits beside the collection (on
    the right in the Golden Age) and Edit is 56 px tall in view.
  - Bot battles (390x844 both editions, Classic 1024x768, Golden Age
    1440x900 with a mouse): Left-handed on in Settings moves KING to the
    left and Next to the right on phones, and swaps the panels on wide
    screens; off puts them back. Every hand card has its gems, clear of the
    cost. A held hand card shows its tip box in the reading font. The
    computer's first card the child had never met opened the New! card by
    itself every time (Digger, Balloon, Skeletons), over the tray or above
    the hand panel, never over a health number; the clock stood still for
    2 s, ran again after OK, and the card was remembered.
  - A test build of the same source on the production server (390x844
    both editions with Left-handed, Golden Age 320x640 at 130% text,
    Classic 1024x768): a held hand card keeps the New! card waiting until
    it is let go; a 1.3 s press on an enemy Valkyrie shows its card without
    New!, and Esc closes it without opening the battle menu; the King woken
    early pauses for the King tip in a fresh battle; when the 20 s gap held
    the tip back and the battle ended, it showed once on the result screen;
    the replay of that battle never paused, showed no card and stored
    nothing. At 320x640 with 130% text the Golden Age card is 105 px tall
    and clear of every health number.
  - A two-page friend match per edition: the host played a Giant the guest
    had never met, the guest pressed and held on the board, and the
    guest's Fireball woke the host's King: no card and no pause; after the
    guest left, the result screen showed the King tip once and nothing was
    stored as met. On this loaded machine a friend battle's clock runs at
    about a sixth of real time; it does exactly the same on 8fcfbcc (both
    sampled for a minute), so it is the machine, not a pause.
  - Offline after the first load, both editions: with the service worker
    in charge, the server stopped and the browser offline, a reload shows
    Home and card info, and the reading font loads from the cache.
  - An old save code made on the 8fcfbcc build loads in both editions:
    trophies, gold, gems and losses unchanged.

## Pictures for the owner

At DPR 2, before = the published 8fcfbcc, after = this branch, each with a
caption, in the round 5 scratch folder `r5/owner-shots/`:

- Cards screen with gems and frames: Classic, Golden Age, and the
  colour-blind palette (01-03).
- The reading font: card info (04, 05) and a coach tip after a loss (24,
  24b), both editions; the font comparison sheets (now / default / other
  choices) in `font-choices/`.
- Small fixes: Mirror's card info (06), the setup sheet with its X and
  Start (07), Home's Normal mode and Tower: / King: chips (08, 09).
- The draft's Your deck screen (10, 11) and the Champion Studio, top and
  steps (12, 12b, 13, 13b).
- Home and Cards on a 1024x768 tablet, both editions (14-17).
- The tap-then-tap first lesson (18, 19), the new-enemy picture card (20,
  21) and the King tip (22, 23), both editions.
- The Left-handed tray on a phone, off and on (25, 26).
- A swarm against a Giant (27, 28), plus the swarm part's own three-frame
  sheets in `swarm-sheets/`.

The battle pictures (20-23, 27, 28) were staged on a test build of the
same source; the rest are the shipped build.

## Still open

- **Fonts are the owner's choice with the children.** Only the default
  pair ships. The comparison sheets (now / default / other choices) are
  with the owner pictures.
- **Golden Age, 320 x 640 with 130% text:** the last row of "Your deck"
  still ends under Go! (its pictures show, the deck scrolls).
- **Phone with the largest text:** the Studio preset name "Surprise" /
  "مفاجأة" can break inside the word at 320 and 390 px.
- **Tablet on its side:** the arena world is smaller than the screen, so
  its corners fade into the menu colour (a soft lit oval in the Golden
  Age). More scenery would cost the battle's draw budget.
- **Phone on its side (844 x 390):** the open chat faces still cover one
  side tower's number while open (also on 8fcfbcc).
- Challenge waves never bring a New! card (they are not "played" by the
  computer). The counter cards come from the existing good-vs lists; a
  few may read oddly to a grown-up.
- A swarm in front of a Giant still covers about a tenth of him.
- Mirror can still be upgraded for gold, though its level changes nothing
  (an economy rule, not a word).
- Some player text still says "bot" (for example "The bot grabs one of
  the others!"), and the Crown Pass still says "Tier". Two tools find the
  Battle button by its spoken English label, so a rewording must change
  them too.
- Not tried on a real iPad or a low-end tablet: the Cards tab's own scroll
  needs iOS 15.4 or later (older ones scroll the panel as a whole), and
  costs were counted, not timed.

## Choices made on the owner's behalf

- Reading fonts: Atkinson Hyperlegible (Classic) and Baloo Bhaijaan 2 at
  500 (Golden Age), because the battle's info box keeps its size, the
  download is the smallest, and the Golden Age keeps one font family.
- Rare is copper (#DF5320). Frames on rare, epic and legendary only;
  ribbon bands in Classic, zellige diamonds in the Golden Age (no arch was
  drawn). Gems at the reading-end corner; a column on the side frame in
  the battle hand; none on the Next card or the 32 px "Beat it with" chip.
- Studio steps: how many 1 / 3 / 5, health 300 / 1,200 / 3,000, damage 80
  / 180 / 400, a hit every 2 / 1.3 / 0.9 s; the middle steps are the
  default champion. The presets moved onto the steps, so Sniper costs 3
  Sparks (was 2) and Swarm 4 (was 3); Tank stays 4. Reach keeps all seven
  old values as chips.
- Signal bars: 3 under 120 ms, 2 under 250 ms, 1 slower.
- Tablet menus from 760 x 600; menu text one step larger, capped at
  Larger; the arena still after 1.5 s on Low.
- New-enemy cards: at most 2 a battle, 20 s apart, over the hand's tray,
  never over the board; a card held in the hand delays it up to 6 s.
  Enemies met are remembered per device.
- The Card tips switch also turns off the enemy cards; the once-ever King
  tip is not covered.
- Left-handed means the same in both editions (the battle tray is left to
  right in both); on wide screens the panels swap. The line under the
  switch was made true for both layouts rather than keeping KING alone on
  the left in the wide layout.
- Swarms: team hood (Classic) and team turban (Golden Age) with heads at
  0.9 of the cast's size, chosen by measuring five options.
- Mirror upgrades, "bot" and "Tier" were left as they are (see Still
  open).

## For the family's Arabic reader

Every Arabic line is best effort. English meaning in brackets. The track
notes have the same lists with more context.

Cards and fonts
- تجدها كثيرًا. (Found often.: a common card)
- مميزة: تجدها أقل. (Special: found less often.: rare)
- مميزة: تجدها نادرًا. (Special: found rarely.: epic)
- مميزة جدًا: الأصعب في إيجادها. (Very special: hardest to find.: legendary)
- شائعة (Common) in the chest reveal too (was عادية, "ordinary").
- خط Atkinson Hyperlegible: رخصة SIL للخطوط المفتوحة 1.1 (credits line).
- The Golden Age sentence font itself: Baloo Bhaijaan 2 at 500, against
  Noto Naskh Arabic and Readex Pro in the comparison sheets.

Card info
- تنسخ آخر بطاقة لعبتها. (Copies the last card you played.)
- تكلّف شرارات تلك البطاقة وشرارةً إضافية. (Costs that card's Sparks, plus 1.)
- العب بطاقة أخرى أولًا. (Play another card first.)
- يساعد (Helps); جنودك في المنطقة (Your troops in the area)
- يضرب مجموعة كاملة (hits a whole group; was ضرر منطقة)

Menus
- انتصر في معارك الكؤوس لتربح الصناديق (Win trophy battles to earn chests; was معارك السلّم)
- ألغاز ومكافأة أول فوز (Puzzles with a first win bonus)
- شاهد آخر معركة كؤوس (Watch your last trophy battle); العب معركة كؤوس لتسجيلها (Play a trophy battle to record one)
- مكافأة أول فوز! (First win bonus!; was أول إنجاز!)
- فزت (Won: a won challenge's chip; was أُنجز)
- تعذّر الوصول إلى خادم اللعبة. اطلب من أحد الكبار أن يتفقّد الواي فاي. (Couldn't reach the game server. Ask a grown-up to check the Wi-Fi.)
- الاتصال: جيد / مقبول / بطيء (Connection: good / OK / slow, spoken)
- عادي (Normal, the default mode; was كلاسيكي)
- البرج: … (Tower: …); الملك: … (King: …)
- إغلاق (Close: the X's spoken label)
- ابدأ (Start); ابدأ معركة ضد الكمبيوتر (Start a battle against the computer, spoken)

Draft
- تشكيلتك (Your deck); هذه البطاقات الثماني تقاتل معك. (These eight cards fight for you.)
- هيا! (Go!); هيا! قاتل بهذه التشكيلة (Go! Battle with this deck, spoken)

Champion Studio
- اختر نوع البطل (Pick a hero type); ما مدى قوته؟ (How strong?)
- كم واحدًا (How many); الضربات (Hits)
- صغير / متوسط / كبير (Small / Medium / Big); بطيئة / متوسطة / سريعة (Slow / Medium / Fast hits, feminine for ضربات)
- قريب (Close up, also in the line under the preview; was التحام); المدى ٤ (reach 4)
- القدرات (كل قدرة تزيد الشرارات) (Powers: each costs more Sparks)
- المظهر (مجاني!) (Look: free!)
- قريب من قيمة بطلك (Close to your champion's own value, spoken on an outlined step)
- الكلفة بالشرارات: محسوبة من التصميم (Cost in Sparks: worked out from the design)
- يستحق …، والحد الأقصى ١٠. اختر الأصغر للحفظ. (Worth …, but the bar holds 10. Pick smaller to save.)
- The line under the preview parts its pieces with the Arabic comma ،,
  for example "×٢، ١٬٧٥٠ صحة، ٢٦٠ ضرر" (was " · ", which looks like the
  Arabic zero). Please check it reads well.

Battle help
- اضغط على الفارس، ثم على المربع المضيء! (Tap the Knight, then tap the glowing tile!)
- يمكنك أيضًا سحب البطاقة إلى هناك. (You can drag the card there too.)
- اضغط على بطاقة {name} المضيئة، ثم على البقعة! (Tap the glowing {name} card, then the spot!)
- الآن اضغط على البقعة المضيئة! (Now tap the glowing spot!)
- جديد! (New!)
- اهزم العدو بهذه: (Beat the enemy with this:). Was اهزمه بهذه: ("beat
  him"), which read wrong under feminine names such as صاحبة القوس. A
  per-card اهزمه / اهزمها is the other way, if the reader prefers it.
- راقب ما يفعله العدو، ثم جرّب بطاقة! (Watch what the enemy does, then try a card!)
- ضرب الملك يوقظه. أسقط برجًا جانبيًا أولًا! (Hitting the King wakes him. Take a side tower first!)
- حسنًا! (OK!)
- اضغط مطولًا على بطاقة أو عدو. أو أبقِ الفأرة فوق بطاقة. (Hold a card or an enemy. Or rest the mouse on a card.: the line under Card tips)
- اللعب باليد اليسرى (Left-handed; literally "playing with the left hand", to suit a boy or a girl)
- يتبادل زر الملك والتالية مكانيهما. (KING and Next swap sides.) Please
  check that التالية reads well as a name here.

No new Arabic words from the tablet menus or the swarm.
