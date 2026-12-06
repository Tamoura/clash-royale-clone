# Family turns and Watch again (round 9: S42, S43)

Track `family-replays`, branch `r9/family-replays`, started from 094879b
(rounds 1 to 8). This is a rebuild: the first round 9 build was lost with
its machine. Nothing in `src/game` or `server` changes: SIM_VERSION 3,
PROTOCOL_VERSION 3.

## Round 9

### Status

- [x] S43 tapes: setup plus both sides' moves, checked end (`src/match/tape.ts`)
- [x] S43 store: `cr-clone-replays`, progress, 5 battles, about 48 KB (`src/meta/replays.ts`)
- [x] S43 Watch again on the results screen (normal or double speed) and
      the Watch screen on the Trail tab (`src/ui/screens/watch.ts`)
- [x] S43 show-me clips: five, one per arena, built by `npm run clips`
      (`tools/build-clips.ts`, `src/content/clip*.ts`), playback test
- [x] S42 Family turns (`src/match/familyTurns.ts`, `src/ui/screens/family.ts`)
- [x] S42 Teach a grown-up (`src/ui/teachWords.ts`, coach mode in `src/ui/tutorialOverlay.ts`)
- [x] What's new: two small tiles in the round 9 update
- [x] Gates and browser checks (see How it was checked)

### What children and grown-ups see

**Watch again (S43).**
- Every solo results screen of a battle that was kept gets a small card,
  "Show someone how it went!", with Watch again and ×2 (double speed). The
  replay's own speed pill (1x, 2x, 4x) is there as before. A replay's own
  results screen offers Watch again too.
- The Trail tab's "Last battle" tile is now "Watch again" and always open:
  "Your battles" (the last five solo battles this player kept, newest
  first, with what they were, how they ended and the crowns) and "Watch
  and learn" (five show-me clips). The older single tape of the last
  trophy battle (from before this update) shows as "Last trophy battle"
  until a trophy battle of this build is kept.
- A battle from other battle rules shows "Older version" and no Watch
  button (it would not play the same). None can be older yet: the rules
  are locked this round.
- Show-me clips (one per arena, the first five): Giant and Archers, a team
  (Practice Meadow); The Cannon pulls the Giant (Firefly Marsh); The
  Valkyrie's spin (Fossil Hollow); The Boar Rider runs for towers (Snowdrift
  Fort); Arrows stop a swarm (the fifth arena). Each plays in its own
  arena; at its end a sheet offers Watch again and More clips.

**Family turns (S42).** Trail tab, tile "Family turns".
- Who takes a turn: the tablet's players by their badges (Sit out / Join),
  and guests: "Add a guest" picks any badge nobody has. Up to six. Each
  picks their own opponent level from the gentle ones: Warm-up, Friendly,
  Steady, Fair (Friendly to start).
- Everyone plays the same deck (shown: the deck of the player who opened
  it), with no card levels, against the same computer deck and seed, with
  plain towers and no King's ability on either side.
- Before each turn: the badge, big, "Kite's turn!", "Pass the tablet, then
  tap Play.", the opponent's level and "Our crowns: 3" so far. Skip this
  turn is there for someone who had to go.
- After each turn the results screen's card says "Your crowns join the
  family total." with Next: [badge] (or See the family total). Play again,
  OK and Leave come back to the round too.
- The end: "Our crowns: 7" with that many crowns drawn, "Every crown
  counts for the whole family.", and one kind moment per player in the
  order they played (the King tower came down, towers came down, every
  tower stayed standing, Top card: X, a brave try). No ranking, no winner.
  Another round or Done.
- Nothing is saved; a reload ends the round. No trophies, gold, gifts,
  quests, Crown Pass, achievements, replays, streaks or automatic level
  change, for anyone.

