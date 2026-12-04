# Round 7 track: Golden Age troops (S02 troop part, S62)

Branch `r7/golden-troops` from 81b23b6. Nothing here changes what happens in
a battle: `src/game` is untouched, SIM_VERSION and PROTOCOL_VERSION stay 3,
the relay is untouched. Only looks.

## What changed for children

### Golden Age troops wear their side on their heads (S02)

The battle camera looks down and sees mostly heads. On the sand courts a
cream-robed troop showed its side only as a thin tabard at the waist, so a
group read as beige blobs. Now every Golden Age troop also wears one larger
piece of its team colour in the top third of its body, seen from the front
and from behind. Chosen per troop so each still reads as itself:

| Troop | Top-third team piece |
|---|---|
| فارس (knight), مبارز (duelist), مدرّع (cataphract), أمير المماليك (amir) | a cloth wrap under the helmet rim |
| خيميائي, قارعة الطبول, عملاق المدفع, حفّار الرمال, راكب الجمل, رمّاح, زارع الحسك, حامل الفأس | the middle roll of the turban, a little fuller; the outer roll and crown keep the troop's own colour |
| رماة (archers), نفّاطة (firecracker), رامٍ بارع (hooded archer), نفّاط البرق (lightning thrower), إنكشاري (musketeer, round his tall felt hat) | a broad plain headband |
| سيّافة (swordswoman) | the crown of her scarf (no ring on her scarf at all) |
| صاحبة القوس (bow princess) | a band round her head cover under the circlet |
| المشاة (militia) | unchanged: their whole turban was already team |
| the Studio champion | turban middle roll, helmet wrap, or a band round the hood or horns |

- Plain colour only: no writing, crescent, star or sign on any team piece.
- The thin gold cord rings on the archers', firecracker's and hooded
  archer's headgear are now broad flat bands: a thin ring on a head cloth
  reads as today's head cloth and cord.
- The duelist's helmet is now dark gunmetal (it was bright steel): with the
  team wrap on every helmet he had become the knight's twin.
- Creatures: the war elephant gets a team valance under its canopy; the
  fire kite a plain team diamond on its sail (the sail always turns to the
  camera); the sandstone golem (the pale one that vanished beside a tower) a
  team mantle over its shoulders; its pebble a team band round its top. The
  roc and the war falcons already wore team cloth up top.
- No crescent or star on a Golden Age troop any more (owner rule): the
  elephant's and the kite's crescent finials are plain brass balls; the
  golem's and pebble's eight-point stars (two squares) are one plain diamond.
- Tower crews are not troops and are unchanged.

### Thicker rim on the team circle (S02, both editions)

The dark outer rim of the circle under every troop is twice as thick (two
outline widths, about 8% of its radius). It frames the circle on the pale
sand and on bright floors. Your own circle keeps its light inner rim; the
enemy's keeps its three notches. Same in the colour-blind palette.

### Two outfits for Gulf families (S62)

- The bow princess (صاحبة القوس) wears a full head cover of the same sand
  silk: a cap to the brow, cloth round the sides and back that frames her
  face, the gold hem at the shoulders and a collar under the chin. No hair
  shows. Her gold circlet with the emerald now sits up on the silk. Her bow,
  dress and colours are the same.
- The Axe Bearer (حامل الفأس) wears a wound period turban in the hood's dark
  cloth instead of the dark hood with the gold cord, so he no longer looks
  like a man in today's Gulf head cloth and cord. I chose a turban over a
  plain helmet because the cast already has four steel helmets (knight,
  duelist, cataphract, amir) and a helmet would have made him one more
  look-alike; the dark turban keeps his dark look.
- Both are easy to undo: a few lines each in
  `src/render3d/cast/variants.golden.ts` (`headCover()`, and the
  executioner's `extras`).

### Squint sheet (a tool, run by hand)

`node tools/squint-sheet.mjs --out <folder outside the repo>` draws every
troop card's unit the way a battle builds it, at phone size (21.7 px a
tile), Classic and Golden Age side by side: as drawn, squinted in colour,
squinted as an outline, from behind and from the front. It ranks the most
alike pairs per edition as a hint (as drawn, and the same design at another
size). It refuses a folder inside the repo. Run it each art round and look.

## How it was checked

- Tests (new or extended): every Golden troop and every Studio champion
  look has more team cloth in the top third of its body than the waist
  tabard shows, from the front and from behind (`cast.test.ts`, the
  existing front/back team-cloth test kept as it was); no Golden troop wears
  a thin cord ring round its head; the princess's cover hides her hair from
  every side and leaves her face open (rays from the middle of the head),
  and her look and the Axe Bearer's body, axe and swing are unchanged
  (`goldenOutfits.test.ts`); no Golden troop rig has a crescent (a disc
  with a hole), an eight-point star (two squares turned 45 degrees) or such
  a name, and each Golden creature shows team cloth over at least 6% of its
  top third, front and back (`goldenTroopRigs.test.ts`); the disc rim is two
  outline widths in both palettes (`teamBase.test.ts`). Each new test fails
  on the old code (checked by putting the old pieces back).
