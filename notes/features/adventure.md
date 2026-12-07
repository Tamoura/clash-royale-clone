# The Adventure Trail (S38)

## Round 9 (rebuilt from 094879b, branch `r9/adventure`, on top of `r9/puzzles`)

Round 9 was built once and lost with its machine; this is the rebuild. It
starts from `r9/puzzles` (S39, the attack puzzles and their goal model)
and keeps all of that work. Nothing in the battle rules changed:
`git diff 81b23b6 -- src/game` and `-- server` are empty, SIM_VERSION 3,
PROTOCOL_VERSION 3. Nothing under `src/net` changed.

Status: built in both editions; gates and browser checks are at the end
of this section. A fresh run continues from the last commit on
`r9/adventure`.

### What children see

- **Trail tab, first tile: Adventure / «المغامرة».** Full width, under
  the Trophy Trail, with the portrait of the Gatekeeper the child is
  walking towards and the next battle's name ("Next: Little Ones" /
  «التالية: الصغار»); at the very end "Every gate is open!" / «كل
  البوابات مفتوحة!».
- **The Adventure screen**: one line ("Win a battle to open the next
  one."), then six parts, "Part 1 · To Hazel's Gate" / «الجزء ١ · إلى
  بوابة سامي». Each part is a dotted path of five battles; the fifth is the
  Gatekeeper, shown with their portrait, name and work title. The screen
  opens at the battle to play next.
- **A battle row**: a round picture of its twist (a crown for a weaker
  King, cards for a special deck, a puzzle piece, waves for marching
  troops, a lightning bolt for faster Sparks, a tower for other towers,
  two arrows for the same cards, a burst for the King's power), its name,
  its banner marks (small pennants, an outline until earned), and once
  open its one line. The open battle has **Play · +30 gold**. A won battle
  has a check on its picture, **Play again** and **Harder** / «أصعب».
  After two tries that missed, **Gentler try** / «محاولة ألطف» sits under
  Play. A locked battle shows only its name and a padlock.
- **Any win opens the next battle.** Nothing waits on marks, stars,
  medals, trophies or time. No clock on the trail, no energy, no lives.
- **In battle**: the battle's own arena look; the opponent is "Adventure
  Bot" / «روبوت المغامرة», or the Gatekeeper by name. At the start a card
  shows the twist and one line (a Gatekeeper's card: their portrait, name
  and title, and what they say). The harder version's card adds "The
  harder battle!", a gentler try's "A gentler try.". A puzzle battle shows
  the attack puzzles' goal chip and card rule (and on a gentler try its
  hint).
- **Results**: after a win, "Play again" reads **Next battle** /
  «المعركة التالية» and starts it; OK goes back to the Adventure screen.
  A card lists the battle's banner marks (earned ones in colour), "Next
  battle open: …", and the first time "A harder battle is open here now."
  The first win pays the battle's gold ("First win! +30 gold"). Beating a
  Gatekeeper the first time shows their portrait, "You beat Hazel!" /
  «هزمت سامي!», and the look they give ("Crew outfit: Olive"), found in Me,
  Tower wardrobe. Finishing the last gate says "You finished the whole
  Adventure!". After a miss: "Try again" (no gold or trophies lost); after
  two misses the card asks "Want a gentler try?" with a button.
- **What's new** (round 9's sheet, both editions): "Adventure" /
  «المغامرة», "Thirty battles and six Gatekeepers in Trail." / «ثلاثون
  معركة وستة حراس في «الرحلة».», with the edition's own first Gatekeeper
  and a flag.

### The trail (`src/content/adventure.ts`)

Six parts of five battles; the first two battles of a part in one arena
look, the other three in the next, so the trail passes all eleven looks.
Each battle has one twist made only from settings the game already has:

