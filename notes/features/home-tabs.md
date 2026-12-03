# Home and tabs (round 6, home-tabs track)

Branch `r6/home-tabs`, built on `r6/gifts` (e7cbdce). Ideas S20 and S37.
Nothing in a battle changes: `src/game` is untouched, SIM_VERSION and
PROTOCOL_VERSION stay 3, the relay is the same, and no replay or friend
game changes.

## What changed for children

### Four tabs of our own, no Shop (S20)

- The bottom bar reads **Cards, Battle, Trail, Me** (Golden Age:
  البطاقات، قتال، الرحلة، أنا). The Golden Age mirrors the order: Cards is
  on the right.
  - Why these names: "Cards" and "Battle" are the words children already
    use. "Trail" holds the Trophy Trail, the Crown Pass and the events:
    the journey a child is on, in one short word that fits a 320 px phone.
    "Me" is the child's own page (name, numbers, crest, achievements,
    Settings) and is shorter and warmer than "Profile". The code ids stay
    `cards`, `battle`, `events`, `profile`.
- **No Shop.** Nothing is sold. Its shard workshop and its gifts card are
  gone. Growing a card with gold lives in that card's info (round 5's
  craft line: "Craft 2 shards (30 gold)"), the only place that spends gold
  on shards. A test keeps it the only one.
- **Play a friend** sits beside the Battle button. A deck with the
  Champion says "Your Champion is for bot battles only"; a deck that cannot
  be played opens the deck editor, as Battle does. (Battle setup still has
  its "Play online" row too.)
- **The Crown Pass is in one place:** its track on the Trail tab. The pass
  pill on Battle and the separate pass screen are gone. The Trophy Trail
  button is the first thing on Trail.
- **One small dot, never a number**, on a tab only when something can be
  collected on that tab's own screen, and never on the tab the child is
  on: Battle for a quest to collect or a payout waiting (the Season over
  card), Trail for a Trophy Trail reward or a Crown Pass tier, Me for an
  achievement. Cards gets no dot: an upgrade is a choice to spend gold,
  not a reward waiting (the card tiles keep their own up arrow). The
  Trophy Trail button's "25" badge is a plain dot too (its line still says
  "25 rewards!"). The spoken label says "Trail: something to collect".
