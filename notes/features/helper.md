# The Helper and Slower pace (S55, round 10)

Branch `r10/helper`, from ddbfdfe (rounds 1 to 9). Nothing in this track
changes the battle rules: `git diff 81b23b6 -- src/game` and `-- server` are
empty, SIM_VERSION and PROTOCOL_VERSION stay 3, nothing under `src/net`
changed.

## What it is (both editions)

For the youngest player in the family, in solo battles only, and only once a
grown-up allows it for that player:

- **The Grown-ups corner** (Settings, behind the grown-up check) has a new
  group, "Helper and slower pace" / «المساعد والسرعة الأبطأ», with one switch,
  "Allowed for this player" / «مسموح لهذا اللاعب». It is off for every player
  until a grown-up turns it on. With two or more players on the tablet the
  row shows whose switch it is ("Player: Lion", with the badge).
- **Battle setup** then shows "Help in battle" with two switches the child
  can turn off and on without a grown-up: "Helper" / «المساعد» ("Helps you
  defend when you stop.") and "Slower pace" / «سرعة أبطأ» ("The whole battle
  goes slower."). Before a grown-up allows them the group is not there at all.
- **In battle**, a small pill sits on the child's side, at the left end of
  the hand tray's top edge: the helper crest (a teal glove pointing up on a
  teal roundel) and "Helper", and a turtle and "Slower" when Slower pace is
  on. On a phone narrower than 360 px, or under 430 px with larger text, it
  shows the two pictures only (a screen reader still says what they are), so
  it stays clear of the King's health number.
- **The Helper** shares the child's hand and Sparks and only defends: when
  an enemy troop is on the child's half that none of the child's troops is
  fighting yet, and the child has not played for 2 seconds of battle time,
  it picks a card and shows it for one second (30 steps) with the helper
  crest as a small badge on that card's top corner and a thin teal frame
  round the card (round 10 review: it was a loose glove and a glow), then
  plays it in front of the enemy, between it and the child's
  towers. The card flies from the hand and flashes where it lands, as the
  child's own do.
- **It never plays a card the child is touching**: picked up, being dragged,
  or held (or rested on with a mouse) for its info. If the child picks up
  the card it is showing, it puts that card away and rests its 2 seconds
  before it shows another, so the child's own play comes first (round 10
  review: it used to show another card at once, and a child who followed
  its sign was led from card to card). While the child holds a card it keeps the Sparks that card needs,
  so the child's own play never fails because of the Helper. While a finger
  is down on a card it waits (its card stays shown) and plays only once the
  finger lifts, if the child did not play.
- **Slower pace** runs the whole battle at three quarters speed: the same
  battle steps, each shown for longer, and everything on the board (walking,
  attacks, effects) at the same slower speed. The countdown, the moment on
  the field after the battle and the results come at their normal speed.
  Replays and clips play at normal speed (or the ×2 / ×4 the pill shows).

Nothing else changes: no reward is reduced, nothing on the results or in
Watch again says a battle was helped, and the computer opponent plays as it
always does.

## Where each works (and why)

`src/match/assist.ts` (helperFits, slowerFits), checked by
`src/match/assist.test.ts` and in the browser:

| Battle | Helper | Slower pace |
|---|---|---|
| Trophy battles (Normal, party modes, Sandbox), the daily battle, drafts, the warm-up | yes | yes |
| Adventure Trail battles (Gatekeepers too) and Four Banners | yes | yes |
| Attack puzzles, defense puzzles and card trials (Challenges), the trail's puzzles | no | yes |
| Friend games | no | no |
| Family turns, Teach a grown-up | no | no |
| The guided first battle | no | no |
| Watching a replay or a show-me clip | no | no |

- Puzzles and challenges ask the child to defend (or count the cards they
  play), so a Helper would solve them; a slower clock solves nothing, it
  only gives time to think, so Slower pace is allowed there.
