# Round 11: the rules update (S44), published in two steps (2026-12-07)

Round 11 is the one battle-rules update: everything that changes what
happens in a battle came in together, so families update once. Game rules
version 4 (`SIM_VERSION`, `src/game/version.ts`) and friend-game version 4
(`PROTOCOL_VERSION`, `src/net/protocol.ts`), set once for the whole update.

It went onto the working branch as two merges and a notes commit:

1. **Server first** (96acda9, "Server first: the friend-game server welcomes
   the next version"): `r11/relay-first` (f4a63de) merged onto e4b43cc, the
   published end of rounds 1 to 10. Only the friend-game server changes.
2. **The game** (930021b, "Merge: round 11, the rules update"):
   `r11/integrate` (e501985) merged onto step one. No conflicts; the result
   is exactly `r11/integrate`'s files.
3. This notes file.

The tracks' own notes keep the detail: `rules-core.md` (the versions, the
two-version server, setup options, round 10 leftovers, replays),
`new-cards.md` (three new cards, the Giant pass), `twists-and-head-start.md`
(lane shield, Big Finish, a chosen head start, theme bots), `team-play.md`
(Team up), `content-retune.md` (puzzles and the trail with forts and
guards) and `round11-integration.md` (how they were joined, the review's
findings and the fixes).

## What children will notice

Both editions unless named.

- **Three new cards.** The Lamp Keeper (her lamp beam slows a whole line of
  enemies; 4 Sparks), the Toymaker (winds up little clockwork beetles that
  march and nip; 4 Sparks) and the Kite Flyer (her kite swoops on flying
  enemies and hits them three times as hard; 3 Sparks). In the Golden Age
  they are science and craft roles: the astronomer «عالم الفلك» with a brass
  astrolabe, the engineer «المهندسة» (a woman in a full head cover) and the
  falconer «الصقّار». Each has a gentle "Try it" battle in Challenges. The
  computer opponents play them too.
- **Lane shield** («درع المسار»), in Rookie battles (trophy and party battles
  against the Warm-up or Friendly computer): each side has one. Tap Shield,
  then a lane: a row of plain round shields holds back troops in that lane
  for 10 seconds. A start card explains it; the computer keeps its own for a
  last stand, and a banner says when it raises it.
- **Big Finish** («الختام الكبير») in Party modes: triple Sparks in the last
  regular minute, with a banner, an "x3 Sparks" chip on the clock and x3 by
  the Sparks bar.
- **A chosen head start** («انطلاقة أقوى»): in Play a friend, whoever makes
  the game can give the friend who joins None, Small or Big (more Sparks to
  start with, filling faster); in Family turns, a switch per member. It is
  always shown: a start card on both screens, a "Head start" pill by the
  Sparks bar of the one who has it, a running-rabbit mark by their name on
  the other screen. Nobody can give one to themselves, and the game never
  gives one by itself.
- **Team up** («فريق واحد») in Play a friend: two friends on one side against
  the computer, at a level they choose together, with a short first-time
  guide. Each friend has their own cards and Sparks; the computer plays for
  two and the guide says so. If one friend has to go, the other plays on
  and the computer slows back down.
- **Theme computers**: the trail's Gatekeepers and Four Banners' computers
  lead with their theme cards (the sky computer sends its flyers first).
- **Puzzles and the trail**: ten attack puzzles; some start with forts and
  guards standing (The Fort, Break Through, The Final Blow, Just Three
  Cards). On the trail, Builders' Yard is now Break the Fort (two Cannons
  stand from the start) and Race to the King starts with the computer's
  Sparks empty. Every solved puzzle and won trail battle stays solved or won.
- **What's new**: one sheet for round 11 in both languages.
- **Watch again**: battles kept from before the update stay on the list,
  labelled "Older version" / «إصدار أقدم», with who won and the crowns, and
  no Watch button (they were played with the old rules, so they are never
  played back with the new ones). New battles play back exactly.
- **A friend on the other version** is told kindly who needs to update (see
  "What families must do").
- Golden Age: every woman's head cover now comes down to the brows and
  covers the nape, so no hair shows.

## What grown-ups will notice

- The head start is chosen by the grown-up who makes the game: "Want one
  yourself? Your friend makes the game." To give your child a head start,
  you make the game.