| # | id | look | twist | computer (level) | harder (level) |
|---|---|---|---|---|---|
| 1 | adv-first-steps | training-camp | weaker King 2000 | starter-like deck (0.95) | 1.7, full King |
| 2 | adv-little-ones | training-camp | special deck: little troops | swarms (0.35) | 1.1 |
| 3 | adv-big-push | goblin-stadium | puzzle: take a side tower | none; Knight marches at 0:14 | 6 cards, keep towers |
| 4 | adv-help-coming | goblin-stadium | waves: Knight, Archers, Giant join | (0.3) | 1.1 |
| 5 | adv-gate-1 | goblin-stadium | Gatekeeper 1 | garden deck (0.65) | 1.25 |
| 6 | adv-triple | bone-pit | Triple Sparks | (1.2) | 1.6 |
| 7 | adv-cannon-towers | bone-pit | their towers: Cannoneer | (0.9) | 1.7 |
| 8 | adv-guard-strike | barbarian-bowl | puzzle: right tower, keep your towers | none; Knight, Archers, Knight | 6 cards |
| 9 | adv-mirror | barbarian-bowl | Mirror Match (both play its deck) | (0.3) | 1.05 |
| 10 | adv-gate-2 | barbarian-bowl | Gatekeeper 2 | riders deck (1.15) | 1.75 |
| 11 | adv-sky-show | pekka-playhouse | special deck: flyers | (0.8) | 1.7 |
| 12 | adv-dagger-towers | pekka-playhouse | their towers: Dagger Duchess | (1.4) | 2.2 |
| 13 | adv-race | spell-valley | weaker King 1400, a quick computer | (1.25) | 2.1, King 2400 |
| 14 | adv-drums | spell-valley | special deck: Witches and helpers | (0.8) | 1.45 |
| 15 | adv-gate-3 | spell-valley | Gatekeeper 3 | forge deck (1.35) | 1.95 |
| 16 | adv-builders | builders-workshop | special deck: buildings | (2.0) | 2.6 |
| 17 | adv-four-cards | builders-workshop | puzzle: 4 cards once, left tower | none; Skeletons, Archers | keep your towers |
| 18 | adv-rider-rush | royal-arena | waves: two riders | (1.1) | 1.7 |
| 19 | adv-salvo | royal-arena | their King's ability: Salvo | (1.25) | 2.05 |
| 20 | adv-gate-4 | royal-arena | Gatekeeper 4 | tinker deck (0.95) | 1.55 |
| 21 | adv-frost | frozen-peak | special deck: slowing troops | (1.3) | 1.9 |
| 22 | adv-twin-armies | frozen-peak | Mirror Match | (1.55) | 2.3 |
| 23 | adv-heavy | jungle-arena | special deck: heavy troops | (2.3) | 3.3 |
| 24 | adv-swarm | jungle-arena | waves: three swarms | (1.85) | 2.45 |
| 25 | adv-gate-5 | jungle-arena | Gatekeeper 5 | flyers deck (2.65) | 3.15 |
| 26 | adv-spark-storm | legendary-peak | Triple Sparks, a strong deck | (2.2) | 2.9 |
| 27 | adv-to-the-king | legendary-peak | puzzle: 3 crowns, 8 cards, King 1400 | none; Imps at 0:14 | 7 cards |
| 28 | adv-mending | legendary-peak | their King's ability: Restore, Cannoneer towers | (2.2) | 3.2 |
| 29 | adv-last-march | legendary-peak | waves: a Giant, then Archers | (1.2) | 1.9 |
| 30 | adv-gate-6 | legendary-peak | Gatekeeper 6 | lantern deck (2.9) | 3.4 |

