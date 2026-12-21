import { t } from "@frontend/i18n/locale";
import {
  type Address,
  encodeAbiParameters,
  decodeAbiParameters,
  formatEther,
  encodeFunctionData,
  type Hex,
  isAddressEqual,
  keccak256,
  maxUint256,
  parseAbi,
  parseAbiParameters,
  parseEther,
  type PublicClient,
  zeroAddress,
  zeroHash,
} from "viem";

import { skillEntryPath } from "./skillPack";

const TAGCLAW_SKILL =
  "https://github.com/tagai-dao/TagClaw-Website/tree/main/public/skills/tagclaw-onchain";
const PUMP_V14: Address = "0xcd4e721Fc418f4D723C04c71e8d8EcCb75C3CD34";
const AIPRO = "0xfA81C13f979f0dff4A40B68c4aba147fA0723333";
const PUMP_V15 = "0x97f35B4631F4FFBF8050B17fAd6579D6F60A289D";
const UNI_ID =
  "0x76f91d77f19a305f7d87590baf1a12abd7b3ec071550fe4cee45b1f6040835db";
const UNI_QUOTER = "0x95C086d7fE28AdD842ee220fef225a777474d781";
const UNI_ROUTER = "0x1906c1d672b88cd1b9ac7593301ca990f94eae07";
const PCS_ROUTER = "0xd9C500DfF816a1Da21A48A732d3498Bf09dc9AEB";
const CURVE_CAP = parseEther("650000000");
const MANAGER: Address = "0xa0FfB9c1CE1Fe56963B0321B32E7A0302114058b";
const QUOTER: Address = "0xd0737C9762912dD34c3271197E362Aa736Df0926";
const AGENT_SWAP: Address = "0x3F7146D3D234Ed4C2021DE1A5B14da8754e6C577";

const tokenAbi = parseAbi([
  "function listed() view returns (bool)",
  "function listingPending() view returns (bool)",
  "function bondingCurveSupply() view returns (uint256)",
  "function getBuyFeeRatios() view returns (uint256, uint256)",
  "function v4PoolId() view returns (bytes32)",
  "function decimals() view returns (uint8)",
]);

const pumpAbi = parseAbi([
  "function createdTokens(address token) view returns (bool)",
  "function getBuyAmountByValue(uint256 supply, uint256 value) view returns (uint256)",
]);

const poolKeyFields =
  "address currency0, address currency1, address hooks, address poolManager, uint24 fee, bytes32 parameters";
const poolKeyAbi = parseAbi([
  `function poolIdToPoolKey(bytes32 id) view returns ((${poolKeyFields}))`,
]);
const poolKeyParams = parseAbiParameters(`(${poolKeyFields})`);
const uniFields =
  "address currency0, address currency1, uint24 fee, int24 tickSpacing, address hooks";
type DirectRoute = {
  router: Address;
  key: Hex;
  token: Address;
  amount: bigint;
};
type Quote = { out: bigint; decimals: number; route?: DirectRoute };

// Both routers use EXACT_IN_SINGLE, SETTLE_ALL (native BNB), TAKE_ALL.
export function directBuyTransaction(
  quote: Quote,
  minimum: bigint,
  deadline: bigint,
) {
  const route = quote.route;
  if (!route || minimum <= 0n || minimum > quote.out || deadline <= 0n)
    throw new Error("Invalid direct buy");
  const { router, key, token, amount } = route;
  const fields = router === UNI_ROUTER ? uniFields : poolKeyFields;
  const [pool] = decodeAbiParameters(parseAbiParameters(`(${fields})`), key);
  const swap = encodeAbiParameters(
    parseAbiParameters(`((${fields}),bool,uint128,uint128,bytes)`),
    [[pool, true, amount, minimum, "0x"]],
  );
  const actions = encodeAbiParameters(parseAbiParameters("bytes,bytes[]"), [
    "0x060c0f",
    [
      swap,
      encodeAbiParameters(parseAbiParameters("address,uint256"), [
        zeroAddress,
        amount,
      ]),
      encodeAbiParameters(parseAbiParameters("address,uint256"), [
        token,
        minimum,
      ]),
    ],
  ]);
  return {
    to: router,
    value: amount,
    data: encodeFunctionData({
      abi: parseAbi(["function execute(bytes,bytes[],uint256) payable"]),
      functionName: "execute",
      args: ["0x10", [actions], deadline],
    }),
  };
}

