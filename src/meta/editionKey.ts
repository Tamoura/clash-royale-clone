/**
 * Where the edition is stored (Classic or Golden Age). On its own, so the
 * error traps that main.ts loads first (app/problemLog.ts) can name it
 * without loading render3d/theme.ts, which reads the stored edition the
 * moment it loads: that read must come after a cut-off player switch is
 * finished (app/playersBoot.ts, S61).
 */
export const ARENA_THEME_KEY = "cr-clone-arena-theme";
