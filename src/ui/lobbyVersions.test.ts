/**
 * The kind lines a child reads when a friend game meets another version of
 * the game (S44), in both editions: whoever is on the newer game hears that
 * their friend needs to update (never that the friend's game is "old"), and
 * what to do next. The friend, on the older game, sees that game's own
 * "New version — reload".
 */
import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

/** The lobby's module in one edition (the edition is read from storage when it loads). */
async function lobbyIn(edition: "normal" | "arabic"): Promise<typeof import("./screens/lobby")> {
  const store = new Map<string, string>([["cr-clone-arena-theme", edition]]);
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  });
  vi.resetModules();
  return import("./screens/lobby");
}

describe("a friend game across two versions", () => {
  it("Classic: we typed the code of a friend on an older game", async () => {
    const lobby = await lobbyIn("normal");
    expect(lobby.failText("friend-update", "join")).toBe("Your friend's game is older. Ask them to tap Reload. Then ask them for a new code.");
  });

  it("Classic: we made the room and a friend on an older game typed the code", async () => {
    const lobby = await lobbyIn("normal");
    expect(lobby.waitLine({ t: "waiting", code: "LION123", after: "older" })).toBe(
      "Your friend's game is older. Ask them to tap Reload. Then they can type your code again.",
    );
  });

  it("the Golden Age: the same two lines in Arabic", async () => {
    const lobby = await lobbyIn("arabic");
    expect(lobby.failText("friend-update", "join")).toBe("لعبة صديقك أقدم. اطلب منه الضغط على «أعد التحميل». ثم اطلب منه رمزًا جديدًا.");
    expect(lobby.waitLine({ t: "waiting", code: "LION123", after: "older" })).toBe("لعبة صديقك أقدم. اطلب منه الضغط على «أعد التحميل». ثم يكتب رمزك مرة أخرى.");
  });

  it("the older side's own line is unchanged: New version, reload", async () => {
    expect((await lobbyIn("normal")).failText("update-required", "join")).toBe("New version — reload");
    expect((await lobbyIn("arabic")).failText("update-required", "create")).toBe("إصدار جديد — أعد التحميل");
  });
});
