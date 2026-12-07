# Round 11: Team up (S44, team play with a parent or buddy)

Track `r11/team-play`, from `r11/rules-core` (b9ae4b0). Part of round 11's
one battle-rules update (S44): SIM_VERSION 4 and PROTOCOL_VERSION 4 stay as
the foundation set them. The server part is on its own branch,
`r11/team-relay` (from `r11/relay-first` at ca3df2a), merged here.

## Status

- [x] The sim: two players on one side (`src/game/team.ts`, seats in
  `src/game/battle.ts`), the computer that plays for two, tests.
- [x] The server change on its own branch (`r11/team-relay`), merged.
- [x] The session (lockstep with the computer inside), waiting for a
  teammate, leaving and reconnecting.
- [x] Screens: Team up in Play a friend, the guided first time, the
  battle's badges, results, the calm Play again, What's new, read-aloud.
- [x] Gates, browser checks, owner pictures (see "How it was checked").

## What children see

- **Play a friend** asks "How do you want to play?" with two choices:
  **Each other** (as before) and **Team up** ("You two against the
  computer."). Team up shows **The computer's level** (Warm-up, Friendly,
  Steady, Fair, Tough, the same five names and lines as Battle setup), a
  line "Choose it together." with its speaker, **How we play together**
  and **Create a team game**. The friend who joins types the code as
  always; the room's maker lets them in as always ("Let them in?").
- **The first time** a child picks Team up, a short guide shows over the
  choices: three steps, each a picture, a title and one line, with Next
  and then Got it. "Side by side: You and your teammate guard the same
  towers." "Your own cards: You each have your own cards and Sparks."
  "The computer plays for two: It gets double Sparks, because you are
  two." A friend whose first team game it is sees the same guide before
  the battle, ending in "Let's go!", and the battle waits for them: the
  maker's screen says "Your teammate is getting ready…" with no clock.
  How we play together opens the guide any time.
- **In the battle** both friends see the same battle from the same side.
  Each plays from their own hand and their own Sparks bar. The banner at
  the top shows our crest with the teammate's crest beside it and their
  nickname under our name; the other banner names the computer by its
  level ("Friendly Bot" / «روبوت ودود»). Where the teammate's card lands
  flashes, so a child sees who played it. The King's power is the team's:
  either friend may fire it when it is ready.
- **The splash** before the battle says "You and Brave Lion 12" against
  the computer.
- **When it ends**, the result screen has a team card with both crests:
  "You won together!" and "The win counts for both of you." (or "Good
  try, team!" or "A draw for the team."), and who with against which
  computer. A team win counts as a friend-game win on both tablets
  (friend games never give or take trophies). **Play again** is calm: the
  other tablet reads "Your teammate wants to play again!", and the one
  who tapped first reads "Waiting for your teammate… They need to tap
  Play again too." with Cancel. A rematch is the same team against the
  same level with a new seed.
- **Leaving is never a loss.** The battle menu's leave asks nothing about
  losing. A teammate who leaves, whose connection is gone for good, or
  whose game got out of step never ends the battle: the other tablet
  plays on alone against the computer. A calm card at the top says so
  for five seconds ("Your teammate had to go. Keep going!", "The
  connection dropped. Keep going on your own!", "Your two games got out
  of step. Keep going!"; a battle banner would be up for under two
  seconds, too short for a young reader), the teammate's crest dims, and
  the result card adds "You finished on your own."
- **A dropped connection** first gets the usual grace and resume: the
  other tablet reads "Your teammate is reconnecting…" (no countdown), and
  when the teammate is back both play on in step.
- **What's new** (round 11): "Team up with a friend. Beat the computer
  together, in Play a friend." It shows only while friend games are on.

## What grown-ups should know

- Team up is a friend game: friends only, by room code, only while a
  grown-up has friend games switched on (onlineAllowed()), never in a
  quick match, and only between two version 4 games.
- The Helper and Slower pace are never offered (every friend game is
  unhelped: `match/assist.ts`, `src/ui/teamUi.test.ts`). Read-aloud never
  speaks during a friend game's battle (round 10's rule); the guide and
  the level line have speakers when a grown-up turned read-aloud on.
