# Round 9 integration

Branch `r9/integrate`, from 094879b (rounds 1 to 8, the published build).
This is a rebuild of round 9: the first build was lost with its machine.
Each track's own notes stay the record of what it built:
`classic-arenas.md` (with `golden-arenas.md`), `spell-pictures.md`,
`puzzles.md` and `adventure.md`, `four-banners.md`, `celebration.md`,
`family-replays.md`.

Status: merged, seams made whole, checks below. A fresh run continues from
the last commit on `r9/integrate`; "Still open" lists what is left.

## The merges, in order

1. `r9/classic-arenas` (contains `r9/golden-arenas`): a landmark in every
   arena's river or canal, Classic arenas as new places, the Trail's arena
   pictures, the S10 drawing merges and the per-arena speed check. No
   conflicts.
2. `r9/spell-pictures`: every spell card's 3D picture. Conflicts only in
   What's new (kept both items).
3. `r9/adventure` (contains `r9/puzzles`): attack puzzles and the Adventure
   Trail. Conflicts only in What's new.
4. `r9/four-banners`: Four Banners. Conflicts in the battle kinds
   (`hooks.ts`: `"adventure"` and `"banners"` both kept), `ctx.ts`,
   `main.ts` (OK and Leave go back to the trail after a trail battle and to
   the run after a banner battle; Play again's own words come from either),
   the HUD and results card (one field, `again`: a missed puzzle's "Try
   again", a trail battle's or a run's "Next battle"), the wardrobe (both
   tracks' looks: trims Bronze, Silver, Jade, Emerald; banners Kite,
   Pennants, Four squares; outfits Olive, Violet), the Trail tab (the
   Adventure tile first, then Four Banners) and What's new.
5. `r9/celebration`: the moment on the field and the results tunes.
   Conflicts in `main.ts` (the moment plus both return paths), the speed
   check tool (the per-arena runs, the frame-time report and `--moment`
   together) and What's new.
6. `r9/family-replays`: Family turns, Teach a grown-up, Watch again.
   Conflicts in `ctx.ts`, `main.ts` (taping, guest battles, the trail's
   computer and puzzle steps in one frame step), `rewards.ts` (a trail
   battle settles unless it is practice; a battle that counts for nobody
   pays no bonus), `saveKeys.ts` (all four new keys), the Trail tab's
   comment, the guided battle's ending (both the celebration's wait and the
   coach's lines) and What's new.

## Seams made whole (each with tests)

- **What's new, one sheet** (`src/ui/whatsNew.ts`, update
  `2026-12-round-9`). Each edition lists everything a child will notice:
  three rows with a line (the Adventure, Four Banners, "Your King
  celebrates with you" with "Tap anywhere to see your rewards."), then six
  small tiles, two to a row (Classic's new places or the Golden Age's
  landmarks, the spell pictures, attack puzzles in Challenges, the Trail's
  arena pictures, Watch again, Family turns). The puzzles line became the
  tile "Attack puzzles in Challenges" / «ألغاز الهجوم في التحديات»; the
  spell, landmark and places lines were dropped to make them tiles.
  Classic's places tile shows one place (the Kite Workshop). It fits one
  screen at 390x844 at every text size; at 320x640 with the biggest text
  it scrolls, and its Got it button now stays pinned at the foot
  (`whatsnew.css`). Tests: `whatsNew.test.ts` (round 9 in both editions:
  rows, tiles, words, pictures).
- **Watch again for each battle kind** (`src/match/kindTapes.ts`):
  - Four Banners battles: kept, and play back exactly (two decks, plain
    rules; the computer's moves are on the tape). Named "Two Banners" /
    "Four Banners" with the bot's name.
  - Adventure Trail battles: kept when nothing but the two sides' moves
    changes the battle: special decks, faster Sparks, other towers, the
    King's power, Mirror Match and every Gatekeeper (20 of the 30 normal
    versions, 24 gentler tries, 21 harder versions). Not kept: the trail's puzzles, battles with marching troops
    and battles with a weaker enemy King (those are changed outside the
    moves, so a replay would not play the same). Named by the trail
    battle, with the Gatekeeper's or the Adventure Bot's name.
  - Attack puzzles: not kept (the goal checker ends a try outside the
    battle rules, and the puzzle's King can start weaker).
  - Family turns and Teach a grown-up: not kept (they count for nobody).
  - Play again after watching a trail battle opens the Adventure screen.
  Tests: `kindTapes.test.ts` (which trail battles are kept, in every
  version; kept ones start exactly as the trail starts them; four trail
  battles and every Four Banners bot recorded and played back to the same
  end).
- **Sandbox and round 9's battles** (`src/match/soloRules.ts`): with the
  saved Battle setup on Sandbox, a Four Banners battle's computer slept,
  its battle counted as practice and Leave cost no try. Sandbox now applies
  to trophy battles and the older special kinds only; a trail or banner
  battle always meets its playing computer and counts. Test:
  `soloRules.test.ts`.
- **The field moment and results tune for each result kind**: every kind
  ends through the same finish, so the moment (cheer, shrug, wave) and the
  tune follow; Leave (puzzles, trail) shows no results and no moment; a
  Forfeit (banners) shows the card without a moment. Checked in the
  browser with the break reminder due: a puzzle solved, a trail battle and
  a Gatekeeper won, a banner battle lost, a Family turn won. Each results
  card holds its own card (puzzle hint, trail marks and look, banner
  planted or tries left, family total), the Watch again card where the
  battle was kept, and the break reminder.
- **The new screens** at 320x640 with the biggest text and at 1024x768:
  the Trail tab, Adventure, Challenges (attack puzzles), Four Banners,
  Family turns and Watch: no sideways scroll, nothing under 12 px. Home's
  Battle tab is unchanged; the Trail tab is longer (it scrolls).
- **Saved progress per player** (`src/meta/roundNineKeys.test.ts`):
  `cr-clone-puzzles`, `cr-clone-adventure`, `cr-clone-banners` and
  `cr-clone-replays` are each player's own (switching players keeps each
  one's), and a save code carries them to another tablet.
- **The Kite banner** (the last Gatekeeper's look) drew two crossed sticks
  in the wardrobe picture; it now has one cross-stick, as the towers draw
  it (`wardrobe.test.ts`).

## Choices made (and why)

- Rows in What's new go to the three things a child must go and find or
  will see every battle; the rest are tiles so the sheet fits a phone.
- Watch again keeps a battle only when its tape is certain to play the same:
  a replay that drifted would show a child something that did not happen.
- Sandbox is a trophy-battle setup: a Four Banners run won against a
  sleeping computer would make its looks meaningless.

## For the family's Arabic reader (new in integration)

- «ألغاز الهجوم في التحديات» (What's new tile: Attack puzzles in
  Challenges). Built from the puzzles track's «ألغاز الهجوم» and the
  game's «التحديات». Alternative: «ألغاز الهجوم في قسم التحديات».
- Kept battles on the Watch screen are named by the trail battle's own name
  (already on the Adventure track's list) or «رايتان» / «أربع رايات».

Every other Arabic word of round 9 is on the tracks' own checklists.

## How it was checked

(Filled in below as the checks run.)

## Still open

- See the report: the opponent's name pill at 320x640 with the biggest
  text breaks a short name inside the word (older than this round).
