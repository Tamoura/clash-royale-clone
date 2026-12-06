import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { CARDS, type CardId } from "../game/cards";
import { CARD_COLOR } from "../render/cardcolors";
import { FIT_HALF_HEIGHT, FIT_HALF_WIDTH, SPELL_PICTURES, fitSpellCamera, spellSubject, type SpellSubject } from "./spellPortraits";
import { TEAM } from "./teamColors";
import { CVDS, deltaE2000, simulateCvd } from "./colorCheck.testkit";

const SPELLS = (Object.keys(CARDS) as CardId[]).filter((id) => CARDS[id].kind === "spell");
const EDITIONS = [false, true] as const;
const edition = (arabic: boolean): string => (arabic ? "Golden Age" : "Classic");

/** Every drawn mesh of a subject (ink hulls left out). */
function meshes(s: SpellSubject): THREE.Mesh[] {
  const out: THREE.Mesh[] = [];
  s.group.updateMatrixWorld(true);
  s.group.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh && m.name !== "outline") out.push(m);
  });
  return out;
}

const materials = (m: THREE.Mesh): THREE.Material[] => (Array.isArray(m.material) ? m.material : [m.material]);
const colours = (m: THREE.Mesh): number[] =>
  materials(m)
    .map((mat) => (mat as THREE.MeshBasicMaterial).color)
    .filter((c): c is THREE.Color => !!c)
    .map((c) => c.getHex());
const names = (s: SpellSubject): Set<string> => new Set(meshes(s).map((m) => m.name));

/** Purple to magenta, saturated enough to read as that colour (the old potion's colours; Rage's are our own now). */
function purplish(hex: number): boolean {
  const hsl = { h: 0, s: 0, l: 0 };
  new THREE.Color(hex).getHSL(hsl);
  const deg = hsl.h * 360;
  return deg >= 255 && deg <= 335 && hsl.s > 0.3 && hsl.l > 0.15 && hsl.l < 0.9;
}

const hexOf = (css: string): number => parseInt(css.slice(1), 16);

