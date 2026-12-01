import {
  type Address,
  createPublicClient,
  custom,
  decodeFunctionData,
  encodeFunctionResult,
  encodePacked,
  type Hex,
  numberToHex,
  parseAbi,
  zeroHash,
} from "viem";
import { bsc } from "viem/chains";
import { expect, it, vi } from "vitest";

import { readGuildCreateFee } from "./guildCreateFee";

const WORLD = "0x2222222222222222222222222222222222222222";
const GUILD_CONFIG =
  "0x746264660000000000000000000000004775696c64436f6e6669670000000000";
const BLOCK = 135775900n;
const AGGREGATE_ABI = parseAbi([
  "function aggregate3((address target, bool allowFailure, bytes callData)[] calls) payable returns ((bool success, bytes returnData)[])",
]);
const STORE_ABI = parseAbi([
  "function getRecord(bytes32 tableId, bytes32[] keyTuple) view returns (bytes, bytes32, bytes)",
]);

function rpc(staticData: Hex, success = true, chainId: number = bsc.id) {
  const request = vi.fn(
    async ({
      method,
      params,
    }: {
      method: string;
      params?: readonly unknown[];
    }) => {
      if (method === "eth_chainId") return numberToHex(chainId);
      if (method === "eth_blockNumber") return numberToHex(BLOCK);

      expect(method).toBe("eth_call");
      const [tx, blockTag] = params as [{ to: Address; data: Hex }, Hex];
      expect(tx.to.toLowerCase()).toBe(
        bsc.contracts.multicall3.address.toLowerCase(),
      );
      expect(blockTag).toBe(numberToHex(BLOCK));
      const {
        args: [calls],
      } = decodeFunctionData({ abi: AGGREGATE_ABI, data: tx.data });
      expect(calls).toHaveLength(1);
      expect(calls[0].target).toBe(WORLD);
      expect(
        decodeFunctionData({ abi: STORE_ABI, data: calls[0].callData }),
      ).toEqual({
        functionName: "getRecord",
        args: [GUILD_CONFIG, []],
      });

      const returnData = success
        ? encodeFunctionResult({
            abi: STORE_ABI,
            functionName: "getRecord",
            result: [staticData, zeroHash, "0x"],
          })
        : "0x";
      return encodeFunctionResult({
        abi: AGGREGATE_ABI,
        functionName: "aggregate3",
        result: [{ success, returnData }],
      });
    },
  );
  return {
    client: createPublicClient({
      chain: bsc,
      transport: custom({ request }, { retryCount: 0 }),
    }),
    request,
  };
}

it.each([20_000_000_000_000_000n, 0n])(
  "reads a creation fee of %s wei via pinned Multicall3",
  async (fee) => {
    const { client, request } = rpc(
      encodePacked(["uint128", "uint8", "uint120"], [fee, 20, 14400n]),
    );
    await expect(readGuildCreateFee(client, WORLD)).resolves.toBe(fee);
    expect(request.mock.calls.map(([call]) => call.method)).toEqual([
      "eth_chainId",
      "eth_blockNumber",
      "eth_call",
    ]);
  },
);

it.each([true, false])(
  "rejects missing data or a reverted subcall without a direct RPC fallback (%s)",
  async (success) => {
    const { client, request } = rpc("0x", success);
    await expect(readGuildCreateFee(client, WORLD)).rejects.toThrow();
    expect(request.mock.calls.map(([call]) => call.method)).toEqual([
      "eth_chainId",
      "eth_blockNumber",
      "eth_call",
    ]);
  },
);

it("rejects a different RPC chain before reading the contract", async () => {
  const { client, request } = rpc("0x", true, 1);
  await expect(readGuildCreateFee(client, WORLD)).rejects.toThrow(
    "RPC 链与当前游戏网络不一致",
  );
  expect(request.mock.calls.map(([call]) => call.method)).toEqual([
    "eth_chainId",
  ]);
});
