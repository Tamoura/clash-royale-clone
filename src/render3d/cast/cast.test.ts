import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { CLASSIC } from "./variants.classic";
import { GOLDEN } from "./variants.golden";
import { CLOTH_MESH, CLOTH_SWATCHES, HAIR_SWATCH, SKIN_SWATCHES, SWARM_HEAD_SCALE, inTeamFamily, teamHues, teamRuleViolations } from "./rules";
import { MESH_SWATCHES, MESH_VERTS, SWATCH_HEX } from "./palettes";
import { BONES, BONE_INDEX, clips, type Source } from "./loader";
import { LEAN, LEAN_DEG, SWARM_SHARE, VIEW_DIR, dressMood, joinSwarm, leanQuaternion, mixerHz, setLeanCamera, swarmLeader, swarmSize, undressMood } from "./animate";
import { championVariant, signatureSafe } from "./champion";
import { makeUnit } from "./unit";
import { materialSee } from "../seeThroughShader";
import { EXTRA_MAX_LIGHTNESS, HEAD_SCALE, extraColor, gradeHsl, type Baked } from "./bake";
import { SKULL_R, SKULL_Y, TOP_THIRD, drape, skullHood, tabard } from "./props";
import { isSwarmCard } from "../swarmFx";
import { teamColor } from "../teamColors";
import { deltaE2000 } from "../colorCheck.testkit";
import { MATE_BEATS, MATE_CAPS, MATE_KEY, MATE_SHADES, MATE_SIZES, dressMate, mateOf } from "./mates";
import { CARDS, type CardId } from "../../game/cards";
import { mountColors } from "./mounts";
import type { Edition, Extra, Variant } from "./types";
import { DEFAULT_CHAMPION, type ChampionDef } from "../../game/customcard";
import { disposeDeep } from "../scene/common";

const EDITIONS: [Edition, Record<string, Variant>][] = [
  ["classic", CLASSIC],
  ["golden", GOLDEN],
];

/** Body vertices a variant bakes (body meshes, props, our primitives), before the ink shell doubles them. */
function bodyVertices(v: Variant): number {
  let n = 0;
  for (const [mesh, count] of Object.entries(MESH_VERTS[v.file])) {
    const skinned = /_(Arm|Leg|Body|Head|Cloak|Eyes|Jaw)/.test(mesh);
    if (skinned && !v.drop?.test(mesh)) n += count;
  }
  for (const p of v.props) {
    const [file, node] = p.includes(":") ? p.split(":") : [v.file, p];
    n += MESH_VERTS[file]?.[node] ?? 0;
  }
  for (const x of v.extras ?? []) n += x.geo().getAttribute("position").count;
  return n;
}

/** The grade the bake gives an unrepainted swatch (bake.ts gradeHsl), as sRGB hex. */
function graded(hex: number): number {
  const c = new THREE.Color().setHex(hex);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl, THREE.SRGBColorSpace);
  const g = gradeHsl(hsl.h, hsl.s, hsl.l, { h: 0, s: 0, l: 0 });
  return c.setHSL(g.h, g.s, g.l, THREE.SRGBColorSpace).getHex(THREE.SRGBColorSpace);
}

describe("cast bake budget", () => {
  it("rigs on the shared 23-bone skeleton", () => {
    expect(BONES.length).toBe(23);
    expect(new Set(BONES).size).toBe(23);
  });

  it("every variant bakes under the vertex cap (one skinned draw, ink shell included)", () => {
    for (const [ed, roster] of EDITIONS) {
      for (const [id, v] of Object.entries(roster)) {
        const verts = bodyVertices(v);
        expect(verts, `${ed}:${id}`).toBeGreaterThan(1500);
        expect(verts, `${ed}:${id}`).toBeLessThanOrEqual(9000);
      }
    }
  });

  it("only uses props the pack keeps and bones the rig has", () => {
    for (const [ed, roster] of EDITIONS) {
      for (const [id, v] of Object.entries(roster)) {
        for (const p of v.props) {
          const [file, node] = p.includes(":") ? p.split(":") : [v.file, p];
          expect(MESH_VERTS[file]?.[node], `${ed}:${id} prop ${p}`).toBeGreaterThan(0);
        }
        for (const x of v.extras ?? []) expect(BONE_INDEX.has(x.bone), `${ed}:${id} bone ${x.bone}`).toBe(true);
      }
    }
  });
});

