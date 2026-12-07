# Round 11 integration: the one battle-rules update (S44)

Branch `r11/integrate`, from `r11/rules-core` (b9ae4b0, itself on e4b43cc,
rounds 1 to 10). Each track's own notes stay the record of what it built:
`rules-core.md` (versions 4, the two-version server, setup options, round
10 leftovers, replays), `new-cards.md` (three new cards, the Giant pass),
`twists-and-head-start.md` (lane shield, Big Finish, chosen head start,
theme bots), `team-play.md` (Team up) and `content-retune.md` (puzzles and
the trail with forts and guards).

Status: done. Merged, seams joined with tests, every gate green, the
speed check within every gate, the production smoke and the browser checks
done in both editions (see "How it was checked"). "Still open" lists what
is left for the owner.

SIM_VERSION 4 and PROTOCOL_VERSION 4, set once (rules-core) and unchanged
by every later merge.

## What children will notice (both editions unless named)

- Three new cards: the Lamp Keeper, the Toymaker (with wind-up beetles)
  and the Kite Flyer; in the Golden Age the astronomer «الفلكي», the
  engineer «المهندسة» (in a full head cover) and the falconer «الصقّار».
- Rookie battles (trophy and party battles against the Warm-up or Friendly
  computer): one lane shield for each side.
- Party modes: Big Finish, triple Sparks in the last regular minute.
- Play a friend: whoever makes the game can give the friend who joins a
  head start (None, Small, Big), shown on both screens. Family turns: a
  head start switch per member.
- Play a friend: Team up, two friends on one side against the computer at
  a level they choose together, with a short first-time guide.
- Trail and Four Banners computers lead with their theme cards.
- Ten attack puzzles, some starting with forts and guards; the trail's
  Break the Fort and Race to the King start differently.
- One What's new sheet for round 11.
- A friend on an older game is told kindly who needs to update.
- Watch again: battles from before the update stay on the list, labelled
  "Older version", with who won and the crowns, and are never played back.

## The merges, in order

