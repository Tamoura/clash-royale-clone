# Round 12: blows, shots and landings you can feel

(Joined with the other tracks, then changed again after three reviews: [r12-battle-look.md](r12-battle-look.md).
Dust is the shared smoke cells and `VfxPool.dustColor()` (no `litDust`, no cell 31), and one body shows a burst at most every 0.34 s.)

Track `r12/hits`, from a9759dd. Drawing only: nothing under `src/game`,
`src/net` or the server changed, and a staged fight gives the same health,
timers and places frame by frame before and after.

## What a child will see (both editions)

- **Every swing leaves a stroke.** A sword sweeps across from the shoulder,
  a hammer or a shovel comes down from over the head, a spinner draws a full
  ring, a lance or a spear thrusts straight out, claws leave three strokes.
  A stroke is a thin see-through mark in the side's own light colour (cream
  for claws), wide at its tail and almost nothing at the blade. It crosses the target on the very frame the blow lands and is
  gone in about a fifth of a second.
- **Every hit has its own shape.** A cut is a bright slit through a small
  burst, a heavy fist or hammer is a big puffy burst, a thrust points the
  way it went, a claw is three marks, a nip is two rows of little teeth.
  Small troops make small ones; the biggest also throw dust, send a hoop
  along the ground and crack the floor for a moment. A few chips fly off,
  bounce once and lie still (gold and cream chips; in the Golden Age, chips
  of glazed tile).
- **Bodies take part.** A fighter leans back, lunges through the blow and
  comes home. A shooter kicks back from the shot. Whoever is struck
  squashes, reels away and springs back; light ones hop. The disc, the
  shadow and the health bar never move from the true spot.
- **You can follow every shot on a phone.** Big inked arrows with feathers,
  a brass bullet, a round ball of fire with tongues of flame, a crystal of
  ice, a lightning ball, a magic orb, a whirling double axe, a tumbling
  bone (Classic's imps) or a brown quill (the Golden Age's falcons). Each
  has its own tail, its own little flash as it leaves and its own burst
  where it lands. Tower arrows leave from the archer's roof. Shots glide
  between the battle's steps now, so they no longer stutter.
- **Landings have weight.** A troop falls with three speed lines, lands
  flat, springs up, and throws the floor's own dust (pale blue on snow,
  sandy on sand) inside a crisp hoop in its team's colour. The heavier it
  is, the flatter and wider. A swarm lands or climbs out one after another,
  as a quick ripple.
- **Small hits whisper, big hits shout.** Numbers under 100 are 60%
  of their old size and under 200 about 70%; the critical hits keep their
  full size and toss up a few gold beads.

## Choices, and why

- **The stroke starts before the blow.** The attack timer says when a blow
  lands, so the stroke sets off a moment early (36% of its time) and its
  head reaches the target on that frame. Each weapon clip's own contact
  moment was measured on the rig (`CLIP_CONTACT`, cast/unit.ts); two of the
  old guesses were 0.12 to 0.16 s late.
- **One mesh for all strokes and tails** (`scene/fx/ribbons.ts`): 72 ribbons
  in one draw call, no texture, all arrays made once. The bursts are quads
  in the particle pool that was already there, so they cost no draw at all.
- **Never a crescent, never a star.** A stroke is open and lopsided, widest
  toward the tail and thinnest at the blade. A burst is a cloud of uneven round
  lobes. `src/ui/ornaments.test.ts` now reads every particle cell of both
  editions.
- **Safe for eyes.** A body lights up at most once in 0.36 s however many
  blows land (it could flicker faster before), and a light tap barely
  lights it. A burst lasts 0.16 s and a body shows at most one light burst
  in 0.1 s. Only a small core inside a hit may glow.
- **Less motion** keeps 40% of the lunge and the reel, no hops.
- **Dust is a rimless cloud.** With an ink rim the puffs read as rocks.
- A card building that wears down on its own no longer blinks as if struck.

## Numbers

12-card fight, 390x844@2, high graphics (`tools/perf-budget.mjs`):

| | calls | triangles | textures |
| --- | --- | --- | --- |
| Classic before | 173 | 637,612 | 71 |
| Classic after | 176 | 638,010 | 72 |
| Golden Age before | 185 | 664,708 | 70 |
| Golden Age after | 186 | 665,100 | 71 |

All gates pass. Script: 799,701 to 806,922 bytes gzip over all files, so
**+7.2 kB, over this track's 6 kB by about 1.2 kB**. It started at +12 kB;
the old smoke ribbon and the old hit sparks were taken out and the recipes
turned into tables. What is left is spread thin (the painted particle cells
are the largest single part, 0.9 kB), and going lower would have meant
dropping something a child can see.
The spells track packs shader text at build time, which saves about 3 kB
over the whole game once merged.

## How it was checked

- Thirteen rounds of film, look, change. Classic and the Golden Age; phone
  390x844@2 and tablet 1024x768@1.5; sand, snow, dark, lava and green
  arenas; high and low graphics; reduced motion; the guest's end of the
  field.
- The same staged fight in the old and new builds, health, timers and spots
  printed every frame: no difference.
- Tests: ribbons (one draw, never grows, gone in time, under the bloom
  line, every melee card has a blow), shots (glide, unbroken tails, records
  go back to the pool, a piercing axe bursts once per body), reactions
  (limits on lean, lunge and hop, everything ends at rest), the flash limit,
  number sizes, landings. The whole suite is green.

## What is left

- The stone golem and the elephant are so big that their own bodies hide
  part of the burst in front of them; it is drawn over them, but the stroke
  can pass behind.
- Skeletons in a tight pack still hide each other's chops.
- Deaths kept their old effects apart from the chips; they could get the
  same care as the hits.
- On integration, the chips of a falling tower could use the same bounce
  (`MODE_BOUNCE`).