- Trail battles and Four Banners are battles against the computer with no
  one else to be fair to; the Helper only steps in for a child who stopped,
  and its plays count like the child's (the trail's "few cards" banner mark
  counts them too), so a run is still the child's own.
- Family turns must be fair to every member, so neither. Teach a grown-up:
  the child is the teacher. The guided battle: the coach holds and frees the
  battle step by step.
- Friend games: both players must meet the same game. The Helper is never
  armed there (an online start clears it) and Slower pace never applies (a
  friend game's clock is the lockstep's, not the solo clock).

## How it is built (battle rules untouched)

- `src/match/helper.ts` (BattleHelper): the Helper's choices, from the
  battle state, the step number and what the child touches, with no
  randomness. Which card: the cheapest in the hand that can fight the
  enemy, first in the hand on a tie; never a spell, a troop that only hits
  towers, or the Sparks collector; against a flyer, only a card that hits
  flyers. Where: 2.5 tiles in front of the enemy toward the child's towers
  (a building nearer the middle so it pulls the enemy in), with a few
  nearby spots tried if the rules refuse that one. After each play it rests
  2 seconds.
- `src/main.ts` asks it once before every sim step, at the very point where
  the child's taps land (before the step), and plays its move through the
  same path as a tap: `deployCard`, the trail's card count, and the battle's
  tape at that step. So Watch again plays a helped battle back exactly, and
  the tape has nothing that marks which play was whose.
- Slower pace multiplies only the solo clock (`clockRate`): the frame loop
  runs the same whole steps, fewer per second. Every step is the same step
  with the same moves at the same step numbers, so the battle ends the same.
- A fix found on the way: special battles (the daily battle, drafts,
  challenges, the warm-up, trail and banner battles) did not reset the step
  counter at their start, so a second such battle in one session was taped
  with step numbers carried over from the battle before, and its Watch again
  would not have played the same. `startSpecialBattle` now starts it at 0,
  as every other start does.
- Settings: `src/meta/helperSettings.ts`, one device key `cr-clone-helper`,
  each player's own (`perPlayer`): a grown-up's choice for a child on this
  tablet, so it never travels in a save code and a sibling never inherits it.
- On screen: `src/ui/helperSetup.ts` (the corner's group and Battle setup's
  group), `src/ui/helperWire.ts` (the corner's row seam), `src/ui/helperHud.ts`
  (the pill and the hand), `src/ui/helperArt.ts` (the glove and the crest),
  `src/ui/helperWords.ts` (every word, both languages),
  `src/ui/styles/helper.css`.

## Choices made for the owner (easy to change)

- **Both of the child's switches start on once a grown-up allows them**: a
  grown-up who turns this on for a 6-year-old means it to help at once, and
  a young child may not find the switches. Turning the allowance off and on
  again turns both on again. (`setHelperAllowed` in `meta/helperSettings.ts`.)
- **The cheapest card that can fight**: the point is that a young child can
  "just attack"; a cheap defender leaves the most Sparks for the child's own
  cards. (`chooseHelperCard`.)
- **Not when the child's own troops already fight that enemy** (one of them
  within 4 tiles that can hit it): the Helper is for an enemy nobody is
  stopping. It then helps against the next enemy that is free.
- **A 2-second rest after each of its plays**: it never empties the Sparks
  bar in a burst (`HELPER_REST_STEPS`).
- **Idle is counted in battle time** (60 steps), so with Slower pace the
  Helper waits a little longer on the clock (about 2.7 s), which suits the
  youngest. The battle's start counts as the child's last play.
- **The King's power counts as the child playing**, like a card.
- **The pill's place**: the left end of the hand tray's top edge, in both
  editions (the tray is laid out left to right in both: Next on the left);
  on a tablet held sideways it sits on top of the hand panel.
- **The Helper's sign on a card** is its crest (the same teal roundel as
  the pill) as a badge on the card's top start corner, growing to full size
  as its second runs (still with less motion), and a thin teal frame. No
  loose pointing glove and no glow: in the guided battle a white glove over
  a glowing card means "tap this card", and a child who did that was led on
  a chase (round 10 review). The level chip keeps the other top corner.
