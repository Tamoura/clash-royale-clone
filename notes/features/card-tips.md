# Card tips in battle: small, only when asked, never over the board

The owner's note: "tips and popup from card while hoover or select is big and cover a lot and annoying". Branch `popups/build` from db75fc8. Only what is drawn changed: `git diff db75fc8 -- src/game` is empty, SIM_VERSION and PROTOCOL_VERSION stay 3, no new storage key.

## What changed for children

- One small box for a hand card's info: the card's name, its Sparks cost and its one line. No picture, no "Good vs" / "Watch out" rows, no numbers: those stay on the Card info screen (Cards tab), where a child opens them on purpose.
- It only comes when asked:
  - Finger (or pen): hold a card still for 0.8 s (was 0.45 s). S13 is kept: moving after the hold picks the card back up and letting go places it; a still hold only shows the info.
  - Mouse: rest the pointer on a card for 0.6 s (a 6 px wobble is allowed). Nothing while a card is picked or a button is down; it goes at once on a press, a pick (click or number key) or when the pointer leaves the card, and does not come back on a card just pressed until the pointer leaves it. A pointer crossing the hand on its way to the board never gets one. A mouse press held still opens nothing (the mouse has the rest tip).
- It never covers the board (`src/render3d/cardInfoSpot.ts`):
  - Phones and tall tablets: inside the tray, beside the held card, on the side with more room, over the other cards, Next or KING. If the words need more height there than the tray has (a 320 px phone, large text), it goes across the tray from its top edge (over the Sparks rail and the hand), and if still too tall the name runs into the words. At every size measured it reached at most 7 px past the tray's top edge (the board's rim), never a tower or a number.
  - Wide layout (landscape, laptops): above the hand panel, over the scenery; on a short landscape phone, inside the panel over the other row of cards. Never beside the panel over the lanes.
- Settings, Feel: "Card tips" (on by default) turns off both. With it off, holding a card still is just a press: the card stays picked and a drag places it.
- Tutorial: on a phone 640 px tall or less, a lesson step with a card to play keeps the coach at the top even while the Sparks fill. At the bottom it covered all three of your towers and their numbers on a 320 px phone during "Send the Giant over the bridge". Watch steps between lessons still dock at the bottom.

## Why these times

- Hold 0.8 s: 0.45 s is a phone's own long press, and children often press a card and stop for about that long to choose where to drag it, so the info opened when they had not asked. 0.8 s is a hold on purpose and still under a second. A pause shorter than that drags on as if nothing happened (tested).
- Rest 0.6 s, the top of the asked 0.5-0.6 s: a pointer on its way to the board crosses a card in a fraction of that, and short stops to aim stay under it; a child who stops to look still gets the tip in a little over half a second. Any move of more than 6 px starts the wait over.
- The rest tip then waits for the next frame and shows only if no pointer move that arrived meanwhile started the wait over. On a busy page (a slow tablet, or the loaded test machine) the timer can run late, after moves that were held back; without this a slow pass over the hand could read as a rest.

## Measured, before and after

Same boxes and sizes as the inventory, on a test build of this branch served by the production relay (pictures at DPR 1 in the scratch folder `popups/after`). "Board" is the share of the visible board the box covers; "towers" means your own towers and their health numbers. Every after box below covers 0% of the board and none of your towers or numbers.

Hold (finger or pen):

