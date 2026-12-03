# Round 5: a swarm you can read (S04 follow-up)

Branch `r5/swarm-read` from 8fcfbcc. Drawing only: `git diff 8fcfbcc --
src/game` is empty, SIM_VERSION and PROTOCOL_VERSION stay 3, no storage
key or setting was added, no draw call was added.

## What changed for children

Round 4 tinted the swarm's puffs, but a big Bone Swarm or Skeletons fight
still looked like one pale cloud over the Giant. The cloud was the troops'
own heads: from the battle camera you see mostly the tops of fifteen
packed heads, and those were bare cream skulls (Classic) and white turbans
(Golden Age).

Now every swarm-sized troop wears its side on its head:

- **Classic skeletons** wear a soft hood in their team colour, tipped back
  so it covers the top and back of the skull and stops above the eyes,
  with a rolled cuff round the rim and a little knot on top in the darker
  team shade. Their faces stay as they were.
- **Golden Age militia** wear their turban in the team colour (the outer
  roll and the crown), round the sand roll they already had. No crescents
  or other symbols.
- Both have slightly smaller heads (0.9 of the body's scale, where the rest
  of the cast has 1.12), so a packed swarm covers less of what it fights.

A fight now reads as many small blue soldiers or many small red ones. In the
colour-blind palette the hoods and turbans are blue and orange, like the
rest of the team colours (they use the same live team colours as capes).

This covers the Bone Swarm, Skeletons and every skeleton a Witch, a
Tombstone or a Bone Barrel brings (the same troop). The rule lives in
`src/render3d/cast/rules.ts` (SWARM RULE, `SWARM_HEAD_SCALE`), the hood in
`skullHood()` (`cast/props.ts`), and `turban()` now takes the team colour
for its cloth. The hand-built fallback skeleton (used if a battle starts
before the model pack is in) wears the same hood; the fallback militia
already had a team turban.

Troop positions, battle sizes and hit areas are unchanged. The card
pictures in the hand and the deck show the hood and turban in your blue,
like every other card's cape.

## How the option was picked

Each option was built behind a test switch on a hook build, then measured
on the same staged fight: the field cleared, a Giant walking to the left
bridge, a Bone Swarm (15) dropped across the river, frames on virtual time
at 30 a second (begin-frame control), 390x844 at DPR 1, top graphics
level. Five frames, 1.0 to 3.0 s after the swarm lands. Each measured
frame is drawn three times (everything; swarm hidden; swarm and Giant
hidden), so the numbers come from the troops' own pixels:

- **Giant seen**: the share of the Giant's pixels the swarm leaves
  uncovered (mean over the five frames, lowest frame in brackets).
- **Team colour**: the share of the swarm's pixels clearly in its team's
  hue (within 30 degrees, chroma over 0.22).
- **Pale**: the share of the swarm's pixels that are light and nearly
  colourless (the cream and white).

"Their swarm" is the opponent's swarm against your Giant; "your swarm" is
yours against theirs (it stands between the camera and their Giant, so it
covers more of it). Classic, meadow by day:

