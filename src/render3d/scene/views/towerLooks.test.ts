/**
 * The Tower wardrobe's looks as the towers draw them (S36): your own
 * towers wear your trim, banner and crew outfit; the computer's towers keep
 * the arena's flair (as before the wardrobe); a friend's towers wear the
 * default look, so nothing has to cross the network. Looks are colours and
 * a few banner shapes in the keep's one mesh: the same silhouette, the same
 * draws.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";

function storage(edition: string): Storage {
  const data = new Map<string, string>([["cr-clone-arena-theme", edition]]);
  return {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, String(v)),
    removeItem: (k) => void data.delete(k),
    clear: () => data.clear(),
    key: (i) => [...data.keys()][i] ?? null,
    get length() {
      return data.size;
    },
  };
}

async function load(edition: "normal" | "arabic") {
  vi.resetModules();
  vi.stubGlobal("localStorage", storage(edition));
  // Node test env: a no-op 2D canvas for the stone, tile, crack, pill and badge textures.
  const ctx = new Proxy({}, { get: () => () => ({ addColorStop() {}, width: 0 }), set: () => true });
  vi.stubGlobal("document", { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) });
  const towers = await import("./towers");
  const styles = await import("./towerStyles");
  const craft = await import("./towerCraft");
  const common = await import("../common");
  const looks = await import("../../arenaLooks");
  const { towerDome } = await import("../arena/build");
  return { towers, styles, craft, common, looks, towerDome };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

const tower = (side: "player" | "enemy", kind: "king-tower" | "princess-tower") =>
  ({ id: 1, side, kind, hp: 4000, maxHp: 4000, x: 9, y: side === "player" ? 29.5 : 2.5, active: false }) as never;

const MINE = { trim: "copper", banner: "stripes", outfit: "forest" } as const;

describe("who wears which look", () => {
  it("before the wardrobe sets any look, every tower wears the arena's flair, as before", async () => {
    const { towers } = await load("normal");
    towers.setTowerLooks(null);
    towers.setTowerFlair(2);
    for (const team of ["player", "enemy"] as const) {
      const l = towers.looksFor(team);
      expect(l.flair.tier).toBe(2);
      expect(l.banner).toBe("usual");
      expect(l.outfit).toBe("usual");
    }
    towers.setTowerFlair(0);
  });

  it("your side wears your looks; the computer's keeps the arena's flair; a friend's is the default", async () => {
    const { towers, styles } = await load("normal");
    towers.setTowerFlair(1);
    towers.setTowerLooks(MINE);
    const mine = towers.looksFor("player");
    expect(mine.flair).toEqual(styles.trimFlair("copper"));
    expect(mine.banner).toBe("stripes");
    expect(mine.outfit).toBe("forest");
    expect(towers.looksFor("enemy")).toEqual({ flair: styles.towerFlair(1), banner: "usual", outfit: "usual" });
    towers.setTowerLooks(MINE, true);
    expect(towers.looksFor("enemy")).toEqual({ flair: styles.towerFlair(0), banner: "usual", outfit: "usual" });
    expect(towers.looksFor("player").outfit).toBe("forest");
    towers.setTowerLooks(null);
    towers.setTowerFlair(0);
  });

  it("the crew provider is asked for your outfit on your towers only, from either viewpoint", async () => {
    const { towers, common } = await load("normal");
    const asked: Array<{ side: string; outfit: string | undefined }> = [];
    towers.setTowerCrewProvider({
      make: (_kind: string, side: string, _edition: string, outfit?: string) => {
        asked.push({ side, outfit });
        return { group: new THREE.Group(), height: 1.9 };
      },
      animate: () => {},
      dispose: () => {},
    } as never);
    towers.setTowerLooks(MINE, true);
    try {
      for (const view of ["player", "enemy"] as const) {
        common.setViewSide(view);
        asked.length = 0;
        towers.buildTowerMesh(tower("player", "princess-tower"));
        towers.buildTowerMesh(tower("enemy", "princess-tower"));
        // The online guest views as "enemy": their own towers are the sim's enemy side.
        const own = view === "player" ? asked[0] : asked[1];
        const theirs = view === "player" ? asked[1] : asked[0];
        expect(own, `${view} view`).toEqual({ side: "player", outfit: "forest" });
        expect(theirs.side, `${view} view`).toBe("enemy");
        expect(theirs.outfit ?? "usual", `${view} view`).toBe("usual");
      }
    } finally {
      towers.setTowerCrewProvider(null);
      towers.setTowerLooks(null);
      common.setViewSide("player");
    }
  });

  it("the battle's gate on the crew provider hands your outfit on (it once dropped it: every crew wore the usual clothes)", async () => {
    const { towers } = await load("normal");
    const asked: Array<string | undefined> = [];
    const cast = {
      make: (_kind: string, _side: string, _edition: string, outfit?: string) => {
        asked.push(outfit);
        return { group: new THREE.Group(), height: 1.9 };
      },
      animate: () => {},
      dispose: () => {},
    } as never;
    let latched = true;
    towers.setTowerCrewProvider(towers.gatedCrewProvider(cast, () => latched));
    towers.setTowerLooks(MINE);
    try {
      towers.buildTowerMesh(tower("player", "princess-tower"));
      towers.buildTowerMesh(tower("player", "king-tower"));
      expect(asked).toEqual(["forest", "forest"]);
      // A battle on the procedural roster keeps the hand-built crews: the gate makes none.
      latched = false;
      asked.length = 0;
      towers.buildTowerMesh(tower("player", "princess-tower"));
      expect(asked).toEqual([]);
    } finally {
      towers.setTowerCrewProvider(null);
      towers.setTowerLooks(null);
    }
  });

  it("the scene registers the cast's crews through that gate, not a wrapper of its own", async () => {
    // @ts-expect-error -- "node:fs" has no type declarations here; Vitest runs in Node.
    const { readFileSync } = await import("node:fs");
    const src = readFileSync(new URL("../../scene3d.ts", import.meta.url), "utf8") as string;
    expect(src).toMatch(/const castTowerCrews: TowerCrewProvider = gatedCrewProvider\(castCrewProvider, castActiveForBattle\);/);
    expect(src).toContain("setTowerCrewProvider(castTowerCrews)");
  });
});

for (const edition of ["normal", "arabic"] as const) {
  describe(`what a look costs to draw (${edition} edition)`, () => {
    it("every trim and banner keeps the keep one mesh, inside the gold-and-ruby silhouette, a few dozen triangles at most", async () => {
      const { styles, craft, looks, towerDome } = await load(edition);
      const ed = edition === "arabic" ? "golden" : "classic";
      const look = Object.values(edition === "arabic" ? looks.ISLAMIC_LOOKS : looks.LOOKS)[0];
      const build = (king: boolean, flair: ReturnType<typeof styles.towerFlair>, banner: Parameters<typeof craft.craftKeep>[0]["banner"]) =>
        craft.craftKeep({
          king, radius: king ? 1.28 : 0.95, height: king ? 2.7 : 2.15, team: 0x3b82f6, enemyTeam: false, camSide: 1,
          facing: -1, gun: king, flair, banner, style: styles.towerStyle(look, ed), dome: towerDome, crewHeight: king ? 1.4 : 1.2,
        });
      const box = (k: ReturnType<typeof build>) => {
        k.mesh.geometry.computeBoundingBox();
        return k.mesh.geometry.boundingBox!.clone();
      };
      const tris = (k: ReturnType<typeof build>) => (k.mesh.geometry.index ? k.mesh.geometry.index.count : k.mesh.geometry.getAttribute("position").count) / 3;
      for (const king of [false, true]) {
        const ref = build(king, styles.towerFlair(2), "usual");
        const refBox = box(ref);
        const refTris = tris(ref);
        const refTops = Math.max(...ref.tops.map((t) => t.y));
        for (const trim of ["stone", "gold", "ruby", "copper", "marble", "emerald"] as const) {
          for (const banner of ["usual", "stripes", "diamonds", "chevrons", "tree", "crest", "pennants", "quarters"] as const) {
            const k = build(king, styles.trimFlair(trim), banner);
            const at = `${trim} trim, ${banner} banner, ${king ? "king" : "side tower"}`;
            expect(k.mesh.isMesh, at).toBe(true);
            const b = box(k);
            expect(b.max.y, at).toBeLessThanOrEqual(refBox.max.y + 1e-6);
            expect(b.min.y, at).toBeGreaterThanOrEqual(refBox.min.y - 1e-6);
            expect(Math.max(...k.tops.map((t) => t.y)), at).toBeLessThanOrEqual(refTops + 1e-6);
            // A banner pattern is a handful of plates: at most 120 triangles over the ruby keep.
            expect(tris(k) - refTris, at).toBeLessThanOrEqual(120);
            k.mesh.geometry.dispose();
          }
        }
        ref.mesh.geometry.dispose();
      }
    });

    it("copper, marble and emerald are the gilded parts in their own colour: the same geometry as gold", async () => {
      const { styles, craft, looks, towerDome } = await load(edition);
      const ed = edition === "arabic" ? "golden" : "classic";
      const look = Object.values(edition === "arabic" ? looks.ISLAMIC_LOOKS : looks.LOOKS)[0];
      const verts = (flair: ReturnType<typeof styles.towerFlair>) => {
        const k = craft.craftKeep({
          king: true, radius: 1.28, height: 2.7, team: 0x3b82f6, enemyTeam: false, camSide: 1,
          facing: -1, gun: true, flair, style: styles.towerStyle(look, ed), dome: towerDome,
        });
        const n = k.mesh.geometry.getAttribute("position").count;
        const colors = Array.from(k.mesh.geometry.getAttribute("color")?.array ?? []);
        k.mesh.geometry.dispose();
        return { n, colors };
      };
      const gold = verts(styles.trimFlair("gold"));
      for (const trim of ["copper", "marble", "emerald"] as const) {
        const other = verts(styles.trimFlair(trim));
        expect(other.n, trim).toBe(gold.n);
        expect(other.colors, trim).not.toEqual(gold.colors);
      }
      expect(styles.trimFlair("gold")).toEqual(styles.towerFlair(1));
      expect(styles.trimFlair("ruby")).toEqual(styles.towerFlair(2));
      expect(styles.trimFlair("stone")).toEqual(styles.towerFlair(0));
    });
  });
}