The relay branch first (task: "r11/relay-first is brought in step with the
final server code and list"):

0. On `r11/relay-first` (df430fb, which already had the three new card
   ids): merged `r11/twists-relay` (no conflicts, 29c21f7), then
   `r11/team-relay` (7d3a33b). The second conflicted in
   `src/net/gameVersions.ts`, `protocol.ts` and `validate.ts`: both tracks
   add a mode field (`guestHeadStart`, `teamFoe`) and a list per version
   (`headStarts`, `teamFoes`). Both kept, plus the rule team-play's notes
   asked for: a team game that also asks for a head start is a bad
   message (the two friends are on one side). A new test in
   `gameVersions.test.ts` checks it. Its 48 page files are still
   byte-for-byte e4b43cc's (only the relay bundle differs).

Then on `r11/integrate`, each with `git merge --no-ff`:

1. `r11/new-cards` (d93b083): no conflicts.
2. `r11/twists-and-head-start` (e23935b): conflicts in
   `src/content/bannerFoes.ts` (new-cards swapped one card in four
   computer decks; twists added `leadWith` to every computer) and
   `src/ui/whatsNew.ts` (both add round 11 lines). Kept the new-cards
   decks with the twists theme lists, except Two Banners' Wall Bot leads
   with its Cannon only, as the content track measured (with the Bone Camp
   leading too, a beginner with the new cards beat it 19 times in 20; the
   walkover rule allows 18). Four Banners' fairness tests pass.
3. `r11/team-play` (e77067a): conflicts in `gameVersions.ts`,
   `protocol.ts`, `validate.ts` (taken exactly as `r11/relay-first` now
   has them, plus the page's own check: the page also refuses a start that
   carries both), `session.ts` (both imports), `lobby.ts`,
   `online.css` and `whatsNew.ts`. In the lobby the head start's choice
   sits with the modes, which Team up hides, and Create a team game sends
   no head start.
4. `r11/content-retune` (8511f24): conflicts in `src/content/adventure.ts`
   (Break the Fort: the content track's twist, name, line, level 1.7 and
   fort, with the twists track's `leadWith: ["cannon", "tombstone"]`) and
   What's new and its test (every track's tiles kept, the fort tile last;
   both tests kept).
5. `r11/relay-first` (7d3a33b) merged back: no file changed, so the server
   files here are exactly the published-first branch's.

## Seams joined (each with tests)

- **Team up never shows a head start.** The computer in a team game fills
  its Sparks twice as fast (it plays for two; the team guide says so). The
  head start's marks read any faster side as a head start, so a team game
  would have shown "Head start: your friend has more Sparks" for the
  computer. Now a team battle never counts as a head start
  (`src/ui/twistHud.ts hasHeadStart`). Test:
  `src/match/round11Seams.test.ts`.
- **A team game never carries a head start**: the server (as above), the
  page's own check of a start, and the lobby. Tests:
  `src/net/gameVersions.test.ts`, `src/match/round11Seams.test.ts`.
- **The new cards where children play them**, each kept for Watch again
  and played back exactly: a Rookie Big Finish battle with both lane
  shields, Break the Fort, every Four Banners theme bot, a Family turn with
  a head start, and Team up (both friends' new cards from their own hands,
  the same step for step; a friend's Toymaker winds beetles for the team).
  Test: `src/match/round11Seams.test.ts`.
- **Saved things**: only Team up's two keys are new, each player's own
  progress, carried by save codes. Test: `src/meta/roundElevenKeys.test.ts`.
- **Recordings**: `npm run tapes` and `npm run clips` on the joined code
  change nothing; the golden battle passes unchanged.
- **What's new, one sheet** for round 11, in both languages: "Playing a
  friend? You both need the newest version.", the three new cards, Team
  up, then five small tiles (lane shield, Big Finish, a head start for a
  friend, theme bots, forts). Everything about friend games (the newest
  version, Team up, "Give a friend a head start") shows only while a
  grown-up has friend games on, as round 8 decided for every Play a friend
  news: the head start tile was shown always, but its words name a friend
  game, so it now follows that rule (`online: true`; Family turns' own
  head start is on its screen). It fits one screen at 390x844 at every
  text size and on a 1024x768 tablet; at 320x640 with the biggest text it
  scrolls and its Got it stays pinned in view, as round 9's sheet does.
  Test: `src/ui/whatsNew.test.ts` (the whole round 11 sheet, both
  editions, friend games on and off).
- **Read-aloud**: every new line sits where round 10 put speakers or has
  its own: the start card (lane shield, Big Finish, a head start) through
  the HUD's start card speaker; puzzle and trail rows and goals; card info
  and the new cards' unlock moments; the team guide and the level line;
  What's new's one speaker reads every row and tile. Read-aloud still never
  speaks during a friend game's battle (Team up included).
- **Lazy screens**: no new screen. The team guide is part of Play a
  friend's lazily loaded piece; the twists' HUD and words are in the start
  (they are battle pieces). The precache list test passes on a real build.
- **The server**: `src/net/gameVersions.ts`, `rooms.ts` and
  `server/relay.ts` here are byte for byte `r11/relay-first`'s. The two
  relay bundles differ in two places only: the version number the status
  page reports, and the new cards' rules, which the bundle carries along
  with the page's card table but never uses (the relay checks decks by
  each version's own lists).

## Choices made while joining (easy to change)

- Two Banners' Wall Bot leads with its Cannon only (the content track's
  measure), so Four Banners stays fair with the new cards and theme bots.
- What's new: "Give a friend a head start" only while friend games are on.
- A team game never shows a head start: the computer's double Sparks is
  explained by the team guide ("It gets double Sparks, because you are
  two."), never as "Your friend has more Sparks".

## For the family's Arabic reader

Every track's list is in its own notes (rules-core 6 lines, new-cards 9,
twists 19, team-play 39, content 15). No new Arabic was written while
joining them. One thing to look at on the joined sheet: on a phone, What's
new's Team up line «اهزما الكمبيوتر معًا، في «العب مع صديق».» breaks the
quoted name «العب مع صديق» across two lines (team-play noted it too).

## How it was checked

Every server ran on this run's ports (5891 to 5896) and was stopped by its
process number. Every screenshot was looked at.

Builds and servers: this branch's shipped build (`npm run build:all`) on
its own relay (5891); this branch's hook build on the same relay (5892);
e4b43cc's shipped build (built from an export of that commit) on
`r11/relay-first`'s relay (5893); e4b43cc's hook build on `r11/relay-first`'s
relay (5895); two test-only front doors that serve e4b43cc's pages but send
their game connection to this branch's relay (5894 shipped, 5896 hook).

**Gates** (in the worktree):

- `npx tsc --noEmit`: clean.
- `npx vitest run`: 379 files, 5,510 tests, all passing, exit 0, no
  "Unhandled" (e4b43cc: 359 files, 5,241; `r11/rules-core`: 365, 5,312).
  The guards ran inside it (old names, i18n, tiny text, words per line,
  ornaments, links out, the online switch's source guard, the save-key
  registry scan, the brand test, the sim's purity tests, the golden
  battle, the real and re-recorded tapes, the clips).
- `npm run build:all`: passes; no test hook (`window.__cr`) in the shipped
  files. All 33 files in `assets/` are in the offline list (`sw.js`).
- `npm audit`: 0 vulnerabilities.
- `npm run tapes`, `npm run clips`: nothing changes.
- The speed check (`tools/perf-budget.mjs --matrix`, what `npm run
  perf:budget` runs) pointed with `--url` at this branch's hook build on
  the production relay (port 5892; the npm script opens its own server on
  a port outside this run's range): 26 runs, all within every gate. The
  busiest fight: Golden Age 1440x900, 191 calls and 682,048 triangles
  (gates 450 and 850,000), 72 textures at most (gate 110); empty boards at
  most 101 calls (gate 220) and 279,660 triangles (gate 300,000). The same
  four empty boards as the tracks are over the 260,000 target (a target,
  not a gate).
- Shipped size against e4b43cc: the main script 1,369,472 to 1,421,754
  bytes (480,009 to 496,061 with gzip -9); Play a friend's lazily loaded
  piece 54,517 to 65,524 bytes (the team guide is in it); 33 files in
  `assets/` in both.
- `r11/relay-first` (7d3a33b): tsc clean; its full suite passes, 360
  files, 5,280 tests, exit 0, no "Unhandled"; its 48 shipped
  page files are byte for byte e4b43cc's (`compare-dist.py`, build stamp
  set aside); only its relay bundle differs (70,479 to 74,514 bytes).

**Production smoke** (shipped build, real touches, no test hooks), both
editions at 390x844 by touch, 320x640 with the biggest text, and 1024x768:

- A brand-new player: the edition gate, the guided battle's first lesson,
  Skip, Home. No What's new for a new player. (6 runs.)
- What's new for a returning player (6 runs, plus 390x844 with the biggest
  text in both editions): the friend line, the new cards, Team up, then
  five tiles; it fits one screen except at 320x640 with the biggest text,
  where it scrolls with Got it in view.
