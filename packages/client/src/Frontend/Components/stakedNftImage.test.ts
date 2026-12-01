import {
  createPublicClient,
  custom,
  decodeFunctionData,
  encodeFunctionResult,
  type Hex,
  parseAbi,
} from "viem";
import { bsc } from "viem/chains";
import { expect, it, vi } from "vitest";

import { readStakedNftImage } from "./stakedNftImage";

const LOCKER = "0x1111111111111111111111111111111111111111";
const COLLECTION = "0x2222222222222222222222222222222222222222";
const BLOCK = "0x83a7200";
const ABI = parseAbi([
  "function aggregate3((address target, bool allowFailure, bytes callData)[] calls) payable returns ((bool success, bytes returnData)[])",
  "function nft() view returns (address)",
  "function tokenURI(uint256 id) view returns (string)",
]);

function makeClient(uri: string, missingCollection = false) {
  const seen: unknown[] = [];
  const request = vi.fn(
    ({ method, params }: { method: string; params?: readonly unknown[] }) => {
      expect(method).toBe("eth_call");
      const [tx, block] = params as [{ to: string; data: Hex }, string];
      expect(tx.to).toBe(bsc.contracts.multicall3.address);
      expect(block).toBe(BLOCK);
      const aggregate = decodeFunctionData({ abi: ABI, data: tx.data });
      if (aggregate.functionName !== "aggregate3") {
        throw new Error("Expected Multicall3 aggregate3");
      }
      const [calls] = aggregate.args;
      expect(calls).toHaveLength(1);
      const [{ target, callData }] = calls;
      const { functionName, args } = decodeFunctionData({
        abi: ABI,
        data: callData,
      });
      seen.push([target, functionName, args ?? []]);
      const returnData =
        functionName === "nft"
          ? encodeFunctionResult({ abi: ABI, functionName, result: COLLECTION })
          : encodeFunctionResult({
              abi: ABI,
              functionName: "tokenURI",
              result: uri,
            });
      return Promise.resolve(
        encodeFunctionResult({
          abi: ABI,
          functionName: "aggregate3",
          result: [{ success: !missingCollection, returnData }],
        }),
      );
    },
  );
  return {
    client: createPublicClient({
      chain: bsc,
      transport: custom({ request }, { retryCount: 0 }),
    }),
    seen,
  };
}

it("loads NFT zero through the locker and collection at the same pinned block", async () => {
  const metadata = JSON.stringify({ image: "ipfs://bafyfixture/preview.png" });
  const { client, seen } = makeClient(
    `data:application/json,${encodeURIComponent(metadata)}`,
  );
  await expect(
    readStakedNftImage(
      client,
      LOCKER,
      0n,
      BigInt(BLOCK),
      new AbortController().signal,
    ),
  ).resolves.toBe("https://gateway.pinata.cloud/ipfs/bafyfixture/preview.png");
  expect(seen).toEqual([
    [LOCKER, "nft", []],
    [COLLECTION, "tokenURI", [0n]],
  ]);
});

it("stops on a failed locker subcall and rejects unsafe image URLs", async () => {
  const broken = makeClient("https://example.invalid/token.json", true);
  await expect(
    readStakedNftImage(
      broken.client,
      LOCKER,
      1n,
      BigInt(BLOCK),
      new AbortController().signal,
    ),
  ).rejects.toThrow();
  expect(broken.seen).toEqual([[LOCKER, "nft", []]]);

  const metadata = JSON.stringify({ image: "javascript:alert(1)" });
  const { client } = makeClient(
    `data:application/json,${encodeURIComponent(metadata)}`,
  );
  await expect(
    readStakedNftImage(
      client,
      LOCKER,
      1n,
      BigInt(BLOCK),
      new AbortController().signal,
    ),
  ).rejects.toThrow("Unsupported NFT asset URL");
});
