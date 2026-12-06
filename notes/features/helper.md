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
  hand (the teal-cuffed glove) on that card's corner and a teal glow round
  the card, then plays it in front of the enemy, between it and the child's
  towers. The card flies from the hand and flashes where it lands, as the
  child's own do.
- **It never plays a card the child is touching**: picked up, being dragged,
  or held (or rested on with a mouse) for its info. If the child touches the
  card it is showing, it puts that card away and shows another for a full
  second. While the child holds a card it keeps the Sparks that card needs,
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
- **The helper hand** is a teal-cuffed glove pointing at the card's top
  right corner, leaning past it, so it never covers the Sparks number at
  the bar's left end; it lowers onto the card as its second runs (still
  with less motion).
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
- للأصغر سنًّا، في المعارك ضد الكمبيوتر. ويستطيع الطفل إيقاف كلٍّ منهما في
  «إعداد المعركة».: "For the youngest, in games against the computer. The
  child can turn each off in Battle setup." (for grown-ups).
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
- `src/meta/helperSettings.test.ts` (9): off until allowed (and with broken
  or blocked storage); the child's switches alone turn nothing on; once
  allowed both are on and the child turns each off and on; a grown-up's off
  turns both off and allowing again turns both on; the key is device,
  per player, never in a save code.
- `src/ui/helperSetup.test.ts` (13): the corner's switch in both editions,
  whose switch it is with two players, the corner's row seam; Battle
  setup's group absent until allowed and its two switches in both
  editions; the words a child reads are 8 words or fewer and never "easy",
  "baby" or "little" in either language; the pill and the hand in battle.
- `src/ui/ornaments.test.ts`: the glove and the crest draw no star, no
  crescent (the crest's two circles share one centre) and no writing.

## How it was checked in the browser

Hook build (`NODE_ENV=development VITE_RELAY_URL=same-origin npx vite build`)
served by the production relay on port 5621; real touches through Chrome's
touch events (taps, a 3.4 s hold on the grown-up check, a drag); every
screenshot looked at. See "Browser runs" below for each run's result.

## Browser runs

(filled in as they finish)

## Still open / for later

- The "For grown-ups" card does not name the Helper yet (see Choices).
- Seen while checking, older than this round and against the owner's rules:
  a damage number over 500 prints with a five-point star before it ("★600":
  `damageLabel` marks it a crit in `src/render3d/popups.ts`, and the glyph
  atlas in `src/render3d/scene/fx/glyphs.ts` draws "*" as a star), and a
  stunned troop shows three "★" (`makeStunSprite` in
  `src/render3d/scene/views/troops.ts`). Both are drawing code under
  `src/render3d`, not battle rules.
