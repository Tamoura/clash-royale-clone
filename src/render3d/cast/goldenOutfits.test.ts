import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { GOLDEN } from "./variants.golden";
import { HEAD_TOP, HEAD_Y } from "./props";
import { THEME } from "../theme";
import type { Extra } from "./types";

/**
 * S62, the two Golden Age outfits asked about for Gulf families (each is an
 * owner choice that the family's native reader checks; easy to undo in
 * variants.golden.ts): the bow princess (صاحبة القوس) wears a full hair
 * cover, and the Axe Bearer (حامل الفأس) wears a period turban instead of a
 * dark hood with a gold cord.
 */

/** Our head extras' geometry as meshes a ray can hit (both faces). */
function headMeshes(extras: Extra[], keep: (x: Extra) => boolean): THREE.Mesh[] {
  const mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  return extras.filter((x) => x.bone === "head" && !x.local && keep(x)).map((x) => new THREE.Mesh(x.geo(), mat));
}

const DEG = Math.PI / 180;

/**
 * Where the modelled heads' brows and fringe are (rest pose, rig units),
 * measured from the packs' head meshes (Rogue_Head and Mage_Head: the
 * vertices painted from the hair swatch "1,0", in front of the face): the
 * brows run from y 1.685 to 1.774 (mirrored left and right), the fringe's
 * lowest hair over the forehead is at 1.781 (the mage's at 1.788). Round 11's
 * review saw a band of fringe between a cover's front edge (then at 1.836)
 * and the brows: the cover must come down past the fringe and stop above
 * the middle of the brows.
 */
const FACE = { browBottom: 1.685, browMiddle: 1.73, browTop: 1.774, fringeBottom: 1.781 } as const;
/** A ray out of the middle of the head: `yaw` from the front (+z) toward +x, `up` above level. */
function hits(meshes: THREE.Mesh[], yawDeg: number, upDeg: number, reach: number): boolean {
  const dir = new THREE.Vector3(Math.sin(yawDeg * DEG) * Math.cos(upDeg * DEG), Math.sin(upDeg * DEG), Math.cos(yawDeg * DEG) * Math.cos(upDeg * DEG));
  const ray = new THREE.Raycaster(new THREE.Vector3(0, HEAD_Y, 0), dir, 0, reach);
  return ray.intersectObjects(meshes, false).length > 0;
}

describe("S62: the Golden Age bow princess wears a full hair cover", () => {
  const v = GOLDEN.princess;
  const extras = v.extras ?? [];
  /** The cloth over her head: the sand silk, its gold hem and the team band (not the gold circlet or its jewel). */
  const SILK = 0xc9b6e4; // her head cover: pale lavender silk (round 10; it was the sand silk)
  const cloth = headMeshes(extras, (x) => x.color === SILK || x.color === "team" || (x.color === THEME.goldLight && !x.open && x.geo().getAttribute("position").count > 200));

  it("covers the crown, the sides and the back of the head, down to the nape: no hair shows", () => {
    const bare: string[] = [];
    for (let yaw = -180; yaw < 180; yaw += 10) {
      for (let up = -20; up <= 85; up += 7) {
        // The crown and the top from every side; below the brow only round the sides and the back (the face stays open).
        const hair = up >= 25 || Math.abs(yaw) >= 50;
        if (hair && !hits(cloth, yaw, up, 0.95)) bare.push(`${yaw}/${up}`);
      }
    }
    // The back of the neck, down to the shoulders.
    for (let yaw = 120; yaw <= 240; yaw += 15) {
      for (const up of [-35, -45]) if (!hits(cloth, yaw, up, 0.95)) bare.push(`${yaw}/${up}`);
    }
    expect(bare).toEqual([]);
  });

  it("leaves her face open, from the brows to the chin", () => {
    for (const yaw of [-20, -10, 0, 10, 20]) {
      for (const up of [-25, -18, -12]) expect(hits(cloth, yaw, up, 0.8), `${yaw}/${up}`).toBe(false);
    }
  });

  it("keeps her full cover with a gold hem (lavender silk since round 10), the gold crown with its emerald and her bow; her robe is royal violet", () => {
    expect(extras.some((x) => x.color === SILK)).toBe(true);
    expect(extras.filter((x) => x.color === THEME.goldLight).length).toBeGreaterThanOrEqual(7); // circlet band, rim, five points, hem
    expect(extras.some((x) => x.color === THEME.emerald || x.color === 0x1f9e6a)).toBe(true);
    expect(extras.some((x) => x.local && x.bone === "handslotr")).toBe(true); // the bow
    expect(v.file).toBe("rogue");
    expect(v.props).toEqual(["Rogue_Cape"]);
    // Round 10: a royal violet robe parts her from the archers, who wear turquoise under their sage cover.
    // Her hair at the back of the head is painted the cover's lavender (hairBack, the spare swatch 7,3).
    expect(v.paint).toEqual({ "1,0": 0x4a3020, "0,1": 0x6a3aac, "1,1": "team", "7,3": SILK });
    expect(v.hairBack).toBe("7,3");
    expect(GOLDEN.archers.paint?.["0,1"]).toBe(THEME.turquoise);
    expect(v.attack).toBe("1H_Ranged_Shoot");
  });
});

