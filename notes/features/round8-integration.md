# Round 8 integration: grown-ups, friends and family

Branch `r8/integrate`, from round 7's integration commit 23cf772. Five
tracks merged with `--no-ff`, in this order: grownups, friends (it already
held grownups), profiles, emotes-sound, rough-spots. Then round 7's fix pass
so far (`r7/integrate` at 98e220d) was merged in too, so this round holds
all of round 7. The tracks' own notes are grownups.md, friends.md,
profiles.md, emotes-sound.md and rough-spots.md; round 7's are
round7-integration.md and the four round 7 track notes.

## Conflicts

- `src/main.ts` (friends and profiles): friends read a friend's deck link
  (?deck=) at boot; profiles moved the first screen into `firstScreen()`
  behind "Who is playing?". Both stay. The deck link is now read inside
  `firstScreen()`, after Who is playing?: the link stays in the address bar
  across a switch's reload, so the deck lands with the player who picked
  their badge (read before Who, a switch would have lost it).
- `src/meta/saveKeys.ts` (profiles and round 7's fix pass): the Ramadan and
  Eid "seen" key keeps round 7's new note (the newest few greetings) and
  profiles' `perPlayer` flag.

## Seams connected

- **Removing a player goes through the grown-ups gate.** main.ts plugs
  `askGrownUp()` into the players screen's `setGrownUpGate`. A grown-up holds
  3 s (or answers the sum); then the sheet removes with one tap. The finger
  lifting from the hold presses nothing under it (the gate's own guard).
- **The online switch.** Home's Play a friend (now the big button under
  Battle), Battle setup's Play online, invite links and the wake-up call to
  the game server all ask `onlineAllowed()`; the friends track built on the
  grown-ups track, so this was already wired. Checked again in the browser
  with the network log (below).
- **Hide friends' emotes** covers the new drawn emotes and the new cheer
  (wire id 7): the one place a friend's emote is shown checks the mute
  before the bubble and before its sound. A test pins it.
- **Play time with several players: each player's own.** The break
  reminder counts the play of the child in front of the screen. Kept per
  tablet, a child who just picked up the tablet would be told to rest
  because a sibling played for half an hour. So `cr-clone-play-clock` is
  now a `perPlayer` device key: a switch puts one child's count aside and
  brings the other's back. Ten minutes away is still a break, so a child
  who comes back later starts afresh. The grown-ups' minutes (Off, 20, 40,
  60) and the friend-games switch stay one setting for the tablet.
