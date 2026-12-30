# Round 14: the fight itself. Faces, moves, spells that leave a mark, crowds you can count

Drawing only: `src/game`, `src/net` and `server` are untouched; no version, tape or balance number moved. Judged on a phone
held upright (390x844) first. This page replaces the notes of the three tracks the round began with (they stay on their
branches, `r14/crowds`, `r14/moves`, `r14/faces`).

## What a child sees

- **Your troops look at you.** Each one drops in facing you with a big smile and says hello in its own way (the Knight
  raises his sword, archers wave, the Giant stamps with open arms, a swarm's heads pop up one after another), then turns
  and marches. On the way they waddle in step and look back at you over the shoulder now and then, and hop for joy when
  they win or a tower falls near them. Theirs greet across the river, facing us too.
- **Every kind of blow has its own big picture**, also from behind: a flat sweep, a two-handed blow from down the back, two
  bright fists, a real spin, a bow opened wide, a musket that comes down to aim and kicks up, a rearing horse, an axe that
  flies. The burst lands beside the bodies and the number beside the heads, so the blow itself is in sight.
- **Whoever lives through a spell shows which one it was.** Fireball and Comet: bowled back on its heels with its face up,
  ash on hat and hair, wide eyes (everyone has their own pair), a curl of smoke, a good shake. Zap: stiff, hair on end.
  Freeze: inside a rough lump of ice, only the eyes move. Arrows: ducked small, then a peek. Heal: pink cheeks and two
  hops. Tornado: whirled round, swirling eyes.
- **"Look what happened to me!"** Sooty, dizzy or glad of a Heal, your own troop looks round at you with it, if it is not
  in a fight.
- **A swarm is fifteen little friends**, each with one of three caps in one of three clear shades, and big friendly eyes.
  Castles wear a deeper red or blue than troops. Nothing stands over a bridge any more. A number plate turns to glass when
  a troop is behind it. Your King's face is never cut away.
- **A beaten troop** twirls up and goes in a round cartoon cloud.

## What two judges said of the first join, and what changed

They compared unlabelled strips of the live game and the join on an upright phone: 22 of 24 answers for the join, both
others for the live game on one pair, a heavy troop against a crowd.

| They said | Why | Now |
| --- | --- | --- |
| The crowd's striped blades melt into fans bigger than their owners (the lost pair) | the blade grew 1.6 times and swung out to the side, fifteen at once | a move of their own (`moves.ts` jab): a hop and a poke, blade upright by the head, never grown, the body never bowed so the face stays up |
| You cannot see what the heavy one hits with | dark fists on dark plate | bright steel gauntlets |
| Red triangles on the ground mean nothing | the little pennants of beaten troops | taken out |
| The gun points at the friend's head | the wind-up and the kick swung it out sideways | it stands upright, comes down to aim ahead and kicks up (test) |
| The burst and the big number hide the blow | both drawn on the body | bursts to the side the weapon comes from, and smaller; numbers step off heads where there is room (`glyphs.ts` HEAD_REACH) |
| A fighter crouches before the blow for no reason | a first blow waited half way down | it waits at the top of the wind-up (`HOLD_UP`) |
| The other's blades look like extra arms | the follow-through hung out beside us | blades finish in front and low |
| The same eyes on everyone, on top of a helmet, and hats hide them; the body does nothing | one drawing, too high; no body part | five eye drawings by card, size and tilt; lower on the face; the body leans back and the chin comes up |
| The ice is a glass box from another toy set | a straight cube | a chipped lump with crystals at its foot; the eyes are drawn over it |
| Little skeletons look cross; pale hats look switched off; axes hide faces | the packs' painted frown; a mix to white; both arms up | big round eyes; a lighter blue, not a chalky one; the free hand waves, the weapon stays low |
| Glass balls on the bridge look like something to pick up | the Marble Run's marbles | plain gold caps |
| Digits touch the plate's edge; domes a bit gloomy; specks over the King's face | 18 px plates; shade 0.5; the see-through window cut the King's figure too | 20 px; 0.58; the King's figure is left whole and the window has three even weaves |
| Fire bursts on the thrower's own back | shots start at chest height | your own troops' shots start over the shoulder |

Also taken out, because nobody could see them: motes round a raised staff, zigzags beside a zapped head, and the frowns of
a Rage, which only made friends look cross.

## What the join changed

| Seam | Now |
| --- | --- |
| A spell, a stun or a blow during a hello, a glance or a joy | that act is home in 0.14 s; the spell's own act is the one to look at |
| Two pairs of eyes (the smile's and the spell's) | a spell draws the eyes, the face adds only its mouth (`FACE.smile`, `FACE.gasp`) |
| Soot turned a whole veil or hat nearly black round big white eyes | a dusting of ash that leaves every hat, veil and head of hair its colour, two thin light streaks a cheek, the face clear (test) |
| A Fireball pushed troops out of its circle before anyone asked who was in it: no soot | who lost health and stands within the push counts as hit |
| A zapped troop was missing for one frame as it sprang back | its last frame is rest itself (test) |
| The hop for joy cut the winning blow short | the blow swings out first (0.26 s), then the hop |
| Watch again at 2x and 4x | acts run on the battle's pace; faster than 1.5x nothing hops, glances or looks round, at 4x nothing shivers |
| A swarm member copying its leader | takes neither the leader's act nor its mood |

Codes in the one baked draw (`cast/bake.ts` `teamCode`): 0 to 3 cloth, 0.25 skin, plus 4 a cap; below zero the faces' parts.

## Choices, and why

- Their troops do not turn to their own player: from our end that showed only backs, and hid which card had come.
- At 45 pixels only the mouth and the size of the eyes change a face; brows and lids are a pixel.
- No salute, no prayer, no single raised fist, no arms or blades that cross; nobody cheers at a child who just lost a troop.
- Tried and left out: soot over the face, a tall ice block (it looked like a coffin), a clean cube, a hat left spinning, a
  castle that pales behind its own troops, pompoms, a stripe on the caps, a gate that turns to glass, pennants, marbles.

## Numbers

Frame time against the live build (be3b2f5): the same fight on the Marble Run, one page of each, frames taking turns, median
of the pairs, software drawing on a quiet four-core machine (one run is good to about 2 percent):

| | this, each run | limit |
| --- | --- | --- |
| L4 (lowest) | +2.1%, +3.1%, +1.8%, +2.3%, +2.3% | 3% |
| L3 | +1.5%, +2.3%, +1.4% | 3% |
| L2 | +2.6%, +2.3% | 8% |
| L0 (highest) | +1.9%, +3.5%, +1.7% | 15% |

12-card fight, 390x844@2, L0 (gates 450 calls, 850,000 triangles, 110 textures): Spice Souk (Golden Age) 194 / 681,580 / 74,
Marble Run (Classic) 186 / 635,518 / 75. The eyes and the ice are one draw and one small picture, off while no one is in a mood.

Script, whole game, gzip -9: 840,184 to 855,901 bytes (+15.7 KB, for a budget of about 15 KB).

The dark edge round the heads of a swarm stands behind `if (uMate.z > 0.0)` in the shared cast shader: without that branch
every pixel of every lone troop paid for it (about 3 percent of a frame on L4).

## How it was checked

- The strips of the second blind test show the same scenes and frames as the first, so the two can be compared.
- The five scenes (hello, duel, crowd, spells, fight) and spells on our own troops filmed in both editions on a clock stepped
  by hand; then a tablet held upright, the guest's end, the lowest level and less motion.
- Before the tuning: a falling tower, the champion, a golem and buildings; Watch again at 2x and 4x; the card pictures.
- On the last code: the whole suite; the built game played in both editions (highest and lowest level) with no page or shader
  error; a soak with up to 37 troops at once, 600 frames an edition, every body whole in every frame; three battles in one
  page, the third starting with the same geometries, textures and programs as the second.

## What is left

- In a long fight your own troops still show their backs. A side-on stance between blows would help; attacks point at the
  target, so it was left.
- A pack marching two abreast overlaps head over head: they stand where the battle says. Troops one behind the other in a
  lane stack hat over hat for the same reason.
- A swarm strikes in three beats, not one by one. Heal in the middle of a fight reads least, from behind.
- Flyers, golems, beetles and the elephant are built from parts: they get the body's part of a mood and the ice, no ash.
- Troops placed right behind a side tower greet half hidden by its roofs.
- Not measured or seen on a real phone. No line in What's new yet.
