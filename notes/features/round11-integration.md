# Round 11 integration: the one battle-rules update (S44)

Branch `r11/integrate`, from `r11/rules-core` (b9ae4b0, itself on e4b43cc,
rounds 1 to 10). Each track's own notes stay the record of what it built:
`rules-core.md` (versions 4, the two-version server, setup options, round
10 leftovers, replays), `new-cards.md` (three new cards, the Giant pass),
`twists-and-head-start.md` (lane shield, Big Finish, chosen head start,
theme bots), `team-play.md` (Team up) and `content-retune.md` (puzzles and
the trail with forts and guards).

Status: merged, seams joined with tests. Gates, the speed check and the
browser checks are under "How it was checked" as they are done; "Still
open" lists what is left.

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

## Still open

- Nothing was tried on a family tablet or with a child.
- `r11/relay-first` must be published (the friend-game server) before the
  game itself, as the deploy guide says.
