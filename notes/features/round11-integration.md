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

## Still open

- Nothing was tried on a family tablet or with a child.
- `r11/relay-first` must be published (the friend-game server) before the
  game itself, as the deploy guide says.
