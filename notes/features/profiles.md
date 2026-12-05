# Round 8: players on one tablet (S61)

Siblings who share one tablet each keep their own game: trophies, deck,
cards and gold, Crown Pass, gifts, the Trophy Trail, quests, wardrobe
looks, keepsakes, the guided battle and the first-steps opponent, and
their own save code. No names, no accounts, nothing sent anywhere.

## What changed for children

- **Who is playing?** With two players or more, the game opens on a big
  picture screen: each child taps their own badge. Under each badge are
  that player's trophies (and the name, if the child typed one on Me). The
  player who played last has a gold ring. Tapping your own badge goes on
  to Home at once; tapping another switches to that player (the page
  reloads under the splash, as an edition change does).
- It shows once per visit: at the start, after the edition gate and the
  boot, before Home, the guided battle or a friend's invite link. A reload
  does not ask again. It also asks again on Home when the game comes back
  after 20 minutes away (the tablet has likely changed hands). It never
  shows over a battle or over another sheet.
- **With only one player nothing changes:** the game opens straight to
  Home, one tap from a battle, and nothing new is written to the tablet.
- **The badges:** eight pictures drawn in our inked style, each on its own
  coloured circle: kite, flower, banner, lion, falcon, palm, boat, drum.
  No faces of people, no writing, no crescent or star. Each player has a
  different one.
- **Add a player** (on Who is playing? and on Me): pick a badge nobody has,
  then "Let's play!". The new player starts from the beginning in the
  tablet's edition: the guided battle, the gentle first opponent, an empty
  Trophy Trail and a fresh Crown Pass.
- **Me tab, Players card:** your badge and "Playing now", Switch player,
  Add a player, Change badge, and Remove a player. With one player it is
  one line ("Sharing this tablet? Each player keeps their own game.") and
  Add a player.

## What changed for parents

- **Remove a player** is for a grown-up. It opens behind the grown-ups
  gate asking for two sums in a row (no hold on this door). It never offers
  the player who is playing now. It offers that player's save code (Copy
  their save code), so their game can come back later with Load a save.
  Then it needs a 2-second press on "Hold to remove"; a tap does nothing.
- **Bring back a player.** The removed player's game is kept aside on the
  tablet (`cr-clone-player-removed`, device class) until the next removal.
  While it is there, the Grown-ups corner has a Players row, "Bring back a
  player", with that player's badge: one tap puts them back on the tablet
  (a new badge if theirs was taken since; not while four players are
  there). The remove sheet says so: "A grown-up can bring them back later.
  Only until another player is removed."
- **Save codes** carry only the player who makes them. Loading a code
  changes only the player playing now; the confirm screen says so when
  there are two players or more, and Undo / Redo still work (each player
  has their own Undo copy).
- **Problem report** gains one line: how many players the tablet has.
  Nothing else about them.
- **At most four players.** Siblings sharing a tablet are usually two to
  four; four big badges fit a 320 px phone two by two with no scrolling;
  each game is kept in the tablet's storage, so a small number keeps it
  well inside what any browser allows.

## How it is kept (the design)

- The player playing now keeps their game in the usual keys, exactly as
  before, so every loader, the save code, the gift conversion, the Undo
  copy and the Eid keepsake work on it unchanged.
- The other players' games wait as bundles in one device key,
  `cr-clone-player-saves`. The roster is `cr-clone-players` (each
  player's id and badge, who is playing, a switch counter). A session flag
  `cr-clone-player-picked` remembers that Who is playing? was answered.
  All three are device class in `src/meta/saveKeys.ts`: never in a save
  code.
- Today's save becomes the first player the first time a second player is
  added; nothing is copied or moved before that.
- Every progress key is per player. Device keys that are per player too
  (`perPlayer` in saveKeys.ts), still never in a save code: the Undo copy,
  battle help (new enemy cards, the King tip), Welcome back's last visit,
  What's new seen, the Ramadan / Eid greeting seen, the play clock (from
  the integration), and the last trophy battle's replay (from the fix
  pass: a sibling is never offered "Watch your last trophy battle" for
  someone else's battle). So are four fields
  of the settings blob: the typed name, the profile crest, the friend-game
  nickname and Left-handed.