- The three new cards in a Rookie trophy battle (6 runs): the deck with
  the Lamp Keeper, the Toymaker and the Kite Flyer; each played by touch
  (all three in every run); the lane shield's start card in the edition's
  words; Shield, then a lane: the wall rises and "Shield up!" / «الدرع
  مرفوع!»; the computer's shield mark by its name; a new enemy's "Beat it
  with" card answered with OK like a child would.
- The Big Finish (6 runs): Party modes, its row, its start card ("Big
  Finish / Triple Sparks in the last minute!" / «الختام الكبير»). Waiting
  for the last minute by touch did not work in two runs: the stand-in
  child plays nothing, so the computer won 3 to 0 before 2:00; the last
  minute is checked on the hook build instead (below).
- A puzzle with a fort (The Fort, 6 runs): its row and line, the start
  with the Cannon and the Knight standing, a card played (on the tablet
  after a second spot: the script's first one was off the field).
- A trail battle (Break the Fort, 6 runs): the stop, both Cannons standing
  at the start, its start card, a card played.
- Four Banners (6 runs): Two Banners, Start, Battle! against Wall Bot (the
  theme bot), a card played. At 320x640 the Start button sits below the
  fold: scrolled to, then tapped.
- Family turns with a head start (6 runs): the switch, the hand-off line
  "Head start: more Sparks this turn.", the battle's start card and the
  Head start pill by the Sparks bar (7 Sparks); the new cards in the
  family deck.
- Team up with two pages (Classic phone maker and Golden Age 320x640
  friend, and the other way round; Classic tablet maker and Golden Age
  phone friend): Team up, the guide, the level, Create a team game (the
  head start choice is hidden), the friend's found card and guide, both
  play by touch; no head start card, pill or rabbit anywhere, no lane
  shield, no Helper; the maker's banner shows both friends; at 320x640
  the teammate's badge stays (the names go to the screen reader's words).
- A version 4 page and an e4b43cc page kept apart kindly, both ways, both
  editions at 390x844, 320x640 and 1024x768 (12 runs): the newer child
  reads "Your friend needs to update their game. Then they can type your
  code again." (their room keeps its code) or "… Then ask them for a new
  code."; the older child reads "New version — reload"; nobody is asked
  "Let them in?".
- A returning player on a real e4b43cc save: e4b43cc's shipped build, a
  new player, the guided battle skipped, a whole trophy battle played by
  touch to its end (Classic phone, Golden Age 320x640), its storage then
  opened on version 4; the same two saves also opened at the other sizes
  (6 runs in all). Round 11's What's new; no key lost or added, only
  `cr-clone-news-seen` and `cr-clone-last-played` changed (and the test's
  own text size); trophies, gold and the kept battle unchanged; Watch
  again lists the old battle as "Older version" / «إصدار أقدم» with who
  won and the crowns and no Watch button.
- Offline after the first load (4 runs: Classic phone and tablet, Golden
  Age phone and 320x640): with the network cut, the game reloads to Home,
  Challenges opens (a lazily loaded screen) and a battle starts.

**Browser checks on the hook build** (test hooks for reading, touches for
playing):

- Team up, a whole battle (Classic tablet maker, Golden Age phone friend):
  won 3 to 1, the same checksum at the same step on both tablets, 161 of
  161 sync checks agreed, both result cards "You won together!" /
  «فزتما معًا!», a dropped link resumed and stayed in step, and after the
  friend's Leave the maker played on alone.
- A friend game between two version 4 pages: 10 of 10 sync checks, both
  played a card, no Helper and nothing read aloud during the battle.
- A friend game with a Big head start (Golden Age 320x640 maker, Classic
  tablet friend): both screens show it (the card in each one's words, the
  pill on the friend's, the rabbit by the friend's name on the maker's),
  both build the same battle, 8 of 8 sync checks.
- Watch again (Classic phone, Golden Age tablet): a whole Rookie trophy
  battle, then its replay to the end: matched, the same result and time.
- The Big Finish's last minute (Classic phone, Golden Age 320x640 with
  the biggest text; the clock moved to 1:59 through the hook): the banner
  "Last minute! Triple Sparks!" / «آخر دقيقة! شرارات ثلاثية!», the clock's
  "x3 Sparks" / «الشرارات ×٣» and x3 by the bar.

Pictures for the owner (twice the pixels, with `captions.txt`) are in the
scratchpad folder `r11/owner-integrate`: What's new in both editions, and
a Golden Age Rookie battle with the three new cards and the lane shield.
- e4b43cc's own pages through `r11/relay-first`'s relay, and through this
  branch's relay: two friend games, 10 of 10 sync checks each.

## The review's findings, fixed (round 11 review pass)

Branch `r11/integrate` from 443f71f; the server's part also on
`r11/relay-first` (f4a63de), the two kept in step. Each fix has a test that
fails without it, unless named otherwise.

**Majors**

- **KE11-1 / GD-1, Team up when a friend has to go.** The computer played for
  two all the way to the end, so the child left behind faced double Sparks
  and a computer playing about 1.7 times as often. Now, the moment one friend
  plays on alone (the teammate left, the link is gone for good, or the two
  tablets fell out of step), the computer goes back to one player's pace:
  its Sparks at the battle's own rate and its level's own time between moves
  (`teamFoeAlone`, `src/game/team.ts`; `goAlone`, `src/net/session.ts`, which
  also keeps the step it happened, `aloneAt`). Only that tablet plays on, so
  the two never need to agree. The calm card adds "The computer slows down
  too." / «والكمبيوتر يبطئ أيضًا.». Team games are not taped (friend games
  never are), so there is no Watch again to keep in step. Tests:
  `session.team.test.ts` (left, link gone, our link gone, out of step),
  `team.test.ts` (a friend left alone from 60 s against Warm-up and
  Friendly: far more wins than against a computer still playing for two, and
  about one child's chances), `teamUi.test.ts` (the card's words).
