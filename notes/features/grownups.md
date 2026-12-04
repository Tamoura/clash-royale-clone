# Round 8: the Grown-ups corner (S51)

Track "grownups", built on round 7's integration commit (23cf772) in
parallel with the rest of round 8. Nothing here changes a battle:
`git diff 81b23b6 -- src/game server` is empty, SIM_VERSION and
PROTOCOL_VERSION stay 3, and the relay and its messages are unchanged.

## What changed for children and parents

**A Grown-ups corner in Settings.** Settings has a new last group,
"Grown-ups" (للكبار), with one row, "Grown-ups corner" (ركن الكبار), under
the line "Ask a grown-up to open it." Tapping it closes Settings and opens
the grown-up gate; once a grown-up is through, the corner opens. Closing the
gate without passing it brings Settings back.

**The grown-up gate** (one piece, `askGrownUp()` in `src/ui/grownUpGate.ts`).
Two ways through, either is enough:

- hold a big button for 3 seconds (letting go early starts it again; a plain
  tap does nothing; Space or Enter held on a keyboard works too);
- answer a sum written in words, "What is twenty-three plus seven?" (in the
  Golden Age "كم يساوي ثلاثة وعشرون زائد سبعة؟"), typed in 123 or ١٢٣.

It is a slow-down, never a lock: no counting of tries, no waiting, and a
wrong answer just brings a new sum ("Not quite. Here is a new one."). The
first number is 21 to 39 (never a round ten), the second 3 to 9 or 13 to 19:
those Arabic words keep the same ending wherever they stand. Before an
edition is picked (the iPhone Home Screen hint can come up over the edition
gate) every line reads in English and Arabic. The fill on the button is
drawn from script; with reduced motion it moves in three steps, one a second.

When the hold passes, the finger is still on the glass, and the corner (or
the Load a save sheet) opens under it. Lifting it must not press what is
there: from the pass until 0.6 seconds after the lift, a click is caught
before anything sees it, and so are a held key's repeats (the same for
Enter held in the answer box). The browser check found this: after the
long touch the browser sent a click, and in the Golden Age at 320 wide it
landed on a corner row and closed the corner. The guard never waits longer than 15
seconds for a lift it does not hear.

**Inside the corner:**

- About this game: the "For grown-ups" card, and the privacy page.
- Friend games: a switch (on by default), and "Hide friends' emotes"
  (off by default).
- Play time: the break reminder, Off / 20 / 40 / 60 minutes (40 by default).
- Saves: Load a save, and Undo (or Redo) the last load while a backup exists.
- Help: the Problem report.
- A contact line, only once one is set (see Owner choices).

Other features can add rows (`registerGrownUpRows`), so the read-aloud and
Helper switches of later rounds have a place.

**What moved, what stayed.** Load a save, its Undo or Redo, and the Problem
report left the child's Settings for the corner. Making a backup stays where
the child can reach it: Backup & move keeps "Copy my save code" and "Save to
a file". The Replay the tutorial row stays in Help (it only restarts the
lesson). The save code sheet now says "a grown-up opens Settings, then
Grown-ups corner, then Load a save". The iPhone Home Screen game's "Played
in Safari before?" hint still has its big "Load my save" button: one tap,
the gate (hold 3 seconds), and the Load a save sheet, nothing in between.
Round 7's Numbers and Seasonal decorations rows stay where they were.

**The "For grown-ups" card** (one screen, English or Arabic by edition):

1. Free, with no ads and nothing to buy.
2. Works without the internet after the first visit. Friend games need the
   internet.
3. How to back up a save, and where to load it back.
4. Friend games and the game server (below).
5. Friends only by game code; the player who made the game says who comes
   in; friends see a made-up nickname, never the name the child typed.
6. Progress, settings and play time stay on this tablet and are never sent
   anywhere; a save code or problem report leaves only when you copy it.
7. The settings that help: bigger text, colour-blind team colours, less
   motion, a left-handed layout, easy-reading fonts, separate music and
   effects volumes, card tips on request (and, in the Golden Age, the
   choice of number style).