describe("spell pictures (S07)", () => {
  it("every spell card has a 3D picture, in both editions", () => {
    expect(SPELLS.length).toBeGreaterThanOrEqual(10);
    for (const id of SPELLS) {
      expect(SPELL_PICTURES as readonly string[], id).toContain(id);
      for (const arabic of EDITIONS) {
        const s = spellSubject(id, arabic);
        expect(s, `${id} ${edition(arabic)}`).not.toBeNull();
        expect(meshes(s!).length, `${id} ${edition(arabic)}`).toBeGreaterThan(3);
      }
    }
    expect(spellSubject("knight", false)).toBeNull();
  });

  it("each picture comes from its battle effect", () => {
    for (const arabic of EDITIONS) {
      const has = (id: CardId, ...want: string[]): void => {
        const n = names(spellSubject(id, arabic)!);
        for (const w of want) expect(n.has(w), `${id} ${edition(arabic)}: ${w}`).toBe(true);
      };
      has("fireball", "fireball-flame", "fireball-core", "fireball-ribbon");
      has("arrows", "arrow-shaft", "arrow-head", "arrow-feather");
      has("zap", "zap-bolt", "zap-halo", "zap-flash");
      has("freeze", "ice", "frost", "snow");
      has("tornado", "tornado-ring", "tornado-dust");
      has("mirror", "mirror-frame", "mirror-glass", "mirror-handle");
      has("skeleton-barrel", "barrel", "barrel-hoop");
      has("comet", "comet-body", "comet-vein");
      // Three feathered arrows.
      expect(meshes(spellSubject("arrows", arabic)!).filter((m) => m.name === "arrow-head").length).toBe(3);
    }
  });

  it("Classic Rage is our own war horn bursting with sparks: no bottle, no potion, no face, no purple", () => {
    const s = spellSubject("rage", false)!;
    const n = names(s);
    expect(n.has("horn")).toBe(true);
    expect(n.has("spark")).toBe(true);
    for (const m of meshes(s)) {
      expect(m.name).not.toMatch(/bottle|potion|flask|^face$|brow|^mouth$|^eye$/);
      for (const c of colours(m)) expect(purplish(c), `${m.name} #${c.toString(16)}`).toBe(false);
    }
  });

  it("the Golden Age Rage (حماسة) is a naqqara: two war drums and their sticks", () => {
    const s = spellSubject("rage", true)!;
    const all = meshes(s);
    expect(all.filter((m) => m.name === "drum-bowl").length).toBe(2);
    expect(all.filter((m) => m.name === "drum-head").length).toBe(2);
    expect(all.some((m) => m.name === "drum-stick")).toBe(true);
    expect(all.some((m) => m.name === "horn")).toBe(false);
    for (const m of all) for (const c of colours(m)) expect(purplish(c), `${m.name} #${c.toString(16)}`).toBe(false);
  });

  it("the Golden Age Heal (شفاء) is a physician's flask with herbs; Classic shows the battle's hearts (no plus: a plus is a cross)", () => {
    const golden = names(spellSubject("heal", true)!);
    for (const w of ["flask-glass", "flask-draught", "flask-cork", "herb-leaf"]) expect(golden.has(w), w).toBe(true);
    expect(golden.has("heal-heart")).toBe(false);
    expect(names(spellSubject("heal", false)!).has("heal-heart")).toBe(true);
    expect(names(spellSubject("heal", false)!).has("heal-plus")).toBe(false);
  });

  it("Rage's card colour is our own, not purple or magenta", () => {
    expect(purplish(hexOf(CARD_COLOR.rage))).toBe(false);
  });

  it("no picture carries writing, a rune circle, a star or a crescent", () => {
    for (const id of SPELL_PICTURES) {
      for (const arabic of EDITIONS) {
        for (const m of meshes(spellSubject(id, arabic)!)) {
          const where = `${id} ${edition(arabic)} ${m.name}`;
          expect(m.name, where).not.toMatch(/rune|sign|glyph|star|crescent|letter|text|word/);
          // No painted texture that could carry writing: only the shared procedural grain.
          for (const mat of materials(m)) {
            const map = (mat as THREE.MeshToonMaterial).map;
            if (map) expect(map instanceof THREE.DataTexture, where).toBe(true);
          }
          // A part ring is only ever a thin line (a smile, a lava vein), never a lune.
          const geo = m.geometry as THREE.TorusGeometry;
          if (geo.type === "TorusGeometry" && geo.parameters.arc < Math.PI * 2 - 1e-6) {
            expect(geo.parameters.tube / geo.parameters.radius, where).toBeLessThan(0.25);
          }
          expect(["RingGeometry", "TextGeometry"]).not.toContain(m.geometry.type);
        }
      }
    }
  });

  it("team pieces wear your side's colour in the chosen palette", () => {
    for (const [id, arabic] of [["rage", false], ["rage", true], ["skeleton-barrel", false], ["skeleton-barrel", true]] as const) {
      for (const palette of ["default", "cb"] as const) {
        const team = meshes(spellSubject(id, arabic, palette)!).filter((m) => m.name === "team");
        expect(team.length, `${id} ${edition(arabic)}`).toBeGreaterThan(0);
        const want = { h: 0, s: 0, l: 0 };
        new THREE.Color(TEAM[palette].player.main).getHSL(want);
        for (const m of team) {
          const got = { h: 0, s: 0, l: 0 };
          (m.material as THREE.MeshToonMaterial).color.getHSL(got);
          expect(Math.abs(got.h - want.h) * 360, `${id} ${palette}`).toBeLessThan(2);
        }
      }
    }
  });

  it("each picture fills its card and stays inside the hand's and the Next card's crop", () => {
    for (const id of SPELL_PICTURES) {
      for (const arabic of EDITIONS) {
        const s = spellSubject(id, arabic)!;
        if (s.frame !== "fit") continue; // the Comet keeps the troop framing it always had
        const scene = new THREE.Scene();
        scene.add(s.group);
        const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 30);
        fitSpellCamera(camera, s.group, s.tilt);
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        const p = new THREE.Vector3();
        for (const m of meshes(s)) {
          const pos = m.geometry.getAttribute("position");
          for (let i = 0; i < pos.count; i++) {
            p.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld).project(camera);
            minX = Math.min(minX, p.x);
            maxX = Math.max(maxX, p.x);
            minY = Math.min(minY, p.y);
            maxY = Math.max(maxY, p.y);
          }
        }
        const where = `${id} ${edition(arabic)}`;
        // The hand and the Next card show the middle ~72% of the square's
        // width, and a little less inside their gold border.
        expect(FIT_HALF_WIDTH).toBeLessThanOrEqual(0.68);
        expect(minX, where).toBeGreaterThan(-FIT_HALF_WIDTH - 0.02);
        expect(maxX, where).toBeLessThan(FIT_HALF_WIDTH + 0.02);
        expect(minY, where).toBeGreaterThan(-FIT_HALF_HEIGHT - 0.02);
        expect(maxY, where).toBeLessThan(FIT_HALF_HEIGHT + 0.02);
        // Centred, and as big as the crop allows in one direction at least.
        expect(Math.abs(minX + maxX), where).toBeLessThan(0.04);
        expect(Math.abs(minY + maxY), where).toBeLessThan(0.04);
        expect(Math.max((maxX - minX) / 2 / FIT_HALF_WIDTH, (maxY - minY) / 2 / FIT_HALF_HEIGHT), where).toBeGreaterThan(0.95);
      }
    }
  });

  it("every picture stands out from its card's backdrop, for colour-blind eyes too", () => {
    for (const id of SPELL_PICTURES) {
      for (const arabic of EDITIONS) {
        const s = spellSubject(id, arabic)!;
        const back = hexOf(CARD_COLOR[id]);
        // The picture's big parts (the ones that make its shape at 34 px).
        const big = meshes(s).filter((m) => {
          m.geometry.computeBoundingSphere();
          const k = Math.max(m.scale.x, m.scale.y, m.scale.z);
          return (m.geometry.boundingSphere?.radius ?? 0) * k >= 0.15;
        });
        const where = `${id} ${edition(arabic)}`;
        expect(big.length, where).toBeGreaterThan(0);
        for (const vision of ["normal", ...CVDS] as const) {
          const see = (hex: number): number => (vision === "normal" ? hex : simulateCvd(hex, vision));
          const best = Math.max(...big.flatMap(colours).map((c) => deltaE2000(see(c), see(back))));
          expect(best, `${where} (${vision})`).toBeGreaterThan(25);
        }
      }
    }
  });
});
