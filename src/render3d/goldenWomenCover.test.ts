import { describe, expect, it, vi } from "vitest";
import * as THREE from "three";

/**
 * Round 10 review: every Golden Age woman wears a full head cover in the
 * backup figures too (characters3d.ts). They show whenever a battle starts
 * before the modelled characters are in: a new player's first battle did,
 * and the tower princesses showed bare orange hair, the duchess black hair,
 * the firecracker a pink ponytail and the bow princess a blonde braid under
 * her turban. Each woman is built in the Golden Age (ARABIC is fixed when
 * the theme module loads, so the edition gets a fresh module graph) and
 * checked for: no hair part by name or by any of the hair colours the
 * Classic figures use; a head cover; and cloth over the top, the sides and
 * the back of the head, down to the jaw, wherever the face is not.
 */
type Mod = typeof import("./characters3d");

async function golden(): Promise<Mod> {
  vi.resetModules();
  vi.doMock("./theme", async (orig) => ({ ...(await orig<typeof import("./theme")>()), ARABIC: true }));
  try {
    return await import("./characters3d");
  } finally {
    vi.doUnmock("./theme");
    vi.resetModules();
  }
}

/** The Golden Age's women: six troops (round 11's engineer among them) and the two tower crews. */
const WOMEN = ["archers", "valkyrie", "princess", "firecracker", "witch", "toymaker", "tower princess", "duchess"] as const;

function build(m: Mod, who: (typeof WOMEN)[number]): THREE.Group {
  if (who === "tower princess") return m.buildTowerPrincess().group;
  if (who === "duchess") return m.buildTowerDuchess().group;
  return m.buildTroop(who).group;
}

/** Visible body meshes (no ink hulls). */
function meshes(root: THREE.Object3D): THREE.Mesh[] {
  const out: THREE.Mesh[] = [];
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh && m.name !== "outline" && m.visible) out.push(m);
  });
  return out;
}

/** The hair colours the Classic figures use (blonde, orange, black, two pinks, flaxen), as their toon material shows them. */
const HAIR = [0xffe082, 0xf6a13b, 0x1c1226, 0xe0559d, 0xec5fa3, 0xe9c46a];

const colourOf = (m: THREE.Mesh): number => ((m.material as THREE.MeshToonMaterial).color?.getHex?.() ?? -1) as number;

describe("the Golden Age women's backup figures wear a full head cover", () => {
  it("no hair, braid or ponytail: none by name, none in a hair colour", async () => {
    const m = await golden();
    const hairHex = new Set(HAIR.map((c) => m.toon(c).color.getHex()));
    for (const who of WOMEN) {
      for (const mesh of meshes(build(m, who))) {
        const name = String(mesh.userData.part ?? mesh.name);
        expect(/hair|braid|pony|fringe|fall|bun/i.test(name), `${who}: ${name}`).toBe(false);
        expect(hairHex.has(colourOf(mesh)), `${who}: a part in a hair colour (${name || "unnamed"})`).toBe(false);
      }
    }
  });

  it("cloth over the top, the sides and the back of the head, down to the jaw; only the face is open", async () => {
    const m = await golden();
    for (const who of WOMEN) {
      const rig = build(m, who);
      const all = meshes(rig);
      expect(rig.getObjectByName("head-cover"), `${who}: a head cover`).toBeTruthy();
      // The head: the sphere that carries the eyes.
      const head = all.find((x) => x.children.some((c) => c.name === "eye"));
      expect(head, who).toBeTruthy();
      const centre = head!.getWorldPosition(new THREE.Vector3());
      const r = (head!.geometry as THREE.SphereGeometry).parameters.radius * head!.getWorldScale(new THREE.Vector3()).x;
      const skin = colourOf(head!);
      const face = new Set<THREE.Object3D>();
      head!.traverse((o) => face.add(o));
      // Rays from the head's surface straight out must meet cloth (not skin) within half a radius.
      const others = all.filter((x) => !face.has(x));
      for (const x of others) (x.material as THREE.Material).side = THREE.DoubleSide;
      const ray = new THREE.Raycaster();
      const bare: string[] = [];
      for (let polar = 8; polar <= 128; polar += 12) {
        // Off the spheres' seams (at the left, -x) by half a step.
        for (let az = 7.5; az < 360; az += 15) {
          // The face, between the cheeks and below the brow, is open (azimuth from the front, +z).
          const fromFront = Math.min(az, 360 - az);
          if (fromFront < 50 && polar > 50) continue;
          const p = (polar * Math.PI) / 180;
          const a = (az * Math.PI) / 180;
          const dir = new THREE.Vector3(Math.sin(p) * Math.sin(a), Math.cos(p), Math.sin(p) * Math.cos(a));
          ray.set(centre.clone().addScaledVector(dir, r * 1.001), dir);
          ray.far = r * 0.6;
          const hit = ray.intersectObjects(others, false)[0];
          if (!hit || colourOf(hit.object as THREE.Mesh) === skin) bare.push(`${polar}/${az}`);
        }
      }
      expect(bare, `${who}: bare at polar/azimuth`).toEqual([]);
    }
  });

  it("each wears her own cover colour, the one her modelled figure wears", async () => {
    const m = await golden();
    const want: Record<(typeof WOMEN)[number], number> = {
      archers: 0x8fae7a,
      valkyrie: 0x8a6a4a,
      princess: 0xc9b6e4,
      firecracker: 0x2b6f6a,
      witch: 0x7a2a6a,
      toymaker: 0x7a7a3a,
      "tower princess": 0xd6bc86,
      duchess: 0xd6bc86,
    };
    for (const who of WOMEN) {
      const sides = build(m, who).getObjectByName("head-cover-sides") as THREE.Mesh;
      expect(colourOf(sides), who).toBe(m.toon(want[who]).color.getHex());
    }
  });

  // From the battle camera high over a small figure on a tower, a sand cap
  // read like a bare head: the crews' caps are their side's cloth, painted
  // before the crew is baked (render3d/scene/views/towers.ts buildCrew).
  it("the tower princess's and the duchess's caps wear their side's colour on the tower", async () => {
    const m = await golden();
    const { applyTeam, teamPalette } = await import("./teamColors");
    for (const who of ["tower princess", "duchess"] as const) {
      for (const side of ["player", "enemy"] as const) {
        const g = build(m, who);
        applyTeam(g, side, teamPalette());
        const cap = meshes(g).find((x) => x.userData.part === "head-cover-cap")!;
        expect(cap, who).toBeTruthy();
        expect(colourOf(cap), `${who} ${side}`).not.toBe(m.toon(0xd6bc86).color.getHex());
        expect(cap.userData.team, who).toBe("main");
      }
    }
    // @ts-expect-error -- "node:fs" has no type declarations here; Vitest runs in Node.
    const { readFileSync } = await import("node:fs");
    const towers = readFileSync(new URL("./scene/views/towers.ts", import.meta.url), "utf8") as string;
    const crew = towers.slice(towers.indexOf("function buildCrew("), towers.indexOf("function shortenCrownPoints("));
    expect(crew.indexOf("applyTeam(rig.group, team, teamPalette());")).toBeGreaterThan(0);
    expect(crew.indexOf("applyTeam(rig.group, team, teamPalette());")).toBeLessThan(crew.indexOf("bakeRig(rig,"));
  });
});
