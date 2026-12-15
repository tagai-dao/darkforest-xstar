import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe("English locale", () => {
  it("translates game copy and interpolates a saved English preference", async () => {
    vi.stubGlobal("window", { localStorage: { getItem: () => "en" } });
    const { language, t } = await import("./locale");
    expect(language).toBe("en");
    expect(t("载入游戏进度")).toBe("Load Game Progress");
    expect(t("已复制坐标 {0}", "(4, -5)")).toBe("Copied coordinates (4, -5)");
    const { searchDocs } = await import("../Pages/docs/searchDocs");
    expect(searchDocs("Spacetime Rip").length).toBeGreaterThan(0);
  });
});
