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
    expect(t("代理钱包")).toBe("Delegate wallet");
    expect(t("提现金额（{0}）", "ETH")).toBe("Withdrawal amount (ETH)");
    expect(t("复制本机连接凭证")).toBe("Copy local credential");
    expect(t("授权 Agent 自动签名")).toBe(
      "Authorize Agent to sign automatically",
    );
    expect(t("领取")).toBe("Claim");
    expect(t("正在等待钱包签名…")).toBe("Waiting for wallet signature…");
    const { searchDocs } = await import("../Pages/docs/searchDocs");
    expect(searchDocs("Spacetime Rip").length).toBeGreaterThan(0);
  });
});