- **GA11-1, hair under the Golden women's head covers.** All seven Golden
  women (the engineer, the archers, the swordswoman, the bow princess, the
  firecracker, the war drummer, the duchess). The cover's front edge now
  comes down past the packs' fringe to just above the middle of the brows,
  the sides cover the side locks (the face opening is 36 degrees each side,
  it was 41), and the hair at the back of the head takes the cover's colour
  (`hairBack`, as the robed women already had), so none shows at the nape.
  The team band sits a hair wider, so the cap no longer pokes through it in
  little diamonds from behind. Brows still show. Measured from the packs'
  head meshes: brows y 1.685 to 1.774, the fringe's lowest hair 1.781 (the
  cover's edge is now 1.757). Tests: `goldenOutfits.test.ts` (the front edge
  past the fringe and above the brows' middle; back hair in the cover's
  colour, for every woman). Looked at in close-ups, front, 30 degrees and
  from behind (see "How it was checked").
- **GD-2, the Giant pass did nothing.** Done in this release as a bot change
  (the review's first choice; the Giant's numbers stay): a slow tank that
  would leave fewer than 4 Sparks starts at the back, and its support goes
  down just behind it. Only a careful computer plans it (Fair, Tough, the
  lab's); Warm-up, Friendly and Steady keep the bridge drop. Giant 42.4% to
  47.9%, Royal Giant 39.4% to 46.2%, Stone Golem 46.0% to 53.3% (6,000 lab
  matches). Children's battles do not change (beginner wins per 200:
  193/119/74/24/0 before and after). Details in `new-cards.md`. Tests:
  `bot.test.ts` (back, bridge with Sparks to spare, support behind, sleepy
  computers keep the bridge drop; the whole-match snapshot re-captured),
  `novice.test.ts` (failed until the careful-computer rule).

