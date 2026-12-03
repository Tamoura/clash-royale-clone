import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { TEAM } from "../teamColors";
import { CLASSIC } from "./variants.classic";
import { GOLDEN } from "./variants.golden";
import { CLOTH_SWATCHES, HAIR_SWATCH, SKIN_SWATCHES, inTeamFamily, teamRuleViolations } from "./rules";
import { CREW_CLOTHES, CREW_OUTFITS, OUTFIT_COLORS, outfitBakeKey, outfitVariant, type CrewOutfit } from "./outfits";
import type { CrewKind } from "./crew";
import type { Edition, Variant } from "./types";

const CREWS: CrewKind[] = ["tower-princess", "tower-king", "cannoneer", "duchess"];
const EDITIONS: [Edition, Record<string, Variant>][] = [
  ["classic", CLASSIC],
  ["golden", GOLDEN],
];
const DRESSED = CREW_OUTFITS.filter((o): o is Exclude<CrewOutfit, "usual"> => o !== "usual");

const hue = (hex: number): number => {
  const hsl = { h: 0, s: 0, l: 0 };
  new THREE.Color().setHex(hex).getHSL(hsl, THREE.SRGBColorSpace);
  return hsl.h * 360;
};
const apart = (a: number, b: number): number => {
  const d = Math.abs(a - b) % 360;
  return Math.min(d, 360 - d);
};

describe("crew outfits (the Tower wardrobe)", () => {
  it("the usual outfit is the crew exactly as it was", () => {
    for (const [ed, roster] of EDITIONS) {
      for (const kind of CREWS) expect(outfitVariant(roster[kind], kind, ed, "usual")).toBe(roster[kind]);
    }
  });

  it("change colours and add a collar only: same body, props, team cloth, cape, skin, hair and moves", () => {
    for (const [ed, roster] of EDITIONS) {
      for (const kind of CREWS) {
        const base = roster[kind];
        for (const outfit of DRESSED) {
          const v = outfitVariant(base, kind, ed, outfit);
          const at = `${ed} ${kind} ${outfit}`;
          for (const key of ["file", "scale", "props", "team", "cape", "drop", "skin", "hairBack", "idle", "walk", "attack", "strike", "headScale", "girth", "stretch"] as const) {
            expect(v[key], `${at}: ${key}`).toEqual(base[key]);
          }
          // Everything the crew wore before is still there, plus one collar (cloth added, never taken away).
          expect(v.extras?.slice(0, base.extras?.length ?? 0), at).toEqual(base.extras ?? []);
          expect((v.extras?.length ?? 0) - (base.extras?.length ?? 0), at).toBe(1);
          // Only the crew's own clothes are repainted: never team cloth, skin or hair.
          const changed = Object.keys(v.paint ?? {}).filter((k) => (v.paint as Record<string, unknown>)[k] !== (base.paint as Record<string, unknown> | undefined)?.[k]);
          for (const sw of changed) {
            expect(CLOTH_SWATCHES[base.file] ?? [], `${at}: ${sw} is team cloth`).not.toContain(sw);
            expect(SKIN_SWATCHES[base.file] ?? [], `${at}: ${sw} is skin`).not.toContain(sw);
            expect(HAIR_SWATCH[base.file], `${at}: ${sw} is hair`).not.toBe(sw);
            expect(["team", "teamDark"], `${at}: ${sw} was team-painted`).not.toContain(base.paint?.[sw as keyof typeof base.paint]);
          }
          expect(changed.sort(), at).toEqual([...CREW_CLOTHES[ed][kind].main, ...CREW_CLOTHES[ed][kind].dark].sort());
        }
      }
    }
  });

  it("keep the team rule, and stay clear of the colour-blind palette's colours too", () => {
    const cbHues = [TEAM.cb.player.main, TEAM.cb.enemy.main].map(hue);
    for (const [ed, roster] of EDITIONS) {
      for (const kind of CREWS) {
        for (const outfit of DRESSED) {
          expect(teamRuleViolations(`${ed}:${kind}#${outfit}`, outfitVariant(roster[kind], kind, ed, outfit))).toEqual([]);
        }
      }
    }
    for (const outfit of DRESSED) {
      for (const c of [OUTFIT_COLORS[outfit].main, OUTFIT_COLORS[outfit].dark]) {
        expect(inTeamFamily(c), `${outfit} #${c.toString(16)}`).toBe(false);
        for (const h of cbHues) expect(apart(hue(c), h), `${outfit} #${c.toString(16)} vs colour-blind team`).toBeGreaterThan(25);
      }
    }
  });

  it("each outfit bakes once per crew and edition, under its own key", () => {
    const keys = new Set<string>();
    for (const [ed] of EDITIONS) for (const kind of CREWS) for (const o of DRESSED) keys.add(outfitBakeKey(kind, ed, o));
    expect(keys.size).toBe(2 * CREWS.length * DRESSED.length);
    for (const k of keys) expect(k).toMatch(/#(forest|sea|plum)$/);
  });
});