- Borderline choices: the **edition** is a progress key, so it is per
  player (a child keeps the edition they know), and a new player starts in
  the tablet's edition. **Left-handed** fits a child's hand, so it is per
  player. The **nickname** is how a friend tells siblings apart, so it is
  per player. Volumes, graphics, text size, colours, the Numbers choice,
  Card tips, the Sparks hint and Seasonal decorations suit the tablet and
  stay one for everyone.
- A switch is five writes in an order the next start can always finish or
  undo: the outgoing game is put aside, the roster says "switching", the
  incoming game goes into the usual keys (the Undo copy last), the roster
  says who plays, the incoming copy is dropped. A tab closed half way is
  finished at the next start (`app/playersBoot.ts`, which main.ts loads
  right after the error traps, before anything reads the game); if the
  incoming game does not fit, the outgoing one is put back. Storage full
  at the first step changes nothing.
- **The page that switches** writes no player's key between the switch and
  its reload (`markLeaving()` in `app/playersBoot.ts`): the play clock's
  last tick or the page being hidden would otherwise land the old child's
  minutes in the new child's clock.
- **Another tab of the game:** from the moment a switch starts, the other
  tabs of this build refuse to write any player's key and reload; they
  also reload on the roster change. **A tab of the live build** (81b23b6)
  reloads when the Undo copy changes, which a switch touches after every
  other key is in. Round 6's two-tab merge for gold and cards keeps
  working inside one player.
- The gift conversion and the Eid keepsake always run for the player who
  is playing, at the start of each load, so they land in the right game.

## How it was checked