- Team up is a friend game: friends only, by room code, only while friend
  games are switched on in the Grown-ups corner, and only between two
  version 4 games. The Helper, Slower pace and read-aloud stay out of every
  friend battle, as before.
- Nothing new is bought, timed or counted: no new currency, no timers that
  pressure, nothing waits on stars or medals.
- Two new saved things, each a player's own progress and carried in save
  codes: `cr-clone-team-level` and `cr-clone-team-guide-seen`.
- A careful computer (Fair, Tough) now starts a slow giant at the back when
  it is short of Sparks; the Warm-up, Friendly and Steady computers play as
  before, so beginners' chances do not change.

## Publishing in two steps, and why

Every rule change splits friend games between the old game and the new
one: a version 3 tablet and a version 4 tablet would build different
battles from the same moves. So the friend-game server learned to keep the
two apart before any tablet gets the new game.

- **Step one, the server** (96acda9): the server welcomes both versions.
  Version 3 games meet version 3 games exactly as today (with version 3's
  own frozen card list); version 4 games meet version 4 games; when the two
  would meet, each child hears who needs to update. The game's own files in
  this step are byte for byte e4b43cc's (checked, see "How it was checked"),
  so publishing it changes nothing a child sees. It is pushed on its own
  first, and the game waits until the server is live.
- **Step two, the game** (930021b and this notes commit): the version 4
  game, published once the server from step one is answering.

Where the game and the server ship together from one push (the one-service
build, `npm run build:all`), step one is simply pushed first and given time
to go live; where the server is deployed on its own, deploy the server from
step one, then publish the game from step two (the deploy guide's "Always
deploy the relay first"). Step one's game files are the same as today's, so
shipping them again changes nothing for children.

## What families must do

- **Both players update to play each other.** Reload the game on every
  tablet that plays friend games (the game offers "New version — reload").
- When a friend's game is older, the newer child reads "Your friend's game
  is older. Ask them to tap Reload. Then ask them for a new code." (or, if
  they made the room, "… Then they can type your code again."); the older
  child sees the message their game already has, "New version — reload".
  Nobody is asked "Let them in?" across versions, and nothing counts as a
  wrong code.
- Everything a child has is kept: trophies, gold, cards, decks, solved
  puzzles, trail progress, Four Banners, Family turns members and kept
  battles. Kept battles from before the update show as "Older version".

## Choices made for the owner (easy to change)

- Old replays stay on the Watch again list with "Older version", who won and
  the crowns, and no Watch button: they are the child's own battles and that
  much is still true, but playing them with the new rules would show a
  different battle.
- The head start is offered only in Play a friend (the maker gives it to
  the friend) and Family turns. Not in trophy battles (trophies mean the
  same for everyone), the trail, Four Banners or puzzles (they have their own
  gentler tries), and never inside Team up. Sizes: Small 7 Sparks filling
  1.25x, Big 10 Sparks filling 1.5x.
- The lane shield: Rookie battles only, 10 seconds, once per side, stops
  troops and flyers but not spells. The computer raises its shield only as
  a last stand (about 1 Rookie battle in 4 at Warm-up, 1 in 3 at Friendly).
- Big Finish is a Party mode only, not a friend-game mode (a fifth mode chip
  does not fit a 320-pixel phone).
- The Giant keeps its numbers (3600 health, 240 damage); the change is how a
  careful computer plays slow giants. Lab win rates: Giant 42.4% to 47.9%,
  Royal Giant 39.4% to 46.2%, Stone Golem 46.0% to 53.3%; a beginner's wins
  against each computer level are unchanged.
- Golden Age roles: the astronomer and the falconer are men, the engineer is
  a woman in a full head cover. Classic: the Lamp Keeper and the Kite Flyer
  are young women, the Toymaker an old man. No children fight on the field.
- Where the new cards are found: the Lamp Keeper at the second arena, the
  Kite Flyer at the third, the Toymaker at the seventh.
- Team up: the room's maker picks the computer's level after "Choose it
  together"; the team uses the maker's tower troop and King's power; the
  computer plays for two (double Sparks, said plainly in the guide).
