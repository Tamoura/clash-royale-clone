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
  `askGrownUp()` into the players screen's `setGrownUpGate`. (Since the fix
  pass: two sums in a row and no hold, then the sheet's own 2 s hold to
  remove; see below.) The finger lifting from a hold presses nothing under
  it (the gate's own guard).
- **The online switch.** Home's Play a friend (now the big button under
  Battle), Battle setup's Play online, invite links and the wake-up call to
  the game server all ask `onlineAllowed()`; the friends track built on the
  grown-ups track, so this was already wired. Checked again in the browser
  with the network log (below).
- **Hide friends' emotes** covers the new drawn emotes and the new cheer
  (wire id 7): the one place a friend's emote is shown checks the mute
  before the bubble and before its sound. A test pins it.
- **Play time with several players: each player's own.** (The fix pass
  also stops the page that switches from writing the old child's last
  minutes into the new child's clock before its reload.) The break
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

- (Fixed in the fix pass, below: the profile crest's star and crescent
  emblems, the Season over card on a short phone, and the break card under
  the results buttons at 390x844.)
- On 1024x768 and 390x844 the guest's emotes in a friend match were not
  seen by real taps, only because the loaded machine let the match expire
  first (see the smoke above); the 320x640 runs and the matches against
  81b23b6 went through cleanly. Worth one look on a real tablet pair.

## Fix pass (after the round 8 review)

Four reviews (a child's eye, engineering, privacy and safety, Arabic
words) sent 29 findings. Each was checked against the code and the
screens; all were real. Fixed on this branch in small commits after
d9f79b3; where the last word is the owner's or the family reader's, the
lists below say so. The track notes have the details.

**Players on one tablet** (profiles.md):
- After a switch the page writes no player's key until it reloads, so the
  old child's last minutes never land in the new child's break clock
  (also for a brand-new player).
- The last trophy battle's replay is each player's own: a sibling is never
  offered "Watch your last trophy battle" for someone else's battle.
- A test pins the launch settle of a battle left mid-way (charged to the
  child who played it, before any switch).
- Remove a player: two sums in a row to open it (no hold), then the
  sheet's own 2 s hold. The removed game is kept aside until the next
  removal, and the Grown-ups corner has "Bring back a player".

**Grown-ups** (grownups.md):
- The gate: the sum first, a plain outlined hold under "or". The privacy
  page and Remove a player ask two sums and have no hold.
- The privacy page opens from the second right answer, in the Golden Age
  at its Arabic half, with a title in both languages.
- The card and the page: every line names its subject; "in normal
  running" for the server (and the deploy guide's debug check: before
  other families play, only your own devices, delete LOG_LEVEL straight
  away); a save code holds the name typed in it; Share sends only the
  invite link; the helpful settings list Calm sound and the Music choice;
  the problem report sentence lists the players line.
- The break card is the first of the results lines, above the pinned
  buttons at 390x844.
- The minutes buttons have spoken labels ("20 minutes", «٢٠ دقيقةً»).

**Play a friend** (friends.md):
- The code and the whole QR are on screen as the code comes (320x640 at
  130% in the Golden Age, 1024x768), and the card comes to the top again
  once its pop ends (found by eye in this pass: its first line sat 21 to
  25 px above the screen).
- The calm "still waking up" card stands alone, its buttons in view.
- The four modes wrap at 320 px and the Golden title wraps.
- Start-up messages wait while the QR is up; Copy link's own answers.
- The system share menu is caught by the links-out test; the lobby's Share
  is listed there on purpose.
- The QR's mask choice is pinned by tests worked out by hand.

**Emotes and sound** (emotes-sound.md): the hands in the battle bubble in a
deeper tone with a heavier outline; Rhythm only in the menus with a soft
shaker pulse between the drum's strokes and a lower lift.

**Home** (rough-spots.md): on a phone under 720 px tall the quests come
before the Season over card while it waits.