**Minors fixed**

- KE11-2: the lane shield's start card goes as soon as Shield is tapped
  (`hud.dismissStartCard`, from the shield's arm). Test: `startCardTime.test.ts`.
- KE11-3: the hint shows the shield's own picture and word, as on its button
  ("One each. Tap [shield Shield], then a lane."), so a small phone that
  shows only the picture on the button still matches. Tests:
  `startCardTime.test.ts`, `twistHud.test.ts`.
- KE11-4: the start card says what it does: "It stops their troops in one
  lane." / «يوقف جنودهم في مسار واحد قليلًا.».
- KE11-5: the newer child is told "Your friend's game is older. Ask them to
  tap Reload. Then …" (the button the older page shows). Test:
  `lobbyVersions.test.ts`.
- KE11-6: the head start note: "Both of you will see it. Want one yourself?
  Your friend makes the game." Test: `lobby.test.ts`.
- KE11-7: What's new's three new-card pictures fit their box (24 px, a little
  over each other). KE11-8: while the sheet can still scroll, a soft fade and
  a small arrow sit over Got it. KE11-9: the head start tile is the white
  rabbit alone; badges on small tiles sit small in their corner. Tests:
  `whatsNew.test.ts`.
- GA11-2: eye spheres are always fine (16 x 12), so the beetle's eyes no
  longer draw a white plus; the ornament guard's flat-picture check covers
  the tokens too. Tests: `characters3d.test.ts`, `ornaments.test.ts`.
- GA11-3: the astronomer is «عالم الفلك» (never a horoscope reader). GA11-4:
  Gatekeeper Rami is «رامي، راعي الصقور», so «الصقّار» is only the card.
  GA11-6: the engineer's card info says «تصنع خنفساء آلية» ("winds up" in
  Classic); the War Drummer's verb agrees with her («تستدعي»). GA11-7: the
  duel line is «العب ضد صديقك.». GA11-9: «يرسل طائراته أولًا». GA11-11:
  «جُعَل آلي» struck from the checklist, and the Golden beetle's collar is
  bronze, not turquoise. Tests: `challenges.test.ts`, `adventure.test.ts`,
  `cardinfo.test.ts`, `whatsNew.test.ts`.