**Teach a grown-up (S42).** On the Family turns screen: "Teach a
grown-up — Play the first battle again. You are the coach!". It plays the
guided first battle (the same battle, untouched) with lines written for
the child as the coach ("You're the coach! Show them: the Knight, then the
glowing tile.", "Help them throw the Fireball on the bunch!"). The child's
own lesson record is not touched, nothing is paid, and the battle counts
for nobody. Stop teaching (where Skip tutorial was) asks first and goes
back to Family turns.

### Choices made (and why)

- **Both sides' moves on every tape**, not only the clips: the card asked
  it for the clips so a bot change cannot break them; doing it for every
  kept battle means only a rules change (S44) ever makes one "older".
- **What is taped:** trophy battles, every party mode (Triple, Mega,
  Mirror, Crazy with its scramble's seed, the Mixed-up deck), Sandbox,
  challenges (their own waves kept on the tape), the daily battle, drafts
  and the warm-up. **Never taped:** friend games (not solo; the friend's
  moves come over the network), the guided first battle (the coach holds
  and frees it step by step and weakens the King after the start), Family
  turns and Teach a grown-up (the card: guest turns touch no replays), and
  forfeits (ended from the menu). Any battle whose start the setup does not
  rebuild exactly is not taped either (checked at every start, so a later
  kind made another way is left out rather than played wrong).
- **Five kept, about 48 KB** (a 3-minute battle is 3 to 6 KB); one tape
  over 16 KB (a Sandbox storm) is not kept. Progress class, as asked: each
  player keeps their own, and it travels in their save code (about 10 to
  20 KB more, packed).
- **The older tape stays**: trophy battles still write `cr-clone-replay`
  (format 3) as before, so "Last trophy battle" from 81b23b6 and 094879b
  saves plays back the same way it always did.
- **Clips are scripted show-moves against the real computer opponent or
  against a few planned enemy moves** (a defence clip needs something to
  stop); the tool tries opponent seeds until the clip shows its point
  (a tower hit, a tower kept, a swarm cleared) and stores both sides.
- **Family levels**: the four gentlest (Warm-up to Fair), so a grown-up
  cannot make it a wall for a child sitting next to them; Tough is left
  out. The normal bot at that level, never the Sandbox bot (a saved
  Sandbox setup is ignored for a family turn): `botPlays` in
  `src/match/soloRules.ts` is the one rule main.ts and the test share.
- **Family deck**: the deck of the player who opened Family turns; a
  guest has none, and the same deck for everyone keeps it fair.
- **Plain towers and no King's ability** in family turns: nobody needs a
  setup, and the King power button never puzzles a guest.
- **Teach a grown-up lives on the Family turns screen** (the card puts it
  with family play); "Replay the tutorial" in Settings stays as it was.
- **Arabic and card names**: every Arabic line that names a card either
  names it as «بطاقة X» (whatever agrees, agrees with بطاقة: feminine for
  every card), or puts the name after a colon or as an object, or (one
  line: "Show them how the Giant crosses the bridge!") takes the verb's
  form from the card's own gender (`src/render/cardGender.ts`, the Golden
  names). `src/ui/teachWords.test.ts` checks it for every card; the clip
  lines list each agreeing word with the gender it was written for, and
  `src/content/clips.test.ts` checks those against the same list.

### Hand-offs

- **Rules release (S44).** `tapeAge` in `src/match/tape.ts` is the seam:
  format 4 tapes are "older" when SIM_VERSION moves; the older format 3
  tape when SIM_VERSION or `BOT_RULES` moves (bump `BOT_RULES` when the
  bot's play changes). The Watch screen already labels them "Older
  version" and hides Watch. After the rules change run `npm run clips`
  (clips.test.ts fails until then).
- **Other round 9 kinds (puzzles, Adventure Trail, Four Banners).** A
  battle is taped when its start sets `tapeSetup`/`tapeHead` and the setup
  rebuilds it exactly (`sameStart`). Battles built another way (an attack
  puzzle's weakened King) are simply not taped, and get no Watch again
  card. To tape one: give it a TapeSetup that rebuilds it and make its
  per-step extras (waves, goals) run from the tape on playback, as
  challenges do. A battle that should count for nobody sets `pendingGuest`
  (or `guestBattle`) like Family turns.
- **What's new**: this track's two tiles are in the "2026-12-round-9"
  update, next to the other tracks' items.

### Arabic checklist (for the family's reader)

Every Arabic word here is best effort. The child is spoken to in the
masculine singular, as the whole game does; the grown-up being taught is
«مَن معك» (the one with you), which says nothing about who they are. The
Arabic shows only in the Golden Age, so card names are the Golden names.

**Watch again (S43)**
1. شاهد مجددًا (Watch again: the tile, the screen and the button). Or شاهد
   من جديد / أعد المشاهدة.
2. معاركك ومقاطع تشرح البطاقات (Your battles and show-me clips, the tile's
   line). Or معاركك ومقاطع تعليمية.
3. شاهد معاركك، أو تعلّم كيف تعمل البطاقات. (تعمل agrees with البطاقات, a
   plural of things.)
4. معاركك · شاهد وتعلّم · العب معركة، وستظهر هنا. · شاهد · آخر معركة كؤوس ·
   معركة كؤوس · تحدٍّ · مقطع قصير · ضد روبوت دبدوب (Against Teddy Bot).
5. إصدار أقدم (Older version). Or نسخة أقدم. With: لُعبت بقواعد أقدم، فلا
   يمكن عرضها.
6. The results card: أرِ غيرك كيف جرت المعركة! (Show someone how it went!).
   Or أرِ أحدًا كيف جرت المعركة! The ×٢ button; its spoken name شاهد مجددًا
   بسرعة مضاعفة.
7. The crowns chip, spoken: التيجان ١ مقابل ٠.
8. A clip's end sheet: مقاطع أخرى (More clips).
9. What's new tiles: شاهد معاركك مجددًا · أدوار العائلة في الرحلة.

**The show-me clips** (each agreeing word was written for the gender in
`src/render/cardGender.ts`; the test checks it)
10. فيل الحرب والرماة: فريق واحد / فيل الحرب يمشي في الأمام، والرماة خلفه
    يرمون.
11. المنجنيق يشغل فيل الحرب / ضع المنجنيق في الوسط. يذهب إليه فيل الحرب
    ويترك برجك. (يشغل, "keeps it busy"; or يجذب, "draws", or يلهي.)
12. دورة السيّافة / ضربتها الدائرية تصيب كل الأعداء حولها معًا.
13. راكب الجمل يقصد الأبراج / يقفز فوق النهر ويتجه مباشرة إلى البرج.
14. وابل السهام يوقف السرب / طيور صغيرة كثيرة؟ وابل واحد من السهام يكفي لها
    كلها. (Or يصيبها كلها.)

**The gender of each Golden card name** (`src/render/cardGender.ts`): m for
فارس، رامٍ بارع، فيل الحرب، إنكشاري، مبارز، خيميائي، راكب الجمل، فرخ الرخ، سرب
الصقور، حشد المشاة، حامل الفأس، نفّاط البرق، زارع الحسك، أمير المماليك، عملاق
المدفع، رمّاح، مدرّع، منجنيق، المعسكر، خان القوافل، وابل السهام، مسحوق الوميض،
حسك، شفاء، برميل المشاة، حارس الحَجَر، حفّار الرمال، شِهاب; f for نفّاطة، قارعة
الطبول، طائرة نارية، صاحبة القوس، سيّافة، قذيفة نفط، حماسة، زوبعة، مرآة، حصاة;
a plural of people (mp) for رماة and المشاة; a plural of things (np, agrees as
feminine singular) for صقور الحرب and خفافيش; the champion's name is the
child's own, so nothing agrees with it. Worth a look: سرب الصقور, حشد المشاة
and وابل السهام taken as one (masculine); حسك as masculine.

**Family turns (S42)**
15. أدوار العائلة (Family turns). Or جولة العائلة / دور لكل واحد.
16. The tile: أدوار على جهاز واحد (Take turns on one tablet). The screen: كل واحد يلعب دوره،
    ثم شاهدوا مجموع العائلة. (شاهدوا: to the whole family.)
17. لاعب على هذا الجهاز · ضيف · خارج الدور (Sit out; or يستريح هذه المرة) ·
    انضم · أزل هذا الضيف · أضف ضيفًا · اختر شارة لهذا الدور. · شارة الضيف ·
    خصم أسد (spoken: the lion's opponent).
18. The levels keep round 6's names: إحماء · ودود · متمهّل · متكافئ.
19. الكل يلعب بهذه التشكيلة · لا تتغيّر كؤوس أحد ولا هداياه. · ابدأ الأدوار.
20. Before a turn: الدور الآن: طائرة ورقية! (the badge's name after a colon,
    so nothing agrees with it; or حان دور الطائرة الورقية!) · مرّروا الجهاز،
    ثم اضغطوا «العب». · الخصم: ودود · تيجاننا: ٣ · تخطَّ هذا الدور · العب ·
    روبوت العائلة.
21. Ending a round: أتنهي أدوار العائلة؟ · سيذهب مجموع العائلة حتى الآن. ·
    أنهِ · واصلوا اللعب.
22. After a turn: تيجانك تنضمّ إلى مجموع العائلة. · التالي: أسد · شاهدوا مجموع
    العائلة.
23. The end (under the screen's own title أدوار العائلة): تيجاننا: ٧ · كل تاج للعائلة كلها. · جولة أخرى ·
    تمّ. The moments: سقط برج الملك! · سقط برجان! · سقط برج! · بقيت الأبراج
    كلها صامدة! · أقوى بطاقة: فيل الحرب · محاولة شجاعة!

**Teach a grown-up (S42)** (`src/ui/teachWords.ts`)
24. علِّم أحد الكبار (or درّب أحد الكبار) · العب المعركة الأولى مجددًا. أنت
    المدرّب! · علِّم.
25. The lessons: أنت المدرّب! أرِ مَن معك: بطاقة فارس، ثم المربع المضيء. ·
    شيء ضخم قادم! ساعد مَن معك على وضع بطاقة إنكشاري هنا. · قل لمن معك: كل
    بطاقة تكلّف بعض الشرارات. · ساعده على رمي بطاقة قذيفة نفط على المتجمّعين!
    · أرِ مَن معك كيف يعبر فيل الحرب الجسر! (the verb's form follows the card:
    تعبر for a feminine card or a plural of things) · استيقظ ملكهم! أرِ مَن معك
    قوة ملكك. · الآن ساعد مَن معك ليُسقط برج الملك!
26. «بطاقة فارس» is how the game already names a card in its nudges; «بطاقة
    الفارس» would read more naturally (each card's definite form would then
    need writing out by hand).
27. Between lessons: بطاقة فارس في الميدان. راقبا الجسر الآخر معًا! (راقبا: you
    two) · برجك يساعد. استعدّا معًا… · إلى برجهم! أرسلا مزيدًا من الجنود معًا!
    · ويمكنه أيضًا سحب البطاقة إلى هناك.
28. Nudges: ليست هذه. أرِ مَن معك البطاقة المضيئة: فارس! · ساعد مَن معك ليضغط
    البطاقة المضيئة: فارس! · الآن ساعده ليضغط البقعة المضيئة! · ليست بطاقة هذه
    المرة. أرِه قوة الملك! · ساعد مَن معك ليضغط قوة الملك المضيئة! (المضيئة
    agrees with البطاقة / البقعة / قوة, never with a card's name.)
29. The rest: استيقظ ملكهم! ساعد مَن معك ليُسقط برجه. · أحسنت التعليم! صار مَن
    معك يعرف اللعب. · اقتربتما كثيرًا! لنحاول مرة أخرى. · أوقف الدرس ·
    أتوقف الدرس؟ · يمكنك التعليم مجددًا من أدوار العائلة. · أوقف · واصل
    التعليم.

### How it was checked

Gates, in the worktree:

- `npx tsc --noEmit`: clean. `npm audit`: 0 vulnerabilities.
- `npx vitest run`: 300 files, 4,334 tests, all pass, no unhandled errors
  (094879b: 293 files, 4,220 tests). New: `src/match/tape.test.ts` (every
  solo kind recorded live with a scripted child and the bot, stored as text,
  played back from both sides' moves without the bot, ending on the same
  checksum, winner and crowns: trophy battles with levels, tower troops and
  King's abilities, Triple, Mega, Mirror, Crazy, Sandbox, the daily, a
  draft, the warm-up, the Studio champion, six challenges),
  `src/meta/replays.test.ts`, `src/content/clips.test.ts` (each clip plays
  back exactly, shows its cards, was built under today's rules and specs,
  and rebuilding gives the same file), `src/match/familyTurns.test.ts`
  (at every family level the computer places at least 4 cards in 90 s;
  every turn the same setup and seed), `src/ui/teachWords.test.ts`
  (agreement for every card), `src/ui/screens/watch.test.ts`,
  `src/ui/screens/family.test.ts`.
- `git diff 81b23b6 -- src/game` and `-- server`: empty. SIM_VERSION 3,
  PROTOCOL_VERSION 3.
- `npm run build:all`: passes; dist 3,444,071 bytes in 30 files (round 8:
  3,401,799); main script 1,372,505 (gzip -9 474,628), stylesheet 291,851
  (56,513). No `window.__cr` in the shipped bundle.
- `tools/perf-budget.mjs --matrix` on a hook build (this branch has no
  battle drawing changes), both editions, 390x844@2 and 1440x900@1, every
  run within every gate. Top level, empty / fight, calls and triangles:
  Classic 96 / 251,210, 176 / 634,446 and 102 / 276,302, 179 / 659,446;
  Golden 103 / 250,118, 197 / 660,342 and 109 / 268,298, 203 / 678,530.
  Lowest level: Classic 67 / 107,077, 125 / 208,888 and 69 / 127,597,
  127 / 229,318; Golden 72 / 108,109, 146 / 226,000 and 76 / 111,201,
  148 / 229,068. The same as the other round 9 tracks' runs of 094879b.

Browser checks (hook build and the shipped build, each served by the
production relay; touch on phones and tablets, the mouse at 1440). No page
or console error in any run.

- **Watch again**, both editions at 390x844, 320x640 with the biggest text,
  1024x768, and Classic at 1440x900: a challenge played by real taps was
  kept; its results screen showed the Watch again card; ×2 played it back
  with the pill on 2x, and it ended on the very checksum the battle ended on
  (no move refused); the Watch screen listed it and the five clips; the
  first clip played to its end sheet on its recorded checksum, and More
  clips went back.
- **Party modes**: a Mega Sparks battle (Golden, 1440, mouse) and a Crazy
  battle (Classic, 390, touch), played by real taps to three crowns, were
  taped and played back to the same checksum; Play again on the replay's
  results played the same party mode again.
- **The older tape across builds**, both editions: a trophy battle played on
  a 094879b build (its own "Last battle" tape), loaded into this build,
  listed as "Last trophy battle" and watched at 4x, ended on exactly the
  094879b battle's checksum and result.
- **Friend games across builds**: this build hosting (Golden) with a
  094879b guest (Classic), and a 094879b host with this build's guest: both
  sides reached the battle, the clocks moved together (about 200 ticks in
  12 s) and the sync checks agreed; nothing was taped.
- **Family turns**, both editions at 390x844, 320x640 with the biggest text,
  1024x768 and Golden at 1440x900, with the saved Battle setup on Sandbox:
  two tablet players and a guest (Palm, at Warm-up); the computer played
  (its cards on the field and Sparks spent) although the saved setup was
  Sandbox; Leave went back to the same player's turn; a turn played to three
  crowns showed the family card and Next: Lion and no Watch again card;
  Skip, then the total; trophies stayed 600 and no replay was kept. At the
  smallest sizes the scripted fast-forward sometimes did not reach three
  crowns in time (a test script's spamming, run again ending the turn
  through the test hook, which goes through the same finish).
- **Teach a grown-up**, Classic 390, Golden 320 with the biggest text and
  Golden 1024: the coach's lines and the wrong-card nudge in each edition;
  nothing taped; Stop teaching asked, then went back to Family turns; the
  child's own lesson record and trophies untouched.
- **Shipped build**, Classic 390 and Golden 320 (biggest text) and 1024:
  What's new showed the two tiles; the Trail tab had Family turns and Watch
  again; a clip played to its end sheet; Family turns and its Teach a
  grown-up row opened.

Pictures for the owner (DPR 2, with captions) are in the round's scratch
folder `r9/fr-owner` (`captions.txt`).

### Still open

- The "Trail reward ready" line shows on a family turn's results screen when
  the playing child has a Trophy Trail reward waiting (as it does after a
  Sandbox battle today); nothing about it changes.
- The once-ever battle help (the King tip, new enemy cards) belongs to the
  child whose game is open; a guest in Family turns may see it, and then
  the child will not.
- Attack puzzles and other round 9 battles built outside a plain setup are
  not taped (see Hand-offs).
- Replays of friend games, the guided battle and forfeits are not offered.