- Nothing new leaves the tablet: the room already carried each friend's
  deck, tower troop, King's power, crest and nickname number; a team game
  adds one number, the computer's level (0 to 4).
- Two new things are kept per player (class "progress", so they travel in
  save codes): `cr-clone-team-level` (the level last chosen) and
  `cr-clone-team-guide-seen`. Both read safely when storage is blocked
  (Friendly, and the guide counts as seen so it never nags).

## The fair split (decided)

Each player has their own hand (their own deck of 8) and their own Sparks
bar. The side's towers, crowns and King's power are shared. Why: a shared
bar lets the quicker player (often the grown-up) spend everything first;
split hands let neither play the other's cards. The King's power belongs
to the team: either player may fire it when it is ready (if both press it
on the same step it fires once). An Elixir Collector pays the player who
placed it. Each player's Mirror copies their own last card.

The team plays with the room maker's tower troop and King's power (one
side has one set of towers). The friend's own deck is theirs.

The computer plays for two: its Sparks fill twice as fast, and it thinks
0.6 times as long between plays (nearly twice as often). Its level is the
one the two choose (the maker sets it; the friend sees it on the found
card, "With Brave Lion 12 against the Friendly Bot."). Its deck is one of
three plain decks, picked from the match seed. Why the computer gets more:
two players with a full bar each have twice the Sparks of one, so a level
should mean the same for a team as for one child, and the guide says so
plainly ("It gets double Sparks, because you are two"): nothing is hidden.

### Measured (two near-random players against each level)

Near-random players (`src/game/pilot.ts`: a random affordable card on a
random legal tile every 3 to 5 s), 60 seeds, the Default deck:

| Level | One player alone | Team, think x0.5 | Team, think x0.6 (chosen) |
|---|---|---|---|
| Warm-up | 0.98 | 0.95 | 0.90 |
| Friendly | 0.63 | 0.60 | 0.78 |
| Steady | 0.38 | 0.27 | 0.42 |
| Fair | 0.18 | 0.13 | 0.17 |
| Tough | 0.00 | 0.02 | 0.02 |

(40 seeds: x0.75 made the team win 0.97 / 0.72 / 0.45 at Friendly / Steady
/ Fair, and x1 0.95 / 0.93 / 0.78; 60 seeds, x0.55: 1.00 / 0.60 / 0.27 /
0.13 / 0.02.) x0.6 keeps each level close to what it means for one child,
a little kinder at Friendly. `src/game/team.test.ts` pins the bands on 20
seeds.

## How it works (for the next engineer)

