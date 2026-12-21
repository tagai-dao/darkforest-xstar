# Dark Forest Punk 合约安全控制与上线验收

2026-12-16 · feat/open-play · 基线 97ac28d，包含本地未提交的开放游玩和 BLS 合并改动

> 本文保留修改前的风险记录。修复后的判断、BSC 分叉结果与正式发布条件见 [开放游玩版验收记录](./bsc-fork-2026-12-16/README.md)。

**初次审查结论为暂缓正式开局。** 以下优先级表示处理顺序。当前证据支持本地功能验收，生产密钥、实际资产退出路径、正式权限交接和 Nutbox 19.3 结算仍需验收。

## 一、正式开局前的四项条件

### 1. 明确神器 NFT 的退出规则

[游戏资格 NFT](../packages/contracts/src/tokens/AiproNftStake.sol) 由质押者在本局结束后取回。暂停期间仍锁定，已有回归测试。这个承诺依赖本局 World 持续提供结束状态，以及所有者实际执行结束操作。应记录有权结束游戏的账户、备份签名人及失联时的处置流程。

[神器 Portal](../packages/contracts/src/systems/ArtifactPortalSystem.sol) 的存入、提取均要求游戏开放。现有规则下，结束后玩家无法再通过该入口提取留在游戏内的神器。另有管理员关闭提取的配置。此前治理审查提出的神器系列权限问题仍需确认，包括 [神器 NFT](../packages/contracts/src/tokens/ArtifactNFT.sol) 的轮次绑定和持有人授权。

**验收**：先决定神器在结局时的所有权。建议冻结结局时的归属，停止新增存入，保留按结算归属取回的路径。覆盖已存入的 NFT、尚未铸造的游戏神器、在途和使用中的神器，逐项约定归属、结算时点和一次性领取规则。测试包含暂停、结束、重复领取及其他地址领取。若有意采用赛季到期制，应在存入前明确告知并给出退出期限。原有资格 NFT 的解锁规则单独验证。

### 2. 确认正式版的权限清单

[系统配置](../packages/contracts/mud.config.ts) 为 TestOnlySystem 设置了受限访问，部署清单仍包含该系统。[管理系统](../packages/contracts/src/systems/AdminSystem.sol) 分别使用命名空间所有者和拥有访问权限的账户。购银 20% 销毁是初始设置，管理员可调整。开局前应明确对外承诺的是固定比例还是可调整比例。

[玩家系统](../packages/contracts/src/systems/PlayerSystem.sol) 清理了换绑前的反向记录。[通用委托](../packages/contracts/src/systems/DfDelegationControlSystem.sol) 和 [浏览器会话](../packages/contracts/browser/BrowserSession.sol) 的授权范围不同。浏览器测试不能代替主钱包、burner 和公会委托的权限验收。