- Two existing tests changed on purpose, said so in their commits: the
  golem's two-square star is now one diamond (`cardwaveRigs.test.ts`), and
  the four pale Golden creatures wear a second team slot
  (`characters3d.test.ts`); the light-rim probe moved with the thicker rim
  (`teamBase.test.ts`).
- Contact sheets (`tools/troopview.html`, `tools/creatureview.html`) before
  and after, both teams, front and back.
- Battles staged on all 11 arena looks of both editions with the same
  line-up, before (81b23b6) and after, at 390x844; the colour-blind palette
  on 3 Golden and 2 Classic looks. Troops read by side on every look;
  the thicker rim frames the circle on sand, snow, grass and the dark looks.
- The shipped build (`npm run build:all`, production relay) with a seeded
  player and real input: phones 320x640 and 390x844 and a 1024x768 tablet
  with touch (dragging and tap-tap deploys), 1440x900 with a mouse, both
  editions (the tablet in the Golden Age only). No page errors, no
  sideways scroll.
- Owner pictures at DPR 2 from hook builds served by the production relay.
- Full suite: 255 files, 3,700 tests (base 253 / 3,689).
- Squint sheet before and after (below).

### Squint sheet: look-alikes

Run on 81b23b6 and on this branch (numbers: as drawn / the same design at
another size, 1 is identical). The ranking is a hint; these are the pairs I
looked at:

- Golden archers and swordswoman (both sand scarves, the top pair before,
  0.81 / 0.65): now 0.76 / 0.61 (her scarf crown is team, theirs is sand
  with a band).
- Golden knight and زارع الحسك (the ice-wizard card; pale steel and a
  pale turban): 0.80 / 0.74 before, 0.76 / 0.71 now.