- **Sim** (`src/game/battle.ts`, `src/game/team.ts`): `SideState` now
  extends `SeatState` (hand, Sparks, stats, levels, last played, own
  pace) and may carry `mate`, the second seat. `deployCard`,
  `checkDeploy` and `effectiveCard` take a `seat` (default 0), so every
  existing caller is unchanged. A seat 1 play marks its entities and its
  deploy/spell events `seat: 1` (render only, and the Collector's payee).
  `tick` fills the mate's bar at the same pace. `createTeamBattle` builds
  the battle and the computer (`createBot` from the match seed, its
  level's profile with `thinkInterval x TEAM_FOE_THINK`, the enemy side's
  `sparksRate = TEAM_FOE_SPARKS`). An ordinary battle's checksum is
  unchanged; a team battle's also covers the mate's bar and hand.
- **Lockstep** (`src/net/session.ts`): the wire still has two roles. On
  the wire a deploy names the sender's role side (`wireSide`); in a team
  game `runTick` maps the maker's frames to seat 0 and the friend's to
  seat 1, both on the player side, and the computer (`tickBot`) plays
  after `tick` on every step, from the same seed on both tablets. The
  King's power and emotes map to the player side; `onEmote` says whether
  an emote is ours. `Lockstep.goSolo()` lets one tablet run with its own
  frames alone once the teammate is gone for good.
- **Waiting and leaving**: a team game's stall before the teammate's first
  move is `teamWait` (up to `TEAM_START_WAIT_MS`, two minutes, for the
  guide), afterwards the usual stall limit. `goAlone(why)` (left, stalled,
  lost, desync) stops sync checks, leaves the room quietly and tells the
  app. A drop first resumes as in every friend game; only a failed
  resume, a server restart or an expired room goes alone. `forfeit()` in a
  team game is just `leave()`; main.ts's `leaveCost` is null for it.
- **Server** (`r11/team-relay`): `MatchMode.teamFoe` (0 to 4). The relay
  keeps it only for a version whose `teamFoes` list has it (V3 frozen
  empty, V4 `[0..4]`), only at Sparks rate 1 with no mirror or crazy, and
  never in a quick match; the start (and a rematch) gives it to both.
  Version 3 rooms drop any `teamFoe` and play exactly as before; a team
  room is a version 4 room, so a version 3 friend gets round 11's kind
  "update" lines. The page's own check (`validate.ts mode`) takes a start
  only as the relay keeps it.
- **App** (`src/match/online.ts`, `src/match/teamPlay.ts`,
  `src/ui/screens/lobby.ts`, `src/ui/teamGuide.ts`, `src/render3d/hud.ts`,
  `src/ui/onlineOverlay.ts`): the HUD plays from `localSeat()`; the
  banner's `teammateLabel`; the overlay's team cards (`teamCard`) and
  result offers; the result card through `registerResultExtra`; Play
  again's label through `againLabel`. The team stylesheet loads with the
  lobby and online kit (no new lazy screen: the guide is part of Play a
  friend's lazily loaded lobby).

## Choices and why

1. Each friend has their own hand and Sparks (above).
2. The computer plays for two, and the guide says so.
3. The room's maker picks the level, after "Choose it together." The
   friend sees it on the found card before the battle. A friend game
   already has one person who sets it up; asking both to agree on a
   screen would need a new server step for little gain.
4. The team uses the maker's tower troop and King's power.
5. Leaving is never a loss; a teammate who goes leaves the other playing
   on alone. The result says so; no "no contest".
6. A friend still reading the guide is waited for up to two minutes, with
   "Your teammate is getting ready…" and, after a while, a way out.
7. Play again is calm: the same words for both, never "Rematch".
8. No head start inside Team up (see "For the integrator"): the two
   friends are on one side, and the computer's level is how a team makes
   it easier.
9. When a teammate has to go, a calm card at the top says so for five
   seconds (`OnlineOverlay.notice`, timed on the frames that draw it, so
   no timer outlives the page), instead of the battle banner a friend
   game uses for "Your friend left", which is up for 1.6 s. A friend who
   was still on the guide sees it when the battle starts.
10. The friend who joins does not choose Each other or Team up: the room
   is what its maker made. The found card and the splash say which.

## Arabic checklist (for the family's native Arabic reader)

Every line is in `src/match/teamPlay.ts TEAM_WORDS` unless noted. Two
choices to look at first:

- **زميلك for "teammate"** (your teammate). It is the usual word for a
  team-mate or classmate and is warm and plain. It is masculine; a girl
  teammate would be زميلتك. Arabic uses the masculine for "someone" and the
  game already does this with صديقك (your friend). Alternatives: «رفيقك»
  (companion), «شريكك في الفريق» (your partner on the team, longer),
  «صديقك» (your friend, loses "team").
- **Dual forms** (أنتما, تريدان, اختاراه, فزتما, اهزما): the lines that
  speak to both friends use the dual, as round 9's Teach a grown-up
  lines do (ارميا معًا, استعدّا معًا).
  Lines one tablet's child reads alone (the banners) use the singular.

The lines:

1. «كيف تريدان اللعب؟» How do you want to play? (dual: the two friends).
   Alt: «كيف تريد أن تلعب؟» (singular), «كيف ستلعبان؟».
2. «ضد بعضكما» Each other. Alt: «أحدكما ضد الآخر», «مواجهة بينكما».
3. «نازل صديقك.» Battle your friend. نازل = take on in a duel. Alt:
   «تحدَّ صديقك.», «العب ضد صديقك.»
4. «فريق واحد» Team up (one team); also the guide's title «فريق واحد!».
   Alt: «معًا كفريق», «تعاونا».
5. «أنتما معًا ضد الكمبيوتر.» You two against the computer. الكمبيوتر is
   the word Battle setup already uses (خصم الكمبيوتر). Alt: «أنتما
   الاثنان ضد الكمبيوتر.»
6. «مستوى الكمبيوتر» The computer's level. Alt: «قوة الكمبيوتر», «مستوى
   الخصم».
7. «اختاراه معًا.» Choose it together (dual, "it" = the level). Alt:
   «اختارا المستوى معًا.»
8. «كيف نلعب معًا» How we play together. Alt: «طريقة اللعب معًا».
9. «أنشئ مباراة فريق» Create a team game (like «أنشئ مباراة»). Alt:
   «أنشئ مباراة جماعية».
10. «بانتظار زميلك» Waiting for teammate (like «بانتظار صديقك»).
11. «وجدنا زميلك» Teammate found (like «وجدنا خصمًا»). Alt: «زميلك هنا».
12. «جنبًا إلى جنب» Side by side. Alt: «كتفًا بكتف».
13. «أنت وزميلك تحميان الأبراج نفسها.» You and your teammate guard the
    same towers. Alt: «تحرسان الأبراج نفسها», «تدافعان عن الأبراج نفسها».
14. «بطاقاتك أنت» Your own cards. Alt: «بطاقاتك الخاصة».
15. «لكل منكما بطاقاته وشراراته.» You each have your own cards and
    Sparks (شرارات, the game's word for Sparks). Alt: «لكلٍّ منكما
    بطاقات وشرارات خاصة به.»
16. «الكمبيوتر يلعب عن اثنين» The computer plays for two. Alt:
    «الكمبيوتر يلعب بقوة اثنين».
17. «يحصل على شرارات مضاعفة لأنكما اثنان.» It gets double Sparks,
    because you are two. Alt: «يأخذ ضعف الشرارات لأنكما اثنان.»
18. «التالي» Next, «هيا بنا!» Let's go!, «حسنًا» Got it: the game's
    existing words.
19. «اضطر زميلك إلى المغادرة. واصل اللعب!» Your teammate had to go. Keep
    going! Kind; blames no one. Alt: «كان على زميلك أن يذهب. تابع اللعب!»
20. «انقطع الاتصال. واصل اللعب وحدك!» The connection dropped. Keep going
    on your own! Alt: «انقطع الاتصال بزميلك. تابع وحدك!»
21. «لم تعد لعبتاكما متطابقتين. واصل اللعب!» Your two games got out of
    step. Alt: «اختلفت لعبتاكما. واصل اللعب!»
22. «فزتما معًا!» You won together! Alt: «فزتما كفريق!»
23. «محاولة جميلة يا فريق!» Good try, team! Alt: «أحسنتما المحاولة!»
24. «تعادل للفريق.» A draw for the team. Alt: «تعادل! أحسنتما.»
25. «يُحتسب الفوز لكليكما.» The win counts for both of you. Alt: «الفوز
    لكما أنتما الاثنين.»
26. «أنهيت المباراة وحدك.» You finished on your own.
27. «مباراة فريق جديدة» New team game (like «مباراة جديدة مع صديق»).
28. «العب مجددًا» Play again (the game's existing words).
29. «زميلك يريد اللعب مجددًا!» Your teammate wants to play again!
30. «غادر زميلك المباراة» Your teammate left the game.
31. «بانتظار زميلك…» Waiting for your teammate…
32. «زميلك يستعد…» Your teammate is getting ready… Alt: «زميلك يتجهّز…»
33. «زميلك يعيد الاتصال…» Your teammate is reconnecting…
34. «أوقف زميلك اللعبة مؤقتًا» Your teammate paused, with the existing
    «خرج من اللعبة للحظة.» under it.
35. «يجب أن يضغط زميلك «العب مجددًا» أيضًا.» They need to tap Play again
    too. Alt: «على زميلك أن يضغط «العب مجددًا» أيضًا.»
36. «روبوت ودود», «روبوت إحماء»… The computer's name: «روبوت» and the
    level's name from Battle setup (every computer's name says Bot).
37. «أنت وBrave Lion 12» on the splash (`youAnd`), and «مع … ضد روبوت
    ودود.» on the found card and the result card (`withAgainst`). The
    nickname follows و with no space, as Arabic writes it.
38. What's new (`src/ui/whatsNew.ts`): «العبا معًا كفريق» (Team up with a
    friend, dual) and «اهزما الكمبيوتر معًا، في «العب مع صديق».» (Beat the
    computer together, in Play a friend). Alt title: «فريق مع صديق».
39. The banner's screen-reader name: «أنت و…: التيجان» (You and …: crowns).

## Tests

- `src/game/team.test.ts`: two players on one side (own hand and Sparks,
  nobody plays the other's cards, a seat cannot borrow Sparks, both bars
  fill, own Mirror, Collector pays its player, shared crowns and King's
  power, the checksum), the computer that plays for two, determinism step
  for step, and the win bands at each level.
- `src/net/session.team.test.ts`: two simulated tablets through an
  in-memory relay: seats, every drift check agrees, a whole team game
  ends the same on both, the win counts for both, Sparks are each one's
  own, the shared King's power fires once, emotes, a rematch, waiting for
  the guide (and giving up after two minutes), a drop and resume in step,
  a teammate who leaves, a link gone for good (theirs and ours), leaving
  is never a loss, a desync plays on alone, version 4 only.
- `server/relay.test.ts` (the real relay over sockets) and
  `src/net/gameVersions.test.ts`: a version 4 team room's start names the
  level for both; version 3 rooms drop it; only rate 1, no mirror or
  crazy, a known level; never a quick match; a rematch keeps it.
- `src/ui/screens/teamLobby.test.ts` and `src/ui/teamUi.test.ts`, both
  editions on the fake DOM: the choices, the guide (and its speakers and
  Auto reading), the level, a friend's first team game, the overlay's
  calm words, Play again, the result card, the HUD's seat and teammate
  badge, What's new, the word counts, no Helper or Slower pace.

## For the integrator

- `r11/team-relay` must be merged into `r11/relay-first` before that is
  published (a trial merge is clean). It adds `teamFoes` to each
  version's lists; version 3 stays frozen.
- Trial merges: `r11/new-cards` and `r11/content-retune` conflict only in
  `src/ui/whatsNew.ts` (each adds round 11 lines: keep all of them, then
  check the sheet still fits one phone screen).
  `r11/twists-and-head-start` conflicts in `gameVersions.ts`,
  `protocol.ts`, `validate.ts`, `session.ts`, `lobby.ts`, `online.css` and
  `whatsNew.ts`: both tracks add a mode field (`guestHeadStart` and
  `teamFoe`), a version list (`headStarts` and `teamFoes`) and lobby
  choices. Keep both. Rule to add when merging: a team game never carries
  a head start (in `modeIn` and `mode`, `teamFoe` with `guestHeadStart` is
  a bad message), and the lobby hides the head-start choice while Team up
  is picked, because the two friends are on one side.
- After merging new cards, nothing here needs re-recording: team games are
  not taped, and the computer's team decks use round 10 cards.

## How it was checked

Every server ran on this track's ports (5841 to 5843) and was stopped by
its process number. Every screenshot was looked at.

**Gates** (this worktree, at the end): `npx tsc --noEmit` clean; `npx
vitest run` exit 0 with no "Unhandled", 369 files and 5,383 tests
(`r11/rules-core` had 365 and 5,312); `npm run build:all` passes and no
test hook is in `dist/assets`; `npm audit` 0 vulnerabilities;
`tools/perf-budget.mjs --matrix --url` against the hook build served by
the production relay on 5841 (built before the last two small screen
fixes, a style rule and the card's words, which draw nothing in 3D): 26
runs, all within every
gate, the same as the rules core within a few draw calls (Classic
390x844@2 empty 97 calls / 254,592 triangles, fight 175 / 637,812; Golden
Age 92 / 251,740 and 186 / 663,940; the same four empty boards over the
260,000-triangle target, a target and not a gate). Shipped size against
`r11/rules-core`: the main script +8,474 bytes (+2,772 gzipped), the
lazily loaded lobby +10,561 bytes (+3,238 gzipped, the guide is in it),
the relay bundle 73,537 to 73,960 bytes.

**Browser** (hook build, `NODE_ENV=development VITE_RELAY_URL=same-origin`,
served by `NODE_ENV=production node dist-server/relay.mjs` on 5841; two
pages per run, each its own tablet; a fake local voice so read-aloud can
be heard; read-aloud on "Tap to hear" and the Helper allowed with both its
switches on, to prove neither shows):

1. Phones 390x844 by touch, Classic maker and Golden Age friend, a whole
   battle. The first-time guide over the choices (three steps; its speaker
   read "Side by side" and its line), Got it, the level, Create a team
   game ("Waiting for teammate"). The friend typed the code and was let
   in; their first team game showed the guide in the status card ("Next",
   then "Let's go!") while the maker's battle waited with "Your teammate is
   getting ready…" and no clock. Both played: seats 0 and 1, each card
   spent only its own player's Sparks (3 and 3 on both tablets), the field
   went from 6 to 8 things on both. Banners: our crest with the teammate's
   beside it and their nickname under ours, "Warm-up Bot" / «روبوت إحماء»
   as the other side. No Helper sign and nothing read during the battle.
   The battle ran to its end (280 s, 17 plays each): 3 crowns to 1, the
   same result and the same checksum (6388779) at the same step on both,
   140 of 140 drift checks agreed. Result: "You won together!", "With …
   against the Warm-up Bot.", "The win counts for both of you." and
   «فزتما معًا!»…; the friend-game win counted on both tablets. Play again:
   the maker read "Waiting for your teammate… They need to tap Play again
   too." with Cancel; the friend read «زميلك يريد اللعب مجددًا!» with «العب
   مجددًا»; the second battle started on both. The friend's connection was
   then cut: the maker read "Your teammate is reconnecting…" (no clock), the
   friend's game reconnected by itself, both played on in step (drift
   checks 6 to 9, nobody alone). The friend then left from the battle menu
   (Leave, no word about losing): the maker played on alone with the
   teammate's crest dimmed.
2. 320x640 with the biggest text, Golden Age maker (level Steady) and
   Classic friend, by touch: guide, lobby, the friend's guide, battle,
   leave. No text under 12 px, nothing wider than the screen. Found here
   and fixed: the biggest text hid our whole chip's crests, so the
   teammate's crest stays now; the top band was measured after the fix
   (chips, clock and menu do not overlap and stay on screen).
3. 1024x768 tablets, Classic maker (Friendly) and Golden Age friend.
4. 1440x900 with a mouse (Classic maker, Fair) and a Golden Age tablet
   friend.
5. The "teammate had to go" card: measured in the maker's own page, it
   showed about 0.12 s after the friend's game sent its leave and stayed
   5.1 s, a title and "Keep going!" under it, in both editions. (A quick
   battle banner was used before; see choices.)
6. A version 4 team room and a friend on the older game (e4b43cc's pages
   through a test-only front door to this relay): the older game said
   «إصدار جديد — أعد التحميل» with Reload; the maker read "Your friend needs
   to update their game. Then they can type your code again." and kept the
   code, with no "Let them in?". A version 4 friend then typed the same
   code and the team game began (seats 0 and 1).
7. What's new on a returning player's tablet (round 10 seen), phones in
   both editions and 320x640 with the biggest text: the sheet fits one
   screen with "Playing a friend?" and "Team up with a friend"; its speaker
   read all five lines in order in each language. With friend games
   switched off in the Grown-ups corner the sheet did not appear (both of
   round 11's lines here are for friend games) and Play a friend was gone.

8. Owner-picture runs at twice the pixels on phones: Golden Age maker
   with a Classic friend (112 of 112 drift checks agreed; the battle ran
   slower than the clock in the headless browser at that size and was
   stopped before its end), and Classic maker with a Golden Age friend: a
   whole battle won 3 to 0, the same result and checksum (3873947844) at
   the same step on both tablets, 139 of 139 checks, the result cards, the
   calm Play again, a reconnect in step and the five-second card.

Owner pictures (deviceScaleFactor 2), eleven with captions, were handed
over outside the repo (the round's `owner-team` folder).

## Left / not done

- Nothing has been tried on a real family tablet; every check ran in
  headless Chromium.
- Team up is two players. Two against two, or three players, would need
  four-seat rooms on the server and was not asked for.
