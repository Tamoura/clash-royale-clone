# Four Banners (round 9: S41)

Branch `r9/four-banners`, from 094879b (rounds 1 to 8, the published
build). The battle rules are not touched: `git diff 81b23b6 -- src/game`
and `-- server` are empty, SIM_VERSION 3, PROTOCOL_VERSION 3. Run
battles are ordinary special battles (fixed decks, a bot level the game
already has), so replays and friend games are unaffected.

## Round 9 (S41): what a child sees

- **The Trail tab** has a new first tile, right under the Trophy Trail:
  **Two Banners** (رايتان) from 16 cards, **Four Banners** (أربع رايات)
  from 32 cards. Below 16 cards there is no tile (like every feature that
  is not open yet). It wears NEW until its screen is opened; the NEW comes
  back once when Four Banners opens after Two Banners. While a run is
  going its line names the next bot ("Next: Sky Bot").
- **No run yet**: a picture of our own lane, "How it works" in four short
  lines (four decks with no card in two; beat four bots in a row; each win
  plants a banner on your lane; 3 tries, play any time), and Start. With
  32 cards or more there are two buttons, Start Four Banners (big) and
  Start Two Banners. With fewer, one Start and the line "Four Banners
  opens at 32 cards. You have 24."
- **Start** builds the decks at once (Auto-fill) and says "Your decks are
  ready. Swap any card you like."
- **The run screen**: the lane picture with a banner on every spot won
  and the next spot drawn in dashes (it breathes, still with less
  motion); the tries as three gold tokens and in words ("2 tries left");
  the next battle (the bot's picture, name and one line, "With your
  Banner 2 deck", **Battle!**); then **Your decks**, each with its flag
  and number, Planted or Next, and its eight cards. Tap a card to swap it.
  **Auto-fill** builds the decks still to plant again (it asks first);
  **End this run** asks first, then the banners come down.
- **Swapping**: a sheet "Swap: <card>" lists the cards in no deck yet
  first, then each other banner's cards under that banner's flag, each
  card wearing the flag and number ("1", "3") and the line "Pick one and
  the two cards swap." Picking one moves it here and sends the old card
  there, so both decks stay full and no card is ever in two. A planted
  banner's cards are shown greyed; a tap says "A planted banner keeps its
  cards."
- **A battle**: the banner's deck against the bot, no card levels (as in
  every special battle), no trophies, no gold, no gift.
- **The results screen** has one card (after the break reminder, which
  always comes first): the lane, with the banner just won dropping onto
  its spot (no drop with less motion), and "Banner 2 planted!" with
  "Next: Sky Bot", or "2 tries left" with "Try again, or swap some
  cards.", or "A draw uses no try.", or "The run is over." with "You
  planted 2 banners. Well done!", or "All four banners planted!" with
  "New looks in your Tower wardrobe!" (the first time). **Play again**
  reads **Next battle** after a win and **Try again** after a loss or a
  draw, and plays it straight away; once the run is won or over it reads
  **My banners** and opens the run screen. **OK** goes back to the run
  screen too (not Home), and so does Leave from the battle menu.
- **Tries**: three. A loss uses one (a Forfeit from the battle menu is a
  loss, and its question says so, as for every special battle); a draw
  uses none; a battle left by a reload or a closed tab, or stopped by the
  crash shield, never counts. With none left the run is over: "The run is
  over.", how many banners were planted, and **New run**. There is no
  timer, no energy, no daily limit and nothing to miss: a run waits,
  saved, for as long as the child likes.
- **Every banner planted**: "All four banners planted!" (or "Both banners
  planted!"), the looks it earns, **Tower wardrobe** and **New run**.
- **Looks** (the only reward), in the Tower wardrobe:

  | Look | Earned by |
  |---|---|
  | Banner: Pennants (رايات صغيرة): two cream pennants on gold staffs | finishing any run (Two or Four Banners) |
  | Banner: Four squares (أربعة مربعات): two cream and two gold | finishing Four Banners |
  | Trim: Emerald (زمرّد): the gilded parts in green stone | finishing Four Banners |

  Drawn on the towers in the keep's one mesh (a few plates, inside the
  patterns' 120-triangle budget), in the wardrobe's pictures, and in both
  editions. No writing, no star, no crescent.
- **A size that opens later** (16 cards, then 32) gets one toast on Home:
  "Unlocked: Four Banners!" A child who already had the cards when this
  came gets no toast: What's new says it, and the tile is there at once.
- **What's new** (both editions, round 9's update `2026-12-round-9`):
  "Four Banners in Trail" / «أربع رايات في الرحلة», "Four decks, no card
  twice. Plant banners!" / «أربع تشكيلات بلا بطاقة مكررة. اغرس الرايات!»,
  with four little banners on a hill.
