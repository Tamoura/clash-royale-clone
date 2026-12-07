# Round 11: party twists, a chosen head start, themed computers (S44)

Track `r11/twists-and-head-start`, from `r11/rules-core` (b9ae4b0). Part of
round 11's one battle-rules update (S44): SIM_VERSION 4 and
PROTOCOL_VERSION 4 stay as the foundation set them.

A second branch, `r11/twists-relay`, holds only this track's server change
(see "The server-first change"). It starts from `r11/relay-first` as the
foundation left it (ca3df2a) and is merged into this track.

## What children will notice (both editions)

### A lane shield in Rookie battles

- In a trophy or party battle against the Warm-up or Friendly computer (the
  two gentlest levels: "Rookie battles"), each side has one **lane shield**
  («درع المسار»), once per battle.
- The start card says so, with its read-aloud speaker: "Lane shield / You
  and the bot have one each. / Tap Shield, then tap a lane." («درع المسار /
  لك درع واحد، وللروبوت درع واحد. / اضغط «درع»، ثم اضغط مسارًا.»).
- A round **Shield** button («درع») sits on the hand tray's top edge, at its
  end (the Helper's sign has the other end). It pulses three times when the
  battle starts (not with less motion), and waits during the countdown.
  Tap it and a big "Shield here" («الدرع هنا») target stands over each of
  your two lanes; tap one and the wall rises there. Tap Shield again, or
  pick up a card, to put the targets away.
- The wall: a row of round shields in your team's colour across that lane,
  just past your bridge, linked by a glowing band. Nothing of the other
  side walks or flies past it while it stands: their troops wait at it
  (and can still shoot what they reach). Spells, tower shots and a Digger
  already underground are not stopped; your own troops walk through. It
  stands **10 seconds**; the band shrinks from both ends and the button's
  ring runs down as the time goes, then the wall sinks and the button is
  gone. A banner says "Shield up!" («الدرع مرفوع!»).
- The computer's own shield shows as a small shield by its name until it
  uses it. It raises it only for a real need: a push worth 5 Sparks or more
  crossing at a side tower under 60% health (or a fallen one). A banner then
  says "The bot raised its lane shield!" («رفع الروبوت درع مساره!»), and its
  wall stands in its colour on its side.
- Watch again plays a shield battle back exactly (both sides' raises are
  on its tape). The walls show; the button never does.

### The Big Finish (Party modes)

- A new party mode, **Big Finish** («الختام الكبير»): "Triple Sparks in the
  last minute!" («شرارات ثلاثية في الدقيقة الأخيرة!»), with an hourglass.
  It is in Party modes (after Triple) and in Battle setup's modes, open from
  the start like Triple. Overtime is triple already, as always.
- Its start card says it. At 2:00 the banner says "Last minute! Triple
  Sparks!" («آخر دقيقة! شرارات ثلاثية!»), the chip under the clock "x3
  Sparks" («الشرارات ×٣») and the Sparks bar "x3".

### A head start, always chosen and always shown

- **Play a friend**: under the mode, "Head start for your friend: None /
  Small / Big" («انطلاقة أقوى لصديقك: بلا / صغيرة / كبيرة»), with "Only you
  can give one. Both of you will see it." The friend who makes the game
  chooses it, and it is only ever for the friend who joins.
- **Family turns**: a "Head start" switch («انطلاقة أقوى») on each member's
  row, off until someone turns it on. The hand-off card says "Head start:
  more Sparks this turn." («انطلاقة أقوى: شرارات أكثر في هذا الدور.»).
- In the battle, both players see it: a start card in words (for the side
  with it, "More Sparks for you, filling faster." / «شرارات أكثر لك، وتمتلئ
  أسرع.»; for the friend, "Your friend has more Sparks, filling faster." /
  «لصديقك شرارات أكثر، وتمتلئ أسرع.»), a mint pill with a running rabbit
  and "Head start" by the Sparks bar for whoever has it, and the rabbit by
  the friend's name for the other.
- What it gives: Small starts with 7 Sparks (not 5) and fills 1.25 times as
  fast; Big starts with 10 and fills 1.5 times as fast, the whole battle
  (the clock's double and triple on top).

### Themed computers lead with their theme

- Four Banners' bots lead their pushes with their theme cards: Wall Bot
  with a Cannon or a Bone Camp, Swift Bot with the Boar Rider, bats or the
  Firecracker, Sky Bot with its flyers (Two Banners' Sky Bot with its
  Gargoyles), Giant Bot with its Giants. After a loss the gentler try plays
  its cards the usual way.
- Eight trail computers do too: Little Ones (the swarm), Flint's / Reem's
  Gate (the Boar Rider), Sky Show (the flyers), Witch Night (the Witch and
  the Bone Camp), Builders' Yard (Cannon and Bone Camp), Frosty Ridge (the
  Ice Wizard), Big and Slow (the Giant and the Royal Giant), Juniper's /
  Rami's Gate (Rami the falconer with his falcon flock, the Minions).

### What's new (round 11's sheet)

Four small tiles after the foundation's friend-game row: "A lane shield
against gentle bots" («درع المسار أمام الروبوت اللطيف»), "Big Finish in
Party modes" («الختام الكبير في أنماط المرح»), "Give a friend a head start"
(«امنح صديقك انطلاقة أقوى»), "Sky Bot sends its flyers first" («روبوت
السماء يرسل طائريه أولًا»).

## Choices made (easy to change), and why

- **Where the head start is offered**: in friend games and in Family turns,
  nowhere else. A friend game is where a grown-up and a child play each
  other (the S44 card's example); Family turns is where a family takes
  turns on one tablet and a grown-up sets them up. Not in trophy battles
  (Auto already adjusts the computer, and trophies should mean the same for
  everyone), not on the trail, Four Banners or puzzles (each has its own
  tuned gentler tries), and never given by the game on its own.
- **Only for the friend**: in Play a friend, whoever makes the game can
  give a head start only to the friend who joins, never to themselves. A
  parent who wants to give their child one makes the game. A child who
  makes it can only be generous.
- **Two sizes in friend games, one switch in Family turns** (the Small
  size): a parent playing their child may want more; against the gentle
  family computer a small one is plenty, and one switch keeps each row
  short on a phone. `HEAD_STARTS` in `src/match/twists.ts`.
- **Head start sizes**: Small 7 Sparks and 1.25x, Big 10 Sparks and 1.5x
  (the foundation caps a side's pace at 3x).
- **"Rookie battles"** are trophy and party battles against the Warm-up or
  Friendly computer (Auto included when it picks one of those). Not the
  Sandbox, Family turns, friend games, the trail, puzzles, challenges, Four
  Banners, drafts or the daily battle: they keep their own tuned rules.
  `ROOKIE_TIERS` in `src/match/twists.ts`.
- **The shield**: a wall across the lane, 10 seconds, once per side, placed
  one tile past the river's edge on the owner's half (`SHIELD_SECONDS`,
  `WALL_GAP` in `src/game/shield.ts`). It holds back troops and flyers but
  not spells, tower shots or a Digger underground. Round shields with a
  plain boss: no stars, crosses or writing. The computer raises its own
  only as a last stand: a big push (`SHIELD_THREAT` 7 Sparks) at a side
  tower under `SHIELD_TOWER_SHARE` 30%, or, with that tower gone, at a King
  under `SHIELD_KING_SHARE` 30% (`src/game/bot.ts`). Round 11 review: at 5
  Sparks and 60% (or any fallen tower) it rose in about 9 Rookie battles in
  10 (measured 88 to 92 in 100); now in about 1 in 4 at Warm-up and 1 in 3
  at Friendly (24 to 34 in 100, near-random child, starter deck).
- **Big Finish is a party mode only**: friend games keep their four modes
  (a fifth chip does not fit a 320 px phone, and the S44 card asks for it
  as a Party modes twist).
- **Themes**: a theme card list per themed computer (`leadWith`). Re-tuned
  by measuring with round 9's own balance tests (see "Re-tuning"). A gentler
  Four Banners try drops the theme lead.
- **Names**: "Lane shield" / «درع المسار», "Big Finish" / «الختام الكبير»,
  "Head start" / «انطلاقة أقوى» (see the Arabic checklist).

## What changed underneath

### Battle rules (`src/game`)

- `BattleSetup.rules` (`src/game/setup.ts`): `finalMinuteRate` (3 for the
  Big Finish) and `laneShields`. An empty setup is still an ordinary battle
  bit for bit.
- `BattleState.finalMinuteRate` and `BattleState.shields`
  (`src/game/battle.ts`); `elixirMultiplier` reads the last minute's rate
  (`src/game/sim.ts`).
- `src/game/shield.ts`: `raiseShield`, the wall's line and lane, and the
  step's hold (`wallHolds` before the moves, `endShieldStep` after the
  collisions). A battle without shields does no work at all.
- A `shield` battle event (sound: the King's power's call; banner).
- The computer's `tryShield` (`src/game/bot.ts`), only when the battle has
  shields. `BOT_RULES` stays 1: no default play changed.
- `stateChecksum` mixes the shields only in a battle that has them.

### Tapes

- A tape move `"#"` is a lane shield (x 0 left, 1 right): the child's and
  the computer's (`TapeRecorder.shield`, `botStep`). Trophy battles keep
  their start setup in `setup.start`, so `sameStart` and Watch again work.

### Wiring

- `src/match/twists.ts`: `ladderStart`, `friendStart`, `familyStart`,
  `HEAD_STARTS`, `ROOKIE_TIERS`.
- `main.ts`: trophy and party battles start with `ladderStart`; Family
  turns with the member's head start; the twist HUD; the start card (after
  the countdown in a friend game, whose countdown waits for the friend and
  outlasts the card); banners when a shield rises.
- `src/ui/twistHud.ts`, `src/ui/twistWords.ts`, `src/ui/styles/twists.css`:
  the button, the lane targets, the marks.
- `src/render3d/scene/fx/laneWall.ts`: the wall (three draws per wall).
- `src/net/session.ts` builds the guest's head start into the friend game;
  `src/ui/screens/lobby.ts` offers it; `src/net/validate.ts` (the page's own
  check of the relay's start) keeps only sizes it knows.
- Family turns: `FamilyMember.headStart`, the switch and the hand-off line.
- Themes: `TrailFoe.leadWith` (`src/content/adventure.ts`, used by
  `trailSetup`), `BannerFoe.leadWith` and `foeProfile`
  (`src/content/bannerFoes.ts`), `themedProfile` (`src/match/difficulty.ts`,
  the one call the game and the tests share), `nextFoe` drops the theme.

### The server-first change (`r11/twists-relay`)

- `VersionRules.headStarts` (`src/net/gameVersions.ts`): version 3 none
  (frozen), version 4 `[1, 2]`.
- `parseRelayMsg` keeps a version 4 room's `guestHeadStart` (1 or 2; 0 is
  none; anything else is a bad message); a version 3 room never keeps one;
  quick match never carries one. Both players' start carries it, and a
  rematch keeps it.
- `MatchMode.guestHeadStart` (`src/net/protocol.ts`).
- Tests: `src/net/gameVersions.test.ts` (six head start checks),
  `server/relay.test.ts` (the bundled relay over real sockets: a version 4
  room passes it to both, a version 3 room never).
- The page stays untouched, as `r11/relay-first` promises: `validate.ts`
  does not import the version table (the page bundles `validate.ts`, and
  importing `gameVersions.ts` would carry the table into the page's lobby
  file). `parseClientMsg` takes the head start sizes as a parameter instead
  (none by default). Checked: `npm run build:all` on `r11/relay-first`
  (ca3df2a) and on `r11/twists-relay` (9a1131b), every `dist/` file
  compared with the foundation's script after setting aside the build id:
  48 files each, none different. Only `dist-server/relay.mjs` differs
  (73,537 bytes, now 73,975).
- It is based on ca3df2a, not on `r11/relay-first`'s newer df430fb (the new
  cards' ids): merged into this track, that commit would make
  `gameVersions.test.ts` expect cards this track does not have. The two
  touch different lines of `gameVersions.ts`.

## Re-tuning the themed computers

Measured with round 9's own balance tests (stand-in children: the game's
bot at a child's level), every band kept:

- Trail (`adventureBalance1-5`, `adventureGates`): all thirty battles in
  their bands. The Gatekeepers' curve: gk1 83%, gk2 80%, gk3 73%, gk4 68%,
  gk5 68% (was 88% with all four flyers leading: Rami now leads with the
  falcon flock only), gk6 55%. Big and Slow leads with its Giants only (with
  the P.E.K.K.A and Mega Knight leading too, the starter deck won 17%, under
  the 20% floor; now 42%).
- Four Banners (`bannerFoes`, `bannerBalance2/4`): Two Banners' Sky Bot
  leads with its Gargoyles only (any other flyer lead made it easier for a
  beginner than the first bot, against the "the last bot is no easier"
  rule); the gentler try after a loss plays without its theme (with it, one
  sixteen-card collection with few air hitters won its second try 23%,
  under the 30% floor).

## For the family's Arabic reader

Every Arabic word is best effort; each line says where it shows, why, and
other ways to say it.

- «درع المسار» (Lane shield: the start card, What's new). مسار is the
  game's word for a lane (challenge lines); درع the shield. Alternatives:
  «ترس المسار», «حاجز المسار».
- «درع» (the button's word, like «الملك» on the King's button).
  Alternative: «الدرع».
- «لك درع واحد، وللروبوت درع واحد.» (start card). Alternatives: «لكلٍّ منكما
  درع واحد.», «درع لك ودرع للروبوت.»
- «اضغط «درع»، ثم اضغط مسارًا.» (start card hint; the button's word in
  quotation marks, as the game quotes «العب»). Alternative: «اضغط الدرع، ثم
  اختر مسارًا.»
- «الدرع هنا» (each lane's target). Alternatives: «ضع الدرع هنا», «احمِ هنا».
- «احمِ المسار الأيسر» / «احمِ المسار الأيمن» (the targets, for a screen
  reader).
- «الدرع مرفوع!» (banner, your shield). Alternative: «رُفع الدرع!»
- «رفع الروبوت درع مساره!» (banner, the computer's). Alternatives: «الروبوت
  رفع درعه!», «درع الروبوت مرفوع!»
- «ما زال لدى الروبوت درع مساره» / «درع مسارك مرفوع» (screen reader only).
- «الختام الكبير» (Big Finish). Alternatives: «النهاية الكبرى», «الدقيقة
  الذهبية» (avoided: "golden" is the edition's own name).
- «شرارات ثلاثية في الدقيقة الأخيرة!» (its line); «آخر دقيقة! شرارات
  ثلاثية!» (the banner; «شرارات ثلاثية» as Triple Sparks is already said).
- «ودرع مسار لكل جانب: اضغط «درع» ثم مسارًا.» (the Big Finish's card in a
  Rookie battle).
- «انطلاقة أقوى» (Head start: lobby, Family turns, the pill, the card). It
  names what it gives (a stronger start), never who is weaker.
  Alternatives: «دفعة البداية», «بداية متقدّمة» (could read as "for
  advanced players"), «أسبقية».
- «انطلاقة أقوى لصديقك» (the lobby's label) with «بلا / صغيرة / كبيرة»
  (feminine, agreeing with انطلاقة). Alternatives: «لا شيء / قليلة /
  كثيرة».
- «أنت فقط تمنحها، وسيراها كلاكما.» (the lobby's note). Alternative: «يمنحها
  من يُنشئ المباراة، ويراها الاثنان.»
- «شرارات أكثر لك، وتمتلئ أسرع.» / «لصديقك شرارات أكثر، وتمتلئ أسرع.» (the
  start card for each side). Alternative: «تبدأ بشرارات أكثر، وتمتلئ أسرع.»
- «انطلاقة أقوى: شرارات أكثر في هذا الدور.» (Family turns hand-off).
- «انطلاقة أقوى في هذا الدور» / «لديك انطلاقة أقوى» / «لدى صديقك انطلاقة
  أقوى» (screen reader only).
- What's new: «درع المسار أمام الروبوت اللطيف» (alternative: «درع المسار
  ضد روبوت الإحماء والودود»; avoided «المعارك الودودة», which reads as
  "friendly matches"), «الختام الكبير في أنماط المرح», «امنح صديقك انطلاقة
  أقوى», «روبوت السماء يرسل طائريه أولًا» (alternative: «روبوت السماء يبدأ
  بالطائرين»).
- For the eye: the wall's round shields (a plain boss, no marks), and the
  running rabbit for the head start.

## Still open

- Nothing here was tried on a real tablet or with a child; every check ran
  in headless Chromium.
- The integrator must merge `r11/twists-relay` into `r11/relay-first`
  before that branch is published (it carries the head start's server
  rules). `r11/twists-relay` (9a1131b) is based on ca3df2a;
  `r11/relay-first` has moved on to df430fb (the new cards), and the two
  touch different lines: a trial merge (`git merge-tree`, no branch
  changed) has no conflicts.
- The first merge of `r11/twists-relay` into this track (05af78a) kept
  git's default message, without the round's trailer (it cannot be changed
  now: commits are never rewritten). The second (673de7c) has it.
- The start card (the Big Finish, the shield, a head start) stays up 5.2
  seconds, 9 with a hint, counted from the battle's start, like every
  start card since round 9. In headless Chromium the board's first drawing
  takes about two and a half of those seconds; on a real tablet it should
  be far less, but nobody has timed it there.
- Family turns have no lane shields (every turn plays the same rules; only
  the level and a chosen head start differ).

## How it was checked

Gates, in this worktree at the final code (after the second merge):

- `npx tsc --noEmit`: clean.
- `npx vitest run` (two workers): 369 files and 5,363 tests passed, exit 0,
  no "Unhandled" (the same before the second merge).
- `npm run build:all`: built (673de7c); the test hook (`window.__cr`) is
  not in `dist/assets`.
- `npm audit`: 0 vulnerabilities.
- Render budget (`tools/perf-budget.mjs --matrix` against a hook build):
  26 runs, every one within every gate. Busiest fight: Golden Age at
  1440x900, 190 draw calls (gate 450) and 681,932 triangles (gate
  850,000); busiest empty board: 100 calls and 279,636 triangles (gate
  300,000), all as before this round (the "over target" rows are the same
  arenas as before; targets are not gates). A raised wall adds three draws.

On `r11/twists-relay` (9a1131b): `npx tsc --noEmit` clean; the full
`npx vitest run` 360 files and 5,271 tests passed at 4f3c203 (exit 0, no
"Unhandled"), and `src/net` plus `server` (23 files, 426 tests) again at
9a1131b; `npm run build:all` built; `npm audit` 0 vulnerabilities; the
page's files unchanged (above).

Balance (round 9's own tests, all passing): see "Re-tuning".

In the browser (a hook build served by the bundled relay; both editions;
390x844 touch, 320x640 touch with the biggest text, 1024x768 touch tablet,
1440x900 with a mouse; every screenshot looked at; no text under 12 px, no
sideways scroll and no page errors in any of them):

- Lane shield, all four sizes in both editions: the start card, the
  Shield button by the tray, the two "Shield here" targets after a tap, the
  wall rising in the chosen lane. On Golden Age at the desk and Classic at
  320 px, also: the button greyed out while the wall stands and gone after
  it, and the wall gone after its 10 seconds. That the wall holds troops
  and flyers (and not spells) is checked by the battle tests
  (`src/game/shield.test.ts`).
- The computer's shield: its banner ("The bot raised its lane shield!"),
  its wall on its own half, the small shield by its name gone once used.
- Read-aloud (switched on by a grown-up, a tablet voice): the shield's
  start card read in each language.
- Big Finish: the Party modes row, its start card, the last-minute banner
  "Last minute! Triple Sparks!", the "x3 Sparks" clock chip and "x3" by the
  Sparks bar; Classic at phone and desk, Golden Age at phone, small and
  tablet. Battle setup's six modes fit at 320 px with the biggest text in
  both editions.
- Head start in a friend game (two browsers through the relay): Classic
  host and Golden Age guest on phones (Small and Big), and a Golden Age
  host at 320 px with the biggest text against a Classic guest at the desk
  (Big). Each time: the lobby's choice, the start card on both screens in
  each one's language, the pill by the guest's Sparks bar, the rabbit by
  the friend's name on the host's screen, both battles built with the same
  head start (1.25x or 1.5x) and every sync check agreeing.
- Head start in Family turns: the switch, the hand-off line, the start
  card, 7 Sparks and 1.25x, the pill; Classic phone and tablet, Golden Age
  phone and desk.
- What's new: round 11's four lines on one screen, Classic and Golden Age
  phones and Golden Age at 320 px with the biggest text.

Pictures for the family (twice the pixels) are kept with the session's
scratch files, not in the repository.