- **Load a save and its Undo behind the gate act on the player playing
  now**, and with two players or more the confirm says so ("Only this
  player's game changes."). A corner test pins it.
- **Profiles with round 7's Eid keepsake, gifts and wardrobe**: all are
  progress keys, so each player keeps their own; the gift conversion and
  the keepsake run on the live keys at each load (profiles' tests). The
  smoke below compares every progress key of the first player before and
  after a second player plays.
- **Start-up messages and Who is playing?**: at launch, Who is playing?
  holds the start-up messages (Ready to play offline, the new season) the
  way Home's sheets do, until a badge is picked; a switch or an add that
  fails lets them out at once, so its own message shows.
- **What's new** for this round, both editions, one screen, led by
  pictures: Play a friend from Home (Home's Battle and Play a friend
  buttons beside a drawn square code; left out while a grown-up has
  friend games off), Players on one tablet (two of the badges; "Add one in
  Me"), and a small tile, Load a save: in the Grown-ups corner (Load a
  save's picture with the corner's lock). The drawn emotes and the Music
  choice are found where they always were, so they are not announced.

## Fixed while integrating

- **Crew outfit mantle vs round 7's head covers.** Round 7's fix pass gave
  the Golden Age duchess a full head cover whose hem reaches 0.64 to each
  side, so round 8's outfit mantle (0.84) no longer showed its colour a
  clear 0.2 past every head piece. The mantle's lower edge now reaches
  0.88 (same pieces, same triangles).
- **Home on a short phone.** The full-width Play a friend button (friends)
  and rough-spots' short-phone block were written apart: at 320 x 640 the
  third quest went under the tab bar in the Golden Age at 115% and 130%.
  Under 720 px tall, Battle now keeps 54 px with a tighter line and Play a
  friend 44 px (no word smaller; Battle stays the bigger). Play a friend is
  a row now, so its icon keeps a small gap from its words.
- **What's new tests and fixtures.** Round 8 is now the newest update in
  both editions and only the newest shows, so three What's new tests and
  the Ramadan and Eid tests' fixture changed on purpose (the commits say
  which).
- **What's new on a 320 px phone.** With Load a save as a full row the
  Golden sheet scrolled at the biggest text; it is a small tile now. The
  little Battle button in the Play a friend picture took the row's pale
  line colour; its word is dark on gold now, as on Home.

## Numbers

- `npx tsc --noEmit` clean. Tests: 291 files, 4,188 tests, all passing
  (23cf772: 265 files, 3,866). Runs while the machine was at load 40 timed
  out in the slow rig-baking tests (rigBake, rigBudget; 20 s limit); they
  pass alone, take the same time on 23cf772, and pass in the full run above.
- `git diff 81b23b6 -- src/game` and `-- server` are empty; SIM_VERSION 3,
  PROTOCOL_VERSION 3, the relay and its messages untouched.
- `npm run build:all` (bytes; gzip -9 in brackets):

  | | 81b23b6 | 23cf772 | r8/integrate |
  |---|---|---|---|
  | dist (files) | 3,258,436 (29) | 3,289,764 (29) | 3,395,355 (30) |
  | JavaScript | 1,974,613 (621,337) | 2,002,796 (631,587) | 2,085,631 (661,048) |
  | CSS | 266,136 (52,402) | 269,281 (52,987) | 285,211 (55,493) |

  Against 23cf772: +105,591 bytes, of which JavaScript +82,835 (+29,461
  gzipped) and CSS +15,930; the new file is the grown-ups' privacy page.
  No `window.__cr` in the shipped bundle.
- perf:budget (`--matrix`), hook builds of 23cf772 and of this branch
  (render code as at the head) served by the production relay. Fight frame,
  draw calls / triangles, 23cf772 then r8:

  | | top level | lowest level |
  |---|---|---|
  | Classic 390x844@2 | 177 / 634,410 → 174 / 634,184 | 126 / 208,874 → 126 / 208,874 |
  | Classic 1440x900@1 | 180 / 659,514 → 178 / 659,326 | 130 / 229,418 → 130 / 229,566 |
  | Golden 390x844@2 | 197 / 656,506 → 199 / 660,378 | 147 / 225,948 → 147 / 225,986 |
  | Golden 1440x900@1 | 201 / 674,486 → 202 / 678,206 | 149 / 229,024 → 148 / 229,068 |

  Empty battles: the same calls; Golden triangles 2,040 to 4,440 fewer
  (round 7's brass bridge tops). Textures 70 or 71 at the top, 57 or 58 at
  the lowest. Every run within every gate (fight 450 calls, 850,000
  triangles, 110 textures; empty 220 calls, 300,000 triangles). The machine
  was shared and loaded (load average 30 to 46), so the runs used a scratch
  copy of the tool that waits longer for the battle to start; what it
  counts and its gates are the same.

## Production smoke

On the production relay (`NODE_ENV=production`), the shipped build, real
touch on phones, both editions unless said. No page error and no console
error in any run below. The returning-player runs and the phone tutorials
used the build of 315f521; the commits after it change only What's new
(checked again on the head) and notes. Everything else ran on the head.

- **A brand-new player**, the first screen to the end of the guided battle
  and Home, 390x844, 320x640 and 1024x768, both editions: the first lesson
  by tap, the rest by drag, the King's tap, the victory card, Home with no
  What's new over it (a new player never meets it), the first gift on the
  shelf, and the same after a reload. (The first tablet runs ran out of the
  smoke script's own 15 minutes on the loaded machine; run again with more
  time, both reached Home.)
- **A returning player from a real 81b23b6 save**, all six sizes and
  editions (390, 320 at the biggest text, 1024): no Who is playing? with one
  player; the round 8 What's new; the save becomes the first player with
  everything kept (the only keys that change are the ones a match left
  half-way changes on 81b23b6 too: it counts as a loss, 1,150 to 1,130
  trophies). A second player added from Me starts in the guided battle with
  0 trophies in the same edition, skips it, plays a bot battle (three cards
  placed by drag); Switch player brings the first back with every progress
  key exactly as it was, and the second player's game kept aside.
- **What's new**, both editions, 320x640, 390x844 and 1024x768 at all three
  text sizes: one screen, never scrolling, Got it in view, nothing under
  12 px: Play a friend from Home, Players on one tablet, and the small Load
  a save tile. With friend games off it shows the other two.
- **Settings** at 320x640 at the biggest text: Music (Full, Rhythm only,
  Off), Calm sound and the Grown-ups row inside the screen; nothing off its
  edges.
- **Home** with Battle and Play a friend, both editions, every text size:
  at 320x640 the three quests end above the tab bar (Golden at 130%: 548
  against 555); at 390x844 and 1024x768 they do with the Season over card
  too. No sideways scroll, nothing under 12 px.
- **Play a friend from Home**, 320x640 and 390x844: a Golden Age tablet
  taps Play a friend, then New friend game: the big code (word, number,
  Latin under it) and the QR; the QR read back from the screen's own pixels
  is the invite link with that code. A Classic page joins by typing the
  Latin code in small letters, a Golden page by the Arabic word and Arabic
  digits ("قطّة ١٧٦", "ذئب ٧٢٣", "باندا ٢١٨"). Each page woke the game
  server once. In the Classic-joins match both sides sent all five battle
  emotes, the new cheer last, and both screens painted the other's bubbles.
  The same at 390x844 and 1024x768 (rooms, QR, both ways of joining, the
  host's five emotes by real taps), but there the loaded test machine
  played so slowly that the guest's match ran past the relay's 12-minute
  limit with its clock still at 2:44: "This match expired" covered its tray
  and the rest of its emotes went by script. The relay and the match code
  are as on 81b23b6.
- **The waking-up wait**, both editions: with the relay's port closed, Play
  a friend then New friend game shows "Waking up the game server… this can
  take a minute." with its picture, Play the bot while you wait and Cancel;
  five tries while it is down, each wait longer (about 2, 3, 5 and 8 s);
  once the port opens again the next try gets a code, no tap needed.
- **The grown-ups gate and the friend-games switch**: a short press opens
  nothing; the 3 s hold opens the corner (About, Privacy, Friend games, Hide
  friends' emotes, Load a save, Problem report); friend games off: Home has
  no Play a friend, Battle setup has no Play online, an invite link opens
  no lobby and says "Friend games are off on this tablet.", and the network
  log shows no request to the game server at all (no wake-up, no socket);
  the sum: a wrong answer brings a new sum and a line, the right one typed in
  the edition's digits opens the corner; friend games on: Play a friend is
  back and its lobby wakes the server once. Golden Age 390x844 and
  1024x768 (the sum in Arabic words, answered in Arabic digits), Classic
  320x640 at the biggest text.
- **The break reminder**, staged on a hook build (41 minutes counted), both
  editions, 390x844 and 320x640 at the biggest text with reduced motion:
  nothing in the battle; on the results screen "Good time for a break?"
  with its picture, its X and both results buttons answer taps.
- **Rhythm only and Calm sound**, both editions, 390x844, 320x640 and a
  tablet: the Music row's three choices sit inside it; Rhythm only plays
  short drum tones only (no long notes) on the menu and in battle; Off plays
  none; Calm sound turns on, is kept, and sets the effects' low-pass to
  3.2 kHz; the battle tray holds the eleven drawn emotes (with the Crown Pass
  ones) inside the screen, and the bubble paints.
- **A friend match against the 81b23b6 build**, both ways round (an
  81b23b6 Classic page hosting this build's Golden page, then this build's
  Classic page hosting an 81b23b6 Golden page), on this build's relay: both
  matches start and stay in play with no out-of-sync; each side sends every
  emote in its tray by real taps. The 81b23b6 side shows the four it knows
  (as its emoji) and nothing for the new cheer; this build shows all of them
  drawn. No error on either page.
- **Offline after the first load**, both editions: the game's worker
  caches its files and the two reading fonts; with the relay stopped and the
  page offline, a reload brings Home, a card's info in the reading font,
  the Events list and Me with the players card.

## Open

- The player crest in the top bar and the lobby (the round 6 crests in
  `src/ui/icons.ts`) still has a five-point star emblem and a crescent
  emblem; round 7's notes put this to the owner. The new players' badges
  (`src/ui/playerCrests.ts`) have neither, and a guard reads them.
- The Season over card still scrolls at 320x640 (known from rough-spots).
- On 1024x768 and 390x844 the guest's emotes in a friend match were not
  seen by real taps, only because the loaded machine let the match expire
  first (see the smoke above); the 320x640 runs and the matches against
  81b23b6 went through cleanly. Worth one look on a real tablet pair.
- At 390x844 the break card sits under the results screen's two buttons
  until the child scrolls (the grown-ups track's layout); it is reachable
  and its X answers.

## Words for the family's Arabic reader (What's new, round 8)

- العب مع صديق من الرئيسية: "Play a friend from Home" (Home is الرئيسية, as
  elsewhere in the game).
- صديقك يصوّر الرمز وينضمّ.: "Your friend photographs the code and joins."
  (for "Your friend can scan the code."; يصوّر was picked over يمسح, which
  can read as "wipes").
- لاعبون على جهاز واحد: "Players on one tablet".
- لكل لاعب لعبته. أضف لاعبًا من قسم أنا.: "Each player has their own
  game. Add a player in Me."
- تحميل الحفظ: في ركن الكبار: "Load a save: in the Grown-ups corner".
- The tracks' own lists are in their notes (grownups.md, friends.md,
  profiles.md, emotes-sound.md).
