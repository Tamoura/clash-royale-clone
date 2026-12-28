# Round 12, spells: every spell is a moment

Branch `r12/spells` from a9759dd. Drawing only: `src/game`, `src/net`, the
server, the tapes and every version number are untouched, so replays and
friend games are the same as before.

## What a child sees

- **Fireball**: balls of fire tear down behind the falling flame, then a real
  rolling blast: a pale heart, a yellow and orange body, a dark red rim that
  turns to smoke and is eaten away. A cream shock ring races out over the
  ground to the true edge and leaves it glowing; the edge cools from yellow to
  red to nothing over a burnt stain where small flames still lick.
- **Comet**: the ground it will hit darkens, warms and starts to crack under a
  closing gold ring while the rock comes down in a long toon flame, and its
  light grows over everything near. Then the biggest blast in the game: a dome
  of fire with a second, taller one bursting up through it, earth and burning
  rock thrown past the fire, a skirt of dust, and a crater whose cracks shine
  gold, orange, red and go dark over five seconds.
- **Arrows**: one volley, every arrow on the same slant with a pale streak
  behind it, pattering down with a small ring at each; then they stand in the
  ground for about a second and go one by one.
- **Zap**: one bold forked bolt in three toon tones (dark blue edge, electric
  body, pale core) that strikes twice down the same path and thins to a hair,
  a smaller one beside it, sparks crawling over the ground out to a crackling
  edge, and blue light on whatever stands near.
- **Freeze**: ice plates spread over the floor from the middle, crystals shoot
  up in a broken ring along the true edge, chips fly, glints wander; at the
  end the crystals sink, drops pop up and the plates break up and go.
- **Tornado**: a real funnel in toon streaks, narrow at the foot and wide at
  the top, with wind streaming in over the ground in a spiral and scraps drawn
  in from the edge and carried up round it.
- **Rage**: a ring of licking light in magenta (pomegranate in the Golden
  Age) with slivers of light and embers rising, for as long as it works.
- **Heal**: rings of leaves (round petals in the Golden Age) run outward over
  a green glow, hearts and motes float up.
- **Bone Barrel**: staves and iron hoops fly out of a roll of dust. (In the
  Golden Age the barrel holds soldiers, so no bones any more.)
- **King's abilities, the Thunder Knight's slam, the Lightning Wizard's
  landing, the Digger and the lane shield** use the same pieces: a cracked
  ground, a skirt of dust, light in the right colour.
- **On a tower** the blast, the bolt and the arrows sit on its roof in front
  of its turrets, a comet now comes down onto the roof (it used to pass behind
  the tower), and flames lick there for a moment.
- The flat milky discs and the thick blue-and-white rings are gone.

## Choices and why

- **The area's edge is part of the spell** (burnt, frosted, crackling, licking,
  wind-blown). Along it runs one thin line (0.1 tile, about 2 px on a phone)
  in the caster's team colour, ending exactly at the radius the battle used.
  A one-shot spell keeps it 0.9 s, a lasting one for its whole life. The
  middle stays open, so troops keep their colours.
- **Three pooled layers** (`scene/fx/spellStage.ts`), on the effects clock,
  one draw each while something in them lives and none when idle: `marks`
  (living ground marks), `lights` and `blasts` (toon balls). Two more in the
  same frame: the ice (`iceDome.ts`) and the funnel (`whirl.ts`). Every shape
  is drawn in the shader from one 128 x 128 noise texture made in code at
  start-up. Nothing is made per cast.
- **Light that multiplies.** A pool of light is blended as
  `floor * (1 + light)`, over the ground and the bodies on it. Dark things stay
  dark and colours stay themselves; it is a light, not a fog. No scene light
  or shadow is added. `LIGHT_MAX` 0.95 keeps a pale floor under the bloom.
