/**
 * Lighter shaders in the shipped game (vite.config.ts, build only): GLSL is
 * text inside the script, so a minifier leaves its comments, indentation and
 * spacing alone. This takes them out of every template marked with the
 * comment "glsl", and touches nothing else. Dev, tests and the source keep
 * the readable text.
 */
const MARK = "/* glsl */ `";

/** The index just past the `${...}` expression that starts at `at` (strings and inner templates skipped). */
function pastExpression(code: string, at: number): number {
  let depth = 0;
  for (let i = at + 1; i < code.length; i++) {
    const c = code[i];
    if (c === "{") depth++;
    else if (c === "}" && --depth === 0) return i + 1;
    else if (c === '"' || c === "'" || c === "`") {
      const end = c === "`" ? pastTemplate(code, i + 1) : pastString(code, i);
      i = end - 1;
    }
  }
  throw new Error("shaderText: an expression in a shader never closes");
}

function pastString(code: string, at: number): number {
  for (let i = at + 1; i < code.length; i++) {
    if (code[i] === "\\") i++;
    else if (code[i] === code[at]) return i + 1;
  }
  throw new Error("shaderText: a string in a shader never closes");
}

/** The index just past the closing backtick of the template whose text starts at `at`. */
function pastTemplate(code: string, at: number): number {
  for (let i = at; i < code.length; i++) {
    if (code[i] === "\\") i++;
    else if (code[i] === "`") return i + 1;
    else if (code[i] === "$" && code[i + 1] === "{") i = pastExpression(code, i) - 1;
  }
  throw new Error("shaderText: a shader never closes");
}

/**
 * One shader's text without comments, indentation or needless spaces. Lines
 * that start with # (includes, defines, ifs) keep their own line and their
 * spacing; a space beside + or - stays (two signs must not run together);
 * and a piece that starts or ends on a line of its own still does, since
 * pieces are glued onto other shaders (a statement must never land on the
 * end of someone else's #endif).
 */
export function packGlsl(text: string): string {
  const lines = text
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .split("\n")
    .map((l) => l.replace(/\/\/.*$/, "").trim())
    .map((l) => (l[0] === "#" ? l : l.replace(/ *([=*/,(){}<>;?:|&]) */g, "$1")));
  return lines.filter((l, i) => l || i === 0 || i === lines.length - 1).join("\n");
}

/** `code` with every marked shader packed; its `${...}` expressions are left as they are. */
export function packShaders(code: string): string {
  let out = "";
  let from = 0;
  for (let at = code.indexOf(MARK); at >= 0; at = code.indexOf(MARK, from)) {
    const start = at + MARK.length;
    const end = pastTemplate(code, start) - 1;
    // Expressions stand aside as private-use characters while the text round them is packed.
    const kept: string[] = [];
    let text = "";
    for (let i = start; i < end; i++) {
      if (code[i] === "$" && code[i + 1] === "{") {
        const past = pastExpression(code, i);
        text += String.fromCharCode(0xe000 + kept.length);
        kept.push(code.slice(i, past));
        i = past - 1;
      } else text += code[i];
    }
    out += code.slice(from, start) + packGlsl(text).replace(/[\ue000-\uf8ff]/g, (c) => kept[c.charCodeAt(0) - 0xe000]);
    from = end;
  }
  return out + code.slice(from);
}