- The gift shelf on Home has a **See all** link to the Gifts screen (the
  Shop's "Your gifts" card used to lead there).
- New Battle setup options say **NEW** in words on the sliders button (as
  Party modes and Mirror Match do), never a red dot: on Home a red dot
  only ever means something to collect.
- Me's Losses tile shows a shield, not a skull.

### Home fits one phone screen (S20)

- Order on a phone: Battle and Play a friend, the setup chips, the
  quests, the gifts saved for later, the next card on the trail.
- The window onto the arena gives way on a phone: 38% of the screen only
  where everything still fits under it, down to the 72 px strip on a short
  phone (`clamp(72px, 100dvh - 724px, 38dvh)`; 120 px at 390 x 844). The
  arena's name and trophy bar share one row there; the next arena's name
  is on the Trail tab's Trophy Trail. The quest rows and the next card are
  a little tighter.
- Measured on the shipped build with real saves, everyday Home (no
  Season over card), 100% text:
  - 390 x 844, both editions: Battle, Play a friend, the chips, all three
    quests, the gift shelf and the next card fit with no scrolling.
  - 320 x 640, both editions: the arena is the strip and all three quests
    show; the shelf and the next card are under them.
  - At 130% text: 390 x 844 both editions and 320 x 640 Classic still show
    all three quests; 320 x 640 Golden Age shows two and a half (the third
    needs a short scroll). The shelf head keeps its count and See all on
    one line each.
  - The Season over card (once a month, until collected) sits above the
    quests and pushes them down on a phone.
- Tablets keep round 5's layout: two columns, bigger menu text, the arena
  window at 38% on its side and 46% upright. Battle, Play a friend, the
  setup and any payout waiting (the Season over card) are in the first
  column; the quests head the second, with the gifts saved for later and
  the next card under them (a phone reads the columns one after the
  other, so its order is the same). Measured on the shipped build with
  real saves A and B after the fix pass, with and without the Season over
  card: 1024 x 768 Classic quests end at 479/535/591 (tab bar 696),
  Golden Age 484/544/603 (tab bar 687); 768 x 1024, 820 x 1180 and
  1366 x 1024 show all three too. (Before the fix pass the quests sat
  under Battle and only one or two showed at 1024 x 768, none with the
  Season over card.) The shelf's head shows under the quests; the next
  card needs a short scroll there.
- The left-handed setting is unchanged: Home looks the same, the battle
  tray is still mirrored (checked in a battle).

### What's new (S37 with S20's "where things moved")

- One screen, led by pictures drawn with the game's own icons, gift art
  and card art (no image files), shown once on this tablet per update that
  changes familiar things. This round's sheet, after the round 6 merge:
  three rows with a line each, New tabs (its picture is the new tab bar
  itself, drawn across the row with the four tabs' pictures and names,
  Battle lit; its line: the Crown Pass is in Trail), Gifts open right away
  (every win brings a gift, no waiting), Just gold, no Shop (you lost
  nothing; tap a card to grow it with gold); then small picture tiles,
  two to a row: New Sparks colour (the mint Sparks bar under its spark),
  New name: Bone Camp (Classic only, with the card's picture), Party modes
  in Trail, Tower wardrobe in Me. It never names the old chests or gems,
  nor the camp's old name. Checked after the fix pass to fit with no
  scroll at 320x640, 390x844 and 1024x768 in both editions, smallest text
  12 px (the tab names).
- An item with no line is a small tile; `edition` shows an item in one
  edition only.
- A brand-new player never sees it (nothing they knew has changed): at
  boot, a player whose guided battle is still ahead counts it as seen.
- For the next update, add an entry to `NEWS` in `src/ui/whatsNew.ts`
  (an id, then pictures and words).

### Welcome back (S37)

- After **21 days** away, measured on this tablet only: a short sheet
  with the cards that are new since then (pictures), the cards whose names
  changed (the name now, with "Was: ..." under it), and **Warm-up match**:
  "A gentle match against the computer. No trophies."
  - Why 21 days: a child who plays at weekends, or misses a week or two
    for a trip or a busy school spell, never sees it; a child back after
    a long holiday or an illness does. Three weeks also usually means a
    new month (a new season) has begun.
- No gift for coming back, no count of days, no "you missed this".
- The warm-up: your deck against the gentlest bot ("Warm-up Bot"), level
  cards like every special battle, no trophies, no gift, no replay saved,
  and leaving it is never a loss. Like any battle
  played it counts for the quests and its crowns fill the Crown Pass.
  Play again plays another warm-up.
- The record starts on the first visit after this update, so the first
  welcome can come three weeks from now.

### Never in the way

- One sheet per visit to Home: when both are due, Welcome back comes
  first and What's new waits for a later visit (never straight after).
  Each fits one phone screen at 320 x 640 and 390 x 844 (100% text).
- Only over Home's Battle tab: never before the guided battle is done (so
  never over the tutorial or the edition gate), and leaving Home takes it
  down unseen (it comes back next time), so it is never over a battle.
  The New cards sheet, the unlock moments and the graphics note wait for
  it; it waits for the first-gift pointer.
- Reduced motion: the sheet simply appears.

## Storage and saves

- New keys, both **device** class (registered in `src/meta/saveKeys.ts`,
  never in a save code): `cr-clone-news-seen` (the newest What's new
  shown here) and `cr-clone-last-played` (the last day Home was open here
  and the card names seen then).
- No progress key, no save-code change, no conversion. Card ids, other
  storage keys, cache names and `data-edition` stay. Codes from 6a916e7
  and older load as before; an older build loading a code from this build
  sees nothing new from this track.
- `cr-clone-reward-inbox` moved to `src/meta/inbox.ts` so the tab bar can
  see a waiting payout; `rewardsWire.ts` re-exports the same names.

## How it was checked

- Gates: `npx tsc --noEmit` clean; `npx vitest run` 238 files, 3,555
  tests, all pass (6a916e7: 232 / 3,486; r6/gifts: 234 / 3,513);
  `npm run build:all` passes; `git diff 6a916e7 -- src/game` is empty.
  perf:budget not run: nothing drawn in a battle changed (the warm-up is a
  normal battle with a different bot level).
- Shipped size: dist 3,228,971 bytes against 3,216,629 on 6a916e7
  (+12,342) and 3,216,777 on r6/gifts. Main script 1,188,536 (+7,698,
  gzipped +2,485 against 6a916e7), stylesheet 264,437 (+4,644, gzipped
  +633). No `window.__cr` in the shipped build.
- New tests: `homeTabs.test` (the tab bar's dots in a DOM; Play a
  friend), `comeback.test` (the gap, new cards and names, the record),
  `whatsNew.test` (once; new players; before the tutorial; closing any
  way; leaving Home; waiting for other sheets; one sheet per visit; no
  gift or "how long"; the warm-up; words), `warmUp.test` (no trophies,
  gold or gift; no left-match marker), more cases in `progress.test`,
  `home.test` and `tabletMenus.test`; the words-per-line guard reads both
  sheets.
- Browser, shipped build served by `dist-server/relay.mjs`, real saves
  from 6a916e7 (A Classic, B Golden Age) converted on load:
  - Phones 390 x 844 and 320 x 640 with real touch, both editions; tablets
    768 x 1024, 820 x 1180, 1024 x 768 and 1366 x 1024 (touch); 1440 x 900
    with the mouse. Home measured at each (above), every tab opened, card
    info's craft line, See all to the Gifts screen, Play a friend to the
    lobby; the Golden Age tab order mirrored; no text under 12 px, no
    sideways scroll, no page errors.
  - What's new and Welcome back staged with real records (a record 30 days
    old, Digger missing, Knight under an older name), both editions, at
    320, 390, 1024 and 1440: one screen each, no scroll; closing marks it
    seen and a reload does not show it again; both due shows Welcome back,
    then What's new on the next visit.
  - Warm-up on a hook build (same source): started from the sheet with
    real touch, won and lost; trophies, gold and the gift shelf unchanged,
    no replay saved, no left-match marker, Play again plays another
    warm-up.
  - Left-handed on: Home unchanged, battle tray mirrored.
