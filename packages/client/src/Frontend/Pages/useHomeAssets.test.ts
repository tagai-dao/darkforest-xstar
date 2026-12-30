import { resourceToHex } from "@latticexyz/common";
import {
  encodeValueArgs,
  getSchemaTypes,
  getValueSchema,
} from "@latticexyz/protocol-parser/internal";
import mudConfig from "contracts/mud.config";
import {
  concatHex,
  numberToHex,
  padHex,
  parseEther,
  type PublicClient,
  zeroHash,
} from "viem";
import { bsc } from "viem/chains";
import { afterEach, describe, expect, it, vi } from "vitest";

import { loadHomeAssets } from "./useHomeAssets";

const POOL = "0x375dED0C49aEb8DdD3E9DB6A4b5c84A0adD93C9F";
const TOKEN = "0x935FB3D106c259840d4abE96351867fb63123333";
const COMMUNITY = "0xfB710BE94918e999877b55003173C04375774d46";
const LOCKER = "0x0000000000000000000000000000000000000001";
const NFT = "0xD0ac6355Deb37711fBf365838c755D2BC44EB32A";
const CALCULATOR = "0x6cCEC02E7D371FED954D7D16eCb7F2f57cccF54d";
const BLOCK = 135775900n;
const HEAD = 1795662000n;
const WORLD = "0xfaD1cDDAD97113e4c0335FF5A815955c21b2ddca";
const CONFIG_TABLE =
  "0x7462646600000000000000000000000044465853746172436f6e666967000000";
const ART_TABLE =
  "0x7462646600000000000000000000000041727469666163744e46540000000000";
const BURN_TABLE =
  "0x7462646600000000000000000000000053696c7665724275726e537461747300";
const PASS_TABLE =
  "0x7462646600000000000000000000000047616d65506173734e46540000000000";
const UNUSED_ADDRESS = "0x0000000000000000000000000000000000000000";

const CIRCLE_TABLE =
  "0x74626466000000000000000000000000496e6e6572436972636c650000000000";
const FRONTIER_TABLE =
  "0x7462646600000000000000000000000053696c76657246726f6e746965720000";
const STATS_TABLE =
  "0x74626466000000000000000000000000476c6f62616c53746174730000000000";
const PLAYER = "0x0000000000000000000000000000000000000030";
const PLAYER_WITHOUT_HANDLE = "0x0000000000000000000000000000000000000040";
const PLAYER_TABLE = resourceToHex({
  type: "table",
  namespace: "df",
  name: "Player",
});
const playerSchema = getSchemaTypes(
  getValueSchema(mudConfig.namespaces.df.tables.Player),
);
const namedPlayer = encodeValueArgs(playerSchema, {
  burner: PLAYER,
  index: 1,
  createdAt: 1n,
  name: "tagai_player",
});

type Query = {
  address: string;
  functionName: string;
  args?: readonly unknown[];
};

function assetClient(
  released?: bigint,
  rewardToken = TOKEN,
  burned = parseEther("5000"),
  overrides: Record<string, unknown> = {},
) {
  const response: Record<string, unknown> = {
    getTotalStakedAmount: 1000n,
    [`${TOKEN}.symbol`]: "Starship",
    [ART_TABLE]: [PLAYER_WITHOUT_HANDLE, zeroHash, "0x"],
    market: PLAYER,
    totalBurned: 0n,
    [BURN_TABLE]: [numberToHex(burned, { size: 32 }), zeroHash, "0x"],
    decimals: 18,
    nft: NFT,
    rewardCalculator: CALCULATOR,
    getCommunityToken: rewardToken,
    getCurrentRewardRate: parseEther("100"),
    [`${PLAYER_TABLE}:${padHex(PLAYER)}`]: [
      namedPlayer.staticData,
      namedPlayer.encodedLengths,
      namedPlayer.dynamicData,
    ],
    name: "Game Pass NFT",
    [`${NFT}.symbol`]: "PASS",
    totalSupply: 1n,
    maxSupply: 100n,
    communityTokenPrice: parseEther("100000"),
    nativePrice: parseEther("0.001"),
    getShareAcc: released,
    [CONFIG_TABLE]: [
      concatHex([
        POOL,
        TOKEN,
        UNUSED_ADDRESS,
        COMMUNITY,
        UNUSED_ADDRESS,
        "0x1388",
      ]),
      zeroHash,
      "0x",
    ],
    [PASS_TABLE]: [LOCKER, zeroHash, "0x"],
    [CIRCLE_TABLE]: [numberToHex(67500, { size: 8 }), zeroHash, "0x"],
    [FRONTIER_TABLE]: ["0x05", zeroHash, "0x"],
    [STATS_TABLE]: [
      concatHex([numberToHex(11, { size: 32 }), numberToHex(8, { size: 32 })]),
      zeroHash,
      "0x",
    ],
    ...overrides,
  };
  return {
    chain: bsc,
    getBlock: vi
      .fn()
      .mockResolvedValue({ number: BLOCK, timestamp: HEAD + 120n }),
    getLogs: vi
      .fn()
      .mockRejectedValue(new Error("History must not be queried")),
    multicall: vi.fn(({ contracts }: { contracts: Query[] }) =>
      Promise.resolve(
        contracts.map(({ address, functionName, args }) => {
          const key =
            functionName === "getRecord"
              ? Array.isArray(args?.[1]) && args[1].length
                ? `${String(args[0])}:${String(args[1][0])}`
                : String(args?.[0])
              : functionName;
          const result = response[`${address}.${key}`] ?? response[key];
          return result === undefined
            ? { status: "failure" }
            : { status: "success", result };
        }),
      ),
    ),
  };
}