describe("cast team rule", () => {
  it("knows the team hues (blue and red)", () => {
    const [blue, red] = teamHues();
    expect(blue).toBeGreaterThan(200);
    expect(blue).toBeLessThan(230);
    expect(Math.min(red, 360 - red)).toBeLessThan(10);
    expect(inTeamFamily(0x2463d6)).toBe(true); // a navy that reads as the blue team
    expect(inTeamFamily(0xe34a4d)).toBe(true); // the packs' knight red
    expect(inTeamFamily(0x1f9e8f)).toBe(false); // the wizard's teal
    expect(inTeamFamily(0xb4c0d0)).toBe(false); // steel grey
  });

  it("no variant breaks it (team paint on cloth only, no signature in a team hue family)", () => {
    for (const [ed, roster] of EDITIONS) {
      for (const [id, v] of Object.entries(roster)) expect(teamRuleViolations(`${ed}:${id}`, v)).toEqual([]);
    }
  });

  it("every swatch a variant actually shows is outside the team families unless it is team cloth", () => {
    for (const [ed, roster] of EDITIONS) {
      for (const [id, v] of Object.entries(roster)) {
        const used = new Set<string>();
        for (const [mesh, swatches] of Object.entries(MESH_SWATCHES[v.file])) {
          const skinned = /_(Arm|Leg|Body|Head|Cloak|Eyes|Jaw)/.test(mesh);
          const worn = skinned ? !v.drop?.test(mesh) : v.props.includes(mesh);
          if (!worn || v.team?.test(mesh)) continue; // a whole team mesh is cloth by CLOTH_MESH
          for (const s of swatches) used.add(s);
        }
        const skin = new Set<string>(SKIN_SWATCHES[v.file] ?? []);
        for (const s of used) {
          if (skin.has(s)) continue;
          const paint = v.paint?.[s as `${number},${number}`];
          if (paint === "team" || paint === "teamDark") {
            expect(CLOTH_SWATCHES[v.file], `${ed}:${id} team on ${s}`).toContain(s);
            continue;
          }
          const [c, r] = s.split(",").map(Number);
          const hex = typeof paint === "number" ? paint : graded(SWATCH_HEX[v.file][r][c]);
          expect(inTeamFamily(hex), `${ed}:${id} swatch ${s} #${hex.toString(16)}`).toBe(false);
        }
      }
    }
  });

  it("capes and cloaks are the only whole meshes painted team", () => {
    for (const [, roster] of EDITIONS) {
      for (const v of Object.values(roster)) if (v.team) expect(CLOTH_MESH.test(v.team.source)).toBe(true);
    }
  });

  it("keeps a Studio colour out of the team families", () => {
    for (const hex of [0x3b82f6, 0x2463d6, 0xe53935, 0xff2020, 0x1f8f86]) {
      expect(inTeamFamily(signatureSafe(hex))).toBe(false);
    }
    expect(signatureSafe(0x1f8f86)).toBe(0x1f8f86);
  });
});

/** Highest point of an extra's geometry (rest pose, before the head scale). */
function extraTop(x: Extra): number {
  const g = x.geo();
  g.computeBoundingBox();
  const top = g.boundingBox!.max.y;
  g.dispose();
  return top;
}

const isTeamPaint = (p: Extra["color"]): boolean => typeof p === "string";

