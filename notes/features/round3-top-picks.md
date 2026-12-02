# Round 3: the top picks (2026-12-02)

`r3/integrate` (a2e7ff7) merged into the working branch (base bd8a194) as
3ff9505, "Merge: round 3, the top picks". One more commit, 052f1d5,
updates the game server's `ws` library to 8.23.0.

Five tracks built the round: friend-game nicknames, battle touch, battle
reading, Golden Age words and screens. They were merged and fixed together
on `r3/integrate` after two reviews (a child's eye and an engineer's). The
track notes have the detail: `battle-touch.md`, `battle-read.md`,
`golden-words.md`, `screens-round3.md`, the round 3 section of
`friends-only-and-name.md`, and `round3-fixes.md` for the review fixes.

Ideas are named by their id (S01 and so on) and by what players see.

## What changed

### In battle (both editions)

- **Hold, then drag** (S13). Holding a card opens its info bubble. Moving
  the finger now closes the bubble and picks the card up, so letting go on
  the field places it. A still hold places nothing.
- **A kinder computer opponent** (S14). A new player starts at the
  gentlest level and stays there until the first trophy win. After two
  losses in a row the result screen asks "Want a friendlier opponent next
  time?" with Yes and Keep it, two buttons of the same size. The game never
  steps down by itself. The levels are named by feel: Warm-up, Friendly,
  Steady, Fair, Tough. The setup group is "Computer opponent".
- **What a card still needs** (S15). A card you can't afford shows a spark
  and the number still missing. In a player's first 10 battles, after 3 s
  at a full bar, "Sparks full! Play a card!" shows and the cheapest card
  pulses gently, at most twice a battle. Settings > Feel has a switch for
  it. The full-bar drip plays at most once every 10 s.
- **Soft "not yet" sounds** (S56). Three short, low sounds replace the
  buzzer: not enough Sparks, a spot where a card can't go, and the King
  not ready yet.
- **"Good try!" after a loss** (S60). A warm ribbon replaces DEFEAT, with
  one line about what went well (crowns taken, damage done, the card that
  fought hardest). Crusher Bot is now Teddy Bot and Siege Bot is Builder
  Bot. The draft and daily opponents now have Arabic names too.
