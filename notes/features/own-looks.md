# Round 6, own looks (S63)

Branch `r6/own-looks` from 6a916e7. Only what is drawn and written
changed: `git diff 6a916e7 -- src/game` is empty, SIM_VERSION and
PROTOCOL_VERSION stay 3, no stored key, settings field or save-code field
was added, and card ids, deck codes, cache names and `data-edition` are
untouched. Replays and friend games with 6a916e7 are unaffected: the sim
reads the same card (`tombstone`) with the same stats.

The other half of S63 (the chest names and the green gems) belongs to the
gifts track, and the Classic arena order is left alone.

## What changed for children

### The Classic Tombstone is now the Bone Camp

- Name: "Bone Camp" in Classic, through the display-name overrides
  (`src/render/cardNames.ts`), next to the Bone Barrel and the Bone Swarm.
  The Golden Age keeps المعسكر (the camp). The sim's own name stays
  "Tombstone" (locked); no screen shows it.
- Its card line: "A little camp that keeps sending out skeletons!" (was "A
  spooky grave..."). The Arabic line did not change.
- In battle (3D, every quality level, both sides): a ridge tent of
  patched canvas on a packed-earth pad, open at both ends, a small
  campfire and a rally drum by the front door, the team pennant on the
  front pole (its one team slot). No headstone, skull, bones, wreath or
  green glow. Same footprint, height and health bar as before; it bakes to
  the same few draws as the cannon and the Spark Well.
- Its skeletons used to rise through a green ground portal (a grave's
  entrance). Now every skeleton a camp sends out, and the four it releases
  when it falls, hops out of the camp's door (the end facing the enemy)
  and lands with the usual small team puff. This is the same in the Golden
  Age, whose foot soldiers also came up through the green portal. A
  Skeletons card played from the hand, the Bone Swarm, a Witch's and the
  Bone Barrel's are unchanged.
- When a camp falls it folds up in a low puff and scraps of its canvas
  (both editions), instead of the plain building dust. Hits keep the soft
  warm throb every building has.
- Card picture (hand, Cards tab, collection, deck builder, card info,
  "Good vs" pictures): the same tent seen from its door. Buildings have no
  3D portrait anywhere (cannon, well and camp all use painted art), so the
  painted art is the portrait.
- The old-names guard (`src/app/oldNames.test.ts`) and the card-name test
  now catch "Tombstone" in any player-facing string. README card list
  updated.

### Sparks have a colour of their own: a spring mint

- The Sparks bar (and its x2 look), the Sparks count droplet, every card's
  cost droplet (battle hand, Cards tab tiles, deck builder slots and picks,
  the Studio), the "Sparks still needed" badge, the charge line on a card,
  the Sparks full glow, the Sparks icon, the "wait for Sparks" placement
  pip, the "x2 Sparks" words on the phase chip, a card's cost in its info
  box, the deck's average-cost chip and the Spark Well (its 3D glow and its
  painted art) are mint now, in both editions. Nothing else changed colour
  (the rage glow, the neon arena, confetti and the Studio's sliders keep
  their pinks; they are not Sparks).
- One source: `SPARKS` in `src/ui/sparksColors.ts`, mirrored as the
  `--cr-elixir*` tokens in `src/ui/tokens.css` (a test keeps them equal).
- Why this mint: a search over every hue measured the smallest CIEDE2000
  difference to everything else that means something on screen, for
  normal vision and full protan, deutan and tritan vision. Spring mint won
  by a wide margin; limes fall onto the gold and the legendary yellow for
  red-green colour blindness, cyans onto your blue.
  - Main mint #3DF0B8 against the team colours in both palettes (and the
    blues tuned per arena look), the four rarity colours (copper rare
    included), the gold, the Classic blue tray, the Golden Age teal tray
    and its turquoise: at least 13 for every view (the old pink came
    within 3.1 of the Golden Age turquoise and 6.6 of the copper rare).
  - Against every arena floor: over 20 for normal vision, over 12 for the
    colour-blind views (the old pink fell to 5.7 on Starlight Glade).
