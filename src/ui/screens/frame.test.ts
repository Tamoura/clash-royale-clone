import { afterEach, describe, expect, it, vi } from "vitest";
import { installFakeDom } from "../fakeDom.testkit";

describe("openSheet", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("its delayed focus step does nothing once the page is gone", async () => {
    vi.resetModules();
    vi.useFakeTimers();
    const doc = installFakeDom();
    vi.stubGlobal("addEventListener", () => {});
    vi.stubGlobal("removeEventListener", () => {});
    const { openSheet } = await import("./frame");
    openSheet({ title: "Sheet", content: doc.createElement("div") as unknown as HTMLElement });
    // A test's stand-in page is torn down before the 60 ms focus step runs.
    vi.unstubAllGlobals();
    expect(() => vi.advanceTimersByTime(100)).not.toThrow();
  });
});
