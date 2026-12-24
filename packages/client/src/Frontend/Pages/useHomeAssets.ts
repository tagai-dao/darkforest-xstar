import { formatWholeToken, getInnerCircleShrinkPercent } from "@df/gamelogic";
import { t } from "@frontend/i18n/locale";
import { resourceToHex } from "@latticexyz/common";
import {
  decodeValueArgs,
  getSchemaTypes,
  getValueSchema,
} from "@latticexyz/protocol-parser/internal";
import { getNetworkConfig } from "@mud/getNetworkConfig";
import { useMUD } from "@mud/MUDContext";
import mudConfig from "contracts/mud.config";
import { useEffect, useState } from "react";
import {
  type Abi,
  type Address,
  formatUnits,
  getAddress,
  type Hex,
  isAddress,
  padHex,
  parseAbi,
  type PublicClient,
  sliceHex,
  zeroAddress,
} from "viem";

import { fetchHomeBoards, type HomeBoards } from "./homeLeaderboard";
import { fetchPoolRewards } from "./homePoolRewards";

const worldAbi = parseAbi([
  "function getRecord(bytes32 tableId, bytes32[] keyTuple) view returns (bytes, bytes32, bytes)",
]);
const WORLD_TABLES = {
  config: "DFXStarConfig",
  pass: "GamePassNFT",
  circle: "InnerCircle",
  frontier: "SilverFrontier",
  stats: "GlobalStats",
  burn: "SilverBurnStats",
  artifact: "ArtifactNFT",
} as const;

const communityAbi = parseAbi([
  "function rewardCalculator() view returns (address)",
  "function getCommunityToken() view returns (address)",
]);

const calculatorAbi = parseAbi([
  "function getCurrentRewardRate(address community) view returns (uint256)",
  "function calculateReward(address community, uint256 start, uint256 end) view returns (uint256)",
]);

const poolAbi = parseAbi([
  "function getTotalStakedAmount() view returns (uint256)",
]);

const erc20Abi = parseAbi([
  "function symbol() view returns (string)",

  "function decimals() view returns (uint8)",
]);

const nftAbi = parseAbi([
  "function name() view returns (string)",
  "function symbol() view returns (string)",
  "function totalSupply() view returns (uint256)",
  "function maxSupply() view returns (uint256)",
  "function communityTokenPrice() view returns (uint256)",
  "function nativePrice() view returns (uint256)",
]);

const lockerAbi = parseAbi(["function nft() view returns (address)"]);
const playerTable = resourceToHex({
  type: "table",
  namespace: "df",
  name: "Player",
});
const playerSchema = getSchemaTypes(
  getValueSchema(mudConfig.namespaces.df.tables.Player),
);
export type PoolRow = {
  address: string;
  label: string;
  totalStaked: string;
  hourlyReward?: string;
};

export type NftRow = {
  label: string;
  symbol?: string;
  address: Address;
  mintPrice?: string;
  soldOut: boolean;
  minted?: string;
  maxSupply?: string;
};

export type HomeAssets = {
  pools: PoolRow[];
  poolNote: string;
  tokenSymbol: string;
  tokenAddress?: Address;
  /** 本局买银和神器交易累计销毁，展示用。 */
  burnedAmount?: string;
  /** TagAI / 行情价文案。 */
  tokenPrice?: string;
  /** 完全稀释市值（FDV）文案。 */
  tokenFdv?: string;
  nfts: NftRow[];
  totalRewards?: string;
  rewardsUnavailable?: boolean;
  match?: { players?: number; maxPlanetLevel?: number; shrinkPct?: number };
  boards?: HomeBoards;
  names?: ReadonlyMap<string, string>;
};

const EMPTY: HomeAssets = {
  pools: [],
  poolNote: t("正在读取矿池"),
  tokenSymbol: "AIPRO",
  nfts: [],
};

