# Round 4, spells and swarms (S12, S03, S04)

Branch `r4/spells-fx` from db75fc8. Three ideas from the round 4 list,
"battle feel": spells land with their hit (S12), spells you can see land
on towers (S03), and short team-colour puffs for swarm troops (S04).
Everything here is drawing and sound. `git diff db75fc8 -- src/game` is
empty, SIM_VERSION and PROTOCOL_VERSION stay 3, and no storage key was
added.

## S12: spells land with their hit

The battle applies a Fireball's, Arrows' and Zap's damage on the tick
they are cast. So the damage number, the health-bar drop, the tower's hit
flash and the sound all start on the first drawn frame after the cast.
The fireball took 0.32 s to fall and the arrows 0.55 s to fly, so the
number showed long before the spell arrived.

- `src/render3d/spellTiming.ts` holds the drawing-only timings:
  `FIREBALL_FALL` 0.13 s (was 0.32), `ARROW_FLIGHT` 0.13 s give or take 8%
  (was 0.55), `ARROW_STAGGER` 0.006 s between arrows (was 0.022), and
  `spellLandDelay(cardId)`, which the landing ring and the sound read.
- The fireball now falls from 6.5 up (was 8) and a little nearer, so it
  still reads as a streak in 8 frames. The volley starts close and high
  (3.4 up, 3.6 to 5 tiles back) and dives, so its 18 arrows all land
  within about 0.25 s.
- The fireball's sound: the hiss still starts at the cast; the boom now
  waits for the landing (0.13 s, was 0.05 s after the cast). Since the
  round 4 merge with own sounds (S57), the Balloon's death plays its own
  bomb, at once, not the Fireball's sound. The sound was measured in a
  recording stand-in (start times), not heard.

Measured frame by frame at a true 60 fps (begin-frame control on a hook
build, every frame stamped 1/60 s after the last). Frame 0 is the first
frame after the cast. The number, the bar drop, the tower flash and the
sound start on frame 0 for every spell, before and after:

| Spell | Lands, before | Lands, after |
|---|---|---|
| Fireball on a side tower | frame 19 | frame 7 to 8 |
| Fireball on the King | frame 20 | frame 8 to 9 |
| Arrows | first arrows frame 34, last about 58 | first frame 7 to 8, last about 15 |
| King's Salvo (fireball shots) | frame 19 | frame 8 |
| Zap, Freeze, Tornado, Bone Barrel, Heal, Rage, Lightning Wizard's landing zap | frame 0 | frame 0 |
| Comet | frame 106 (the battle delays it 1.8 s) | frame 106 |

Both editions measured the same. The card's second step (holding the
number, bar, flash, sound and the fall of killed troops back until the
spell lands) was not built: with the shorter flights the fireball is
seen falling over frames 0 to 7 while the number pops up over frames 0
to 4, and in the frame sheets the two read as one hit. A troop the spell
kills starts falling on frame 0 or 1, at most about a quarter second
before the last arrow lands.

Found, not changed: the Thunder Knight's landing slam is raised as a spell
event too. Its damage is applied at the deploy, and his drop from the sky
lands 0.26 to 0.35 s later. He is a troop's entrance, not a spell, so it
was left as it was.

## S03: spells you can see land on towers

A spell's burst was drawn at a tower's foot, inside the keep, so the
tower hid it (a small glint on the roof). Zap was a few thin bolts for a
quarter second and never showed on the King.