/**
 * Modest dress (owner rule): every Golden Age woman wears a full head
 * cover, the bow princess's: the archers (رماة), the swordswoman (سيّافة),
 * the firecracker (نفّاطة), the war drummer (قارعة الطبول, under her
 * turban) and the duchess on the towers. Each in her own colour, so they
 * do not look alike when you squint (S02).
 */
describe("modest dress: every Golden Age woman's hair is covered, her face open", () => {
  const WOMEN = ["princess", "archers", "valkyrie", "firecracker", "witch", "toymaker", "duchess"] as const;

  it.each(WOMEN.map((id) => [id]))("%s: cloth all round the head down to the nape, no hair shows", (id) => {
    const cloth = headMeshes(GOLDEN[id].extras ?? [], () => true);
    const bare: string[] = [];
    for (let yaw = -180; yaw < 180; yaw += 10) {
      for (let up = -20; up <= 85; up += 7) {
        const hair = up >= 25 || Math.abs(yaw) >= 50;
        if (hair && !hits(cloth, yaw, up, 0.95)) bare.push(`${yaw}/${up}`);
      }
    }
    for (let yaw = 120; yaw <= 240; yaw += 15) {
      for (const up of [-35, -45]) if (!hits(cloth, yaw, up, 0.95)) bare.push(`${yaw}/${up}`);
    }
    expect(bare).toEqual([]);
  });

  it.each(WOMEN.map((id) => [id]))("%s: the face stays open, from the brows to the chin", (id) => {
    const cloth = headMeshes(GOLDEN[id].extras ?? [], () => true);
    for (const yaw of [-20, -10, 0, 10, 20]) {
      for (const up of [-25, -18, -12]) expect(hits(cloth, yaw, up, 0.8), `${yaw}/${up}`).toBe(false);
    }
  });

  it.each(WOMEN.map((id) => [id]))("%s: the cover's front edge comes down past the fringe to the brows, so no hair shows on the forehead and the brows still do", (id) => {
    // The cloth over the forehead: vertices in front of the face (within 30 degrees of straight ahead), above the chin.
    let edge = Infinity;
    for (const x of (GOLDEN[id].extras ?? []).filter((e) => e.bone === "head" && !e.local)) {
      const pos = x.geo().getAttribute("position");
      for (let i = 0; i < pos.count; i++) {
        const [vx, vy, vz] = [pos.getX(i), pos.getY(i), pos.getZ(i)];
        if (vz > 0.3 && Math.abs(Math.atan2(vx, vz)) < 30 * DEG && vy > 1.5) edge = Math.min(edge, vy);
      }
    }
    expect(edge, "the front edge hides the fringe").toBeLessThan(FACE.fringeBottom - 0.01);
    expect(edge, "the brows show under it").toBeGreaterThan(FACE.browMiddle);
  });

  it.each(WOMEN.map((id) => [id]))("%s: hair at the back of the head under the cover is painted the cover's colour", (id) => {
    const v = GOLDEN[id];
    // The cover's colour: the cloth that hangs from above the ears to the shoulders.
    const side = (v.extras ?? []).find((x) => {
      if (x.bone !== "head" || x.local || typeof x.color !== "number") return false;
      const g = x.geo();
      g.computeBoundingBox();
      const { min, max } = g.boundingBox!;
      g.dispose();
      return min.y < 1.35 && max.y > HEAD_Y + 0.15;
    });
    expect(v.hairBack, `${id} repaints her back hair`).toBeDefined();
    expect(v.paint?.[v.hairBack!], `${id}'s back hair takes her cover's colour`).toBe(side!.color);
  });

  it.each(WOMEN.map((id) => [id]))("%s: the collar sits under the chin in front, never across the mouth (from the camera above, a dark collar there read as a beard)", (id) => {
    // In front of the face (within 35 degrees of straight ahead), no cloth between the chin line and the brows.
    const across: string[] = [];
    for (const x of (GOLDEN[id].extras ?? []).filter((e) => e.bone === "head" && !e.local)) {
      const pos = x.geo().getAttribute("position");
      for (let i = 0; i < pos.count; i++) {
        const [vx, vy, vz] = [pos.getX(i), pos.getY(i), pos.getZ(i)];
        const front = vz > 0.2 && Math.abs(Math.atan2(vx, vz)) < 35 * DEG;
        // (Above the middle of the brows is the cover's front edge over the forehead.)
        if (front && vy > 1.36 && vy < FACE.browMiddle) across.push(`${vx.toFixed(2)},${vy.toFixed(2)},${vz.toFixed(2)}`);
      }
    }
    expect(across.slice(0, 5)).toEqual([]);
  });

  it("no hair pieces of our own (no ponytail, braids or bun) and no woman shares another's cover colour", () => {
    /** The cover's colour: the head cloth that hangs from above the ears to the shoulders. */
    const coverOf = (id: string): number => {
      const side = (GOLDEN[id].extras ?? []).find((x) => {
        if (x.bone !== "head" || x.local || typeof x.color !== "number") return false;
        const g = x.geo();
        g.computeBoundingBox();
        const { min, max } = g.boundingBox!;
        g.dispose();
        return min.y < 1.35 && max.y > HEAD_Y + 0.15;
      });
      expect(side, id).toBeDefined();
      return side!.color as number;
    };
    const owner = new Map<number, string>();
    for (const id of WOMEN) {
      const c = coverOf(id);
      // The duchess on the towers wears the bow princess's silk; every troop has her own.
      if (id !== "duchess") expect(owner.get(c), `${id}'s cover`).toBeUndefined();
      owner.set(c, id);
    }
    // The swordswoman's two braids and the archers' pink ponytail are gone.
    // (The braids hung to y 1.0 with their gold ties; the cover stops at the shoulders.)
    for (const x of (GOLDEN.valkyrie.extras ?? []).filter((e) => e.bone === "head")) {
      const g = x.geo();
      g.computeBoundingBox();
      expect(g.boundingBox!.min.y).toBeGreaterThan(1.2);
      g.dispose();
    }
    expect((GOLDEN.archers.extras ?? []).some((x) => x.color === 0xff5fa8)).toBe(false);
  });
});

