import { describe, expect, it } from "vitest";
// Vitest blanks every stylesheet import (even ?raw), so the file is read from
// disk. The project ships no Node typings (browser code only), hence the directive.
// @ts-expect-error -- "node:fs" has no type declarations here; Vitest runs in Node.
import { readFileSync } from "node:fs";
import { gateCtaLabel, gateLead, joinCodeIn } from "./editionGate";
import { isArabicLanguage, trFirstVisit } from "../i18n";

describe("joinCodeIn: the invite code a first visit carries", () => {
  it("reads and cleans ?join=", () => {
    expect(joinCodeIn("?join=carp86")).toBe("CARP86");
    expect(joinCodeIn("?quality=low&join=WASP94&relay=x")).toBe("WASP94");
    // A link typed on an Arabic keyboard: the digits read as 0-9.
    expect(joinCodeIn(`?join=${encodeURIComponent("LION٤٩٨")}`)).toBe("LION498");
  });
  it("is null with no code or a malformed one", () => {
    expect(joinCodeIn("")).toBeNull();
    expect(joinCodeIn("?quality=low")).toBeNull();
    expect(joinCodeIn("?join=")).toBeNull();
    expect(joinCodeIn("?join=%3Cscript%3E")).toBeNull();
  });
});

describe("the first screen puts Arabic first for an Arabic reader", () => {
  it("knows an Arabic tablet by its language tag", () => {
    for (const lang of ["ar", "ar-SA", "ar-AE", "AR-kw", "ar-EG"]) expect(isArabicLanguage(lang), lang).toBe(true);
    for (const lang of ["", "en", "en-GB", "fr-FR", "arn", "are", "fa-IR"]) expect(isArabicLanguage(lang), lang).toBe(false);
  });

  it("leads with Arabic on an Arabic tablet, whichever card is picked", () => {
    expect(gateLead("ar-SA", "islamic")).toBe("ar");
    expect(gateLead("ar-SA", "clash")).toBe("ar");
  });

  it("leads with Arabic while the Golden Age card is picked, and English otherwise", () => {
    expect(gateLead("en-GB", "islamic")).toBe("ar");
    expect(gateLead("en-GB", "clash")).toBe("en");
    expect(gateLead("", "clash")).toBe("en");
  });

  it("the Continue button says the leading language first", () => {
    expect(gateCtaLabel("ar")).toBe("متابعة · Continue");
    expect(gateCtaLabel("en")).toBe("Continue · متابعة");
  });

  it("the ready-offline note follows the tablet's language until an edition is picked, then the edition's", () => {
    const en = "Ready to play offline!";
    const ar = "اللعبة جاهزة للعب بلا إنترنت!";
    // No edition yet: the tablet decides.
    expect(trFirstVisit(en, ar, false, false, "ar-SA")).toBe(ar);
    expect(trFirstVisit(en, ar, false, false, "en-US")).toBe(en);
    // Picked: the edition decides, whatever the tablet says.
    expect(trFirstVisit(en, ar, true, true, "en-US")).toBe(ar);
    expect(trFirstVisit(en, ar, true, false, "ar-SA")).toBe(en);
  });
});

describe("the first screen's stylesheet", () => {
  const css = (readFileSync(new URL("../styles/home.css", import.meta.url), "utf8") as string).replace(/\/\*[\s\S]*?\*\//g, "");
  /** The declarations of the rule whose selector list holds exactly `selector`. */
  function rule(selector: string): Record<string, string> {
    const re = /([^{}]+)\{([^{}]*)\}/g;
    for (let m = re.exec(css); m; m = re.exec(css)) {
      if (!m[1].split(",").map((s) => s.trim().replace(/\s+/g, " ")).includes(selector)) continue;
      const out: Record<string, string> = {};
      for (const d of m[2].split(";")) {
        const i = d.indexOf(":");
        if (i > 0) out[d.slice(0, i).trim()] = d.slice(i + 1).trim();
      }
      return out;
    }
    return {};
  }
  const px: Record<string, number> = { "var(--fs-xs)": 12, "var(--fs-sm)": 14, "var(--fs-md)": 16, "var(--fs-lg)": 20, "var(--fs-xl)": 26 };
  const size = (selector: string): number => px[rule(selector)["font-size"]] ?? Number.NaN;
  const lead = '.v2-gate[data-lead="ar"]';

  it("edition descriptions are at least 16 px in both languages", () => {
    expect(size(".v2-edition-tag")).toBeGreaterThanOrEqual(16);
  });

  it("when Arabic leads, each Arabic line comes first and at least as large as its English twin", () => {
    expect(rule(`${lead} .v2-gate-title .v2-ar`).order).toBe("-1");
    expect(size(`${lead} .v2-gate-title .v2-ar`)).toBeGreaterThanOrEqual(size(`${lead} .v2-gate-title`));
    expect(rule(`${lead} .v2-gate-sub .v2-ar`).order).toBe("-1");
    expect(size(`${lead} .v2-gate-sub .v2-ar`)).toBeGreaterThanOrEqual(size(".v2-gate-sub"));
    // Edition names: the Arabic name above the English one, and larger.
    expect(Number(rule(`${lead} .v2-edition-title.v2-ar`).order)).toBeLessThan(Number(rule(`${lead} .v2-edition-title`).order));
    expect(size(`${lead} .v2-edition-title.v2-ar`)).toBeGreaterThanOrEqual(size(`${lead} .v2-edition-title`));
    // Descriptions: the Arabic line above the English one.
    expect(Number(rule(`${lead} .v2-edition-tag.v2-ar`).order)).toBeLessThan(Number(rule(`${lead} .v2-edition-tag[lang="en"]`).order));
  });

  it("when English leads, the order is English then Arabic, as before", () => {
    expect(Number(rule(".v2-edition-title.v2-ar").order)).toBeGreaterThan(0);
    expect(Number(rule('.v2-edition-tag[lang="en"]').order)).toBeLessThan(Number(rule(".v2-edition-tag.v2-ar").order));
  });
});
