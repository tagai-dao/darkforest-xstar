import {
  encodeAbiParameters,
  keccak256,
  parseAbiParameters,
  parseEther,
  type PublicClient,
  zeroAddress,
  zeroHash,
} from "viem";
import { readSilverPoolState } from "../Panes/silverPoolState";
import { bsc } from "viem/chains";
import { describe, expect, it, vi } from "vitest";

import {
  directBuyTransaction,
  nftPurchaseInstructions,
  parsePurchaseAmount,
  quoteHomeTokenBuy,
  tokenPurchaseInstructions,
} from "./homePurchases";

const TOKEN = "0x935FB3D106c259840d4abE96351867fb63123333";
const PUMP = "0xcd4e721Fc418f4D723C04c71e8d8EcCb75C3CD34";
const MANAGER = "0xa0FfB9c1CE1Fe56963B0321B32E7A0302114058b";
const WRAPPER = "0x3F7146D3D234Ed4C2021DE1A5B14da8754e6C577";
const BLOCK = 135775900n;

function quoteClient() {
  return {
    chain: bsc,
    getBlockNumber: vi.fn().mockResolvedValue(BLOCK),
    multicall: vi.fn(),
  };
}

describe("home purchase", () => {
  it("reads the actual pool and token on one pinned Multicall, including zero stake", async () => {
    const mock = quoteClient();
    const pool = "0x375dED0C49aEb8DdD3E9DB6A4b5c84A0adD93C9F";
    mock.multicall.mockResolvedValueOnce([0n, "Starship"]);
    expect(
      await readSilverPoolState(mock as unknown as PublicClient, pool, TOKEN),
    ).toEqual({ total: 0n, symbol: "Starship" });
    expect(mock.multicall).toHaveBeenCalledWith({
      blockNumber: BLOCK,
      multicallAddress: bsc.contracts.multicall3.address,
      allowFailure: false,
      contracts: [
        expect.objectContaining({
          address: pool,
          functionName: "getTotalStakedAmount",
        }),
        expect.objectContaining({ address: TOKEN, functionName: "symbol" }),
      ],
    });
  });

  it("accepts only a positive BNB decimal representable in wei", () => {
    expect(parsePurchaseAmount(".002")).toBe(parseEther("0.002"));
    expect(parsePurchaseAmount("0.000000000000000001")).toBe(1n);
    for (const input of [
      "",
      "0",
      "-1",
      "1e3",
      "1.0000000000000000001",
      "9".repeat(78),
    ]) {
      expect(parsePurchaseAmount(input)).toBeUndefined();
    }
  });

  it("copies the configured token or NFT address and requests confirmation", () => {
    expect(tokenPurchaseInstructions(TOKEN, parseEther("0.02"))).toContain(
      "0.02 BNB",
    );
    expect(tokenPurchaseInstructions(TOKEN, 1n)).toContain(TOKEN);
    const nft = "0xD0ac6355Deb37711fBf365838c755D2BC44EB32A";
    const instruction = nftPurchaseInstructions(
      "https://game.example",
      zeroAddress,
      nft,
      TOKEN,
    );
    expect(instruction).toContain(nft);
    expect(instruction).toContain("铸造 1 枚");
    expect(instruction).toContain("等我明确确认");
  });

  it("routes ordinary AIPRO buys through the pinned native Uniswap pool only", async () => {
    const token = "0xfA81C13f979f0dff4A40B68c4aba147fA0723333";
    const mock = quoteClient();
    mock.multicall
      .mockResolvedValueOnce([true, false, false, 18, 0n, [30n, 30n], zeroHash])
      .mockResolvedValueOnce([[1000n, 500n]]);
    const quote = await quoteHomeTokenBuy(
      mock as unknown as PublicClient,
      token,
      9n,
      true,
    );
    expect(
      mock.multicall.mock.calls.map(([request]) => [
        request.multicallAddress,
        request.blockNumber,
        request.allowFailure,
        request.contracts.map((c: any) => [c.address, c.functionName]),
      ]),
    ).toEqual([
      [
        bsc.contracts.multicall3.address,
        BLOCK,
        false,
        [
          ["0x97f35B4631F4FFBF8050B17fAd6579D6F60A289D", "createdTokens"],
          ...[
            "listed",
            "listingPending",
            "decimals",
            "bondingCurveSupply",
            "getBuyFeeRatios",
            "v4PoolId",
          ].map((f) => [token, f]),
        ],
      ],
      [
        bsc.contracts.multicall3.address,
        BLOCK,
        false,
        [
          [
            "0x95C086d7fE28AdD842ee220fef225a777474d781",
            "quoteExactInputSingle",
          ],
        ],
      ],
    ]);
    expect(directBuyTransaction(quote, 990n, 123n)).toMatchObject({
      value: 9n,
      to: "0x1906c1d672b88cd1b9ac7593301ca990f94eae07",
    });
    mock.multicall.mockResolvedValueOnce([
      true,
      false,
      false,
      18,
      0n,
      [30n, 30n],
      zeroHash,
    ]);
    await expect(
      quoteHomeTokenBuy(mock as unknown as PublicClient, TOKEN, 9n, true),
    ).rejects.toThrow("NO_EXTERNAL_POOL");
  });

  it("quotes the curve at a single block, subtracts both fees, and caps at remaining supply", async () => {
    const mock = quoteClient();
    const supply = parseEther("649999999");
    mock.multicall
      .mockResolvedValueOnce([
        true,
        false,
        false,
        18,
        supply,
        [30n, 30n],
        zeroHash,
      ])
      .mockResolvedValueOnce([parseEther("20")]);
    const result = await quoteHomeTokenBuy(
      mock as unknown as PublicClient,
      TOKEN,
      parseEther("1"),
    );
    expect(result).toEqual({ out: parseEther("1"), decimals: 18 });

    const stage = {
      multicallAddress: bsc.contracts.multicall3.address,
      blockNumber: BLOCK,
      allowFailure: false,
    };
    expect(mock.multicall.mock.calls).toMatchObject([
      [
        {
          ...stage,
          contracts: [
            { address: PUMP, functionName: "createdTokens", args: [TOKEN] },
            { address: TOKEN, functionName: "listed" },
            { address: TOKEN, functionName: "listingPending" },
            { address: TOKEN, functionName: "decimals" },
            { address: TOKEN, functionName: "bondingCurveSupply" },
            { address: TOKEN, functionName: "getBuyFeeRatios" },
            { address: TOKEN, functionName: "v4PoolId" },
          ],
        },
      ],
      [
        {
          ...stage,
          contracts: [
            {
              address: PUMP,
              functionName: "getBuyAmountByValue",
              args: [supply, parseEther("0.994")],
            },
          ],
        },
      ],
    ]);
  });

  it("verifies the token's listed pool before quoting through AgentSwap", async () => {
    const pool = {
      currency0: zeroAddress,
      currency1: TOKEN,
      hooks: zeroAddress,
      poolManager: MANAGER,
      fee: 500,
      parameters: zeroHash,
    } as const;
    const id = keccak256(
      encodeAbiParameters(
        parseAbiParameters(
          "(address currency0, address currency1, address hooks, address poolManager, uint24 fee, bytes32 parameters)",
        ),
        [pool],
      ),
    );
    const mock = quoteClient();
    const amount = parseEther("0.001");
    mock.multicall
      .mockResolvedValueOnce([true, true, false, 18, 0n, [30n, 30n], id])
      .mockResolvedValueOnce([pool])
      .mockResolvedValueOnce([20n]);

    await expect(
      quoteHomeTokenBuy(mock as unknown as PublicClient, TOKEN, amount),
    ).resolves.toEqual({ out: 20n, decimals: 18 });
    const stage = {
      blockNumber: BLOCK,
      multicallAddress: bsc.contracts.multicall3.address,
    };
    expect(mock.multicall).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        ...stage,
        contracts: expect.arrayContaining([
          expect.objectContaining({ address: TOKEN, functionName: "v4PoolId" }),
        ]),
      }),
    );
    expect(mock.multicall).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        ...stage,
        contracts: [
          expect.objectContaining({
            address: MANAGER,
            functionName: "poolIdToPoolKey",
            args: [id],
          }),
        ],
      }),
    );
    expect(mock.multicall).toHaveBeenNthCalledWith(
      3,
      expect.objectContaining({
        ...stage,
        contracts: [
          expect.objectContaining({
            address: WRAPPER,
            functionName: "quoteBuy",
            args: [TOKEN, 3, expect.any(String), amount],
          }),
        ],
      }),
    );
    mock.multicall
      .mockReset()
      .mockResolvedValueOnce([true, true, false, 18, 0n, [30n, 30n], id])
      .mockResolvedValueOnce([pool])
      .mockResolvedValueOnce([[20n, 120n]]);
    const direct = await quoteHomeTokenBuy(
      mock as unknown as PublicClient,
      TOKEN,
      amount,
      true,
    );
    expect(mock.multicall).toHaveBeenNthCalledWith(3, {
      ...stage,
      allowFailure: false,
      contracts: [
        expect.objectContaining({
          address: "0xd0737C9762912dD34c3271197E362Aa736Df0926",
          functionName: "quoteExactInputSingle",
          args: [[pool, true, amount, "0x"]],
        }),
      ],
    });
    expect(directBuyTransaction(direct, 19n, 123n).to).toBe(
      "0xd9C500DfF816a1Da21A48A732d3498Bf09dc9AEB",
    );
  });
});
