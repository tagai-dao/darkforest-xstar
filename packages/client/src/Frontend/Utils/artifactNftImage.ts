/** 神器立绘 CDN。页面按链上类型和稀有度直接拼地址，不读 tokenURI。 */
export const ARTIFACT_NFT_IMAGE_BASE =
  "https://tiptag.oss-cn-shenzhen.aliyuncs.com/game/darkforest/artifact-nft";

/** index 为类型编号，rarity 为稀有度，对应文件 `类型-稀有度.png`。 */
export function artifactNftImage(index: number, rarity: number): string {
  return `${ARTIFACT_NFT_IMAGE_BASE}/${index}-${rarity}.png`;
}