**No star, no crescent**: the profile crests' star and crescent emblems are
a flower and a fish now (kept by number, so a child's pick stays); a test
reads all twelve. The results screen shows a heart and a crown where it
showed the star icon.

**Arabic words**: «أنا» held to «قسم» (and "Me." to "in" in English);
«تشكيلة كاملة» and «تشكيلة صحيحة»; the slider is «الموسيقى» again and the row
«نوع الموسيقى»; the five lines the reader flagged as translated (below).

### Numbers (fix pass)

- `npx tsc --noEmit` clean. Tests: 292 files, 4,219 tests, all passing on the head
  (d9f79b3: 291 files, 4,188; 23cf772: 265 files, 3,866). One run before
  it, at load 27, had two timing tests over their limits (a paste of
  400,000 characters at 1,046 ms against 1,000; a lane map painted in
  44 ms against 30) and a sheet's 60 ms focus timer firing after its test
  file ended; all three files pass alone, none changed in this pass, and
  the next full run was clean.
- `git diff 81b23b6 -- src/game` and `-- server` are empty; SIM_VERSION 3,
  PROTOCOL_VERSION 3, the relay and its messages untouched.
- `npm run build:all` (bytes; gzip -9 in brackets):

  | | 23cf772 | d9f79b3 (integration) | fix pass head |
  |---|---|---|---|
  | dist (files) | 3,289,764 (29) | 3,395,355 (30) | 3,401,769 (30) |
  | JavaScript | 2,002,796 (631,587) | 2,085,631 (661,048) | 2,090,823 (662,579) |
  | CSS | 269,281 (52,987) | 285,211 (55,493) | 285,809 (55,791) |

  The fix pass adds 6,414 bytes (JavaScript +5,192, +1,531 gzipped; CSS
  +598). No `window.__cr` in the shipped bundle.
- perf:budget (`--matrix`; the emote bubble is drawn in battle), a hook
  build of the head on the production relay, top and lowest graphics
  level. Fight frame, draw calls / triangles, 23cf772 then the fix pass:

  | | top level | lowest level |
  |---|---|---|
  | Classic 390x844@2 | 177 / 634,410 → 174 / 634,250 | 126 / 208,874 → 127 / 208,978 |
  | Classic 1440x900@1 | 180 / 659,514 → 179 / 659,466 | 130 / 229,418 → 129 / 229,498 |
  | Golden 390x844@2 | 197 / 656,506 → 196 / 660,282 | 147 / 225,948 → 148 / 226,090 |
  | Golden 1440x900@1 | 201 / 674,486 → 202 / 678,450 | 149 / 229,024 → 149 / 229,054 |

  Textures 70 or 71 at the top, 57 or 58 at the lowest, as before. Every
  run within every gate (fight 450 calls, 850,000 triangles, 110 textures;
  empty 220 calls, 300,000 triangles); the bubble is one canvas texture
  either way, so the hands' new colours cost nothing. The shared machine
  was at load 7 to 27.

### Checked by eye (fix pass)

Hook build of the head (DPR 1) on the production relay, both editions,
real touch; no page error in any run:

- The gate at 390x844 and 320x640 at 130%: the sum, "or", the plain hold;
  the corner; the minutes with their spoken labels; the privacy link's two
  sums ("Right! Now one more.", «صحيح! وبقي سؤال آخر.»), then the page in a
  new tab (the Golden Age at `#ar`, its Arabic half at the top).
- Two players at 390x844: Who is playing?, Me with the twelve crests (the
  flower and the fish, no star, no crescent), Remove a player (two sums,
  the sheet's lines, a 2.6 s hold removes), the corner's Bring back row
  with the badge, and one tap brings the player back (a new id, the same
  badge).
- Play a friend at 320x640 (115%, 130%) and 1024x768: the modes in two
  rows, the title whole, then New friend game: the code card and the whole
  QR inside the screen. With a relay port nobody answers, after 82 s the
  calm card alone with Try again, Play the bot and OK in view (320x640 at
  130%, 390x844).
- The break card on the results screen at 390x844 (first, above the two
  pinned buttons) and at 320x640 at 130% with reduced motion.
- Home at 320x640 (100%, 115%, 130%) and 390x844 with the Season over card:
  all three quests above the tab bar on the short phone.
- Settings' sound rows at 390x844 and 320x640 at 130%: «الموسيقى» on one
  line beside its slider, «نوع الموسيقى» over Full / Rhythm only / Off.
- What's new at 320x640 and 390x844, 100% and 130%: «قسم «أنا».» never
  split; "Me." no longer alone at 390x844 in Classic.
- A bot battle at 390x844: the wave and thumbs up in the bubble read as
  hands (zoomed shots).
- A friend's deck link: «تشكيلة كاملة! لديك كل بطاقاتها.».

### Still open, for the owner

- The lobby's Share stays with the child (it sends only the invite link,
  and parents are told); putting it behind the gate is the owner's call.
- The Grown-ups corner keeps its 3 s hold beside the sum (a parent with a
  child on their lap); the two doors that matter are sums only.
- الشعار (the profile crest) and الشارة (the player's badge) are near
  words; which to rename, or whether the badge should be the crest, is for
  the owner and the reader.
- Star pictures that are not emblems (the challenge stars, the Trail's
  ready star) stay on round 7's owner list.
- Rhythm only was judged by renders and numbers; nobody here can listen.
  In Classic its sample peaks are 1.7 dB over Full's (3.2 before), its
  loudness 5 LU under.
- At 320x640 with the biggest text and a gift on the results screen, the
  break card is one scroll down (the gift comes first).
- Seen in passing, from the friends track: at 320 px and 130% the lobby's
  four step labels break inside words ("Connecti ng").

### For the family's Arabic reader (fix pass)

New or changed: اطلب من أحد الكبار أن يفتح هذا. · اطلب من أحد الكبار أن يحلّ
مسألتين. · الإجابة غير صحيحة. إليك سؤالًا جديدًا. · صحيح! وبقي سؤال آخر. · أو ·
يمكن للكبار إعادته لاحقًا. · حتى إزالة لاعب آخر فقط. · أعِد لاعبًا · آخر لاعب
أُزيل من هذا الجهاز. · أعِده · عاد اللاعب! · اللعبة مجانية: بلا إعلانات ولا
شيء للشراء. · تعمل اللعبة دون إنترنت بعد الزيارة الأولى. · ولا يدوّنهما في
التشغيل المعتاد · فيتنافس الإخوة والأخوات بعدل. · يحمل رمز الحفظ اللعبة والاسم
المكتوب فيها. · ولا يرسل زر «مشاركة» إلا رابط الدعوة إلى المباراة. · وألوان
للفريقين تناسب عمى الألوان · وصوت هادئ، وموسيقى بالإيقاع فقط أو بلا موسيقى ·
the privacy page's problem report sentence (عدد اللاعبين على هذا الجهاز) ·
عند الإيقاف يختفي «العب مع صديق» ولا تتصل اللعبة بخادم المباريات. · في شاشة
النتيجة، وليس أثناء المعركة. · ٢٠ دقيقةً (spoken) · أضف لاعبًا من قسم «أنا». ·
تشكيلة كاملة! لديك كل بطاقاتها. · هذا الرمز لا يصنع تشكيلة صحيحة. · الموسيقى
(slider) · نوع الموسيقى (row) · درب الرايات: الخصوصية (tab title).

Still to settle (word choices, not errors): في هذا الجهاز (save sheet) and
على هذا الجهاز (corner, toasts, report) side by side; «أربعة لاعبين هو الحد
الأقصى.» (or «الحد الأقصى أربعة لاعبين.»); الشعار and الشارة; «وسام» for the
rosette; «رمز QR» with Latin QR; masculine address to every child; the
number words of the sum; the whole Arabic half of the privacy page (to
parents, كم).

## Words for the family's Arabic reader (What's new, round 8)

- العب مع صديق من الرئيسية: "Play a friend from Home" (Home is الرئيسية, as
  elsewhere in the game).
- صديقك يصوّر الرمز وينضمّ.: "Your friend photographs the code and joins."
  (for "Your friend can scan the code."; يصوّر was picked over يمسح, which
  can read as "wipes").
- لاعبون على جهاز واحد: "Players on one tablet".
- لكل لاعب لعبته. أضف لاعبًا من قسم «أنا».: "Each player has their own
  game. Add a player in Me." («أنا» quoted and held to قسم since the fix
  pass, so it never stands alone on a line)
- تحميل الحفظ: في ركن الكبار: "Load a save: in the Grown-ups corner".
- The tracks' own lists are in their notes (grownups.md, friends.md,
  profiles.md, emotes-sound.md).
