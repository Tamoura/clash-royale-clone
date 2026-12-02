# Card tips in battle: small, only when asked, never over the board

The owner's note: "tips and popup from card while hoover or select is big and cover a lot and annoying". Branch `popups/build` from db75fc8. Only what is drawn changed: `git diff db75fc8 -- src/game` is empty, SIM_VERSION and PROTOCOL_VERSION stay 3, no new storage key.

## What changed for children

- One small box for a hand card's info: the card's name, its Sparks cost and its one line. No picture, no "Good vs" / "Watch out" rows, no numbers: those stay on the Card info screen (Cards tab), where a child opens them on purpose.
- It only comes when asked:
  - Finger (or pen): hold a card still for 0.8 s (was 0.45 s). S13 is kept: moving after the hold picks the card back up and letting go places it; a still hold only shows the info.
  - Mouse: rest the pointer on a card for 0.6 s (a 6 px wobble is allowed). Nothing on the picked card or while a button is down; with a card picked, resting on another card shows that one, so a child can compare before placing (the box sits off the board). It goes at once on a press, a pick (click or number key) or when the pointer leaves the card, and does not come back on a card just pressed until the pointer leaves it. A pointer crossing the hand on its way to the board never gets one. A mouse press held still opens nothing (the mouse has the rest tip).
  - The match ending takes it away at once (a rest tip or a hold), and a rest or hold that began before the finish opens nothing after it.
- It never covers the board (`src/render3d/cardInfoSpot.ts`):
  - Phones and tall tablets: inside the tray, beside the held card, on the side with more room, over the other cards, Next or KING. If the words need more height there than the tray has (a 320 px phone, Golden Age, large text), the name first runs into the words beside the card (one line shorter). Only if that is still too tall does it go across the tray from its top edge (over the Sparks rail and the hand), stacked or run in. At every size measured it reached at most 8 px past the tray's top edge (the board's rim, the most the spot allows beside a card), never a tower or a number.
  - Wide layout (landscape, laptops): above the hand panel, over the scenery; on a short landscape phone, inside the panel over the other row of cards. Never beside the panel over the lanes.
