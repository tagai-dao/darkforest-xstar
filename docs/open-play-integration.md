# Open-play 整合记录

2026-12-21 整合了地图背景、游戏信息和钱包操作、Agent 存档分支的未提交源代码。发生冲突时沿用 open-play 已有的赛季参数、浏览器入口、地图合并、时钟管理和权限实现。旧实现可通过合并提交的第二个父提交查看。main 的钱包历史也已纳入，游戏钱包继续使用当前 World 的参数。

## 本地工具边界

- 旧版定点出兵、补给脚本位于 packages/client/scripts 下的 target-assault、relay-supply 和 reinforce-90263.mjs。它们针对历史测试局的固定坐标和地址，不是当前赛季或主网入口。目录由 DF_LOCAL_SAVE_DIR 指定，使用测试密钥文件的脚本另需 DF_LOCAL_KEY_FILE。不要使用真实钱包。
- fast-mine/run.ts 和 merge-board.mjs 是针对旧地图参数的历史工具。新赛季使用已发布 Skill 的 explore.mjs 和 board-writer.mjs。不要混写两种地图。
- contracts/experiments/move-bls 保留本地基准实验。正式赛季的电路文档见 circuits/bls/README.md。历史测试参数不能用于生产。
- 录屏、临时产物、链快照、个人配置和独立仓库不属于 DF 源代码。

## 合并前仍需审核

旧版奖励面板的测试改为针对当前账户快照和领奖报价检查。两者分别测试固定区块的 Multicall3 目标、子调用和失败处理。

## TagAI 本地出生签名

DF 登录固定使用 `https://tagai.fun/bsc/account/login`。官方登录回调完成后，DF 校验账号和绑定地址并读取钱包类型。插件钱包自定义网络的 RPC 使用 `localhost` 地址。Privy 签名默认使用 TagAI 的 `/assets/df-transaction-review.html`。`VITE_TAGAI_SPAWN_SIGNER_URL` 可指定同源签名页。当前签名页接入的是本地测试局。

首次开局分别确认玩家注册和出生两笔交易。登录时核对 TagAI 账号、绑定地址和钱包类型。用户发起链上操作时，DF 使用已选择的插件钱包，首次遇到多个插件时弹出选择。选中插件后，由该插件确认链上交易。Privy 账号打开官方 TagAI 签名页，官方页面发布前本地环境会提示该入口尚未接通。Agent 的自动签名继续走已授权代理。已有出生记录时，从原存档继续游玩。

TagAI 本地局的手动游戏操作直接发起交易。Agent 通过「钱包与授权」配对后接收玩家指令，页面提供 Skill 链接和本机连接凭证。

## Nutbox 建池与绑定

新赛季使用 `DFXStarScoreStakingFactory` v3。工厂的 `stakeLifecycleVersion()` 必须返回 3，矿池本身仍使用 v2。旧工厂不校验 World 授权，不能用于新部署。不要直接沿用 `df.aipro.toml` 里的历史工厂地址。

1. 部署新版工厂并取得 Nutbox 委员会许可。将确认过的地址写入 `df.aipro.toml` 或设置 `DF_STAKE_FACTORY`，部署 World 和建池必须使用同一地址。
2. 部署新 World 时先写入空池地址、支付代币、工厂、社区及购银系统。该配置由 World 控制，表示允许指定社区通过指定工厂创建本局矿池。
3. 社区管理员使用 `AddAIPRODFXStarPool` 建池。工厂读取 World 的 DFXStarConfig，只有尚未绑定、工厂和社区一致、代币正确时才允许创建。未配置、未授权或重复请求不会占用名额。
4. World 管理员调用 `df__bindScorePool`。系统核对合约代码、World、社区、代币、工厂、工厂反向映射和社区激活状态，保留原来的购银销毁比例。绑定后再开局。

静态检查见 `NutboxDeploymentPolicy.test.ts`。合约回归覆盖见 `E2E_DFStar_Flow.t.sol` 和 `NftRewardLifecycle.t.sol`。本地验证不代表已升级任何现有链上合约。