- Baseline at 23cf772: 265 test files, 3,866 tests.
- New tests: `src/meta/players.test.ts` (a real pre-gifts save, converted
  the way the previous build converts it, becomes the first player and
  comes back key for key; add / switch / switch back with every progress
  key compared; the switch cut at every single write, never losing or
  mixing a game; storage full; tidying and rebuilding at the start; save
  codes per player with Undo; the gift conversion and the Eid keepsake in
  the right player), `src/app/playersBoot.test.ts` (runs before anything
  reads the game; a tab left behind refuses to write; two tabs),
  `src/ui/screens/players.test.ts` (one player opens straight to Home;
  Who is playing?, add, remove with the long press and with the gate, the
  20-minute return, words of eight or fewer), `src/ui/keepSafeWire.test.ts`
  (the reload on another tab's switch, and the live build's tab reloading
  only after a switch's last write). The ornament guard reads every badge.
- Browser checks on the shipped build (no test hook) served by the
  production relay, Classic and Golden Age, no page or console error in
  any run:
  - 390 x 844 with real touch, the whole story: one player opens straight
    to Home with no roster written; Me shows "Add a player"; a new player
    picks a badge (7 offered, Let's play greyed until one is picked),
    starts in the guided battle with no trophies, in the same edition, and
    the first player's game waits whole. A new tab (a new visit) opens on
    Who is playing? before the guided battle; picking the first player
    brings back 1,150 trophies and the typed name. Two tabs: tab B
    switches, tab A reloads by itself into the new player. Remove a player
    offers the save code (a real CR1Z code), a tap on "Hold to remove"
    does nothing, a 2.6 s finger press removes the player and the sheet
    closes after the finger lifts, with nothing opened underneath.
  - 320 x 640 and 390 x 844 (touch), 1024 x 768 (touch tablet) and
    1440 x 900 (mouse): Who is playing?, the badge picker and the remove
    sheet fit with no scrolling, the Me card has no sideways scroll, the
    smallest text is 14 px (Classic phones) to 20.7 px (Golden Age
    tablet).
- Two things found in the browser and fixed: the finger lifting after a
  finished long press opened Add a player under it; and the arena kept
  drawing at full size behind the first Who is playing? screen.
- Gates: `tsc` clean; the whole suite 268 files / 3,925 tests, all pass
  (on a very busy machine 12 slow tests in 9 heavy files hit their time
  limit once and passed when run again on their own); `build:all` passes;
  no test hook in the shipped build; `git diff 81b23b6 -- src/game` and
  `-- server` both empty; SIM_VERSION 3, PROTOCOL_VERSION 3. The battle
  draws nothing new, so perf:budget was not run.
- Size of the shipped build against 23cf772 (same build command, 29 files
  each): everything 3,289,764 -> 3,328,733 bytes (+38,969, +1.2%); main
  script 1,248,666 -> 1,281,546 (gzip 431,626 -> 441,824, +10,198);
  styles 269,281 -> 275,370 (gzip 52,987 -> 53,835, +848).
- Fix pass (on `r8/integrate`), new tests: the page that switched writes
  no player key before its reload, even with a clock tick or the page
  hidden in between (a brand-new player's clock stays empty); the replay
  key is put aside and brought back with its player; the launch settle of
  a battle left mid-way is charged to the child who played it, before any
  switch; the removed game kept aside, written before the roster (storage
  full removes nothing), brought back with a new id and the same or a free
  badge, refused while four players are there; the remove sheet's hold
  after the gate; the corner's Bring back row. The browser checks of the
  remove sheet, the two-sum gate and Bring back are in
  round8-integration.md.

## Still open

- A tab of the live build that is in the very middle of saving a battle
  in the quarter of a second before it reloads could still add that
  battle's gold to the new player (round 6's two-tab merge). This build's
  own tabs refuse that write.
- A build older than the save backup round does not reload on its own; a
  tab of one left open is not covered (the same as for save loads).
- The profile crest (Me, Crest) is called الشعار and the player's picture
  الشارة: near words for a child. Which to rename (or whether the player
  badge should become the crest) is for the owner and the native reader.
  Since the fix pass its emblems hold no star and no crescent (a flower
  and a fish took their places, kept by index, so a saved choice stays).
- Bring back keeps only the last removed player; a second removal replaces
  it (the sheet says so).
- Who is playing? does not show for a tablet that keeps the game open for
  days without hiding it; Switch player on Me is always there.

## Arabic words to check (native reader)

| Arabic | English |
| --- | --- |
| مَن يلعب؟ | Who is playing? |
| لاعب جديد | New player |
| اختر شارتك. | Pick your badge. |
| يبدأ اللاعب الجديد من البداية. | A new player starts from the beginning. |
| هيا نلعب! | Let's play! |
| رجوع | Back |
| اللاعبون | Players |
| يلعب الآن | Playing now |
| بدّل اللاعب | Switch player |
| أضف لاعبًا | Add a player |
| غيّر الشارة | Change badge |
| أزل لاعبًا | Remove a player (button) |
| إزالة لاعب | Remove a player (title) |
| تتشاركون هذا الجهاز؟ لكل لاعب لعبته الخاصة. | Sharing this tablet? Each player keeps their own game. |
| أربعة لاعبين هو الحد الأقصى. | Four players is the most. |
| هذه الشارة للاعب آخر. | Another player has that badge. |
| أي لاعب تريد إزالته؟ | Which player should be removed? |
| ستُحذف لعبته من هذا الجهاز. | Their game will be gone from this tablet. |
| انسخ رمز حفظه أولًا للاحتفاظ بها. | Copy their save code first to keep it. |
| انسخ رمز حفظه | Copy their save code |
| اضغط مطولًا للإزالة | Hold to remove |
| إزالة | Remove |
| أُزيل اللاعب. | Player removed. |
| يمكن للكبار إعادته لاحقًا. | A grown-up can bring them back later. (replaces ستُحذف لعبته من هذا الجهاز.) |
| حتى إزالة لاعب آخر فقط. | Only until another player is removed. |
| أعِد لاعبًا | Bring back a player |
| آخر لاعب أُزيل من هذا الجهاز. | The last one removed from this tablet. |
| أعِده | Bring back (button) |
| عاد اللاعب! | They are back! |
| اطلب من أحد الكبار أن يحلّ مسألتين. | Ask a grown-up to answer two sums. |
| احتفظ بهذا الرمز. حمّله لاحقًا لتعود هذه اللعبة. | Keep this code. Load it later to bring this game back. |
| للكبار | For grown-ups |
| تتغيّر لعبة هذا اللاعب فقط. | Only this player's game changes. |
| عدد اللاعبين على هذا الجهاز: ٢ | Players on this tablet: 2 (was في هذا الجهاز; على as in the corner and the toasts) |
| يلعب الآن: صقر | Playing now: Falcon (spoken label) |
| صقر، الكؤوس: ٠ | Falcon: 0 trophies (spoken label) |
| طائرة ورقية، زهرة، راية، أسد، صقر، نخلة، قارب، طبل | kite, flower, banner, lion, falcon, palm, boat, drum |

Choices made: شارة ("badge") for the player's picture, so it is not
mixed up with الشعار, the profile crest on Me; مَن carries its fatha so it
reads "who" at once; the remove lines use the usual masculine for a child
of either kind (لعبته، حفظه).