- **The Golden Age**: the same in Arabic; the lane picture is sand with
  palms and a domed tower, and runs right to left (mirrored); counts
  agree in Arabic ("بقيت محاولتان", "غرست رايتين").

## The bots (src/content/bannerFoes.ts)

Every name says Bot (روبوت), none boasts. Each has one plain line.

| Run | Banner | Bot | Its deck | Level |
|---|---|---|---|---|
| Two | 1 | Wall Bot (روبوت الأسوار): "Builds towers and hides behind them." | cannon, tombstone, archers, knight, musketeer, arrows, skeletons, giant | Steady (easy) |
| Two | 2 | Sky Bot (روبوت السماء): "Its troops fly. Bring cards that hit the air!" | baby dragon, bats, gargoyles, musketeer, archers, zap, hog rider, knight | Fair (normal) |
| Four | 1 | Swift Bot (روبوت خاطف): "Plays lots of quick, cheap cards." | skeletons, bats, zap, knight, archers, hog rider, firecracker, ice wizard | Steady (easy) |
| Four | 2 | Wall Bot | cannon, tombstone, fireball, archers, musketeer, knight, arrows, royal giant | Steady (easy) |
| Four | 3 | Sky Bot | balloon, minions, baby dragon, gargoyles, musketeer, zap, valkyrie, arrows | Friendly (rookie) |
| Four | 4 | Giant Bot (روبوت العمالقة): "Big, slow troops. Stop them early!" | giant, royal giant, knight, valkyrie, musketeer, mini pekka, arrows, skeletons | Fair (normal) |

Two Banners' bots use only cards up to the fourth arena (what a child
with 16 to 19 cards can own); Four Banners' only cards up to the eighth
(Castle Court, the earliest arena where a child can own 32). A test
checks both.

### Winnable, not a wall, not a walkover (src/content/bannerFoes.test.ts)

Every battle is played to its end, with the decks Auto-fill builds from a
typical collection at that point, by two stand-ins: a capable child (the
puzzle solver bot on our side, `SOLVER_PROFILE`) and a beginner (the
near-random player of `game/pilot.ts`, a random card on a random tile
every 3 to 5 s). The test asks, for every battle: the capable child wins
at least 6 of 10 (winnable); the beginner wins at least 2 of 20 (not a
wall) and at most 18 of 20 (not a walkover); and over both collections,
the last bot is no easier for the beginner than the first. The sim is
deterministic, so the numbers are the same every run (`BANNERS_LOG=1`
prints them):

| Collection | Banner 1 | Banner 2 | Banner 3 | Banner 4 |
|---|---|---|---|---|
| Two, 16 cards | Wall: beginner 3/20, capable 10/10 | Sky: 10/20, 10/10 | | |
| Two, 19 cards | Wall: 17/20, 10/10 | Sky: 10/20, 10/10 | | |
| Four, 32 cards | Swift: 15/20, 10/10 | Wall: 14/20, 10/10 | Sky: 7/20, 10/10 | Giant: 10/20, 10/10 |
| Four, 41 cards | Swift: 17/20, 10/10 | Wall: 10/20, 9/10 | Sky: 12/20, 10/10 | Giant: 13/20, 6/10 |

The 16-card Wall Bot battle is the hardest for a beginner (that deck
carries the 8-Sparks Stone Golem: with 16 cards every card is used); a
capable child wins it every time. The whole check takes about 30 s.

