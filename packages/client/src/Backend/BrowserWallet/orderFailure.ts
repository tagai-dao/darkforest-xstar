import { resourceToHex } from "@latticexyz/common";
import { t } from "@frontend/i18n/locale";
import IWorldAbi from "contracts/out/IWorld.sol/IWorld.abi.json";
import { formatUnits, type Address, type Hex } from "viem";
import { bsc } from "viem/chains";
import { chain } from "./session";
import type { Order } from "./orders";

const reasons = [
  [
    "0xbee205bf",
    "PinkBombOutOfDestroyWindow",
    t("请在粉红炸弹抵达后的 300 tick 内摧毁目标。"),
  ],
  ["0x26d5a017", "PinkBombOutOfRange", t("目标超出了粉红炸弹的爆炸范围。")],
  ["0x0eae5207", "PinkBombAlreadyDestroyed", t("目标星球已被摧毁。")],
  ["0x3b366702", "PlanetLevelMismatch", t("这颗星球的等级不能用它")],
  [
    "0x11f0e4e4",
    "ExistingArtifact",
    t("星球上仍有神器，请先移走神器再取消登记。"),
  ],
  [
    "0xc878be8d",
    "ArtifactNotAvailable",
    t("这件神器当前无法使用或携带，请检查神器状态。"),
  ],
  ["0x37a29a4e", "ArtifactNotOnPlanet", t("出发星球上没有这件神器。")],
  ["0xb3643b72", "ArtifactStorageFull", t("目标星球的神器槽位已满。")],
  [
    "0x3c1137b2",
    "NotEnoughSilverToUpgrade",
    t("升级所需的银不足，请先补充银。"),
  ],
  [
    "0x1d245dc9",
    "UpgradeExceedMaxLevel",
    t("升级失败，星球总等级或该分支已达上限。"),
  ],
  [
    "0x0ec7b300",
    "InvalidUpgradeTarget",
    t("只有 1 级及以上的普通星球可以升级。"),
  ],
  ["0x1ff3ce95", "NotSameOwnerAndJunkOwner", t("请先为这颗星球登记垃圾配额。")],
  ["0x438f2b77", "NotJunkOwner", t("请先为这颗星球登记垃圾配额。")],
  ["0xab2bcfd3", "NotPlanetOwner", t("操作失败，这颗星球不属于你。")],
  ["0xa7d5125d", "PlanetNotAvailable", t("这颗星球当前不可用。")],
  ["0x711da309", "JunkLimitExceeded", t("垃圾配额不足，请先增加配额。")],
  ["0x919142bc", "GameAlreadyEnded", t("本局游戏已结束。")],
  ["0x9e87fac8", "Paused", t("游戏已暂停，请等待恢复。")],
  ["0xe270e71a", "InsufficientEntryFee", t("操作费不足，请刷新页面后重试。")],
  [
    "0xba43ea37",
    "WithdrawAmountTooLow",
    t("提取数量不足，请检查每项的最低提取量。"),
  ],
  [
    "0x7b8217de",
    "NotEnoughMaterial",
    t("出发星球材料不足，请调低携带比例，或将材料设为 0 后出航。"),
  ],
  ["0xb973ef98", "NotEnoughSilver", t("出发星球的银不足，请调低出发银比例。")],
  [
    "0xb4560519",
    "NotEnoughPopulation",
    t("出发星球能量不足，请调低派遣比例或等待恢复。"),
  ],
] as const;

