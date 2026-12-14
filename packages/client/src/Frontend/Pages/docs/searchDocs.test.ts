import { describe, expect, it } from "vitest";

import { searchDocs } from "./searchDocs";

describe("documentation search", () => {
  it("ignores empty input and unmatched queries", () => {
    expect(searchDocs("   ")).toEqual([]);
    expect(searchDocs("不存在的搜索词")).toEqual([]);
  });

  it("ranks exact headings before partial headings and body text", () => {
    expect(searchDocs("能量")[0].path).toBe("/docs/produce#energy");
    expect(searchDocs("星球")[0].path).toBe("/docs/planets");
    expect(searchDocs("  bINANCE  ")[0].path).toBe(
      "/docs/overview#wallet-login",
    );
  });

  it("indexes table details and keeps one link per section", () => {
    expect(searchDocs("asteroid field")[0]).toMatchObject({
      path: "/docs/planets#types",
      snippet: expect.stringContaining("Asteroid Field"),
    });
    const paths = searchDocs("银").map(({ path }) => path);
    expect(paths).toContain("/docs/resources#buy");
    expect(new Set(paths).size).toBe(paths.length);
  });
});