describe("cast swarm rule (a packed swarm reads as many small soldiers of one side)", () => {
  const swarmIds = (roster: Record<string, Variant>): string[] =>
    (Object.keys(CARDS) as CardId[]).filter((id) => isSwarmCard(id) && roster[id] !== undefined);

  it("covers the Bone Swarm and Skeletons in both editions", () => {
    for (const [, roster] of EDITIONS) expect(swarmIds(roster)).toEqual(expect.arrayContaining(["skeletons", "skeleton-army"]));
  });

  it("every swarm-sized cast troop wears its team on its head, as cloth", () => {
    for (const [ed, roster] of EDITIONS) {
      for (const id of swarmIds(roster)) {
        const head = (roster[id].extras ?? []).filter((x) => x.bone === "head");
        expect(head.some((x) => x.color === "team" && x.cloth), `${ed}:${id}`).toBe(true);
        for (const x of head) if (isTeamPaint(x.color)) expect(x.cloth, `${ed}:${id} team headgear is cloth`).toBe(true);
      }
    }
  });

  it("the top of a swarm member's head is its team colour, never a pale skull or white turban", () => {
    const hsl = { h: 0, s: 0, l: 0 };
    for (const [ed, roster] of EDITIONS) {
      for (const id of swarmIds(roster)) {
        const head = (roster[id].extras ?? []).filter((x) => x.bone === "head");
        const top = head.reduce((a, b) => (extraTop(b) > extraTop(a) ? b : a));
        expect(isTeamPaint(top.color), `${ed}:${id} topmost headgear`).toBe(true);
        for (const x of head) {
          if (typeof x.color !== "number") continue;
          new THREE.Color().setHex(x.color).getHSL(hsl, THREE.SRGBColorSpace);
          expect(hsl.l, `${ed}:${id} head extra #${x.color.toString(16)}`).toBeLessThanOrEqual(0.8);
        }
      }
    }
  });

  it("gives swarm members a smaller head than the rest of the cast", () => {
    expect(SWARM_HEAD_SCALE).toBeLessThan(1);
    expect(SWARM_HEAD_SCALE).toBeLessThan(HEAD_SCALE);
    for (const [ed, roster] of EDITIONS) {
      for (const id of swarmIds(roster)) expect(roster[id].headScale, `${ed}:${id}`).toBe(SWARM_HEAD_SCALE);
      expect(roster.knight.headScale ?? HEAD_SCALE, `${ed}: other troops keep their heads`).toBe(HEAD_SCALE);
    }
  });

  it("the Classic skull hood covers the crown and the back of the skull and leaves the face clear", () => {
    // The skeleton pack's eyes sit at y 1.58 to 1.70, z 0.22 to 0.30 (rest pose); the skull tops out near 2.17.
    const EYES_TOP = 1.7;
    const [dome, cuff, ...marks] = skullHood().map((x) => x.geo());
    const pos = dome.getAttribute("position");
    const v = new THREE.Vector3();
    let frontLow = Infinity;
    let backLow = Infinity;
    let top = -Infinity;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      if (v.z > 0.25) frontLow = Math.min(frontLow, v.y);
      if (v.z < -0.25) backLow = Math.min(backLow, v.y);
      top = Math.max(top, v.y);
    }
    expect(top).toBeGreaterThan(SKULL_Y + SKULL_R);
    expect(frontLow).toBeGreaterThan(EYES_TOP + 0.05);
    expect(backLow).toBeLessThan(SKULL_Y - 0.15);
    cuff.computeBoundingBox();
    // The rolled cuff never comes down over the eyes either; the marks sit on top.
    const cp = cuff.getAttribute("position");
    for (let i = 0; i < cp.count; i++) {
      v.fromBufferAttribute(cp, i);
      if (v.z > 0.25) expect(v.y).toBeGreaterThan(EYES_TOP);
    }
    for (const m of marks) {
      m.computeBoundingBox();
      expect(m.boundingBox!.max.y).toBeGreaterThan(top);
    }
    for (const g of [dome, cuff, ...marks]) g.dispose();
  });

  it("every swarm card's headgear comes in three cuts, and every head has something pale among its team cloth (round 14)", () => {
    for (const [ed, roster] of EDITIONS) {
      for (const id of swarmIds(roster)) {
        const head = (roster[id].extras ?? []).filter((x) => x.bone === "head");
        const cuts = new Set(head.map((x) => x.mate ?? 0));
        for (let c = 1; c <= MATE_CAPS; c++) expect(cuts.has(c), `${ed}:${id} cut ${c}`).toBe(true);
        expect(Math.max(...cuts), `${ed}:${id}`).toBe(MATE_CAPS);
        // A pale mark on each cut's crown, or one pale ring that all three wear.
        const hsl = { h: 0, s: 0, l: 0 };
        const pale = (x: Extra): boolean => x.color === "teamLight" || (typeof x.color === "number" && new THREE.Color(x.color).getHSL(hsl, THREE.SRGBColorSpace).l > 0.6);
        for (let c = 1; c <= MATE_CAPS; c++) expect(head.some((x) => pale(x) && (!x.mate || x.mate === c)), `${ed}:${id} cut ${c} pale`).toBe(true);
        // The hood or turban under the marks is worn by all, in the team's own colour.
        expect(head.some((x) => x.color === "team" && !x.mate), `${ed}:${id}`).toBe(true);
      }
      // Nobody else's bake carries parts that only a swarm mate shows.
      for (const [id, v] of Object.entries(roster)) {
        if (!(id in CARDS && isSwarmCard(id as CardId))) expect((v.extras ?? []).some((x) => x.mate), `${ed}:${id}`).toBe(false);
      }
    }
  });
});

describe("swarm mates (a crowd of fifteen, not one lump; round 14)", () => {
  const swarm = Array.from({ length: 15 }, (_, i) => mateOf(200 + i));

  it("the same place in the pack always looks the same (replays, both players of a friend game)", () => {
    for (let n = 0; n < 40; n++) expect(mateOf(n)).toEqual(mateOf(n));
    expect(new Set(swarm.map((m) => m.cap)).size).toBe(MATE_CAPS);
    expect(new Set(swarm.map((m) => m.beat)).size).toBe(MATE_BEATS);
    expect(new Set(swarm.map((m) => m.shade)).size).toBe(MATE_SHADES.length);
  });

  it("the next in line never wears the same cap in the same shade, and no look takes more than a third of the pack", () => {
    const look = (m: { cap: number; shade: number }): string => `${m.cap}:${m.shade}`;
    for (let n = 0; n < 60; n++) expect(look(mateOf(n)), String(n)).not.toBe(look(mateOf(n + 1)));
    const by = new Map<string, number>();
    for (const m of swarm) by.set(look(m), (by.get(look(m)) ?? 0) + 1);
    expect(Math.max(...by.values())).toBeLessThanOrEqual(5);
  });

  it("the three shades stay close to the team's colour: the same hue, and nearer to it than to the other team's", () => {
    const hsl = { h: 0, s: 0, l: 0 };
    for (const palette of ["default", "cb"] as const) {
      for (const side of ["player", "enemy"] as const) {
        const main = new THREE.Color(teamColor(side, "main", palette));
        const h0 = main.getHSL(hsl, THREE.SRGBColorSpace).h * 360;
        for (const s of MATE_SHADES) {
          const c = main.clone();
          if (s > 0) c.lerp(new THREE.Color(Math.sqrt(c.r), Math.sqrt(c.g), Math.sqrt(c.b)), 1.7 * s).lerp(new THREE.Color(1, 1, 1), 0.3 * s);
          else c.multiplyScalar(1 + s);
          expect(Math.abs(((c.getHSL(hsl, THREE.SRGBColorSpace).h * 360 - h0 + 540) % 360) - 180), `${palette} ${side} ${s}`).toBeLessThan(12);
          expect(hsl.s, `${palette} ${side} ${s}`).toBeGreaterThan(0.45);
          const other = teamColor(side === "player" ? "enemy" : "player", "main", palette);
          expect(deltaE2000(c.getHex(), other)).toBeGreaterThan(2 * deltaE2000(c.getHex(), main.getHex()));
        }
      }
    }
  });

  it("a mate is never drawn bigger than its card, and hardly smaller", () => {
    for (const s of MATE_SIZES) {
      expect(s).toBeLessThanOrEqual(1);
      expect(s).toBeGreaterThanOrEqual(0.88);
    }
  });
});

