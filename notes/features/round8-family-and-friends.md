# Round 8: grown-ups, friends and family (2026-12-05)

Round 8 went onto the working branch as one merge: "Merge: round 8,
grown-ups, friends and family" merged `r8/integrate` (6bf30e1) onto
5ff2dc8, the published end of round 7 (its merge 67c7d57, its notes, and
one small fix to how a sheet moves focus). The merge had no conflicts.

Six ideas and the round 6 rough spots, named by their id and by what
players see. Five tracks built them, an integration step joined them and
wrote What's new, four reviews looked at the result and a fix pass
followed. Their notes have the detail:

- `grownups.md`: S51 (the Grown-ups corner, the grown-up check, the For
  grown-ups card, the privacy page, the friend-games switch, hiding
  friends' emotes, the break reminder).
- `friends.md`: S21 (Play a friend on Home, the big code and the square
  code to scan, a friend's deck by link) and S22 (waking the game server).
- `profiles.md`: S61 (players on one tablet).
- `emotes-sound.md`: S08 (drawn emotes) and S59 (the Music choice and Calm
  sound).
- `rough-spots.md`: the round 6 rough spots.
- `round8-integration.md`: how the five were joined, What's new, the fix
  pass after the reviews, and the reader's lists.

Nothing here changes what happens in a battle.

## What changed

### Play a friend from Home (S21)

- Home has a second big button, Play a friend (العب مع صديق), full width
  under Battle on phones and tablets. It shows only while a grown-up has
  friend games on.
- After New friend game the room code is very large. In the Golden Age it
  shows round 7's animal picture, the Arabic word and the digits, with the
  Latin code small underneath. Beside it is a square code (a QR code) of
  the same invite link that Copy link and Share send: at least 176 px on a
  phone, up to 260 px, with the line "Or your friend points their camera
  here." The game draws the square code itself; it never asks for the
  camera and nothing is fetched from outside.
- While the game waits for a friend, the You card, the mode row and the
  join box fold away, so the code and the whole square code are on screen
  at once, on a 320 px phone at the biggest text and on a tablet.
  Start-up messages wait while the square code is up.
- "Find a new game" after a friend game is now "New friend game" /
  «مباراة جديدة مع صديق», since it only ever opens the friends-only room.
- Share deck shows a square code of a deck link. Opening the link on
  another tablet asks first ("A friend's deck", the 8 cards, any not found
  yet, "Use in Deck 1" or "Not now"); nothing changes without a yes. The
  link sends nothing anywhere: the deck is inside it.
- A bug that was also live: after a friend game the result screen showed
  the friend's nickname twice, run together. It shows it once.

### Waking the game server (S22)

- Opening Play a friend sends one plain "are you awake?" request to the
  game server (at most once a minute, never at start-up, never with friend
  games off, never offline), so a sleeping free server starts waking
  while the child picks Create or Join.
- If the server is still asleep, the child sees a sun rising over a hill
  (still with less motion), "Waking up the game server… this can take a
  minute." and "The game keeps trying by itself." There is no red and no
  countdown. The game tries again after 2, 3, 5, 8 and 12 s, then every
  15 s, keeping the typed code, for about 75 s. "Play the bot while you
  wait" starts an ordinary bot battle; Cancel stops the tries.
- After that window a calm grey card says "The game server is still waking
  up." / "Try again in a minute. A grown-up can check the Wi-Fi." with Try
  again, Play the bot and OK, alone on the screen with its buttons in view.

### The Grown-ups corner (S51)

- Settings ends with a Grown-ups group (للكبار) and one row, Grown-ups
  corner (ركن الكبار). It opens a grown-up check: a sum in words (for
  example "What is twenty-three plus seven?" or «كم يساوي ثلاثة وعشرون
  زائد سبعة؟»), answered in 123, ١٢٣ or ۱۲۳, or, under "or", a plain
  outlined button held for 3 seconds. A wrong answer brings a new sum; it
  never locks and there is no wait. Before an edition is picked every line
  shows in both languages.
- The two doors with a lasting or outside effect ask two sums in a row and
  have no hold: removing a player, and the privacy page.
- Inside the corner: About (the For grown-ups card and the privacy page),
  Friend games (the friend-games switch and Hide friends' emotes), Play
  time (the break reminder: Off, 20, 40 or 60 minutes), Saves (Load a save,
  and Undo or Redo the last load while there is one), Bring back a player
  (after a removal), Help (the problem report), and a contact line only
  when one is set. Later rounds add their switches here (read-aloud, the
  Helper) through one seam.
- Load a save, its Undo and Redo, and the problem report moved behind the
  check. Copy my save code, Save to a file and Replay the tutorial stay
  with the child. The iPhone Home Screen hint's "Load my save" goes
  through the check too.
- The For grown-ups card is one screen (two columns on tablets): the game
  is free with no ads and nothing to buy; it works offline after the first
  visit (friend games need the internet); how to back up and where to load
  back; what the friend-games server sees ("in normal running" it keeps
  the internet address and the match in memory a short time and writes
  neither down; nothing about the child is stored; online games ignore
  card levels); friends join only by the game's code and the host lets
  them in, under a made-up nickname; progress, settings and play time stay
  on the tablet, a save code (which holds the game and the name typed in
  it) or a problem report leaves only when copied, and Share sends only
  the invite link; and the settings that help every child (bigger text,
  colour-blind team colours, less motion, left-handed play, reading fonts,
  music and effects volumes, Calm sound, music as rhythm only or off, card
  tips on request, and in Arabic also the Numbers choice).
- The privacy page (`privacy.html`) says the same in English and then in
  Arabic, with no scripts and no outside links. It opens in a new tab from
  the corner only; in the Golden Age it opens at its Arabic half and its
  title is in both languages. Offline, the corner says the For grown-ups
  card holds the same words.
- Friend games (on by default). Off: Home has no Play a friend, Battle
  setup no Play online, an invite link opens no room and says "Friend
  games are off on this tablet." for a few seconds, the tutorial's invite
  offer and the edition gate's Joining line are hidden, and the game sends
  nothing at all to the game server (no wake-up, no socket). Switching it
  off closes an open room at once.
- Hide friends' emotes (off by default): the other player's emotes do not
  show or sound in any friend game, the new cheer included; your own
  still do.
- The break reminder (on, 40 minutes by default). Play time is counted on
  this tablet only and is each player's own: hidden time never counts,
  menus left alone 3 minutes stop counting, a battle always counts, and 10
  minutes without play is a break that starts the count again. After the
  chosen time the next results screen, never a battle and never a watched
  replay, gets a small card: a drawn glass, hill and sun, "Good time for a
  break?" / «ما رأيك في استراحة قصيرة؟», "Stand up, have a drink, rest your
  eyes." and one X. No clock and no numbers. It is the first of the
  results lines, above the pinned buttons.
- Every way out of the game was checked: the privacy page (behind the
  check) is the only page link; the save file is a download made on the
  tablet; the room's Share opens the tablet's own share menu with the
  invite link only. A test fails on any new way out.

### Players on one tablet (S61)

- Up to four players share a tablet, each with their own game and a drawn
  badge (kite, flower, banner, lion, falcon, palm, boat, drum, each on its
  own colour; no faces, no writing, no stars or crescents).
- With one player nothing changes: the game opens straight to Home and
  writes nothing new. The first time a second player is added, today's
  game becomes player one, kept whole.
- "Who is playing?" (مَن يلعب؟) shows at launch when there are two players
  or more, and again on Home after 20 minutes away. Tapping your own badge
  goes straight on; another badge switches (the page reloads under the
  splash, like an edition change).
- Me has a Players card: Playing now, Switch player, Add a player, Change
  badge and Remove a player. A new player starts fresh in the tablet's
  edition with the guided battle.
- Each player keeps their own progress, Undo copy, battle help, Welcome
  back, What's new seen, the Ramadan and Eid greeting seen, last trophy
  battle (Watch your last trophy battle), play time for the break
  reminder, typed name, profile crest, nickname and Left-handed. The
  tablet keeps one set of volumes, graphics, text size, colours, Numbers,
  card tips, the Sparks hint, Seasonal decorations, the Music choice, Calm
  sound and the grown-ups' switches.
- A save code carries only the player who made it, and loading one changes
  only the player playing now; with two players or more the confirm says
  so. Each player has their own Undo copy.
- Remove a player is for grown-ups: two sums, then a 2 s hold on Remove;
  the player playing now is never offered; Copy their save code comes
  first. The removed game is kept aside until the next removal, and the
  corner has Bring back a player.
- Another open tab of the game reloads into the new player after a switch,
  and a tab left behind refuses to write. After a switch the switching tab
  itself writes nothing more before its reload, so one child's last
  minutes never land in another's break clock.
- The problem report adds one line with the number of players.

### Drawn emotes (S08)

- Battle emotes are drawn pictures in the game's own inked style, no
  longer the tablet's emoji: wave, thumbs up, wow (a burst of four-pointed
  sparkles), heart, and a new fifth, cheer (a banner held high, "Let's
  go!" / «هيّا!»). The Golden Age has its own tints (teal cuffs with a gold
  band, a teal banner with a saffron stripe on a brass pole); skin is one
  warm tone in both editions. No faces anywhere: the crying, laughing and
  angry faces are retired.
- In the battle bubble the hands have a deeper skin tone and a heavier
  outline, so they read as hands on a phone.
- Each emote has its own tiny, soft sound, quieter than the old pop.
- The six Crown Pass emotes are redrawn in the same style and keep their
  ids, so any already won stay won: crown, clapping, kite (was fire),
  rosette (was muscle), sunshine (the star, drawn as a sun) and good game.
  Each has a name in both languages for screen readers and the claim line.
- With six or more emotes the battle tray wraps into rows and stays on
  the screen.
- The bot never sends cheer. A tablet still on the previous build shows
  its four known emotes and nothing for cheer, and keeps playing.

### Music choice and Calm sound (S59)

- Settings, Sound has a Music row (in Arabic «نوع الموسيقى»): Full, Rhythm
  only, Off, each with one plain line. Rhythm only plays just the drum
  parts, with a soft shaker pulse between the strokes in the menus; Off
  plays no music. Sound effects stay on in every choice.
- Calm sound (off by default): effects softer and duller, no crowd cheers
  or groans, gentle drums.
- The Classic menu tune gained a light hand drum and shaker line.
- The old Music slider is "Music volume" in English and stays «الموسيقى» in
  Arabic.

### Round 6 rough spots

- Home on a short phone: on phones under 720 px tall the Battle tab packs a
  little tighter (no text smaller, every Collect button 44 px tall), so all
  three quests show at 320x640 at every text size in both editions; while
  the Season over card waits, the quests come before it on short phones.
- The Season over card is compact: trophy, title and Collect on one row,
  the reward lines across the full width below.
- Crew outfits show in battle: a bug dropped the outfit, so crews always
  fought in their usual clothes. Each outfit now also gets a wide mantle in
  its colour, read from the battle camera as a ring of green, teal or
  purple.
- The camp folding up (the Classic Bone Camp and the Golden Age tent)
  throws big canvas scraps with an ink rim and stitches, some in the
  camp's own accent cloth, readable on sand.
- Start-up messages wait while What's new, Welcome back or a greeting is
  open, and while Who is playing? is up, then show for their full time.
- Settings at 320 px: the volume values stay on the sheet and choice rows
  wrap instead of spilling.

### No stars, no crescents

- The profile crests' star and crescent emblems are now a flower and a
  fish, kept by number so a child's pick stays. The results screen shows a
  heart and a crown where it showed a star.

### What's new

- One screen, both editions, led by pictures: Play a friend from Home,
  Players on one tablet ("Add a player in Me"), and a small tile, Load a
  save: in the Grown-ups corner. With friend games off the first item is
  left out.

## What stayed the same

- The battle: `git diff 81b23b6 -- src/game` is empty. SIM_VERSION 3,
  PROTOCOL_VERSION 3.
- The relay and its messages: `git diff 81b23b6 -- server` is empty. The
  wake-up is a plain request to the relay's existing `/healthz`, and the
  cheer uses a free emote id the relay already accepts. Friend games
  between this build and 81b23b6 work both ways.
- Card ids, every cr-clone-* key, cache names and data-edition. New keys
  are all device class (never in a save code), registered in
  `src/meta/saveKeys.ts`: cr-clone-grown-ups, cr-clone-play-clock (each
  player's own), cr-clone-players, cr-clone-player-saves,
  cr-clone-player-removed, and cr-clone-player-picked (the visit's answer,
  kept only for the visit). The Music choice and Calm sound are fields of
  the existing settings key. cr-clone-replay is now each player's own.
- A save from 81b23b6 opens as before, with nothing written for players
  until a second one is added.
- No new npm dependency; nothing is fetched from outside at run time.

## How it was checked

On the merge, in the main checkout after `npm ci`:

- `npx tsc --noEmit`: clean. `npm audit`: 0 vulnerabilities.
- `npx vitest run`: 293 files, 4,220 tests, all passing (23cf772, where
  round 8 started: 265 files, 3,866 tests). The guard tests (i18n lint,
  no emoji, old names, ornaments, text size, words per line, deck words,
  Arabic wording, numbers choice, save keys, links out, the online-switch
  source guard) are inside that run.
- `git diff 81b23b6 -- src/game` and `-- server`: empty. SIM_VERSION 3,
  PROTOCOL_VERSION 3.
- `npm run build:all` (bytes; gzip -9 in brackets). No `window.__cr` in the
  shipped bundle.

  | | 81b23b6 | 23cf772 | round 8 |
  |---|---|---|---|
  | dist (files) | 3,258,465 (29) | 3,289,764 (29) | 3,401,799 (30) |
  | JavaScript | 1,974,642 (621,348) | 2,002,796 (631,574) | 2,090,853 (662,572) |
  | CSS | 266,136 (52,402) | 269,281 (52,987) | 285,809 (55,791) |

  Against 23cf772: +112,035 bytes (JavaScript +88,057, +30,998 gzipped;
  CSS +16,528). The new file is the privacy page.
- `npm run perf:budget` (`--matrix`), hook builds of this merge and of
  23cf772 served by the production relay, both editions, top and lowest
  graphics level. Empty battle / 12-card fight, draw calls and triangles,
  23cf772 then round 8:

  | | top level | lowest level |
  |---|---|---|
  | Classic 390x844@2 | 98 / 251,234, 175 / 634,386 → 96 / 251,210, 174 / 634,254 | 65 / 107,053, 126 / 208,874 → 67 / 107,077, 128 / 209,046 |
  | Classic 1440x900@1 | 102 / 276,302, 180 / 659,534 → 102 / 276,302, 180 / 659,346 | 69 / 127,597, 129 / 229,498 → the same |
  | Golden 390x844@2 | 105 / 254,582, 195 / 656,310 → 105 / 250,142, 195 / 660,154 | 72 / 110,149, 147 / 225,956 → 74 / 108,133, 148 / 226,090 |
  | Golden 1440x900@1 | 111 / 272,762, 201 / 674,486 → 111 / 268,322, 200 / 678,196 | 76 / 113,241, 151 / 229,196 → 76 / 111,201, 149 / 229,054 |

  Textures 70 or 71 at the top, 57 or 58 at the lowest, as before. All 16
  runs of each build are within every gate (fight 450 calls, 850,000
  triangles, 110 textures; empty 220 calls, 300,000 triangles).

Production smoke on the production relay (the shipped build; real touch
on phones and tablets, the mouse at 1440 and in one tablet tutorial), both
editions, no page error and no console error in any run:

- **A brand-new player** from the edition gate through the whole guided
  battle to Home, at 390x844 and 1024x768 in Classic and at 320x640 and
  1024x768 in the Golden Age: every lesson, the victory card, Home with no
  What's new over it, the first gift on the shelf, the same after a reload.
- **A returning player from a real 81b23b6 save**, Golden Age 390x844,
  Classic 1024x768 and both editions at 320x640 with the biggest text: no
  Who is playing? with one player; round 8's What's new on one screen (Play
  a friend, Players, the Load a save tile); the save's own keys kept. The
  only keys that change are gold, trophies and the season best, because the
  save had left a match half-way; opening the same save on 81b23b6 changes
  exactly those three keys the same way.
- **A second player** added from Me (a badge, Let's play!) starts in the
  guided battle with 0 trophies in the same edition, skips it, plays a bot
  battle with three cards placed by drag; Switch player brings the first
  player back with every progress key exactly as before (the last trophy
  battle's replay included), and the second player's game kept aside.
- **Play a friend from Home** (390x844): a Golden page creates the room;
  the square code, read back from the screen's own pixels, is the invite
  link; a Classic page joins by typing the Latin code; another Golden page
  joins by the Arabic word and Arabic digits. Each page wakes the server
  once. In the first match all five emotes, cheer last, went both ways by
  real taps and both canvases drew the other side's bubbles; both stayed in
  play.
- **Against an 81b23b6 build**, both ways round (an 81b23b6 host with a
  round 8 guest, and a round 8 host at 1440 with an 81b23b6 guest at 320):
  both start and stay in play with the clocks moving together; every emote
  sent by real taps; the 81b23b6 side shows its four emotes as emoji and
  nothing for cheer; round 8 draws all of them.
- **The waking-up wait** against a relay port that is closed after Home
  loads and opened again 20 s later, both editions, with and without
  reduced motion: the sun picture, the two lines, Play the bot and Cancel;
  tries at about 1, 3, 6, 11 and 19 s, and the 31 s try gets a code. Left
  closed at 320x640: nine tries, then at about 78 s the calm card alone
  with Try again, Play the bot and OK, the typed code kept (LION498, «أسد
  ٤٩٨»); Try again starts over, Cancel and Play the bot stop the tries.
- **The grown-ups check and the friend-games switch**, Golden Age 390x844
  and 1024x768 and Classic 320x640 at the biggest text: a short press opens
  nothing, a 3 s hold opens the corner, a wrong sum brings a new sum and a
  line, the right one (typed in Arabic digits in the Golden Age) opens it.
  With friend games off: no Play a friend, Battle setup lists only Edit
  deck, an invite link opens no room and shows the note (also when What's
  new is up first: the note waits and shows after Got it), and the network
  log has no wake-up and no socket at all. Switched on again, Play a friend
  opens the room and wakes the server once.
- **For grown-ups and the privacy page**, Golden Age 390x844 and Classic
  320x640: the gate puts the sum first and a plain hold (no picture) under
  "or"; the card's seven lines fit with no scrolling and close back to the
  corner; Privacy page asks two sums and has no hold, then opens a new tab
  at `privacy.html` (Golden Age: `privacy.html#ar`, its Arabic half at the
  top) titled in both languages, with no scripts and no links.
- **The break reminder** staged on a hook build (41 minutes counted), both
  editions, 390x844 and 320x640 at the biggest text with reduced motion:
  nothing during the battle; on the results screen the card, both results
  buttons and its X answer taps; the X removes it and the count starts
  again.
- **Rhythm only and Calm sound**, Golden Age 390x844 and Classic 320x640:
  the three choices sit inside their row; after a real tap, Full plays 90
  to 122 tones with long melody notes, Rhythm only 5 to 11 short drum tones
  and no long notes in the menu, and in battle only drum skins ring long;
  Off plays nothing. Calm sound is kept and sets the effects' 3.2 kHz
  low-pass. The battle tray holds all eleven emotes inside the screen.
- **Offline after the first load**, both editions: the worker caches 27
  files and both reading fonts; with the relay stopped a reload brings
  Home, the Trail's modes and Me with the players card.
- Settings at 320x640 with the biggest text: Music, Calm sound and the
  Grown-ups row inside the screen, nothing off its edges; Home has no
  sideways scroll and no text under 12 px.

The machine was shared with other work (load 5 to 33). Two runs needed a
second go for that reason only: a tablet tutorial that ran out of its own
15-minute budget (it passed with 30), and the round 8 host / 81b23b6 guest
match, whose clocks stood still for 8 s under the heaviest load and moved
together over 30 s on the rerun.

Owner pictures at DPR 2, before (23cf772) and after, with one plain
caption each, are in the round's scratch folder `r8/owner-shots`
(`captions.txt` lists them).

## Still open

- For the owner: whether the room's Share goes behind the grown-up check;
  whether the corner keeps its 3 s hold beside the sum; the contact line
  (`GROWN_UPS_CONTACT` is empty); whether the profile crest (الشعار) or the
  player badge (الشارة) is renamed, or the badge becomes the crest.
- The privacy page is not kept for offline use; offline, the corner points
  to the For grown-ups card.
- Rhythm only was judged from renders and numbers, not by ear; in Classic
  its peaks are 1.7 dB over Full's.
- At 320x640 with the biggest text and a gift on the results screen, the
  break card is one scroll down.
- At 320 px and the biggest text the room's four step labels break inside
  words (older than this round).
- On 320 and 360 px phones a child with every Crown Pass emote opens a
  three-row tray that covers their own King's health number until a
  picture is picked.
- Bring back a player keeps only the last removed player.
- Who is playing? does not show on a tablet that keeps the game open for
  days without hiding it; Switch player on Me is always there.
- A tab of an older build in the very middle of saving a battle during a
  switch could still add that battle's gold to the new player; tabs of this
  build refuse the write.
- The square code was read by two decoders from screen pixels, not by a
  real camera; and a friend match on two real tablets is worth one look.
- Star pictures that are not emblems (the challenge stars, the Trail's
  ready star) stay on round 7's owner list.
- The empty battle on the 2100-trophy arena in Classic at 1440x900, top
  level, is over the 300,000-triangle gate on 23cf772 already (the arena,
  not this round); the standard matrix is within every gate.
- Round 9's results music will need its own Rhythm only and Calm versions
  (`styleParts`, `RHYTHM_LIFT`, `CALM` in `src/audio/music.ts`).

## Choices made for the owner (easy to change)

- **The fifth emote** is cheer: a banner held high, "Let's go!" /
  «هيّا!», on the free wire id 7; the bot never sends it
  (`src/ui/emotes.ts`, `src/ui/emoteArt.ts`). The crying, laughing and
  angry faces are retired; wow is a burst of four-pointed sparkles.
- **The Crown Pass emotes** keep their ids, so ones already won stay won:
  fire is drawn as a kite, muscle as a rosette, star as a sun named
  "Sunshine" (the game draws no stars). Crown, clapping and good game are
  redrawn as themselves (`PASS_EMOTES` in `src/meta/pass.ts`).
- **At most four players** on a tablet (`MAX_PLAYERS` in
  `src/meta/players.ts`): four big badges fit a 320 px phone two by two.
  Eight badges; today's player becomes the kite.
- **Each player's own:** every progress key, the Undo copy, battle help,
  Welcome back's last visit, What's new seen, the greeting seen, the last
  trophy battle, play time, the typed name, profile crest, nickname and
  Left-handed. **The tablet's:** volumes, graphics, text size, colours,
  Numbers, card tips, the Sparks hint, Seasonal decorations, the Music
  choice, Calm sound and the grown-ups' switches. The edition is each
  player's; a new player starts in the tablet's current one.
  (`perPlayer` in `src/meta/saveKeys.ts`, `PLAYER_PREFS` in
  `src/meta/players.ts`.)
- **Who is playing?** asks once per visit and again on Home after 20
  minutes away (`WHO_AGAIN_AFTER_MS`); switching reloads the page under
  the splash, the simplest safe way.
- **The break reminder** is on, at 40 minutes, with Off, 20, 40 and 60
  (`BREAK_CHOICES` and the defaults in `src/app/grownUps.ts`); 10 minutes
  without play counts as a break, menus left alone 3 minutes stop counting
  (`src/app/playClock.ts`). It is the first results line, above the
  buttons.
- **The grown-up check:** a sum in words first (first number 21 to 39,
  never a round ten; second 3 to 9 or 13 to 19, so the Arabic words keep
  the same endings), answered in any digits, with a plain outlined 3 s
  hold under "or" for a parent with a child on their lap. It never locks.
  Removing a player and the privacy page ask two sums and have no hold.
  (`src/ui/grownUpGate.ts`.)
- **Friend games** default to on; friends' emotes to shown. The lobby's
  Share stays with the child (it sends only the invite link, and parents
  are told so); putting it behind the check is the owner's call. Copy my
  save code and Save to a file stay with the child; only loading moved.
- **The contact line**: `GROWN_UPS_CONTACT` in `src/app/contact.ts` is
  empty, so no contact shows in the corner, the card or the privacy page.
  Set it to the address parents should write to and rebuild; it is filled
  into the privacy page at build time and escaped.
- **The square code** uses error correction level M (bigger squares at the
  same size); on a phone it is 52% of the width, at least 176 px, up to
  260 px in the room and 240 px on the deck's share sheet.
- **The waking wait** lasts about 75 s, with tries after 2, 3, 5, 8 and
  12 s and then every 15 s; at most one wake-up request a minute
  (`src/match/wakeUp.ts`). "Play the bot while you wait" starts an
  ordinary bot battle with the saved deck.
- **A friend's deck link** is not hidden by the friend-games switch, since
  it sends nothing anywhere; it goes into the active deck slot after a yes.
- **Music:** Rhythm only lifts the drums (menus 3.5 times with a soft
  shaker pulse, battle 1.2 times); Calm sound is effects about 4.5 dB
  softer with a 3.2 kHz low-pass, gentle drums and no crowd
  (`RHYTHM_LIFT`, `CALM` in `src/audio/music.ts`). The Classic menu's new
  drum line also plays under Full.
- **Outfits in battle** show as a wide mantle in the outfit's colour; hood,
  cape and headgear keep the team colour.
- **Profile crests:** the star and crescent emblems became a flower and a
  fish. Whether الشعار (the profile crest) or الشارة (the player badge)
  should be renamed, or the badge become the crest, is for the owner and
  the reader.

## For the family's Arabic reader

Every Arabic word in this round is best effort. The full lists, with
English, are in `grownups.md`, `friends.md`, `profiles.md`,
`emotes-sound.md` and `round8-integration.md`; this is the whole set in
one place.

**The grown-up check and the corner.** للكبار · ركن الكبار · اطلب من أحد
الكبار فتحه. · اطلب من أحد الكبار أن يفتح هذا. · اطلب من أحد الكبار أن يحلّ
مسألتين. · كم يساوي ثلاثة وعشرون زائد سبعة؟ (the counting words واحد … تسعة،
ثلاثة عشر … تسعة عشر، عشرون، ثلاثون, and compounds such as واحد وثلاثون) ·
الجواب · تأكيد · الإجابة غير صحيحة. إليك سؤالًا جديدًا. · صحيح! وبقي سؤال
آخر. · أو · اضغط مطولًا لمدة ٣ ثوانٍ · واصل الضغط… · عن هذه اللعبة · معلومات
للكبار · مجانية، دون إنترنت، النسخ الاحتياطي، مباريات الأصدقاء · صفحة
الخصوصية · تُفتح خارج اللعبة · صفحة الخصوصية تحتاج إلى الإنترنت. وفي
«معلومات للكبار» الكلام نفسه. · مباريات الأصدقاء · عند الإيقاف يختفي «العب مع
صديق» ولا تتصل اللعبة بخادم المباريات. · إخفاء تعابير الأصدقاء · في كل مباراة
مع صديق. · وقت اللعب · تذكير بالاستراحة · يُحسب وقت اللعب على هذا الجهاز
فقط. · في شاشة النتيجة، وليس أثناء المعركة. · بلا تذكير. · ٢٠ د / ٤٠ د / ٦٠ د
(spoken «٢٠ دقيقةً»; whether the buttons show the whole word is the
reader's call) · الحفظ · المساعدة · لأي سؤال أو ملاحظة، راسلونا على: ·
مباريات الأصدقاء متوقفة على هذا الجهاز. · ما رأيك في استراحة قصيرة؟ · قم
وتحرّك، واشرب ماءً، وأرِح عينيك. · إغلاق.

**The For grown-ups card and the privacy page** (to parents, in the plural
كم): the seven lines in `src/ui/grownUpsWords.ts`, which the privacy page
repeats (اللعبة مجانية … · تعمل اللعبة دون إنترنت … · النسخ الاحتياطي … ·
تمرّ حركات مباريات الأصدقاء … ولا يدوّنهما في التشغيل المعتاد … فيتنافس
الإخوة والأخوات بعدل. · ينضم الأصدقاء فقط برمز مباراتكم … ولا يرسل زر
«مشاركة» إلا رابط الدعوة إلى المباراة. · يبقى التقدّم … يحمل رمز الحفظ اللعبة
والاسم المكتوب فيها. · لكل طفل: … وألوان للفريقين تناسب عمى الألوان …),
the whole Arabic half of `public/privacy.html`, and its title درب الرايات:
الخصوصية. The save code sheet: في الجهاز الآخر يفتح أحد الكبار الإعدادات، ثم
«ركن الكبار»، ثم حمّل حفظًا.

**Play a friend.** العب مع صديق · مباراة جديدة مع صديق (was ابحث عن مباراة
جديدة, which sounds like strangers) · أو يوجّه صديقك كاميرا جهازه إلى هنا. ·
رمز QR للانضمام إلى هذه المباراة · رمز QR لهذه التشكيلة (Latin QR inside the
Arabic) · تشكيلة من صديق · تشكيلة كاملة! لديك كل بطاقاتها. · هذا الرمز لا يصنع
تشكيلة صحيحة. · هل تستخدمها في تشكيلة ١؟ ستتغيّر بطاقاتها إلى هذه. · استخدمها
في تشكيلة ١ · ليس الآن · جارٍ إيقاظ خادم اللعبة… قد يستغرق هذا دقيقة. · تواصل
اللعبة المحاولة وحدها. · العب ضد الروبوت وأنت تنتظر · ما زال خادم اللعبة
يستيقظ. · حاول مجددًا بعد دقيقة. ويمكن لأحد الكبار أن يتفقّد الواي فاي.

**Players.** مَن يلعب؟ (with its fatha) · لاعب جديد · اختر شارتك. · يبدأ
اللاعب الجديد من البداية. · هيا نلعب! · رجوع · اللاعبون · يلعب الآن · بدّل
اللاعب · أضف لاعبًا · غيّر الشارة · أزل لاعبًا · إزالة لاعب · تتشاركون هذا
الجهاز؟ لكل لاعب لعبته الخاصة. · أربعة لاعبين هو الحد الأقصى. (or الحد
الأقصى أربعة لاعبين.) · هذه الشارة للاعب آخر. · أي لاعب تريد إزالته؟ · يمكن
للكبار إعادته لاحقًا. · حتى إزالة لاعب آخر فقط. · انسخ رمز حفظه أولًا للاحتفاظ
بها. · انسخ رمز حفظه · اضغط مطولًا للإزالة · إزالة · أُزيل اللاعب. · أعِد
لاعبًا · آخر لاعب أُزيل من هذا الجهاز. · أعِده · عاد اللاعب! · احتفظ بهذا
الرمز. حمّله لاحقًا لتعود هذه اللعبة. · تتغيّر لعبة هذا اللاعب فقط. · عدد
اللاعبين على هذا الجهاز: ٢ · يلعب الآن: صقر · صقر، الكؤوس: ٠ · the badge
names طائرة ورقية، زهرة، راية، أسد، صقر، نخلة، قارب، طبل. The remove lines
use the usual masculine for a child of either kind (لعبته، حفظه), as does
every line that speaks to the child (اختر شارتك، قم وتحرّك).

**Emotes and sound.** هيّا! · تاج · تصفيق · طائرة ورقية · وسام (or شارة, or
وردة الفوز, for a prize rosette?) · شمس · مباراة جميلة! · تعبير جديد: … ·
نوع الموسيقى · كاملة / اللحن مع الطبول · الإيقاع فقط / الطبول وحدها بلا لحن ·
إيقاف / بلا موسيقى. تبقى المؤثرات. · الموسيقى (the volume slider) · صوت هادئ /
أصوات أنعم وطبول هادئة بلا هتاف.

**What's new.** العب مع صديق من الرئيسية · صديقك يصوّر الرمز وينضمّ. (يصوّر
rather than يمسح, which can read as "wipes") · لاعبون على جهاز واحد · لكل لاعب
لعبته. أضف لاعبًا من قسم «أنا». (held together so «أنا» never stands alone) ·
تحميل الحفظ: في ركن الكبار.

**Still to settle (word choices, not errors).** في هذا الجهاز (the save
sheet) beside على هذا الجهاز (the corner, the messages, the report);
الشعار (profile crest) beside الشارة (player badge); عنوان الإنترنت الخاص
بكم; «رمز QR» with Latin letters.
