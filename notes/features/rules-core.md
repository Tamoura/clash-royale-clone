# Round 11 rules core (S44): version 4, the two-version server, setup options

Track `r11/rules-core`, from e4b43cc (rounds 1 to 10). It is the foundation
the other round 11 tracks build on: the one battle-rules update moves the
versions once, the friend-game server learns to welcome both versions, and
`src/game` gets the setup options the puzzles and the trail asked for.

A second branch, `r11/relay-first`, holds only the server side of this
work, so it can be published first (see "The server-first branch").

## What children will notice

- **Friend games across versions.** A friend on the older game and a friend
  on the newer one never play each other (their battles would differ). Each
  is told kindly who needs to update:
  - the child on the **older** game sees that game's own update message
    ("New version — reload" / «إصدار جديد — أعد التحميل», with Reload);
  - the child on the **newer** game who typed the code reads "Your friend
    needs to update their game. Then ask them for a new code." / «يحتاج
    صديقك إلى تحديث لعبته. ثم اطلب منه رمزًا جديدًا.»;
  - the child on the newer game who made the room reads "Your friend needs
    to update their game. Then they can type your code again." / «يحتاج
    صديقك إلى تحديث لعبته. ثم يكتب رمزك مرة أخرى.» The room keeps waiting
    with the same code, so the friend can update and type it again.