/** Each vertex of an extra's geometry, in the rig's rest-pose space. */
function vertices(x: Extra): THREE.Vector3[] {
  const g = x.geo();
  const pos = g.getAttribute("position");
  const out = Array.from({ length: pos.count }, (_, i) => new THREE.Vector3(pos.getX(i), pos.getY(i), pos.getZ(i)));
  g.dispose();
  return out;
}

describe("S02: the archers and the bow princess part in a squint", () => {
  it("the archers' arrows stand out over the left shoulder, beside the head cover, where the battle camera sees them", () => {
    const chest = (GOLDEN.archers.extras ?? []).filter((x) => x.bone === "chest");
    const fletch = chest.filter((x) => x.color === 0xf5f0e6).flatMap(vertices);
    expect(fletch.length).toBeGreaterThan(0);
    // Above the shoulders and out past the cover's edge (0.65 across, 0.73 with the head scale), on the side away from the bow.
    expect(Math.max(...fletch.map((v) => v.y))).toBeGreaterThan(2.1);
    expect(Math.min(...fletch.map((v) => v.x))).toBeLessThan(-0.85);
    expect(Math.max(...fletch.map((v) => v.x))).toBeLessThan(0);
  });
});

describe("no crescent drawn on a Golden Age troop by accident", () => {
  it("the firecracker's gold rim rings the mouth of her rocket tube on its own axis (off to one side it showed from behind as a gold crescent on the plum end)", () => {
    const chest = (GOLDEN.firecracker.extras ?? []).filter((x) => x.bone === "chest");
    const tube = vertices(chest.find((x) => x.color === 0x7a2a6a)!);
    const rim = vertices(chest.find((x) => x.color === THEME.goldLight)!);
    const centre = (vs: THREE.Vector3[]): THREE.Vector3 => new THREE.Box3().setFromPoints(vs).getCenter(new THREE.Vector3());
    const c = centre(tube);
    // The cylinder's two cap centres lie half its length (0.625) from its middle: they give its axis.
    const caps = tube.filter((v) => Math.abs(v.distanceTo(c) - 0.625) < 1e-3);
    const axis = caps[0].clone().sub(c).normalize();
    const along = centre(rim).sub(c);
    const t = along.dot(axis);
    const off = along.clone().sub(axis.clone().multiplyScalar(t)).length();
    expect(off).toBeLessThan(0.01);
    // At the mouth: the rim reaches past the tube's end, so it closes the end all round.
    expect(Math.abs(t) + 0.06).toBeGreaterThan(0.625);
  });
});

