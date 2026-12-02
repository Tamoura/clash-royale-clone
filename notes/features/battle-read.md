# Battle read: phases, night, tower health (2026-12-01)

Branch `r3/battle-read` (base bd8a194). Four ideas from the battle audit:
S11 and S58 (the last minute and overtime a child can't miss), S01 (a
night board that still reads) and S17 (tower health a child can read).
The battle rules did not change: `src/game` is untouched, SIM_VERSION is
3, the online protocol is as it was, and no new saved key.

## S11: phase calls (`ui/phaseCalls.ts`, `ui/banner.ts`, `ui/phaseGlow.ts`)

- A phase banner stays 3.4 s, fully shown for at least 2 s, in the board's
  upper part, with a picture: two sparks for the last minute, a crown with a
  clock for overtime. Nothing replaces it in its first 2 s.
- The words say only what the sim does. Overtime: "Next tower to fall
  wins!", "x3 Sparks" (not in flat-rate modes), "Troops and buildings hit
  towers 3x", "Spells hit the same as before". The old line left buildings
  out. Every number comes from the sim's own constants.
- A chip stays under the clock: "x2 Sparks", then "x3 Sparks" and "Next
  tower wins!" (16 px, with an icon). Flat-rate modes name the phase.
  After the merge with the screens track, the chip and the phase banner
  grow with the Settings text size, and the tie line under the chip uses
  the type scale's smallest step (12 px, 13 px in Arabic) in place of 11 px.
- The board's edge glows warm white for 1 s, at the screen-flash cap; still
  with reduced motion.
- One flourish per edition: Golden Age lanterns flare and the crowd claps;
  Classic gets a gust (the ambient motes drift, the lantern strings sway).
  The card asked for kites in Classic, but the Classic board has none in its
  stands, so the gust moves what is there.

## S58: phase sounds and haptics (`audio/phaseSounds.ts`, `audio/sound.ts`, `audio/wire.ts`, `ui/feel.ts`)

- Last minute: a light, bright run up (bells; qanun with riq in the Golden
  Age). Overtime: a drum roll into a low horn call (nafir and claps in the
  Golden Age). No slides and no rocking lines, so never a siren (a test
  checks every call).
- "Match over" on the clock: one soft low stroke under an open fifth, not
  the overtime call. A tower falling first keeps the usual win or loss sound.
- Last ten seconds: a gentle harp (qanun) ostinato on the root and fifth.
  No ticking, and none in menus.
- Android haptics: a rising triple pulse when you take a tower, one soft
  thud when you lose one (by the side you play, online too).

## S01: night readability (`scene/sky.ts`, `teamBase.ts`, `teamColors.ts`)

- At full night the board and troops keep at least three quarters of their
  day light (0.75 or more on screen in every look; the floor used to fall to
  about 40%, Castle Court 170 to 68 of 255). The sky, the moon, far scenery
  and the lamps carry the night. The light turns moon-blue without losing
  brightness, then dims a little.
- A thin light rim on your own team's ground circle (the enemy keeps its
  notches).
- Each look picks its own team blue (a deeper blue on snow, ice, neon and
  atlas floors, a lighter cyan on the violet floors). The colour-blind
  palette and the CVD checks (protan, deutan, tritan) still pass.
- Troop outlines on weaker tablets: timed, not turned on. In software
  rendering (390x844 at DPR 2) the outlines add about 35% triangles (from
  107-113k to 144-151k) and about 40% frame time (340-475 ms to 490-545 ms);
  draw calls stay the same. That is too much for the weakest tablets
  without a real one to time it on, so the rim and the brighter board do
  that job for now.

## S17: tower health (`render3d/towerHp.ts`, `scene/views/towers.ts`, `fx/glyphs.ts`, `scene/views/barKeepOut.ts`)

- Both kings and your own side towers: a bold number on a dark plate just
  above the bar, over the canvas, so it keeps its size on a phone. Digits
  stand 13 to 14 px in both editions (18 px Lilita One; 18 px Baloo
  Bhaijaan 2 extra bold for the Arabic-Indic digits), white on a near-black
  plate. The Golden Age shows ٤٠٠٨. With bigger text in Settings the
  number and its plate grow by the same step (round 3 merge), and the plate
  is placed with its new size.
- The board keeps its size. A plate goes above its bar when that is clear of
  the scoreboard and the screen's top, else beside the bar on its row (left
  of the level shield, else right of the bar). Reserving room above the far
  king instead would shrink the board by about 2.6% on a 390 px phone and
  break the desktop size goal.
- Measured fits (plate vs. the nearest chip, CSS px): 390x844 above the bar,
  at least 1 px clear of the clock in overtime (Golden Age) and 20 px from
  the phase chip; 360x740 beside the bar (the scoreboard covers the space
  above); 768x1024 beside the bar (the far king's bar sits near the top);
  844x390 and 1440x900 beside the bar. No plate overlaps a chip.
- The two far side towers: no number, a thicker bar (0.5 against 0.36) cut
  into five segments by four dark ticks.
- Damage numbers step sideways off every health bar (tower plates and
  shields, the numbers' plates, troop bars) before they show, and stay on
  screen. At most four show at once (two about one target): a lesser
  number waits out, a bigger hit or a tower hit takes the least one's
  place. The tower's old painted number (a sprite and a canvas per tower)
  is gone.
- A tower's HP fill used the wrong bar width and drifted right as it
  drained; it now keeps its left end.

## Tests

New: `ui/phaseCalls.test.ts`, `ui/phaseGlow.test.ts`,
`scene/arena/flourish.test.ts`, `render3d/towerHp.test.ts`, the
`colorCheck.testkit.ts` helpers, and new cases in the banner, HUD model,
sound, wire, feel, layout CSS, arena (full-night floor and troop light per
look), team colour, team base, tower and FX tests.

Changed on purpose (the behaviour changed): the banner order tests (a phase
banner now holds its first 2 s), the two tower plate tests that checked the
painted number sat in front of its bar (there is no painted number now; they
check which towers carry a number, the segment ticks and where the numbers
go), and the Golden Age digits test reads the new plate instead of the
painted one.

## Perf

`npm run perf:budget` (dev server, `?quality=high`): all four runs within
every gate. 390x844 Classic: 98 calls and 251,234 triangles empty, 175 and
628,942 in a fight, 71 textures (77 before: no canvas per tower number).
The 1440 empty "over target" lines are as before.
