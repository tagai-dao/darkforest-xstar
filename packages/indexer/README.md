# BSC store-indexer + 排行榜投影

本目录用官方 `@latticexyz/store-indexer` 的 **sqlite-indexer** 追块。

`sqlite-indexer` 负责服务端的链上读取。投影从索引读取 `Player` / `PlayerScore` / `PlayerKillStats`，写入 MySQL。排行榜 HTTP API 只读 MySQL。

## 1. 启动 store-indexer

```bash
cd packages/indexer
cp .env.example .env
# 按需改 RPC / PORT
chmod +x start.sh start-project.sh
./start.sh
```

首次启动从 `START_BLOCK` 追到链头。保留 SQLite 数据库后，重启会从已经保存的区块继续同步。追平后，HTTP 模式默认每 5 分钟追一次块。

在已有服务器上保留 `RPC_HTTP_URL` 中的 NodeReal 地址，将 `.env` 中的 `POLLING_INTERVAL` 设为 `300000`，保持 `RPC_WS_URL` 未设置，再重启索引进程。

同步状态可通过 `curl -i http://127.0.0.1:3001/readyz` 检查，端口与 `.env` 中的 `PORT` 一致。

## 2. 启动排行榜投影（写 MySQL）

store-indexer 起来之后：

```bash
# .env 里配好 DB_HOST / DB_NAME / DB_USER / DB_PASSWORD
./start-project.sh
```

投影等待索引首次追平，然后每两秒从 `INDEXER_URL` 读取一次指定链和 World 的三表快照。每次 MySQL 事务同时更新变化的数据和同步区块。索引暂时不可用时，投影保留最后一次成功写入的数据并重试。

投影使用 `/readyz` 和 `/trpc`，默认连接本机 `http://127.0.0.1:$PORT`，也支持通过 `INDEXER_URL` 指定远程 `sqlite-indexer`。旧投影配置中的 `RPC_URL` 可以删除，`RPC_HTTP_URL` 用于启动索引。每个 World 使用独立的排行榜 MySQL 库。

### 手动清榜重刷（默认不做）

indexer 库被清空重追、或 MySQL 水位高于 indexer 当前块时，榜可能停住。需要管理员在交互终端确认后清榜：

```bash
./reset-project.sh
# 或：cd packages/api && pnpm project:reset
```

终端会打印 chain / World / 目标库，**只有输入 `RESET` 才会删除** `df_players` / `df_player_scores` / `df_player_kill_stats` 以及该 World 的 `df_indexer_state`，并尝试从 indexer 拉一版新快照。其他输入一律取消。`./start-project.sh` 不会触发重置。

## 3. 启动只读 API

```bash
cd packages/api
# .env：PORT + DB_HOST / DB_NAME / DB_USER / DB_PASSWORD（与投影同一套库）
pnpm start
```

公网反代：

| 公网                           | 上游                   | 用途            |
| ------------------------------ | ---------------------- | --------------- |
| `darkforest-indexer.tagai.fun` | `127.0.0.1:3101`       | 客户端同步      |
| `df-api.tagai.fun`             | `packages/api` 的 PORT | 首页排行榜 HTTP |

## 4. 客户端

`packages/client/.env.production`：

```bash
VITE_INDEXER_URL=https://darkforest-indexer.tagai.fun
VITE_API_BASE_URL=https://df-api.tagai.fun
```

浏览器从 SQLite 索引器加载快照，再用 `VITE_DEFAULT_RPC` 指定的 BSC RPC 分段补读快照和链头之间的日志，每批最多 500 块。浏览器使用生产配置里的公开 RPC。排行榜从服务端的快照更新，正常情况下可能比链上慢约 5 分钟。

## 环境变量要点

| 变量               | 说明                                          |
| ------------------ | --------------------------------------------- |
| `RPC_HTTP_URL`     | BSC HTTP RPC（建议稳定节点）                  |
| `START_BLOCK`      | `worlds.json` 里 56 的 `blockNumber`          |
| `STORE_ADDRESS`    | World 地址                                    |
| `MAX_BLOCK_RANGE`  | 默认示例 `500`；过大易被 RPC `limit exceeded` |
| `POLLING_INTERVAL` | HTTP 轮询间隔，默认 `300000` 毫秒             |
| `PORT`             | store-indexer HTTP，默认 `3001`               |
| `DB_HOST` 等       | 投影 + 只读 API 的 MySQL（代码里拼连接串）    |

## 分数池奖励注入

BSC 投影进程在 `RPC_HTTP_URL` 已配置时也会同步当前 World 的分数池奖励。它固定到 RPC 的 finalized 区块，用链上 Multicall3 验证 World、积分池、社区和奖励代币，再读取该池新增的 `InjectedRewards`。

新局设置 DFX_POOL_CREATION_BLOCK 为本局建池回执区块，首次运行从该块开始统计。已保存的游标优先。未配置时，第一次发现积分池只保存起点。统计起点是该次已最终确认区块加一，和 MUD 索引的 `START_BLOCK` 无关，也不会回补旧池历史。后续每次只读数据库水位之后已最终确认的增量。MySQL 在同一事务保存日志、累计金额及新水位。重启保留原水位，排行榜重置不清理奖励记录。更换池地址时另建一份统计。

`GET /api/rewards/:chainId/:world/:pool` 只读 MySQL。返回 `token`、以最小单位计的十进制字符串 `amount`，以及含首尾的 `startBlock` 和 `throughBlock`。首批区块尚未验证时返回 404。此版本的数字只覆盖返回的区间，不代表开服以来的总额。

## NodeReal 月度额度切换

在服务器的 packages/indexer/.env 保留 NodeReal 的 RPC_HTTP_URL，另外设置 RPC_HTTP_FALLBACK_URL 为完整的 Infura BSC Mainnet HTTPS 地址。不要设置 RPC_WS_URL。不要提交密钥或粘贴完整日志。通过 start.sh 和 start-project.sh 启动，索引器和奖励投影各自独立判断额度。

当 NodeReal 响应明确包含 monthly quota limit 时，进程用 Infura 重发原请求，保留区块范围和 Multicall 参数。随后一小时直接用 Infura。到期后下一次请求试用 NodeReal，月度额度仍不足时再切换一小时。重启时先用主节点。普通限速和其他 RPC 错误交回原有重试逻辑。没有配置备用地址时只使用主节点。

更换 World 必须使用新 SQLite 文件或在停服后移走旧库及其附属文件。已有链进度优先于 START_BLOCK。更换 RPC 不需要清库。测试命令为 node --test packages/indexer/rpc-failover.test.mjs。

### 社区单池已领取奖励

在投影进程的环境中设置 DFX_GRAPH_API_KEY 为 The Graph 网关密钥，并设置 DFX_POOL_CREATION_BLOCK 为本局建池区块。保持密钥在服务器环境中。重启投影和 API 即可，MySQL 自动创建 df_community_claim_events 和 df_community_claim_totals，已有数据库无需清理。

投影只向已发布的 V3 子图查询当前池的单池领取，利用同一 Graph 区块上的 DFX 游戏领奖事件 ID 排除游戏奖励。社区查询不扫描链上日志。每页保存事件及游标，首页只读取已经完成同步的数据库累计值。子图没追到建池块时，社区金额为空，首页显示同步中。奖励 API 的 amount 仍是直接注入金额，communityClaimedAmount 与 communityClaimsThroughBlock 单独返回。多池合领和待领取社区奖励均不计入。