/** Humanoid cards of each edition (the cast must cover them) and the explicit fallbacks. */
const HUMANOIDS = [
  "knight", "archers", "firecracker", "magic-archer", "musketeer", "mini-pekka", "skeletons", "skeleton-army",
  "wizard", "witch", "executioner", "electro-wizard", "ice-wizard", "princess", "mega-knight", "royal-giant",
  "valkyrie", "pekka", "digger", "prince", "hog-rider",
  // Round 11: the Lamp Keeper (astronomer), the Toymaker (engineer), the Kite Flyer (falconer).
  "lamp-keeper", "toymaker", "kite-flyer",
];
const CREWS = ["tower-princess", "tower-king", "cannoneer", "duchess"];
/** Golden Age: the Giant is a war elephant (a creature), not a humanoid. */
const NOT_HUMANOID: Record<Edition, string[]> = { classic: [], golden: ["giant"] };

describe("cast coverage", () => {
  it("every humanoid card and crew has a variant in both editions", () => {
    for (const [ed, roster] of EDITIONS) {
      for (const id of [...HUMANOIDS, ...(ed === "classic" ? ["giant"] : []), ...CREWS]) {
        expect(roster[id], `${ed}:${id}`).toBeDefined();
      }
      for (const id of NOT_HUMANOID[ed]) expect(roster[id], `${ed}:${id} is a creature`).toBeUndefined();
    }
  });

  it("names at least two back-visible silhouette features per variant", () => {
    for (const [ed, roster] of EDITIONS) {
      for (const [id, v] of Object.entries(roster)) expect(v.back.length, `${ed}:${id}`).toBeGreaterThanOrEqual(2);
    }
  });

  it("covers every Studio headgear and weapon; a flying champion falls back to the procedural rig", () => {
    const heads = ["none", "helmet", "hood", "crown", "horns", "turban"] as const;
    const weapons = ["sword", "axe", "hammer", "spear", "bow", "staff", "none"] as const;
    for (const ed of ["classic", "golden"] as const) {
      for (const headgear of heads) {
        for (const weapon of weapons) {
          const v = championVariant({ ...DEFAULT_CHAMPION, look: { ...DEFAULT_CHAMPION.look, headgear, weapon } }, ed);
          expect(v, `${ed} ${headgear} ${weapon}`).not.toBeNull();
          expect(teamRuleViolations(`champion ${headgear} ${weapon}`, v!)).toEqual([]);
        }
      }
      expect(championVariant({ ...DEFAULT_CHAMPION, abilities: { ...DEFAULT_CHAMPION.abilities, flying: true } }, ed)).toBeNull();
    }
  });

  it("puts the hair-under-hat fix on a real hair swatch", () => {
    for (const [, roster] of EDITIONS) for (const v of Object.values(roster)) if (v.hairBack) expect(HAIR_SWATCH[v.file]).toBeDefined();
  });

  it("keeps the art bible's heights: the giant towers, swarms stay small", () => {
    expect(CLASSIC.giant.scale).toBeGreaterThan(CLASSIC.knight.scale * 1.3);
    expect(CLASSIC.skeletons.scale).toBeLessThan(CLASSIC.knight.scale);
    expect(GOLDEN.skeletons.scale).toBeLessThan(GOLDEN.knight.scale);
  });
});