- Golden knight and مبارز (duelist, the mini-pekka card): the team wrap
  made both "steel helm over a team wrap"; the duelist's helm is now dark
  gunmetal. 0.61 / 0.63 before, 0.64 / 0.67 now: the squint numbers barely
  see the helm colour, but by eye on the contact sheet they are now apart.
  (Spotted on the troop contact sheet, not the squint sheet as that
  commit's message says.)
- The two Golden steel guards (مدرّع and مبارز): 0.50 / 0.39 before, 0.52
  / 0.42 now; not alike.
- Still alike when squinting (left for the next art round):
  - the Golden archers and the bow princess, 0.73 / 0.74 before, 0.81 /
    0.79 now: both bowwomen with pale heads, and now both a sand head cover
    with a team band. The archers come as two and she comes alone, and she
    wears a gold circlet. The S62 brief kept her colours, so I did not
    change her silk. Worth a look first next round.
  - the archers and نفّاط البرق (electro-wizard; pale head, team band), 0.77 /
    0.74 before, 0.83 / 0.75 with the band, 0.81 / 0.72 after his crest
    went lightning yellow.
  - زارع الحسك and حفّار الرمال (digger; pale turban, team roll),
    0.66 / 0.76 before, 0.70 / 0.80 now.
  - خيميائي (wizard) and قارعة الطبول (witch) (same turban shape, emerald against
    plum), 0.77 / 0.74 before, 0.78 / 0.75 now.
  The same team colour on every head makes a side's troops a little more
  alike in colour; their shapes and own colours tell them apart.
- Classic: unchanged by this track. The Steel Guard and the Little Steel
  Guard rank as "the same design at another size" (0.72), but far apart as
  drawn (0.45): the big one is half as tall again, horned, with a magenta
  visor; the little one has a brass crest and an amber visor. Left as a
  family; worth a look in the next art round. The Steel Guard and the
  Thunder Knight (0.74 / 0.67, both dark armour) and the Lightning Wizard
  with the Princess (0.78 / 0.76) and the Archers (0.78 / 0.69) are the
  Classic pairs to look at next.

### Numbers

`perf:budget --matrix --url` on a dev server of 81b23b6 and of this branch,
draw calls / triangles in the fight scene (textures did not change: 58 and
57 at the lowest level, 71 and 70 at the top):

| Level | View | Edition | 81b23b6 | This branch |
|---|---|---|---|---|
| lowest | 390x844@2 | Classic | 128 / 208,898 | 126 / 208,902 |
| lowest | 1440x900@1 | Classic | 128 / 229,394 | 130 / 229,566 |
| lowest | 390x844@2 | Golden Age | 147 / 225,672 | 148 / 226,060 |
| lowest | 1440x900@1 | Golden Age | 149 / 228,740 | 151 / 229,196 |
| top | 390x844@2 | Classic | 174 / 634,254 | 175 / 634,378 |
| top | 1440x900@1 | Classic | 178 / 659,318 | 179 / 659,450 |
| top | 390x844@2 | Golden Age | 196 / 655,834 | 195 / 656,314 |
| top | 1440x900@1 | Golden Age | 202 / 674,022 | 202 / 674,614 |

Every run is within every gate (fight 450 calls / 850,000 triangles / 110
textures; empty 220 / 300,000). The empty scene is the same within two
calls. The Golden Age fight gains about 400-600 triangles; a call either
way is the moment the frame is taken. The new pieces join each troop's
existing team-cloth mesh, so they add no draw call (except the fire kite,
see Open). Classic 1440x900 at the top level is over the empty-scene target
(not the gate) on 81b23b6 too, with the same number.

Shipped bundle (`npm run build:all`): dist 3,258,465 bytes on 81b23b6,
3,253,135 here. Gzip: main 422.76 kB to 422.68 kB; roster 17.43 kB to
17.80 kB (the new pieces); three.js 158.36 kB to 155.90 kB, because the
crescent finials were the last users of the extruded shape geometry. No
`window.__cr` hook in the shipped bundle.

## Open

- Done in the round 7 fix pass (modest dress): every Golden woman wears
  the bow princess's full head cover, each in her own colour: the archers
  sage green with the team cloth on the crown, the swordswoman the brown
  of her leather with a team band, the firecracker deep teal with a team
  band, the war drummer plum under her turban, the duchess (tower crew)
  the sand silk under her circlet. Their brows are a dark brown. The
  lightning thrower's band moved up round his crown, at the crest's foot.
- Fix pass: the cover's collar ran round the neck at one height, so from
  the battle camera above its front lay across the mouth and chin; in the
  swordswoman's brown and the firecracker's teal it read as a beard. It
  now stays high round the nape and drops under the chin in front (the
  bow princess's cover too). A test keeps cloth out of the face between
  the chin and the brows.
- Fix pass: the archers carry their quiver high over the left shoulder,
  three arrows standing out beside the head (it hid behind the cover).
- Fix pass: the firecracker's rocket tube had a gold band off its axis;
  from behind (how a child sees their own troops) it showed as a gold
  crescent on the plum end of the tube. The rim now sits on the axis at
  the mouth, so the end reads as a round gold cap. Older than this round.
- Squint sheet after the fix pass (Golden pairs at 0.75 or more on the
  drawn score): 5, against 6 on 81b23b6 and 15 before the fix pass; mean
  0.383 (81b23b6 0.373). Classic unchanged (5, 0.387). Still at 0.75 or
  more and new against 81b23b6: archers / bow princess 0.81 (0.84 before
  the quiver; both wear the same full cover on the same rig and both
  hold a bow), swordswoman / war drummer 0.77, lightning thrower / bow
  princess 0.75. Classic has the archers / princess pair at 0.76 too.
  Tried and not kept: a linen robe for the archers (the robe hardly shows
  from the battle camera: no change), an ivory cover for the war drummer
  (it parted her from the swordswoman but made her the archers' and the
  princess's twin), taller points on the princess's circlet (0.81 to
  0.805, and closer to the lightning thrower). Parting the last pairs
  needs a different cut of cover or colour for the archers or the
  swordswoman: a look for the family to choose.
- The tower princess crew keeps a thin gold band round her team hood.
- Bats: no top-third piece. They are the same rig in both editions, deep
  violet (never pale on sand), a swarm of five a few pixels tall; their
  side reads from the team collar and the circle.
- Done in the fix pass: the Golden fallback rigs (used when the troop
  pack is late) wear a team piece up top too, and a test measures them.
- The fire kite draws one more mesh (its team panel rides the sail; the
  tails flutter on their own node).
- The top arena name مدينة الأهلّة ("City of Crescents") and the king's
  banner star are not troops and not this track's.

## Arabic words and Golden Age looks to check

No new Arabic words. Looks for the family's native reader. The pictures
(DPR 2) are in the track's scratch folder, `owner/` (the full path is in
the hand-off): `s62-before.png`, `s62-after.png` and `s62-before-after.png`
(both outfits from the front for both teams, and from behind; the top
row of that sheet is cut off at the heads, so use the bottom row for the
back); `troops-golden-before.png` /
`-after.png` and `creatures-golden-before.png` / `-after.png` (every
Golden troop and creature); `battle-golden-training-camp-before-after.png`
and `battle-golden-legendary-peak-before-after.png` (a staged battle).

- صاحبة القوس (bow princess): full head cover. Right for her? Is the team
  band under her circlet fine? (`s62-before-after.png`)
- حامل الفأس (Axe Bearer): a dark wound turban in place of the dark hood
  with the gold cord. Does it still look like today's Gulf head cloth?
  Would a plain helmet be better? (`s62-before-after.png`)
- رماة، سيّافة، نفّاطة، قارعة الطبول and the duchess: full head covers in
  their own colours (fix pass, see Open). Right for each? Are sage green,
  leather brown, deep teal and plum good colours for them? The collar
  sits under the chin in front, so the mouth and chin show: is that
  right, or should the front of the neck be covered higher?
- رماة: a quiver high over the left shoulder, arrows beside the head.
- رامٍ بارع: his thin gold cord ring is now a broad team band on the hood.
- The team middle roll on every turban and the team wrap under every
  helmet: plain colour, no marks. Does any read as a sign?
- The war elephant's and fire kite's crescents are now plain brass balls;
  the sandstone golem's and pebble's eight-point stars are one diamond.
- قارعة الطبول (war drummer) is a feminine name but wears a turban like the
  men (unchanged; a question only).
