import { type PublicClient, toHex, zeroAddress } from "viem";
import { bsc } from "viem/chains";
import { expect, it, vi } from "vitest";

import runtime from "../../../contracts/script/multicall3.bytecode?raw";
import { readIntegration, readLocker } from "./adminReads";

const [locker, nft, registry, pool, factory, world, token, user] = Array.from(
  { length: 8 },
  (_, i) => toHex(i + 1, { size: 20 }),
);
const blockNumber = 132n;
const multicallAddress = bsc.contracts.multicall3.address;
const fixed = {
  multicallAddress,
  blockNumber,
  allowFailure: false,
  batchSize: 0,
};
const call = (address: string, functionName: string, args?: string[]) =>
  expect.objectContaining({ address, functionName, ...(args && { args }) });
function fixture() {
  const chain = { id: 31337 };
  const rpc = {
    chain,
    getChainId: vi.fn().mockResolvedValue(31337),
    getBlockNumber: vi.fn().mockResolvedValue(blockNumber),
    getCode: vi.fn().mockResolvedValue(runtime.trim()),
    multicall: vi.fn(),
  };
  return { ...rpc, client: rpc as unknown as PublicClient };
}
it("pins locker and optional registry reads to one verified local block", async () => {
  const mock = fixture();
  mock.multicall
    .mockResolvedValueOnce([nft, registry])
    .mockResolvedValueOnce([{ status: "failure" }]);
  expect(await readLocker(mock.client, locker)).toEqual({
    nft,
    registry,
    owner: undefined,
  });
  expect(mock.getBlockNumber).toHaveBeenCalledOnce();
  expect(mock.getCode).toHaveBeenCalledExactlyOnceWith({
    address: multicallAddress,
    blockNumber,
  });
  expect(mock.multicall.mock.calls).toEqual([
    [
      {
        ...fixed,
        contracts: [call(locker, "nft"), call(locker, "handleRegistry")],
      },
    ],
    [{ ...fixed, allowFailure: true, contracts: [call(registry, "owner")] }],
  ]);
});
it("orders all configured pool, admin, ERC20 and user calls in one Multicall3", async () => {
  const mock = fixture();
  mock.multicall.mockResolvedValue([1n, false, "DF", 2n, 3n, 4n, 5n]);
  const result = await readIntegration(
    mock.client,
    pool,
    factory,
    world,
    token,
    user,
  );
  expect(result).toEqual({
    total: 1n,
    admin: false,
    symbol: "DF",
    balance: 2n,
    staked: 3n,
    external: 4n,
    community: 5n,
  });
  expect(mock.multicall).toHaveBeenCalledExactlyOnceWith({
    ...fixed,
    contracts: [
      call(pool, "getTotalStakedAmount"),
      call(factory, "isAdmin", [world]),
      call(token, "symbol"),
      call(token, "balanceOf", [user]),
      call(pool, "getUserStakedAmount", [user]),
      call(pool, "getPendingExternalRewards", [user]),
      call(pool, "getPendingCommunityRewards", [user]),
    ],
  });
});
it("fails closed on incomplete data, a different network or unverified code", async () => {
  const mock = fixture();
  mock.multicall.mockResolvedValueOnce([]);
  const read = () =>
    readIntegration(mock.client, pool, zeroAddress, world, zeroAddress);
  await expect(read()).rejects.toThrow("不完整");
  mock.getCode.mockResolvedValueOnce("0x11");
  await expect(read()).rejects.toThrow("Multicall3");
  mock.getChainId.mockResolvedValue(56);
  await expect(read()).rejects.toThrow("本地测试链");
  expect(mock.multicall).toHaveBeenCalledOnce();
});