**验收**：发布清单列出 root、df、神器命名空间、NFT owner、社区 owner、费用接收方和 Session 控制器。优先从生产部署移除测试管理能力，或完成逐项授权审批及交接记录。验证日常操作、资产操作、修改授权、调整收费、暂停和结束分别由预期角色控制。验证轮换、到期、撤销、旧授权失效及公会成员退出。关键管理账户采用有恢复流程的多签。权限设计参考 [OpenZeppelin Access Control](https://docs.openzeppelin.com/contracts/5.x/access-control)。

### 3. 验收正式 BLS 证明材料

[部署脚本](../packages/contracts/script/PostDeploy.s.sol) 对正式局要求提供验证密钥，限制本地标记的材料并检查证明开关。现有本地清单的 benchmarkOnly 为 true。[打包程序](../circuits/bls/pack-keys.mjs) 根据运行模式写入该标记，正式发布还需要独立的密钥来源和验证记录。客户端发布脚本检查资源存在及文件大小。已复核的本地证明覆盖四条电路及移动密钥分片拼接。

**验收**：记录四套电路的源码版本、编译器、R1CS、可信设置记录、验证密钥、证明密钥、WASM 和浏览器运行时摘要。逐套完成 zkey 校验，从通过校验的文件导出验证密钥，核对部署清单、World 绑定、客户端和 Agent 发布文件。用同一套候选材料在支持 EIP-2537 的目标环境复跑正反例。发布流水线应将 BLS 套件跳过视为未完成。参见 [项目电路说明](../circuits/bls/README.md)、[snarkjs](https://github.com/iden3/snarkjs) 和 [EIP-2537](https://eips.ethereum.org/EIPS/eip-2537)。

### 4. 在正式社区的 BSC 分叉验收奖励

[本地资金测试](../packages/contracts/test/E2E_DFStar_Flow.t.sol) 使用仓库内的 Community、DFX 工厂、矿池和测试代币。正式配置使用独立的 19.3 工厂。[正式配置](../packages/contracts/df.aipro.toml) 目前 World 为零地址、ratios 为空、ready 为 false。实际建池、权重、手续费和用户奖励结算尚未验收。

**验收**：在固定的 BSC 分叉快照上使用正式社区配置演练。确认社区已有各池权重，本局新增权重由社区 owner 核准。核对 World 与池双向绑定、支付代币、NFT、实际收费账户和奖励计算器。使用至少两名玩家分时入池，在小时边界前后各完成购银、追加积分和领取。验证追加前已赚金额、用户奖励债务、舍入余量和全池余额。分别核对社区释放、游戏注入和已领取金额。再跑第二局，确认旧池已赚奖励可领取且不进入新局账本。批量合约读取采用已验证的链上 Multicall3，分阶段固定同一块高。

## 二、已核对的业务约束

| 业务 | 当前证据 | 仍需确认 |
|---|---|---|
| 开放注册与出生 | 无 NFT 的本地账户完成注册、出生及移动。BLS 另有真实证明验收 | [玩家系统](../packages/contracts/src/systems/PlayerSystem.sol) 允许暂停时出生。确认是否允许开服前选家，并确认 2,000 人上限 |
| 回合终止 | [TickSystem](../packages/contracts/src/systems/internal/TickSystem.sol) 区分暂停与终止。终止后恢复被拒绝 | 覆盖所有玩法模块、在途订单、结局快照和资产退出。确认结束时刻采用的计分截止规则 |
| 积分补齐 | [StakeScoreSystem](../packages/contracts/src/systems/StakeScoreSystem.sol) 以累计分数减已入池分数。银、材料交叉提取和再次补齐有测试 | 按玩家核对已入池分数不超过累计分数。正式池下跨时段核对实际领取 |
| 购银 | [BuySilverSystem](../packages/contracts/src/systems/BuySilverSystem.sol) 空池全额进社区。有质押时按配置销毁再注入余额 | 每笔实收、销毁、社区入账、池入账与合约余款守恒。外部调用失败时核对回滚 |
| 奖励展示 | [奖励投影](../packages/api/src/rewardProjector.ts) 按当前池的 InjectedRewards 累计。[首页](../packages/client/src/Frontend/Pages/useHomeAssets.ts) 加社区累计释放 | 记录 DFX_POOL_CREATION_BLOCK。空池付款随社区释放计入一次。总额含社区历史释放，与个人可领金额口径不同 |
| 地图与证明 | 三个独立参数、尺度 8192，旧参数拒绝和 BLS 负坐标已验证 | 每局发布核对地图、证明域、存档、World 和矿池身份 |
| 舰队、资源、神器 | 现有测试覆盖移动、召回、资源和四种神器 | 增加多人长序列对账、阶段切换和跨系统组合测试 |

## 三、证据和限制

- 本次重新运行本地 MUD 合约套件，108 项通过，0 失败。默认运行跳过了需要独立夹具的 BLS 套件。
- 复核同一工作区合并时的独立记录，BLS 端到端 3 项通过，浏览器会话合约 3 项通过。BLS 使用本地生成材料。三组测试分别统计。
- 本地构建记录中 PlanetReadSystem 为 24,545 字节，距离工具提示的 24,576 字节上限仅 31 字节，PinkBombSystem 余量 117 字节。每次修改后按实际发布编译参数复核大小。
- 本报告是基于源码、配置、已有治理审查和测试记录的防御性复核。未执行针对真实系统的漏洞挖掘、利用测试、主网写入或生产权限变更。没有正式链上部署结果，不能签署生产安全结论。
- 本地候选源码指纹为 f95ca3dd5404b62c06455b134adfb6a6ba79e70008177156a051ec1d548784af。取 163 个文件相对路径排序，将每个文件的 SHA-256、两个空格、路径和换行依序拼接，再计算 SHA-256。范围包括 packages/contracts 下 src、script、browser、test，circuits 及 packages/client/src/Shared/snarks 中的 sol、mjs、py、circom、ts 文件，排除 codegen，另含合约目录的 mud.config.ts、df.config.toml、df.aipro.toml、foundry.toml、foundry.lock、remappings.txt。完整发布还需固定依赖、字节码和证明材料。
