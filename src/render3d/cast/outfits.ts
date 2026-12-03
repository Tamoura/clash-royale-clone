/**
 * Crew outfits (the Tower wardrobe, S36): the tower crews' own clothes in
 * another colour, and a soft collar over the shoulders in that colour (a
 * crew shows only from the chest up over the parapet). The same body and
 * cut (modest dress stays as it is, veil and long robes included; the
 * collar only adds cloth), the same team cape, hood and tabard, skin,
 * hair, crown and weapon. Nothing about how a tower fights is here.
 *
 * Colours keep out of both teams' hue families (rules.ts TEAM RULE) and
 * away from the colour-blind palette's orange, so a crew in an outfit
 * never reads as the other side: forest green, sea teal and plum.
 */
import type { CrewKind } from "./crew";
import { drape, x } from "./props";
import type { Edition, Extra, Paint, Swatch, Variant } from "./types";

export type CrewOutfit = "usual" | "forest" | "sea" | "plum";
export const CREW_OUTFITS: readonly CrewOutfit[] = ["usual", "forest", "sea", "plum"];

/** Each outfit's cloth: the main colour (tunic, robe, sleeves) and its darker trim. */
export const OUTFIT_COLORS: Readonly<Record<Exclude<CrewOutfit, "usual">, { main: number; dark: number }>> = {
  forest: { main: 0x3f8a3c, dark: 0x285526 },
  sea: { main: 0x1f8f86, dark: 0x125a55 },
  plum: { main: 0x8a4a9c, dark: 0x562a63 },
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
 * A soft collar over the shoulders, in the outfit's colour: what shows over
 * the parapet. It sits high on the chest, over the top of the team tabard
 * and under the team cape and hood, which stay the side's colour.
 */
export function outfitCollar(color: number): Extra {
  return x("chest", color, () =>
    drape({ top: 1.42, bottom: 1.2, rx: [0.27, 0.47], rz: [0.25, 0.42], arc: [-Math.PI, Math.PI], seg: 18, rows: 2, thick: 0.05, belly: 0.05 }),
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
  return { ...v, paint, extras: [...(v.extras ?? []), outfitCollar(c.main)] };
}

/** The bake key of a crew in an outfit (the usual one keeps the card's own key). */
export function outfitBakeKey(kind: CrewKind, edition: Edition, outfit: CrewOutfit): string {
  return `${edition}:${kind}#${outfit}`;
}
