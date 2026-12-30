# Round 14: the fight itself. Faces, moves, spells that leave a mark, crowds you can count

Drawing only: `src/game`, `src/net` and `server` are untouched; no version, tape or balance number moved. Judged on a phone
held upright (390x844) first. This page replaces the notes of the three tracks the round began with (they stay on their
branches, `r14/crowds`, `r14/moves`, `r14/faces`).

## What a child sees

- **Your troops look at you.** Each one drops in facing you with a big smile and says hello in its own way (the Knight
  raises his sword, archers wave, the Giant stamps with open arms, a swarm hops), then turns and marches. On the way they
  look back at you over the shoulder now and then, and hop for joy when they win or a tower falls near them. Theirs greet
  across the river, facing us too.
- **Every kind of blow has its own big picture**, also from behind: a flat sweep, a two-handed blow from down the back, two
  fists, a real spin, a bow opened wide, a musket's kick, light gathering on a staff, a rearing horse, an axe that flies.
- **Whoever lives through a spell shows which one it was.** Fireball and Comet: ash on hat and hair, streaks on the cheeks,
  wide eyes, a curl of smoke, a good shake. Zap: stiff, hair on end. Freeze: a block of ice, only the eyes move. Arrows:
  ducked small, then a peek. Heal: pink cheeks and two hops. Tornado: whirled round, swirling eyes. Rage: leaning in.
- **"Look what happened to me!"** Sooty, dizzy or glad of a Heal, your own troop looks round at you with it, if it is not
  in a fight. This is where faces and spells met, and the clearest new thing after the hello.
- **A swarm is fifteen little friends**, each with one of three caps in one of three close shades. Castles wear a deeper
  red or blue than troops. Nothing stands over a bridge any more. A number plate turns to glass when a troop is behind it.
- **A beaten troop** twirls up, goes in a round cartoon cloud and leaves a small pennant of its side for a moment.

## What the join changed

| Seam | Now |
| --- | --- |
| A spell, a stun or a blow during a hello, a glance or a joy | that act is home in 0.14 s; the spell's own act is the one to look at |
| Two pairs of eyes (the smile's and the spell's) | a spell draws the eyes, the face adds only its mouth (`FACE.smile`, `FACE.gasp`) |
| Bursts over both fighters just as the swing is best | about 30 percent smaller: a burst marks the spot, the bodies tell the blow |
| Soot turned a whole veil or hat nearly black round big white eyes | a dusting of ash that leaves every hat, veil and head of hair its colour, two thin light streaks a cheek, the face clear (test) |
| A Fireball pushed troops out of its circle before anyone asked who was in it: no soot | who lost health and stands within the push counts as hit |
| A zapped troop was missing for one frame as it sprang back | its last frame is rest itself (test) |
| The drawn eyes of a troop standing side-on hung half off its face | they narrow with the turn and sit further in |
| The hop for joy cut the winning blow short | the blow swings out first (0.26 s), then the hop |
| Watch again at 2x and 4x | acts run on the battle's pace; faster than 1.5x nothing hops, glances or looks round, at 4x nothing shivers |
| A swarm member copying its leader | takes neither the leader's act nor its mood |

Codes in the one baked draw (`cast/bake.ts` `teamCode`): 0 to 3 cloth, 0.25 skin, plus 4 a cap; below zero the faces' parts.

## Choices, and why

- Their troops do not turn to their own player: from our end that showed only backs, and hid which card had come.
- At 45 pixels only the mouth and the size of the eyes change a face; brows and lids are a pixel.
- No salute, no prayer, no single raised fist, no arms or blades that cross; nobody cheers at a child who just lost a troop.
- Tried and left out: soot over the face, a tall ice block (it looked like a coffin), a hat left spinning, a castle that pales
  behind its own troops, pompoms, a stripe on the caps, a gate that turns to glass.

## Numbers

Frame time against the live build (be3b2f5): the same fight on the Marble Run, one page of each, frames taking turns, median
of the pairs, software drawing on a quiet four-core machine (one run is good to about 2 percent):

| | this | limit |
| --- | --- | --- |
| L4 (lowest) | +2.4%, +1.4%, +4.1%, -1.2%, +0.9% | 3% |
| L3 | +1.4%, +1.8% | 3% |
| L2 | +3.5%, +7.0%, +7.3% | 8% |
| L0 (highest) | +1.5%, +1.4%, +4.7% | 15% |

About half of it is the swarms (three caps in one draw, three leaders posed where one was), half everyone else's faces and moves.

12-card fight, 390x844@2, L0 (gates 450 calls, 850,000 triangles, 110 textures): Spice Souk (Golden Age) 194 / 681,592 / 74,
Marble Run (Classic) 186 / 639,446 / 75. The eyes and the ice are one draw and one small picture, off while no one is in a mood.

Script, whole game, gzip: 840,184 to 855,583 bytes (+15.4 KB, for a budget of about 15 KB): moves and moods 9, faces 4, crowds 1.6,
the join under 1.

## How it was checked

- The five scenes (hello, duel, crowd, spells, fight) and spells on our own troops filmed in both editions on a clock stepped
  by hand; a falling tower and the guest's end in Classic; the champion, a golem and buildings at the lowest level in the
  Golden Age. The built game played in both editions, highest and lowest level: no error.
- A soak: every troop card and every spell on both sides, up to 41 troops at once, 900 frames an edition (500 again on the last
  code); every body whole in every frame, also while the graphics step through all five levels in the middle of a fight
  (Classic), and from the guest's end with less motion at the lowest level (Golden Age: no hop, no puff).
- Three battles in one page, both editions: the second and third start with the same geometries, textures and programs.
- Watch again at 2x and 4x in the browser: no hop, no error. The first deck's card pictures: the same in both editions
  (the Bone Swarm's card has its new ear hood).

## What is left

- In a long fight your own troops still show their backs. A side-on stance between blows would help; attacks point at the
  target, so it was left.
- Heal and Rage in the middle of a fight read least, from behind.
- A swarm strikes in three beats, not one by one. A pack marching two abreast overlaps head over head.
- Flyers, golems, beetles and the elephant are built from parts: they get the body's part of a mood and the ice, no ash.
- Troops placed right behind a side tower greet half hidden by its roofs.
- Not measured or seen on a real phone. No line in What's new yet.