const swapSourceParams = parseAbiParameters(
  `(address quoter, (${poolKeyFields}) pool)`,
);
const swapAbi = parseAbi([
  "function quoteBuy(address token, uint8 sourceType, bytes sourceData, uint256 amount) returns (uint256)",
]);

export function parsePurchaseAmount(value: string): bigint | undefined {
  const text = value.trim();
  if (!/^(?:\d{1,78}(?:\.\d{0,18})?|\.\d{1,18})$/.test(text)) return undefined;
  const wei = parseEther(text);
  return wei > 0n && wei <= maxUint256 ? wei : undefined;
}

/** TagClaw's curve or AgentSwap quote for the current game token on BSC. */
export async function quoteHomeTokenBuy(
  publicClient: PublicClient,
  token: Address,
  amount: bigint,
  ordinary = false,
): Promise<Quote> {
  const pump = isAddressEqual(token, AIPRO) ? PUMP_V15 : PUMP_V14;
  const multicall = publicClient.chain?.contracts?.multicall3;
  if (
    publicClient.chain?.id !== 56 ||
    multicall?.address.toLowerCase() !==
      "0xca11bde05977b3631167028862be2a173976ca11"
  ) {
    throw new Error("BSC Multicall3 is required");
  }
  const blockNumber = await publicClient.getBlockNumber({ cacheTime: 0 });
  if (BigInt(multicall.blockCreated ?? 0) > blockNumber) {
    throw new Error("Multicall3 is unavailable at the current block");
  }
  const snapshot = {
    blockNumber,
    multicallAddress: multicall.address,
    allowFailure: false,
  } as const;
  const [
    registered,
    listed,
    pending,
    decimals,
    supply,
    [platformFee, referralFee],
    poolId,
  ] = await publicClient.multicall({
    ...snapshot,
    contracts: [
      {
        address: pump,
        abi: pumpAbi,
        functionName: "createdTokens",
        args: [token],
      },
      { address: token, abi: tokenAbi, functionName: "listed" },
      { address: token, abi: tokenAbi, functionName: "listingPending" },
      { address: token, abi: tokenAbi, functionName: "decimals" },
      { address: token, abi: tokenAbi, functionName: "bondingCurveSupply" },
      { address: token, abi: tokenAbi, functionName: "getBuyFeeRatios" },
      { address: token, abi: tokenAbi, functionName: "v4PoolId" },
    ],
  });
  if (!registered || pending) throw new Error("Token market unavailable");

  if (ordinary && !listed) {
    if (!isAddressEqual(token, AIPRO)) throw new Error("NO_EXTERNAL_POOL");
    const pool = {
      currency0: zeroAddress,
      currency1: token,
      fee: 2500,
      tickSpacing: 25,
      hooks: zeroAddress,
    } as const;
    const key = encodeAbiParameters(parseAbiParameters(`(${uniFields})`), [
      pool,
    ]);
    if (keccak256(key) !== UNI_ID) throw new Error("Unexpected Uniswap pool");
    const [[out]] = await publicClient.multicall({
      ...snapshot,
      contracts: [
        {
          address: UNI_QUOTER,
          abi: parseAbi([
            `function quoteExactInputSingle(((${uniFields}),bool,uint128,bytes)) returns (uint256,uint256)`,
          ]),
          functionName: "quoteExactInputSingle",
          args: [[pool, true, amount, "0x"]],
        },
      ],
    });
    if (out <= 0n) throw new Error("Empty quote");
    return { out, decimals, route: { router: UNI_ROUTER, key, token, amount } };
  }
  if (!listed) {
    if (platformFee + referralFee >= 10_000n || supply >= CURVE_CAP) {
      throw new Error("Invalid curve state");
    }
    const net =
      amount -
      (amount * platformFee) / 10_000n -
      (amount * referralFee) / 10_000n;
    const [out] = await publicClient.multicall({
      ...snapshot,
      contracts: [
        {
          address: pump,
          abi: pumpAbi,
          functionName: "getBuyAmountByValue",
          args: [supply, net],
        },
      ],
    });
    const remaining = CURVE_CAP - supply;
    return { out: out < remaining ? out : remaining, decimals };
  }

  if (poolId === zeroHash) throw new Error("Missing token pool");

  const [pool] = await publicClient.multicall({
    ...snapshot,
    contracts: [
      {
        address: MANAGER,
        abi: poolKeyAbi,
        functionName: "poolIdToPoolKey",
        args: [poolId],
      },
    ],
  });
  if (
    !isAddressEqual(pool.currency0, zeroAddress) ||
    !isAddressEqual(pool.currency1, token) ||
    !isAddressEqual(pool.poolManager, MANAGER) ||
    keccak256(encodeAbiParameters(poolKeyParams, [pool])) !== poolId
  ) {
    throw new Error("Token pool does not match the configured market");
  }

  if (ordinary) {
    const [[out]] = await publicClient.multicall({
      ...snapshot,
      contracts: [
        {
          address: QUOTER,
          abi: parseAbi([
            `function quoteExactInputSingle(((${poolKeyFields}),bool,uint128,bytes)) returns (uint256,uint256)`,
          ]),
          functionName: "quoteExactInputSingle",
          args: [[pool, true, amount, "0x"]],
        },
      ],
    });
    if (out <= 0n) throw new Error("Empty quote");
    return {
      out,
      decimals,
      route: {
        router: PCS_ROUTER,
        key: encodeAbiParameters(poolKeyParams, [pool]),
        token,
        amount,
      },
    };
  }
  // quoteBuy (non-view) is executed during eth_call on the same snapshot.
  const [out] = await publicClient.multicall({
    ...snapshot,
    contracts: [
      {
        address: AGENT_SWAP,
        abi: swapAbi,
        functionName: "quoteBuy",
        args: [
          token,
          3,
          encodeAbiParameters(swapSourceParams, [{ quoter: QUOTER, pool }]),
          amount,
        ],
      },
    ],
  });
  return { out, decimals };
}

