# Round 11 content re-tune (S44 with S39 and S38)

Track `r11/content-retune`, from `r11/rules-core` (b9ae4b0). It uses the
rules core's setup options (`src/game/setup.ts`: buildings standing at the
start, a side tower that starts damaged, troops that hold their spot, each
side's own Sparks) to build the real versions of what rounds 9 and 10 could
only approximate, and re-checks the puzzles, the trail, Four Banners, the
clips and the saved test battles. No battle rule changes here: everything is
content (`src/content`), its runner (`src/match`), its words and its tests,
plus one fix in the battle screen found while checking it (the start card's
time to read, below).

Status: built and checked in both editions, gates green (see "What is
left" and "How it was checked").

## What children will notice

### Attack puzzles (Challenges, Attack puzzles), now ten

- **Break Through** (2 suns, changed): a Bone Camp (Golden Age «المعسكر»)
  stands before their left tower from the start and never wears down; it
  keeps sending Skeletons. "A Bone Camp guards the left. Get past it!" /
  «المعسكر يحرس اليسار. تجاوزه!». The hint is the same (Valkyrie first,
  then the Giant). Before, three waves of Skeletons marched out at set
  times.
- **Just Three Cards** (2 suns, changed): their Archers wait by the left
  tower (they hold their spot), and your Sparks start full, so the Giant
  and the Musketeer can go together. "Full Sparks! Win with exactly
  these three cards." / «شراراتك ممتلئة! اربح بهذه البطاقات الثلاث فقط.».
  Before, the shooters marched out at 0:20, so a slow child met them on
  their own side.
- **The Final Spell** (1 sun, new): their right tower starts nearly down
  (300 of 2,534) and a Little Steel Guard and a Musketeer hold the bridge,
  so a lone troop push fails; two spells finish it. "Their tower is almost
  down. Use spells!" / «برجهم على وشك السقوط. استعمل الحيل!». Gold 30.
- **The Fort** (3 suns, new): a Cannon that never wears down stands before
  their right tower and a Knight holds the bridge; seven cards are enough.
  "A Cannon and a Knight guard the right." / «منجنيق وفارس يحرسان
  اليمين.». Gold 50.
- The other six puzzles are unchanged.

### The Adventure Trail

- **Break the Fort** (part 4, was Builders' Yard; id `adv-builders`): a
  Cannon stands before each of their side towers from the start and never
  wears down. "Their fort stands from the start. Break in!" / «حصنهم قائم
  منذ البداية. اقتحمه!». Its picture is the builder's hammer ("A fort to
  break" / «حصن للاقتحام»). The computer plays a little gentler (level 2 →
  1.7, its harder battle 2.6 → 2.3) so the battle stays in its band.
- **Race to the King** (part 3, id `adv-race`): they start with an empty
  Sparks bar instead of a weaker King. "They start with no Sparks. Race
  them!" / «يبدؤون بلا شرارات. سابِقهم!». Its picture is the turtle ("They
  start with fewer Sparks" / «يبدؤون بشرارات أقل»). Their computer plays a
  little quicker (1.25 → 1.7); the harder battle starts as usual (both
  sides with 5 Sparks) at 2.4 (was 2.1 with a King of 2,400).
- **Watch again** now keeps trail battles with a weaker King, a fort or
  fewer Sparks for them (First Steps, Break the Fort, Race to the King):
  the replay rebuilds how the battle started. Puzzle battles and battles
  with marching troops are still not kept.

### What's new (round 11's sheet)

A small tile: "New puzzles: break a fort!" / «ألغاز جديدة: اقتحم الحصن!»,
a tower with the builder's hammer, in both editions, with friend games on or
off.

### The start card stays to be read

The card at the start of a puzzle or trail battle (its name and line, for
example "Race to the King / They start with no Sparks. Race them!") is meant
to stay 5.2 seconds (9 with a hint). In the browser it showed for only about
2.4: its time ran while the battle was still being built after Play. Now its
time counts over the frames it is drawn on (one long frame counts for at most
a quarter of a second), so it shows about 5.5 seconds and is still up at
"Fight!". With no frame drawn at all it goes on time as before. This touches
every puzzle, trail and survive-challenge start card, in both editions.

### Progress is kept

Every changed puzzle and battle kept its id, so a child who solved or won
it keeps it solved or won, with its banner marks and its harder battle, and
never gets first-win gold twice (`src/content/retunedProgress.test.ts`
reads the stores exactly as e4b43cc wrote them). The two new puzzles start
unsolved.

## What changed underneath

- `Puzzle.setup` (`src/content/puzzles.ts`), passed to the challenge's
  `setup` by `puzzleChallenge` (`src/match/puzzleRun.ts`), so
  `prepareTutorialBattle` applies it (the rules core's own step).
- `TrailBattle.setup` and `HardVersion.setup` (null: the ordinary start)
  in `src/content/adventure.ts`; new twists `fort` (hammer) and `less`
  (turtle) with their words in `src/ui/adventureWords.ts`.
- `src/match/adventureRun.ts`: `TrailSetup.start` = the battle's setup for
  its version with the weaker King folded in (`trailStart`). Bot battles and
  puzzle battles both start from it (the weaker King is now a setup's
  `towerHp.king`, which does exactly what `enemyKingHp` did: health and bar
  both smaller, asleep). The gentler try keeps the start (the computer is
  what gets gentler).
- `src/match/kindTapes.ts`: a trail battle's tape carries `start`, so a
  weaker King, a fort or fewer Sparks no longer stop a battle being kept;
  `sameStart` still checks every start before taping.
- What's new: the `fort` picture and the small tile (`src/ui/whatsNew.ts`).
- The start card's time (`src/render3d/hud.ts`): `hideGoalCard` waits until
  the card has been drawn for its time (`goalShownMs`, added up in
  `update()`, each frame at most `GOAL_FRAME_CAP_MS` = 250 ms); once
  something else hid it (the battle ended) its timer only tidies up.
  `GOAL_CARD_MS` and `GOAL_HINT_MS` are exported for the test
  (`src/render3d/startCardTime.test.ts`). No other track changes this code.
- Tests: `src/content/puzzles.test.ts` (the two new plans; round 11's
  goals: a fort, a never-wearing building, a damaged tower, guards, full
  Sparks; every setup has no `setupProblems`; hints may name the fort's and
  the guards' cards; a child following the hint and a slower child,
  `childLike` and `slowChild` in `src/content/puzzleSolver.testkit.ts`), `src/content/adventureTrail.test.ts` (fort and less
  twists set up what they say, the fort never wears down, the gentler try
  keeps it, the race's harder battle starts as usual, no `setupProblems`),
  `src/match/kindTapes.test.ts` (kept exactly when no marching troops or
  goal; the three round 11 starts taped and played back to the same end),
  `src/ui/readAloudScreens.test.ts` (each new or changed puzzle and trail
  row reads its name and its new line, both editions),
  `src/ui/whatsNew.test.ts` (the tile), `src/content/retunedProgress.test.ts`.

## Choices made (easy to change), and why

- **Which puzzles changed.** Only where the old version was an
  approximation of a defence: Break Through (marching Skeletons → a Bone
  Camp fort and Skeleton guards) and Just Three Cards (shooters at 0:20 →
  shooters waiting by the tower, as its hint always said). The other
  puzzles' marching troops were tried as guards too: most plans then
  failed and every puzzle needed new plans, so they stay as children know
  them. Defend, Then Strike keeps its marching push (that is the puzzle).
- **Full Sparks in Just Three Cards.** With the shooters waiting by the
  tower from the start, the Giant needs the Musketeer right behind him; the
  three cards cost 13 Sparks, so the puzzle starts with a full bar (shown
  by the bar itself and said in the line).
- **Just Three Cards: Archers alone wait by the tower** (first built with a
  Musketeer beside them). In the browser, a scripted child who played the
  Fireball about three seconds after it could go down lost twice, and a
  "slower child" (below) won only 7 tries in 30 (the round 9 version with
  shooters marching out: 27). With the Archers alone: 30 in 30, and a
  near-random child still wins only 7 in 20 (the 2-sun limit is under 10).
  The hint stays right: the Archers are "the shooters by the tower"
  («الرماة» is the Golden Age Archers' own name).
- **Ten puzzles** (the card asks 8 to 10): 4 with one sun, 3 with two, 3
  with three.
- **Forgiving a child's timing.** The first versions of Break Through (a
  Bone Camp right in the lane with Skeletons holding the bridge) and The
  Fort (six cards) were won by their exact plans but by only two children
  in three who followed the hint with their own pauses and aim: the camp's
  Skeletons come every 6 s, so when the Valkyrie arrived mattered too much.
  Now the Bone Camp stands alone, a tile towards the middle, and The Fort
  allows seven cards: such a child wins 97% and 100% of tries. A test now
  plays every puzzle's plan that way (`childLike` in
  `puzzleSolver.testkit.ts`): at least 70% for every puzzle (Six Cards,
  from round 9, is the lowest at 73%), at least 90% for round 11's.
  A second test plays round 11's four puzzles as a **slower child**
  (`slowChild`: looks at the start card for up to 8.5 s and plays each card
  up to 5 s after it could go down, as a child who watches the Giant walk):
  at least 21 of 30 each (Break Through 22, the others 30; Break Through's
  round 9 version won 3).
- **The fort never wears down** (`wears: false`) in Break Through, The Fort
  and Break the Fort: a fort that crumbles on its own in 30 s would teach
  waiting, not breaking in.
- **Break the Fort: two Cannons.** A Cannon and a Bone Camp made the
  battle a wall for the starter deck (17% to 25%); two Cannons keep every
  band. The trail's name changed from Builders' Yard to Break the Fort (the
  card's words); its deck still builds.
- **Race to the King: "they start with less" as no Sparks at the start,
  the same pace after.** A slower pace for them all battle made it a
  walkover (91% to 100%); an empty bar at the start keeps the old battle's
  feel (84% against 75% before). The weaker King went, so the battle has one
  twist.
- **No guards on the trail's puzzle battles.** With guards instead of
  marching troops their harder battle ("keep your towers") would be no
  harder, so they keep their marching troops.
- **The gentler try keeps the fort and the empty bar**: the twist is the
  battle; the computer is what gets gentler.
- **Round 11's other tracks**: this track does not lead the trail's or Four
  Banners' computers with theme cards (the twists track's `leadWith`), and
  does not change cards (the new-cards track). The trial merge below
  checks the bands with their branches as they stood.

## Rates (the tests' seeds; typical / harder / gentler / starter deck)

| battle | before | now |
|---|---|---|
| adv-race | 75% / 63% / 92% / 75% | 84% / 63% / 92% / 75% |
| adv-builders | 72% / 38% / 100% / 67% | 59% / 19% / 67% / 75% |

Gentlest try for a Friendly-level child: 85% both. Ground-only deck's
gentlest try: Race 100%, Fort 85%. Every other battle and the Gatekeepers'
curve unchanged (gk 83%, 80%, 73%, 68%, 60%, 55%).

Puzzles (scripted plan, also 2 and 4 s late; three naive players down the
goal's lane; 20 near-random children):

| puzzle | plan | a child following the hint | a slower child | naive | random |
|---|---|---|---|---|---|
| atk-last-spell (1) | won at 5.7 s | 30/30 | 30/30 | 3 of 3 | 20/20 |
| atk-three-cards (2) | won at 18.5-22.5 s | 30/30 | 30/30 | 3 of 3 | 7/20 |
| atk-break-through (2) | won at 39-41 s | 29/30 | 22/30 | 0 of 3 | 0/20 |
| atk-the-fort (3) | won at 55 s | 30/30 | 30/30 | 3 of 3 | 4/20 |

"A child following the hint": 30 tries, a look at the start card first
(0.5 to 3.5 s), a pause of 0.6 to 3.1 s after each card, each dropped up to
0.6 tiles off the spot. "A slower child": the same, but a look of up to 8.5 s
and each card up to 5 s after it could go down. The other puzzles (a child
following the hint): First Crown, Four Cards, The Tired King and Defend,
Then Strike 100%, Both Towers 93%, Six Cards 73%. As a slower child: First
Crown 27/30, Four Cards 25/30, Six Cards 6/30 (three suns, from round 9),
The Tired King 7/30 only because its plan has just two cards and the
slower child stops there (any child who keeps playing wins it: near-random
children 20 of 20).

## For the family's Arabic reader

Every Arabic line is best effort; each says where it shows, why, and what
else could be said. Card names are the Golden Age's (المعسكر, منجنيق، فارس،
مبارز، حامل البندقية، قذيفة النفط، وابل السهام). No line pairs an adjective
with a card's name; a verb or pronoun after a card name follows its gender.

- «المعسكر يحرس اليسار. تجاوزه!» (Break Through's line). المعسكر is
  masculine, so يحرس and تجاوزه. Alternatives: «المعسكر يحمي اليسار.
  تخطَّه!», «معسكرهم يحرس اليسار. تجاوزه!».
- «شراراتك ممتلئة! اربح بهذه البطاقات الثلاث فقط.» (Just Three Cards'
  line: "Full Sparks!"). Alternatives: «تبدأ بشرارات كاملة! …», «شراراتك
  كاملة! …».
- «الضربة الأخيرة» (The Final Spell's name: "the final blow"; the game's
  word for spells, الحيل, would read «الحيلة الأخيرة», "the last trick").
  Alternatives: «الحيلة الأخيرة», «اللمسة الأخيرة».
- «برجهم على وشك السقوط. استعمل الحيل!» (its line). Alternatives: «برجهم
  يكاد يسقط. استعمل الحيل!», «… استخدم الحيل!».
- «قذيفة النفط على البرج. ثم وابل السهام أيضًا.» (its hint, after two
  misses). Alternative: «… ثم أضف وابل السهام.».
- «الحصن» (The Fort's name). Alternatives: «القلعة» (a castle; الحصن is
  smaller, a fort), «الحصن الصغير».
- «منجنيق وفارس يحرسان اليمين.» (its line). Both masculine, so the dual
  يحرسان. Alternative: «يحرس اليمينَ منجنيقٌ وفارس.».
- «فيل الحرب في المقدمة. قذيفة النفط على المنجنيق والفارس.» (its hint).
  Alternative: «… ثم قذيفة النفط على المنجنيق والفارس.».
- «اقتحم الحصن» (the trail's Break the Fort). Alternatives: «اكسر الحصن»,
  «حصن البنّائين».
- «حصنهم قائم منذ البداية. اقتحمه!» (its line). Alternatives: «حصنهم مبنيّ
  من قبل. اقتحمه!», «حصنهم جاهز منذ البداية…».
- «يبدؤون بلا شرارات. سابِقهم!» (Race to the King's new line). The kasra on
  سابِقهم keeps it from reading as سابقُهم ("their former"). Alternatives:
  «شراراتهم فارغة في البداية. سابقهم!», «يبدؤون بلا شرارات. أسرِع!».
- «حصن للاقتحام» (the fort picture's words, for a screen reader).
  Alternatives: «حصن تقتحمه», «حصنهم».
- «يبدؤون بشرارات أقل» (the turtle picture's words). Alternative:
  «شراراتهم أقل».
- «ألغاز جديدة: اقتحم الحصن!» (What's new tile). Alternatives: «ألغاز
  جديدة وحصون للاقتحام», «حصون تقتحمها في الألغاز».
- Kept unchanged on purpose: Just Three Cards' hint «فيل الحرب، ثم حامل
  البندقية خلفه. قذيفة النفط على الرماة قرب البرج.» (round 9). Now only
  Archers wait by the tower, and «رماة» is the Golden Age Archers' own
  name, so the hint names exactly what the child sees.

## Trial merge with the other round 11 tracks

So the bands are known to hold with the re-tuned computers, this branch
(7c29229) was merged with `r11/twists-and-head-start` (e23935b: themed
computers, lane shield, Big Finish, head start) and `r11/new-cards`
(d93b083: Lamp Keeper, Toymaker, Kite Flyer) in a scratch worktree on no
branch (nothing of it is committed anywhere). The conflicts and how they
were settled there (the integrator meets the same ones):

- `src/content/adventure.ts`, Break the Fort: this branch's twist, name,
  line, level 1.7 and fort, with the twists track's
  `leadWith: ["cannon", "tombstone"]` inside `foe`.
- `src/ui/whatsNew.ts` and its test: every track's tiles and tests kept
  (this track's `fort` tile last).
- `src/content/bannerFoes.ts` (new-cards against twists): the new-cards
  decks with the twists track's theme lists, **except Two Banners' Wall Bot
  (`walls-2`), which leads with `["cannon"]` only**: with the Bone Camp
  leading too, a beginner with the new cards beat it 19 times in 20 (the
  walkover rule allows 18). With the Cannon alone, or no theme, every Four
  Banners test passes.

Results on the merged code: every puzzle test passes (the scripted plans,
naive and near-random players, the stars). Every trail battle stays in its
band; Break the Fort 63% / 38% / 100% / 75%, Race to the King 84% / 63% /
92% / 75%; the Gatekeepers 83%, 80%, 73%, 68%, 68%, 55% (the twists track's
curve); every gentlest try at least 50% for a Friendly-level child and at
least 45% for a ground-only deck. Four Banners passes with the Wall Bot
change above. The golden battle, the replay fixtures and the clips were not
re-recorded there: the other tracks' rule changes do that.

Later (after 2a50e90 and 123f498 changed two puzzles) the scratch merge took
this branch again: `src/content/puzzles.test.ts` passes there too, 65 of 65
(the trail had not changed since). `git merge-tree` against
`r11/team-play` (ccb944a): only `src/ui/whatsNew.ts` conflicts (the tile
lists); `src/render3d/hud.ts` merges by itself.

## What is left

- Measured by the game's own bot standing in for a child, never by
  children: a few real tries would tell whether The Fort feels like three
  suns and Break Through like two, and whether a real slow child wins Just
  Three Cards as easily as the slower test child does.
- Every browser check ran in headless Chromium on this machine; nothing was
  tried on a family tablet (the start card fix matters most there).
- The merge itself is the integrator's (see above).

## How it was checked

- Puzzles: `src/content/puzzles.test.ts`, 65 tests (plans, a slower child,
  naive and near-random children, the stars). Numbers in "Rates" above.
- Trail: `src/content/adventureBalance1-5.test.ts` and
  `adventureGates.test.ts`, 79 tests (rates above, `ADVENTURE_RATES=1`).
- Four Banners (`bannerBalance2/4`, `bannerFoes`), the defence puzzles
  (`src/game/challenges.test.ts`), the clips (`clips.test.ts`) and the
  golden battle pass unchanged. `npm run clips` and `npm run tapes` were run
  again on the final code and change nothing (no battle rule changed here).
- Progress: `src/content/retunedProgress.test.ts`; read-aloud:
  `src/ui/readAloudScreens.test.ts`; What's new: `src/ui/whatsNew.test.ts`;
  Watch again: `src/match/kindTapes.test.ts`; the start card:
  `src/render3d/startCardTime.test.ts` (6 tests).
- Gates on the final code: `npx tsc --noEmit` clean; `npx vitest run` 367
  files, 5,342 tests, exit 0, no "Unhandled"; `npm run build:all` passes
  and the test hooks are not in `dist/assets`; `npm audit` 0
  vulnerabilities; the speed check below.
- Speed check: `node tools/perf-budget.mjs --matrix --url` against a hook
  build of the final code served by the production relay (port 5851): 26
  runs, all within every gate (fight at most 191 calls and 681,932
  triangles; empty at most 101 calls and 279,660 triangles; at most 72
  textures). Content and a start card add nothing to draw.

Browser checks (ports 5851 and 5852, each server stopped by its PID; every
screenshot looked at; no text under 12 px, nothing scrolling sideways, no
page or console errors in any run):

1. Challenges and Adventure lists, read-aloud on Tap: Classic 390x844 touch
   and Golden Age 320x640 with the biggest text (hook build), Classic
   1024x768 and Golden Age 390x844 touch (shipped build). Each new or
   changed puzzle and trail row shows its line and its speaker; Break the
   Fort is the open battle with its hammer picture.
2. What's new: Golden Age 390x844, Classic 320x640 biggest text (hook),
   Golden Age 1024x768 (shipped), Classic 390x844 at 2x (owner picture):
   the fort tile under the friend-games line; one speaker reads the sheet.
3. Puzzles played by touch, each starting as set up (the tower at 300, the
   guards holding, the buildings never wearing down, a full Sparks bar):
   The Final Spell (Golden Age 390x844, Classic 1440x900 mouse) won with two
   spells; Break Through (Golden Age 1024x768, Classic 390x844) won; The
   Fort (Golden Age 320x640 biggest text, Classic 1024x768, Golden Age
   390x844 at 2x) won with six or seven cards. Just Three Cards as first
   built (a Musketeer guarding too) was **lost twice** (Classic 320x640,
   Golden Age 1024x768) when the Fireball came about three seconds after it
   could; after the change it was won 4 times in 4 (Classic 390x844, Golden
   Age 320x640 biggest text, Classic 1440x900 mouse, Golden Age 390x844 at
   2x), with the Fireball up to 8 seconds after the Musketeer. Each win
   was saved as solved.
4. Trail: Break the Fort (Classic 390x844, Golden Age 1024x768, Classic at
   2x) starts with two Cannons that never wear down and is being taped;
   Race to the King (Golden Age 320x640 biggest text, Classic 1440x900
   mouse) starts them at 0 Sparks and the child at 5. A whole Break the
   Fort battle by touch (Golden Age 390x844): won 1-0 at 3:00, kept on
   version 4 with its start; Watch again rebuilt both Cannons and, at 4x,
   ended the same with the same checksum.
5. The start card: traced on the hook build, it was on screen about 2.4 s
   before the fix and about 5.6 s after (Race to the King, Classic 390x844;
   The Final Spell, Golden Age 320x640). On the shipped build it shows at
   "Fight!" (Break the Fort, Golden Age 320x640 biggest text; Race to the
   King, Classic 1024x768; The Fort, Golden Age 390x844).

Owner pictures (2x): /tmp/claude-0/s/115529143769/scratchpad/r11/owner-content
(01 to 07, with captions.txt).
