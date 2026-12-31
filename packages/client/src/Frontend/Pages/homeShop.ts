import {
  nativeBalance,
  verifiedMulticall,
  worldRecord,
} from "@backend/BrowserWallet/worldSnapshot";
import { t } from "@frontend/i18n/locale";
import {
  type Address,
  encodeFunctionData,
  getAddress,
  isAddressEqual,
  maxUint128,
  parseAbi,
  parseEther,
  type PublicClient,
  sliceHex,
  zeroAddress,
} from "viem";
import { bsc } from "viem/chains";

import { directBuyTransaction, quoteHomeTokenBuy } from "./homePurchases";

export const inventoryPageSize = 8;
export type ShopAccount = {
  world: Address;
  token: Address;
  player?: Address;
};
export type NftMarket = ShopAccount & { nft: Address };
const erc20 = parseAbi([
  "function balanceOf(address) view returns (uint256)",
  "function decimals() view returns (uint8)",
  "function allowance(address,address) view returns (uint256)",
  "function approve(address,uint256) returns (bool)",
]);
const collectionAbi = parseAbi([
  "function nft() view returns (address)",
  "function ammVault() view returns (address)",
  "function tokensOfOwner(address,uint256,uint256) view returns (uint256[])",
  "function tokenURI(uint256) view returns (string)",
]);
const vaultAbi = parseAbi([
  "function active() view returns (bool)",
  "function collection() view returns (address)",
  "function communityToken() view returns (address)",
  "function tokensPerNFT() view returns (uint256)",
  "function inventoryCount() view returns (uint256)",
  "function oldestTokenId() view returns (uint256)",
  "function inInventory(uint256) view returns (bool)",
  "function quoteNormalNativeFee() view returns (uint256)",
  "function quoteSpecificNativeFee() view returns (uint256)",
  "function quotePlatformNativeFee() view returns (uint256)",
  "function buyNextNFT() payable returns (uint256)",
  "function buySpecificNFT(uint256) payable",
]);

export function parseShopAmount(input: string) {
  if (!/^(?:\d{1,21}(?:\.\d{0,18})?|\.\d{1,18})$/.test(input)) return;
  const amount = parseEther(input);
  if (amount > 0n && amount <= maxUint128) return amount;
}

async function snapshot(client: PublicClient, market: ShopAccount) {
  if (client.chain?.id !== bsc.id) throw Error(t("仅支持 BSC 主网购买"));
  const { number, timestamp } = await client.getBlock({ blockTag: "latest" });
  const fixed = await verifiedMulticall(client, number);
  const { token, world, player } = market;
  const [[config], balance, tokenBalance] = await client.multicall({
    ...fixed,
    contracts: [
      worldRecord(world, "DFXStarConfig"),
      nativeBalance(player ?? zeroAddress),
      {
        address: token,
        abi: erc20,
        functionName: "balanceOf",
        args: [player ?? zeroAddress],
      },
    ],
  });
  if (
    config.length !== 206 ||
    token === zeroAddress ||
    !isAddressEqual(getAddress(sliceHex(config, 20, 40)), token)
  )
    throw Error(t("本局代币已变化，请刷新页面"));
  return {
    fixed,
    timestamp,
    balance: player ? balance : undefined,
    tokenBalance: player ? tokenBalance : undefined,
  };
}

export async function quoteToken(
  client: PublicClient,
  market: ShopAccount,
  amount: bigint,
) {
  if (amount <= 0n || amount > maxUint128)
    throw Error(t("请输入有效的 BNB 金额"));
  const { fixed, timestamp, balance, tokenBalance } = await snapshot(
    client,
    market,
  );
  // Always route a lobby order through the direct BNB pool, including Privy orders.
  const quote = await quoteHomeTokenBuy(
    client,
    market.token,
    amount,
    true,
    fixed.blockNumber,
  );
  const minimum = (quote.out * 995n) / 1000n;
  if (!quote.route || minimum <= 0n || minimum > maxUint128)
    throw Error(t("当前金额无法成交，请调整金额"));
  return {
    ...quote,
    route: quote.route,
    minimum,
    balance,
    tokenBalance,
    quotedAt: timestamp,
    deadline: timestamp + 300n,
  };
}
export type TokenQuote = Awaited<ReturnType<typeof quoteToken>>;

export async function checkedTokenOrder(
  client: PublicClient,
  market: ShopAccount,
  quote: TokenQuote,
) {
  const next = await quoteToken(client, market, quote.route.amount);
  if (
    next.route.router !== quote.route.router ||
    next.route.key !== quote.route.key ||
    next.decimals !== quote.decimals ||
    next.out < quote.minimum ||
    next.quotedAt >= quote.deadline
  )
    throw Error(t("代币报价或交易池已变化，请刷新报价"));
  if (next.balance === undefined || next.balance <= quote.route.amount)
    throw Error(t("主钱包 BNB 不足，请预留 Gas"));
  return directBuyTransaction(next, quote.minimum, quote.deadline);
}