function configured(value: string | undefined): Address | undefined {
  if (!value || !isAddress(value) || value.toLowerCase() === zeroAddress) {
    return undefined;
  }
  return value;
}

function grouped(value: bigint | string): string {
  return value.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

/**
 * 矿池质押与 PlayerScore 一样是「展示 × 1000」的链上单位。
 * 不要用 formatWholeToken（默认 18 位），94899 分会显示成 0。
 */
function formatScoreStake(raw: bigint): string {
  return grouped(raw / 1000n);
}

/** 首页矿池等读数的刷新间隔。 */
const HOME_ASSETS_POLL_MS = 30_000;

function formatUsd(n: number): string {
  if (!Number.isFinite(n)) return t("未接入");
  if (n >= 1_000_000_000) return `$${(n / 1_000_000_000).toFixed(2)}B`;
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `$${(n / 1_000).toFixed(2)}K`;
  if (n >= 1) return `$${n.toFixed(2)}`;
  if (n >= 0.0001) return `$${n.toFixed(4)}`;
  return `$${n.toExponential(2)}`;
}

function formatPriceUsd(n: number): string {
  if (!Number.isFinite(n)) return t("价格未接入");
  if (n >= 1) return `$${n.toFixed(4)}`;
  if (n >= 0.0001) return `$${n.toFixed(6)}`;
  return `$${n.toExponential(2)}`;
}

type TagAiQuote = { price?: string; fdv?: string };

/** Binance Web3 公开行情：价格 + FDV（USD）。 */
async function fetchTagAiQuote(token: Address): Promise<TagAiQuote> {
  try {
    const url =
      "https://web3.binance.com/bapi/defi/v4/public/wallet-direct/buw/wallet/market/token/dynamic/info/ai" +
      `?chainId=56&contractAddress=${token}`;
    const response = await fetch(url, {
      headers: {
        "User-Agent": "binance-web3/1.1",
        "Accept-Encoding": "identity",
      },
    });
    if (!response.ok) return {};
    const body = (await response.json()) as {
      data?: { price?: string; fdv?: string };
    };
    const priceRaw = body.data?.price;
    const fdvRaw = body.data?.fdv;
    const priceN = priceRaw !== undefined ? Number(priceRaw) : NaN;
    const fdvN = fdvRaw !== undefined ? Number(fdvRaw) : NaN;
    return {
      price: Number.isFinite(priceN) ? formatPriceUsd(priceN) : undefined,
      fdv: Number.isFinite(fdvN) ? formatUsd(fdvN) : undefined,
    };
  } catch {
    return {};
  }
}

type AssetRead = {
  slot: string;
  address: Address;
  abi: Abi;
  functionName: string;
  args?: readonly unknown[];
};

async function readAssetStage(
  publicClient: PublicClient,
  blockNumber: bigint,
  reads: AssetRead[],
) {
  if (!reads.length) return new Map<string, unknown>();
  const multicall = publicClient.chain?.contracts?.multicall3;
  if (!multicall || BigInt(multicall.blockCreated ?? 0) > blockNumber) {
    throw new Error("Multicall3 is unavailable for the current chain snapshot");
  }
  const results = await publicClient.multicall({
    blockNumber,
    multicallAddress: multicall.address,
    allowFailure: true,
    batchSize: 8192,
    contracts: reads.map(({ address, abi, functionName, args }) => ({
      address,
      abi,
      functionName,
      args,
    })),
  });
  return new Map(
    reads.map(({ slot }, index) => {
      const result = results[index];
      return [slot, result?.status === "success" ? result.result : undefined];
    }),
  );
}

function packedAddress(data: Hex, offset: number) {
  if (data.length < (offset + 20) * 2 + 2) return undefined;
  return configured(getAddress(sliceHex(data, offset, offset + 20)));
}

function packedNumber(data: Hex | undefined, offset: number, size: number) {
  if (!data || data.length < (offset + size) * 2 + 2) return undefined;
  return Number(BigInt(sliceHex(data, offset, offset + size)));
}

/** 从 World 的 Player 记录里取出已注册玩家的链上名字。 */
function playerNameFromRecord(record: unknown) {
  if (!Array.isArray(record) || record.length < 3) return;
  try {
    const { index, name } = decodeValueArgs(playerSchema, {
      staticData: record[0] as Hex,
      encodedLengths: record[1] as Hex,
      dynamicData: record[2] as Hex,
    });
    if (!index || typeof name !== "string") return;
    const trimmed = name.trim();
    return trimmed || undefined;
  } catch {
    return;
  }
}

export async function loadHomeAssets(
  publicClient: PublicClient,
  worldAddress: Address,
  boardPromise?: Promise<HomeBoards>,
  onMetadata?: (assets: HomeAssets) => void,
): Promise<HomeAssets> {
  const { number: blockNumber, timestamp } = await publicClient.getBlock({
    blockTag: "finalized",
  });
  const records = await readAssetStage(
    publicClient,
    blockNumber,
    Object.entries(WORLD_TABLES).map(([slot, name]) => ({
      slot,
      address: worldAddress,
      abi: worldAbi,
      functionName: "getRecord",
      args: [resourceToHex({ type: "table", namespace: "df", name }), []],
    })),
  );
  const staticRecord = (slot: keyof typeof WORLD_TABLES) =>
    (records.get(slot) as [Hex, Hex, Hex] | undefined)?.[0];
  const config = staticRecord("config");
  const pass = staticRecord("pass");
  if (!config || config.length < 162 || !pass || pass.length < 42)
    throw new Error("World asset configuration could not be read");

  const scorePool = packedAddress(config, 0);
  const paymentToken = packedAddress(config, 20);
  const community = packedAddress(config, 60);
  const chainId = publicClient.chain?.id;
  const poolRewards =
    chainId && scorePool && paymentToken
      ? fetchPoolRewards({
          chainId,
          world: worldAddress,
          pool: scorePool,
          token: paymentToken,
        })
      : undefined;
  const passAddress = packedAddress(pass, 0);
  const radius = packedNumber(staticRecord("circle"), 0, 8);
  const match = {
    players: packedNumber(staticRecord("stats"), 32, 32),
    maxPlanetLevel: packedNumber(staticRecord("frontier"), 0, 1),
    shrinkPct:
      radius === undefined ? undefined : getInnerCircleShrinkPercent(radius),
  };
  const next: HomeAssets = {
    pools: [],
    poolNote: scorePool ? "" : t("分数池还没接到这局里"),
    tokenSymbol: "AIPRO",
    tokenAddress: paymentToken,
    match,
    nfts: [],
  };

  const quotePromise: Promise<TagAiQuote> =
    paymentToken && publicClient.chain?.id === 56
      ? fetchTagAiQuote(paymentToken)
      : Promise.resolve({});

  const round1: AssetRead[] = [];
  const artifactRecord = staticRecord("artifact");
  const collection = artifactRecord && packedAddress(artifactRecord, 0);
  const marketAbi = parseAbi([
    "function market() view returns(address)",
    "function totalBurned() view returns(uint256)",
  ]);
  if (collection)
    round1.push({
      slot: "market",
      address: collection,
      abi: marketAbi,
      functionName: "market",
    });
  if (scorePool) {
    round1.push({
      slot: "stake",
      address: scorePool,
      abi: poolAbi,
      functionName: "getTotalStakedAmount",
    });
  }
  if (paymentToken) {
    round1.push(
      {
        slot: "symbol",
        address: paymentToken,
        abi: erc20Abi,
        functionName: "symbol",
      },
      {
        slot: "decimals",
        address: paymentToken,
        abi: erc20Abi,
        functionName: "decimals",
      },
    );
  }
  if (passAddress) {
    round1.push({
      slot: "lockerNft",
      address: passAddress,
      abi: lockerAbi,
      functionName: "nft",
    });
  }
  if (community) {
    round1.push(
      {
        slot: "calculator",
        address: community,
        abi: communityAbi,
        functionName: "rewardCalculator",
      },
      {
        slot: "rewardToken",
        address: community,
        abi: communityAbi,
        functionName: "getCommunityToken",
      },
    );
  }

  const first = await readAssetStage(publicClient, blockNumber, round1);
  const stake = first.get("stake") as bigint | undefined;
  const symbol = first.get("symbol") as string | undefined;
  const rawBurn = staticRecord("burn");
  let burn: bigint | undefined;
  if (rawBurn === "0x") burn = 0n;
  else if (rawBurn?.length === 66) burn = BigInt(rawBurn);
  const decimals = first.get("decimals") as number | undefined;
  const rewardToken = configured(
    first.get("rewardToken") as Address | undefined,
  );
  const passNft = configured(first.get("lockerNft") as Address | undefined);
  const calculator = configured(first.get("calculator") as Address | undefined);
  const sameToken =
    paymentToken && rewardToken?.toLowerCase() === paymentToken.toLowerCase();

  if (scorePool) {
    next.pools = [
      {
        address: scorePool,
        label: t("DFXStar 分数池"),
        totalStaked:
          stake !== undefined ? formatScoreStake(stake) : t("读不到"),
      },
    ];
  }
  if (symbol) next.tokenSymbol = symbol;
  const round2: AssetRead[] = [];
  const market = configured(first.get("market") as Address | undefined);
  if (market)
    round2.push({
      slot: "marketBurn",
      address: market,
      abi: marketAbi,
      functionName: "totalBurned",
    });
  if (calculator && community && sameToken) {
    round2.push({
      slot: "rate",
      address: calculator,
      abi: calculatorAbi,
      functionName: "getCurrentRewardRate",
      args: [community],
    });
    const rewardHead = timestamp - (timestamp % 3600n);
    round2.push({
      slot: "released",
      address: calculator,
      abi: calculatorAbi,
      functionName: "calculateReward",
      args: [community, 0n, rewardHead],
    });
  }
  if (passNft) {
    for (const functionName of [
      "name",
      "symbol",
      "totalSupply",
      "maxSupply",
      "communityTokenPrice",
      "nativePrice",
    ]) {
      round2.push({
        slot: functionName,
        address: passNft,
        abi: nftAbi,
        functionName,
      });
    }
  }

  const second = await readAssetStage(publicClient, blockNumber, round2);
  const marketBurn = second.get("marketBurn") as bigint | undefined;
  if (
    burn !== undefined &&
    decimals !== undefined &&
    symbol &&
    (artifactRecord === "0x" || marketBurn !== undefined)
  ) {
    next.burnedAmount = formatUnits(
      burn + (marketBurn ?? 0n),
      decimals,
    ).replace(/^\d+/, grouped);
  }
  const rate = second.get("rate") as bigint | undefined;
  if (rate !== undefined && decimals !== undefined && next.pools[0]) {
    next.pools[0].hourlyReward = t(
      "{0} / 小时",
      formatWholeToken(rate, decimals),
    );
  }
  if (passNft) {
    const minted = second.get("totalSupply") as bigint | undefined;
    const maxSupply = second.get("maxSupply") as bigint | undefined;
    const tokenPrice = second.get("communityTokenPrice") as bigint | undefined;
    const nativePrice = second.get("nativePrice") as bigint | undefined;
    const native = publicClient.chain?.nativeCurrency;
    const mintPrice =
      tokenPrice === undefined ||
      nativePrice === undefined ||
      decimals === undefined ||
      !native
        ? undefined
        : `${formatUnits(tokenPrice, decimals).replace(/^\d+/, grouped)} ${next.tokenSymbol} + ${formatUnits(nativePrice, native.decimals)} ${native.symbol}`;

    next.nfts.push({
      label: (second.get("name") as string | undefined) ?? "Game Pass NFT",
      symbol: second.get("symbol") as string | undefined,
      address: passNft,
      minted: minted !== undefined ? grouped(minted) : undefined,
      maxSupply: maxSupply !== undefined ? grouped(maxSupply) : undefined,
      soldOut:
        minted !== undefined &&
        maxSupply !== undefined &&
        maxSupply > 0n &&
        minted >= maxSupply,
      mintPrice,
    });
  }

  const released = second.get("released") as bigint | undefined;
  onMetadata?.({ ...next });

  const indexed = await poolRewards;
  // Empty-pool purchases enter the community release schedule. Only the
  // current DFX pool's InjectedRewards events contribute to indexed.amount.
  if (indexed && released !== undefined && decimals !== undefined) {
    next.totalRewards = formatUnits(
      released + indexed.amount,
      decimals,
    ).replace(/^\d+/, grouped);
  }
  next.rewardsUnavailable = next.totalRewards === undefined;
  onMetadata?.({ ...next });

  const boards = await boardPromise;
  const boardAddresses = new Set(
    [...(boards?.score ?? []), ...(boards?.kills ?? [])]
      .map(({ address }) => address.toLowerCase())
      .filter((address): address is Address => isAddress(address)),
  );
  // 排行榜显示出生时写入的链上角色名，也就是 TagAI 公开用户名。
  const nameReads: AssetRead[] = [...boardAddresses].map((address) => ({
    slot: address,
    address: worldAddress,
    abi: worldAbi,
    functionName: "getRecord",
    args: [playerTable, [padHex(address)]],
  }));
  const nameResults = await readAssetStage(
    publicClient,
    blockNumber,
    nameReads,
  ).catch(() => undefined);
  const names = new Map<string, string>();
  for (const address of boardAddresses) {
    const name = playerNameFromRecord(nameResults?.get(address));
    if (name) names.set(address, name);
  }
  next.boards = boards;
  next.names = names;

  const quote = await quotePromise;
  next.tokenPrice = quote.price ?? (paymentToken ? t("价格未接入") : undefined);
  next.tokenFdv = quote.fdv ?? (paymentToken ? t("未接入") : undefined);
  return next;
}

export function useHomeAssets(enabled: boolean): HomeAssets {
  const {
    network: { publicClient },
  } = useMUD();
  const { worldAddress } = getNetworkConfig();
  const [assets, setAssets] = useState<HomeAssets>(EMPTY);

  useEffect(() => {
    if (!enabled) return;
    setAssets(EMPTY);
    let stopped = false;
    let inFlight = false;
    const boardPromise = fetchHomeBoards();

    const refresh = () => {
      if (inFlight) return;
      inFlight = true;
      void loadHomeAssets(
        publicClient,
        getAddress(worldAddress),
        boardPromise,
        (metadata) => {
          if (stopped) return;
          setAssets((previous) => ({
            ...metadata,
            boards: previous.boards,
            names: previous.names,
            totalRewards:
              metadata.totalRewards ??
              (!metadata.rewardsUnavailable &&
              previous.tokenAddress === metadata.tokenAddress &&
              previous.pools[0]?.address === metadata.pools[0]?.address
                ? previous.totalRewards
                : undefined),
          }));
        },
      )
        .then((next) => {
          if (!stopped) setAssets(next);
        })
        .catch(async () => {
          const boards = await boardPromise;
          if (!stopped) {
            setAssets({
              ...EMPTY,
              boards,
              poolNote: t("链上暂时读不到"),
              rewardsUnavailable: true,
            });
          }
        })
        .finally(() => {
          inFlight = false;
        });
    };

    refresh();
    const timer = window.setInterval(refresh, HOME_ASSETS_POLL_MS);

    return () => {
      stopped = true;
      window.clearInterval(timer);
    };
  }, [enabled, publicClient, worldAddress]);

  return assets;
}
