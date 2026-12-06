# Round 10 integration

Branch `r10/integrate`, from ddbfdfe (rounds 1 to 9, the published build).
Each track's own notes stay the record of what it built: `read-aloud.md`
(S53), `helper.md` (S55), `art-and-names.md`, `rough-spots.md`,
`lighter-start.md`.

Status: merged, seams made whole with tests. Browser checks, the full
gates and the production smoke are in progress (see "Still to do"). A
fresh run continues from the last commit on `r10/integrate`.

Nothing here changes a battle: `git diff 81b23b6 -- src/game` and
`-- server` stay empty, SIM_VERSION 3, PROTOCOL_VERSION 3.

## The merges, in order

1. `r10/read-aloud` (abacd7c): no conflicts.
2. `r10/helper` (a24203a): one conflict, `src/meta/saveKeys.ts`: both new
   keys kept (`cr-clone-read-aloud`, `cr-clone-helper`, each a tablet key
   kept for each player).
3. `r10/art-and-names` (6f91ddc): one conflict, `src/ui/ornaments.test.ts`:
   both kept (the Helper's hand and crest checks, and the round 10 star,
   sparkle and cross guards).
4. `r10/rough-spots` (0112f38): conflicts in `src/ui/adventureWire.ts` and
   `src/ui/screens/adventure.ts`. A beaten Gatekeeper's results card keeps
   rough-spots' layout (the new look's line moved up beside the portrait,
   under the name) and read-aloud's speaker, which reads the card in the
   order the eye now meets it: "You beat Hazel!", the name, "A new look for
   your towers!", the look's chip, where to find it. The Adventure screen
   imports both read-aloud's speaker and the NEW mark's calls.
