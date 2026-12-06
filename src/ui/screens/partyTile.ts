/**
 * Party modes (S35) on the Trail tab: which modes are open now and whether
 * the tile wears NEW. The Party modes screen (./partyModes.ts) loads on first
 * use (src/app/pieces.ts).
 */
import type { AppCtx } from "../../app/ctx";
import { PARTY_IDS, partyFeature, type PartyId } from "../../match/party";
import type { Feature } from "../../meta/unlocks";
import { isFeatureNew, isUnlocked } from "./frame";

/** The party modes open now, in list order. */
export function openPartyIds(ctx: AppCtx): PartyId[] {
  return PARTY_IDS.filter((id) => {
    const f = partyFeature(id);
    return !f || isUnlocked(ctx, f);
  });
}

/** The party modes' unlocks that are open now (their NEW badges). */
export function openPartyFeatures(ctx: AppCtx): Feature[] {
  return openPartyIds(ctx)
    .map(partyFeature)
    .filter((f): f is Feature => f !== null);
}

/** A party mode opened since it was last looked at: the tile wears NEW. */
export function partyIsNew(ctx: AppCtx): boolean {
  return openPartyFeatures(ctx).some((f) => isFeatureNew(ctx, f));
}