function reason(error: unknown) {
  for (let i = 0; i < 8 && error && typeof error === "object"; i++) {
    const e = error as {
      data?: string | { errorName?: string };
      raw?: string;
      shortMessage?: string;
      message?: string;
      details?: string;
      cause?: unknown;
    };
    const data = typeof e.data === "string" ? e.data : e.data?.errorName;
    const detail = [data, e.raw, e.shortMessage, e.message, e.details].join(
      " ",
    );
    for (const [selector, name, message] of reasons) {
      if (
        detail.toLowerCase().includes(selector) ||
        new RegExp("\\b" + name + "\\b", "i").test(detail)
      )
        return { name, message };
    }
    if (/out of gas|gas required exceeds allowance/i.test(detail))
      return {
        name: "gas",
        message: t("交易的 Gas 上限不足，合约执行时耗尽了 Gas。"),
      };
    if (/insufficient funds for gas/i.test(detail))
      return {
        name: "balance",
        message: t("浏览器代理钱包的 BNB 不足，无法支付 Gas 和操作费。"),
      };
    error = e.cause;
  }
}

export function describeOrderError(error: {
  shortMessage?: string;
  message?: string;
  details?: string;
}) {
  return (
    reason(error)?.message ||
    error.shortMessage ||
    error.message ||
    t("交易未成功")
  );
}

export async function silverShortfall(
  world: Address,
  order: Order,
  blockNumber: bigint,
) {
  const id = BigInt(order.planetHash);
  const [planet, [config]] = await chain.multicall({
    multicallAddress: bsc.contracts.multicall3.address,
    blockNumber,
    allowFailure: false,
    contracts: [
      {
        address: world,
        abi: IWorldAbi,
        functionName: "df__readPlanet",
        args: [id],
      },
      {
        address: world,
        abi: IWorldAbi,
        functionName: "getRecord",
        args: [
          resourceToHex({
            type: "table",
            namespace: "df",
            name: "UpgradeConfig",
          }),
          [],
        ],
      },
    ],
  });
  if (planet.planetHash !== id || config.length !== 42)
    throw Error("Missing upgrade snapshot");
  const rank = Number(
    planet.rangeUpgrades + planet.speedUpgrades + planet.defenseUpgrades,
  );
  const count = order.rangeTimes + order.speedTimes + order.defenseTimes;
  if (!Number.isInteger(count) || count < 1 || rank + count > 10)
    throw Error("Invalid upgrade count");
  let percent = 0n;
  for (let i = rank; i < rank + count; i++)
    percent += (BigInt(config) >> BigInt(i * 8)) & 255n;
  const cost = (planet.silverCap * percent) / 100n;
  if (cost <= planet.silver) return;
  return t(
    "升级银不足。需要 {0} 银，区块快照中有 {1} 银，还差 {2} 银。",
    ...[cost, planet.silver, cost - planet.silver].map((v) =>
      formatUnits(v, 3),
    ),
  );
}

export async function explainFailure(
  error: unknown,
  world: Address,
  order: Order,
  blockNumber?: bigint,
) {
  const known = reason(error);
  if (
    known?.name === "NotEnoughSilverToUpgrade" &&
    order.call === "df__upgradePlanet"
  ) {
    try {
      const details = await silverShortfall(
        world,
        order,
        blockNumber ?? (await chain.getBlockNumber({ cacheTime: 0 })),
      );
      if (details) return details;
    } catch (cause) {
      console.warn("Upgrade snapshot Multicall3 failed", cause);
    }
  }
  return known?.message;
}

// Simulate the original write only. No second signature or transaction.
export async function receiptFailure(
  simulate: (limit?: bigint) => Promise<unknown>,
  gas: bigint | undefined,
  world: Address,
  order: Order,
  block: bigint,
  hash: Hex,
) {
  try {
    await simulate(gas);
  } catch (error) {
    const known = await explainFailure(error, world, order, block);
    if (known) return known;
    const detail = describeOrderError(error as Error);
    if (gas && /revert|execution failed|returned no data/i.test(detail)) {
      try {
        await simulate(gas * 2n);
        return t("交易失败，可能是 Gas 上限不足。同一区块提高上限后模拟成功。");
      } catch {
        // The failed receipt has no authoritative revert data.
      }
    }
  }
  return t("交易已回滚，未能确认原因。交易哈希 {0}", hash.slice(0, 12));
}
