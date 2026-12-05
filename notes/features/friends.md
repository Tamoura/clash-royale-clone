# Round 8: friends (S21, S22)

Track "friends", built on the grown-ups track (r8/grownups), which sits on
round 7's integration commit (23cf772). Nothing here changes a battle:
`git diff 81b23b6 -- src/game server` is empty, SIM_VERSION and
PROTOCOL_VERSION stay 3, and the relay and its messages are unchanged. No
new stored keys and no new npm packages.

## What changed for children and parents

**Play a friend is one tap from Home (S21).** Under Battle there is a second
big button, "Play a friend" ("العب مع صديق"), full width on phones and
tablets. It is only there while a grown-up has friend games on (the
Grown-ups corner's switch); with the switch off Battle takes the row alone,
as before.

**The code very large, with a QR code (S21).** After Create a game the room
code shows big. In the Golden Age it is round 7's animal picture with the
Arabic word and the number (digits follow the Numbers choice), and the
Latin code small under it. Beside it (under it on a phone) is a QR code
that the game draws itself, with the line "Or your friend points their
camera here." The QR holds the same invite link that Copy link and Share
send, so the other tablet's own camera app opens the game and joins. The
game never asks for a camera and never uses an outside QR service.

How the QR is made (`src/ui/qr.ts`): byte mode, versions 1 to 10, error
correction level M (about 15% of the code can be smudged or catch glare and
it still reads), the standard's eight masks with the penalty rules, and a
four-module white quiet zone. It is drawn as an SVG, dark on white, at
least 176 px wide on a phone (52% of the width, up to 260 px). An invite
link is a version 4 or 5 code, so the squares stay big.

**Deck codes get a QR too (S21).** Share deck now shows, under the code, a
QR code of a deck link: the game's own address with `?deck=CODE`. When a
friend's tablet opens it, the link leaves the address bar at once, and once
Home is clear (no other sheet open, the guided first battle done) a sheet,
"A friend's deck", shows the eight cards, says which ones are not found
yet, and asks "Use it in Deck 1? Its cards change to these." with "Use in
Deck 1" and "Not now". Nothing changes until the child says yes; Use loads
the deck into the active deck slot exactly as Enter code does. Typing or
pasting a deck code works as before. Both editions. A deck link sends
nothing anywhere, so the friend games switch does not hide it.

**"New friend game" (S21).** After a friend match the result line's button
said "Find a new game", which sounds like strangers. It only ever opened
the friends-only lobby, and now says "New friend game"
("مباراة جديدة مع صديق").

**A friend's nickname shows once on the result screen.** The top band
keeps the friend's nickname in full and short (a small phone shows the
short one); the result screen used to run both together ("Brave Lynx
59Lynx 59"). It now shows the full name. This was in the live build too.

**A sleeping server is a gentle wait, not a red error (S22).** The free
server sleeps when nobody plays, so the first friend game of an evening
used to find it asleep and show a red "Couldn't reach the game server"
within two seconds.

- Opening Play a friend (the Home button, Battle setup's friend row, the
  lobby itself, or New friend game) sends one plain GET to the relay's
  existing `/healthz` to start it waking: no body, no cookies, no referrer,
  and the answer is not read. At most once a minute. Never when the game
  starts, never while a grown-up has friend games off, never when the
  tablet knows it is offline. The service worker leaves `/healthz` to the
  network and never keeps it.
- For about the first 75 seconds a try that never reaches the server shows
  a sun coming up over a hill (drawn in SVG; it rises and its rays turn
  slowly, and it stands still with less motion), "Waking up the game
  server… this can take a minute." and "The game keeps trying by itself."
  The game tries again after 2, 3, 5, 8, 12 and then every 15 seconds, and
  keeps the code the child typed. Buttons: "Play the bot while you wait"
  (a bot battle with the saved deck) and Cancel.
- After that a calm line in a grey outline, never red: "The game server is
  still waking up." and "Try again in a minute. A grown-up can check the
  Wi-Fi.", with Try again, Play the bot while you wait, and OK.
- Cancel, the bot, or leaving the screen stops the tries. A connection that
  worked and then broke is not a sleeping server: it keeps the old message.

## Where things are

- `src/ui/qr.ts`: the QR maker and `qrSvg(text, {label, className, level})`.
- `src/ui/qrReader.testkit.ts`: a QR reader for tests only, written from the
  standard's tables separately from the maker.
- `src/ui/screens/lobby.ts`: the big code and QR, the waking wait and its
  tries (`checkWake`, `tryNow`, `stopTrying`).
- `src/match/wakeUp.ts`: `wakeServer`, `healthUrl`, `wakeRetry`, and the
  numbers (`WAKE_WINDOW_MS` 75 s, `RETRY_DELAYS_MS`, `WAKE_AGAIN_AFTER_MS`).
- `src/meta/deckLink.ts`, `src/ui/deckLinkWire.ts` (`handleDeckLink`, called
  in `main.ts` after What's new is settled), `openDeckLinkSheet` and
  `openShareSheet` in `src/ui/screens/deckPicker.ts`, `DeckPickerOpts.load`.
- `src/ui/screens/home.ts`, `src/ui/styles/home.css`: the button under
  Battle. On a phone the arena window now leaves 768 px to the rest (was
  724), twinned in `src/ui/tabletMenus.ts` (`PHONE_WINDOW_ROOM`).
- `src/ui/onlineOverlay.ts`: "New friend game".
- `src/render3d/hud.ts`: the result screen reads the full nickname.
- `docs/deploy-multiplayer.md`: the two "try again after a minute" lines now
  say the game wakes the server and keeps trying.

## How it was checked

Tests (new files: `src/ui/qr.test.ts`, `src/ui/screens/lobbyWake.test.ts`,
`src/ui/screens/playFriend.test.ts`, `src/meta/deckLink.test.ts`,
`src/ui/deckLinkWire.test.ts`, `src/render3d/resultNames.test.ts`; plus
`src/app/sw.test.ts`, `src/net/rematch.test.ts`, `src/ui/tabletMenus.test.ts`):

- QR: the standard's worked Reed-Solomon example, format and version bit
  tables, alignment centres and capacities; every code made (invite and
  deck links, all levels and masks, versions 1 to 10, Arabic text) reads
  back with the separate reader; the drawn SVG reads back too.
- The lobby's QR reads back as the exact invite link Copy link sends, in
  both editions; it is at least 176 px with its white quiet zone.
- Wake-up, with fake timers and a fake fetch and socket: one plain GET and
  no socket until a tap; once a minute; none with friend games off, none
  offline, none at start-up (120 s watched); the waits grow and stop after
  about 75 s; the typed code is sent on every try; Cancel, closing the
  screen and the bot each stop the tries; Try again starts a new run.
- Deck links: round trips, forgiving codes, bad links ask nothing, the sheet
  waits for Home, other sheets and the guided battle, Not now changes
  nothing, Use opens the editor with the deck, both editions.
- The result screen names a friend once.

Browser, production build with the production relay, Chromium, DPR 1:

- Home and lobby at 320x640 and 390x844 (real touch), 1024x768 (touch) and
  1440x900 (mouse), both editions: no request at start-up; one `/healthz`
  on opening Play a friend with no referrer, cookie or body; no socket until
  Create a game; no sideways scroll; no page errors. The QR on screen was
  read from screenshot pixels by an outside decoder (used only in the
  check, not added to the game): every size read back as the invite link.
  A rough phone-camera pass (the picture shrunk and softened) still read
  down to about 109 to 150 px. Battle setup's Play online row also sent one
  `/healthz`. An invite link woke and joined at once.
- Friend games off (both editions): no Play a friend, Battle setup has no
  Play online, an invite link opens no lobby, and nothing at all goes to the
  server (no `/healthz`, no socket).
- Server asleep, against a relay port closed and then opened, both editions,
  with and without less motion: the waking card (picture still under less
  motion), tries at about 2, 4, 7, 12, 20 and 32 s; the server came back at
  about 24 s and the 32 s try got a code. At 320x640 with the port left
  closed: 9 tries, then the calm line at about 78 s with the typed code
  still in the box (LION498, and أسد ٤٩٨ in the Golden Age); no tries in the
  next 20 s; Try again started a new run; Cancel stopped it; the bot started
  a battle and no tries followed.
- Deck QR, both editions: the QR on screen read back as the deck link;
  opened on another tablet of the other edition, the sheet showed eight
  cards; Not now kept the old deck; Use opened the editor with the new deck.
- Friend games between this build and 81b23b6, both ways, on one relay:
  both sides reached the battle; when the guest gave up, the host's result
  line said "Your opponent gave up" with "New friend game" here and "Find a
  new game" on 81b23b6.

Owner pictures at DPR 2, before (23cf772) and after, both editions, 390x844:
in `owner-friends/` beside this track's worktree (Home, the lobby after
Create a game, the server asleep, the deck share sheet, a friend's deck).

## Fix pass (after the round 8 review)

On `r8/integrate`:

- **The QR in view as the code comes.** After New friend game the lobby
  scrolls the code card into view, and while the code waits the friend
  and mode rows and the "You" card step aside, so the whole QR is on
  screen: checked at 320x640 at the biggest text (Golden Age) and on a
  1024x768 tablet, where its bottom edge used to be cut.
- **The calm "still waking up" card on its own.** When the 75 s waking
  window ends, Create, Join and the mode row step aside (the card's OK
  brings them back) and the card's buttons scroll into view, so the screen
  does not look as if the wait just stopped.
- **Mode row and title on a 320 px phone.** The mode buttons wrap instead
  of spilling ("Crazy", «جنون» at 115% and 130%), and the Golden title
  wraps instead of being cut.
- **Toasts wait while the QR is up.** A start-up toast ("Ready to play
  offline") no longer sits on the QR: toasts are held while it shows and
  let out when it goes. Copy link's own "Copied" still shows at once.
- **Share and the links-out guard.** The system share menu
  (`navigator.share`) is now something the links-out test catches; the
  lobby's Share is listed there on purpose: it sends only the invite link,
  and the For grown-ups card and privacy page now say so.
- **The QR's mask choice** is pinned by tests on matrices worked out by
  hand (each of the four penalty rules), not only by decoding.

## Open

- Gating the lobby's Share behind the grown-up gate is the owner's call
  (it stays with the child: it sends only the invite link).
- Home at 320x640: with the new full-width button the third quest is
  partly below the panel's edge (by 9 px in Classic, 22 px in the Golden
  Age, and wholly at the biggest text in the Golden Age); the panel
  scrolls. The round 8 rough-spots track tightens the short-phone Home in
  the same file; re-measure after both are merged.
- No real phone camera here: the QR was checked with two decoders and a
  softened, shrunk screen picture, not with a camera.
- What's new: not touched (the round's integration writes it). A line could
  be "Play a friend is a big button on Home, with a QR code to scan."

## Arabic words to check

- العب مع صديق: Play a friend (kept from before)
- مباراة جديدة مع صديق: New friend game (was ابحث عن مباراة جديدة, "search
  for a new match", which sounds like strangers)
- أو يوجّه صديقك كاميرا جهازه إلى هنا.: Or your friend points their camera here.
- رمز QR للانضمام إلى هذه المباراة: QR code to join this game (spoken label)
- رمز QR لهذه التشكيلة: QR code of this deck (spoken label)
- تشكيلة من صديق: A friend's deck
- تشكيلة كاملة! لديك كل بطاقاتها.: A real deck! You have every card in it.
  (was تشكيلة حقيقية, "a genuine deck"; changed in the fix pass, also in
  the deck builder's own line)
- هذا الرمز لا يصنع تشكيلة صحيحة.: That code doesn't make a real deck. (was
  حقيقية too)
- هل تستخدمها في تشكيلة ١؟ ستتغيّر بطاقاتها إلى هذه.: Use it in Deck 1? Its cards change to these.
- استخدمها في تشكيلة ١: Use in Deck 1
- ليس الآن: Not now
- جارٍ إيقاظ خادم اللعبة… قد يستغرق هذا دقيقة.: Waking up the game server… this can take a minute.
- تواصل اللعبة المحاولة وحدها.: The game keeps trying by itself.
- العب ضد الروبوت وأنت تنتظر: Play the bot while you wait
- ما زال خادم اللعبة يستيقظ.: The game server is still waking up.
- حاول مجددًا بعد دقيقة. ويمكن لأحد الكبار أن يتفقّد الواي فاي.: Try again in a minute. A grown-up can check the Wi-Fi.
- حاول مجددًا / إلغاء / حسنًا: Try again / Cancel / OK (existing words)