async function readVault(client: PublicClient, market: NftMarket) {
  const { world, token, nft, player } = market;
  const { fixed, balance, tokenBalance } = await snapshot(client, market);
  const [[pass], vault, decimals] = await client.multicall({
    ...fixed,
    contracts: [
      worldRecord(world, "GamePassNFT"),
      { address: nft, abi: collectionAbi, functionName: "ammVault" },
      { address: token, abi: erc20, functionName: "decimals" },
    ],
  });
  if (pass.length !== 42 || BigInt(pass) === 0n || vault === zeroAddress)
    throw Error(t("暂未配置 NFT AMM"));
  const read = { address: vault, abi: vaultAbi } as const;
  const [bound, collection, payment, active, count, head, cost, allowance] =
    await client.multicall({
      ...fixed,
      contracts: [
        { address: getAddress(pass), abi: collectionAbi, functionName: "nft" },
        { ...read, functionName: "collection" },
        { ...read, functionName: "communityToken" },
        { ...read, functionName: "active" },
        { ...read, functionName: "inventoryCount" },
        { ...read, functionName: "oldestTokenId" },
        { ...read, functionName: "tokensPerNFT" },
        {
          address: token,
          abi: erc20,
          functionName: "allowance",
          args: [player ?? zeroAddress, vault],
        },
      ],
    });
  if (
    !isAddressEqual(bound, nft) ||
    !isAddressEqual(collection, nft) ||
    !isAddressEqual(payment, token) ||
    !cost
  )
    throw Error(t("本局 NFT 与 AMM 配置不匹配"));
  if (!active) throw Error(t("NFT AMM 尚未开放交易"));
  if ((count === 0n) !== (head === 0n))
    throw Error(t("NFT 库存已变化，请刷新"));
  return {
    fixed,
    vault,
    decimals,
    head,
    count,
    cost,
    allowance,
    balance,
    tokenBalance,
  };
}

export async function readInventory(
  client: PublicClient,
  market: NftMarket,
  page: number,
) {
  const state = await readVault(client, market);
  const { fixed, vault, count, head } = state;
  const offset = BigInt(page * inventoryPageSize);
  const items: { id: bigint; uri?: string }[] = [];
  if (!count) return { ...state, items, fees: undefined };
  if (offset < 0n || offset >= count) throw Error(t("NFT 库存已变化，请刷新"));
  const read = { address: vault, abi: vaultAbi } as const;
  const [normal, specific, platform, ids] = await client.multicall({
    ...fixed,
    contracts: [
      { ...read, functionName: "quoteNormalNativeFee" },
      { ...read, functionName: "quoteSpecificNativeFee" },
      { ...read, functionName: "quotePlatformNativeFee" },
      {
        address: market.nft,
        abi: collectionAbi,
        functionName: "tokensOfOwner",
        args: [vault, offset, BigInt(inventoryPageSize)],
      },
    ],
  });
  const expected = Number(
    count - offset > BigInt(inventoryPageSize)
      ? BigInt(inventoryPageSize)
      : count - offset,
  );
  if (
    normal < platform ||
    specific < platform ||
    ids.length !== expected ||
    new Set(ids).size !== ids.length
  )
    throw Error(t("NFT 库存已变化，请刷新"));
  // Owner enumeration is paginated and can be reordered by transfers. FIFO always
  // comes from oldestTokenId, independently of the position on the current page.
  const checkIds = ids.includes(head) ? ids : [head, ...ids];
  const available = await client.multicall({
    ...fixed,
    contracts: checkIds.map(
      (id) => ({ ...read, functionName: "inInventory", args: [id] }) as const,
    ),
  });
  if (available.length !== checkIds.length || !available.every(Boolean))
    throw Error(t("NFT 库存已变化，请刷新"));
  const art = await client.multicall({
    ...fixed,
    allowFailure: true,
    contracts: ids.map(
      (id) =>
        ({
          address: market.nft,
          abi: collectionAbi,
          functionName: "tokenURI",
          args: [id],
        }) as const,
    ),
  });
  ids.forEach((id, index) => items.push({ id, uri: art[index]?.result }));
  const headIndex = items.findIndex((item) => item.id === head);
  if (headIndex > 0) items.unshift(...items.splice(headIndex, 1));
  return { ...state, items, fees: { normal, specific, platform } };
}
export type Inventory = Awaited<ReturnType<typeof readInventory>>;

export async function checkedNftOrder(
  client: PublicClient,
  market: NftMarket,
  shown: Inventory,
  selected: bigint | undefined,
  approve: boolean,
) {
  const state = await readVault(client, market);
  const { vault, fixed, cost, head, balance, tokenBalance, allowance } = state;
  const read = { address: vault, abi: vaultAbi } as const;
  const specific = selected !== undefined;
  const id = selected ?? shown.head;
  const [available, fee] = await client.multicall({
    ...fixed,
    contracts: [
      { ...read, functionName: "inInventory", args: [id] },
      {
        ...read,
        functionName: specific
          ? "quoteSpecificNativeFee"
          : "quoteNormalNativeFee",
      },
    ],
  });
  if (
    !shown.fees ||
    vault !== shown.vault ||
    !available ||
    !id ||
    cost !== shown.cost ||
    state.decimals !== shown.decimals ||
    (!specific && head !== shown.head) ||
    (specific && !shown.items.some((item) => item.id === id)) ||
    fee !== (specific ? shown.fees.specific : shown.fees.normal)
  )
    throw Error(t("NFT 报价或库存已变化，请重新确认"));
  if (tokenBalance === undefined || tokenBalance < cost)
    throw Error(t("购买 NFT 的游戏代币余额不足"));
  if (balance === undefined || balance <= fee)
    throw Error(t("主钱包 BNB 不足，请预留 Gas"));
  const needsApproval = allowance < cost;
  if (approve !== needsApproval) throw Error(t("授权额度已变化，请刷新"));
  if (approve)
    return {
      to: market.token,
      value: 0n,
      data: encodeFunctionData({
        abi: erc20,
        functionName: "approve",
        args: [vault, cost],
      }),
    };
  return {
    to: vault,
    value: fee,
    data: specific
      ? encodeFunctionData({
          abi: vaultAbi,
          functionName: "buySpecificNFT",
          args: [id],
        })
      : encodeFunctionData({ abi: vaultAbi, functionName: "buyNextNFT" }),
  };
}