- **What's new** (round 11's sheet, while friend games are on): "Playing a
  friend?" / «تلعب مع صديق؟» with "You both need the newest version." /
  «يحتاج كلاكما إلى أحدث إصدار.» (Play a friend's picture). The other round
  11 tracks add their own lines to the same sheet (`2026-12-round-11` in
  `src/ui/whatsNew.ts`).
- **Watch again**: battles kept before the update show "Older version" /
  «إصدار أقدم» and "Played with older rules, so it can't be shown." (round
  9's words), with who won and the crowns, and no Watch button. New battles
  play back exactly. The show-me clips are rebuilt for version 4 (the same
  battles: the rules have not changed them yet).
- Nothing else changes in an ordinary battle: the golden match, the clips
  and every re-recorded replay end exactly as on e4b43cc.

## What changed underneath

### Versions (step 1)

- `SIM_VERSION` 4 (`src/game/version.ts`) and `PROTOCOL_VERSION` 4
  (`src/net/protocol.ts`), once for the whole update. Pinned by
  `src/game/golden.test.ts` and `src/meta/renameCompat.test.ts`.
- The golden match's numbers are unchanged (re-captured under 4): the setup
  options change nothing in an ordinary battle. Round 11's other battle
  changes re-capture them under the same 4.

### The friend-game server welcomes both versions (step 2)

- `src/net/gameVersions.ts`: the versions the server welcomes (3 and 4) and
  what each may bring, as plain lists: deck cards (version 3's 41 are frozen),
  tower troops, King's powers, Sparks rates. Version 4 = version 3's cards
  plus `V4_NEW_CARDS` (empty until the new-cards track adds its ids).
- `src/net/validate.ts` `parseRelayMsg(raw, versions)`: a handshake's `v` must
  be a welcomed version and its deck, loadout and mode are checked by that
  version's own lists (a version 3 page is held to exactly version 3's
  rules). Any other `v` (or none) gets `update-required`, as before. Frames
  carry no version: their cards are checked against every welcomed
  version's, and the room keeps each player to their own deck, as before.
  `parseClientMsg` is unchanged in behaviour (it now shares the code).
- `src/net/rooms.ts`: every seat remembers its `v`; a join whose `v` is not
  the room maker's never reaches the door (`versionMiss`):
  - joiner older: joiner hears `update-required`; the host hears
    `knock-older`; the room keeps waiting with its code;
  - joiner newer: joiner hears `friend-update`; the host hears
    `update-required` (an older page gives up its room on it) and the room
    is closed. A version miss is never counted as a wrong code.
  - Quick match (developers only) queues per version.
- `server/relay.ts` uses `parseRelayMsg` with `GAME_VERSIONS`; `/healthz`
  and the start log list `versions: [3, 4]`. Every protection is unchanged:
  4 KB messages, the token bucket, the pairing limit, the wrong-code
  limiter, 5 invalid messages close a socket, origins, friends-only.
- The page (version 4): `friend-update` is a refusal it knows
  (`ERROR_REASONS`), `knock-older` sets the host's door note to "older"
  (`src/net/session.ts`, `src/net/roomClient.ts`), and the lobby shows the
  two lines above (`src/ui/screens/lobby.ts` `failText`, `waitLine`).
- Tests: `src/net/gameVersions.test.ts` (lists, the gate per version, rooms
  v3-v3, v4-v4, v3 host v4 guest, v4 host v3 guest, quick per version),
  `server/relay.test.ts` "two game versions at once" (the bundled relay over
  real sockets: both same-version pairs, both cross pairs, other versions,
  `/healthz`), `src/net/session.versions.test.ts` (this page against a raw
  version 3 page through the real hub and gate), `src/ui/lobbyVersions.test.ts`
  (the lines in both editions), and the word-count lint covers both lines.

### The server-first branch (step 3)

`r11/relay-first` (from e4b43cc) holds only the server side: the version
lists, `parseRelayMsg`, the version-aware rooms, the relay wiring, the new
message and reason as types, their tests and two lines of the deploy guide.
On it `PROTOCOL_VERSION` stays 3 and the page is untouched.

Checked: `npm run build:all` on e4b43cc and on `r11/relay-first`, then every
file of `dist/` compared after setting aside the build id (the git sha and
build time, stamped into `sw.js` and the main script, so every file name hash
follows it): 48 files each, none different. Only `dist-server/relay.mjs`
differs (70,479 bytes, now 73,537).

`r11/rules-core` merges `r11/relay-first` (no copies), so the server code is
the same on both. Keeping it in step: any later server change, and every new
version 4 card id, is committed on `r11/relay-first` first and merged into
the game's branch (see "For the other tracks").

### Setup options in `src/game` (step 4)

`src/game/setup.ts`, all optional and deterministic; an empty setup is an
ordinary battle bit for bit (tested over a minute of play):

- `sparks`: a side's Sparks at the start (0 to 10).
- `sparksRate`: a side's own pace, times the battle's (above 0, at most 3;
  the clock's double and triple still apply on top). `SideState.sparksRate`;
  `sideSparksMultiplier(state, side)` in `src/game/sim.ts` is the pace to
  show. This is the base for a chosen, visible head start.
- `towerHp`: `left` / `right` side tower starts damaged (the bar shows what
  is missing); `king` starts smaller (reads full and stays asleep, like a
  puzzle's `enemyKingHp`).
- `buildings`: building cards standing at the start on their own half
  (`spawnBuildingCard` in `src/game/battle.ts`), at the side's card level,
  ready at once; `wears: false` keeps one standing until broken.
- `guards`: troops standing at the start that hold their spot
  (`Entity.holdAt`): a guard answers enemies within its sight of its post,
  never chases past that, and walks back to its post when nobody is left
  (`src/game/sim.ts`). A spawner guard's summons march as usual.
- `applySetup(state, setup)` right after `createBattle`; it leaves out a
  piece that cannot stand where asked and keeps numbers in range, so content
  can never break a battle; `setupProblems(setup, state?)` names each slip
  for content tests.
- `Challenge.setup` (applied by `prepareTutorialBattle`, with the weakened
  King) and `ChallengeWave.hold` (`src/game/challenges.ts`).
- `TapeSetup.start` (`src/match/tape.ts`): rebuilt by `battleFromSetup`, so
  a battle with a setup can be taped and watched again exactly.
- The computer opponent: `BotProfile.leadWith` (its theme cards) leads a new
  push with one of them when it holds one it can afford (a building goes in
  front of its King). Empty by default: the bot plays exactly as before (it
  draws nothing extra from its dice). A guard is never taken for the bot's
  own push. `BOT_RULES` stays 1: no default play changed.
- The renderer turns a guard toward its post as it walks back.
- Tests: `src/game/setup.test.ts`, `src/game/setupWiring.test.ts`,
  `src/match/tape.test.ts` (a taped battle with a start setup; `sameStart`).

### Round 10's leftovers (step 5)

- `src/game/tutorial.ts`: the defend and spell lines say حامل البندقية.
- `src/game/challenges.ts`: Thunder Drop's `blurbAr` says فارس الرعد, and
  `src/game/challenges.test.ts` checks it (and that المماليك is gone).
- `src/game/abilities.ts`: the unused emoji `icon` fields are gone.
- `src/ui/tutorialOverlay.test.ts` now also checks the sim's own lines.

### Replays (step 6)

- `tapeAge` (`src/match/tape.ts`): every tape from before is "older" now
  (format 4 tapes say sim 3; format 3 tapes were all sim 3). They are kept
  and shown, labelled, and never played back with the new rules (the Watch
  screen has no Watch button for them; main.ts checks `tapeAge` before any
  playback).
- Decision: **shown, not hidden.** A kept battle is the child's own memory;
  its name, who won and the crowns are still true, so the row stays with
  "Older version" and "Played with older rules, so it can't be shown."
  until newer battles push it out (the store keeps five). Hiding it would
  make a battle vanish without a word; playing it would show a battle that
  never happened.
- The replay fixtures are re-recorded under version 4 (`npm run tapes`,
  `tools/record-tapes.ts`, `src/match/rerecord.ts`, `rerecordSources.ts`):
  each real battle kept on an earlier build, played again with the same
  taps at the same steps (the computer re-run from its seed for the older
  Last battle tapes, its moves for the helped ones). Today they end exactly
  as their sources did (same checksums). `src/match/rerecordedTapes.test.ts`
  checks each is current, plays back exactly (every move accepted), and is
  what re-recording gives today; it fails with "run npm run tapes" when a
  rules change moves one. The sim 3 fixtures stay as the "older" examples
  (`realTapes.test.ts`, `helperTape.test.ts`, the Watch screen test).
- The show-me clips rebuilt (`npm run clips`): only their `sim` changed.
- `BOT_RULES` not bumped (no default bot play changed).

### Telling families (step 7)

The lobby lines and the What's new line above. Both are eight words or fewer
a sentence and go through `tr()`. Read-aloud: the lobby's status lines and
What's new already have their speakers where round 10 put them (What's new
reads every line of its sheet).

## For the other tracks

- **Setup options**: `src/game/setup.ts` (see its header). Use
  `applySetup(battle, setup)` after `createBattle`, or a challenge's `setup`
  (applied by `prepareTutorialBattle`), or `ChallengeWave.hold`. Put the same
  setup in the tape's `setup.start` to tape the battle. Check content with
  `setupProblems(setup, battle)` in its test.
- **A visible head start**: `SideSetup.sparks` / `sparksRate`, and
  `sideSparksMultiplier(state, side)` for what the bar shows. The HUD's x2
  label still reads the battle's pace (`hudModel.ts`); showing a head start
  is the head-start track's choice.
- **A themed computer**: `BotProfile.leadWith`. Bump `BOT_RULES`
  (`src/match/tape.ts`) only if a default bot play changes.
- **A new version 4 card**: add its id to `V4_NEW_CARDS` in
  `src/net/gameVersions.ts`, committed on `r11/relay-first` first (that
  branch is published before the game), then merge `r11/relay-first` into
  the game's branch. `src/net/gameVersions.test.ts` fails until the list
  matches the game's deck cards. A new tower troop, King's power or friend
  game rate goes into `V4`'s lists the same way. Any other server change
  goes to `r11/relay-first` first too.
- **After a rules change** (a stat, a card, a twist): run `npm run tapes`
  (re-records the replay fixtures), `npm run clips` (the show-me clips) and
  re-capture the golden match's numbers in `src/game/golden.test.ts` (keep
  `simVersion: 4`); the tests say which. `SIM_VERSION` and
  `PROTOCOL_VERSION` stay 4 for the whole update.
- **What's new**: add lines to `2026-12-round-11` in `src/ui/whatsNew.ts`
  (the test there checks only this track's line).

## For the family's Arabic reader

Every Arabic line is best effort; each says where it shows, why, and what
else could be said.

- «يحتاج صديقك إلى تحديث لعبته. ثم اطلب منه رمزًا جديدًا.» (Play a friend,
  after typing a friend's code when the friend's game is older). Kind, no
  blame: never «لعبة صديقك قديمة». Alternatives: «على صديقك أن يحدّث لعبته
  أولًا. ثم اطلب رمزًا جديدًا.», «صديقك يحتاج إلى تحديث اللعبة…».
- «يحتاج صديقك إلى تحديث لعبته. ثم يكتب رمزك مرة أخرى.» (Play a friend,
  while waiting with a code, when a friend on an older game typed it).
  Alternatives: «ثم يستطيع كتابة رمزك من جديد.», «ثم يعيد كتابة رمزك.».
- «تلعب مع صديق؟» (What's new title, "Playing a friend?"). Alternatives:
  «اللعب مع صديق», «هل تلعب مع صديق؟».
- «يحتاج كلاكما إلى أحدث إصدار.» (What's new line, "You both need the newest
  version."). كلاكما (both of you) for the child and the friend.
  Alternatives: «تحتاجان كلاكما إلى أحدث إصدار.», «يلزمكما أحدث إصدار من
  اللعبة.».
- Unchanged on purpose: the older game's own «إصدار جديد — أعد التحميل»
  (it is on the families' tablets already) and Watch again's «إصدار أقدم» /
  «لُعبت بقواعد أقدم، فلا يمكن عرضها.» (round 9).
- In the rules files (shown only through the game's own lines): «شيء ضخم
  يتجه نحو برجك! ضع حامل البندقية هنا ليُسقطه.», «برجك وحامل البندقية
  يتعاونان على فيل الحرب. استعد…», «فارس الرعد يهبط عند ٠:٠٢، ثم يهبط آخر
  بعده! …» (round 10's names, as round 10's checklist gave them).

## Choices made (easy to change)

- The newer host's room keeps waiting after an older friend knocks (the
  friend can update and type the same code); the older host's room closes
  (its page gives up on `update-required`), so the newer friend is told to
  ask for a new code.
- The older side's message is the one already on its tablet; nothing on a
  version 3 page changes.
- The What's new line shows only while friend games are on (like Play a
  friend's own news).
- Replays from before are shown with the label, never hidden or played.
- A side's own pace is capped at 3 times the battle's; a setup's King keeps
  the weakened-King behaviour (reads full, asleep).

## Still open

- The head start itself (who chooses it, how the bar shows it) is the
  head-start track's: this track gives the setup it builds on.
- The other tracks' rule changes will move the golden match, the replay
  fixtures and the clips: re-record them (`npm run tapes`, `npm run clips`,
  the golden numbers) once those changes land; the tests say when.
- `r11/relay-first` must take every new version 4 card id (and any other
  server change) before it is published; today its version 4 card list is
  version 3's (no new cards yet).
- Nothing here was tried on a real tablet; the checks below ran in headless
  Chromium.

## Numbers

- Tests (`r11/rules-core`): 365 files, 5,312 tests, all passing (e4b43cc:
  359 files, 5,241). `r11/relay-first`: 360 files, 5,264.
- Shipped size (`npm run build:all`, bytes), e4b43cc then this branch: all
  files 3,725,281 then 3,728,982 (48 files each); main script 1,369,474
  then 1,372,512 (gzip -9 480,012 then 481,004); the relay bundle 70,479
  then 73,537. Only three game files differ from e4b43cc once the build id
  is set aside: the main script, the lobby and Watch again (the clips' rules
  number).
- `r11/relay-first`: every game file the same as e4b43cc's once the build
  id is set aside (48 of 48); only the relay bundle differs. Its relay
  bundle and this branch's differ only in `PROTOCOL_VERSION` (3 there, 4
  here: what `/healthz` reports as `v`).
- Drawing (`tools/perf-budget.mjs --matrix --url`, a hook build served by
  the production relay on this track's ports): 26 runs, all within every
  gate, the same counts as round 10's (Classic 390x844@2 empty 95 calls /
  254,568 triangles, fight 175 / 637,804; Golden Age 92 / 251,740 and 186 /
  663,940; at 1440x900 101 / 279,660 and 178 / 662,800, Golden Age 100 /
  269,944 and 192 / 682,116). The same four empty boards as round 10 are over
  the 260,000-triangle target (a target, not a gate). `r11/relay-first`'s
  game is e4b43cc's, file for file, so its check ran on an e4b43cc hook
  build served by `r11/relay-first`'s relay: 26 runs, all within every gate
  (Classic 390x844@2 95 / 254,568 and 175 / 637,804).

## How it was checked

Every server ran on this track's ports (5811 to 5815) and was stopped by its
process number. Screenshots were looked at.

**Gates** (both worktrees): `npx tsc --noEmit` clean; `npx vitest run` exit
0, no "Unhandled"; `npm run build:all` passes (no test hooks in
`dist/assets`); `npm audit` 0 vulnerabilities; the speed check above.

**Servers**: 5811 this branch's relay serving this branch's shipped game;
5812 e4b43cc's shipped game (pages only); 5813 a test-only front door that
serves 5812's pages and sends their game socket to 5811, so an e4b43cc page
and a version 4 page meet in one room on this branch's relay; 5814
`r11/relay-first`'s relay serving an e4b43cc hook build; 5815 this branch's
relay serving this branch's hook build.

- **Version 4 meets version 3, both ways** (shipped builds, real touches;
  both editions at 390x844, at 320x640 with the biggest text and at
  1024x768; Classic at 1440x900 with a mouse; 14 runs): the room was made on
  one, the code typed on the other. Version 4 made the room: its lobby said
  "Your friend needs to update their game. Then they can type your code
  again." (Arabic: «يحتاج صديقك إلى تحديث لعبته. ثم يكتب رمزك مرة أخرى.»)
  with Cancel, its code still showing, and no "Let them in?"; the e4b43cc
  page said "New version — reload" with Reload. e4b43cc made the room: it
  said "New version — reload"; the version 4 page said "Your friend needs to
  update their game. Then ask them for a new code." (Arabic: «يحتاج صديقك
  إلى تحديث لعبته. ثم اطلب منه رمزًا جديدًا.») with OK. No text under 12 px,
  no sideways scroll, no page or console error.
- **Two version 4 pages play a friend game** (hook build, Classic host,
  Golden Age guest, 390x844): Let them in, both playing, a card played by
  touch on each side (6 to 8 things on the field on both screens), 391 to
  395 steps, 13 sync checks agreed on both, no Helper or read-aloud in the
  battle, no errors.
- **Two e4b43cc pages through `r11/relay-first`'s relay** (the server that
  is published first): the same friend game, 13 sync checks agreed, no
  errors. Version 3 games keep playing each other as today.
- **A real e4b43cc save opened on version 4** (Classic 390x844, Golden Age
  320x640 with the biggest text): on e4b43cc's shipped build a new player
  chose the edition, skipped the guided battle and played a trophy battle
  by touches to its end (about 3 minutes; the game kept it, sim 3). That
  storage (30 keys) opened on this build: round 11's What's new ("Playing a
  friend?", one screen, «تلعب مع صديق؟»); only `cr-clone-news-seen` changed,
  no key lost or added, trophies, gold and the kept battle unchanged; Watch
  again lists it: "Trophy battle, You won 2 - 0, Older version, Against
  Builder Bot, Played with older rules, so it can't be shown." with no
  Watch button (Arabic: «معركة كؤوس، فزت ٢ - ١، إصدار أقدم…»).
- **A new battle plays back identically** (hook build, Classic 390x844): a
  whole trophy battle by touches (180 s, kept with sim 4), then Watch again
  from its results card, at normal speed then 4x: every move accepted, the
  same verdict and crowns, and the tape's checksum matched at the end.

**Owner pictures** (twice the pixels): the four lobby lines in each edition,
in the round's scratch folder `r11/owner-shots` (`01` to `08`, with
`captions.txt`).
