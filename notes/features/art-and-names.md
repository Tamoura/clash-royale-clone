# Round 10: art and names (the owner's rules sweep, round 7 look-alikes)

Track `r10/art-and-names`, built on ddbfdfe (rounds 1 to 9). Nothing here
changes a battle: `src/game` and `server` are untouched.

## Status (kept current as the work goes)

- [x] Stars, sparkles and crosses taken out of the art, both editions
  (first commit). See "What changed".
- [ ] Ornament guard extended (glyphs, four-point and curved stars, canvas
  paths, CSS shapes, 3D shapes, the floor motif, upright crosses).
- [ ] Three Golden Age names renamed; the Classic Gatekeepers' titles.
- [ ] Look-alikes: archers and bow princess, bats, the tower princess crew.
- [ ] Pictures, browser checks, gates.

## What changed (so far)

- Golden courts: the tile bands round the court and along the canal carry
  round medallions (a gold ring, a tile-colour field, a heart) with a
  lozenge where four meet (`bandMotif` in
  `src/render3d/scene/arena/groundPaint.ts`); they were eight-point stars.
  The look field `star` is now `medallion`.
- The floor emblem on each half is a round medallion: a heart, an inner
  ring, ten round beads and a rim (`rosetteShapes` in
  `src/render3d/scene/arena/build.ts`); it was a ten-point star.
- The Golden towers' tile band (parapet and turret drums,
  `zelligeTexture` in `towerCraft.ts`): round medallions and lozenges.
- Battle effects (`src/render3d/scene/fx/atlas.ts`): the four-point
  sparkle is a round glint, hit sparks are round inked beads, the muzzle
  flash is a ring (no rays), healing floats up as hearts (a plus sign is a
  cross), the Golden heal mark has a ring of ten round petals round a
  heart, the Golden rage mark a chain of twelve interlaced rings.
- A stunned troop sees three yellow swirls (it was three stars); a big hit's
  damage number starts with a lightning bolt (it was a star).
- Legendary cards carry four round gold beads (they were four-point
  twinkles).
- Icons: the Sparks icon is a little mint flame; the "sparkle" icon (What's
  new title, Surprise, Warm-up and others) is a party popper; sound effects
  show three round pops; text size a letter and an arrow up (it had a
  plus); the lantern has two upright ribs (crossed ribs drew a cross); the
  sword crest lies on a slant with a pointed blade (it stood upright on a
  straight guard, a cross).
- Emotes: wow is a party popper of round confetti (it was four-point
  sparkles); the kite has a lozenge inside, no crossed spars. The Kite
  player badge the same.
- The card cost badge's glint, the reward sparkles and the level-up burst
  are round (they were a four-ray spark, four-point stars and five-point
  stars). The New player tile shows a little figure in the dashed seat (it
  was a plus).
- Classic Heal's card picture: three hearts (they were plus signs).
- Lumen's lantern (Classic Gatekeeper portrait): two upright ribs.