- **A turtle for Slower pace**: the same "slow" picture the card info uses
  for a slow deck.
- **No What's new line**: What's new is for what children will notice, and
  nobody notices this until a grown-up turns it on. Grown-ups find it in the
  Grown-ups corner. The "For grown-ups" card could name it in its list of
  settings that help; that line (`ACCESS` in `src/ui/grownUpsWords.ts`) must
  match the privacy page word for word, and the read-aloud track may change
  the same line this round, so it is left for the integration to write once.

## For the family's Arabic reader

Best effort; each line with its English and other choices. The child is
spoken to in the masculine, as everywhere in the game.

- المساعد والسرعة الأبطأ: "Helper and slower pace" (the corner's group).
  Other: المساعد والإيقاع الأبطأ (but «الإيقاع» is already the Music
  choice's word, «الإيقاع فقط»), المساعد واللعب الأبطأ.
- مسموح لهذا اللاعب: "Allowed for this player". Other: مسموحان لهذا اللاعب
  (the dual, for the two things), يُسمح بهما لهذا اللاعب.
- لمن يحتاج إلى عون، في المعارك ضد الكمبيوتر. ويستطيع الطفل إيقاف كلٍّ منهما
  في «إعداد المعركة».: "For a child who wants a hand, in games against the
  computer. The child can turn each off in Battle setup." (for grown-ups;
  round 10 review: it said "For the youngest" / «للأصغر سنًّا», which ties the
  Helper to age). Other: «لمن يريد بعض العون»، «لمن يحب أن يُعان».
- اللاعب: (then the badge's name, e.g. «اللاعب: أسد»): "Player: Lion",
  a label and a name, so nothing has to agree with the badge's name.
- مساعدة في المعركة: "Help in battle" (Battle setup's group). Other: العون
  في المعركة.
- المساعد: "Helper" (the switch, the pill). Other: المُعين (more literary),
  الرفيق ("companion"). Never سهل ("easy") or صغار ("little ones").
- يساعدك في الدفاع حين تتوقف.: "Helps you defend when you stop." Other:
  يدافع معك حين تتوقف.
- سرعة أبطأ: "Slower pace" (the switch). Other: لعب أبطأ، مهلًا.
- المعركة كلها أبطأ.: "The whole battle goes slower." Other: تمضي المعركة
  كلها أبطأ.
- أبطأ: "Slower" (the pill, next to the turtle).
- For a screen reader: المساعد معك في فريقك ("Your Helper is on your side"),
  سيلعب المساعد هذه البطاقة ("Helper plays this next", on the card),
  السرعة الأبطأ تعمل ("Slower pace is on").
- For the eye: the helper crest and hand (a teal glove with one finger out,
  never an open palm, so it cannot read as a hamsa); the turtle.

## Tests

- `src/match/helper.test.ts` (25): only with an enemy on the child's half
  (past the river's middle), the deepest one; only after 2 s idle; the
  battle's start counts as a play; steps back the moment the child plays;
  not where the child's troops already fight; rests 2 s after a play and
  never plays once the battle is over; the cheapest card that can fight,
  first in the hand on a tie, never a spell or a tower-only troop; only
  flyer-hitters against a flyer; nothing to play when nothing fits or is
  affordable; the spot is on the child's half and allowed; chooses another
  card when the child holds its first choice; puts its shown card away when
  the child touches it and shows another for a full second; waits while a
  finger is down; never the touched card and never while pressing over a
  whole battle of random touches every 0.2 s; its play spends the child's
  Sparks and turns the child's hand like a tap; keeps the held card's
  Sparks; puts its card away if the child spends the Sparks; the preview is
  exactly 30 steps (1 s) and its progress runs 0 to 1; three helped battles
  taped and played back to the same end with every move accepted; the same
  battle and touches give the same plays; a battle it never steps into is
  step for step the battle without it.
- `src/match/assist.test.ts` (12): the where-table above; the clock at 0.75
  until the battle ends; replays at their own speed; Slower pace runs the
  same steps in the same order with the same moves to the same end, at 30
  to 144 frames a second, taking a third longer on the clock; its tape plays
  back the same at normal speed.
- `src/meta/helperSettings.test.ts` (8): off until allowed (and with broken
  or blocked storage); the child's switches alone turn nothing on; once
  allowed both are on and the child turns each off and on; a grown-up's off
  turns both off and allowing again turns both on; the key is device,
  per player, never in a save code.
- `src/ui/helperSetup.test.ts` (13): the corner's switch in both editions,
  whose switch it is with two players, the corner's row seam; Battle
  setup's group absent until allowed and its two switches in both
  editions; the words a child reads are 8 words or fewer and never "easy",
  "baby" or "little" in either language; the pill and the hand in battle.
- `src/match/helperTape.test.ts` (3): a real helped battle kept on this
  build in the browser (8 taps by the child, 11 Helper plays) is a current
  tape, holds both kinds of play alike, and plays back to the same end.
- `src/ui/ornaments.test.ts` (2 more): the glove and the crest draw no
  star, no crescent (the crest's two circles share one centre) and no
  writing.

## How it was checked

All on this branch, in its own worktree. Servers on this track's own ports
(5621 to 5625), each stopped by its process number.

**Gates**

- `npx tsc --noEmit`: clean. `npm audit`: 0 vulnerabilities.
- `npx vitest run`: 340 files, 5,004 tests, all passing, exit 0, no
  "Unhandled" (ddbfdfe: 335 files, 4,941). The guards are in that run: i18n
  lint, tiny text, words per line, old names, ornaments (the glove and the
  crest added), links out, the online switch's source guard, the save-key
  registry scan (the new key registered), the brand test, and the replay
  fixtures (81b23b6, 094879b and the new helped tape below).
- `npm run build:all`: passes; no test hook in the shipped page
  (`typeof window.__cr` is "undefined" in every shipped run).
- `git diff 81b23b6 -- src/game` and `-- server`: empty. SIM_VERSION 3,
  PROTOCOL_VERSION 3, nothing under `src/net` changed.
- `tools/perf-budget.mjs --matrix` (what `npm run perf:budget` runs, here
  with `--url` on this track's hook build on port 5621, since the npm script
  opens its own server on a port outside this track's range): 26 runs, all
  within every gate, the same numbers as round 9 (Classic 390x844@2 empty
  95 calls / 254,568 triangles, fight 173 / 637,616; Golden Age 94 /
  252,468 and 184 / 662,480). Nothing here draws in 3D.

**Browser (hook build, `NODE_ENV=development VITE_RELAY_URL=same-origin`,
served by the production relay; real touches through Chrome's touch
events: taps, a 3.4 s hold on the grown-up check, drags; every screenshot
looked at)**

- The whole way in, Classic 390x844: Battle setup has no helper group
  before a grown-up allows it; Settings, Grown-ups corner, the hold, the
  switch on; Battle setup then shows Helper and Slower pace, both on;
  Start; the child does not play: the clock runs at 0.759 of normal; an
  enemy crosses and the helper hand shows over the Archers (a flyer was
  coming) for about 1.5 s of wall clock (one second of battle time at 0.75,
  plus the reading delay), then the Helper plays it in front of the enemy;
  the next time, the child presses and holds the very card it shows: the
  Helper puts it away, plays nothing while the finger is down, and the
  card stays in the hand.
- Close-ups at DPR 2 of the pill and the hand, both editions, 390x844,
  320x640 with the biggest text and 1024x768 (tablet, the hand panel): the
  hand sits on the card's top right corner and never covers the Sparks
  number; at 320 with the biggest text the pill shows its two pictures
  only and keeps clear of the King's health number; on the tablet the pill
  sits on top of the hand panel. In the Golden Age the pill reads right to
  left (المساعد then أبطأ).
- An Adventure Trail battle (both editions, Classic 390x844 and Golden Age
  320x640): Helper and Slower pace on, the clock at 0.749 / 0.751. The
  child drags the very card the Helper is showing onto the field, by a real
  drag: the Helper never plays it (none of its plays during the drag; it
  shows another card instead), the child's own play lands, and the Helper
  steps back.
- An attack puzzle (Challenges, both editions): no Helper and no crest,
  Slower pace on (the turtle alone), the clock at 0.740 / 0.745.
- Family turns with the Helper and Slower pace allowed and on (Classic
  390x844, Golden Age 320x640): no pill, no Helper, the clock at 0.995.
- A whole helped battle and Watch again (Classic 390x844 and Golden Age
  320x640): a trophy battle at Slower pace (180 s of battle in 245 s of
  wall clock; the Golden one went to overtime, 240 s in 332 s), the child
  playing a card by taps every 25 s or so (8 and 11 plays), the Helper
  defending between (11 and 16 plays), both won. Watch again from the
  results card: no Helper and no pill while watching, the replay at normal
  speed (then x2), and it ended exactly as played: every move accepted, the
  same result and the same checksum ("matched"). The results card has no
  mark of help; trophies and gold as usual. The Classic tape is now a test
  fixture (`src/match/fixtures/tape-helped-r10.json`,
  `src/match/helperTape.test.ts`).
- A show-me clip with this player's Slower pace on: it plays at 0.994
  (normal speed); with less motion the helper hand stands still.
- Friend games with the Helper and Slower pace allowed and on: this build
  with itself (Classic host, Golden Age guest), this build hosting ddbfdfe
  (Golden Age host, Classic guest), and ddbfdfe hosting this build
  (Classic host, Golden Age guest). Each: joined by code, both playing, the
  step counters moving together (about 165 steps in 12 s on each side), the
  sync checks agreeing (5 of 5), nothing taped, no Helper, no pill, no page
  error. (ddbfdfe was served through a small test front door whose game
  socket goes to the other build's relay, as in round 9.)

**Shipped build (`npm run build:all`, served by the production relay on
port 5622; no test hooks)**, Classic and Golden Age at 390x844, 320x640
with the biggest text and 1024x768: Battle setup has no helper group
before a grown-up allows it; the corner's hold, the switch; Battle setup's
two switches on; a battle with the pill; the helper hand on a card, then
that card played with no tap. No sideways scroll and no text under 12 px on
the corner, Battle setup or the battle, no page errors (10 runs).

**Owner pictures** (DPR 2, the shipped build, both editions): in the
round's scratch folder `r10/helper-owner` with `captions.txt`: the corner,
Battle setup, the helper hand over its next card, and its play.

## Still open / for later

- Not tried on real hardware or with a real 6-year-old: how long the
  Helper should wait (2 s), how long it shows its card (1 s) and how much
  slower Slower pace should be (0.75) are the card's numbers, untested
  with children. Each is one constant (`HELPER_IDLE_STEPS`,
  `HELPER_LEAD_STEPS`, `HELPER_REST_STEPS` in `src/match/helper.ts`,
  `SLOWER_PACE` in `src/match/assist.ts`).
- The "For grown-ups" card does not name the Helper yet (see Choices).
- Nothing in this track waits for round 11's rules release. A smarter
  Helper (one that reads the computer's own defence choices in
  `src/game/bot.ts`, which are not exported) would need it, but is not
  needed.
- Seen while checking, older than this round and against the owner's rules:
  a damage number over 500 prints with a five-point star before it ("★600":
  `damageLabel` marks it a crit in `src/render3d/popups.ts`, and the glyph
  atlas in `src/render3d/scene/fx/glyphs.ts` draws "*" as a star), and a
  stunned troop shows three "★" (`makeStunSprite` in
  `src/render3d/scene/views/troops.ts`). Both are drawing code under
  `src/render3d`, not battle rules.
