# Round 14, track "faces": your own troops have faces

Your troops walk away from you, so you saw only the backs of their hats. Now they turn round to
you when there is nothing else to do. Drawing only: the sim, the disc, the shadow, the bar and
every aim are untouched (hello.test.ts runs it all on frozen troops).

## What a child sees

- **The hello.** A troop you send drops in looking at you with a big open smile and greets you in
  its own way for about half a second, then turns and marches when the battle lets it. Knights
  raise the sword, archers wave, giants stamp with open arms, wizards and swarms hop with both
  arms up, the shy ones give a small wave, the axe-swinger twirls, flyers loop, mounts toss their
  heads. It puffs itself up 12% while it does.
- **Theirs** greet across the river, facing you.
- **The way.** Your troops walk turned 24 degrees to the middle of the board and every 2 to 5
  seconds look back at you over the shoulder with a smile, for about a second. In reach of a fight they go
  straight. Beasts and mounts turn less than half as far: a long body going sideways looks lost.
- **The joy.** After a win, or when a tower of theirs falls near by, one hop with both arms up,
  turned round to you at the top.
- **"Oh!"** A stun or a heavy blow (about 15% of its health) gives a troop of either side wide
  eyes and a round mouth for half a second.

## What shows at 45 pixels

A head is about 24 px wide on an upright phone and a painted eye 2 px. Two things change a face
there: the **mouth** (the modelled heads had none) and the **size of the eyes**. Brows, lids and
cheeks are a pixel or less, so there is no "determined" face: the heavy ones already look stern.
A helm that is dark inside smiles in the amber of its visor.

## Choices and why

- It falls already facing you instead of turning after it lands: the same second gives a third
  more face and one spin less.
- Their troops first greeted their own player, as asked. On film that showed us only their backs
  and hid which card had come for most of a second, so they greet across the river.
- Only yours stroll, glance and hop for joy: nobody cheers at a child who just lost a troop.
- Only a troop its own card brought greets (not a camp's, a witch's or a golem's). A blow in the
  middle of it ends it in 0.14 s. A blow also ends a glance: nobody smiles round at you while
  being hit.
- The joy: one troop at most every 5 s, two troops at least 0.28 s apart, one in four of a crowd,
  three for a tower, never with an enemy troop within reach plus 2.2 tiles.
- The three-quarter walk stays off in a fight: attacks point at the target.
- No salutes, no prayer: hands stay wide of the head and the body, one-armed hellos swing, the
  weapon arm is bent, no palms meet (greet.test.ts). No single raised fist.
- Reduced motion: it turns, smiles and holds one arm up; no hop, sway, spin, glance or joy.
- A friend game: "yours" is viewSide, so each child is greeted by their own.

## How it is built

- `cast/greet.ts`: the acts as numbers (ActPose), laid on the lean node (body) and over five bones
  (arms, head) after the clips; `dropAct` gives the bones back before the mixer steps. Swarms copy
  the leader's walk, not its act.
- `scene/views/hello.ts`: when. `liven` once a troop a frame, `livenOnEvent` for a fallen tower.
  Hooks in `views/animate.ts`: one call before the rig/kit branch, `act` into the pose, `layAct`
  beside the lean, one line in `viewsOnEvent`.
- `cast/smile.ts`: the smile, the "oh!" and the wide eyes, baked into the one draw (under 120
  vertices), laid on the front of whatever the head wears. A team code below zero marks them and
  the material's `uFace` (FACE.own, happy, oh) unfolds one. No new draw, texture or program.
- The drawn rigs (flyers, golems) use `joy` and `oh` in `anim/face.ts`.
- `tools/greetview.html`: a sheet of every hello, glance, joy and "oh!" at any size.

## Numbers

12-card fight, 390x844@2, L0 (gates 450 / 850k / 110):

| | calls | triangles | textures |
|---|---|---|---|
| Classic, legendary-peak | 178 | 644,498 | 74 |
| Golden, training-camp | 187 | 675,766 | 73 |

Frame time against the live build, same fight, the two builds taking turns, 120 pairs a run (median
of the pairs), software drawing on a busy shared machine, so one run is good to about 4%:

| | runs |
|---|---|
| L4 | -2.3%, -1.4%, +0.8% |
| L3 | +3.8%, -2.3%, +1.7%, Golden +0.6% |
| L2 | -0.7% |
| L0 | +1.2% |

The scene's own work a frame (sync, 33 on the field) goes from about 2.4 to 2.6 ms there.

Script: +4.0 KB gzip (840.2 to 844.2 KB, all chunks).

## What is left

- In a fight your troops still show their backs. The way out is a side-on stance between blows;
  that belongs to the attacks.
- Troops that land right behind a tower's roofs greet half hidden (weak point D).
- The "oh!" is small and a spell's flash covers its first moment.
- A crowd's hello reads as many little faces; its ripple is slight.
