/**
 * The Helper and Slower pace (S55) in the Grown-ups corner: its group goes
 * in after the corner's own (registerGrownUpRows), behind the grown-up
 * check like everything there. Turning it on asks the door-that-matters
 * check too (two sums, no hold): the corner closes for it and opens again
 * after. main.ts calls this once at boot.
 */
import { helperCornerGroup, type HelperUiDeps } from "./helperSetup";
import { registerGrownUpRows } from "./grownUpRows";

/** Put the group into the Grown-ups corner. Returns the undo. */
export function installHelperCorner(deps: HelperUiDeps = {}): () => void {
  return registerGrownUpRows((host, closeCorner, reopenCorner) =>
    host.appendChild(helperCornerGroup({ closeCorner, reopenCorner, ...deps })),
  );
}