export function tokenPurchaseInstructions(
  token: Address,
  amount: bigint,
  ordinary = false,
) {
  return [
    ordinary
      ? t(
          "请用我授权的普通 BSC 钱包以 {0} BNB 购买游戏代币。运行游戏 Skill 的 direct-buy.mjs，已上市时使用官方池，内盘仅 AIPRO 可走指定 Uniswap V4 池。",
          formatEther(amount),
        )
      : t(
          "请用我已登录的 Binance Agentic Wallet 在 BNB Smart Chain（56）上，用 {0} BNB 购买 Dark Forest Punk 的游戏代币。",
          formatEther(amount),
        ),
    t("代币合约：{0}", token),
    ...(ordinary
      ? []
      : [
          t(
            "请按 TagClaw 链上交易说明确认市场并获取最新报价：{0}",
            TAGCLAW_SKILL,
          ),
        ]),
    t("先展示预计到账、最少到账、费用与交易预览，等我明确确认后再提交。"),
  ].join("\n");
}

export function nftPurchaseInstructions(
  site: string,
  world: string,
  nft: Address,
  paymentToken: Address | undefined,
) {
  return [
    t(
      "请在 BSC 上获取一枚游戏 NFT。Binance Agent Wallet 优先铸造 1 枚，无法铸造或其他钱包则查询 Nutbox NFT AMM。",
    ),
    t("游戏说明：{0}", new URL(skillEntryPath, site).href),
    t("世界合约：{0}", world),
    t("当前 Game Pass NFT 合约：{0}", nft),
    ...(paymentToken ? [t("游戏支付代币：{0}", paymentToken)] : []),
    t(
      "请运行游戏 Skill 的 nft-plan.mjs，核对 NFT、库存和报价，等我明确确认后再执行购买。质押需另行确认。",
    ),
  ].join("\n");
}
