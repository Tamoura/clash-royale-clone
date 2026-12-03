/**
 * Where the Crown Pass meets the Tower wardrobe: the tower decoration a
 * pass tier pays is a wardrobe trim, so the pass, its claim note and the
 * month-end payout (Season over card) name it as the wardrobe does, and a
 * tier paid at the month change makes that trim the child's in the
 * wardrobe, the same as a tier claimed on the pass.
 */
import { describe, expect, it, vi } from "vitest";
import { memoryKV } from "../../meta/kv";
import { PASS_TIERS, passLeftovers, passRewards, towerFlairUnlocked, unlockTowerFlair } from "../../meta/pass";
import { lookDef, ownsLook, passTrim, resolveLooks, type LookFacts } from "../../meta/wardrobe";
import { DEFAULT_DECK } from "../../game/cards";

vi.mock("../../render3d/scene3d", () => ({ setTowerFlair: () => {}, setTowerLooks: () => {} }));
vi.mock("../cardFrame", () => ({ makeCardCanvas: () => null }));
vi.mock("../../render3d/cardportraits", () => ({ cardPortrait: () => null }));

const en = (e: string): string => e;
const ar = (_e: string, a: string): string => a;

describe("the Crown Pass names its tower decoration as the wardrobe does", () => {
  it("every flair tier on the pass is a wardrobe trim earned on the pass", () => {
    const flairs = new Set<number>();
    for (let t = 1; t <= PASS_TIERS; t++) for (const r of passRewards(t)) if (r.kind === "flair") flairs.add(r.tier);
    expect([...flairs].sort()).toEqual([1, 2]);
    for (const f of flairs) {
      const trim = passTrim(f);
      expect(trim.slot).toBe("trim");
      expect(trim.earn).toContainEqual({ from: "pass", flair: f });
    }
    expect(passTrim(1).id).toBe("gold");
    expect(passTrim(2).id).toBe("ruby");
  });

  it("the tier tile and the Season over chip say the trim's wardrobe name, in both editions", async () => {
    const { flairLabel } = await import("./pass");
    expect(flairLabel(1, en)).toBe("Gold trim");
    expect(flairLabel(2, en)).toBe("Gold and ruby trim");
    expect(flairLabel(1, ar)).toBe("زينة من ذهب");
    expect(flairLabel(2, ar)).toBe("زينة من ذهب وياقوت");
    // The wardrobe's own names are inside them.
    expect(flairLabel(1, en)).toContain(lookDef("trim", "gold")!.name[0]);
    expect(flairLabel(2, ar)).toContain(lookDef("trim", "ruby")!.name[1]);
  });

  it("a trim tier shows the trim as the wardrobe draws it, never a crown with I or II", async () => {
    const { installFakeDom } = await import("../fakeDom.testkit");
    installFakeDom();
    const { rewardArt } = await import("./pass");
    const { lookArt } = await import("./wardrobe");
    for (const tier of [1, 2] as const) {
      const art = rewardArt({ kind: "flair", tier }) as unknown as { innerHTML: string; textContent: string; className: string };
      expect(art.className).toContain("rw-tier__art--flair");
      expect(art.innerHTML).toBe(lookArt("trim", passTrim(tier).id));
      expect(art.innerHTML).not.toMatch(/<b>I{1,2}<\/b>|crown/);
      expect(art.textContent).toBe("");
    }
    // Gold and Gold-and-ruby are told apart by the ruby.
    expect(lookArt("trim", "ruby")).toContain("#d61f4a");
    expect(lookArt("trim", "gold")).not.toContain("#d61f4a");
    vi.unstubAllGlobals();
  });

  it("the old 'Gilded towers' and 'Jeweled towers' words are gone from the pass and the payout", async () => {
    const files = import.meta.glob<string>(["./pass.ts", "../../meta/rewardsWire.ts"], { query: "?raw", import: "default", eager: true });
    expect(Object.keys(files)).toHaveLength(2);
    for (const [f, src] of Object.entries(files)) {
      expect(src, f).not.toMatch(/Gilded towers|Jeweled towers|مذهّبة|مرصّعة/);
      expect(src, f).toContain("flairLabel(");
    }
  });
});

describe("a pass tier paid at the month change gives the wardrobe trim", () => {
  const facts = (kv: ReturnType<typeof memoryKV>, reached = 0): LookFacts => ({ reached, challengesWon: 0, passFlair: towerFlairUnlocked(kv) });

  it("tier 10 left unclaimed: the Gold trim is owned and worn after the payout", () => {
    const kv = memoryKV();
    expect(ownsLook(lookDef("trim", "gold")!, facts(kv))).toBe(false);
    const left = passLeftovers([{ key: "2026-11", tiers: [9, 10] }], DEFAULT_DECK, DEFAULT_DECK);
    expect(left.flair).toBe(1);
    // What the Season over card's Collect does with the flair (rewardsWire payLeft).
    unlockTowerFlair(left.flair, kv);
    expect(ownsLook(lookDef("trim", "gold")!, facts(kv))).toBe(true);
    expect(ownsLook(lookDef("trim", "ruby")!, facts(kv))).toBe(false);
    // Nothing chosen in the wardrobe yet: the towers wear it at once.
    expect(resolveLooks({}, facts(kv)).trim).toBe("gold");
  });

  it("tiers 10 and 30 left unclaimed: the Gold and ruby trim too; a later smaller payout never takes it back", () => {
    const kv = memoryKV();
    unlockTowerFlair(passLeftovers([{ key: "2026-10", tiers: [10, 20, 30] }], DEFAULT_DECK, DEFAULT_DECK).flair, kv);
    expect(ownsLook(lookDef("trim", "ruby")!, facts(kv))).toBe(true);
    unlockTowerFlair(passLeftovers([{ key: "2026-11", tiers: [10] }], DEFAULT_DECK, DEFAULT_DECK).flair, kv);
    expect(towerFlairUnlocked(kv)).toBe(2);
    expect(ownsLook(lookDef("trim", "ruby")!, facts(kv))).toBe(true);
  });
});