The friend-games line, checked against the code: the relay keeps a player's
internet address in memory for a short while (to count open connections
and join attempts) and the room while the game is played, and writes no
address, name or game down (only its debug log level, never on by default,
prints addresses). Friend games build the battle with no card levels on
either side (`buildOnlineBattle`). So the card says: "Friend games pass
moves through our game server, which sees your internet address. It keeps
that and the game in memory for a short time, never written down, and
stores nothing about your child. Online games ignore card levels, so
siblings play fair." A test checks the card's facts against the relay's
log lines and an online battle's levels.

**The privacy page**, `public/privacy.html`, shipped beside the game
(`/privacy.html`, also under the Pages path): plain words for parents in
English, then Arabic (right to left), with the card's privacy lines word for
word, plus what a problem report holds and that the website that sends the
game sees an internet address like any website. It opens from the corner
in a new tab: the game's only link out, and it sits behind the gate. Offline
the corner says the page needs the internet and the card has the same words
(the service worker does not keep the page). A test fails on any new link
out anywhere else.

**Friend games off.** Home's "Play a friend" button goes at once, while the
corner is still open (Battle takes the whole row), Battle setup's "Play
online" row goes, the lobby does not open, an invite link shows "Friend
games are off on this tablet." for five seconds instead of joining (and the
code leaves the address bar; the note waits for the first drawn frame, so
the boot splash never hides it), a first-time
player's invite skips "Your friend is waiting!", and the edition gate shows
no "Joining" line. No session is made, so the game opens no connection for
friend games; a lobby's session closes at once when the switch goes off.
The page itself still loads from wherever it is hosted (on the Render copy,
that is the same server), as any website does.

**Friends' emotes hidden.** While on, the other player's picture emotes do
not show (or pop) in any friend game; your own still show. The battle
menu's Sound switch is unchanged.

**The break reminder.** After about 40 minutes of play (or the grown-up's
20 or 60, or never), the next results screen has a small card: a drawn
glass of water, a green hill and the sun, "Good time for a break?" and
"Stand up, have a drink, rest your eyes.", with one X. It sits among the
results screen's lines, so OK and Play again stay where they were; no
clock, no countdown, no number; never in a battle; not after a watched
replay. Once shown, the next waits for another full stretch. It is the
last of the results screen's lines: on a phone whose results screen is
long (a gift and a coach tip, or the biggest text) it is one scroll down.

Play time is counted on this tablet only (`cr-clone-play-clock`): time the
game is on screen and being played. Hidden time never counts, menus left
untouched for 3 minutes stop counting, a battle always counts, a page that
stood still (a sleeping tablet) adds at most a minute, and ten minutes
without counted play is a break that starts the count again.

## Storage

Two new device keys, registered in `src/meta/saveKeys.ts`; neither goes
into a save code and a load never changes them:

- `cr-clone-grown-ups`: `{ v, online, emoteMute, breakMinutes }`.
- `cr-clone-play-clock`: `{ v, ms, at }`.

## Seams (for the integrator and later rounds)

- `askGrownUp(opts?)` in `src/ui/grownUpGate.ts`: the gate. Resolves true
  once passed. The profiles track's "remove a player" calls it.
- `onlineAllowed()` in `src/app/grownUps.ts`: every way into online play
  asks it, including any new Play a friend button, QR join, or early wake-up
  call to the game server. `src/match/onlineSwitch.test.ts` fails when a
  source that talks to a server (fetch, WebSocket, sendBeacon...) does not
  call it.
- `friendEmotesMuted()` in `src/app/grownUps.ts`, used through
  `emoteShows()` in `src/match/online.ts` (a new emote set keeps working).
- `registerGrownUpRows(render)` in `src/ui/screens/grownUps.ts`: later
  switches in the corner.
- `GROWN_UPS_CONTACT` in `src/app/contact.ts`: the one contact constant.
- Files other round 8 tracks may also touch: `src/main.ts` (openLobby
  guard, installBreakReminder, and Home drawn again when the switch
  changes through `drawAgainInPlace`, which the Numbers redraw now shares
  too), `src/ui/screens/home.ts` (the friend
  button only when online is allowed), `src/ui/screens/battleSetup.ts`,
  `src/match/online.ts`, `src/ui/screens/settings.ts`.

## How it was checked