| Screen | Before | After |
| --- | --- | --- |
| 390 x 844 phone | 358 x 205-224 above the hand, 31-34% of the board (Golden 36%), all three towers and numbers | 176-257 x 72-89 in the tray beside the card (Golden 79-99 tall) |
| 390, 130% text | 358 x 225-252, 37-43% | 186-257 x 110 beside, or 340 x 87-97 across the tray |
| 320 x 568 phone | 288 x 205-224, 54-60% (all of your half); Golden 69-81% | 146-206 x 72-89 beside; Golden 308 x 59-79 across or 196 x 98 beside (7 px past the tray's edge, on the board's rim) |
| 320, 130% text | 288 x 321-363, 94-100% of the whole board | 308 x 70-97 across the tray (Golden runs the name in), at most 5 px past the tray's edge |
| 844 x 390 landscape | 340 x 205-224, 66-71% | 162 x 72-107 over the other row inside the hand panel (Golden 79-99; at 130% up to 162 x 200, still in the panel's column) |
| 820 x 1180 tablet | 360 x 205, 12-16% | 340 x 54-79 in the tray beside the card |
| 1024 x 768 tablet | 340 x 205-252 beside the panel, over the board, 22-26% | 207 x 72-99 above the hand panel, over the scenery |
| Mouse button held, 1440 | 340 x 205-225, 15-16% | nothing: a mouse press opens no info, and the drag places the card |

Rest (mouse):

| Screen | Before | After |
| --- | --- | --- |
| 1440 x 900 | 268 x 118 beside the panel over the right lane, 7% (Golden up to 268 x 156, 9%), 30-83% of the right side tower | 237 x 72-89 above the panel (Golden 79; Golden 130% 97-148) |
| 1024 x 768 | 268 x 118, 9% | 207 x 72-89 above the panel |
| 520 x 900 | 268 x 118 above the card, 9-10%, up to 63% of the King tower and all of its number | 245-334 x 72-87 in the tray beside the card (Golden 59-79) |

When it shows:

- Before: a mouse tip the moment the pointer entered any card; it stayed after a click; on the way from the hand to the board 1-2 cards popped tips in 5-9 of 25 steps. A finger's bubble after 450 ms.
- After, timed in the page (this machine was heavily loaded, so timers ran late): holds opened 854 ms to 9 s after the press, never under 800; rests 1.2 to 4.3 s after entering, never under 600; a 250 ms stop showed nothing at 520, 1024 and 1440. A click hid the tip at once and nothing came back while the card was picked. A mouse button held 1.5 s on a card opened nothing, and the drag placed the card. Real mouse passes (one continuous move across the whole hand, and one from beyond the hand to the board) on the build with the frame check below opened no tip at 520 and 1440 (Classic) and 1024 (Golden Age), even with stalls of up to 7.5 s. Before that check, the 520 passes opened 1-2 tips (both editions) where the loaded page stalled for 2.5-4.8 s mid-pass, and a slow pass sent from inside the page (250 px/s) opened 2-4 at 520 and 1440.
- The longest card lines (Stone Golem 78 letters, Balloon 61 in Arabic) staged in the hand: at 390 all four sat beside the card inside the tray; at 320 with 130% text they went across the tray (Golden Age with the name run in), 85-96 px tall, at most 5 px past the tray's edge, 0% of the board.
- S13 at every touch size and edition: the info was up before the move, gone after the first move, and the card was placed. With Card tips off (390 touch, 1440 mouse): no info at all, and the card was still placed.

Also checked:

- A real friend game on the relay: the guest (Golden Age, 390 phone) held a card: 191 x 79 in the tray, right-aligned; the host (Classic, 1440 mouse) rested on one: 237 x 89 above the panel.
- Reduced motion with the colour-blind palette (Golden, 390): the box shows at once (no fade), the same box.
- Settings at 320 px, both editions, 100% and 130% text: the Card tips row is 288 x 52 (Golden at 130%: 88, its label on two lines like the Sparks hint above it), nothing clipped, no text under 16 px, no sideways scroll.
- Tutorial at 320 x 568: "Send the Giant over the bridge (wait for the Sparks)" is now at the top: 0% of your half (before, at the bottom: all three towers 41-100% and numbers 85-100%). The watch steps stay at the bottom (about half of your half).

## The new setting

`cardTips` in the existing settings blob (`cr-clone-settings`, a device setting: it stays on the tablet and never goes into a save code). Older blobs and junk read as on. The key's note in `src/meta/saveKeys.ts` names it.

## Left as they were

The Sparks full hint, the spark and missing number on a card, the refused-drop words, the verdict pip, the lane pill, the KING "Charging" bubble, Card info, the chest reveal and the browser's own hover titles: all rated fine.

## Known limits

- Across the tray (only a 320 px phone with long lines, or large text), the box also covers the held card; the finger may hide the end of its last line for a moment.
- The tutorial's watch-step coach at the bottom of a 320 px phone still covers part of your side while you watch (it was "mildly in the way"; not changed).

## Tests

- `src/render3d/cardTips.test.ts` (the Hud in the fake DOM): the rest delay (shown on the frame after it), a wobble, a real move, a move that arrives late on a busy page, a pass over the hand, leaving, a press, a click that puts the card down, a pick by key, a drag over a card, a finger crossing a card, the hold bubble's content (no picture, no Good vs / Watch out rows), and the switch for both (and turned off while up).
- `src/render3d/hudPress.test.ts`: S13 as before, a mouse press held still opens nothing and the drag places the card (changed on purpose), a 600 ms pause then a drag places the card.
- `src/render3d/cardInfoSpot.test.ts`: the size limits read from `styles/hud.css` (type tokens, under 80 px for two lines, no picture or rows, no spot beside the panel, the fade never hides it under reduced motion) and the spot on the tray and panel layout.ts predicts: 390 x 844 always beside the card inside the tray; 320, 360, 390 and 820 wide at 100, 115 and 130% text in both editions never past the tray's top; 1440 and 1024 above the panel; 844 x 390 over the other row.
- `src/ui/prefs.test.ts`, `src/ui/screens/settings.test.ts`: the switch, saved, read as on when missing.
- `src/ui/tutorialOverlay.test.ts`: where the coach docks.
- `src/ui/screens/cardNamesOnTiles.test.ts`: the "Good vs" rows are built only for Card info now (it pinned the old battle bubble's rows; changed on purpose).

## Words for the native reader

- تلميحات البطاقات (the Settings switch "Card tips").
- The box itself shows only words that were already in the game: the card's name, "٣ شرارات" and the card's line.
