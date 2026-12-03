# Gifts (round 6, gifts track)

Branch `r6/gifts`, built on 6a916e7. Ideas S31, S32, S33, S34 and the
chest-and-gem part of S63. Nothing in a battle changes: `src/game` is
untouched, SIM_VERSION and PROTOCOL_VERSION stay 3, the relay is the same.

## What changed for children

### Gifts instead of chests (S31, S63)

- Every win brings a gift. In Classic it is a Kite Parcel (a parcel tied
  with string that a little kite flies in); in the Golden Age it is a
  هدية (a box in teal cloth with a gold ribbon). Big ones are blue and gold
  (Classic) or deep red and gold (Golden Age). No locks, no chests.
- The result screen shows the gift and what is inside, with an Open
  button: "Open it now, or later on Home." Open plays the reveal over
  Home. A gift not opened waits on the "Saved for later" shelf on Home.
  The shelf has no limit and no clock; gifts never go away.
- The first win of each day brings a big gift. There is no deadline and
  nothing to miss: the next day's first win is big again.
- Every loss (or draw) on the ladder pays the same "Good try bonus: +20
  gold". No chance, no roll.
- The 4-hour free chest, chest timers, the four chest slots and their
  row on Home are gone.
- The reveal is calmer: one gentle hop, the lid tips open, the cards land
  face up at once. No shaking, no slow legendary build, no spinning rays.
  With reduced motion nothing moves at all.

### Gems are gone (S31, S63)