- No show-me clip for the new cards: the five clips are one per arena and
  all taken; each new card's "Try it" battle lets a child try it instead.

## For the family's Arabic reader

Every Arabic choice of this round in one list, as shipped. Each is best
effort; the alternatives are there if a word reads wrongly. The tracks'
notes give more alternatives (rules-core, new-cards, twists, team-play,
content-retune, round11-integration).

**Friends on different versions**

- «تلعب مع صديق؟» / «يحتاج كلاكما إلى أحدث إصدار.» (What's new: "Playing a
  friend? You both need the newest version."). كلاكما means the child and
  the friend. Alternatives: «هل تلعب مع صديق؟», «يلزمكما أحدث إصدار من
  اللعبة.».
- «لعبة صديقك أقدم. اطلب منه الضغط على «أعد التحميل». ثم اطلب منه رمزًا
  جديدًا.» (Play a friend, after typing an older game's code). A plain
  fact, no blame; «أعد التحميل» is the button the older game shows.
  Alternative: «اطلب منه أن يضغط «أعد التحميل».». On a phone the quoted
  name breaks across two lines (seen at 390 and 320 pixels).
- «لعبة صديقك أقدم. اطلب منه الضغط على «أعد التحميل». ثم يكتب رمزك مرة
  أخرى.» (the maker waiting with a code). Alternative: «ثم يستطيع كتابة
  رمزك من جديد.».
- Kept on purpose: the older game's own «إصدار جديد — أعد التحميل», and
  Watch again's «إصدار أقدم» / «لُعبت بقواعد أقدم، فلا يمكن عرضها.».

**The three new cards**

- «عالم الفلك» (the Lamp Keeper card; «الفلكي» could read as a horoscope
  reader). Alternative: «راصد السماء».
- «المهندسة» (the Toymaker card, a woman). Alternatives: «صانعة الآلات»,
  «المخترعة».
- «خنفساء آلية» (her beetle, treated as feminine). Alternative: «خنفساء
  نحاسية».
- «الصقّار» (the Kite Flyer card, the falconer; only the card's name now:
  Gatekeeper Rami is «راعي الصقور»). Alternatives: «البازدار», «صاحب
  الصقر»; for Rami «مربّي الصقور».
- Lines: «عالم الفلك يوجّه لمعة إسطرلابه النحاسي فتُبطئ كل عدوّ في
  طريقها!», «المهندسة تصنع خنفساء آلية كل بضع ثوانٍ، فتمشي وتقرص!»,
  «خنفساء آلية من ورشة المهندسة. تمشي وتقرص!», «الصقّار يطلق صقره على
  الطائرين أولًا، فيضربهم ضربة قوية!». تقرص (pinches) was chosen over تعضّ
  (bites) as gentler.
- Card info: «يُبطئ» (slows) and «ضرر ×٣ على الطائرين» (3x damage to flyers).
- "Try it" battles: «جرّب عالم الفلك!», «جرّب المهندسة!», «جرّب الصقّار!»,
  each starting «تشكيلتك فيها …».
- What's new: «ثلاث بطاقات جديدة» / «عالم الفلك والمهندسة والصقّار.».

**Lane shield and Big Finish**

- «درع المسار» (Lane shield). Alternatives: «ترس المسار», «حاجز المسار».
- «يوقف جنودهم في مسار واحد قليلًا.» (what it does). Alternative: «يمنع
  جنودهم من عبور مسار واحد لوقت قصير.» (longer).
- «لك درع وللروبوت درع. اضغط [درع] ثم مسارًا.» (the hint; the shield's
  picture and word sit in the brackets).
- «الدرع هنا» (each lane's target), «الدرع مرفوع!» (yours is up), «رفع الروبوت
  درع مساره!» (the computer's). Alternatives: «ضع الدرع هنا», «رُفع
  الدرع!», «الروبوت رفع درعه!».
- «الختام الكبير» (Big Finish). Alternative: «النهاية الكبرى»; «الدقيقة
  الذهبية» was avoided because "golden" is the edition's own name.
- «شرارات ثلاثية في الدقيقة الأخيرة!», «آخر دقيقة! شرارات ثلاثية!», and the
  clock's chip «الشرارات ×٣».

**Head start**

- «انطلاقة أقوى» with the sizes «بلا / صغيرة / كبيرة» (still open from the
  review: the one name is used on the lobby, the pill, the start card and
  Family turns). Alternatives: «دفعة البداية: بلا / صغيرة / كبيرة», or
  «دفعة لصديقك» in the lobby only.
- «انطلاقة أقوى لصديقك» (the lobby's label) and «سيراها كلاكما. تريدها
  لنفسك؟ ليُنشئ صديقك المباراة.» (its note). Alternative for the last
  sentence: «اطلب من صديقك أن يُنشئ المباراة.».
- «شرارات أكثر لك، وتمتلئ أسرع.» / «لصديقك شرارات أكثر، وتمتلئ أسرع.» (the
  start cards); «انطلاقة أقوى: شرارات أكثر في هذا الدور.» (Family turns).

**Team up**

- «فريق واحد» (Team up), «ضد بعضكما» (Each other), «العب ضد صديقك.»,
  «كيف تريدان اللعب؟» (the dual speaks to both friends). Alternatives:
  «معًا كفريق», «أحدكما ضد الآخر».
- «زميلك» (teammate; masculine, as «صديقك» is; a girl would be زميلتك).
  Alternative: «رفيقك».
- «الكمبيوتر يلعب عن اثنين» / «يحصل على شرارات مضاعفة لأنكما اثنان.» (the
  guide says plainly why the computer has more).
- «اضطر زميلك إلى المغادرة. واصل اللعب!» and «والكمبيوتر يبطئ أيضًا.»
  Alternatives for the last: «ويتمهّل الكمبيوتر أيضًا.», «والكمبيوتر أبطأ
  الآن.».
- «فزتما معًا!», «يُحتسب الفوز لكليكما.».
- What's new: «العبا معًا كفريق» / «اهزما الكمبيوتر معًا، في «العب مع
  صديق».»; on a phone the quoted name breaks across two lines.
- The full list of 39 Team up lines with alternatives is in `team-play.md`.

**Puzzles and the trail**

- «الحصن» / «منجنيقان وفارس يحرسون اليمين.» (The Fort). Alternative with
  the verb first: «يحرس اليمينَ منجنيقان وفارس.».
- «الضربة الأخيرة» / «برجهم على وشك السقوط. أسقِطه!» (The Final Blow).
- «اخترق الصفوف» / «المعسكر يحرس اليسار. تجاوزه!» (Break Through).
- «شراراتك ممتلئة! اربح بهذه البطاقات الثلاث فقط.» (Just Three Cards).
- «اقتحم الحصن» / «حصنهم قائم منذ البداية. اقتحمه!» (Break the Fort).
  Alternative: «اكسر الحصن».
- «يبدؤون بلا شرارات. سابِقهم!» (Race to the King; the kasra keeps it from
  reading as «سابقُهم», "their former").

**What's new tiles**

- «درع المسار أمام الروبوت اللطيف», «الختام الكبير في أنماط المرح», «امنح
  صديقك انطلاقة أقوى», «روبوت السماء يرسل طائراته أولًا», «ألغاز جديدة:
  اقتحم الحصن!».

**Round 10's names, now everywhere**

- The guided battle says «حامل البندقية» («شيء ضخم يتجه نحو برجك! ضع حامل
  البندقية هنا ليُسقطه.»), and Thunder Drop's line says «فارس الرعد».

## Numbers

- Versions: game rules 4 (`SIM_VERSION`), friend games 4
  (`PROTOCOL_VERSION`); the server answers versions 3 and 4 (`/healthz`
  shows `"versions":[3,4]`).
- Tests: e4b43cc 359 files and 5,241 tests; after step one 360 and 5,282;
  after step two 380 files and 5,554 tests, all passing.
- Shipped size against e4b43cc (`npm run build:all`, bytes, gzip -9 in
  brackets): the main script 1,369,474 to 1,425,426 (479,653 to 496,695);
  the stylesheet 312,769 to 321,807; Play a friend's lazily loaded piece
  54,517 to 65,846 (Team up and the head start live there); the card roster
  54,902 to 60,099; Family turns 9,728 to 10,278; Party modes 4,092 to
  4,273; the guided battle's overlay 28,879 to 28,179. Every file in
  `assets/` together: 2,843,011 to 2,924,553 (+81,542; gzip +23,353). 33
  files in `assets/` before and after, all in the offline list.
- The friend-game server's bundle: 70,479 bytes (e4b43cc), 74,766 (step
  one), 77,443 (step two). Steps one and two differ only in the version
  number its status page shows and in card definitions it carries but never
  uses (it checks decks against each version's own list).
- The speed check (26 runs each, both editions, every arena look): e4b43cc
  (measured on step one, whose game files are e4b43cc's) and round 11 both
  within every gate. Busiest empty board 101 draw calls and 279,660
  triangles in both (gates 220 and 300,000); busiest fight 191 calls in
  both, 683,784 triangles before and 682,780 after (gates 450 and 850,000);
  at most 72 textures in both (gate 110). Round 11's new second fight (the
  new cards with both lane walls up): at most 299 calls, 686,058 triangles,
  71 textures, under the same gates.
- Balance (from the tracks, bot against bot, 6,000 matches): Lamp Keeper
  55.0%, Toymaker 50.6%, Kite Flyer 46.3% (band 42 to 58%). The careful
  computer's slow-giant play: Giant 42.4% to 47.9%, Royal Giant 39.4% to
  46.2%, Stone Golem 46.0% to 53.3%; a beginner's wins per 200 against
  Warm-up, Friendly, Steady, Fair and Tough unchanged (193, 119, 74, 24, 0).

## How it was checked

All servers ran on this run's own ports (5951 to 5954 and 5961 to 5964)
and were stopped by their process numbers. Every screenshot was looked at.

**Step one (96acda9), the server first**

- `npx tsc --noEmit` clean; `npx vitest run` 360 files, 5,282 tests, all
  passing, exit 0, no "Unhandled"; `npm run build:all` passes; `npm audit`
  0 vulnerabilities.
- The game files are e4b43cc's: built normally, all 48 files match once the
  build stamp is set aside, except that the stamp itself changes how the
  minifier names things in the main script (same code, different short
  names). Built a second time from both trees with the same build stamp,
  all 48 files of e4b43cc and of step one are byte for byte identical. Only
  the server bundle differs (70,479 to 74,766 bytes).
- The speed check on step one's own pages (a test build served by its
  server): 26 runs within every gate.
- Version 3 pages of this build played each other through its server
  exactly as today: a test build (Classic maker, Golden Age friend) with 9
  of 9 sync checks agreeing and the field going from 6 to 8 things on both
  screens; and the shipped build by touch (Golden Age phone maker, Classic
  320x640 friend with the biggest text): both played cards, both clocks
  together, no errors.

**Step two (930021b), the game**

- `npm ci`, then `npx tsc --noEmit` clean; `npx vitest run` 380 files,
  5,554 tests, all passing, exit 0, no "Unhandled" (the guards run inside
  it: old names, i18n, tiny text, words per line, ornaments, links out, the
  online switch's source guard, the save-key registry scan, the brand test,
  the sim's purity tests, the golden battle, the tapes and the clips);
  `npm run build:all` passes; `npm audit` 0 vulnerabilities; `SIM_VERSION`
  4 and `PROTOCOL_VERSION` 4; no `window.__cr` in `dist/assets`.
- The speed check against e4b43cc, built the same way: see "Numbers".

**Production smoke, the shipped build** (`npm run build:all`, served by its
own server), real touches, both editions at 390x844, 320x640 with the
biggest text and 1024x768 unless named; no page errors, no console errors,
no text under 12 pixels and no sideways scrolling in any run:

- A new player (6 runs): the edition gate, the guided battle's first
  lesson, Skip, Home; no What's new for a new player.
- What's new for a returning player (6 runs): the whole round 11 sheet; at
  320x640 with the biggest text in Arabic it scrolls with Got it in view.
- The three new cards in a Rookie trophy battle (6 runs): all three played
  in every run; the lane shield's start card; Shield, then a lane: the wall
  rises with "Shield up!" / «الدرع مرفوع!»; the computer's shield mark by
  its name.
- Big Finish (6 runs): Party modes, its row, its start card.
- The Fort, a new puzzle (6 runs): its row and line, the two Cannons and
  the Knight standing at the start, a card played.
- Break the Fort on the trail (6 runs): both Cannons standing at the start.
- Family turns with a head start (6 runs): the switch, the hand-off line,
  the start card, the pill, 7 Sparks at the start.
- Four Banners (2 runs): Start, then Battle! against Wall Bot.
- Team up with two pages (3 pairings: Classic phone with Golden Age
  320x640, the other way round, Classic tablet with Golden Age phone): the
  guide, the level, the head start choice hidden, the friend's found card,
  both played by touch; no head start, no lane shield, no Helper.
- Friend games between two pages of this build (3 runs): no head start
  (Classic tablet with Golden Age phone); Small (Classic phone maker,
  Golden Age 320x640 friend: 7 Sparks); Big (Golden Age phone maker, Classic
  tablet friend: 10 Sparks). The start card on both screens in each one's
  language, the pill on the friend's, the rabbit on the maker's, both clocks
  together, nothing read aloud during the battle.
- A page of this build and an e4b43cc page, kept apart kindly, both ways
  (12 runs: both editions at the three sizes): the newer child reads its
  new line, the older child reads "New version — reload" with Reload,
  nobody is asked "Let them in?", and a room made on the newer game keeps
  its code. (The e4b43cc pages were served by a test-only front door that
  sends their game connection to this build's server.)
- Two e4b43cc pages through this build's server (a test build of e4b43cc):
  11 of 11 sync checks, so families who have not updated yet still play each
  other after step two goes live.
- A returning player on real e4b43cc saves: e4b43cc's shipped build, a new
  player, a whole trophy battle by touch to its end (Classic phone, Golden
  Age 320x640), its storage opened on round 11, and the same two saves at
  the other sizes (6 runs). No key lost or added; only
  `cr-clone-news-seen` and `cr-clone-last-played` changed (and the test's
  own text size); trophies, gold and the kept battle unchanged; Watch
  again shows it as "Older version" / «إصدار أقدم» with who won and the
  crowns and no Watch button.
- Watch again (Classic phone, Golden Age tablet): a whole Rookie battle by
  touch with the lane shield used, then Watch again and 4x: the replay ended
  on the same result card.
- Offline after the first load (Classic phone and tablet, Golden Age
  320x640 and tablet): with the network cut, the game reloads to Home,
  Challenges opens and a battle starts.

**On a test build** (test hooks for reading, touches for playing):

- Two round 11 pages in a friend game: 11 of 11 sync checks.
- A Big head start (Golden Age 320x640 maker, Classic tablet friend): both
  screens show it, 8 of 8 sync checks.
- Team up, a whole battle (Classic tablet maker, Golden Age phone friend):
  won 3-0 with the same checksum on both tablets, 90 of 90 sync checks,
  "You won together!" / «فزتما معًا!», Play again, a dropped link resumed,
  and after the friend left, "Keep going! The computer slows down too."
  and the maker played on.
- Watch again (Classic phone): a whole Rookie battle, then its replay to
  the end: matched, the same result and time.
- Big Finish's last minute (Classic phone, Golden Age 320x640): "Last
  minute! Triple Sparks!" / «آخر دقيقة! شرارات ثلاثية!», the chip and x3.

**Pictures for the owner** (twice the pixels, 41 with `captions.txt`) are
in the round's scratch folder `r11/owner-shots`: before and after for Party
modes and Play a friend, and one picture per thing children or grown-ups
will notice, in both editions.

## Still open

- Nothing was tried on a real family tablet or with a child; every check ran
  in headless Chromium.
- The new cards' pictures barely show a lamp, clockwork or a falcon (an art
  pass for later); the cards are told apart by name and line meanwhile.
- The Giant is still near the bottom in bot-against-bot battles when played
  by the sleepier computers; a deeper change belongs to a later round.
- On the smallest phone (320x640) with the biggest text, What's new scrolls
  (its Got it stays in view), and the waiting maker's "older game" line sits
  below the code and its picture, so a child scrolls to read it.
- Some merge commits on the track branches kept git's default message
  without the round's trailer lines (9031da9, 05af78a, 657f629, 92eb31b,
  5f58254); commits are never rewritten, so they stay.
