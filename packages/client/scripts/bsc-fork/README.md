# 在本地 BSC 分叉上验收

脚本只接收本机端口。交易限定在链 ID 31337 的 Anvil 实例，启动时核对原始区块哈希、Prague 环境和 Multicall3 运行时代码。角色用 Anvil 的本地模拟账户，部署者用本次进程随机生成的测试密钥。脚本不读玩家签名器，也不需要真实钱包私钥。请不要在主网复用本地密钥、证明材料、World 地址或矿池比例。

## 准备

在仓库根目录安装锁定版本的依赖，准备好 Foundry、Node、C++17 和 GMP。按 [BLS 说明](../../../../circuits/bls/README.md) 生成本地测试验证密钥和客户端资源。验证密钥放在 `packages/contracts/.mud/local`，必须标记为 `benchmarkOnly: true`。在临时目录准备客户端 WASM、分片 zkey 和 snarkjs，不要把这些测试文件放进正式站点。构建合约后再运行下列步骤，脚本使用本次构建产生的 IWorld ABI。

```bash
pnpm --filter contracts build
```

在一个终端启动空白分叉。以下命令使用 2026-12-16 的固定快照，所用节点须支持该历史区块。若只提供近期状态，请换有对应归档数据的节点。不可用的历史状态会导致不完整的快照或 Anvil 退出，此时停止测试并丢弃该次未完成的结果。

```bash
anvil --host 127.0.0.1 --port 18559 --chain-id 31337 \
  --hardfork prague --slots-in-an-epoch 2 --gas-limit 80000000 \
  --block-base-fee-per-gas 0 --max-persisted-states 2000 \
  --fork-url "$BSC_READ_RPC" --fork-block-number 139662898
```

## 部署和完整游玩一局

在另一个终端从 `packages/client` 运行。把 `BLS_ASSETS` 设为临时资源目录下含 `init.wasm` 的目录。下例中的验证密钥文件名要和本地生成的文件一致。

```bash
export DF_FORK_PORT=18559
export DF_FIXTURE_HEIGHT=139662898
export DF_BLS_VERIFIER_KEYS=.mud/local/open-bls-keys.json
export NO_PROXY=127.0.0.1,localhost
export no_proxy="$NO_PROXY"
export RUN_DIR="$(mktemp -d)"
export DF_MINER_DIR="$RUN_DIR/miner"
node scripts/fast-mine/build.mjs
node scripts/bsc-fork/deploy.mjs | tee "$RUN_DIR/deployment.log"
export DF_STAKE_FACTORY="$(awk -F= '/^DF_STAKE_FACTORY=/ {print $2}' "$RUN_DIR/deployment.log")"
export WORLD="$(awk '/^Ready for local proof generation / {print $NF}' "$RUN_DIR/deployment.log")"
export FIRST="$(awk '/^World 0x/ {print $NF}' "$RUN_DIR/deployment.log")"
node scripts/bsc-fork/find-route.mjs "$WORLD" "$RUN_DIR/map.json"
pnpm exec tsx scripts/bsc-fork/proofs.mjs "$RUN_DIR/map.json" "$BLS_ASSETS" "$RUN_DIR/proofs.json"
pnpm exec tsx scripts/bsc-fork/smoke.mjs "$RUN_DIR/proofs.json"
node scripts/bsc-fork/reconcile.mjs "$WORLD" "$FIRST"
```

- `deploy.mjs` 通过项目的 MUD Multicall 适配器部署新 World，注册浏览器会话，再按这份快照的活跃池顺序新建并绑定分数池。原池比例保持不变，新池权重为 0。正式部署单独决定权重。
- `find-route.mjs` 搜索出生环内的 0 级母星、1 级购银行星和 1 级时空裂隙。若当前搜索区没有可达组合，调整本地搜索区域并重新生成证明。旧局证明和存档不能复用。
- `smoke.mjs` 依次检查市场、购买 NFT、开局限制、BLS 出生与移动、委托和撤销、购银与换分、补齐质押、销毁、结束、解锁和领奖。上市走一条临时快照分支并回滚。普通钱包和有 Handle 的钱包都实际提交分叉交易。脚本只在这两个已核验的原始区块使用预期库存和 NFT 编号。
- `reconcile.mjs` 在同一快照核对购银付款、销毁、社区及 DFX 入账，验证 DFX 事件、World 销毁表和剩余授权。这里要求演练期间只由本局游戏注入 DFX。正式索引以本局 DFX 实际收到的全部 `InjectedRewards` 为准。
- 如需重新执行，使用一条全新的本地分叉。已成功的步骤会保留分叉状态，失败会尝试回滚该步骤。连接丢失时以已确认回执为准，禁止盲目重复已成功的部署或支付。

## 扩展场景

`bind.mjs`、`assets.mjs`、`listed.mjs`、`play.mjs`、`economy.mjs`、`artifacts.mjs`、`finish.mjs` 与 `next-round.mjs` 分别覆盖独立模块。扩展场景需要为当局重新找到对应的星球组合，简版三颗星球的路线不足以覆盖它们。

- 首局多人场景使用母星 a、b、c，行星 shop 和 shopB，产材料的小行星 mine，两个裂隙 rip 和 ripB，以及 relay、mid、forge 和 far。每个点都要有本局的 biomebase 证明。需要相应路线的移动证明及 a 的揭示证明。可以将同一张图的多份证明文件顺序传给 `play.mjs` 等脚本，重复点必须一致。
- `economy.mjs` 在临时快照中分配 5% 社区权重，模拟两名玩家跨小时加入、追加质押和领取。成功或失败都恢复该临时分支。主分支保留实际购银和质押记录。
- 下一局需在首局已结束的链上重新部署，向 `deploy.mjs` 传入前一个 World，使建池提案保留原池。第二局的 `next-round.mjs` 接受第二局证明和首局证明，要求第二局使用 a、shop、rip 三点，路线 a → rip → shop → rip。它检查旧局证明失效、旧池奖励独立、NFT 取回后再质押和新局销毁归零。
- 运行 `node scripts/check-bls-precompiles.mjs` 可单独用标准曲线向量对 BSC 做只读兼容性检查。此命令使用固定区块的 Multicall3，不读取玩家或游戏数据。

[本轮验收记录与逐笔对账](../../../../docs/bsc-fork-2026-12-16/README.md)