| Option | Their swarm: Giant seen, team, pale | Your swarm: Giant seen, team, pale |
|---|---|---|
| 8fcfbcc | 0.921, 5.5%, 51.8% | 0.872 (0.725), 12.7%, 61.6% |
| Stronger, bigger ground rings | 0.927, 6.3%, 52.8% | 0.872 (0.731), 14.0%, 61.4% |
| Darker bone (#e0cba4) | 0.934, 5.7%, 38.2% | 0.873 (0.725), 13.0%, 39.4% |
| Smaller heads (0.96) | 0.924, 7.4%, 50.0% | 0.902 (0.777), 14.6%, 59.4% |
| Small team cap on the crown | 0.930, 38.3%, 23.7% | 0.870 (0.735), 45.4%, 29.8% |
| Team hood tipped back | 0.931, 53.2%, 9.3% | 0.863 (0.709), 65.6%, 10.7% |
| Hood, heads 0.96 | 0.929, 51.6%, 11.4% | 0.891 (0.769), 64.5%, 11.4% |
| **Hood, knot and cuff, heads 0.9 (picked)** | 0.927, 52.3%, 9.2% | 0.900 (0.782), 66.8%, 9.3% |

The ground rings do nothing: every swarm member already has a team ring,
and the heads cover it. Darker bone takes some white out but says nothing
about whose swarm it is. The hood is what changes the read; the smaller
head is what gives back some of the Giant. The knot and cuff add a darker
dot and ring per head, which is what makes fifteen hoods read as fifteen
soldiers instead of one red or blue blob (seen in the frames; the numbers
barely move). Golden Age, courtyard by day: the team turban with heads
0.96 gave 0.953, 47.7%, 15.3% and 0.872 (0.733), 46.9%, 18.4%; with
heads 0.9, 0.952, 47.6%, 15.6% and 0.883 (0.767), 47.1%, 18.5%, so 0.9
for both editions.

## Before and after, the shipped look

Same staging, 8fcfbcc against this branch (hook builds of each):

| Scene | Their swarm | Your swarm |
|---|---|---|
| Classic day, top level | Giant 0.921 to 0.936; team 5.5% to 53.0%; pale 51.8% to 9.2% | Giant 0.872 (0.725) to 0.899 (0.787); team 12.7% to 66.8%; pale 61.6% to 9.3% |
| Classic night, violet look (spell-valley) | 0.926 to 0.941; 4.8% to 52.2%; 52.7% to 9.9% | 0.865 (0.731) to 0.895 (0.800); 14.6% to 69.8%; 62.8% to 11.7% |
| Golden Age courtyard, day | 0.945 to 0.955; 7.4% to 46.8%; 51.1% to 15.9% | 0.831 (0.612) to 0.881 (0.766); 17.6% to 47.2%; 45.6% to 18.5% |
| Classic day, lowest level | 0.982 to 0.989; 7.8% to 76.4%; 78.8% to 13.4% | 0.905 (0.783) to 0.932 (0.847); 14.7% to 76.9%; 68.6% to 8.0% |
| Golden Age courtyard, lowest level | 0.961 to 0.973; 11.3% to 66.8%; 74.6% to 21.6% | 0.828 (0.595) to 0.896 (0.794); 18.3% to 53.7%; 51.8% to 16.4% |
| Classic day, colour-blind palette | 0.926 to 0.936; 17.7% to 63.7% (orange); 52.3% to 9.5% | 0.872 (0.726) to 0.900 (0.784); 12.7% to 66.9%; 61.6% to 9.2% |

The lowest level has no ink outlines, so the old swarm was paler there
(up to 79% pale); the hoods matter most on the phones that use it.

## Cost

- No draw call added: the hood, cuff, knot and turban bake into the one
  skinned mesh each troop already is. The fallback hood joins the
  fallback skeleton's existing team mesh (still five meshes).
- `npm run perf:budget` on hook builds of 8fcfbcc and this branch, served
  by the production relay: every run within every gate. The perf fight
  has a Witch, so its skeletons show the cost:

  | View | Edition | Fight calls before / after | Fight triangles before / after |
  |---|---|---|---|
  | 390x844@2 | Classic | 175 / 175 | 628,946 / 634,382 |
  | 1440x900@1 | Classic | 179 / 178 | 654,002 / 659,322 |
  | 390x844@2 | Golden Age | 195 / 196 | 655,698 / 655,838 |
  | 1440x900@1 | Golden Age | 201 / 202 | 673,886 / 674,002 |

  Empty battle: the same (96 to 111 calls, 251k to 276k triangles), give
  or take 2 calls of ambient wobble.
- A two-swarm fight (15 + 15 and two Giants) at the lowest level, 390x844,
  one frame's counters: Classic 168 calls before and after, 304,113 to
  317,731 triangles (about 450 more per skeleton); Golden Age 201 calls
  and 322,207 triangles before and after (the turban only changes colour
  and size). The time the game spends in a frame's drawing call was 5.6 to
  7.0 ms either way, within the run-to-run noise of this machine's
  software drawing; it was not timed on a real tablet.
- Bundle: no new asset. The cast's lazy chunk grows by 0.5 kB
  (51.02 to 51.55 kB, 16.78 to 16.94 kB gzip), the main chunk by 0.1 kB.

## How it was checked

- `npx tsc --noEmit` clean; `npx vitest run` 218 files, 3,308 tests, all
  passing (3,301 at 8fcfbcc; seven new); `npm run build:all` OK;
  `git diff 8fcfbcc -- src/game` empty.
- New tests: every swarm-sized cast troop in both editions wears team
  cloth on its head; the top of its head is team colour and no head piece
  is lighter than 0.8; its head scale is the swarm one and other troops
  keep theirs; the Classic hood covers the crown and the back of the skull
  and its rim and cuff stay above the eyes; the fallback skeleton's hood
  is a team part clear of its eye sockets; the fallback militia's turban
  is team cloth. They fail on 8fcfbcc's roster.
- The shipped build (`npm run build:all`, production relay, no test
  hook), a seeded player, bot battles in both editions: Bone Swarm,
  Skeletons, a Witch and a Knight played from the hand by real touch
  drags on 390x844 and 320x640 phones and an 820x1180 tablet, and by
  mouse at 1440x900; the colour-blind palette on a 390x844 phone. All
  four plays landed in every run (the first 1440 runs aimed the drag at a
  spot beside the field, which the game rightly refused; aimed at the
  field they landed); no page or console errors. The hand's card pictures
  show the hood (Classic) and the turban (Golden Age) in your blue.
- Frames were looked at, not only measured: by day, at night on the
  violet look, on the pale Golden Age courtyard, at the top and lowest
  levels, in the colour-blind palette.

Pictures for the owner (DPR 2, before = 8fcfbcc, after = this branch), a
Bone Swarm against a Giant at a bridge, 0.5, 1.5 and 2.5 s after it lands:
`swarm-pictures/` in the round 5 scratch folder, one sheet per scene
(Classic day, Classic night on the violet look, Golden Age courtyard),
their swarm against your Giant and your swarm against theirs. They are
read straight off the battle picture at its full 2x size (a begin-frame
screenshot is only 1x), so the tower plates and the hand are not in them.

## Still open

- A packed swarm in front of a Giant still covers part of him: about a
  tenth of the Giant when your swarm stands between the camera and him
  (it was about an eighth, and up to a quarter on the worst frames). The
  rest would need the swarm drawn smaller or spread out, which changes
  where the troops look like they stand.
- The Golden Age militia's white turban was its look; it is now the team
  colour. If the family prefers white, the hood idea does not carry over
  well (a white turban is the pale mass).
- Bats and the other flying swarms were not changed: they are drawn by
  the creature rigs and were not part of the pale cloud.
- Not seen on a real low-end tablet; the cost was counted, not timed (the
  test machine draws in software).

## For the family's Arabic reader

No new or changed Arabic words in this change.
