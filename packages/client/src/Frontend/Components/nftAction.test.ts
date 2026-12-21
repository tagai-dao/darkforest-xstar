import { describe, expect, it, vi } from "vitest";
import { type PublicClient, zeroAddress } from "viem";
import { bsc } from "viem/chains";
import { readNftAction } from "./nftAction";

const player = "0x1111111111111111111111111111111111111111";
const locker = "0x2222222222222222222222222222222222222222";
const collection = "0x3333333333333333333333333333333333333333";
const blockNumber = 139799086n;
function mockClient() {
  const multicall = vi.fn();
  const getBlockNumber = vi.fn().mockResolvedValue(blockNumber);
  const client = {
    chain: bsc,
    multicall,
    getBlockNumber,
  } as unknown as PublicClient;
  return { client, multicall, getBlockNumber };
}

describe("main wallet NFT action", () => {
  it.each([
    [0n, "buy"],
    [1n, "stake"],
    [7n, "stake"],
  ] as const)("selects one action for balance %s", async (balance, action) => {
    const { client, multicall, getBlockNumber } = mockClient();
    multicall
      .mockResolvedValueOnce([false, collection])
      .mockResolvedValueOnce([balance]);
    expect(await readNftAction(client, locker, player)).toBe(action);
    expect(getBlockNumber).toHaveBeenCalledTimes(1);
    const snapshot = {
      blockNumber,
      multicallAddress: bsc.contracts.multicall3.address,
      allowFailure: false,
    };
    expect(multicall.mock.calls).toEqual([
      [
        {
          ...snapshot,
          contracts: [
            {
              address: locker,
              abi: expect.any(Array),
              functionName: "isPlayerInActiveSeason",
              args: [player],
            },
            { address: locker, abi: expect.any(Array), functionName: "nft" },
          ],
        },
      ],
      [
        {
          ...snapshot,
          contracts: [
            {
              address: collection,
              abi: expect.any(Array),
              functionName: "balanceOf",
              args: [player],
            },
          ],
        },
      ],
    ]);
  });
  it("skips wallet balance for an active stake", async () => {
    const { client, multicall } = mockClient();
    multicall.mockResolvedValueOnce([true, collection]);
    expect(await readNftAction(client, locker, player)).toBe("staked");
    expect(multicall).toHaveBeenCalledTimes(1);
  });
  it.each([
    [[false, zeroAddress]],
    [[false]],
    [[undefined, collection]],
    [[false, collection]],
  ])("does not treat missing data as zero", async (first) => {
    const { client, multicall } = mockClient();
    multicall.mockResolvedValueOnce(first).mockResolvedValueOnce([]);
    await expect(readNftAction(client, locker, player)).rejects.toThrow();
  });
});
