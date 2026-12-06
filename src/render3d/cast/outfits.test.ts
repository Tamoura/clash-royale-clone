import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { TEAM } from "../teamColors";
import { CLASSIC } from "./variants.classic";
import { GOLDEN } from "./variants.golden";
import { CLOTH_SWATCHES, HAIR_SWATCH, SKIN_SWATCHES, inTeamFamily, teamRuleViolations } from "./rules";
import { CREW_CLOTHES, CREW_OUTFITS, MANTLE, OUTFIT_COLORS, outfitBakeKey, outfitMantle, outfitVariant, type CrewOutfit } from "./outfits";
import { LEAN_DEG } from "./animate";
import { drape } from "./props";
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

  it("change colours and add a mantle only: same body, props, team cloth, cape, skin, hair and moves", () => {
    for (const [ed, roster] of EDITIONS) {
      for (const kind of CREWS) {
        const base = roster[kind];
        for (const outfit of DRESSED) {
          const v = outfitVariant(base, kind, ed, outfit);
          const at = `${ed} ${kind} ${outfit}`;
          for (const key of ["file", "scale", "props", "team", "cape", "drop", "skin", "hairBack", "idle", "walk", "attack", "strike", "headScale", "girth", "stretch"] as const) {
            expect(v[key], `${at}: ${key}`).toEqual(base[key]);
          }
          // Everything the crew wore before is still there, plus one mantle (cloth added, never taken away).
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
    for (const k of keys) expect(k).toMatch(/#(forest|sea|plum|olive|violet)$/);
  });
});

/**
 * Area of `geo` facing the battle camera from behind your crew (it looks
 * down at 49 degrees, the crews lean 14 toward it), counting only the far
 * half (the back, which the camera sees), rest-pose units.
 */
function areaFromBehind(geo: THREE.BufferGeometry): number {
  const e = ((49 - LEAN_DEG) * Math.PI) / 180;
  const toCam = new THREE.Vector3(0, Math.sin(e), -Math.cos(e));
  const pos = geo.getAttribute("position");
  const idx = geo.index;
  const count = idx ? idx.count : pos.count;
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  let area = 0;
  for (let i = 0; i < count; i += 3) {
    const at = (k: number): number => (idx ? idx.getX(i + k) : i + k);
    a.fromBufferAttribute(pos, at(0));
    b.fromBufferAttribute(pos, at(1));
    c.fromBufferAttribute(pos, at(2));
    if ((a.z + b.z + c.z) / 3 > 0) continue;
    const n = new THREE.Vector3().subVectors(b, a).cross(c.clone().sub(a));
    const facing = n.dot(toCam) / 2;
    if (facing > 0) area += facing;
  }
  return area;
}

describe("crew outfits read on a phone (round 6 rough spot)", () => {
  // Round 6's soft collar under the hood and cape, kept here to compare.
  const oldCollar = (): THREE.BufferGeometry =>
    drape({ top: 1.42, bottom: 1.2, rx: [0.27, 0.47], rz: [0.25, 0.42], arc: [-Math.PI, Math.PI], seg: 18, rows: 2, thick: 0.05, belly: 0.05 });

  it("the mantle flares out past every crew's head and headgear, so its colour rings the head seen from above", () => {
    for (const [ed, roster] of EDITIONS) {
      for (const kind of CREWS) {
        let widest = 0;
        for (const x of roster[kind].extras ?? []) {
          if (x.bone !== "head" || x.local) continue;
          const g = x.geo();
          g.computeBoundingBox();
          const bb = g.boundingBox!;
          // Side to side: from behind, the mantle's colour shows either side of the head.
          widest = Math.max(widest, -bb.min.x, bb.max.x);
          g.dispose();
        }
        // Wider than the head's own crown, turban, circlet or veil, by a clear margin...
        expect(MANTLE.rx[1], `${ed} ${kind}`).toBeGreaterThan(widest + 0.2);
      }
    }
    // ...and wider than the chibi head itself (the crown of the head is 2.32, the chin about 1.5).
    expect(MANTLE.rx[1]).toBeGreaterThan(0.6);
    expect(MANTLE.rz[1]).toBeGreaterThan(0.6);
    // It hugs the neck at the top and sits on the shoulders.
    expect(MANTLE.top).toBeGreaterThanOrEqual(1.45);
    expect(MANTLE.bottom).toBeLessThan(1.2);
  });

  it("shows several times the old collar's colour to the battle camera from behind", () => {
    const mantle = outfitMantle(OUTFIT_COLORS.plum.main).geo();
    const before = areaFromBehind(oldCollar());
    const after = areaFromBehind(mantle);
    expect(after).toBeGreaterThan(before * 2.5);
    mantle.dispose();
  });

  it("is the outfit's own colour, never a team colour", () => {
    for (const [ed, roster] of EDITIONS) {
      for (const kind of CREWS) {
        for (const outfit of DRESSED) {
          const v = outfitVariant(roster[kind], kind, ed, outfit);
          const added = v.extras![v.extras!.length - 1];
          expect(added.color).toBe(OUTFIT_COLORS[outfit].main);
          expect(added.bone).toBe("chest");
        }
      }
    }
  });
});