Unit and DOM tests cover the gate (hold, short press, keyboard, wrong
answers never lock, both languages, the Numbers choice, the lift after a
hold pressing nothing, a busy page still opening on the lift), the corner
(rows, switches writing only their key, privacy page, contact line, Undo
only with a backup, rows other features add), Settings in both editions,
the friend-games switch (no session, no socket, the invite note after the
first frame, the lobby session closing, Home and Battle setup, Home drawn
again), the emote mute, the break reminder on a fixed fake clock (never the
real date), the privacy page against the card, and the links-out audit.

Browser checks, production build (DPR 1), both editions:

- 320x640 at the biggest text and 390x844, real touch (CDP touches):
  Settings keeps round 7's Numbers and Seasonal rows, nothing wider than
  the screen; the Grown-ups row opens the gate and closes Settings; a
  0.9 s touch opens nothing; a 3.3 s touch opens the corner and the corner
  stays open after the lift; the card opens and closes back to the corner;
  switching friend games off hides Play a friend at once under the corner;
  Battle setup has no Play online; an invite link opens no lobby and no
  socket; a wrong sum brings a new one and the "Not quite" line, the right
  one (typed in ١٢٣ in the Golden Age) opens the corner; no page errors.
- The card fits one screen at 390x844 (Classic 537 of 537 px, Golden Age
  652 of 652); at 320x640 with the biggest text it scrolls (960 and 1192
  px in 496 and 487).
- 1024x768 touch and 1440x900 mouse: the gate and the corner, a mouse
  hold of 3.3 s; at 1440 the privacy page opens in a new tab.
- The privacy page alone at 390 and 1024: status 200, no sideways scroll.
- The invite note with friend games off: in all four (two editions, 390
  and 320) it came after the boot splash had gone, and no socket opened.
- The iPhone Home Screen hint (standalone, fresh profile): Load my save,
  the gate, a 3 s hold, the Load a save sheet.
- The break reminder on a hook build of the same source (41 minutes
  already counted, a battle won at once): no card during the battle; the
  card on the results screen in both editions at 390 and at 320 with the
  biggest text and reduced motion; OK and Play again still answer taps;
  its X answers taps and removes it; the play clock starts again.

## Open

- The privacy page is not kept for offline use (the corner says so).
- The break card is the last line of the results screen, so on a long one
  it is one scroll down (above).
- The "For grown-ups" card scrolls on a 320-wide phone at the biggest text.
- A What's new line for children ("loading a save is now in the Grown-ups
  corner") was left for the round's integration, which writes What's new.

## Arabic words to check

للكبار · ركن الكبار · اطلب من أحد الكبار فتحه. · اطلب من أحد الكبار فتح هذا. ·
اضغط مطولًا لمدة ٣ ثوانٍ · واصل الضغط… · أو أجب عن هذا السؤال ·
كم يساوي ... زائد ...؟ with the counting words واحد، اثنان، ثلاثة ... تسعة،
أحد عشر ... تسعة عشر، عشرون، ثلاثون، "ثلاثة وعشرون" · الجواب · تأكيد ·
ليس تمامًا. إليك سؤالًا جديدًا. · معلومات للكبار · عن هذه اللعبة ·
مجانية، دون إنترنت، النسخ الاحتياطي، مباريات الأصدقاء · صفحة الخصوصية ·
تُفتح خارج اللعبة · صفحة الخصوصية تحتاج إلى الإنترنت. وفي «معلومات للكبار» الكلام نفسه. ·
مباريات الأصدقاء · عند الإيقاف يختفي «العب مع صديق» ولا يُفتح أي اتصال له. ·
إخفاء تعابير الأصدقاء · في كل مباراة مع صديق. · وقت اللعب · تذكير بالاستراحة ·
يُحسب وقت اللعب على هذا الجهاز فقط. · في شاشة النتيجة، لا أثناء المعركة. ·
بلا تذكير. · ٢٠ د / ٤٠ د / ٦٠ د · الحفظ · لأي سؤال أو ملاحظة، راسلونا على: ·
مباريات الأصدقاء متوقفة على هذا الجهاز. · ما رأيك في استراحة قصيرة؟ ·
قم وتحرّك، واشرب ماءً، وأرِح عينيك. · the save code line "في الجهاز الآخر يفتح
أحد الكبار الإعدادات، ثم «ركن الكبار»، ثم حمّل حفظًا." · the seven card lines in
`src/ui/grownUpsWords.ts` and the Arabic half of `public/privacy.html`
(addressed to parents in the plural, كم).