- Numbers stay readable: the dark outline round a cost or the Sparks
  count stands at 3.9:1 or more against every part of the droplet (3.9 on
  its deep edge, 12.4 on the mint; the old pink's were 3.1 and 4.4), white
  words sit only on the deep shades (4.7:1 and 7.2:1), and mint words on
  the dark info boxes pass 12:1. The small
  menu droplets (tiles, deck builder, Studio) now wear a 1 px dark ring
  (`--cr-outline-ring`), since a soft shadow alone does not hold white on
  bright mint.

## How it was checked

- `npx tsc --noEmit` clean. `npx vitest run`: 234 files, 3,507 tests, all
  passing (6a916e7: 232 / 3,486). New: `src/render3d/campLooks.test.ts`
  (camp units drop out of the door from the sim's own waves and falls,
  never out of the other side's camp; the fold's canvas scraps),
  `src/ui/sparksColors.test.ts` (tokens equal the module, distances with
  the colour-blind views, floors, contrast, the rings, no old pink left in
  any stylesheet, the icon or the Spark Well). Extended: the building rig
  tests (pennant slot in both editions, no grave parts, one warm light),
  the 2D art tests (Classic camp and Golden camp, no grave colours), the
  troop view test (a camp's skeleton drops in, one from the hand rises),
  the card-name and old-name guards.
- Updated on purpose (the behaviour they pinned changed): the card-name
  test that listed the Tombstone among the plain sim names, and the
  building test that expected the Classic wreath slot and the soul-light.
- `npm run build:all` OK. Shipped bundle 3,216,600 -> 3,220,060 bytes
  (+3,460: JS +2,710, of which the main chunk gzip +971; CSS +750). Same
  29 files.
- `npm run perf:budget` (hook builds of 6a916e7 and this branch, same
  relay): all runs within every gate, the same counts within the usual
  wobble: 390x844@2 Classic fight 175 calls / 634,386 triangles (was 175 /
  634,390), Golden 196 / 655,818 (195 / 655,706); 1440x900 Classic 178 /
  659,318 (179 / 659,454), Golden 201 / 673,878 (202 / 674,014). The
  standard fight has no card buildings, so a scratch run (not committed)
  put a camp and a Spark Well on each side of an empty battle, on both
  builds: the four buildings add 30 draw calls on both; in Classic they add
  35,968 triangles (the grave added 41,672), in the Golden Age 19,464 on
  both (its camp did not change shape).
- Browser, hook build (`NODE_ENV=development vite build` served by the
  production relay), both editions, high and low quality: a camp placed by
  dragging the card, an enemy camp, the first waves hopping out of the
  doors, a knight hitting it, both camps folding with a virtual clock (one
  sixtieth of a second per drawn frame, so every moment shows on software
  GL), and the tray at x2 Sparks. Before/after pictures of the same moves
  on 6a916e7.
- Browser, the shipped production build (no hook), both editions, phones
  390x844 and 320x640 with real touch, an 820x1180 tablet, 1440x900 with
  a mouse: the Bone Camp tile (name fits, mint cost with its ring), its
  card info ("Bone Camp", the new line, the tent picture), a battle (mint
  bar, droplet and costs, no old pink in any computed style), holding a
  card (its cost in mint words), Sparks full. No page or console errors.
  The words "Tombstone" appear nowhere on the Cards tab.

## Open

- Owner choices: the name "Bone Camp", the tent look, and the mint. Other
  names that fit the family: "Skeleton Camp", "Rattle Camp". Other colours
  that measured well: a deeper sea green (#22D69A, the bar's middle) or a
  paler mint (#5EF0C0); every lime and cyan measured worse.
- The green gem (#3EE07A) is close to the mint (10 apart for normal
  vision, 5 for colour-blind eyes). The gifts
  track turns gems into gold this round, which removes it; if gems were
  ever kept, they would need another colour.
- The canvas scraps of a folding camp are faint on the sand floors; the
  fold still reads by the tent sinking away and the skeletons hopping out.
- The Spark Well card keeps its purple card background (it is the card's
  own colour, not the Sparks).
- Older notes (tombstone.md and the art notes) still describe the grave;
  they are history.

## Arabic words to check

No Arabic word was added or changed. Still in use and worth a look while
the reader is here:

- المعسكر: the camp (the Golden Age name of this card).
- المعسكر يخرج منه المشاة مرة بعد مرة!: "The camp sends out foot
  soldiers again and again!" (its card line, unchanged).
