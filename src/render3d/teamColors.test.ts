import { afterEach, describe, expect, it } from "vitest";
import * as THREE from "three";
import { setPrefs } from "../ui/prefs";
import { ISLAMIC_LOOKS, LOOKS, type ArenaLook } from "./arenaLooks";
import { CVDS, deltaE2000, simulateCvd } from "./colorCheck.testkit";
import { inTeamFamily } from "./rigBake";
import {
  LOOK_TEAM_BLUE,
  TEAM,
  TEAM_MESH,
  applyTeam,
  isTeamPart,
  setTeamLook,
  teamColor,
  teamCss,
  teamLookId,
  teamPart,
} from "./teamColors";

function part(shade?: "main" | "dark", name = ""): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshToonMaterial({ color: 0x777777 }));
  m.name = name;
  return shade ? teamPart(m, shade) : m;
}

describe("team colours", () => {
  afterEach(() => {
    setPrefs({ teamPalette: "default" });
  });

  it("has the specified default and colour-blind pairs", () => {
    expect(TEAM.default.player).toEqual({ main: 0x3b82f6, dark: 0x2463d6 });
    expect(TEAM.default.enemy).toEqual({ main: 0xe53935, dark: 0xb71c1c });
    expect(TEAM.cb.player).toEqual({ main: 0x2f80ff, dark: 0x1f5fcc });
    expect(TEAM.cb.enemy).toEqual({ main: 0xff8a00, dark: 0xcc6a00 });
  });

  it("teamColor follows the teamPalette pref", () => {
    expect(teamColor("enemy")).toBe(0xe53935);
    setPrefs({ teamPalette: "cb" });
    expect(teamColor("enemy")).toBe(0xff8a00);
    expect(teamColor("player", "dark")).toBe(0x1f5fcc);
    expect(teamCss("enemy", "dark")).toBe("#cc6a00");
    // An explicit palette wins over the pref.
    expect(teamColor("enemy", "main", "default")).toBe(0xe53935);
  });

  it("teamPart names the mesh 'team', records the shade and keeps the old name", () => {
    const m = part("dark", "headband");
    expect(m.name).toBe(TEAM_MESH);
    expect(m.userData.team).toBe("dark");
    expect(m.userData.part).toBe("headband");
    expect(isTeamPart(m)).toBe(true);
    expect(teamPart(part()).userData.team).toBe("main");
  });

  it("applyTeam tints only tagged meshes, per shade, and can repaint", () => {
    const root = new THREE.Group();
    const main = part("main");
    const dark = part("dark");
    const plain = part();
    root.add(main, plain);
    main.add(dark); // nested parts are found too
    applyTeam(root, "enemy");
    expect((main.material as THREE.MeshToonMaterial).color.getHex()).toBe(0xe53935);
    expect((dark.material as THREE.MeshToonMaterial).color.getHex()).toBe(0xb71c1c);
    expect((plain.material as THREE.MeshToonMaterial).color.getHex()).toBe(0x777777);
    applyTeam(root, "enemy", "cb");
    expect((main.material as THREE.MeshToonMaterial).color.getHex()).toBe(0xff8a00);
    applyTeam(root, "player");
    expect((main.material as THREE.MeshToonMaterial).color.getHex()).toBe(0x3b82f6);
  });
});

