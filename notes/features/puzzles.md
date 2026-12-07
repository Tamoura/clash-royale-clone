# Attack puzzles (S39)

## Round 9 (rebuilt from 094879b, branch `r9/puzzles`)

Round 9 was built once and lost with its machine; this is the rebuild, from
the published end of round 8 (094879b). Nothing in the battle rules
changed: `git diff 81b23b6 -- src/game` and `-- server` are empty,
SIM_VERSION 3, PROTOCOL_VERSION 3.

Status: done. Every item of the card is built in both editions; the gates
and the browser checks are below. A fresh run continues from the last
commit on `r9/puzzles`.

### What children see

- The Challenges screen (Trail > Challenges) has a new section, **Attack
  puzzles** / «ألغاز الهجوم», between the card trials and the old puzzles,
  which are now called **Defense puzzles** / «ألغاز الدفاع». One line under
  the title: "Break in and knock down towers!" / «اقتحم وأسقط الأبراج!».
- Eight puzzles, easiest first: three with one star, three with two, two
  with three. Each row: the goal as a picture and words ("Knock down the
  left tower", a tower; "Knock down the King: 3 crowns", a crown), the card
  rule ("Cards: 4") or "Keep your towers standing", a short line, its stars,
  Play with the first-win gold, and a check once won.
- In the battle the goal sits under the clock, where the "x2 Sparks" chip
  sits in a normal battle: a picture and two or three words ("Left tower",
  "The King", "Both side towers"), and the rule ("Cards: 3", "Guard your
  towers"). On a small phone at the biggest text the rule line steps aside
  so the far side tower's health bar stays in view. At the start a card
  says the goal in full with its rule.
- **No countdown.** One-star puzzles and every puzzle with a card limit show
  no clock at all: the clock box shows the goal's picture and the word
  "Puzzle" / «اللغز». The two long puzzles (Both Towers, Defend Then Strike)
  show the ordinary battle clock to the end of the battle, never a SURVIVE
  count.
- A puzzle with a card rule dims the cards it does not use; tapping one says
  "Not in this puzzle" at the card, softly, and nothing is picked up.
- When the goal is reached the battle ends at once: VICTORY and "Puzzle
  solved!" / «حللت اللغز!», the first time with its gold (30, 40 or 50).
- A try that misses ends kindly: the warm "Good try!" ribbon, one line
  saying why ("All your cards are played. Try again!", "A tower of yours
  fell. Try again!", "Time for a fresh try!"), no gold or trophies lost,
  and the left button reads **Try again** / «حاول مجددًا».
- After two tries that missed, the results screen shows a **Hint** card
  (a calm green note with an info picture) and every later start card
  shows the hint too ("Giant at the left bridge. Archers right behind him.").
- What's new (both editions, once): "Attack puzzles" / «ألغاز الهجوم»,
  "Knock down towers in Challenges." / «أسقط الأبراج في التحديات.», with a
  tower and the puzzle piece.

### The eight puzzles (`src/content/puzzles.ts`)

| id | stars | goal | rule | enemy troops | King HP | clock |
|---|---|---|---|---|---|---|
| atk-first-crown | 1 | left tower | none | Archers at 0:14 | 4008 | off |
| atk-four-cards | 1 | right tower | Giant, Musketeer, Archers, Knight, once each | Knight at 0:12 | 4008 | off |
| atk-tired-king | 1 | 3 crowns | none | Archers in both lanes at 0:14 | **600** | off |
| atk-three-cards | 2 | left tower | exactly Giant, Musketeer, Fireball | Archers + Musketeer at 0:20 | 4008 | off |
| atk-break-through | 2 | left tower | 5 cards | Skeletons 0:08, Bone Swarm 0:16, Skeletons 0:26 | 4008 | off |
| atk-both-towers | 2 | 2 crowns | none | Knights in both lanes at 0:10 | 4008 | on |
| atk-six-cards | 3 | 3 crowns | 6 cards | Imps at 0:14 | **1400** | off |
| atk-defend-strike | 3 | right tower | keep all 3 of your towers | Giant 0:01, Musketeer 0:02 (left, close), Knight 0:12 (right) | 4008 | on |

Built only from what a challenge can already set up: the fixed deck (both
sides), troop waves (`applyWaves`, unchanged), the enemy King's health (the
existing setup step `prepareTutorialBattle`, unchanged). Both sides get the
plain tower defender and no King's ability (createBattle's own options), so
a puzzle plays out the same for every child and its hint always fits.

### How it works (for the next builder)

- **Goal model and checker** — `src/meta/goals.ts`. A `Goal` is an aim
  (`tower` left/right/any, `crowns` 1-3, `survive` seconds) and optional
  rules (`onlyCards`, `maxPlays`, `keepTowers`, `withinSeconds`). A
  `GoalTracker(goal, side)` is fed each card the side plays (`notePlay`) and
  asked `check(state)` after each battle step: `playing`, `won`, or
  `lost` with why (`tower-fell`, `out-of-cards`, `wrong-card`, `time`,
  `battle-over`). It only reads the battle (entities, crowns, shots and
  falling spells in flight, `result`). Lanes are as the side sees the board
  (a friend game's guest sees it turned round). An out-of-cards miss waits
  1.2 s of battle time with nothing of yours at work, so a last arrow lands.
- **The run** — `src/match/puzzleRun.ts`. `PuzzleRun(puzzle)` builds the
  battle, `play()` / `notePlay()` count cards, `afterStep()` applies the
  waves and the goal and writes the result on a verdict (the same way
  main.ts already ended survive challenges). A puzzle ends a second before
  the battle's own 3:00 (`PUZZLE_END_AT`), so the match rules never decide
  it. `setCurrentPuzzle` / `puzzleFor(battle)` say which battle is a puzzle.
- **main.ts**: `startPuzzle` (a puzzle's battle through
  `startSpecialBattle(..., made)` as kind "challenge", the goal clock, the
  card gate), `livePuzzle()` (a run belongs to one battle only), the card
  gate in `selectCard` and `tryDeployAt`, the step in the frame loop (a miss
  is counted once, when the verdict comes), Play again = `startPuzzle`.
- **HUD** (`src/render3d/hudModel.ts`, `hud.ts`): a new `ClockMode`
  `{ kind: "goal" }` (`GoalClock`): `clock` on/off, `endsAt`, the goal's
  `icon`, `chip()` words, the `start` card (with the hint), `reason()` for
  the results. `hud.setCardGate(battle, allows)` dims resting cards.
  `ResultData.again` gives Play again its own words.
- **Words** — `src/ui/goalWords.ts` (every goal, rule and reason, both
  editions; the chip's short forms). **Puzzle screens** —
  `src/ui/puzzleHud.ts` (`puzzleClock(run)`, the results' hint card through
  `registerResultExtra`, after the break reminder).
- **Progress** — `src/meta/puzzleProgress.ts`, key `cr-clone-puzzles`
  (class progress: each player's own, in save codes):
  `{"solved":[ids],"misses":{id:n}}`. The first solve pays through
  `applySpecialReward` (`src/match/rewards.ts`), never touching
  `cr-clone-challenges-done` (the wardrobe's challenge count is unchanged).

### Hand-off to the Adventure Trail track

This branch is the Trail track's base. To give a trail battle an extra goal:

1. Make a `Goal` (for example `{ aim: { kind: "crowns", count: 3 } }` or
   `{ aim: { kind: "tower", lane: "any" }, rules: { keepTowers: true } }`).
2. `const t = new GoalTracker(goal, localSide())` at the battle's start;
   call `t.notePlay(card)` where the card goes down (main.ts `tryDeployAt`,
   the same place `puzzle?.notePlay` is), and `t.check(battle)` after each
   step or once at the end (`settled` keeps the verdict).
3. A trail battle against the bot keeps its normal ending: do not write
   `battle.result` from the tracker unless the goal should end the battle
   (puzzles do; extra goals usually should not). Read the verdict at
   `matchEnd` instead.
4. For the HUD, build a `GoalClock` like `puzzleClock` (`clock: true` keeps
   the match clock; `reason` can return null to keep the normal result
   words) and `hud.setClockGoal(battle, clock)` after the battle starts.
   For a goal line on the results screen only, `registerResultExtra`.
5. `aimText` / `aimShort` / `rulesText` / `missText` give the words in both
   editions. The scripted player (`src/content/puzzleSolver.testkit.ts`:
   `runPuzzle`, `scripted`, `naive`) shows how to prove a battle is winnable
   and not a walkover.

### Choices made (easy to change)

- **Eight puzzles**, 3 / 3 / 2 by stars (the card asks 8 to 10).
- **"Exactly these three cards"**: only those three can be played, once
  each, all three in the opening hand; the other cards rest, dimmed. A
  rule that only checked afterwards would let a child lose for playing the
  "wrong" card, and a bigger budget could leave a hand of resting cards.
- **"Three crowns in a short time" without a clock**: a card budget ("Six
  Cards, Three Crowns") instead of a time limit; the cards left show on
  the chip. The goal model keeps a `withinSeconds` rule for later callers,
  with no countdown on screen; no puzzle uses it.
- **The clock** is off on every one-star puzzle and wherever cards are the
  limit; it shows (the ordinary battle clock) on the two long puzzles where
  the battle's end is the only limit (Both Towers, Defend Then Strike).
- **Plain tower defenders and no King's ability** for both sides in every
  puzzle (the child's own picks wait for normal battles), so the same moves
  give the same battle for every child.
- **Gold**: 30 / 40 / 50 for the first solve, like the challenges; nothing
  is ever taken.
- **The hint** after two tries that missed (`HINT_AFTER_MISSES`), on the
  results and on every later start card (which stays 9 s instead of 5.2 s).
  Leaving a puzzle from the battle menu is a plain "Leave" (no "counts as
  a loss" question) and counts nothing, like closing the page.
- **Order on the Challenges screen**: card trials, attack puzzles, defense
  puzzles. The old "Puzzles" title became "Defense puzzles" / «ألغاز
  الدفاع», with its old intro line under it.
- **The goal chip** takes the phase chip's place (it already keeps off the
  far King's column and the far towers' bars); in the challenge green.
- **What's new**: one round 9 update, id `2026-12-round-9`, so every round
  9 track adds its items to it; the round 8 tests now build round 8's
  sheet directly.
- **Difficulty**: the tests run three "naive" players (hand order,
  cheapest first, biggest first, all down the goal's lane). Every one-star
  puzzle is won by at least two of three; every harder one is missed by at
  least one; doing nothing or one card alone never wins; each plan wins
  also when played 2 or 4 seconds late.

### Needs the rules release (S44)

Done in round 11 (notes/features/content-retune.md): Break Through has a
Bone Camp standing, Just Three Cards has shooters holding their spot by
the tower, and two new puzzles use the rest (The Final Spell: a side tower
that starts nearly down; The Fort: a Cannon standing and a Knight
holding the bridge). What follows is how it read before.

1. Enemy buildings standing at the start (an enemy Bone Camp or Cannon
   guarding a tower) for a real "break through a defence": a solo-puzzle
   setup step in `src/game/challenges.ts` that places buildings at t=0
   (`spawnUnits` throws for buildings; `spawnBuilding` is internal to
   `src/game/battle.ts`). Nearest version here: enemy troops that march
   out to meet the push at set times.
2. A weakened enemy side tower (a starting HP for a princess tower, like
   `enemyKingHp` for the King): a field in `src/game/challenges.ts` and the
   setup step in `src/game/tutorial.ts` (`prepareTutorialBattle`), for
   "finish it with a spell" puzzles. Nearest version: the weakened King
   (600 and 1400).
3. Enemy troops that hold a spot instead of marching (a guard that waits at
   its tower): a wave option in `src/game/challenges.ts` and the troop
   movement in `src/game/sim.ts`, so a defence does not depend on when the
   child plays. Nearest version: timed waves.

### Still open

- At 320 px with the biggest text a long puzzle name in the opponent's pill
  breaks inside a word ("Defe/nd…"); long survive-challenge names do the
  same (older than this round).
- The goal chip sits in the top corner beside the far King for the whole
  puzzle. If a round 9 landmark is drawn in that corner, the integration
  step should look at it with a puzzle running.
- The start card shows mostly during the countdown (as the survive
  challenges' card does); the chip carries the goal after it.

### For the family's Arabic reader

Every Arabic word here is best effort. Card names are the Golden Age's
(`src/render/cardNames.ts`). No line pairs an adjective with a card's name:
pronouns follow the card (خلفه for فيل الحرب and الإنكشاري, masculine;
دورانها for السيّافة, feminine; يوقف for المبارز); «هذه البطاقة ليست…»
agrees with البطاقة, not with the card's name. Counts are written as
"label: number" (البطاقات: ٣) so no number agreement is needed.

- Section and intro: ألغاز الهجوم · اقتحم وأسقط الأبراج! (or ادخل وأسقط
  الأبراج!) · ألغاز الدفاع (was الألغاز; or ألغاز الصمود).
- Names: التاج الأول · أربع بطاقات · الملك المتعب (or الملك الضعيف) ·
  ثلاث بطاقات فقط · اخترق الصفوف (or اقتحم الدفاع, تجاوز الحراس) · البرجان ·
  ست بطاقات وثلاثة تيجان · دافع ثم اهجم.
- Lines: جندي كبير في المقدمة، والرماة خلفه. · كل بطاقة مرة واحدة. أنت
  تختار الترتيب! · صحة الملك قليلة. · اربح بهذه البطاقات الثلاث فقط. ·
  حشود المشاة تحرس اليسار. تجاوزها! · مساران وبرجان. اهجم على الاثنين! ·
  صِل إلى الملك بست بطاقات فقط. (صِل with its kasra; or اذهب إلى الملك) ·
  أوقف هجومهم، ثم أسقط البرج الأيمن.
- Hints: فيل الحرب عند الجسر الأيسر. والرماة خلفه مباشرة. · فيل الحرب
  أولًا عند الجسر الأيمن. ثم البقية خلفه. · أسقط برجًا جانبيًا. ثم تابع نحو
  الملك! · فيل الحرب، ثم الإنكشاري خلفه. قذيفة النفط على الرماة قرب البرج. ·
  السيّافة أولًا: دورانها يزيح المشاة. ثم فيل الحرب. · فيل الحرب يسارًا،
  وراكب الجمل يمينًا. · فيل الحرب والإنكشاري يسارًا. مسحوق الوميض على سرب
  الصقور. · المبارز يوقف فيل الحرب. ثم اهجم يمينًا.
- Goals in full: أسقط البرج الأيسر · أسقط البرج الأيمن · أسقط برجًا جانبيًا ·
  أسقط البرجين الجانبيين · أسقط برج الملك: ٣ تيجان (أسقط as the game's
  «أسقط هذا البرج أولًا!»; or اهدم) · أبقِ أبراجك الثلاثة صامدة لمدة ٠:٤٥.
- The chip: البرج الأيسر · البرج الأيمن · برج جانبي · البرجان الجانبيان ·
  برج الملك · البطاقات: ٣ · احمِ أبراجك (or حافظ على أبراجك).
- Rules on the start card and the list: البطاقات الباقية: ٣ (or بقيت ٣
  بطاقات) · أبقِ أبراجك قائمة · البطاقات: ٤.
- Results: حللت اللغز! (or أحسنت! حللت اللغز!) · سقط أحد أبراجك. حاول
  مجددًا! · لعبت كل بطاقاتك. حاول مجددًا! · هذه البطاقة ليست في هذا اللغز. ·
  حان وقت محاولة جديدة! (or لنحاول من جديد!) · تلميح (or فكرة) · the button
  حاول مجددًا.
- Battle screen: اللغز (over the clock box) · هدف اللغز (read out) · هذه
  البطاقة ليست في هذا اللغز (at the finger).
- The list's buttons: العب لغز … مقابل … ذهب · أعد لغز … (read out).
- What's new: ألغاز الهجوم · أسقط الأبراج في التحديات.

### How it was checked

Gates, in the worktree on `r9/puzzles`:

- `npx tsc --noEmit`: clean. `npm audit`: 0 vulnerabilities.
- `npx vitest run`: 298 files, 4,304 tests, all pass, no "Unhandled"
  (094879b: 293 files, 4,220). The guards are inside that run: i18n lint,
  tiny text, words per line, old names, ornaments, no emoji, numbers,
  links out, the online-switch source guard, the save-keys registry scan,
  the brand test. New tests: `src/meta/goals.test.ts` (the checker),
  `src/content/puzzles.test.ts` (every puzzle won by its scripted plan, also
  2 and 4 s late; the same battle every time; not won by nothing or one
  card; one-star puzzles forgive naive play, harder ones need a plan; the
  card rules; the words), `src/meta/puzzleProgress.test.ts` (the key, a
  save code there and back, a save from before puzzles),
  `src/match/puzzleSettle.test.ts` (first solve pays once, a miss costs
  nothing), `src/ui/puzzleHud.test.ts` (chip, clock, hint, reasons, both
  editions), and a round 9 What's new test.
- The saved test battles still match exactly: the golden match fixture
  (`src/game/golden.test.ts`, "replays bit-for-bit against the recorded
  fixture") and the replay tapes (`src/match/tapes.test.ts`) pass.
- `git diff 81b23b6 -- src/game` and `-- server`: empty. SIM_VERSION 3,
  PROTOCOL_VERSION 3. Nothing under `src/net` or `server` changed, so
  friend games with the live build are untouched.
- `npm run build:all`: passes; no `window.__cr` in the shipped bundle.
  dist 3,422,306 bytes in 30 files (round 8: 3,401,799); JavaScript
  2,109,695 (gzip -9 667,086), CSS 287,474 (56,011).
- `npm run perf:budget` (`tools/perf-budget.mjs --matrix`, on the hook build
  served by the production relay): all 4 runs within every gate, the same
  counters as round 8 (Classic 390x844@2 empty 96 / 251,210, fight 175 /
  634,390; Classic 1440x900 102 / 276,302, 180 / 659,522; Golden 390x844@2
  103 / 250,118, 195 / 660,154; Golden 1440x900 111 / 268,322, 201 /
  678,334; textures 70-71).

Browser checks (hook build and shipped build, each on the production
relay; screenshots looked at, none for the owner this round):

- Golden 390x844, touch: the Challenges list (the new section, eight rows,
  no sideways scroll); First Crown started from its row: no clock, the
  tower picture and «اللغز» in the clock box, the chip «أسقط البرج
  الأيسر» beside the far King (his plate clear); Giant and Archers put
  down by real taps; the tower fell; VICTORY with «حللت اللغز!» and the 30
  gold; `cr-clone-puzzles` holds the solve.
- Classic 390x844, touch, with misses seeded: Just Three Cards' start card
  with the hint; Four Cards: after the Giant, the fifth card rests dimmed
  and a tap on it says "Not in this puzzle" and picks nothing up; the other
  three down the wrong lane: "Good try!", "All your cards are played. Try
  again!", the Hint card, Try again; gold and trophies unchanged; Try again
  starts a fresh try with the hint on its start card.
- 320x640 with the biggest text, both editions: the list fits with no
  sideways scroll; Defend Then Strike (clock on) and Six Cards (no clock):
  the chip keeps the goal and steps its rule line aside, so the far right
  tower's health bar stays in view (the first version covered it: fixed).
- 1024x768 tablet, both editions: the list in two columns; Both Towers with
  the clock and the chip in the side panel. 1440x900 with a mouse: Just
  Three Cards (Classic) and The Tired King (Golden), the chip under the
  clock in the panel, the resting card dimmed.
- Shipped build, both editions at 390x844: no hooks; What's new shows the
  "Attack puzzles" line once; The Tired King shows the King's 600 / ٦٠٠ and
  «برج الملك»; the battle menu offers Leave (no Forfeit), and leaving goes
  Home with nothing written and no gold or trophies changed.
- No page error and no console error in any run.