How the levels were chosen: each bot was measured at every level against
every typical deck first (the matrix is in the round's scratch notes);
the levels above put the beginner between about 15% and 85% everywhere
and the run rising. A first try that let each bot meet any deck showed
two traps, both fixed before the levels: a deck could meet the bot it
suits worst (a deck with no air cards against Sky Bot), so Auto-fill now
puts each deck against the bot it suits best; and a Giant Bot with the
witch and the wizard was a wall for half the decks, so it plays two
building-hunting giants with support instead.

## How it works (for whoever continues)

- `src/meta/fourBanners.ts`: the state in `cr-clone-banners` (progress:
  each player's own, in save codes; registered in `saveKeys.ts`): the run
  (`id`, `size`, `decks`, `planted`, `tries`), runs finished (`done`),
  sizes told (`toasted`) and opened (`opened`). Pure functions: the gate
  (`openSizes`), Auto-fill (`autoFillDecks`, then
  `content/bannerFoes.ts orderForFoes`), `placeCard` (free card replaces,
  another banner's card swaps, a planted banner refuses), `refillRun`,
  `repairRun` (a loaded run with a card the child lacks is filled again),
  `recordBattle` (win plants, loss uses a try, draw nothing, a result for
  another run or banner is ignored), `endRun`.
- Auto-fill: one attacker, one air troop and one damage spell (Zap and
  up first) per deck in snake order (the strongest of each kind are
  spread), a second attacker and air troop, then each open slot takes the
  card that keeps the deck's average cost near 3.6 without piling up one
  kind; at most one card of 6 Sparks or more per deck (a last swap fixes
  a forced double). The same cards always give the same decks.
- `src/ui/screens/fourBanners.ts`: the tile (`bannersTile`, added first
  in the Trail tab's grid in `home.ts`), the screen (`openFourBanners`,
  two columns on a tablet), the swap sheet (`openSwap`),
  `startBannerBattle`.
- `src/ui/fourBannersWire.ts` (`registerFourBanners`, from `main.ts`):
  follows a run battle from `matchStart` to `matchEnd`, records it, adds
  the results card (`registerResultExtra`), says what Play again reads,
  and the Unlocked toast on Home.
- `main.ts`: `BattleKind` "banners" (`app/hooks.ts`); `ctx.startBanners`
  starts `startSpecialBattle("banners", deck, foe deck, name, level)`;
  `restart()` hands "banners" to `bannersAgain`; the HUD's `onHome` opens
  the run screen after a run battle; the HUD's new `againLabel` callback
  (`render3d/hud.ts`, `render3d/result.ts` `againLabel`) gives Play again
  its words; the Numbers choice redraws the run screen like the others.
- `src/ui/bannersArt.ts`: the lane, the banners (colour plus a cream
  shape: band, diamond, chevron, two stripes), the tile picture, the
  bots' pictures (a wall, speed lines, a wing, a boulder: no faces), the
  tries tokens. `src/ui/styles/fourBanners.css`.
- Looks: `meta/wardrobe.ts` (`Earn` "banners", `LookFacts.bannerRuns`),
  `ui/screens/wardrobe.ts` (words and pictures),
  `render3d/scene/views/towerStyles.ts` (emerald) and `towerCraft.ts`
  (`runPattern`).

## Choices made (easy to change)

- **The gate**: Two Banners at 16 cards, Four Banners at 32 of the 41
  (`CARDS_FOR`): the fewest that fill the decks with no card used twice,
  so a run can always be built and every card counts. Cards are only
  found once their arena opens, so 32 means Castle Court (1,600 trophies)
  at the earliest and 16 means Snowdrift Fort (400). The Studio champion
  is not one of the 41 and never goes in a banner deck (it is made, not
  found, and its strength is the child's own design).
- **Which deck meets which bot**: Banner 1's deck meets the first bot,
  and so on; Auto-fill orders the decks so each meets the bot it suits
  (most air cards against Sky Bot, hard hitters against Giant Bot,
  tower-breakers against Wall Bot, area damage against Swift Bot).
- **Swaps**: a card from another banner changes places with the one
  tapped (so a child with exactly 32 cards can still move any card); a
  planted banner's deck stays as it won.
- **Tries**: 3 (`RUN_TRIES`); a Forfeit is a loss; a reload, a closed tab
  or a crash-shield stop is not counted at all.
- **Rewards**: looks only; a run finished again earns nothing more ("Another
  run done. Well played!"). Run battles still count for quests and
  achievements like every other special battle (Draft, Challenges, the
  daily); the run itself pays no gold, trophies or gifts.
- **Where it lives**: the first tile of the Trail tab, right under the
  Trophy Trail. Hidden before 16 cards, as locked features are.
- **OK after a run battle** goes to the run screen, not Home.
- **The bots' levels and decks** are in the table above.

## Not done / later

- Nothing here needs a battle-rules change. One optional polish for a
  later rules release: a bot knob to play its theme's cards first (Sky
  Bot leading with flyers); today the theme shows through its deck only
  (`src/game/bot.ts` chooses the card).
- The planted banners are on the run screen and the results card; they
  are not drawn in the 3D arena during a run battle (it would add draw
  calls to every battle for a picture already on screen).
- The bots have pictures of their themes, not portraits.

## How it was checked

- Unit tests: `src/meta/fourBanners.test.ts` (gate, Auto-fill, the run,
  swaps, repair, storage, save code round trip, toasts and NEW),
  `src/content/bannerFoes.test.ts` (the balance check above and the
  bots' cards and levels), `src/ui/screens/fourBanners.test.ts` (tile,
  screen, swap sheet by taps, a run battle from start to the results card
  and Play again's words, End this run, the Unlocked toast, Arabic counts,
  eight words a line). Wardrobe and tower-look tests cover the three new
  looks (budgets, no crescent, ownership).
- Browser: see "Gates and browser checks" below.

## Gates and browser checks

On the branch (code as of 708d364), in this worktree after `npm ci`:

- `npx tsc --noEmit`: clean. `npm audit`: 0 vulnerabilities.
- `npx vitest run`: 296 files, 4,269 tests, all passing, exit 0, no
  "Unhandled" errors (094879b: 293 files, 4,220 tests). The guard tests
  (i18n lint, numbers choice, text size, words per line, ornaments, links
  out, online-switch source guard, save keys, brand, old names) are in
  that run. What's new and the Ramadan greeting tests now start from
  round 9's update, the same way the puzzles track did.
- `git diff 81b23b6 -- src/game` and `-- server`: empty. SIM_VERSION 3,
  PROTOCOL_VERSION 3.
- `npm run build:all`: passes; no `window.__cr` in the shipped bundle.
  Shipped size 3,442,092 bytes in 30 files (round 8's notes: 3,401,799);
  JavaScript 2,109,670 (gzip -9 668,544), CSS 290,373 (gzip -9 57,081).
- `tools/perf-budget.mjs --matrix` against this branch's hook build on the
  production relay, both editions, 390x844@2 and 1440x900@1, every run
  within every gate. Empty / 12-card fight, draw calls and triangles:
  top level Classic 96 / 251,210 and 176 / 634,454 (phone), 102 / 276,302
  and 179 / 659,446 (wide); Golden Age 103 / 250,118 and 197 / 660,346,
  111 / 268,322 and 203 / 678,522. Lowest level Classic 67 / 107,077 and
  125 / 208,888, 69 / 127,597 and 127 / 229,318; Golden Age 72 / 108,109
  and 146 / 226,000, 76 / 111,201 and 149 / 229,082. With the new looks
  worn (Emerald trim, Four squares banner): the same draw calls, at most
  2,600 more triangles (the gilded trim parts), all within the gates.

Browser, hook build on the production relay (real taps on phones and the
tablet, the mouse at 1440x900), no page error and no console error in any
run; every screen checked for sideways overflow and text under 12 px:

- Both editions at 390x844 (touch), 320x640 at the biggest text (touch),
  1024x768 (touch) and Classic at 1440x900 (mouse): the Trail tile, How it
  works, Start, the run screen, the swap sheet (a card from Banner 1 taken
  into Banner 2 by taps: the two changed places in the saved run), Battle!,
  a lost battle (the card says 2 tries left, Play again reads Try again
  and plays the same bot), a won battle (Banner 1 drops onto the lane,
  "Next: Wall Bot", Play again reads Next battle), OK back to the run
  screen with one banner and 2 tries. Two Banners at 20 cards in Classic
  at 320x640 biggest text.
- Two Banners' last battle won (Classic 320x640 biggest text, with and
  without reduced motion: the banner drops in only with motion on): "Both
  banners planted!", "New looks in your Tower wardrobe!", My banners opens
  the run screen, the wardrobe shows Pennants owned. The last try lost
  (Golden 390x844): "The run is over.", «غرست راية واحدة. أحسنت!», New run.
- The wardrobe with the new looks in both editions (Emerald, Pennants,
  Four squares), and a battle with them worn at 1440x900.
- Shipped build (`npm run build:all`, production relay), both editions
  (Classic 390x844, Golden 320x640 biggest text): What's new shows the
  Four Banners item; the tile, Start, Battle!, then a real Forfeit from
  the battle menu ("Leave battle? Counts as a loss."): the loss used a
  try, the results card said 2 tries left, Play again read Try again, OK
  went back to the run screen.

Owner pictures at DPR 2, with one caption each, are in the round's scratch
folder `r9/owner-shots/four-banners` (`captions.txt`).

Seen but not this track's: at 320 px with the biggest text the battle's
opponent chip wraps a long Arabic bot name (the ladder's «روبوت البنّاء»
is as long); the HUD's own fitting would need a look.

## For the family's Arabic reader

Every Arabic word here is best effort. Alternatives in brackets.

- Names: أربع رايات (Four Banners; or الرايات الأربع) · رايتان (Two
  Banners; or الرايتان) · الراية ١ (Banner 1; or راية ١) · مغروسة
  (Planted, for a banner; or مرفوعة) · التالية (Next, for a banner; or
  القادمة) · جولة (a run; or رحلة, but الرحلة is already the Trail tab).
- Bots: روبوت الأسوار (Wall Bot; or روبوت الحصون) · روبوت خاطف (Swift Bot;
  روبوت سريع is already the Cycler Bot; or روبوت البرق) · روبوت السماء (Sky
  Bot; or روبوت الأجنحة) · روبوت العمالقة (Giant Bot; or الروبوت العملاق).
- Bots' lines: يبني أبراجًا ويختبئ خلفها. · يلعب بطاقات سريعة ورخيصة كثيرة.
  (or يلعب كثيرًا من البطاقات السريعة الرخيصة.) · جنوده تطير. خذ بطاقات
  تصيب الجو! (or جنوده يطيرون؛ or تضرب الطائرين) · جنود كبار وبطيئون.
  أوقفهم مبكرًا!
- How it works: كيف تلعب (or طريقة اللعب) · تشكيلتان، ولا بطاقة في كلتيهما.
  · أربع تشكيلات، ولا بطاقة في اثنتين منها. · اهزم روبوتين على التوالي. ·
  اهزم أربعة روبوتات على التوالي. · كل فوز يغرس راية في دربك. (or مع كل
  فوز تُغرس راية في دربك.) · لديك ٣ محاولات. العب متى شئت.
- Starting: ابدأ · ابدأ: أربع رايات · ابدأ: رايتان · تُفتح «أربع رايات» عند
  ٣٢ بطاقةً. لديك ٢٤. · اجمع ١٦ بطاقةً لتلعب. لديك ١٢. · تحتاج إلى بطاقات
  أكثر لهذه الجولة. · تشكيلاتك جاهزة. بدّل أي بطاقة تريدها.
- Tries (agreeing with the count): بقيت ٣ محاولات · بقيت محاولتان · بقيت
  محاولة واحدة · لم تبقَ محاولات.
- The run: المعركة التالية · بتشكيلة الراية ١ (or بتشكيلتك للراية ١) · إلى
  المعركة! (or قاتل!) · تشكيلاتك · املأ تلقائيًا · اضغط على بطاقة
  لتبدّلها. · ملء تلقائي · تشكيلات جديدة للرايات التي لم تُغرس بعد. · أبقِ
  تشكيلاتي · تشكيلاتك مملوءة تلقائيًا بالفعل. · أنهِ هذه الجولة · إنهاء
  هذه الجولة؟ · تُنزل راياتك، ويمكنك البدء من جديد فورًا. · أنهِ الجولة ·
  واصل · دربك: ٢ من ٤ رايات مغروسة (the picture's name for a screen
  reader) · <card>، ٣ شرارات. اضغط للتبديل.
- Swapping (the card's name is never next to a word that must agree with
  it): تبديل: <card> · اختر بطاقة للراية ٢. · ليست في تشكيلة بعد · اختر
  واحدة فتتبادل البطاقتان. · الراية ١ مغروسة · <card>، في الراية ٣:
  تتبادلان · <card>، في الراية ١ المغروسة · الراية المغروسة تحتفظ
  ببطاقاتها. · تبادلت البطاقتان.
- The end of a run: غُرست الرايات الأربع! · غُرست الرايتان! · مظاهر لأبراجك:
  … · خزانة الأبراج · جولة جديدة · انتهت الجولة. · لا راية هذه المرة. كل
  محاولة تعلّمك شيئًا. · غرست راية واحدة. أحسنت! · غرست رايتين. أحسنت! ·
  غرست ٣ رايات. أحسنت!
- Results: غُرست الراية ٢! · التالي: روبوت الأسوار (masculine, with روبوت) ·
  مظاهر جديدة في خزانة الأبراج! · جولة أخرى مكتملة. أحسنت اللعب! ·
  التعادل لا يستهلك محاولة. · حاول مجددًا، أو بدّل بعض البطاقات. · Play
  again's words: المعركة التالية · حاول مجددًا · راياتي.
- Tile and toast: التالي: روبوت السماء · أربع تشكيلات وأربعة روبوتات ·
  تشكيلتان وروبوتان متتاليان · فُتح: أربع رايات! · فُتح: رايتان! (the
  existing «فُتح: …» pattern; or صارت «أربع رايات» متاحة!).
- What's new: أربع رايات في الرحلة · أربع تشكيلات بلا بطاقة مكررة. اغرس
  الرايات!
- Looks: زمرّد (Emerald) · رايات صغيرة (Pennants; or بيارق, the Gulf word
  for banners) · أربعة مربعات (Four squares) · أكمل جولة الرايتين · أكمل
  جولة الرايات الأربع.