5. `r10/lighter-start` (5c89e36): conflicts in `src/main.ts` (the Watch
   screen opened through its piece, and the Helper's state, both kept),
   `src/ui/adventureWire.ts` (read-aloud's speaker import, and the light
   `adventureTile.ts` for the flyer tip and mark words), `src/ui/screens/
   adventure.ts` (the tile moved out to `adventureTile.ts`) and
   `src/ui/screens/home.ts` (Party modes through its piece, and the NEW
   mark's `tileIsNew`). Following lighter-start's merge notes:
   rough-spots' quiet NEW on the Adventure tile moved into
   `src/ui/screens/adventureTile.ts` (the tile lives in the start; the
   screen loads on first use), and read-aloud's and the Helper's corner
   rows import `registerGrownUpRows` from the light `src/ui/grownUpRows.ts`
   instead of the corner itself, so the corner stays out of the start
   download (`src/app/pieces.test.ts` checks a real build).

## Seams made whole (each with tests)

- **One What's new sheet for round 10, both editions** (`src/ui/whatsNew.ts`,
  update `2026-12-round-10`). Golden Age: a row "New names" («أسماء جديدة»:
  حامل البندقية، فارس الرعد، بساتين الرمّان), then three small tiles: the new
  Sparks picture, "Healing hearts, dizzy swirls" («قلوب الشفاء ودوّامات
  الدُّوار», a heal's heart beside a stunned troop's swirl), and the bow
  lady's new look («صاحبة القوس بحلّة جديدة», her own card picture).
  Classic: three tiles: the new Sparks picture, the hearts and swirls, and
  "Gatekeepers in the new places" (Hazel's portrait at her lighthouse).
  Read-aloud and the Helper are not on it, on purpose: both are off until a
  grown-up turns them on, so a child would read about something they cannot
  use and ask for it; grown-ups find both in the corner and on the For
  grown-ups card. The lighter start and the rough spots have nothing new to
  find; the quiet NEW marks say themselves. Tests: `whatsNew.test.ts` (each
  edition's rows and tiles, words, pictures, never the retired names, no
  word about read-aloud or the Helper), `readAloudScreens.test.ts` (the one
  speaker reads the title and every item).
- **Read-aloud reads the new names**: card info in the Golden Age reads
  «حامل البندقية» and «فارس الرعد»; What's new reads them and «بساتين
  الرمّان»; the Adventure Trail's gate reads "Gatekeeper: Hazel, the
  Lighthouse Keeper"; none of the retired names is ever read. Tests:
  `readAloudScreens.test.ts` ("round 10 together").
- **Lazily loaded screens keep their speakers and NEW marks**: card info,
  Challenges and the Adventure loaded through their pieces each bring their
  speakers (`readAloudScreens.test.ts`); the Adventure tile (in the start)
  shows its quiet NEW until the screen, loaded through its piece, opens
  (`screens/adventure.test.ts`); Family turns' and Watch again's tiles are
  Home's own (`homeTabs.test.ts`).
- **The Helper is absent wherever it does not fit, lazily loaded screens
  included** (`src/match/assistWiring.test.ts`): main.ts arms it in one
  place (`armAssist`, inside `announceMatchStart`) from the flags each start
  path sets first (a replay or clip: watching; a Family turn and Teach a
  grown-up: guest battles; the guided battle: the tutorial challenge; a
  friend game's start clears it); no lazily loaded screen imports the
  Helper, and only main.ts makes one.
- **The Grown-ups corner**: Read aloud, then "Helper and slower pace", side
  by side at the end of the corner (main.ts installs the Helper's row right
  after Read aloud's). With two players or more both name the player the
  same way, with the badge: "For the player playing now: Lion" («للاعب الذي
  يلعب الآن: أسد», `src/ui/playerNow.ts`); the Helper's row said "Player:
  Lion" before. With one player neither does. The For grown-ups card's
  settings line now ends: "Here in the corner, for each player: read-aloud,
  and a Helper and slower pace in games against the computer." Tests:
  `round10Corner.test.ts`, `helperSetup.test.ts`, `grownUps.test.ts`.
- **Each new per-player setting is registered and stays with its player**
  (`src/meta/roundTenKeys.test.ts`): `cr-clone-read-aloud`,
  `cr-clone-helper` and `cr-clone-tiles-seen` are tablet keys kept for each
  player; switching players keeps each one's own (a new player starts with
  read-aloud off, the Helper not allowed and every NEW mark showing); a save
  code carries none of them.
- **The star guard** also reads the Helper's hand and crest and What's
  new's swirl (`ornaments.test.ts`).

## For the family's Arabic reader (new in integration)

- «قلوب الشفاء ودوّامات الدُّوار» (What's new tile: "Healing hearts, dizzy
  swirls"). الدُّوار carries its damma so it never reads as دوّار
  (spinning). Alternatives: «قلوب للشفاء ودوّامات للدوخة», «قلوب الشفاء
  ودوائر الدوخة».
- «صاحبة القوس بحلّة جديدة» (What's new tile: the bow lady's new look).
  Alternatives: «مظهر جديد لصاحبة القوس», «زيّ جديد لصاحبة القوس».
- «حرّاس البوابات في الأماكن الجديدة» (Classic only, never shown; kept as
  every line has both).
- «للاعب الذي يلعب الآن:» now also heads the Helper's row (it was
  «اللاعب:»), the same words as Read aloud's row (read-aloud's checklist).
- For grown-ups card: «وهنا في ركن الكبار، لكل لاعب: القراءة بصوت عالٍ،
  والمساعد والسرعة الأبطأ في المعارك ضد الكمبيوتر.» Alternative: «وفي ركن
  الكبار هذا، لكل لاعب: …».

Every other Arabic word of round 10 is on the tracks' own checklists.

## Waits for round 11 (the rules release)

From art-and-names (src/game is locked this round; children never see
these, because the UI gives its own lines):

- `src/game/tutorial.ts` (lines ~122 and ~147): the guided battle's defend
  and spell lines still say الإنكشاري.
- `src/game/challenges.ts` (mega-drop `blurbAr`, ~line 212) and
  `src/game/challenges.test.ts` (line 59): the Thunder Drop challenge's line
  still says أمير المماليك; change both together.

## Still to do

- Browser checks of the layout seams (the speaker buttons, the Helper's
  sign and hand, the moved start card, the emote tray), What's new fitting
  one phone screen, the corner.
- Full gates, perf budget, production smoke in both editions.