- **Phase calls a child can't miss** (S11). "Last minute! Double Sparks!"
  and "OVERTIME!" stay up for 3.4 s with a picture, also with reduced
  motion. A small chip under the clock stays ("x2 Sparks", then "x3
  Sparks" and "Next tower wins!"). The overtime banner says only what the
  game does. The board's edge glows warm for 1 s, inside the flash limit.
- **Phase sounds** (S58). The last minute and overtime each have their own
  sound in each edition's instruments, with no sirens. A gentle harp or
  qanun layer plays in the last 10 seconds, with no ticking.
- **Brighter night** (S01). When the sky turns to night (the last minute
  and overtime) the floor and troops keep at least 75% of their day
  brightness, where they used to drop to about 40%. Your own team's
  ground circle has a light rim, and the team blue is tuned on blue and
  violet floors.
- **Tower health numbers** (S17). Both Kings and your own side towers show
  a bold number on a dark plate, in each edition's digits. The far side
  towers get a thicker bar in 5 steps. At most 4 damage numbers show at
  once, and they step aside from the bars.

### Menus and screens (both editions)

- **Names under cards, card info in pictures** (S18). Every card tile has
  its name under it, fitted to its real width. Card info shows health,
  damage, speed and range as pictures with a 5-step bar, plus the exact
  number. "Good vs" and "Watch out" are small cards you can tap. The deck
  shows its pace (a rabbit, boot or turtle) next to the average cost.
- **A calm first Home** (S19). Sandbox opens when the tutorial ends and
  Challenges after the first trophy win, each with one short picture
  moment. The New cards sheet waits for 5 trophy battles. One "More on the
  road" strip names only the next unlock; the padlocked rows are gone.
  Triple, Mega and Crazy Sparks are open from the start, as in Play a
  friend. Only one message shows per visit.
- **Bigger text** (S23). One text scale with a 12 px floor, Arabic one
  step larger, better contrast on small labels, and a big Next button in
  the tutorial. "Tap anywhere" no longer blinks.
- **Fewer words** (S25). Coach tips, tutorial steps, challenge lines, the
  New cards sheet and the Play a friend lines keep to 8 words a sentence.
  A challenge's goal is a picture badge (three shields and the time).
- **No clock on the Daily battle tile** (S34, that part only). It reads
  "Today's battle: +100 gold", then "Done today. A new one tomorrow!".

### Golden Age

- **No crescents on towers that get smashed** (S49). Brass ball tops on
  every tower dome, plain side-tower banners, and on the first screen a
  ten-fold rosette and a palace gate. The tagline is "Faris riders, camels
  and domed towers" (فرسان وجِمال وأبراج القباب). Domes, tiles and arches
  stay. The towers use fewer triangles than before.
- **Arabic first** (S47). On an Arabic tablet, or with the Golden Age card
  picked, the first screen puts Arabic first and larger. Continue reads
  "متابعة · Continue".
- **Deck and collection words** (S45). The 8 battle cards are تشكيلة; all
  cards are كل بطاقاتي.
- **Wording pass** (S48). Counted words agree with their number (١٠ جواهر،
  باقٍ ٣١ يومًا), gold is ذهب, tiles say مستوى ١, thousands have a
  separator, and vowel marks where a word could be read two ways.
- **Numbers that read as numbers** (S67). A thin ring outline on Golden
  Age numbers in menus and the battle bar; the trophy number sits on its
  own dark pill.
- **Room codes** (S46, first step). Codes can be typed with Arabic digits
  (LION٤٩٨ joins LION498). New codes leave out eight words that read badly
  (MULE, GOAT, OWL and others); old codes still join.

### Play a friend (S52)

- In friend games each player shows as a crest and a nickname from a list,
  for example "Brave Lion 12" / "أسد شجاع ١٢". Only a small nickname number
  travels, and each tablet shows it in its own language. The typed Profile
  name stays on the tablet. A dice button picks a new nickname.
- Typing a code no longer starts the match. The friend who made the game
  sees "Someone joined: <nickname>. Let them in?" with "Only let in a
  friend you know." and two buttons of the same size, "Let them in" and
  "Not now". There is no countdown. "Not now" sends a kind line and the
  same code keeps working.
- The game server refuses a loadout with any other field, a name included,
  and never stores or logs one. The elapsed-time counter on the Play a
  friend screen is gone.

## What stayed the same

- **Battle rules.** `git diff bd8a194 -- src/game` is empty. SIM_VERSION is
  3, so replays play back the same.
- **Saves.** No card id, storage key, cache name or data-edition value
  changed, and the save-code format is the same. One new key,
  `cr-clone-first-steps` (progress, travels in save codes), is seeded from
  an old save's wins and losses, so older players count as veterans at
  once. The nickname number and the Sparks hint switch are fields in the
  existing `cr-clone-settings` (device only, never in save codes).
- **Old save codes load.** A code made on the bd8a194 build loads on this
  one in both editions, with trophies, gold, gems and losses unchanged.

## Protocol

PROTOCOL_VERSION stays 3: `src/game/golden.test.ts` pins it and
`src/game` must not change. Old pages are turned away by what they send
instead: a page from before this change sends a loadout with a typed name,
and the server answers it "update-required" (New version, Reload). A new
page meeting a server that is still updating gets "The game server may be
updating. Try again in a few minutes." So the server must go out with the
game (Render builds both from one push); for the Pages copy, deploy the
server first, as before. `docs/deploy-multiplayer.md` (i) has the details.

## Still open

- Troop outlines on weaker tablets (S01): needs timing on one real
  low-end tablet.
- Arabic room-code words with pictures (S46, next step): needs the native
  reader's animal list.
- Other clocks: chest timers and the free chest (S31), Crown Pass days and
  daily quests (S34).
- The far King's number sits beside its bar, not above it, on 360 px
  phones, tablets, landscape and at the largest text size, so the board
  keeps its size.
- The Arabic children's guide PDFs need a rebuild from their updated `.md`.
- The soft sounds were measured, not heard on a real phone speaker.
- `npm run arabic-marks` and `npm run tile-names` are run by hand.

## How it was checked

- `npx tsc --noEmit`: clean. `npx vitest run`: 210 files, 3,127 tests, all
  passing (before this round about 180 files, 2,741 tests).
  `npm run build:all`: OK. `npm audit`: 0 issues after the `ws` update.
- `git diff bd8a194 -- src/game`: empty. SIM_VERSION 3, PROTOCOL_VERSION 3.
- Production build (`NODE_ENV=production node dist-server/relay.mjs`),
  Playwright Chromium, 390x844 touch phone, a fresh profile per edition:
  - Brand-new player: first screen, the whole tutorial played (not
    skipped), Home, then a bot battle into the last minute (banner and
    chip), a loss ("Good try!" with its line and the coach tip), the Cards
    tab (names under all 8 tiles, pace), card info and Edit deck.
  - Overtime on the same relay serving a build of the same source with
    the test hook kept: banner, chip and tie line in both editions.
  - Two-page friend game: "Let them in?" with equal buttons and no clock,
    Let them in, both battles start with the nickname in the scoreboard;
    then "Not now" and the same code still shown. No WebSocket frame
    carried a typed name or a `name` field.
  - An old save code from the bd8a194 build loads in both editions.
  - No page errors and no console errors anywhere.
- Before/after pictures for the owner (DPR 2) were made from the bd8a194
  build and this one with the same steps, side by side: hold then drag,
  the loss screen, the last minute and overtime, night on a violet board,
  tower health, card names, card info, the Golden Age deck words, the
  Golden Age towers and first screen, a new player's first Home, and the
  friend game's "Let them in?".

## For the family's Arabic reader

Every Arabic line below is best effort. English meaning in brackets.

Play a friend
- Nickname adjectives: شجاع (Brave), سعيد (Happy), سريع (Swift), ذكيّ
  (Clever), لطيف (Kind), هادئ (Calm), محظوظ (Lucky), قويّ (Strong), مرح
  (Jolly), نشيط (Lively), نبيل (Noble), لامع (Shiny), حكيم (Wise), بشوش
  (Cheerful), ودود (Friendly), ذهبيّ (Golden). All masculine to agree with
  every animal.
- Nickname animals: أسد، نمر، فهد، صقر، نسر، جمل، حصان، غزال، فيل، دلفين،
  حوت، بطريق، سنجاب، قنفذ، أخطبوط، كنغر. Left out on purpose: animals used as
  insults or bad omens.
- Word order: animal, adjective, number (أسد شجاع ١٢ = Brave Lion 12).
- يراك أصدقاؤك باسم … (Friends see you as …); لقب جديد (New nickname).
- انضمّ أحدهم: …. هل تسمح له بالدخول؟ (Someone joined: …. Let them in?);
  أدخِل فقط صديقًا تعرفه. (Only let in a friend you know.)
- أدخِله (Let them in); ليس الآن (Not now); جارٍ إدخاله… (Letting them in…)
- حسنًا، ليس الآن. رمزك ما زال يعمل لصديقك. (OK, not now. Your code still
  works for your friend.)
- غادر. بانتظار انضمام صديقك… (They left. Waiting for your friend to
  join…); بانتظار أن يُدخلك صديقك… (Waiting for your friend to let you in…)
- قال اللاعب الآخر: ليس الآن. تأكّد من الرمز مع صديقك. (The other player
  said not now. Check the code with your friend.)
- أُغلقت تلك المباراة. اطلب من صديقك أن ينشئ واحدة جديدة. (That game was
  closed. Ask your friend to make a new one.)
- رموز خاطئة كثيرة. انتظر قليلًا، ثم تأكّد من الرمز مع صديقك. (Too many
  wrong codes. Wait a little. Then check the code with your friend.)
- ربما يجري تحديث خادم اللعبة. حاول مجددًا بعد بضع دقائق. (The game
  server may be updating. Try again in a few minutes.)
- The masculine له، أدخِله، غادر is used as the general form.

Computer opponent
- Levels: إحماء (Warm-up), ودود (Friendly), متمهّل (Steady, "unhurried"),
  متكافئ (Fair, "evenly matched"), قوي (Tough). The game has five levels
  and the owner named four, so Steady is a guess.
- خصم الكمبيوتر (Computer opponent; the formal word is الحاسوب).
- هل تريد خصمًا ألطف في المرة القادمة؟ (Want a friendlier opponent next
  time?); نعم (Yes); أبقِه كما هو (Keep it).
- حسنًا! خصم ألطف في المرة القادمة. / حسنًا! الخصم نفسه في المرة القادمة.
  (OK! A friendlier / the same opponent next time.)
- روبوت دبدوب (Teddy Bot), روبوت البنّاء (Builder Bot), روبوت الانتقاء
  (Draft Bot), روبوت المعركة اليومية (Daily Bot).

Battle
- الشرارات ممتلئة! العب بطاقة! (Sparks full! Play a card!); العب بطاقة!
  (Play a card!, at the end of the hand); تلميح امتلاء الشرارات (Sparks
  full hint, the Settings switch).
- محاولة جميلة! (Good try!)
- أخذت تاجًا واحدًا! / أخذت تاجين! / أخذت ٣ تيجان! (You took 1 / 2 / 3
  crowns!)
- ألحقتَ بأبراجهم ضررًا قدره ١٬٥٢٠! (You hit their towers for 1,520
  damage!)
- بطاقة X قاتلت بشجاعة! (Your X card fought bravely!); صمد برج ملكك! (Your
  King tower stood strong!); كل معركة تجعلك أقوى! (Every battle makes you
  stronger!); صمدت مدة ١:٢٠! (You held on for 1:20!)
- Chip: الشرارات ×٢ (x2 Sparks), الشرارات ×٣ (x3 Sparks), آخر دقيقة (Last
  minute), وقت إضافي (Overtime), أسقط برجًا لتفوز! (Next tower wins!,
  literally "knock down a tower to win").
- Overtime banner: من يُسقط برجًا يفوز! (Next tower to fall wins!); الجنود
  والمباني تضرب الأبراج ×٣ (Troops and buildings hit towers 3x); الحيل
  تضرب كما كانت (Spells hit the same as before).

Golden Age words
- تشكيلة for the 8 battle cards: تشكيلتك، تشكيلة المعركة، تشكيلة ١/٢/٣،
  تعديل التشكيلة، حفظ التشكيلة، شارك التشكيلة، رمز التشكيلة، إضافة … إلى
  تشكيلتك؟، تشكيلتك ممتلئة: اضغط بطاقة لتبدّلها.
- كل بطاقاتي for all cards (the Collection button and screen); كل بطاقاتك
  inside sentences. Studio delete: سيُزال من كل بطاقاتك ومن تشكيلتك.
- Pace label: متوسط الكلفة ٣٫٨ شرارة: تشكيلة سريعة / متوسطة / بطيئة.
- Counted nouns: جوهرة واحدة، جوهرتان، ٣ جواهر، ١١ جوهرةً، ١٠٠ جوهرة; the
  same pattern for days (يوم), trophies (كأس) and shards (شظية).
- تخطَّ المؤقت مقابل ١٠ جواهر؟ (Skip the timer for 10 gems?); باقٍ ٣١
  يومًا، ينتهي غدًا (31 days left, ends tomorrow).
- Gold is ذهب everywhere (was ذهبة). Card tiles: مستوى ١ (was م ١).
  اجمع ١٬٠٠٠ كأس (Reach 1,000 trophies).
- Vowel marks: حارس الحَجَر (Stone Guardian), الشِّهاب (Comet), الحِيَل
  (spells).
- Card info: مربع واحد، مربعان، ٣ مربعات، ٢٫٥ مربع (tiles); كل ١٫١ ثانية
  (every 1.1 seconds); ٢٥٢، كل ١٫١ ثانية; {n} في المستوى التالي (at the next
  level); المساحة (Area); {stat}: {n} من ٥ ({stat}: {n} of 5); {name}:
  افتح البطاقة ({name}: open card); جرّب {name} في معركتها (Try the {name}
  in its own battle).
- First screen: فرسان وجِمال وأبراج القباب (Faris riders, camels and domed
  towers); متابعة · Continue.

Screens
- جديد: ساحة التجربة! (New: Sandbox!); جرّب أي بطاقة، بلا فوز ولا خسارة.
  (Try any card, with no winning or losing.)
- جديد: التحديات! (New: Challenges!); معارك صغيرة وذهب عند أول فوز. (Small
  battles with gold for your first win.); أرني (Show me); لاحقًا (Later).
- المزيد في رحلتك (More on the road); أنهِ معركتك الأولى (Finish your first
  battle); انتصر في معركة كؤوس (Win a trophy battle); ابلغ {arena} ·
  {trophies} (Reach {arena} · {trophies}).
- تُفتح عند {n} كأس. (Unlocks at {n} trophies.); قد تظهر في الصناديق الآن.
  (It can drop from chests now.); {name}، لم تُعثر عليها بعد. ({name}, not
  found yet; please check the passive form.)
- جرّب كل بطاقة جديدة في معركتها! (Try each new card in its own battle!)
- جرّب كل بطاقة جديدة في معركتها! (Try each new card in its own battle!);
  يحفر إلى أي مكان، حتى قرب الأبراج! (Digs to any spot, even by towers!);
  صخرة ضخمة تسقط بعد لحظة. (A big rock that lands a moment later.)
- Events: معركة اليوم: +١٠٠ ذهب (Today's battle: +100 gold); أُنجزت اليوم.
  الجديدة غدًا! (Done today. A new one tomorrow!)

Tutorial (shorter lines)
- اسحب الفارس إلى المربع المضيء! (Drag the Knight onto the glowing tile!)
- شيء ضخم قادم! ضع الإنكشاري هنا. (Something big is coming! Drop the
  Musketeer here.)
- هذه شراراتك. كل بطاقة تكلّف بعضها. (These are your sparks. Every card
  costs some.)
- ألقِ قذيفة نفط على الأعداء المتجمّعين! (Throw your Fireball on the bunch
  of enemies!)
- أرسل فيل الحرب عبر الجسر لتهاجم! (Send the Giant over the bridge to
  attack!)
- استيقظ ملكهم! اضغط قوة ملكك الآن. (Their King woke up! Tap your King
  power now.); استيقظ ملكهم! أسقط برج الملك لتفوز. (… Knock down his tower
  to win.)
- أنهِ المعركة: أسقط برج الملك لتفوز! (Now bring down the King tower to
  win!)
- فارسك يتقدّم. راقب الجسر الآخر! (Your Knight marches on. Watch the other
  bridge!); برجك والإنكشاري يتعاونان على فيل الحرب. استعد… (Your tower and
  Musketeer fight the Giant. Get ready…); فيل الحرب يتجه نحو برجهم. ادعمه
  بمزيد من الجنود! (Your Giant heads for their tower. Send more troops!)
- (انتظر حتى تكفي الشرارات.) (Wait for the sparks.)
- انتصار! تعرف الآن وضع الجنود والدفاع والحِيَل والفوز. صندوقك الأول
  بانتظارك في الرئيسية. (Victory! You can deploy, defend, cast spells and
  win. Your first chest is waiting at Home.) وضع الجنود replaces النشر.
- اقتربت كثيرًا! لنحاول مرة أخرى. (So close! Let's try that once more.);
  يمكنك إعادته في أي وقت من الإعدادات. (You can replay it any time from
  Settings.); التالي (Next).
- اسحب بطاقة {name} المضيئة إلى البقعة المضيئة! (Drag the glowing {name}
  card onto the spot!); ليست بطاقة هذه المرة. اضغط قوة ملكك المضيئة! (Not
  a card this time. Tap your glowing King power!)

Challenges (one line each, the goal is a picture badge)
- فارس ثم فيل حرب. (A Knight, then a Giant.)
- مشاة وسرب صقور وخفافيش! استعمل وابل السهام. (Skeletons, Imps and Bats!
  Use Arrows and Zap; the Arabic names only Arrows.)
- فيل حرب والرماة خلفه. (A Giant with Archers behind him.)
- ثلاثة فيلة حرب والرماة خلفها في المسارين. (Three Giants with shooters,
  in both lanes.)
- طائرات نارية وفراخ الرخ وصقور الحرب في السماء. (Balloons, dragons and
  Gargoyles fill the sky.)
- موجات من الصغار، ومعها راكبو الجمال. (Waves of little ones, and Boar
  Riders too.)
- راكبو الجمال يندفعون في مسار جديد كل مرة. (Boar Riders charge a new lane
  each time.)
- ثلاث طائرات نارية مع طاقم طائر. (Three Balloons with a crew of flyers.)
- أمير المماليك يهبط، ثم يهبط آخر! (A Thunder Knight lands, then another
  one!)
- رمّاح وراكب جمل ومبارز يندفعون على الجسرين. (Prince, Boar Rider and
  Little Steel Guard rush!)
- خمس قارعات طبول يستنفرن المشاة. (Five Witches and all their Skeletons.)
- أربعة حشود من المشاة، ومعها الخفافيش. (Four Bone Swarms, then Bats too.)
- يتحطّم إلى حصاتين! / احفر به بجانب برج الخصم! / أسقطه حيث تتجمّع
  الجنود! (the three new-card trials)
- احمِ أبراجك حتى ينتهي الوقت. (Keep your towers standing until the clock
  ends.); حافظ على أبراجك الثلاثة صامدة لمدة ٠:٤٠ (the goal badge's spoken
  label).
- Coach tip: دافع أولًا، ثم هاجم بمن نجا من جنودك! (Defend first, then
  attack with what survives!)

Questions for the reader
- Keep the top arena's name مدينة الأهلّة ("City of Crescents")?
- Keep the King's banner eight-point star (two overlapping squares)?
- The Golden Age war elephant's howdah and the fire kite still carry a
  small crescent. They are troops, not towers. Replace them too?
- FOX (ثعلب) is still a room-code word, though the nickname list left the
  fox out. Keep it?
- For the next room-code step, Arabic twins for the new words: جمل، حصان،
  نمر، حوت، حمامة، باندا، نحلة، قطة.
