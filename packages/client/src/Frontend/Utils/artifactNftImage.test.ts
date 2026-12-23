import { describe, expect, it } from "vitest";

import { ARTIFACT_NFT_IMAGE_BASE, artifactNftImage } from "./artifactNftImage";

describe("artifactNftImage", () => {
  it("按类型和稀有度拼出 CDN 立绘地址", () => {
    expect(artifactNftImage(6, 5)).toBe(`${ARTIFACT_NFT_IMAGE_BASE}/6-5.png`);
    expect(ARTIFACT_NFT_IMAGE_BASE).toBe(
      "https://tiptag.oss-cn-shenzhen.aliyuncs.com/game/darkforest/artifact-nft",
    );
  });
});
