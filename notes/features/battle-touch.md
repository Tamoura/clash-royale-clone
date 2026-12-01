# Battle touch and kind results (round 3, track "battle-touch")

Ideas S13, S14, S15, S56 and S60 from the round-3 list. Branch `r3/battle-touch` from bd8a194. No battle rule changed: `git diff bd8a194 -- src/game` is empty and SIM_VERSION stays 3. No protocol change, no new storage key.

## S13. A long press, then a drag, places the card

Before: holding a hand card for 450 ms opened its info bubble and put the card down. A finger that then dragged onto the field left the bubble over the board, and letting go placed nothing.

After (`src/render3d/hud.ts`): once a long-pressed finger moves past the 8 px slop, the bubble closes and the card is picked up again, so letting go on the field places it. A finger held still still opens the info and places nothing. A card that left the hand under the bubble (played by a key) is not picked up, and nothing is picked up once the match is over.

Tests (`src/render3d/hudPress.test.ts`, the Hud in the fake DOM): a still hold, a long press then a drag (touch and mouse), a quick drag, the two guards, and the Knight lesson of the tutorial (the long press then the drag to the glowing tile completes the step; a still hold does not). The fake DOM kit gained `createTextNode`.

## S14. A kinder first ten minutes

- A brand-new player on Auto meets the gentlest level (`practice`) until their first trophy win, then the next one up, as before (`freshAutoState`). An old record of a new player who has not played a trophy battle yet (rookie, nothing played) reads as practice too (`parseAutoState`).
- On Auto the opponent never gets softer by itself. After two losses in a row at any level above the gentlest, or when the crown window would have stepped down, the result screen asks "Want a friendlier opponent next time?" with Yes and Keep it, two buttons of the same size (`recordAutoMatch`, `src/match/tierBanner.ts`). Yes plays one level gentler from the next match; Keep it keeps the level and waits for two new losses; no answer changes nothing, and the next loss asks again. A level the player picked never asks.
- The levels are named by feel (`DIFF_NAMES`): Warm-up, Friendly, Steady, Fair, Tough. The ids stay (`practice` ... `hard`), so saved choices keep working. The setup group is called "Computer opponent".
- Only which opponent is picked changes. Replays keep the bot profile they recorded (tapes.test.ts).

## S15. What a card still needs, and "Sparks full!"

- A card you can't afford yet shows a spark and the missing number, with no plus sign (`.card-need`). The filling card is unchanged.
- The full-bar drip plays at most once every 10 s (`FULL_BAR_CUE_MS`). The bar pulse is unchanged.
- In a player's first 10 battles (the auto record's ladder count), when the bar has sat full for 3 s of play, the cheapest card breathes gently and "Sparks full! Play a card!" shows over the hand for 3.5 s (`src/render3d/sparksHint.ts`). At most twice a battle, the second only after the bar dropped and filled again. Never in Double Sparks, faster modes, overtime, replays, the sandbox or the tutorial. Reduced motion keeps the pink ring and drops the movement.
- Settings, Feel: "Sparks full hint", on by default. It is a field in the existing settings blob (`cr-clone-settings`), so it stays on the tablet and never goes into a save code.

## S56. Three soft "not yet" sounds

`src/audio/sound.ts`: `notEnoughSparks` (two low falling triangle notes, 392 then 330 Hz), `cantPlaceHere` (a soft sine thud from 260 Hz with a quiet triangle body and a little filtered noise) and `kingNotReady` (one short triangle tick at 587 Hz). All under 0.3 s, sine and triangle only, and each has a part that stays at 250 Hz or above, where a phone speaker plays. `error()` now plays the soft "not yet" for any caller that does not say why. The sound tests check the waves, length, pitch range and phone part, that the three differ, the throttle and mute.

## S60. "Good try!" and friendly computer names

- A loss shows a warm "Good try!" ribbon (محاولة جميلة!) on a soft warm glow, never the red DEFEAT, and one line under it about what went well (`lossCheer`): the crowns taken, else the damage done to their towers, else the card that fought hardest, else a King tower still standing, else "Every battle makes you stronger!". A survive challenge held for 10 s or more says how long.
- Crusher Bot is now Teddy Bot (روبوت دبدوب), Siege Bot is Builder Bot (روبوت البنّاء) (`src/match/botNames.ts`). Every computer name keeps "Bot" / "روبوت". Older replay tapes that stored the old names show the new ones. The draft and daily opponents got Golden Age names.

## Checked in the production build

Both editions, a touch phone (390 x 844): the edition gate, the Knight lesson by long press then drag, skipping the rest, the setup sheet, the Settings switch, a first trophy battle (the need tags, the hint after 3 s at a full bar, a long press then drag placing a card, a still hold placing nothing), a forfeit (Good try and its line), the question after a second loss in a row (Yes saved one level gentler), then a challenge, a draft battle and the sandbox. No page errors.

## Words for the native reader

Every new Arabic string is on the round's checklist: the level names, the question and its answers, the hint, the switch, the loss lines and the bot names.