describe("home assets", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("pins all stages to one Multicall3 snapshot and reads community releases without logs", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn((url: string) =>
        Promise.resolve(
          url.includes("/api/rewards/")
            ? {
                ok: true,
                json: () =>
                  Promise.resolve({
                    chainId: 56,
                    world: WORLD.toLowerCase(),
                    pool: POOL.toLowerCase(),
                    token: TOKEN.toLowerCase(),
                    amount: String(parseEther("250.65")),
                    communityAmount: String(parseEther("2.45")),
                    communityStartBlock: String(BLOCK - 1n),
                    communityThroughBlock: String(BLOCK),
                    startBlock: String(BLOCK - 1n),
                    throughBlock: String(BLOCK),
                  }),
              }
            : { ok: false },
        ),
      ),
    );
    const mock = assetClient(0n, TOKEN, parseEther("4990"), {
      totalBurned: parseEther("10"),
    });
    const client = mock as unknown as PublicClient;
    const rows = [
      { address: PLAYER, score: "12000", kills: "4000", rank: 1 },
      { address: PLAYER_WITHOUT_HANDLE, score: "4000", kills: "1000", rank: 2 },
    ];
    const assets = await loadHomeAssets(
      client,
      WORLD,
      Promise.resolve({ score: rows, kills: rows }),
    );
    expect(assets.match).toMatchObject({ players: 8, maxPlanetLevel: 5 });
    expect(assets.match?.shrinkPct).toBeCloseTo(10);
    expect(assets.names).toEqual(new Map([[PLAYER, "tagai_player"]]));

    expect(assets.burnedAmount).toBe("5,000");
    expect(assets.totalRewards).toBe("250.65");
    expect(assets.rewardsUnavailable).toBe(false);
    expect(assets.nfts[0]).toMatchObject({
      address: NFT,
      mintPrice: "100,000 Starship + 0.001 BNB",
      soldOut: false,
    });
    expect(mock.getBlock).toHaveBeenCalledWith({ blockTag: "finalized" });
    expect(
      mock.multicall.mock.calls.map(([call]) =>
        call.contracts.map(({ address, functionName, args }) => [
          address,
          functionName,
          args ?? [],
        ]),
      ),
    ).toEqual([
      [
        [WORLD, "getRecord", [CONFIG_TABLE, []]],
        [WORLD, "getRecord", [PASS_TABLE, []]],
        [WORLD, "getRecord", [CIRCLE_TABLE, []]],
        [WORLD, "getRecord", [FRONTIER_TABLE, []]],
        [WORLD, "getRecord", [STATS_TABLE, []]],
        [WORLD, "getRecord", [BURN_TABLE, []]],
        [WORLD, "getRecord", [ART_TABLE, []]],
      ],
      [
        [PLAYER_WITHOUT_HANDLE, "market", []],
        [POOL, "getTotalStakedAmount", []],
        [TOKEN, "symbol", []],

        [TOKEN, "decimals", []],
        [LOCKER, "nft", []],
        [COMMUNITY, "rewardCalculator", []],
        [COMMUNITY, "getCommunityToken", []],
      ],
      [
        [PLAYER, "totalBurned", []],
        [COMMUNITY, "getShareAcc", [POOL]],
        [CALCULATOR, "getCurrentRewardRate", [COMMUNITY]],
        ...[
          "name",
          "symbol",
          "totalSupply",
          "maxSupply",
          "communityTokenPrice",
          "nativePrice",
        ].map((name) => [NFT, name, []]),
      ],
      [
        [WORLD, "getRecord", [PLAYER_TABLE, [padHex(PLAYER)]]],
        [WORLD, "getRecord", [PLAYER_TABLE, [padHex(PLAYER_WITHOUT_HANDLE)]]],
      ],
    ]);
    for (const [call] of mock.multicall.mock.calls) {
      expect(call).toMatchObject({
        multicallAddress: bsc.contracts.multicall3.address,
        blockNumber: BLOCK,
      });
    }
    expect(mock.getLogs).not.toHaveBeenCalled();
  });

  it("displays the exact World burn amount independently from the rewards API", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false }));
    const client = assetClient(0n, TOKEN, parseEther("1234.5678"));
    const assets = await loadHomeAssets(
      client as unknown as PublicClient,
      WORLD,
    );
    expect(assets.burnedAmount).toBe("1,234.5678");
    expect(assets.totalRewards).toBeUndefined();
  });

  it("distinguishes a new World from a failed or incomplete burn read", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false }));
    const assets = (record: unknown) =>
      loadHomeAssets(
        assetClient(0n, TOKEN, 0n, {
          [BURN_TABLE]: record,
        }) as unknown as PublicClient,
        WORLD,
      );
    expect((await assets(["0x", zeroHash, "0x"])).burnedAmount).toBe("0");
    expect((await assets(undefined)).burnedAmount).toBeUndefined();
    expect(
      (await assets(["0x01", zeroHash, "0x"])).burnedAmount,
    ).toBeUndefined();
  });

  it("refuses to use an empty World snapshot", async () => {
    const client = assetClient(0n, TOKEN, 0n, {
      [CONFIG_TABLE]: ["0x", zeroHash, "0x"],
    });
    await expect(
      loadHomeAssets(client as unknown as PublicClient, WORLD),
    ).rejects.toThrow("configuration");
    expect(client.multicall).toHaveBeenCalledTimes(1);
  });

  it("shows zero for the current pool before either source has accrued", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: () =>
          Promise.resolve({
            chainId: 56,
            world: WORLD.toLowerCase(),
            pool: POOL.toLowerCase(),
            token: TOKEN.toLowerCase(),
            amount: "0",
            startBlock: String(BLOCK - 1n),
            throughBlock: String(BLOCK),
          }),
      }),
    );
    const client = assetClient(0n) as unknown as PublicClient;
    expect((await loadHomeAssets(client, WORLD)).totalRewards).toBe("0");
    const credited = assetClient(1n) as unknown as PublicClient;
    const incomplete = await loadHomeAssets(credited, WORLD);
    expect(incomplete.totalRewards).toBeUndefined();
    expect(incomplete.rewardsUnavailable).toBe(true);
  });

  it("does not display a community reward amount in a different payment token", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false }));
    const mock = assetClient(parseEther("60000"), LOCKER);
    const assets = await loadHomeAssets(mock as unknown as PublicClient, WORLD);

    expect(assets.totalRewards).toBeUndefined();
    expect(assets.rewardsUnavailable).toBe(true);
    expect(
      mock.multicall.mock.calls.flatMap(([call]) => call.contracts),
    ).not.toContainEqual(
      expect.objectContaining({ functionName: "getShareAcc" }),
    );
    expect(mock.getLogs).not.toHaveBeenCalled();
  });

  it("keeps the NFT data available when rewards cannot be loaded", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false }));
    const mock = assetClient();
    const assets = await loadHomeAssets(mock as unknown as PublicClient, WORLD);

    expect(assets.totalRewards).toBeUndefined();
    expect(assets.rewardsUnavailable).toBe(true);
    expect(assets.nfts[0]?.mintPrice).toBe("100,000 Starship + 0.001 BNB");
  });

  it("does not display a partial total when the game reward API is unavailable", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false }));
    const mock = assetClient(parseEther("60000"));
    const assets = await loadHomeAssets(mock as unknown as PublicClient, WORLD);

    expect(assets.totalRewards).toBeUndefined();
    expect(assets.rewardsUnavailable).toBe(true);
  });
});
