import { describe, expect, it } from "vitest";
import { packGlsl, packShaders } from "./shaderText";

describe("shaders lose their comments and spacing in the shipped game, nothing else", () => {
  it("packs text but keeps # lines whole and never runs two signs together", () => {
    const src = "\n  uniform float a; // how much\n  #define ADD(c, a) { x = c; }\n  #include <common>\n  /* two\n     lines */\n  void main() {\n    float b = a - -1.0 * (2.0 + 3.0);\n  }\n";
    expect(packGlsl(src)).toBe("\nuniform float a;\n#define ADD(c, a) { x = c; }\n#include <common>\nvoid main(){\nfloat b=a - -1.0*(2.0 + 3.0);\n}\n");
    // A piece glued after another shader's #endif still starts on its own line, and one that ends in a # line closes it.
    expect("#endif" + packGlsl("\n    vSeeP = x;")).toBe("#endif\nvSeeP=x;");
    expect(packGlsl("  a = b;\n  #endif\n") + "c = d;").toBe("a=b;\n#endif\nc = d;");
  });

  it("leaves expressions, inner templates and the code round a shader alone", () => {
    const code = 'const u = "https://x.y";\nconst S = /* glsl */ `\n  // ${gone}\n  vec3 c = ${glsl(0xff, "}")};\n  ${on ? `a  =  b;` : ""}\n`;\nconst t = `  // kept  `;';
    expect(packShaders(code)).toBe('const u = "https://x.y";\nconst S = /* glsl */ `\nvec3 c=${glsl(0xff, "}")};\n${on ? `a  =  b;` : ""}\n`;\nconst t = `  // kept  `;');
    expect(packShaders("no shader here")).toBe("no shader here");
  });

  it("every shader in the game keeps its words: only space and comments go", () => {
    const files = import.meta.glob("../render3d/**/*.ts", { query: "?raw", import: "default", eager: true }) as Record<string, string>;
    const words = (s: string): string => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "").replace(/\s+/g, "");
    let shaders = 0;
    for (const [name, code] of Object.entries(files)) {
      if (name.includes(".test.") || !code.includes("/* glsl */ `")) continue;
      shaders++;
      const packed = packShaders(code);
      expect(words(packed), name).toBe(words(code));
      expect(packed.length, name).toBeLessThan(code.length);
    }
    expect(shaders).toBeGreaterThan(8);
  });
});
