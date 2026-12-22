import { afterEach, expect, it, vi } from "vitest";
import { bsc } from "viem/chains";
import { zeroHash } from "viem";
import { chain } from "./session";
import type { Order } from "./orders";
import {
  browserOrderFailure,
  describeOrderError,
  explainFailure,
  receiptFailure,
} from "./orderFailure";

const world = "0x0000000000000000000000000000000000001234";
const order = {
  call: "df__upgradePlanet",
  planetHash: "42",
  rangeTimes: 0,
  speedTimes: 1,
  defenseTimes: 0,
} as Order;
const block = 139800939n;
const planet = {
  planetHash: 42n,
  silver: 1250500n,
  silverCap: 2500000n,
  rangeUpgrades: 1n,
  speedUpgrades: 0n,
  defenseUpgrades: 1n,
};
const shortage = { cause: { data: "0x3c1137b2" } };
afterEach(() => vi.restoreAllMocks());

it("reads the upgrade and planet in the same Multicall3 at the failed block", async () => {
  const batch = vi
    .spyOn(chain, "multicall")
    .mockResolvedValue([
      planet,
      ["0x78787daf780405050403000000000064503c2814", zeroHash, "0x"],
    ] as never);
  const simulate = vi.fn().mockRejectedValue(shortage);
  expect(
    await receiptFailure(simulate, 900000n, world, order, block, zeroHash),
  ).toContain("需要 1500 银，区块快照中有 1250.5 银，还差 249.5 银");
  expect(batch).toHaveBeenCalledTimes(1);
  expect(batch).toHaveBeenCalledWith({
    blockNumber: block,
    multicallAddress: bsc.contracts.multicall3.address,
    allowFailure: false,
    contracts: [
      {
        address: world,
        abi: expect.any(Array),
        functionName: "df__readPlanet",
        args: [42n],
      },
      {
        address: world,
        abi: expect.any(Array),
        functionName: "getRecord",
        args: [
          "0x7462646600000000000000000000000055706772616465436f6e666967000000",
          [],
        ],
      },
    ],
  });
  expect(simulate).toHaveBeenCalledTimes(1);
});
it("retains the contract reason if the snapshot is unavailable", async () => {
  vi.spyOn(chain, "multicall").mockRejectedValue(Error("missing record"));
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  expect(await explainFailure(shortage, world, order, block)).toContain(
    "升级所需的银不足",
  );
  expect(warn).toHaveBeenCalled();
});
it("distinguishes a gas-sensitive revert from insufficient silver", async () => {
  const simulate = vi
    .fn()
    .mockRejectedValueOnce(Error("execution reverted"))
    .mockResolvedValueOnce({});
  expect(
    await receiptFailure(simulate, 527642n, world, order, block, zeroHash),
  ).toContain("Gas 上限不足");
  expect(simulate.mock.calls).toEqual([[527642n], [1055284n]]);
  expect(describeOrderError({ message: "0x1d245dc9" })).toContain("已达上限");
  expect(
    describeOrderError({ message: "NotEnoughSilverToUpgrade()" }),
  ).toContain("升级所需的银不足");
  expect(describeOrderError({ message: "out of gas" })).toContain("耗尽");
});
it("keeps a hash for errors that cannot be reproduced", async () => {
  expect(
    await receiptFailure(
      async () => {},
      900000n,
      world,
      order,
      block,
      zeroHash,
    ),
  ).toContain(zeroHash.slice(0, 12));
});

it.each([
  ["0x8c2529c4", "不足以抵达目标"],
  ["0xb43ec652", "出发星球还未登记"],
  [
    "0x0edddad6000000000000000000000000000000000000000000000000000000000000001e",
    "待抵达舰队已达上限",
  ],
])(
  "extracts the move failure from a nested RPC error with data %s",
  async (data, reason) => {
    const requestError = Error('The contract function "callFrom" reverted.', {
      cause: { data: { data } },
    });
    const move = { ...order, call: "df__moveBls" };
    expect(
      (await browserOrderFailure(requestError, world, move, "preflight"))
        .message,
    ).toContain(reason);
  },
);

it("distinguishes an empty revert during preflight from a missing transaction hash", async () => {
  const error = Error('The contract function "callFrom" reverted.');
  const move = { ...order, call: "df__moveBls" };
  expect(
    (await browserOrderFailure(error, world, move, "preflight")).message,
  ).toContain("本次未提交");
  expect(
    (await browserOrderFailure(error, world, move, "submit")).message,
  ).toContain("未收到出航交易哈希");
  expect(await browserOrderFailure(error, world, order, "preflight")).toBe(
    error,
  );
});