describe("your team's blue per arena look (S01)", () => {
  afterEach(() => {
    setTeamLook(null);
    setPrefs({ teamPalette: "default" });
  });

  const floorOf = (look: ArenaLook): number =>
    parseInt((look.islamic ? look.islamic.plaster : look.floor.a).replace("#", ""), 16);
  const ALL_LOOKS: ArenaLook[] = [...Object.values(LOOKS), ...Object.values(ISLAMIC_LOOKS)];
  const hslOf = (hex: number): { h: number; s: number; l: number } =>
    new THREE.Color().setHex(hex).getHSL({ h: 0, s: 0, l: 0 }, THREE.SRGBColorSpace);

  it("follows the look in play; the enemy's colours never change", () => {
    expect(teamColor("player")).toBe(TEAM.default.player.main);
    setTeamLook("mystic");
    expect(teamLookId()).toBe("mystic");
    expect(teamColor("player")).toBe(LOOK_TEAM_BLUE.mystic.main);
    expect(teamColor("player", "dark")).toBe(LOOK_TEAM_BLUE.mystic.dark);
    expect(teamColor("enemy")).toBe(TEAM.default.enemy.main);
    setPrefs({ teamPalette: "cb" });
    expect(teamColor("player")).toBe(LOOK_TEAM_BLUE.mystic.main);
    expect(teamColor("enemy")).toBe(TEAM.cb.enemy.main);
    // An explicit look wins; a look with no tuning keeps the palette's blue.
    expect(teamColor("player", "main", "default", "meadow")).toBe(TEAM.default.player.main);
    expect(teamColor("player", "main", "cb", null)).toBe(TEAM.cb.player.main);
    // applyTeam paints with it.
    const m = teamPart(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshToonMaterial()));
    applyTeam(m, "player", "default");
    expect((m.material as THREE.MeshToonMaterial).color.getHex()).toBe(LOOK_TEAM_BLUE.mystic.main);
  });

  it("tunes exactly the blue and violet floors where the standard blue sat blue on blue", () => {
    const weak = ALL_LOOKS.filter((l) => deltaE2000(TEAM.default.player.main, floorOf(l)) < 25).map((l) => l.id);
    expect(Object.keys(LOOK_TEAM_BLUE).sort()).toEqual(weak.sort());
  });

  it("stands clearly apart from its floor, far more than the standard blue did", () => {
    for (const [id, blue] of Object.entries(LOOK_TEAM_BLUE)) {
      const look = ALL_LOOKS.find((l) => l.id === id)!;
      const floor = floorOf(look);
      const before = deltaE2000(TEAM.default.player.main, floor);
      expect(deltaE2000(blue.main, floor)).toBeGreaterThanOrEqual(Math.max(25, before + 5));
    }
  });

  it("stays the blue team: within 8 degrees of the standard hue, in the blue team's hue family", () => {
    const base = hslOf(TEAM.default.player.main);
    for (const blue of Object.values(LOOK_TEAM_BLUE)) {
      for (const shade of ["main", "dark"] as const) {
        const c = hslOf(blue[shade]);
        const d = Math.abs(c.h - base.h) * 360;
        expect(Math.min(d, 360 - d)).toBeLessThanOrEqual(8);
        expect(inTeamFamily(c.h, c.s, c.l, "default")).toBe(true);
      }
      // The dark shade is darker, as the standard pair's is.
      expect(hslOf(blue.dark).l).toBeLessThan(hslOf(blue.main).l);
    }
  });

  it("keeps blue against red and against the colour-blind orange, for every kind of colour blindness", () => {
    for (const blue of [TEAM.default.player.main, TEAM.cb.player.main, ...Object.values(LOOK_TEAM_BLUE).map((b) => b.main)]) {
      expect(deltaE2000(blue, TEAM.default.enemy.main)).toBeGreaterThan(40);
      for (const cvd of CVDS) {
        // The colour-blind pair: blue and orange stay far apart.
        expect(deltaE2000(simulateCvd(blue, cvd), simulateCvd(TEAM.cb.enemy.main, cvd))).toBeGreaterThan(30);
      }
    }
  });

  it("the colour-blind blue on each tuned floor reads at least as well as before, seen with each deficiency", () => {
    for (const [id, blue] of Object.entries(LOOK_TEAM_BLUE)) {
      const floor = floorOf(ALL_LOOKS.find((l) => l.id === id)!);
      for (const cvd of CVDS) {
        const before = deltaE2000(simulateCvd(TEAM.cb.player.main, cvd), simulateCvd(floor, cvd));
        const after = deltaE2000(simulateCvd(blue.main, cvd), simulateCvd(floor, cvd));
        expect(after).toBeGreaterThanOrEqual(before);
      }
    }
  });
});

describe("both teams on every Golden Age court (S02)", () => {
  afterEach(() => setPrefs({ teamPalette: "default" }));

  const golden = Object.values(ISLAMIC_LOOKS);
  const hex = (css: string): number => parseInt(css.replace("#", ""), 16);
  /** How clearly each team colour stands off one court floor (CIEDE2000). */
  function clearance(floor: number, lookId: string): Record<string, number> {
    const cbOrange = TEAM.cb.enemy.main;
    const cbBlue = teamColor("player", "main", "cb", lookId);
    return {
      red: deltaE2000(TEAM.default.enemy.main, floor),
      blue: deltaE2000(teamColor("player", "main", "default", lookId), floor),
      cbOrange: deltaE2000(cbOrange, floor),
      // The colour-blind pair, seen with each kind of colour blindness.
      cbOrangeSeen: Math.min(...CVDS.map((k) => deltaE2000(simulateCvd(cbOrange, k), simulateCvd(floor, k)))),
      cbBlueSeen: Math.min(...CVDS.map((k) => deltaE2000(simulateCvd(cbBlue, k), simulateCvd(floor, k)))),
    };
  }

  it("keeps both palettes at least as clear of every court as the weakest court was before", () => {
    // Before S02 each court was the pale plaster its town still wears
    // (islamic.town.plaster): the weakest of those, per check, is the bar.
    const before = golden.map((l) => clearance(hex(l.islamic!.town.plaster), l.id));
    const weakest = (k: string): number => Math.min(...before.map((c) => c[k]));
    // The bar as measured at 81b23b6 (red on the souk, your blue on the medina, orange on the dunes).
    expect(weakest("red")).toBeCloseTo(21.9, 1);
    expect(weakest("blue")).toBeCloseTo(27.9, 1);
    expect(weakest("cbOrangeSeen")).toBeCloseTo(11.6, 1);
    for (const look of golden) {
      const now = clearance(hex(look.islamic!.plaster), look.id);
      for (const k of Object.keys(now)) expect(now[k], `${look.id} ${k}`).toBeGreaterThanOrEqual(weakest(k));
    }
  });

  it("tunes your blue on exactly the courts where it sat blue on blue, and those stay tuned", () => {
    // The S01 rule on the new hues: the slate Atlas court and the indigo medina keep their blues.
    const weak = golden.filter((l) => deltaE2000(TEAM.default.player.main, hex(l.islamic!.plaster)) < 25).map((l) => l.id);
    expect(weak.sort()).toEqual(["atlas", "medina"]);
    for (const id of weak) expect(LOOK_TEAM_BLUE[id]).toBeDefined();
  });
});
