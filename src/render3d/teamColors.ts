import * as THREE from "three";
import type { Side } from "../game/arena";
import { getPrefs, type TeamPalette } from "../ui/prefs";

/**
 * Team identity colours for unit bodies, team discs and side-tinted HUD
 * bits. Rigs are built in neutral palettes and tag 1-3 large readable
 * parts (tabard, cape, plume, sash, shield face, hat band...) with
 * teamPart(); applyTeam() then paints those parts for one side. The
 * player's teamPalette pref swaps red for orange (blue/orange stays
 * distinct under the common colour-vision deficiencies).
 *
 * Contract (wave 3 relies on it): team parts are separate meshes named
 * "team" with userData.team = shade, never merged into batched geometry. A
 * baked rig (rigBake.ts) merges a node's team parts into one "team" mesh:
 * userData.team is then "both" when it holds both shades, whose dark parts
 * read the material's userData.teamDark colour.
 */

export type TeamShade = "main" | "dark";

export const TEAM: Readonly<Record<TeamPalette, Record<Side, Record<TeamShade, number>>>> = {
  default: {
    player: { main: 0x3b82f6, dark: 0x2463d6 },
    enemy: { main: 0xe53935, dark: 0xb71c1c },
  },
  cb: {
    player: { main: 0x2f80ff, dark: 0x1f5fcc },
    enemy: { main: 0xff8a00, dark: 0xcc6a00 },
  },
};

/** An sRGB hex from hue (degrees), saturation and lightness. */
function hsl(h: number, s: number, l: number): number {
  return new THREE.Color().setHSL(h / 360, s, l, THREE.SRGBColorSpace).getHex(THREE.SRGBColorSpace);
}

/**
 * Your team's blue, tuned per arena look where the floor is blue or violet
 * and the standard blue would sit blue on blue (S01): a deeper blue on the
 * pale blue-grey floors (snow, ice, the neon court, the Atlas snows), a
 * lighter, slightly more cyan blue on the violet ones (Starlight Glade, the
 * moonlit medina), chosen so it also reads better there for colour-blind
 * eyes. Both stay within 8 degrees of the standard blue's hue,
 * inside the blue team's hue family (rigBake's signature-colour rule), and
 * apply in both palettes (the colour-blind pair is blue against orange).
 * The enemy's red or orange never changes. teamColors.test.ts checks each
 * against its floor and the colour-blind simulations.
 */
const DEEP_BLUE: Readonly<Record<TeamShade, number>> = { main: hsl(222, 0.95, 0.47), dark: hsl(222, 0.95, 0.36) };
const CYAN_BLUE: Readonly<Record<TeamShade, number>> = { main: hsl(210, 1, 0.7), dark: hsl(210, 0.85, 0.52) };
export const LOOK_TEAM_BLUE: Readonly<Record<string, Readonly<Record<TeamShade, number>>>> = {
  snow: DEEP_BLUE,
  ice: DEEP_BLUE,
  neon: DEEP_BLUE,
  atlas: DEEP_BLUE,
  mystic: CYAN_BLUE,
  medina: CYAN_BLUE,
};

/** The arena look in play (scene3d.setArenaLook sets it), which may tune your team's blue. */
let teamLook: string | null = null;

/** Set the arena look whose team blue applies (null: the standard blue). */
export function setTeamLook(lookId: string | null): void {
  teamLook = lookId;
}

/** The arena look the team colours follow (null: none set). */
export function teamLookId(): string | null {
  return teamLook;
}

/** Mesh name every team-tinted part carries. */
export const TEAM_MESH = "team";

/** The active palette: the player's pref, 'default' when unreadable. */
export function teamPalette(): TeamPalette {
  try {
    return getPrefs().teamPalette;
  } catch {
    return "default";
  }
}

/**
 * Hex colour for a side and shade in the given (default: active) palette,
 * on the given (default: active) arena look: your side's blue may be tuned
 * for the look (LOOK_TEAM_BLUE).
 */
export function teamColor(
  side: Side,
  shade: TeamShade = "main",
  palette: TeamPalette = teamPalette(),
  look: string | null = teamLook,
): number {
  const tuned = side === "player" && look !== null ? LOOK_TEAM_BLUE[look] : undefined;
  return tuned ? tuned[shade] : TEAM[palette][side][shade];
}

/** CSS "#rrggbb" form of teamColor, for canvas drawing. */
export function teamCss(side: Side, shade: TeamShade = "main", palette?: TeamPalette): string {
  return "#" + teamColor(side, shade, palette).toString(16).padStart(6, "0");
}

/**
 * Tag a rig mesh as a team part. Its build colour is only a placeholder:
 * applyTeam() repaints it. Any descriptive name it had is kept in
 * userData.part so signature-prop lookups still find it.
 */
export function teamPart<T extends THREE.Mesh>(mesh: T, shade: TeamShade = "main"): T {
  if (mesh.name && mesh.name !== TEAM_MESH) mesh.userData.part = mesh.name;
  mesh.name = TEAM_MESH;
  mesh.userData.team = shade;
  return mesh;
}

/** True for a mesh tagged by teamPart(). */
export function isTeamPart(o: THREE.Object3D): boolean {
  return (o as THREE.Mesh).isMesh === true && o.name === TEAM_MESH;
}

/**
 * Paint every team part under `root` for `side`. Materials are per mesh
 * (toon() never shares), so tinting one unit never bleeds into another.
 * Safe to call again (palette change, ghost clones).
 */
export function applyTeam(root: THREE.Object3D, side: Side, palette: TeamPalette = teamPalette()): void {
  root.traverse((o) => {
    if (!isTeamPart(o)) return;
    const mesh = o as THREE.Mesh;
    const shade: TeamShade = mesh.userData.team === "dark" ? "dark" : "main";
    const hex = teamColor(side, shade, palette);
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of mats) {
      const c = (m as THREE.Material & { color?: THREE.Color }).color;
      if (c) c.setHex(hex);
      const dark = m.userData.teamDark as THREE.Color | undefined;
      if (dark) dark.setHex(teamColor(side, "dark", palette));
    }
  });
}