"Level" is the ladder's own scale: 0 Warm-up, 1 Friendly, 2 Steady, 3
Fair, 4 Tough; a fraction sits between two tiers with every knob part way
(`levelProfile` in `src/match/adventureRun.ts`, nothing new in the bot).
Every computer uses the plain Princess towers and Royal Rally unless the
twist says otherwise (what every child starts with). The child plays
their own saved deck (both decks in a Mirror Match are the computer's),
with their own tower troop and King's ability. Card levels never count on
the trail: both sides play level 1, as in every special battle.

**Extra goals (banner marks)**: "Keep all 3 towers", "Win with 3
crowns", "Win with N cards or fewer" (puzzles), and a fourth mark for
winning the harder version. They are read from the battle at its end
(`extraMet`), never by changing it.

**Gold**: a battle's first win 30, 35, … 55 by part; a Gatekeeper's 80,
90, … 130; a harder version's first win 25. Nothing else is paid.

### The Gatekeepers

| | Classic | Golden Age (English for this note) | look given |
|---|---|---|---|
| 1 | Hazel, the Meadow Warden: green hood, watering can | سامي، مزارع النخيل (Sami, a date-palm farmer): white turban, basket of dates, a palm behind | outfit Olive |
| 2 | Flint, the Fossil Finder: wide hat, spiral shell fossil | ريم، قائدة القافلة (Reem, a caravan leader): indigo head cover, staff with a bell, a camel behind | trim Bronze |
| 3 | Cobb, the Forge Master: grey beard, headband, apron, hammer | جاد النحّاس (Jad, a coppersmith): dark cap, apron, hammer, copper pot | trim Silver |
| 4 | Wren, the Tinker: cap with goggles, wrench | ياسمين الصبّاغة (Yasmin, a master dyer): teal head cover, skeins of dyed yarn | outfit Violet |
| 5 | Juniper, the Ranger: russet hooded cloak, leafy staff, snowy hills | رامي الصقّار (Rami, a falconer): brown turban, falcon on his glove | trim Jade |
| 6 | Lumen, the Lantern Owl: an owl with a lantern | داليا، صانعة الفوانيس (Dalia, a lantern maker): rose head cover, a glowing lantern | banner Kite |

Every Golden Age woman wears a full head cover with her face open; every
Gatekeeper is dressed modestly. No real or historical person, no ruler's
or religious title (a test rejects such words in their names, titles and
lines). Portraits are drawn in code (`src/ui/adventureArt.ts`) in the
troop cards' portrait style: chest up, big friendly head, flat toy colours
with one shade, dark ink outline, in front of their own sky and land (never
a halo). They pass the ornament guard: no star, no crescent, no writing.

The six looks are new: outfits Olive and Violet (both clear of either
team's colour and of the colour-blind palette), trims Bronze, Silver and
Jade, and a Kite banner (a cream diamond with a gold stick and a ribbon
tail), drawn on the towers and in the wardrobe. They are owned from the
Gatekeepers beaten (read from `cr-clone-adventure`, which travels in save
codes), so nothing new is stored to own them.

### How it works (for the next builder)

- `src/content/adventure.ts`: battles, Gatekeepers, typical decks and
  skills for the tests. Ids are stored: never change one.
- `src/match/adventureRun.ts`: `trailSetup(battle, variant, player)` and
  `TrailRun` (the battle; a puzzle battle runs through the attack puzzles'
  `PuzzleRun`); `levelProfile`; waves through the challenges' own
  `applyWaves`; the weaker King through the challenges' own
  `prepareTutorialBattle`. A gentler try: the computer 0.6 of a tier
  softer and no marching troops; a puzzle shows its hint.
- `src/match/adventurePlay.ts`: `setCurrentTrail` / `trailFor`,
  `settleTrail` (called once from `src/match/rewards.ts` settleMatch for
  kind "adventure", win or miss), `trailResult`, `againTarget`.
- `src/meta/adventureProgress.ts`: key `cr-clone-adventure` (class
  progress, registered in `saveKeys.ts`, each player's own, in save
  codes): `{"won":[],"hard":[],"marks":{id:[...]},"misses":{id:n}}`.
- `src/main.ts`: `startAdventure(b, variant)` (BattleKind "adventure",
  the arena look through `trailArena`, the bot's profile, the start card
  or the puzzle's goal clock and card gate), the frame step (the computer
  plays unless a puzzle; waves; a trail puzzle's misses are the trail's,
  not the puzzles'), `restart` (next battle after a win), the HUD's
  `onHome` (back to the trail), `againLabel`, a free Leave.
- `src/render3d/hud.ts`: `againLabel?()` callback (the four-banners track
  added the same name) and `showStartCard(art, start)`.
- `src/ui/screens/adventure.ts` (screen and tile), `src/ui/adventureWire.ts`
  (start card, puzzle clock, results card, Play again's words),
  `src/ui/adventureWords.ts` (every word), `src/ui/styles/adventure.css`.

### The test player and the win rates (problem 4 of the rebuild list)

The test player is the game's own bot on the child's side, at a typical
child's level for that part (`TYPICAL_SKILL`: 1, 1.25, 1.5, 1.75, 2, 2.25:
from Friendly to a little past Steady) with a typical deck for it
(`TYPICAL_DECKS`: the starter deck, then cards found by that part's
arenas), against each battle's computer, over many seeded battles
(`src/content/adventureBalance*.test.ts`, `adventureGates.test.ts`;
`ADVENTURE_RATES=1 npx vitest run src/content/adventureBalance
src/content/adventureGates --reporter=verbose` prints them). Each battle
must be winnable and not a wall (typical deck wins at least 35%), not a
walkover (at most 92%; Gatekeepers 40% to 85%), its harder version harder
but winnable (at least 12%), its gentler try gentler (at least 50%), and
never a wall for a child with only the starter deck (at least 20%). The
Gatekeepers get a little harder at each gate (never more than 6 points
easier than the one before, at least 10 points harder from first to last,
the last at most 65%). Puzzle battles are won by a scripted plan (also 2
and 4 s late, in both versions), at least one naive player wins them, and
doing nothing or one card alone never does.

Rates on the tests' seeds (typical deck / harder / gentler / starter deck):

| battle | typical | harder | gentler | starter |
|---|---|---|---|---|
| adv-first-steps | 84% | 63% | 100% | 58% |
| adv-little-ones | 81% | 63% | 92% | 50% |
| adv-help-coming | 88% | 56% | 100% | 83% |
| **adv-gate-1** | **83%** | 44% | 100% | 92% |
| adv-triple | 78% | 75% | 100% | 100% |
| adv-cannon-towers | 91% | 56% | 100% | 100% |
| adv-mirror | 78% | 75% | 75% | 92% |
| **adv-gate-2** | **80%** | 56% | 92% | 67% |
| adv-sky-show | 81% | 63% | 83% | 75% |
| adv-dagger-towers | 81% | 50% | 83% | 58% |
| adv-race | 75% | 63% | 92% | 75% |
| adv-drums | 56% | 44% | 67% | 58% |
| **adv-gate-3** | **73%** | 56% | 92% | 42% |
| adv-builders | 72% | 38% | 100% | 67% |
| adv-rider-rush | 59% | 25% | 100% | 58% |
| adv-salvo | 78% | 38% | 92% | 75% |
| **adv-gate-4** | **68%** | 25% | 92% | 33% |
| adv-frost | 88% | 75% | 92% | 67% |
| adv-twin-armies | 53% | 44% | 100% | 42% |
| adv-heavy | 72% | 38% | 83% | 42% |
| adv-swarm | 63% | 44% | 92% | 33% |
| **adv-gate-5** | **60%** | 19% | 75% | 50% |
| adv-spark-storm | 84% | 75% | 100% | 50% |
| adv-mending | 66% | 25% | 92% | 67% |
| adv-last-march | 63% | 38% | 83% | 50% |
| **adv-gate-6** | **55%** | 25% | 92% | 58% |

Gatekeepers (40 seeds each): 83%, 80%, 73%, 68%, 60%, 55%.
Battles 32 seeds, harder 16, gentler and starter 12.

### Choices made (easy to change)

- **Where it lives: the Trail tab**, first and full width under the
  Trophy Trail. The trail is a journey, the Trail tab is «الرحلة» ("the
  journey") and already holds the solo modes; Home's Battle tab already
  fills a 320 x 640 phone, and Events has no tab of its own.
- **Six parts of five battles** (30), each ending at a Gatekeeper, so
  there are six Gatekeepers per edition (twelve portraits) and each part
  can teach in order: basics, changed rules, reading the other side,
  plans, the big ones, everything together. The parts walk through all
  eleven arena looks.
- **Parts named by their Gatekeeper** ("To Hazel's Gate"), not by an arena,
  so no arena name with a crescent in it is repeated.
- **The opponent's name**: "Adventure Bot" in ordinary battles (the game's
  rule that a computer says it is a bot), the Gatekeeper's own name in
  their battle (they are characters of the trail). Owner's call.
- **Gentler try after two misses**: the computer 0.6 of a tier softer and
  no extra marching troops (a puzzle: its hint). Its win counts like any
  other: nobody is ever stuck.
- **Harder version** once a battle is won: its computer about 0.6 of a
  tier stronger (and a full King where the battle had a weak one); a
  puzzle gets a card limit or "keep your towers".
- **Mega Sparks is not on the trail**: with 7x Sparks the bot that thinks
  faster always wins, so no level was neither a wall nor a walkover for
  the test player; Triple Sparks is used twice instead.
- **Levels were fitted, then checked on fixed seeds**: the bot's strength
  is not smooth in its level (a step of 0.05 can move a rate by 20
  points), so each level sits where its neighbours give similar rates.
- **Card levels never count** on the trail (both sides level 1), so the
  same balance holds for every child.
- **Leaving a trail battle** from the battle menu is a plain Leave, like a
  puzzle: no loss, nothing counted.
- **Marks** never unlock anything; there is no total shown.

### Needs the rules release (S44)

Done in round 11 (notes/features/content-retune.md): Builders' Yard became
Break the Fort (two Cannons standing that never wear down), and Race to
the King became a "they start with less" battle (their Sparks bar starts
empty). What follows is how it read before.

1. Enemy buildings standing at the start (a "break the fort" battle with a
   Cannon or Bone Camp already guarding a tower): a setup step in
   `src/game/challenges.ts` placing buildings at t = 0 (`spawnUnits`
   throws for buildings; `spawnBuilding` is internal to
   `src/game/battle.ts`). Nearest version now: the Builders' Yard computer
   builds first.
2. A weakened enemy side tower (a starting HP for a princess tower, like
   `enemyKingHp`): a field in `src/game/challenges.ts` and the setup step
   in `src/game/tutorial.ts` (`prepareTutorialBattle`). Nearest version: a
   weaker King.
3. A different Sparks rate for each side (a "they start with less" twist):
   `createBattle` in `src/game/battle.ts` takes one `elixirRate` for both
   sides. Nearest version: the computer's level.

### Still open

- Measured by bots, not by children: the rates say no battle is a wall or
  a walkover for the test player; a few real children's tries would tell
  whether part 4's Builders' Yard and part 5's Heavy feel right.
- The start card covers the far side towers' health plates for its first
  five seconds (as the attack puzzles' card does).
- Integration: the four-banners track also adds a BattleKind, an
  `againLabel` HUD callback, wardrobe looks and a Trail tile; the merge
  keeps both (the Adventure tile first).

### For the family's Arabic reader

Every Arabic word here is best effort. Card names are the Golden Age's
(`src/render/cardNames.ts`). No line pairs an adjective with a card's
name (problem 3 of the rebuild list): lines say what the battle does
(«راكبو الجمال يهجمون…», «وابل ملكهم يصيب جنودك.»), and where a verb or a
pronoun follows a card name it follows that name's gender (خلفه after فيل
الحرب, masculine; «قارعات الطبول يستدعين», feminine plural). A woman
Gatekeeper is «حارسة البوابة», a man «حارس البوابة» (each Gatekeeper
carries its own word). Lines that speak to the child use the usual
masculine for a child of either kind, as the rest of the game does
(لتكمل، تستطيع، حافظ، حاصرهم). Counts are "label: number" or a number
after a noun that needs no agreement (ثلاثون معركة وستة حراس is the one
exception: please check it).

- **The Gatekeepers** (name، title · their line):
  - سامي، مزارع النخيل · حرّاس النخيل لا يتعبون أبدًا! (or فلاح النخيل)
  - ريم، قائدة القافلة · القافلة سريعة ولا تتوقف. هل أنت مستعد؟ (or حادية
    القافلة, a Gulf word; or دليلة القافلة)
  - جاد النحّاس · المطرقة جاهزة والنار مشتعلة. لنبدأ! (or جاد، صانع النحاس)
  - ياسمين الصبّاغة · ألواني كثيرة، وخططي أكثر! (or صبّاغة الأقمشة)
  - رامي الصقّار · صقوري ترى كل شيء من فوق! (الصقّار, the Gulf word for a
    falconer; or مربّي الصقور)
  - داليا، صانعة الفوانيس · فوانيسي تضيء الدرب. تعال! (الدرب, as in the
    game's title; تعال, or تعالَ)
  - The word over them: حارس البوابة / حارسة البوابة (or حارس الباب).
- **Battle titles and lines**: الخطوات الأولى · برج ملكهم يبدأ ضعيفًا. ·
  الصغار · جنود صغار كثيرون. الحيل تكنسهم! (الحيل, the game's word for
  spells) · الهجوم الكبير · جندي كبير في المقدمة، والمساعدون خلفه! ·
  المدد قادم (or النجدة قادمة) · جنود آخرون ينضمون إليهم بعد قليل. · بوابة
  سامي · اهزم حارس البوابة لتكمل رحلتك! · شرارات ثلاثية · الشرارات تمتلئ
  أسرع بثلاث مرات! · أبراج المدفعي · أبراجهم ترمي قذائف ثقيلة. · احرس ثم
  اهجم · أوقفهم، ثم أسقط برجًا. · مباراة المرآة · لكما البطاقات نفسها
  تمامًا. · بوابة ريم · اهزم حارسة البوابة لتكمل رحلتك! · عرض السماء · كل
  شيء يطير! أحضر جنودًا يرمون للأعلى. · أبراج الخناجر · أبراجهم ترمي خناجر
  سريعة. · سباق إلى الملك · ملكهم ضعيف، لكنهم سريعون! · ليلة الطبول ·
  قارعات الطبول يستدعين المشاة دائمًا! · بوابة جاد · ساحة البنّائين · يبنون
  أولًا، ثم ينتظرون خلف المباني. · أربع بطاقات وبرج · كل بطاقة مرة واحدة.
  أنت تختار الترتيب! · اندفاع راكبي الجمال · راكبو الجمال يهجمون بين حين
  وآخر! · وابل الملك (the King's Salvo's own name) · وابل ملكهم يصيب جنودك. ·
  بوابة ياسمين · أرض الحسك (the Golden Age's "frost" is caltrops) · يبطئون
  حركة جنودك. · جيشان توأمان (or جيشان متشابهان) · الكبار البطيئون · جنود
  ضخام يمشون ببطء. حاصرهم بالكثرة! · عاصفة المشاة · الحشود تزحف مرة بعد مرة!
  · بوابة رامي · عاصفة الشرارات · شرارات ثلاثية، وأقوى جنودهم! · نحو الملك ·
  ملكهم متعب. صِل إليه! (صِل with its kasra) · الملك المرمّم · ملكهم يرمّم
  أبراجهم. · المسيرة الأخيرة · كل المسارات مزدحمة. حافظ على هدوئك! · بوابة
  داليا · آخر حارسة للبوابة. تستطيع ذلك!
- **Puzzle hints** (on a gentler try): فيل الحرب عند الجسر الأيسر.
  والإنكشاري خلفه. · أوقفهم يسارًا. ثم اهجم يمينًا. · السيّافة وقذيفة النفط
  أولًا. وفيل الحرب أخيرًا. · أسقط برجًا جانبيًا أولًا. ثم تابع!
- **The screen and the tile**: المغامرة (or درب المغامرة) · اربح معركة
  لتفتح المعركة التي بعدها. · الجزء ١ · إلى بوابة سامي · العب (+٣٠ ذهب) ·
  العب مجددًا · أصعب (or المعركة الأصعب) · محاولة ألطف (or محاولة أسهل) ·
  اربح المعركة التي قبلها (a locked battle, read out) · فزت (read out) ·
  التالية: الصغار · كل البوابات مفتوحة! · علامات الراية (or رايات صغيرة) ·
  تم (read out beside an earned mark).
- **The banner marks**: احمِ أبراجك الثلاثة · اربح بثلاثة تيجان · اربح
  ببطاقات قليلة · اربح بعدد بطاقات لا يزيد على ٥ · اربح المعركة الأصعب.
- **Twists, read out beside their pictures**: ملك أضعف · تشكيلة خاصة · لغز
  · جنود إضافيون يزحفون · شرارات أسرع · أبراج مختلفة · البطاقات نفسها · قوة
  ملكهم.
- **In battle**: روبوت المغامرة (the opponent's name) · المعركة الأصعب! ·
  محاولة ألطف.
- **Results**: أول فوز! +٣٠ ذهب · المعركة التالية (Play again's words) ·
  حاول مجددًا · فُتحت المعركة التالية: الصغار · صارت هنا معركة أصعب أيضًا. ·
  هزمت سامي! · مظهر جديد لأبراجك! · ملابس الحماة: زيتوني · تجده في «أنا»،
  خزانة الأبراج. · أنهيت المغامرة كلها! · هل تريد محاولة ألطف؟ · وتفتح
  المعركة التالية أيضًا.
- **The new looks** (wardrobe): زيتوني (outfit; or أخضر زيتوني) · بنفسجي ·
  برونز (or برونزي) · فضة (or فضي) · يشم (jade; or اليشب) · طائرة ورقية
  (the kite banner, the badge's own word) · where earned: اهزم سامي في
  المغامرة.
- **What's new**: المغامرة · ثلاثون معركة وستة حراس في «الرحلة». (or
  ثلاثون معركة وستة حرّاس بوابات).

### How it was checked

Gates, in the worktree on `r9/adventure`:

- `npx tsc --noEmit`: clean. `npm audit`: 0 vulnerabilities.
- `npx vitest run`: 305 files, 4,393 tests, all pass, no "Unhandled"
  (`r9/puzzles`: 298 files, 4,304). The guards are inside that run: i18n
  lint, tiny text, words per line, old names (it caught «الطريق» and
  «التعاويذ»: now «رحلتك», «الدرب» and «الحيل»), ornaments (the twelve
  portraits, the banner marks and the Kite banner on both tower kinds and
  camera sides are checked for stars, crescents and writing), no emoji,
  numbers, links out, the online-switch source guard, the save-keys
  registry scan, the brand test. New tests: `src/content/adventureTrail.test.ts`,
  `adventureBalance1-3.test.ts`, `adventureGates.test.ts`,
  `src/meta/adventureProgress.test.ts`, `src/ui/screens/adventure.test.ts`,
  the Gatekeepers' looks in `src/meta/wardrobe.test.ts`, round 9's
  Adventure line in `src/ui/whatsNew.test.ts`.
- `git diff 81b23b6 -- src/game` and `-- server`: empty. SIM_VERSION 3,
  PROTOCOL_VERSION 3, nothing under `src/net`: replays and friend games
  with the live build are untouched (the golden fixture and the replay
  tapes pass in the run above).
- `npm run build:all`: passes; no `window.__cr` in the shipped bundle.
  dist 3,471,363 bytes in 30 files (`r9/puzzles`: 3,422,306); JavaScript
  2,154,110 (gzip -9 683,279), CSS 292,116 (57,295).
- Perf (`tools/perf-budget.mjs --matrix` on the hook build served by the
  production relay): all 4 runs within every gate. Classic 390x844@2 empty
  96 / 251,210, fight 176 / 634,454; Classic 1440x900 100 / 276,278, 180 /
  659,534; Golden 390x844@2 103 / 250,118, 197 / 660,334; Golden 1440x900
  111 / 268,322, 203 / 678,522; textures 70-71. Again with the Gatekeepers'
  looks worn (Jade trim, Kite banner, Olive outfit): all within every gate
  (fight at most 201 calls / 682,814 triangles / 73 textures).

Browser checks (hook build and shipped build, each on the production
relay; every screenshot looked at; no page error and no console error in
any run):

- Both editions at 390x844 with touch, 320x640 at the biggest text, a
  1024x768 tablet and 1440x900 with a mouse: the Trail tab's tile (full
  width, the portrait, "Next: …"), the Adventure screen opened at the next
  battle, parts 1 and 6, a Gatekeeper's stop; no sideways scroll and no
  text under 12 px anywhere. At 320 the won battles' two buttons wrap onto
  their own lines.
- A battle (Classic 390, Golden 1024): its start card in its own arena
  look, the computer "Adventure Bot"; a win (the enemy King set to fall
  through the hook) shows VICTORY, "First win! +30 gold", the banner marks
  card, "Next battle open: Little Ones"; Play again reads Next battle and
  starts Little Ones; `cr-clone-adventure` holds the win and its marks.
- A Gatekeeper (Golden 390 and 320 at the biggest text, Classic 1440): the
  start card with the portrait, name and line; the win shows the portrait,
  «هزمت سامي!» / "You beat Hazel!", the look (Crew outfit: Olive), +80 gold;
  OK goes back to the trail with part 2 open.
- Two misses (Classic 390): "Good try!", Try again, no gold or trophies
  lost; after the second the card asks "Want a gentler try?"; its button
  starts the gentler try ("A gentler try." on the start card).
- A puzzle battle (Golden 390, Classic 320 big): the attack puzzles' goal
  chip and the puzzle picture in the clock box, the puzzle's name as the
  opponent.
- What's new in both editions: the attack puzzles and the Adventure line
  with the edition's own first Gatekeeper.
- Shipped build, both editions at 390: no hooks; What's new shows both
  round 9 lines once; the trail's first battle starts from a real tap with
  its start card (the weaker King's ٢٠٠٠ in Arabic digits); the battle
  menu offers Leave (no Forfeit), and leaving goes back to the trail with
  nothing written and no trophies changed.

Owner pictures at DPR 2 are in the round's scratch folder `r9/adv-owner`
(`captions.txt` lists them).
