# 赛季神器和 AIPRO 市场

每个正式 World 创建自己的 ArtifactNFT 和 ArtifactMarket。集合绑定一次，不能再注册其他 World。新赛季发布时检查 World 的 ArtifactNFT 表、集合的 seasonWorld、portalOf、market，以及市场的 collection 和 paymentToken。正式 AIPRO 地址为 `0xfa81c13f979f0dff4a40b68c4aba147fa0723333`。检查时使用已验证的 Multicall3，在同一固定区块按依赖分阶段读取，必需值缺失时停止发布。

## 配图

神器立绘放在 `https://tiptag.oss-cn-shenzhen.aliyuncs.com/game/darkforest/artifact-nft/`。目录下有 20 张 PNG，文件名为 `类型编号-稀有度.png`。类型编号 1、4、5、6 分别对应粉红炸弹、布隆过滤器、虫洞、加农炮。稀有度从 1 到 5。发布前核对每张图与 `packages/client/public/artifact-art` 字节一致。市场、图鉴和首页市场卡片按链上类型和稀有度直接显示对应 CDN 图片。`ArtifactNFT.tokenURI` 暂不改动。

## 存取和结算

局内只允许在自己的已登记时空裂隙存取。等级须高于稀有度，取出须待用，存入须有空位。每次取出后按神器稀有度等待回存。链上时间戳不随 tickRate 加速。转赠、挂单、撤单或成交不改变可回存时间。赛后停止存入，按终局星球归属和在途舰队发起人领取，领取后仅可收藏和交易。

| 神器稀有度 | 回存冷却 |
|---|---:|
| 普通 | 5 分钟 |
| 稀有 | 15 分钟 |
| 史诗 | 30 分钟 |
| 传说 | 60 分钟 |
| 神话 | 120 分钟 |

## 固定价格托管

主钱包逐件授权给市场并调用 list。不得直接转给市场或 World。卖家可随时 cancel 未成交挂单。买家使用 buy 提交 tokenId、原价和挂单 nonce，重新上架会使旧订单失效。金额以 AIPRO 最小单位表示，必须为正且被 100 整除，最多 16 位小数。成交时默认 95% 给卖家，5% 转到 0x000000000000000000000000000000000000dEaD，与购银销毁口径相同，ERC-20 totalSupply 不会因此减少。首页只加本局两个合约的累计销毁，市场成交不计入矿池奖励。撤单不依赖外部奖励池或本局是否结束。

首页「神器市场」打开独立的 /market 页面。游戏信息 → 神器中的购买和出售分别在新标签页打开 /market 和 /market/sell。撤单在购买页自己的挂单上操作。神器存取仍在游戏中进行。主钱包按 Skill 的 artifact-plan.mjs 和 artifact-market.mjs 复核并签名。旧 StarLink World 不支持新市场。正式发布时必须用新 World 重新生成 Skill，保持其固定网络及 World 校验。

### Agent 交易单

出售时先输入 AIPRO 单价，购买和撤单时选择对应挂单。点击「复制交易」把两行内容发给 Agent。首行为 `DARKFOREST_ARTIFACT_MARKET`，第二行为 JSON。复制不会发送交易。Agent 独立核对主钱包、链、World、市场、NFT、代币、卖家、价格和挂单编号，模拟后交由主钱包签名。若需授权，确认授权交易后必须重新核对原订单。撤单不会扣除 AIPRO。试玩链使用独立本地配置，不能把试玩单发到主网。

## 调整市场销毁比例

本局 df 命名空间的当前 Owner 调用神器市场的 `setBurnBps(uint16)`。单位为基点，范围 0 到 10000，500 表示 5%，725 表示 7.25%。10000 会销毁全部付款，卖家实收为零。该设置独立于购银比例。无论挂单时间，buy 执行时读取最新比例。销毁金额为售价最小单位乘比例除以 10000 向下取整，余数归卖家。撤单不扣 AIPRO。

修改前核对本局 World、ArtifactNFT.market()、市场 owner()、collection()、paymentToken()、burnBps()，按依赖分组使用同一固定区块的 Multicall3。修改后核对 BurnBpsUpdated 事件和新费率。市场合约没有任意提取 NFT 或代币的管理权限。