describe("cast lean", () => {
  const up = new THREE.Vector3();
  const front = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const yawQ = new THREE.Quaternion();
  const Y = new THREE.Vector3(0, 1, 0);

  /** The body's world up and facing after root yaw, then the lean in the root's frame. */
  function lean(camX: number, camZ: number, yaw: number): void {
    leanQuaternion(camX, camZ, yaw, q);
    yawQ.setFromAxisAngle(Y, yaw);
    up.set(0, 1, 0).applyQuaternion(q).applyQuaternion(yawQ);
    front.set(0, 0, 1).applyQuaternion(q).applyQuaternion(yawQ);
  }

  it("is 14 degrees", () => {
    expect(LEAN_DEG).toBe(14);
    expect(LEAN).toBeCloseTo((14 * Math.PI) / 180);
    leanQuaternion(0, -1, 0.7, q);
    expect(2 * Math.acos(Math.min(1, Math.abs(q.w)))).toBeCloseTo(LEAN, 5);
  });

  it("tips the head away from the home camera whichever way the unit faces", () => {
    // Home camera at +z looking toward -z.
    for (const yaw of [0, Math.PI / 2, Math.PI, -0.6]) {
      lean(0, -1, yaw);
      expect(up.z).toBeCloseTo(-Math.sin(LEAN), 5);
      expect(up.x).toBeCloseTo(0, 5);
    }
  });

  it("tips away from the guest camera too (the online guest looks from -z)", () => {
    for (const yaw of [0, Math.PI]) {
      lean(0, 1, yaw);
      expect(up.z).toBeCloseTo(Math.sin(LEAN), 5);
    }
  });

  it("turns more of the body toward the camera (less hat-top) for a diagonal home-diorama camera", () => {
    const view = new THREE.Vector3(0.6, -0.8, -0.5).normalize();
    for (const yaw of [Math.PI, 0]) {
      lean(view.x, view.z, yaw);
      // The surface facing the camera (the back for yaw PI, the front for 0) faces it more squarely.
      const facing = front.clone().multiplyScalar(yaw === 0 ? 1 : -1);
      const before = new THREE.Vector3(0, 0, yaw === 0 ? 1 : -1).applyAxisAngle(Y, yaw).dot(view.clone().negate());
      expect(facing.dot(view.clone().negate())).toBeGreaterThan(before - 1e-9);
      // ...and the head top less so.
      expect(up.dot(view.clone().negate())).toBeLessThan(Y.dot(view.clone().negate()));
    }
  });
});

describe("cast animation", () => {
  it("steps the mixer at 60, 30 and 20 Hz down the quality ladder", () => {
    expect([0, 1, 2, 3, 4].map(mixerHz)).toEqual([60, 60, 30, 30, 20]);
  });
});

/** A synthetic source rig with the 23 deform bones in their real parent chain (no pack in node). */
function fakeSource(): Source {
  const parent: Record<string, string> = {
    hips: "root", spine: "hips", chest: "spine", head: "chest",
    upperarml: "chest", lowerarml: "upperarml", wristl: "lowerarml", handl: "wristl", handslotl: "handl",
    upperarmr: "chest", lowerarmr: "upperarmr", wristr: "lowerarmr", handr: "wristr", handslotr: "handr",
    upperlegl: "hips", lowerlegl: "upperlegl", footl: "lowerlegl", toesl: "footl",
    upperlegr: "hips", lowerlegr: "upperlegr", footr: "lowerlegr", toesr: "footr",
  };
  const bones = BONES.map((name) => Object.assign(new THREE.Bone(), { name }));
  for (const b of bones) if (parent[b.name]) bones[BONE_INDEX.get(parent[b.name])!].add(b);
  return { rig: bones[0], image: null as unknown as CanvasImageSource, bones, inverses: bones.map(() => new THREE.Matrix4()), remap: [] };
}

function fakeUnit(id: string, swarm: string, crew = false) {
  for (const name of ["Idle", "Walking_A", "1H_Melee_Attack_Chop", "Hit_A", "Death_A"]) {
    if (!clips.has(name)) clips.set(name, new THREE.AnimationClip(name, 1, []));
  }
  const geometry = new THREE.BufferGeometry();
  const baked: Baked = { geometry, top: 2.3, halfWidth: 0.6, bodyCount: 0, vertices: 0, atlas: new THREE.Texture() };
  const u = makeUnit(id, CLASSIC.knight, baked, fakeSource(), "player", swarm, crew);
  joinSwarm(u);
  return u;
}

