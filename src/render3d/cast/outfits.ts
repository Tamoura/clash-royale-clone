/**
 * Crew outfits (the Tower wardrobe, S36): the tower crews' own clothes in
 * another colour, and a wide mantle over the shoulders in that colour (a
 * crew shows only from the chest up over the parapet, and the battle
 * camera sees your crews from above and behind). The same body and cut
 * (modest dress stays as it is, veil and long robes included; the mantle
 * only adds cloth), the same team hood and tabard, skin, hair, crown and
 * weapon, and the team cape below the mantle. Nothing about how a tower
 * fights is here.
 *
 * Colours keep out of both teams' hue families (rules.ts TEAM RULE) and
 * away from the colour-blind palette's orange, so a crew in an outfit
 * never reads as the other side: forest green, sea teal, plum, olive and
 * violet.
 */
import type { CrewKind } from "./crew";
import { drape, x } from "./props";
import type { Edition, Extra, Paint, Swatch, Variant } from "./types";

export type CrewOutfit = "usual" | "forest" | "sea" | "plum" | "olive" | "violet";
export const CREW_OUTFITS: readonly CrewOutfit[] = ["usual", "forest", "sea", "plum", "olive", "violet"];

/** Each outfit's cloth: the main colour (tunic, robe, sleeves) and its darker trim. */
export const OUTFIT_COLORS: Readonly<Record<Exclude<CrewOutfit, "usual">, { main: number; dark: number }>> = {
  forest: { main: 0x3f8a3c, dark: 0x285526 },
  sea: { main: 0x1f8f86, dark: 0x125a55 },
  plum: { main: 0x8a4a9c, dark: 0x562a63 },
  // The Adventure Trail's Gatekeepers (S38): olive and violet.
  olive: { main: 0x7a8a2e, dark: 0x4b5619 },
  violet: { main: 0x7b52c4, dark: 0x4a2f7d },
};

/**
 * The swatches of each crew's own clothes (never a team, skin or hair
 * swatch): `main` takes the outfit's main colour, `dark` its trim.
 */
export const CREW_CLOTHES: Readonly<Record<Edition, Readonly<Record<CrewKind, { main: Swatch[]; dark: Swatch[] }>>>> = {
  classic: {
    // The hooded archer: tunic and sleeves; belt and boots.
    "tower-princess": { main: ["0,1"], dark: ["7,1"] },
    // The king: his armour stays gold; the light gold of his belt and leg straps.
    "tower-king": { main: [], dark: ["7,0"] },
    // The cannoneer: shirt and sleeves; trousers.
    cannoneer: { main: ["0,1", "1,1"], dark: ["7,1"] },
    // The duchess: her long robe and sleeves; its hem.
    duchess: { main: ["0,1", "1,1"], dark: ["7,1"] },
  },
  golden: {
    "tower-princess": { main: ["0,1"], dark: ["7,1"] },
    "tower-king": { main: [], dark: ["7,0"] },
    cannoneer: { main: ["0,1", "1,1"], dark: ["7,1"] },
    duchess: { main: ["0,1", "1,1"], dark: ["7,1"] },
  },
};

/**
 * The outfit's shoulder mantle (rest-pose units; the head's crown is at
 * about 2.3, its chin at about 1.5). The battle camera looks down on your
 * crews from behind, where the big team hood or headgear and the team cape
 * fill the view: a soft collar under them never showed on a phone. The
 * mantle sits over the top of the cape and flares out past the head's
 * width, so the outfit reads as a ring of its colour round the base of the
 * head, from behind as from the front. The head and hood, and the cape
 * below the mantle, keep the side's colour.
 */
export const MANTLE = { top: 1.52, bottom: 1.04, rx: [0.36, 0.88], rz: [0.34, 0.74] } as const;

/** The mantle in the outfit's colour: one closed piece of cloth over the shoulders. */
export function outfitMantle(color: number): Extra {
  return x("chest", color, () =>
    drape({
      top: MANTLE.top,
      bottom: MANTLE.bottom,
      rx: [MANTLE.rx[0], MANTLE.rx[1]],
      rz: [MANTLE.rz[0], MANTLE.rz[1]],
      arc: [-Math.PI, Math.PI],
      seg: 22,
      rows: 3,
      thick: 0.06,
      belly: 0.06,
    }),
  );
}

/** A crew's variant in an outfit: the same variant with its clothes repainted ("usual" returns it as it is). */
export function outfitVariant(v: Variant, kind: CrewKind, edition: Edition, outfit: CrewOutfit): Variant {
  if (outfit === "usual") return v;
  const cloth = CREW_CLOTHES[edition][kind];
  const c = OUTFIT_COLORS[outfit];
  const paint: Partial<Record<Swatch, Paint>> = { ...v.paint };
  for (const sw of cloth.main) paint[sw] = c.main;
  for (const sw of cloth.dark) paint[sw] = c.dark;
  return { ...v, paint, extras: [...(v.extras ?? []), outfitMantle(c.main)] };
}

/** The bake key of a crew in an outfit (the usual one keeps the card's own key). */
export function outfitBakeKey(kind: CrewKind, edition: Edition, outfit: CrewOutfit): string {
  return `${edition}:${kind}#${outfit}`;
}