- GA11-5: a teammate who goes before the first battle is "Your teammate
  left before the game started." / «غادر زميلك قبل بدء المباراة.». Test:
  `teamUi.test.ts`.
- GD-3: The Fort has two Cannons, one each side of the lane: children who
  just play cards down the lane no longer all win (naive 2 of 3, random 2 in
  20; the plan, the child-like and the slower child still 30 of 30). GD-4:
  The Final Spell is now The Final Blow, "Their tower is almost down. Finish
  it!" (troops win it too; one star forgives). GD-5: Just Three Cards has a
  Musketeer behind its Archers: naive play and a push without the Fireball
  miss (random 2 in 20; child-like 30 of 30, slower child 21 of 30). Tests:
  `puzzles.test.ts` (three new ones).
- GD-6: the computer's lane shield is a last stand: a 7-Spark push at a
  side tower under 30%, or with it gone a King under 30%. It rose in about
  9 Rookie battles in 10; now about 1 in 4 at Warm-up and 1 in 3 at Friendly.
  Tests: `shield.test.ts`.
- ENG11-1: the speed check measures a second fight, 5 s in: four Toymakers
  winding up beetles, Lamp Keepers, Kite Flyers, both lane walls up, gated
  like the first. The beetle's six legs swing on two tripods (14 baked
  meshes to 11). Test: `rigBudget.test.ts`.
- ENG11-2: a friend on the other version never counts as a wrong code
  (`server/relay.test.ts`, on both branches; it fails if they count).
- ENG11-3: the purity scan covers the head start, the team computer's
  profile and both tablets' battle builders (`purity.test.ts`).
- ENG11-4: the Kite Flyer's duplicate look-up step is gone (it never chose a
  target; tapes, clips and the golden battle unchanged).
- ENG11-8: the server builds the list of every version's cards once per
  version table (`frameCardsOf`, made on first use so the page leaves it
  out; `r11/relay-first`'s 48 page files are still byte for byte e4b43cc's).
- GA11-10: the astrolabe's pointer runs from its middle to the rim, like a
  clock hand (flat picture and 3D). Test: `goldenTroopRigs.test.ts`.
- GD-11: the new cards' notes say the trials let a child try a card, not
  teach it. GD-15: the Kite Flyer's comments say a young woman.

