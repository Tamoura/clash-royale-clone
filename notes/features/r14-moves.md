# Round 14: attacks you can tell apart, and spells that make troops funny

Track `r14/moves`, from be3b2f5. Drawing only: nothing under `src/game`,
`src/net` or the server changed.

## What a child sees (both editions)

- **Every kind of blow has its own big picture**, also from behind and at 45
  pixels. The Knight holds his sword far out to the right, coils, and sweeps
  it flat to the far left. The two-handed swords hang down behind the
  shoulder, hop, and come down over the top. The Giant throws two big fists
  up beside his head and brings both down. The swordswoman coils and really
  goes round, a turn and a half. A bow lies like an arch over the archer's
  head, then both arms fly open. A musket swings ahead, fires and is thrown
  back out with its owner. A wizard holds his staff high to the right while
  light gathers on it, and flings it across. The Prince swings his lance out
  as his horse rears, then rides it straight home. The axe thrower's axe
  leaves his hand; the lancers, diggers, riders and two-blade fighter each
  have theirs.
- **The first blow has a wind-up too.** It used to land from a standing pose,
  because the battle strikes the moment a troop is in reach. The arm now goes
  up on the last steps there.
- **Whoever lives through a spell shows which one it was:**
  Fireball and Comet: ash on hat and hair, smudged cheeks, wide eyes blinking,
  a curl of smoke, then a good shake. Zap (and any stun): stiff, eyes wide,
  hair and hat standing on end. Freeze: in a block of ice where only the eyes
  move, then a shiver. Arrows: ducked down small, hands over the head, then a
  peek. Heal: pink cheeks, happy eyes, two hops. Tornado: whirled round, then
  swaying with swirling eyes. Rage: leaning into it under determined brows.
- **A beaten troop goes in a friendlier way:** arms wide and eyes swirling it
  twirls up and off, and is gone in a round cartoon cloud. A little pennant of
  its side hops once and lies there a moment. As long as the old fall (0.65 s).

## Choices, and why

- **What reads is the outline.** A move (`cast/moves.ts`) is written as where
  the weapon POINTS on the ground plan, never as joint angles. The heads are
  big and we look steeply down: a hand over the head or a blade straight ahead
  hides behind the hat. So wind-ups go out to the side or down the back, and
  follow-throughs end out to the other side.
- **The lock stays.** Each move is one clip made in code over the shared rig,
  posed from the battle's attack timer as before; its beat at 0 is the frame
  the blow lands. A weapon grows by a third to a half through the blow and is
  its own size again after. The strokes in the air (`hits.ts` PATHS) turn the
  same way as the arms now. Tower crews keep the packs' clips.
- **The pack's clip names still choose the move** (`FOR_CLIP`), so the Studio's
  champion has them too, whatever it holds. A variant can name another (`move`).
- **Moods** (`anim/moods.ts`, pure numbers; `scene/views/moods.ts`, the glue)
  bend the BODY only. Disc, shadow, bar and aim stay on the spot, and a troop
  that strikes strikes: its arms leave the mood for the blow.
- **Eyes and ice are flat drawings in one draw call** (`fx/faces.ts`): one
  small picture, up to 96 drawings, off when no one is in a mood.
- **Soot is never put on skin.** The first try darkened whole faces; that is
  not a joke we want. Soot is ash grey on hats, helmets and hair only (a
  `teamCode` of -1 marks skin in the bake), never on team cloth, and the face
  gets a few drawn smudges.
- **The ice block is broad and square, with a lid seen from above.** A tall
  narrow one looked like a coffin. The old cold tint on the body is halved: the
  block says "frozen", and the team colour shows better than before.
- **No cross anywhere:** arms and paired blades go up like a V or down, never
  out level, and two blades never cross.
- **Less motion:** no hops, shakes, spins, shivers or twirl; the soot, the
  eyes, the ice and the old fall stay. Nothing shakes or blinks over 3 times a
  second (tests).

## Hooks (for whoever joins the tracks)

`scene/views/animate.ts`: `beforeClips(view)` before a kit unit's clips and
`playMood(...)` at the very end of `updateTroop`; `moodsOnEvent` in
`viewsOnEvent`; `endMood`, `flingArms` in `beginDeath`; `lastLook` in
`updateTroopDeath`; `firstBlowIn` for the early wind-up. Anything else that
bends the arms or the head should do it before `playMood`, or ask `moodOf(view)`
first. Greetings should give way to a mood.

## Numbers

12-card fight, 390x844@2, high graphics (`tools/perf-budget.mjs`), all gates pass:

| | calls | triangles | textures |
| --- | --- | --- | --- |
| Classic | 176 | 637,810 | 75 |
| Golden Age | 186 | 672,252 | 74 |

Frame times against the live build, same 12-card fight, taking turns, one
pass each on a busy four-core machine with software drawing (so: no slower,
nothing finer than that):

| | live | this |
| --- | --- | --- |
| high (L0) | 309 ms (render call 8.5) | 291 ms (5.4) |
| medium (L2) | 197 ms (5.1) | 188 ms (4.3) |
| low (L4) | 159 ms (6.1) | 126 ms (5.5) |

Driving 24 fighting figures costs the same as with the packs' clips (0.24 to
0.40 ms in both builds, the spread being the machine's).

Script: 846.8 to 855.9 kB gzip over all files, **+9.1 kB, over the 5 kB a
track was given**. About 3.5 kB is the moves (in the figures' own lazy file),
2.3 kB the eyes and the ice, 3.3 kB the moods and their hooks. The old ice
shell of the hand-built figures went (their Freeze looks the same as everyone
else's now).

## How it was checked

- Contact sheets of every move and mood, from behind and from the front, at
  the battle's own camera; then films on an upright phone (390x844@1.5) of
  duels, spells, beaten troops and towers under attack, both editions, high
  graphics, and one on low graphics with less motion.
- Tests: `cast/moves.test.ts` (the blow is on its frame, the weapon leaves the
  outline, back home after, blades never cross), `anim/moods.test.ts` (limits,
  ends at rest, under 3 a second, less motion is still), `views/animate.test.ts`
  (who falls into which mood, ice holds, the root never moves), and the eyes
  and the ice in `ornaments.test.ts`.

## What is left

- The bursts and strokes of a blow still cover the two fighters for a moment
  as it lands, just when the swing is at its best. They could be a third
  smaller now that the bodies tell the story.
- Our own troops walk away from us, so their eyes, cheeks and brows are seen
  only by the other side; from behind a mood is its body, its smoke, its ice.
- Heal and Rage read least from behind.
- Flyers, golems, beetles and the elephant are built from parts: they get the
  body's part of a mood and the ice, no soot, and their old attack poses with a
  bigger lunge.
- A swarm strikes as one (its members share a pose, as before).
- The packs' own attack clips are now used by the tower crews alone: repacking
  `anims.glb` without the rest would save download.
- No line in What's new yet.