- **Fire that gets out of the way.** A ball opens in a tenth of a second, is
  whole for the first 15% of its life and eaten away by 82% (`BLAST_EATEN`).
  A Fireball is half gone 0.3 s after it bursts, and what is left is holes.
  The ice is tall only on the ring, lower still on the side toward the camera,
  and at most 0.34 high inside it. The funnel is thin on the camera's side and
  leans back, so heads show in front of it.
- **Bloom contract kept**: no mark, ball or crystal draws a colour over 1
  (tested). Only the small additive cores and embers bloom.
- **Safe for light-sensitive children**: the Zap's two-frame screen flash went
  from 0.22 to 0.09 and the Comet's from 0.2 to 0.12 (the cap stays 0.25). The
  comet's target ring used to quicken to 6 beats a second; it now stops at
  2.4. Rage beats 1.2 times a second. A test reads every beat out of the
  shader and holds it under three a second.
- **Reduced motion**: the crawling, licking, blowing and spinning run at a
  third of their speed (`stage.calm`). Shake and flash were already handled.
- **Golden Age variants**: turquoise ice, amber fire with umber smoke,
  pomegranate and saffron rage, petals for leaves, sandy dust. No stars,
  crescents, crosses, circles of signs or writing; the rune circle no longer
  shows under Rage in either edition.
- **What went out**: the frost, heal and rune ground marks, two particle cells
  and three presets nothing draws any more (the comet's target ring is one of
  the living marks now, not four meshes of its own).
- **Lighter shader text** (`src/app/shaderText.ts`, build only): GLSL is text
  inside the script, so the minifier never touched it. The build now takes
  comments, indentation and needless spaces out of every template marked
  `/* glsl */`, all over the game. Lines starting with # and the line breaks
  at both ends stay (pieces are glued onto other shaders). Dev and tests read
  the plain text, so **look at a built game after changing a shader**.
- **Warm start**: the new shaders are in the scene from the beginning, so they
  compile with the arena's; one hidden comet view is built with the battle and
  kept from battle to battle (`warmComets`).

Shared pieces others may want: `blast()`, `dustSkirt()`, `dustColor()` in
`spells.ts`; `v.mark()` and `v.stage.light()` on the pool.

## Numbers

12-card fight, 390 x 844, base a9759dd against this branch (calls / triangles
/ textures). The spell rows are the busiest frame after a cast in that fight.

| | Classic before | Classic after | Golden Age before | Golden Age after |
|---|---|---|---|---|
| Empty battle | 95 / 254,568 / 36 | 95 / 254,568 / 36 | 92 / 251,740 / 36 | 92 / 251,740 / 36 |
| 12-card fight | 159 / 562,790 / 64 | 159 / 562,790 / 64 | 170 / 602,130 / 63 | 170 / 602,122 / 63 |
| + Fireball | 178 / 638,072 / 69 | 180 / 638,110 / 70 | 188 / 665,044 / 68 | 191 / 665,094 / 69 |
| + Freeze | 178 / 639,466 / 69 | 180 / 639,207 / 70 | 189 / 666,450 / 68 | 191 / 666,191 / 69 |
| + Tornado | 178 / 639,568 / 69 | 180 / 640,091 / 70 | 189 / 666,552 / 68 | 191 / 667,075 / 69 |
| Comet falling | 191 / 639,526 / 72 | 183 / 638,680 / 73 | 204 / 666,534 / 71 | 194 / 665,664 / 72 |
| Eight spells at once | 214 / 716,498 / 76 | 217 / 717,123 / 77 | 224 / 731,108 / 75 | 228 / 731,747 / 76 |

(The troops that a spell or the reset takes away are still falling in those
frames, so they carry more than the plain fight.) At most 4 calls, 700
triangles and 1 texture more, and 8 to 10 calls fewer while a comet falls.
Lowest level (Classic): fight 113 / 193,331 / 51 both ways, eight spells at
once 165 to 167 calls.

Script: 794.8 KB gzip before, 800.4 KB after, so 5.4 KB more for the player.
The spells themselves are about 8 KB; packing the game's shaders gives almost
3 KB back.