- Pictures for the owner (2x) in the scratch folder `owner/`: Home before
  and after (both editions, 390), Home at 320, What's new, Welcome back,
  and Trail / Me / card info.

## What is open

- Merging with the other round 6 tracks: `r6/party-wardrobe` also edits
  `home.ts` (the Party modes tile in the events grid and the header
  comment), `main.ts`, `ctx.ts`, `saveKeys.ts` and `profile.ts`;
  `r6/own-looks` also edits `style.css` and `home.css`. Expect conflicts
  there. Both tracks keep `eventsTab`, so the Party modes tile simply
  joins the Trail tab's grid; the header comment should say Trail, not
  Events or Shop.
- 130% text on a 320 px Golden Age phone needs a short scroll for the
  third quest. (1024 x 768 tablets show all three since the fix pass.)
- `passPillLine` was removed with its tests in the fix pass (nothing used
  it once the pass pill left Battle).
- The first Welcome back can only come 21 days after this update reaches a
  tablet (the record starts then).

## Arabic words to check

- الرحلة: Trail (tab). أنا: Me (tab).
- الرحلة: فيها ما تستلمه: Trail: something to collect (spoken label of a
  tab with a dot; the tab's own name comes first).
- عرض الكل: See all. اعرض كل هداياك: See all your gifts (spoken).
- ما الجديد: What's new.
- أقسام جديدة: New tabs. تذكرة التاج في الرحلة.: The Crown Pass is in
  Trail. (The four tab names now appear in the picture, from the tab
  bar's own list.)
- ذهب فقط، بلا متجر: Just gold, no Shop. لم تخسر شيئًا. اضغط على بطاقة
  لترقيتها بالذهب.: You lost nothing. Tap a card to grow (upgrade) it with
  gold. (The merge joined the No Shop and Just gold rows.)
- لون جديد للشرارات: New Sparks colour. أنماط المرح في الرحلة: Party
  modes in Trail. خزانة الأبراج في قسم أنا: Tower wardrobe in Me ("in the
  Me section", since "في أنا" alone reads oddly).
- الهدايا تُفتح فورًا: Gifts open right away. كل فوز يجلب هدية. بلا
  انتظار.: Every win brings a gift. No waiting.
- أهلًا بعودتك!: Welcome back! سعدنا برؤيتك من جديد.: Good to see you
  again.
- بطاقات جديدة: New cards. أسماء جديدة: New names. كان اسمها: …: Was: …
  (a card's old name).
- مباراة إحماء: Warm-up match. مباراة لطيفة ضد الكمبيوتر. بلا كؤوس.: A
  gentle match against the computer. No trophies.
- روبوت الإحماء: Warm-up Bot (the warm-up's opponent).
