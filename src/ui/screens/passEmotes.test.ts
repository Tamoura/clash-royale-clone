/**
 * The Crown Pass emotes (S08): a pass tier shows the drawn picture of the
 * emote it unlocks (never the tablet's emoji), the six keep their ids so an
 * emote won stays won, and the in-battle tray lists them by name.
 */
import { describe, expect, it, vi } from "vitest";
import { memoryKV } from "../../meta/kv";
import { EMOTES_UNLOCKED_KEY, PASS_EMOTES, emotesUnlocked, nextPassEmote, unlockNextEmote, unlockedPassEmotes } from "../../meta/pass";

vi.mock("../../render3d/scene3d", () => ({ setTowerFlair: () => {}, setTowerLooks: () => {} }));
vi.mock("../cardFrame", () => ({ makeCardCanvas: () => null }));
vi.mock("../../render3d/cardportraits", () => ({ cardPortrait: () => null }));

describe("Crown Pass emotes", () => {
  it("an emote tier shows the picture it unlocks, drawn, with no emoji", async () => {
    // The screen first (its module wiring wants no page), then a page to draw on.
    const { rewardArt } = await import("./pass");
    const { installFakeDom } = await import("../fakeDom.testkit");
    installFakeDom();
    const art = rewardArt({ kind: "emote" }) as unknown as { innerHTML: string; className: string };
    expect(art.className).toContain("rw-tier__art--emote");
    expect(art.innerHTML).toMatch(/^<span class="rw-tier__emote"><svg class="emote-art" viewBox="0 0 48 48"/);
    expect(art.innerHTML).not.toMatch(/\p{Extended_Pictographic}/u);
  });

  it("emotes won before keep their place: the stored ids still count, in unlock order", () => {
    const kv = memoryKV();
    // A save from before: fire and muscle were won under these ids.
    kv.setItem(EMOTES_UNLOCKED_KEY, JSON.stringify(["crown", "clap", "fire", "muscle"]));
    expect(emotesUnlocked(kv)).toEqual(["crown", "clap", "fire", "muscle"]);
    expect(unlockedPassEmotes(kv).map((e) => e.art)).toEqual(["crown", "clap", "kite", "rosette"]);
    expect(nextPassEmote(kv)!.id).toBe("star");
    expect(unlockNextEmote(kv)!.art).toBe("sun");
    expect(unlockNextEmote(kv)!.art).toBe("handshake");
    expect(unlockNextEmote(kv)).toBeNull();
    expect(unlockedPassEmotes(kv)).toHaveLength(PASS_EMOTES.length);
  });

  it("no pass emote is unkind: no muscle or fire picture any more, no face", () => {
    const arts = PASS_EMOTES.map((e) => e.art as string);
    expect(arts).not.toContain("muscle");
    expect(arts).not.toContain("fire");
    for (const e of PASS_EMOTES) expect(`${e.name[0]} ${e.art}`).not.toMatch(/fire|muscle|strong|face/i);
  });
});
