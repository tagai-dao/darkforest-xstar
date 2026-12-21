# Open-play 整合记录

2026-12-21 整合了地图背景、游戏信息和钱包操作、Agent 存档分支的未提交源代码。发生冲突时沿用 open-play 已有的赛季参数、浏览器入口、地图合并、时钟管理和权限实现。旧实现可通过合并提交的第二个父提交查看。main 的钱包历史也已纳入，游戏钱包继续使用当前 World 的参数。

## 本地工具边界

- 旧版定点出兵、补给脚本位于 packages/client/scripts 下的 target-assault、relay-supply 和 reinforce-90263.mjs。它们针对历史测试局的固定坐标和地址，不是当前赛季或主网入口。目录由 DF_LOCAL_SAVE_DIR 指定，使用测试密钥文件的脚本另需 DF_LOCAL_KEY_FILE。不要使用真实钱包。
- fast-mine/run.ts 和 merge-board.mjs 是针对旧地图参数的历史工具。新赛季使用已发布 Skill 的 explore.mjs 和 board-writer.mjs。不要混写两种地图。
- contracts/experiments/move-bls 保留本地基准实验。正式赛季的电路文档见 circuits/bls/README.md。历史测试参数不能用于生产。
- 录屏、临时产物、链快照、个人配置和独立仓库不属于 DF 源代码。

## 合并前仍需审核

旧版奖励面板的测试改为针对当前账户快照和领奖报价检查。两者分别测试固定区块的 Multicall3 目标、子调用和失败处理。

NutboxDeploymentPolicy.test.ts 是历史静态策略检查，包含对非零矿池无代码、World、社区、代币、工厂绑定以及工厂授权的要求。新赛季部署先配置空池再绑定，部分路径与测试的静态匹配方式不同。合并时保留这些检查，须逐项核对实际部署路径和行为测试。不得仅凭本次整合发布主网。
