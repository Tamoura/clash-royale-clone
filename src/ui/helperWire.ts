/**
 * The Helper and Slower pace (S55) in the Grown-ups corner: its group goes
 * in after the corner's own (registerGrownUpRows), behind the grown-up
 * check like everything there. main.ts calls this once at boot.
 */
import { helperCornerGroup, type HelperUiDeps } from "./helperSetup";
import { registerGrownUpRows } from "./screens/grownUps";

/** Put the group into the Grown-ups corner. Returns the undo. */
export function installHelperCorner(deps: HelperUiDeps = {}): () => void {
  return registerGrownUpRows((host) => host.appendChild(helperCornerGroup(deps)));
}