- Every spell that hurts towers (Fireball, Arrows, Zap, Tornado, Bone
  Barrel, Comet, King's Salvo, the Lightning Wizard's landing zap, the
  Thunder Knight's slam) flashes over the roof of each crown tower it
  reaches (the battle's own reach test: the spell's radius plus the
  tower's), with a short shock ring (0.3 s) and a few chips of stone,
  timed to its landing (`roof.ts`, `roofHit`).
- Cast on a tower (centre within the tower's reach plus 0.4 tiles), a
  Fireball's comet lands on the roof and its flames, embers and chunks
  burst there; a Comet's blast lifts the same way. Arrows over a keep
  stop on its roof. Zap bolts that strike over a keep strike its roof.
  The billows, scorch and ground ring stay round the tower's foot.
- Everything over a roof is nudged 2.4 world units toward the camera
  (`ROOF_PUSH`), past the front turrets and domes. The particle shader
  reads a negative push as world units (a positive push is in sizes, as
  before) and now applies it to flat particles too. A view-space nudge
  works from either end of the arena, so the guest's flipped view in
  friend games is covered.
- The roof height comes from each keep (`towerRoof` in `towers.ts`, the
  crew's deck), so it holds for both editions and every look. The towers
  near a cast are read when the event comes in, so a tower the spell
  fells still gets its hit.
- Zap: bolts 13 px wide (were 9) that stay lit 0.34 s (were 0.24), and a
  short blue-white flash laid over the ground or roof (0.16 s). The
  flash uses normal blending, so on a white dome or a pale floor it
  tints blue instead of adding up to white. The bolt core stays under
  the glow limit (`ZAP_CORE_HDR` 0.8). The two-frame screen flash is
  unchanged (0.22, under the 0.25 cap, off under reduced motion).
- Zap over a roof (round 4 review fix): with the screen flash on top, the
  roof flash, sparks and landing glow made the King's keep pure white
  for the first two frames. Everything a Zap lights over a roof (its flat
  flash, sparks, landing glows, the roof hit's ring and chips) now starts
  0.07 s after the cast (`ZAP_ROOF_DELAY`: past two frames at 30 fps or
  faster), and the bolts over a roof get a deeper dark under-stroke
  (`ZAP_ROOF_INK` 0.85, was 0.6) so their blue cores stay blue. The bolts
  still strike on the first frame. Near-white pixels in a 120 x 110 box
  over the enemy King, frames 0 and 1, hook builds at 390x844, 60 fps
  virtual time:

  | Edition | db75fc8 | before the fix | after |
  |---|---|---|---|
  | Classic | 84, 95 | 670, 719 | 84, 95 |
  | Golden Age | 487, 572 | 1229, 1323 | 423, 453 |

  A Comet on the King was measured the same way and is not whiter than
  on db75fc8 (Classic 83/61 against 64/63 at its impact frames, Golden
  Age 186/192 against 350/453).
- Spell hits keep at least three quarters of their pieces on every
  graphics level (`SPELL_MIN_PARTICLES`, `VfxPool.atLeast`). The two
  lowest levels cut everything else to a half and a third, as before.

## S04: swarm troops' puffs

A Bone Swarm's skeletons fell with cream bones, cream sparks and puffs
that lived up to a second; in the Golden Age, sand puffs a second long.
Swarm-sized troops (radius 0.3 or less: Bone Swarm, Skeletons, Bats, and
the skeletons a Witch or a Bone Barrel brings; `swarmFx.ts`):

- land and fall with a small puff in a soft version of their team's
  colour (the same hue, saturation at most 0.46, lightness 0.6), in the
  player's palette, so the colour-blind palette holds;
- Classic skeletons add three quick ivory bones; the Golden Age keeps a
  sand puff with no bones, tinted halfway toward the team and kept at
  lightness 0.62 or less;
- every swarm puff is gone within 0.36 s;
- at most 6 members' puffs (or summoning circles, for the ones that rise)
  show at once; the rest land or fall with their bodies alone.

Other troops are unchanged. The optional wider drop-in was not built:
the Bone Swarm rises at its real spots, and a wider drawn spread would
have to slide back in after the entrance, which reads as the swarm
shrinking.

Not solved, and needs the owner: S04 does not get rid of the white
cloud. The round 4 review looked at a Bone Swarm against a Giant at a
bridge, before and after, at 390, 320 and 1024 wide, both editions, the
lowest graphics level and the colour-blind palette. The two look almost
the same: the tinted puffs show only as a thin blue ring for a few
frames, and the packed swarm is still one pale blob that covers the
Giant by the end of the fight. The mass is the troops themselves: the
Classic skeletons' cream skulls (and their bodies coming apart when they
fall), and in the Golden Age the foot soldiers' white turbans on the pale
courtyard, seen from above. The card limited the change to the puffs, so
the bodies were not changed.

A follow-up card for the owner to choose from:
- a soft team-colour cap or helmet on swarm-sized troops in place of the
  cream skull or white turban;
- slightly smaller or darker heads on swarm-sized troops;
- a small team-colour ring on the ground under each swarm member.
Any of these should be checked on the pale Golden Age courtyard on a
320 px phone.

## How it was checked

- `npx tsc --noEmit` clean; `npx vitest run` all passing;
  `npm run build:all` OK; `git diff db75fc8 -- src/game` empty.
- `npm run perf:budget` on hook builds of db75fc8 and of this branch,
  served by the production relay: every run within every gate. The
  numbers match db75fc8 within the usual wobble of ambient effects:

  | View | Edition | Fight calls before / after | Fight triangles before / after |
  |---|---|---|---|
  | 390x844@2 | Classic | 175 / 174 | 628,938 / 628,810 |
  | 1440x900@1 | Classic | 177 / 180 | 653,744 / 654,082 |
  | 390x844@2 | Golden Age | 195 / 196 | 655,706 / 655,826 |
  | 1440x900@1 | Golden Age | 201 / 201 | 673,886 / 673,878 |

  Empty battle: the same (96 to 111 calls, 251k to 276k triangles), give
  or take 2 calls. No draw call was added: every new effect draws in the
  existing particle pools. The perf fight casts no spell; spell hits only
  add particles to pools that are already drawn.
- Frames at DPR 1, at a true 60 fps, before and after, both editions, on
  the top level and the lowest: a Fireball on a side tower and on the
  King, a Zap on the King, Arrows on a group, a Bone Swarm against a
  Giant at a bridge (and Arrows on it), Bats landing, on the pale Golden
  Age courtyard; the guest's flipped view for the tower hits (the scene
  held to the guest's camera through the test hook before the towers
  were built).
- The shipped production build, both editions: a bot battle with Arrows,
  Zap, Comet and troops played by drags; no page or console errors.

## Round 4 review fixes

- Tests now cover the real event path: a 'spell' battle event sent
  through `fxOnEvent` (with the pool's frame flush) rings over an enemy
  roof for Fireball, Arrows and Zap, and the Comet's 'spell-land' event
  bursts and rings over the King's roof. Deleting either tower lookup in
  `effects.ts` now fails a test.
- The Zap width test now reads the core layer alone (the bolt cell, added
  light) and pins its 13 px; the old 9 px line fails it.
- The swarm drop-in landing moved into `dropLanded()` (animate.ts) and is
  tested: a swarm member lands with a team-colour puff and no cream dust
  or contact ring, at most `SWARM_PUFF_CAP` at once, and a Knight still
  gets dust and a ring.
- Tower health numbers no longer hop above their bar and back for one
  frame when the Fireball's landing shake moves every bar a few px (seen
  on the Golden Age phone's far King, which stood on the fallback place
  left of its bar): a plate keeps its side, the fallback included, until
  another side has been the better one for 300 ms of drawn time
  (`PLATE_SIDE_SETTLE_MS`, `towerHp.ts`; Battle3D keeps a clock of the
  frames it draws). A kept side may come up to 4 px onto a chip
  (`PLATE_KEEP_SLACK_PX`); one that is covered more is left at once.
  Measured at a true 60 fps, both editions, Fireball on the King and on a
  side tower: no plate moves more than 8 px between frames.
