# Spell pictures

## Round 9 (S07): 3D pictures for every spell card

Branch `r9/spell-pictures` from 094879b. Drawing only: `src/game` and
`server` untouched, SIM_VERSION and PROTOCOL_VERSION stay 3, no saved key
added.

### Done so far

- `src/render3d/spellPortraits.ts`: one posed 3D subject per spell, built
  from its battle effect in the battle's own colours (scene/fx/atlas.ts,
  scene/fx/spells.ts). `cardportraits.ts` renders it with the troop
  portraits' offscreen renderer, the same studio lights (the drawn rigs'
  strength), the same ink outline, onto the card's own backdrop, once, and
  caches the picture. Menus only copy the finished picture.
- Classic Rage: a brass war horn bursting with sparks, its cord and tassel
  in your team's colour. Golden Rage (حماسة): a naqqara (two small war
  drums) with two sticks, sparks off the skin, a team band on each bowl.
- Golden Heal (شفاء): a physician's flask (round glass, amber draught,
  cork, tied cord) with herbs behind it and a tied bundle at its foot.
  Classic Heal: the battle's plus signs over its green glow.
- Rage's card colour is now a deep lapis blue (#2f4f9e, was magenta
  #c2257f).

### Left

- Tests for the subjects, the 2D fallback art (no WebGL), clip to tile,
  What's new line, browser checks, owner sheets, gates.