describe("cast units", () => {
  it("only a tower crew's material carries the see-through window; a field troop's does not", () => {
    const troop = fakeUnit("knight", "");
    const crew = fakeUnit("tower-princess", "", true);
    expect(materialSee(troop.mesh.material as THREE.Material)).toBeNull();
    expect(materialSee(crew.mesh.material as THREE.Material)).not.toBeNull();
  });

  it("is one skinned draw on its own 23-bone skeleton", () => {
    const u = fakeUnit("knight", "");
    const meshes: THREE.Mesh[] = [];
    u.group.traverse((o) => (o as THREE.Mesh).isMesh && meshes.push(o as THREE.Mesh));
    expect(meshes).toHaveLength(1);
    expect((meshes[0] as THREE.SkinnedMesh).isSkinnedMesh).toBe(true);
    expect(u.skeleton.bones).toHaveLength(23);
    expect(u.caster).toBe(meshes[0]);
  });

  it("frees its skeleton's bone texture and its swarm slot when the view is disposed", () => {
    const u = fakeUnit("knight", "test:knight:player");
    u.skeleton.computeBoneTexture();
    const tex = u.skeleton.boneTexture!;
    let disposed = false;
    tex.addEventListener("dispose", () => (disposed = true));
    expect(swarmSize("test:knight:player")).toBe(1);
    const root = new THREE.Group();
    root.add(u.group);
    disposeDeep(root);
    expect(disposed).toBe(true);
    expect(u.skeleton.boneTexture).toBeNull();
    expect(swarmSize("test:knight:player")).toBe(0);
  });

  it("a mood bends the arms and stretches the head, and gives all of it back", () => {
    const u = fakeUnit("knight", "");
    const was = u.bones.map((b) => [...b.quaternion.toArray(), ...b.scale.toArray()]);
    const arms = [1, 2, 3, 4].map((k) => new THREE.Quaternion().setFromEuler(new THREE.Euler(k * 0.3, 0.2, 0)));
    dressMood(u, arms, 1, 0.4, 0.2, 1.42, 1.2);
    expect(u.bones[BONE_INDEX.get("head")!].scale.y).toBeCloseTo(1.42, 5); // a Zap: hair and hat on end
    undressMood(u);
    u.bones.forEach((b, i) => [...b.quaternion.toArray(), ...b.scale.toArray()].forEach((x, k) => expect(x, `${b.name} ${k}`).toBeCloseTo(was[i][k], 6)));
  });

  it("a mate's caps share one geometry: the shader leaves out every cap but its own", () => {
    const u = fakeUnit("skeletons", "");
    dressMate(u, 4);
    const mat = u.mesh.material as THREE.Material;
    const sh = { uniforms: {} as Record<string, { value: unknown }>, vertexShader: THREE.ShaderLib.toon.vertexShader, fragmentShader: THREE.ShaderLib.toon.fragmentShader };
    mat.onBeforeCompile(sh as unknown as THREE.WebGLProgramParametersWithUniforms, null as unknown as THREE.WebGLRenderer);
    expect((sh.uniforms.uMate.value as THREE.Vector4).y).toBe(mateOf(4).cap);
    // The shader's own rule, run as it is written: which cap codes it drops (moves out of sight).
    const rule = /if \((_cap[^;]*)\) gl_Position = vec4\(2\.0/.exec(sh.vertexShader)![1];
    const drops = new Function("_cap", "uMate", `const abs = Math.abs; return ${rule};`) as (cap: number, m: { y: number }) => boolean;
    for (let own = 1; own <= MATE_CAPS; own++) for (let cap = 0; cap <= MATE_CAPS; cap++) expect(drops(cap, { y: own }), `cap ${cap} on ${own}`).toBe(cap > 0 && cap !== own);
  });

  it("shares one pose per card and side once a swarm reaches six", () => {
    const units = Array.from({ length: SWARM_SHARE }, () => fakeUnit("skeletons", "test:skeletons:enemy"));
    expect(swarmLeader(units[0])).toBeNull();
    for (const u of units.slice(1)) expect(swarmLeader(u)).toBe(units[0]);
    const root = new THREE.Group();
    for (const u of units) root.add(u.group);
    disposeDeep(root);
    expect(swarmSize("test:skeletons:enemy")).toBe(0);
  });

  it("a dressed swarm steps in MATE_BEATS beats: one pose per beat, and the walk starts a third later on each", () => {
    const units = Array.from({ length: 15 }, (_, i) => {
      const u = fakeUnit("skeletons", "test:mates:player");
      dressMate(u, i);
      return u;
    });
    const leaders = units.filter((u) => swarmLeader(u) === null);
    expect(leaders).toHaveLength(MATE_BEATS);
    for (const u of units) expect(swarmLeader(u)?.beat ?? u.beat).toBe(u.beat);
    expect(new Set(leaders.map((u) => u.actions.walk.time.toFixed(3))).size).toBe(MATE_BEATS);
    // Its own shade, cap and dark edge; a lone troop has none of them.
    for (const [i, u] of units.entries()) {
      const look = (u.mesh.material as THREE.Material).userData[MATE_KEY] as { value: THREE.Vector4 };
      expect(look.value.toArray()).toEqual([mateOf(i).shade, mateOf(i).cap, 1, 0]);
    }
    const lone = fakeUnit("knight", "");
    expect(((lone.mesh.material as THREE.Material).userData[MATE_KEY] as { value: THREE.Vector4 }).value.toArray()).toEqual([0, 1, 0, 0]);
    const root = new THREE.Group();
    for (const u of units) root.add(u.group);
    disposeDeep(root);
  });
});

/**
 * Projected area (rig units squared) of a variant's team cloth extras seen
 * from the battle camera, front or back: the camera looks down 49 degrees
 * and the unit leans 14 degrees toward it, so its body sees the camera 35
 * degrees above the horizon. Only the half of the body facing the camera
 * counts (a cape behind a unit seen from the front does not). With `minY`,
 * only cloth at or above that height (rest pose) counts.
 */
function teamArea(v: Variant, from: "front" | "back", minY = -Infinity): number {
  const e = ((49 - LEAN_DEG) * Math.PI) / 180;
  const toCam = new THREE.Vector3(0, Math.sin(e), Math.cos(e) * (from === "front" ? 1 : -1));
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const n = new THREE.Vector3();
  let area = 0;
  for (const x of v.extras ?? []) {
    if ((x.color !== "team" && x.color !== "teamDark") || x.local) continue;
    const g = x.geo();
    const pos = g.getAttribute("position");
    const idx = g.index;
    const count = idx ? idx.count : pos.count;
    for (let i = 0; i < count; i += 3) {
      const at = (k: number): number => (idx ? idx.getX(i + k) : i + k);
      a.fromBufferAttribute(pos, at(0));
      b.fromBufferAttribute(pos, at(1));
      c.fromBufferAttribute(pos, at(2));
      if ((a.z + b.z + c.z) / 3 * (from === "front" ? 1 : -1) <= 0.05) continue;
      if ((a.y + b.y + c.y) / 3 < minY) continue;
      n.subVectors(b, a).cross(c.clone().sub(a));
      const facing = n.dot(toCam) / 2;
      if (facing > 0) area += facing;
    }
    g.dispose();
  }
  return area;
}

/** The team mesh a variant wears that wraps its whole body (a cape shows from behind; the skeletons' cloak all round). */
function wearsTeamCape(v: Variant): boolean {
  if (!v.team) return false;
  return v.props.some((p) => v.team!.test(p)) || (v.file === "skeleton_minion" && v.team.test("Skeleton_Minion_Cloak"));
}

/** Every Studio look the champion can wear (the cast dresses it like any card). */
function championLooks(ed: Edition): Variant[] {
  const out: Variant[] = [];
  for (const headgear of ["none", "helmet", "hood", "crown", "horns", "turban"] as const) {
    for (const weapon of ["sword", "bow", "none"] as const) {
      const def: ChampionDef = { ...DEFAULT_CHAMPION, look: { ...DEFAULT_CHAMPION.look, headgear, weapon } };
      out.push(championVariant(def, ed)!);
    }
  }
  return out;
}

describe("cast side reads from the body", () => {
  // The finding this guards: enemies walk toward the camera, and a cape alone hides behind the body.
  it("every unit wears team cloth on its FRONT (a tabard, sash or capelet facing the camera)", () => {
    for (const [ed, roster] of EDITIONS) {
      const all: [string, Variant][] = [...Object.entries(roster), ...championLooks(ed).map((v, i): [string, Variant] => [`champion#${i}`, v])];
      for (const [id, v] of all) {
        if (v.file === "skeleton_minion" && wearsTeamCape(v)) continue; // the team cloak wraps its chest
        expect(teamArea(v, "front"), `${ed}:${id}`).toBeGreaterThan(0.12);
      }
    }
  });

  it("and from BEHIND (its team cape, or team cloth on its back)", () => {
    for (const [ed, roster] of EDITIONS) {
      for (const [id, v] of Object.entries(roster)) {
        if (wearsTeamCape(v)) continue;
        expect(teamArea(v, "back"), `${ed}:${id}`).toBeGreaterThan(0.12);
      }
    }
  });

  it("Golden Age: every troop wears one larger piece of team cloth in the top third of its body, front and back", () => {
    // TOP-THIRD RULE (S02): the battle camera sees mostly heads, and the waist
    // tabard read as a thin line on the pale courts. The piece (a turban band,
    // a helmet wrap, a plain headband, a head cover's band) must outsize the
    // waist tabard seen from the front.
    const waist = teamArea({ extras: tabard() } as unknown as Variant, "front");
    expect(waist).toBeGreaterThan(0.25);
    const troops: [string, Variant][] = [
      ...Object.entries(GOLDEN).filter(([id]) => id in CARDS),
      ...championLooks("golden").map((v, i): [string, Variant] => [`champion#${i}`, v]),
    ];
    expect(troops.length).toBeGreaterThanOrEqual(24 + 18);
    for (const [id, v] of troops) {
      expect(teamArea(v, "front", TOP_THIRD), `golden:${id} front`).toBeGreaterThan(waist);
      expect(teamArea(v, "back", TOP_THIRD), `golden:${id} back`).toBeGreaterThan(waist);
    }
  });

  it("Golden Age: no troop wears a thin cord ring round its head (it reads as today's head cloth and cord)", () => {
    for (const [id, v] of Object.entries(GOLDEN).filter(([k]) => k in CARDS)) {
      for (const x of v.extras ?? []) {
        if (x.bone !== "head") continue;
        const g = x.geo();
        g.computeBoundingBox();
        const size = g.boundingBox!.getSize(new THREE.Vector3());
        // A ring round the head at the brow or crown (wider than the head), thinner than a turban roll or a flat band.
        const ring = g.boundingBox!.min.y > 1.7 && Math.min(size.x, size.z) > 0.9 && size.y < 0.12;
        expect(ring, `golden:${id} head extra ${size.x.toFixed(2)} x ${size.y.toFixed(2)}`).toBe(false);
        g.dispose();
      }
    }
  });

  it("keeps the mounts' fixed colours out of the team families (the saddle cloth is the team's)", () => {
    for (const [ed, roster] of EDITIONS) {
      for (const [id, v] of Object.entries(roster)) {
        if (!v.mount) continue;
        expect(v.mount.cloth, `${ed}:${id}`).toBe("team");
        for (const hex of mountColors(v.mount)) expect(inTeamFamily(hex), `${ed}:${id} mount #${hex.toString(16)}`).toBe(false);
      }
    }
  });
});

describe("cast cloth and colour", () => {
  it.each([
    ["a panel", [-0.75, 0.75]],
    ["a full band", [-Math.PI, Math.PI]],
  ] as const)("drapes are closed shells with outward normals: %s (they shade like cloth and take ink)", (_, arc) => {
    const g = drape({ top: 1.1, bottom: 0.5, rx: [0.33, 0.42], rz: [0.34, 0.42], arc: [arc[0], arc[1]], thick: 0.05, belly: 0.03 });
    const pos = g.getAttribute("position");
    const idx = g.index!;
    // Signed volume of a closed, outward-wound mesh is positive.
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const c = new THREE.Vector3();
    let vol = 0;
    for (let i = 0; i < idx.count; i += 3) {
      a.fromBufferAttribute(pos, idx.getX(i));
      b.fromBufferAttribute(pos, idx.getX(i + 1));
      c.fromBufferAttribute(pos, idx.getX(i + 2));
      vol += a.dot(b.clone().cross(c)) / 6;
    }
    expect(vol).toBeGreaterThan(0);
    // Every edge is shared by exactly two triangles: no holes.
    const edges = new Map<string, number>();
    for (let i = 0; i < idx.count; i += 3) {
      for (let k = 0; k < 3; k++) {
        const p = idx.getX(i + k);
        const q = idx.getX(i + ((k + 1) % 3));
        const key = p < q ? `${p}-${q}` : `${q}-${p}`;
        edges.set(key, (edges.get(key) ?? 0) + 1);
      }
    }
    for (const n of edges.values()) expect(n).toBe(2);
    // The front of the panel faces forward.
    const nor = g.getAttribute("normal");
    let front = -1;
    for (let i = 0; i < pos.count; i++) if (pos.getZ(i) > (front < 0 ? -1 : pos.getZ(front))) front = i;
    expect(nor.getZ(front)).toBeGreaterThan(0.8);
  });

  it("no extra is a flat board (a box with two sides over 0.45 and the third under 0.15)", () => {
    const p0 = new THREE.Vector3();
    const p1 = new THREE.Vector3();
    const p2 = new THREE.Vector3();
    const p4 = new THREE.Vector3();
    const n = new THREE.Vector3();
    for (const [ed, roster] of EDITIONS) {
      for (const [id, v] of Object.entries(roster)) {
        (v.extras ?? []).forEach((x: Extra, i) => {
          const g = x.geo();
          const pos = g.getAttribute("position");
          if (pos.count === 24) {
            // A BoxGeometry, however it is turned: its first face's two edges, and the gap to the opposite face.
            p0.fromBufferAttribute(pos, 0);
            p1.fromBufferAttribute(pos, 1);
            p2.fromBufferAttribute(pos, 2);
            p4.fromBufferAttribute(pos, 4);
            n.subVectors(p1, p0).cross(p2.clone().sub(p0)).normalize();
            const dims = [p1.distanceTo(p0), p2.distanceTo(p0), Math.abs(p4.clone().sub(p0).dot(n))].sort((a, b) => a - b);
            expect(dims[1] > 0.45 && dims[0] < 0.15, `${ed}:${id} extra #${i} is a ${dims.map((d) => d.toFixed(2)).join(" x ")} board`).toBe(false);
          }
          g.dispose();
        });
      }
    }
  });

  it("caps our primitives' lightness below white (no cream hat or veil blooms)", () => {
    const hsl = { h: 0, s: 0, l: 0 };
    for (const hex of [0xffffff, 0xf5f0e6, 0xfff7ea, 0xf2ede4]) {
      extraColor(hex).getHSL(hsl, THREE.SRGBColorSpace);
      expect(hsl.l).toBeLessThanOrEqual(EXTRA_MAX_LIGHTNESS + 1e-4);
    }
    // A colour already below the cap is untouched.
    expect(extraColor(0x8a5a2e).getHex(THREE.SRGBColorSpace)).toBe(0x8a5a2e);
    expect(EXTRA_MAX_LIGHTNESS).toBeLessThanOrEqual(0.85);
  });
});

describe("cast lean camera", () => {
  it("follows the camera it is given: the guest's flipped view leans the crews the other way", () => {
    const home = new THREE.OrthographicCamera();
    home.position.set(0, 30, 26);
    home.lookAt(0, 0, 0);
    home.updateMatrixWorld();
    setLeanCamera(home);
    expect(VIEW_DIR.z).toBeLessThan(0);
    const guest = new THREE.OrthographicCamera();
    guest.position.set(0, 30, -26);
    guest.lookAt(0, 0, 0);
    guest.updateMatrixWorld();
    setLeanCamera(guest);
    expect(VIEW_DIR.z).toBeGreaterThan(0);
    setLeanCamera(home);
  });
});