**Left, and why**

- KE11-10 (the new cards' pictures barely show a lamp, clockwork or a
  falcon): an art pass, as the review says; the cards are told apart by name
  and line meanwhile.
- GA11-8 («انطلاقة أقوى» with sizes «صغيرة / كبيرة»): kept, and put on the
  family reader's checklist below with the review's alternatives; changing
  only the lobby would split one name across the pill, the start card and
  Family turns.
- ENG11-5, ENG11-6, ENG11-7, ENG11-9: notes; nothing needed this round (the
  build stamp in hashed names, frames checked against every version's cards,
  a newer friend ending an older room by design, no size gate on the start
  script).
- GD-7, GD-8, GD-9, GD-10, GD-12, GD-13, GD-14: notes that need no change.
  One line for grown-ups from GD-8 is in the deploy note below.

**For the family's Arabic reader (this pass)**

- «والكمبيوتر يبطئ أيضًا.» (the alone card): "and the computer slows down
  too". Alternatives: «ويتمهّل الكمبيوتر أيضًا.», «والكمبيوتر أبطأ الآن.».
- «غادر زميلك قبل بدء المباراة.»: as «غادر خصمك …», with the teammate's word.
- «يوقف جنودهم في مسار واحد قليلًا.» (the shield's start card): "it stops
  their troops in one lane a little while". Alternative: «يمنع جنودهم من
  عبور مسار واحد لوقت قصير.» (longer).
- «لك درع وللروبوت درع. اضغط {درع} ثم مسارًا.» (the shield's picture and
  word sit where {درع} is).
- «لعبة صديقك أقدم. اطلب منه الضغط على «أعد التحميل». ثم …»: the quoted
  name is the older page's own button. Alternative: «اطلب منه أن يضغط
  «أعد التحميل».».
- «سيراها كلاكما. تريدها لنفسك؟ ليُنشئ صديقك المباراة.» (head start note).
  Alternative for the last: «اطلب من صديقك أن يُنشئ المباراة.».
- «العب ضد صديقك.» (was «نازل صديقك.»).
- «عالم الفلك» (was «الفلكي», which can read as a horoscope reader); the
  trial «جرّب عالم الفلك!». The gender stays masculine.
- «راعي الصقور» (Gatekeeper Rami, was «الصقّار», the card's name).
  Alternatives: «مربّي الصقور», «حارس الصقور».
- «تصنع خنفساء آلية» (the engineer's card info, was «يستدعي»), and
  «تستدعي» for the War Drummer.
- «يرسل طائراته أولًا» (was «طائريه», which reads as "his two flyers").
- «الضربة الأخيرة» / «برجهم على وشك السقوط. أسقِطه!» (The Final Blow).
- «منجنيقان وفارس يحرسون اليمين.» (The Fort): two Cannons and a Knight, so
  the plural verb. Alternative: «منجنيقان وفارس على اليمين.».
- «قذيفة النفط على منجنيق والفارس.» (The Fort's hint).
- Still open from the review, for the reader: «انطلاقة أقوى» with the sizes
  «صغيرة / كبيرة» (GA11-8); alternatives «دفعة البداية: بلا / صغيرة /
  كبيرة», or «دفعة لصديقك» in the lobby only.

**For grown-ups (deploy note, GD-8 and ENG11-7)**: to give your child a head
start, you make the game. When a friend with the newer game types the code
of a game made on the older one, that older game is asked to reload (its
room closes), and the newer child is told to ask their friend to tap
Reload. The second line is also in `docs/deploy-multiplayer.md` (its
"One relay, two versions" line); the first is on the lobby's own note
("Want one yourself? Your friend makes the game.").

**How this pass was checked**

- Gates in the worktree: `npx tsc --noEmit` clean; `npx vitest run` 380
  files, 5,554 tests, all passing, exit 0, no "Unhandled" (the guards and
  the golden battle inside it); `npm audit` 0 vulnerabilities;
  `npm run build:all` passes, no test hook in the shipped files, all 33
  files in `assets/` in the offline list, the main script 1,425,426 bytes
  (497,369 with gzip -9; was 1,421,754 and 496,061); `npm run tapes` and
  `npm run clips` change nothing. The shipped build's What's new opens in
  both editions with no page errors.
- `r11/relay-first` (f4a63de): tsc clean; 360 files, 5,282 tests, exit 0,
  no "Unhandled"; 0 vulnerabilities; its 48 shipped page files byte for
  byte e4b43cc's (build stamp set aside); only its relay differs.
- The first full run failed one test, `novice.test.ts` (a beginner against
  Warm-up with the quick personality's tweak won 13 of 20, under 14): the
  Giant pass had made sleepy computers stronger. The careful-computer rule
  put it back (154 of 200 wins, as before the change).
- The speed check (`tools/perf-budget.mjs --matrix` with `--url` at a dev
  server on this run's port), now two fights per run: all 26 runs within
  every gate. First fight at most 191 calls and 682,912 triangles (Golden
  Age 1440x900), 72 textures (Classic neon look); the new-card fight with
  both lane walls at most 299 calls and 668,500 triangles (Golden Age souk
  look, phone), 71 textures; empty boards at most 101 calls and 279,660
  triangles. Gates 450 calls, 850,000 triangles, 110 textures (empty 220
  and 300,000). The matrix now takes about 30 minutes; the last five
  Classic looks were run one by one after a time limit stopped it at 21.
- Browser checks on a hook build (test hooks for reading, real touches),
  both editions, own pictures at scale 1, owner pictures at scale 2:
  - What's new at 390x844, 320x640 (biggest text) and 1024x768: the three
    new cards' faces sit inside their box; the head start row shows the
    rabbit alone; on 320x640 the "more below" arrow shows, and goes once
    scrolled to the end; on the larger screens the sheet fits, no arrow.
  - The lane shield's start card (Friendly, three sizes): "It stops their
    troops in one lane." with the shield's picture and word in the hint;
    one tap on Shield hides the card and shows the two "Shield here" lanes.
  - Card info for the Lamp Keeper and the Toymaker (390x844, 320x640):
    «عالم الفلك», «المهندسة تصنع خنفساء آلية…», "winds up Wind-up Beetles".
  - Puzzles (390x844, 1024x768): The Final Blow, The Fort with two Cannons
    and a Knight on the right (read from the battle), Just Three Cards.
  - Team up, Classic tablet maker with a Golden phone friend, and a Golden
    phone maker with a Classic 320x640 friend: the friend leaves from the
    battle menu; the maker's card reads "Keep going! The computer slows
    down too." / «واصل اللعب! والكمبيوتر يبطئ أيضًا.», shown about 0.1 s
    after the leave and for 5 s; the computer's Sparks go back to the usual
    pace (read from the battle); the maker plays on.
  - Older and newer friends, through the relay with a version 3 client: a
    newer child typing an older game's code reads "Your friend's game is
    older. Ask them to tap Reload. Then ask them for a new code." (and the
    older game is told to update); a maker whose code an older game typed
    reads "… Then they can type your code again." Both editions.
  - Golden women's heads in the 3D gallery (seven women, front, 30 degrees
    and behind): the cover's edge sits at the brows, no fringe, nothing at
    the nape. The beetle (tripod legs, smooth eyes, bronze collar on the
    Golden one) and the astrolabe's pointer from its middle, both editions.
- Seen while checking, left for the next screens pass: on 320x640 with the
  biggest text, the waiting maker's "older game" line sits below the code
  and its QR picture, so a child must scroll to read it (390x844 shows it).
  Scrolling to it would push the code away, which the friend still needs.

## Still open

- Nothing was tried on a family tablet or with a child.
- `r11/relay-first` must be published (the friend-game server) before the
  game itself, as the deploy guide says.