- No gem counter, no "Open (N gems)", no gem prices, no gem rewards.
- Each gem a child had becomes 10 gold, once (see "The one save
  conversion" below).
- Crown Pass tiers that paid gems now give a big gift. Trophy Trail nodes
  that paid gems now pay bonus gold instead (50 gold at 250 trophies,
  then 50 more for every 1,000 trophies, the same 10 gold a gem).
- No chest or gem word is left in anything a child reads, in either
  edition. A test reads every `tr()` string to keep it that way.

### You see what is inside (S32)

- What a gift holds is decided the moment it is earned and saved with it:
  fixed gold (60 small, 120 big), shards that go round the child's deck in
  a fixed order, and sometimes a card. Nothing is rolled. The result
  screen, the shelf and the Gifts screen all show the contents before
  opening.
- I chose "see what is inside" over "pick 1 of 3". Seeing it needs no
  decision after every win and leaves nothing behind to wish for. Picking
  one of three would turn each win into a choice, and the two cards not
  picked feel like a loss.
- The card trail: the very first gift always brings a new card. After
  that every third gift brings the next card, in the order the arenas
  open them. Home shows it: "Next card on your trail: Wizard. It comes in
  3 gifts." (or "in your next gift!", or "Reach 400 trophies to find
  it." when the arena that has it is not open yet).
- No odds, no hidden counter, no dice. The old legendary counter is gone.
  Legendary cards come only through the trail, never as random shards.

### Crown Pass: nothing earned is lost (S33)

- When the month changes, every tier the child earned but did not collect
  is paid through the "Season over!" card: "You also had 10 rewards
  waiting: here they are." Gold is on the Collect button; gifts go on the
  shelf; tower flair and emotes are unlocked.
- A shard tier the child never chose goes to the first card the shard
  picker would have offered (a deck card first).
- The pass names its month only ("December 2026"). No days-left count.

### Quests wait (S34)

- Up to three quests are open. Progress is kept from day to day. A
  finished quest stays until the child collects it; a collected one makes
  room for a new quest the next day. The board is called "Quests" and,
  once one was collected, says "A new quest comes tomorrow for each one
  you collect."
- The Daily battle tile says "Today's battle: +100 gold", the amount the
  battle really pays. No clock.

## Choices made for the owner (easy to change)

| Choice | Value | Where |
| --- | --- | --- |
| Gold for each old gem | 10 | `GEM_GOLD`, src/meta/economy.ts |
| Gold in a gift | small 60, big 120 | `GIFT_GOLD`, src/meta/gifts.ts |
| Shards in a small gift | common 4, rare 2, epic 1 (big: double, plus one card outside the deck) | `GIFT_SHARDS`, src/meta/gifts.ts |
| A card on the trail | first gift, then every 3rd | `CARD_EVERY`, src/meta/gifts.ts |
| Card already owned when opened | turns into shards (10 / 6 / 3 / 2 by rarity) | `CARD_DUP_SHARDS`, src/meta/gifts.ts |
| First win of the day | big gift | `matchGift`, src/meta/gifts.ts |
| Loss or draw | +20 gold | `LOSS_BONUS_GOLD`, src/meta/gifts.ts |
| Daily battle | +100 gold | `DAILY_BATTLE_GOLD`, src/meta/economy.ts |
| Pass tiers that paid gems | big gift | `passRewards`, src/meta/pass.ts |
| Trail nodes that paid gems | bonus gold | `roadBonusGold`, src/meta/roadRewards.ts |
| Shard tier never chosen | first card the picker offers | `passLeftovers`, src/meta/pass.ts |
| Names | Kite Parcel / Big Kite Parcel; هدية / هدية كبيرة | `giftName`, src/ui/giftLook.ts |

Why 10 gold a gem: gems only ever paid to skip a chest's wait. 10 gems
opened one chest early, and a chest held about 60 to 120 gold, so 10 gems
pay 100. It is a round number a child can check (37 gems became 370 gold),
and the pass's 10-gem tiers sat between gold tiers of 80 to 300.

## The one save conversion

`src/meta/giftConvert.ts`, run once at start before anything reads the
profile (src/main.ts), and on a pasted save code before the confirm screen
shows what the save holds.

- Gems become gold at 10 each.
- Each old chest becomes a gift with its contents decided then: a Rare
  chest a big gift, the others small ones. A free chest already waiting
  becomes a small gift; one still cooling down does not. A Draft run
  chest still waiting in the reward inbox becomes a gift too.
- The old keys are cleared: `cr-clone-gems`, `cr-clone-chests`,
  `cr-clone-free-chest-at`, `cr-clone-legendary-pity`,
  `cr-clone-chests-earned`. Card ids, other storage keys, cache names and
  `data-edition` stay.
- It writes a record with the gold it is aiming for before it changes
  anything. Run again, or cut off half way and run on the next start, it
  never pays twice. It never lowers gold, cards, shards or trophies.
- New storage key: `cr-clone-gifts` (progress, travels in save codes;
  registered in src/meta/saveKeys.ts).
- Save code format stays 1. An older build loading a code made here
  ignores `cr-clone-gifts`: it shows 0 gems, empty chest slots and no
  shelf, and loads everything else. The gifts are still in the code. A
  code the older build makes again would not carry them.

## How it was checked

- Real saves made on 6a916e7 in the browser (fake clock) and kept as
  save codes in src/meta/giftConvert.testkit.ts:
  - A, Classic, 30 Nov: 874 gold, 37 gems, four chests mid-timer, the
    free chest waiting, two quests finished not collected, a pass with
    120 crowns and 2 of 12 tiers collected. Opened in December: 1,244
    gold (874 + 370), 9 gifts on the shelf, the Season over card with
    10 rewards waiting (+687 gold, 4 gifts, shards, gilded towers).
  - B, Golden Age, 29 Nov: no gems, one chest mid-timer, the free chest
    cooling down, 60 crowns.
  - C, a new player, 1 Dec: the first chest not yet opened. It became
    the first gift and still brings the guaranteed new card (Skeletons).
- Tests: 234 files, 3,513 tests, all pass (6a916e7: 232 files, 3,486).
  New: gifts.test.ts, giftConvert.test.ts, giftWords.test.ts; more cases
  in quests, pass, road, economy, saveCode, saveSheet, result, reveal,
  home and Arabic wording tests.
- Browser, production build, both editions: phones 390x844 and 320x640
  with real touch, a tablet 1024x768 with touch, 1440x900 with a mouse.
  Home (no gem chip, no chest row, shelf, next card, Season over card),
  opening from the shelf, the Gifts screen from Shop, the Crown Pass
  (month only), Trophy Trail claims, the Events tab (Daily battle line),
  a reveal with reduced motion, the new-player save. On a hook build:
  a win (gift row, Open from the result screen) and a loss (Good try
  bonus). No text under 12 px, no sideways scroll, no page errors.
- `git diff 6a916e7 -- src/game` is empty. perf:budget not run: nothing
  drawn in a battle changed (only the DOM result card after the battle).
- Shipped size: 3,216,761 bytes against 3,216,629 on 6a916e7 (+132).
  Main script +2,169 bytes (+824 gzipped), stylesheet −2,037 (−395).

## What is open

- The pw track also changes the Crown Pass (src/meta/pass.ts, the pass
  screen) and src/meta/saveKeys.ts: expect merge conflicts there.
- Tiers an older build already dropped at an earlier month change cannot
  be found again; only tiers still on the pass are paid.
- The first commit alone fails the key registry test; the next commit
  registers the key.
- Internal names keep "chest": the `chest` icon id, the `chest-10`
  achievement id and its `chests` counter, `openChests`, the chests.ts
  and chestReveal.ts file names, CSS classes. No child reads them.
- The gift art is CSS only (no new image or font, nothing to license).

## Arabic words to check

- هدية / هدية كبيرة: the gift / the big gift (names).
- هدية واحدة، هديتان، هديتين، ٣ هدايا، ١١ هديةً، ١٠٠ هدية: gift counts.
- مكافأة واحدة، مكافأتان، مكافأتين، ١٠ مكافآت، ١٢ مكافأةً: reward counts.
- محفوظة لوقت لاحق: Saved for later. محفوظة لك: Kept for you.
- الشهر الماضي: Last month. أول فوز اليوم: First win today. فوز: A win.
- افتحها الآن أو لاحقًا من الرئيسية.: Open it now, or later on Home.
- مكافأة المحاولة: +٢٠ ذهب: Good try bonus: +20 gold.
- البطاقة التالية في طريقك: Next card on your trail.
- تأتي في هديتك القادمة!: It comes in your next gift!
- تأتي بعد ٣ هدايا.: It comes in 3 gifts.
- ابلغ ٤٠٠ كأس لتجدها.: Reach 400 trophies to find it.
- الهدايا: Gifts (screen title). هداياك: Your gifts. كل فوز يجلب هدية: Every win brings a gift.
- كل فوز يجلب هدية. افتحها الآن أو احفظها لوقت لاحق. أول فوز كل يوم يجلب هدية كبيرة.: Every win brings a gift. Open it now or keep it for later. Your first win each day brings a big one.
- لا هدايا بانتظارك. انتصر في معركة لتربح واحدة!: No gifts waiting. Win a battle to earn one!
- هديتك الجديدة: اضغطها!: Your new gift: tap it!
- فُتحت من قبل: Already opened.
- وكانت لديك ١٠ مكافآت بانتظارك: ها هي.: You also had 10 rewards waiting: here they are.
- كانت لديك ٣ مكافآت بانتظارك: ها هي.: You had 3 rewards waiting: here they are.
- مكافآت تذكرة التاج: Crown Pass rewards. أبراج مذهّبة / أبراج مرصّعة: Gilded / Jeweled towers. تعبير جديد: New emote.
- +٦٨٧ ذهب. ٤ هدايا على رفّك!: +687 gold. 4 gifts on your shelf!
- اكتملت سلسلة الانتقاء! هدية كبيرة على رفّك: Draft run complete! A Big Kite Parcel is on your shelf.
- بطاقات جديدة قد تأتي في هداياك:: New cards can come in your gifts:
- تأتي في هدية: It comes in a gift. هدايا (card lock chip): In gifts.
- قد تأتي في هدية الآن.: It can come in a gift now.
- اصعد سلّم الكؤوس: كل ساحة تضيف بطاقات جديدة إلى هداياك.: Climb the trophy trail: each arena adds new cards to your gifts.
- افتح الهدايا أو اصنعها بالذهب.: Open gifts, or craft them with gold.
- افتح ١٠ هدايا: Open 10 gifts. هدايا مفتوحة: Gifts opened.
- هديتك الأولى بانتظارك في الرئيسية.: Your first gift is waiting at Home.
- المهام: Quests. تأتي مهمة جديدة غدًا مكان كل مهمة تستلمها.: A new quest comes tomorrow for each one you collect.
- معركة اليوم: +١٠٠ ذهب: Today's battle: +100 gold.

## Hand-off: Home and tabs track

Home changed as little as possible. The chest row and the gem chip are
gone. Two new pieces are self-contained; place them where they fit:

- `giftShelf(ctx, after)` in src/ui/screens/chests.ts: the "Saved for
  later" shelf. Returns an element, or null when no gift waits. `after`
  runs once a gift was opened (redraw the host). Today: Battle tab,
  column b, first (src/ui/screens/home.ts, `battleTab`).
- `nextCardGoal(ctx)` in the same file: "Next card on your trail".
  Returns an element, or null when every card is found. Today: right
  after the shelf, before the quests.
- `giftGuideShowing()` (same file): true while the pointer hand shows on
  the shelf after the first win; Home uses it to hold other pop-ups back.
- The Gifts screen: `ctx.openChests()` (src/ui/screens/chests.ts,
  `openChests`), reached from the Shop tab's "Your gifts" card
  (home.ts, `shopTab`). It shows the next card and every gift in a grid.
- The Season over and Crown Pass rewards cards, the pass pill and the
  Trophy Trail button fill the `battle-top` slot (src/meta/rewardsWire.ts).
- The result screen's gift row is in src/render3d/result.ts; its Open
  button calls `onOpenGift` in src/main.ts, which opens Home and plays
  `openGiftFlow(ctx, id)` over it.
- Styles: `.rw-shelf*`, `.rw-goal*`, `.rw-gift*` (the gift art) and
  `.rw-gift-room` in src/ui/styles/rewards.css; the tablet width of the
  Gifts screen in src/ui/styles/tablet.css.