- Settings, Feel: "Card tips" (on by default) turns off both. With it off, holding a card still is just a press: the card stays picked and a drag places it. A short line under the switch says how to get one: "Hold a card, or rest the mouse there." / "اضغط مطولًا على بطاقة، أو أبقِ الفأرة فوقها." (read out with the switch).
- Tutorial: on a phone 640 px tall or less, a lesson step with a card to play keeps the coach at the top even while the Sparks fill. At the bottom it covered all three of your towers and their numbers on a 320 px phone during "Send the Giant over the bridge". Between lessons it docks at the top there too while an enemy troop is past the bridge on your side ("Your tower and Musketeer fight the Giant"), so the fight stays in view; with your side quiet ("Watch the other bridge!", "Your Giant heads for their tower") it stays at the bottom, so the far side stays in view.
- "Sparks full! Play a card!" (a new player's hint): not while a card is picked or dragged (the child is already playing one); the clock waits and it can come once the card is put down. A pick takes it away at once, and a card's info takes its place (one box at a time). In the wide layout it sat beside the hand panel, on the board over the right lane; it now sits above the panel like a card's info, and on a short landscape phone inside the panel's top.

## Why these times

- Hold 0.8 s: 0.45 s is a phone's own long press, and children often press a card and stop for about that long to choose where to drag it, so the info opened when they had not asked. 0.8 s is a hold on purpose and still under a second. A pause shorter than that drags on as if nothing happened (tested).
- Rest 0.6 s, the top of the asked 0.5-0.6 s: a pointer on its way to the board crosses a card in a fraction of that, and short stops to aim stay under it; a child who stops to look still gets the tip in a little over half a second. Any move of more than 6 px starts the wait over.
- The rest tip then waits for the next frame and shows only if no pointer move that arrived meanwhile started the wait over. On a busy page (a slow tablet, or the loaded test machine) the timer can run late, after moves that were held back; without this a slow pass over the hand could read as a rest.

## Measured, before and after

Same boxes and sizes as the inventory, on a test build of this branch served by the production relay (pictures at DPR 1 in the scratch folder `popups/after`, measured again after the review fixes; the first pass's pictures are in `popups/after/round1`). "Board" is the share of the visible board the box covers; "towers" means your own towers and their health numbers. Every after box below covers 0% of the board and none of your towers or numbers.

Hold (finger or pen):

| Screen | Before | After |
| --- | --- | --- |
| 390 x 844 phone | 358 x 205-224 above the hand, 31-34% of the board (Golden 36%), all three towers and numbers | 176-257 x 72-89 in the tray beside the card (Golden 79-99 tall) |
| 390, 130% text | 358 x 225-252, 37-43% | 186-257 x 110 beside, or 340 x 87 across the tray (one card); Golden 191-257 x 96-123 beside (one with the name run in) or 340 x 97 across, at most 8 px past the tray's edge |
| 320 x 568 phone | 288 x 205-224, 54-60% (all of your half); Golden 69-81% | 142-206 x 89 beside, all four cards; Golden 152-206 x 77 beside with the name run in (two cards, before: across), 200 x 98 beside, and 308 x 79 across for one card |
| 320, 130% text | 288 x 321-363, 94-100% of the whole board | 308 x 87 across the tray (Golden 308 x 70-96, name run in), at most 5 px past the tray's edge |
| 844 x 390 landscape | 340 x 205-224, 66-71% | 162 x 72-107 over the other row inside the hand panel (Golden 79-99; at 130% up to 162 x 200, still in the panel's column) |
| 820 x 1180 tablet | 360 x 205, 12-16% | 340 x 54-79 in the tray beside the card |
| 1024 x 768 tablet | 340 x 205-252 beside the panel, over the board, 22-26% | 207 x 72-99 above the hand panel, over the scenery |
| Mouse button held, 1440 | 340 x 205-225, 15-16% | nothing: a mouse press opens no info, and the drag places the card |

Rest (mouse):

| Screen | Before | After |
| --- | --- | --- |
| 1440 x 900 | 268 x 118 beside the panel over the right lane, 7% (Golden up to 268 x 156, 9%), 30-83% of the right side tower | 237 x 72-89 above the panel (Golden 79; Golden 130% 97-148) |
| 1024 x 768 | 268 x 118, 9% | 207 x 72-89 above the panel (Golden 79-99) |
| 520 x 900 | 268 x 118 above the card, 9-10%, up to 63% of the King tower and all of its number | 245-334 x 72 in the tray beside the card (Golden 59-79; 130% 87) |
| A card picked, resting on another | (the tip showed, beside the panel over the lane) | the same boxes as above, above the panel or in the tray; the pick stays. Before this round's fix: nothing |

When it shows:

- Before: a mouse tip the moment the pointer entered any card; it stayed after a click; on the way from the hand to the board 1-2 cards popped tips in 5-9 of 25 steps. A finger's bubble after 450 ms.
- After, timed in the page (this machine was heavily loaded, so timers ran late): holds opened 848 ms to 2.7 s after the press, never under 800; rests 1.0 to 3.5 s after entering, never under 600; a 250 ms stop showed nothing at 520, 1024 and 1440 (both editions). A click hid the tip at once and nothing came back while the card was picked. A mouse button held 1.5 s on a card opened nothing, and the drag placed the card. Real mouse passes (one continuous move across the whole hand, and one from beyond the hand to the board) on the build with the frame check below opened no tip at 520 and 1440 (Classic) and 1024 (Golden Age), even with stalls of up to 7.5 s. Before that check, the 520 passes opened 1-2 tips (both editions) where the loaded page stalled for 2.5-4.8 s mid-pass, and a slow pass sent from inside the page (250 px/s) opened 2-4 at 520 and 1440.
- The longest card lines (Stone Golem 78 letters, Balloon 61 in Arabic) staged in the hand: at 390 all four sat beside the card inside the tray; at 320 in Golden Age two sat beside the card with the name run in (152-206 x 97, 6 px past the tray's edge) and two went across (308 x 79); at 320 with 130% text they went across the tray (85-96 px tall, name run in where needed), at most 5 px past the tray's edge, 0% of the board.
- With a card picked (mouse), resting on another card showed its tip at 520, 1024 and 1440 in both editions and at 520 and 1440 Golden with 130% text; the picked card stayed picked; resting on the picked card showed nothing.
- The match ending with a rest tip up (the enemy King's tower knocked down from the test hook, the mouse still on the card): the tip was gone within 0.6 s at 520, 1024 and 1440, both editions, before the result screen.
- S13 at every touch size and edition: the info was up before the move, gone after the first move, and the card was placed. With Card tips off (390 touch, 1440 mouse): no info at all, and the card was still placed.

Also checked:

- A real friend game on the relay: the guest (Golden Age, 390 phone) held a card: 191 x 79 in the tray, right-aligned; the host (Classic, 1440 mouse) rested on one: 237 x 89 above the panel.
- Reduced motion with the colour-blind palette (Golden, 390): the box shows at once (no fade), the same box.
- Settings at 320 px, both editions, 100% and 130% text: the Card tips row with its line under the label is 288 x 66 (Classic), 89 (Golden), 83 (Classic 130%) and 188 (Golden 130%: the label on two lines, the line on three), nothing clipped, the line 14-20.8 px (fs-sm), read out with the switch (aria-describedby), no sideways scroll.
- Tutorial at 320 x 568, both editions, every coach line up to the push: "Send the Giant over the bridge (wait for the Sparks)" stays at the top: 0% of your half (before the first pass, at the bottom: all three towers 41-100% and numbers 85-100%). "Your tower and Musketeer fight the Giant. Get ready..." now docks at the top too (0% of your numbers; the Giant was on your side). "Watch the other bridge!" and "Your Giant heads for their tower" stay at the bottom (your numbers 88-100% covered while nothing attacks them).
- "Sparks full! Play a card!" for a new player (bar kept full from the test hook): with a card picked for 6 s it never showed (390, 320 Golden, 844 x 390 both editions, 1024 Golden, 1440 both editions); put down, it came within 0.3-4.6 s. Wide: 1440 Classic 215 x 32 and Golden 233 x 55 above the panel, 1024 Golden 203 x 55 above, 844 x 390 Classic 170 x 50 above (over the corner of the stands), Golden 125 x 30 inside the panel's top ("Play a card!" only); all 0% of the board. Before: 215 x 32 beside the panel on the board over the right lane. Phones: unchanged (390: 116 x 30 at the hand's left end).

## The new setting

`cardTips` in the existing settings blob (`cr-clone-settings`, a device setting: it stays on the tablet and never goes into a save code). Older blobs and junk read as on. The key's note in `src/meta/saveKeys.ts` names it.

## Left as they were

The spark and missing number on a card, the refused-drop words, the verdict pip, the lane pill, the KING "Charging" bubble, Card info, the chest reveal and the browser's own hover titles: all rated fine. The Sparks full hint changed in the review round (above).

## Known limits

- Across the tray (a 320 px phone with long lines, mostly Golden Age, or large text), the box also covers the held card and the rest of the hand while the finger holds; the finger may hide the end of its last line for a moment. The name run in beside the card now comes first, so this happens less (Golden 320: one card of four instead of three).
- The tutorial's coach at the bottom of a 320 px phone still covers your towers' numbers while your side is quiet ("Watch the other bridge!", "Your Giant heads for their tower"). At the top it would hide the Giant coming down to the bridge, and your own Giant at their tower; once an enemy is on your side it goes to the top.

## Tests

- `src/render3d/cardTips.test.ts` (the Hud in the fake DOM): the rest delay (shown on the frame after it; pinned at 0.5-0.6 s with fixed numbers), a slow pass that stops 300 ms on each card, a wobble, a real move, a move that arrives late on a busy page, a pass over the hand, leaving, a press, a click that puts the card down, a pick by key, a drag over a card, resting on another card while one is picked (changed on purpose), a finger crossing a card, a new card dealt into the slot, a new battle during a rest, the match ending (a tip up, a rest under way, a wait that ran out just before the finish, a rest after it, a hold), the hold bubble's content (no picture, no Good vs / Watch out rows), and the switch for both (and turned off while up).
- `src/render3d/sparksHint.test.ts`: the hint waits while a card is picked and comes once it is put down, a pick takes it away, a card's info takes its place, and in the wide layout it sits above the panel (inside it, saying only what to do, when there is no room above).
- `src/render3d/hudPress.test.ts`: S13 as before, a mouse press held still opens nothing and the drag places the card (changed on purpose), a 600 ms pause then a drag places the card.
- `src/render3d/cardInfoSpot.test.ts`: the size limits read from `styles/hud.css` (type tokens, under 80 px for two lines, no picture or rows, no spot beside the panel, the fade never hides it under reduced motion) and the spot on the tray and panel layout.ts predicts: 390 x 844 always beside the card inside the tray; 320, 360, 390 and 820 wide at 100, 115 and 130% text in both editions never past the tray's top; the name run in beside the card before going across; 1440 and 1024 above the panel; 844 x 390 over the other row.
- `src/ui/prefs.test.ts`, `src/ui/screens/settings.test.ts`: the switch, saved, read as on when missing, and the line under it in both editions (eight words or fewer, read out with the switch).
- `src/ui/tutorialOverlay.test.ts`: where the coach docks, and the same read from the screen and the battle in the fake DOM (568 against 844 px tall, the wide layout, an enemy Giant on either side of the river).
- `src/ui/screens/cardNamesOnTiles.test.ts`: the "Good vs" rows are built only for Card info now (it pinned the old battle bubble's rows; changed on purpose).

## Words for the native reader

- تلميحات البطاقات (the Settings switch "Card tips").
- اضغط مطولًا على بطاقة، أو أبقِ الفأرة فوقها. (the line under it: "Hold a card, or rest the mouse there."; مطولًا as in the chest's "hold to skip").
- العب بطاقة! alone (no الشرارات ممتلئة!) inside a landscape phone's hand panel: the words were already in the game.
- The box itself shows only words that were already in the game: the card's name, "٣ شرارات" and the card's line.

## Review round (fixes on popups/build)

Two reviews (a child's eye and engineering) found eight minors. Each was checked on the code or the build first.

Fixed:
- No way to learn how to see a card's info, now that the hold is longer: a short line under the Settings switch.
- Mouse, a card picked: resting on another card showed nothing. It now shows that card's info (off the board); the picked card itself still gets nothing.
- 320 px phone, Golden Age: the box went across the whole tray for three cards of four. The name now runs into the words beside the card first; across is left for one card (the longest lines: two).
- "Sparks full!" sat on the board in the wide layout and could show during a drag: now above the panel (inside it on a short landscape phone), and never while a card is picked.
- Tutorial on a 320 px phone: the coach now goes to the top while an enemy fights on your side. Kept at the bottom while your side is quiet, on purpose (see Known limits).
- The 0.6 s rest had no pin of its own: fixed-number pins and a slow-pass test.
- The match ending left a rest tip up: the finish now takes the tip and the hold bubble away, a rest or hold cut off by the finish opens nothing, with tests.
- Hand change, new battle and the tutorial coach's wiring had no tests: tests added (each one fails if its line is removed).