describe("S62: the Golden Age Axe Bearer wears a period turban", () => {
  const v = GOLDEN.executioner;
  const head = (v.extras ?? []).filter((x) => x.bone === "head");

  it("is a wound turban: rolls round a crown, in the hood's dark cloth, with the team band in the middle", () => {
    const rolls = head.map((x) => x.geo()).filter((g): g is THREE.TorusGeometry => g instanceof THREE.TorusGeometry);
    expect(rolls.length).toBeGreaterThanOrEqual(2);
    for (const r of rolls) expect(r.parameters.tube).toBeGreaterThanOrEqual(0.1); // fat cloth rolls, never a thin cord
    expect(head.some((x) => x.geo() instanceof THREE.SphereGeometry)).toBe(true); // the crown
    expect(head.some((x) => x.color === 0x3a2f2a)).toBe(true);
    expect(head.some((x) => x.color === "team" && x.cloth)).toBe(true);
  });

  it("has no head cloth hanging down the neck and no cord ring (it no longer reads as today's Gulf head cloth and cord)", () => {
    for (const x of head) {
      const g = x.geo();
      g.computeBoundingBox();
      // Every piece sits on the head, above the ears: nothing drapes to the nape.
      expect(g.boundingBox!.min.y).toBeGreaterThan(HEAD_TOP - 0.45);
      g.dispose();
    }
    expect(head.some((x) => x.color === THEME.goldLight)).toBe(false); // the gold cord is gone
  });

  it("changes nothing else: the same body, double axe, dark clothes and swing", () => {
    expect(v.file).toBe("barbarian");
    expect(v.props).toEqual(["Barbarian_Cape", "2H_Axe"]);
    expect(v.paint).toEqual({ "0,1": 0x3a3f4a, "1,1": 0x3a3f4a, "7,0": 0x2e2a2a, "1,0": 0x2e2a2a });
    expect(v.propPaint).toEqual({ "2,2": 0x6a4a3a });
    expect(v.attack).toBe("2H_Melee_Attack_Spin");
  });
});

/**
 * Round 10 review: the musket bearer (حامل البندقية) wore a tall white felt
 * hat, the best-known mark of the historical corps whose name the card no
 * longer carries. He wears a turban now, no higher than the other turbans
 * in the edition, with his side on its middle roll (TOP-THIRD RULE).
 */
describe("the musket bearer wears a turban, not the old corps' tall hat", () => {
  /** The highest point of a figure's head extras (rest pose). */
  const top = (id: string): number => {
    let y = -Infinity;
    for (const x of (GOLDEN[id].extras ?? []).filter((e) => e.bone === "head")) {
      const g = x.geo();
      g.computeBoundingBox();
      y = Math.max(y, g.boundingBox!.max.y);
      g.dispose();
    }
    return y;
  };

  it("nothing on his head stands higher than the war drummer's turban, and his side is on it", () => {
    expect(top("musketeer")).toBeLessThanOrEqual(top("witch") + 1e-6);
    expect(top("musketeer")).toBeLessThan(HEAD_TOP + 0.45);
    expect((GOLDEN.musketeer.extras ?? []).some((x) => x.bone === "head" && x.color === "team")).toBe(true);
    expect(GOLDEN.musketeer.back?.join(" ")).toMatch(/turban/);
    expect(GOLDEN.musketeer.back?.join(" ")).not.toMatch(/hat|bork/i);
  });
});
