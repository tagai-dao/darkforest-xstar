import { resourceToHex } from "@latticexyz/common";
import {
  concatHex,
  createPublicClient,
  custom,
  decodeFunctionData,
  encodeFunctionResult,
  getAddress,
  type Hex,
  parseAbi,
  parseEther,
  type PublicClient,
  zeroAddress,
  zeroHash,
} from "viem";
import { bsc } from "viem/chains";
import { expect, it, vi } from "vitest";

import runtime from "../../../../contracts/script/multicall3.bytecode?raw";
import {
  checkedNftOrder,
  checkedTokenOrder,
  parseShopAmount,
  quoteToken,
  readInventory,
} from "./homeShop";

const world = "0x1111111111111111111111111111111111111111";
const player = "0x2222222222222222222222222222222222222222";
const nft = "0x3333333333333333333333333333333333333333";
const vault = "0x4444444444444444444444444444444444444444";
const locker = "0x5555555555555555555555555555555555555555";
const token = "0xfA81C13f979f0dff4A40B68c4aba147fA0723333";
const market = { world, player, nft, token } as const;
const mc = bsc.contracts.multicall3.address;
const block = 142496984n;
const table = (name: string) =>
  resourceToHex({ type: "table", namespace: "df", name });
const abi = parseAbi([
  "function aggregate3((address target,bool allowFailure,bytes callData)[]) payable returns ((bool success,bytes returnData)[])",
  "function getRecord(bytes32,bytes32[]) view returns (bytes,bytes32,bytes)",
  "function getEthBalance(address) view returns (uint256)",
  "function balanceOf(address) view returns (uint256)",
  "function allowance(address,address) view returns (uint256)",
  "function decimals() view returns (uint8)",
  "function nft() view returns(address)",
  "function ammVault() view returns(address)",
  "function collection() view returns(address)",
  "function communityToken() view returns(address)",
  "function active() view returns(bool)",
  "function tokensPerNFT() view returns(uint256)",
  "function oldestTokenId() view returns(uint256)",
  "function inventoryCount() view returns(uint256)",
  "function quoteNormalNativeFee() view returns(uint256)",
  "function quoteSpecificNativeFee() view returns(uint256)",
  "function quotePlatformNativeFee() view returns(uint256)",
  "function tokensOfOwner(address,uint256,uint256) view returns(uint256[])",
  "function inInventory(uint256) view returns(bool)",
  "function tokenURI(uint256) view returns(string)",
  "function buyNextNFT() payable",
  "function buySpecificNFT(uint256) payable",
  "function approve(address,uint256)",
]);
const cost = parseEther("100000");
function fixture() {
  const reads: unknown[][] = [];
  const state: Record<string, unknown> = {
    getEthBalance: parseEther("1"),
    balanceOf: cost,
    allowance: 0n,
    decimals: 18,
    ammVault: vault,
    nft,
    collection: nft,
    communityToken: token,
    active: true,
    inventoryCount: 2n,
    oldestTokenId: 9n,
    tokensPerNFT: cost,
    quoteNormalNativeFee: 15n,
    quoteSpecificNativeFee: 35n,
    quotePlatformNativeFee: 5n,
    tokensOfOwner: [15n, 9n],
    inInventory: true,
    tokenURI: "ipfs://example",
  };
  const client = createPublicClient({
    chain: bsc,
    transport: custom(
      {
        request: ({
          method,
          params,
        }: {
          method: string;
          params: readonly unknown[];
        }) => {
          const [tx, height] = params as [{ to: string; data: Hex }, string];
          expect(height).toBe("0x" + block.toString(16));
          if (method === "eth_getCode") {
            expect(params[0]).toBe(mc);
            return Promise.resolve(runtime.trim());
          }
          expect(method).toBe("eth_call");
          expect(tx.to).toBe(mc);
          const batch = decodeFunctionData({ abi, data: tx.data });
          if (batch.functionName !== "aggregate3")
            throw Error("Missing Multicall3");
          const stage: unknown[] = [];
          reads.push(stage);
          const result = batch.args[0].map(({ target, callData }) => {
            const { functionName, args } = decodeFunctionData({
              abi,
              data: callData,
            });
            stage.push([target, functionName, ...(args ?? [])]);
            const value =
              functionName === "getRecord"
                ? [
                    args[0] === table("DFXStarConfig")
                      ? concatHex([
                          locker,
                          token,
                          player,
                          world,
                          world,
                          "0x0000",
                        ])
                      : locker,
                    zeroHash,
                    "0x",
                  ]
                : state[functionName];
            if (value === undefined)
              return { success: false, returnData: "0x" } as const;
            return {
              success: true,
              returnData: encodeFunctionResult({
                abi,
                functionName,
                result: value as never,
              }),
            };
          });
          return Promise.resolve(
            encodeFunctionResult({
              abi,
              functionName: "aggregate3",
              result,
            }),
          );
        },
      },
      { retryCount: 0 },
    ),
  });
  return {
    client: {
      ...client,
      getBlock: () => Promise.resolve({ number: block, timestamp: 1000n }),
    } as unknown as PublicClient,
    state,
    reads,
  };
}
it("reads current round inventory through verified, pinned Multicall3 and uses the actual queue head", async () => {
  const { client, reads, state } = fixture();
  const inventory = await readInventory(client, market, 0);
  expect(inventory.items.map((i) => i.id)).toEqual([9n, 15n]);
  expect(inventory.fees).toEqual({ normal: 15n, specific: 35n, platform: 5n });
  expect(reads).toEqual([
    [
      [world, "getRecord", table("DFXStarConfig"), []],
      [getAddress(mc), "getEthBalance", player],
      [token, "balanceOf", player],
    ],
    [
      [world, "getRecord", table("GamePassNFT"), []],
      [nft, "ammVault"],
      [token, "decimals"],
    ],
    [
      [locker, "nft"],
      [vault, "collection"],
      [vault, "communityToken"],
      [vault, "active"],
      [vault, "inventoryCount"],
      [vault, "oldestTokenId"],
      [vault, "tokensPerNFT"],
      [token, "allowance", player, vault],
    ],
    [
      [vault, "quoteNormalNativeFee"],
      [vault, "quoteSpecificNativeFee"],
      [vault, "quotePlatformNativeFee"],
      [nft, "tokensOfOwner", vault, 0n, 8n],
    ],
    [
      [vault, "inInventory", 15n],
      [vault, "inInventory", 9n],
    ],
    [
      [nft, "tokenURI", 15n],
      [nft, "tokenURI", 9n],
    ],
  ]);
  const approve = await checkedNftOrder(client, market, inventory, 15n, true);
  expect(approve).toMatchObject({ to: token, value: 0n });
  expect(decodeFunctionData({ abi, data: approve.data })).toMatchObject({
    functionName: "approve",
    args: [vault, cost],
  });
  state.allowance = cost;
  const next = await checkedNftOrder(
    client,
    market,
    inventory,
    undefined,
    false,
  );
  expect(next).toMatchObject({ to: vault, value: 15n });
  expect(decodeFunctionData({ abi, data: next.data }).functionName).toBe(
    "buyNextNFT",
  );
  expect(reads.at(-1)).toEqual([
    [vault, "inInventory", 9n],
    [vault, "quoteNormalNativeFee"],
  ]);
  const chosen = await checkedNftOrder(client, market, inventory, 15n, false);
  expect(chosen).toMatchObject({ to: vault, value: 35n });
  expect(decodeFunctionData({ abi, data: chosen.data })).toMatchObject({
    functionName: "buySpecificNFT",
    args: [15n],
  });
  expect(reads.at(-1)).toEqual([
    [vault, "inInventory", 15n],
    [vault, "quoteSpecificNativeFee"],
  ]);
});
it("refuses stale, sold, unfunded and mismatched orders; displays a valid empty market", async () => {
  const { client, state } = fixture();
  const shown = await readInventory(client, market, 0);
  state.allowance = cost;
  state.oldestTokenId = 15n;
  await expect(
    checkedNftOrder(client, market, shown, undefined, false),
  ).rejects.toThrow(/已变化/);
  state.quoteSpecificNativeFee = 36n;
  await expect(
    checkedNftOrder(client, market, shown, 15n, false),
  ).rejects.toThrow(/已变化/);
  state.quoteSpecificNativeFee = 35n;
  state.inInventory = false;
  await expect(
    checkedNftOrder(client, market, shown, 15n, false),
  ).rejects.toThrow(/已变化/);
  state.inInventory = true;
  state.balanceOf = cost - 1n;
  await expect(
    checkedNftOrder(client, market, shown, 15n, false),
  ).rejects.toThrow(/余额不足/);
  state.inventoryCount = state.oldestTokenId = 0n;
  expect((await readInventory(client, market, 0)).items).toEqual([]);
  state.collection = zeroAddress;
  await expect(readInventory(client, market, 0)).rejects.toThrow(/不匹配/);
  state.collection = nft;
  state.active = undefined;
  await expect(readInventory(client, market, 0)).rejects.toThrow();
});
it("only accepts positive, losslessly parsed BNB values and rechecks the direct route before signing", async () => {
  for (const invalid of [
    "",
    "0",
    "0.0000000000000000001",
    "-2",
    "1e-6",
    "2.1.0",
    "1,234",
  ])
    expect(parseShopAmount(invalid)).toBeUndefined();
  expect(parseShopAmount(".01")).toBe(parseEther("0.01"));
  expect(parseShopAmount("0.000000000000000001")).toBe(1n);
  const { client } = fixture();
  const multicall =
    vi.fn<
      (options: Parameters<PublicClient["multicall"]>[0]) => Promise<unknown[]>
    >();
  const wrapped = { ...client, multicall } as unknown as PublicClient;
  const records = [true, false, false, 18, 0n, [30n, 30n], zeroHash];
  function pricing(out: bigint) {
    multicall
      .mockImplementationOnce((options) => client.multicall(options))
      .mockResolvedValueOnce(records)
      .mockResolvedValueOnce([[out, 120n]]);
  }
  pricing(10000n);
  const quote = await quoteToken(wrapped, market, 10n);
  expect(quote.minimum).toBe(9950n);
  for (const [request] of multicall.mock.calls)
    expect(request).toMatchObject({
      blockNumber: block,
      multicallAddress: mc,
      allowFailure: false,
    });
  expect(multicall.mock.calls[2][0].contracts[0]).toMatchObject({
    functionName: "quoteExactInputSingle",
    args: [[{ fee: 2500, currency1: token }, true, 10n, "0x"]],
  });
  pricing(9949n);
  await expect(checkedTokenOrder(wrapped, market, quote)).rejects.toThrow(
    /报价/,
  );
  pricing(9980n);
  const order = await checkedTokenOrder(wrapped, market, quote);
  expect(order).toMatchObject({
    to: "0x1906c1d672b88cd1b9ac7593301ca990f94eae07",
    value: 10n,
  });
});
