import { t } from "@frontend/i18n/locale";
import { resourceToHex } from "@latticexyz/common";
import {
  encodeFunctionData,
  getAddress,
  parseAbi,
  sliceHex,
  zeroAddress,
  type Abi,
  type Address,
  type PublicClient,
} from "viem";
import { chain } from "./session";
import type { GameSigner } from "./spawnSigner";
import {
  mainWalletAction,
  mainWalletSnapshot,
  spendingAbi,
  worldRecord,
} from "./mainWalletActions";
import type { GuildAction } from "../GameLogic/moveOrder";

const guildAbi = parseAbi([
  "function df__createGuild(string) payable",
  "function df__inviteToGuild(address)",
  "function df__acceptInvitation(uint8)",
  "function df__applyToGuild(uint8)",
  "function df__approveApplication(address)",
  "function df__kickMember(address)",
  "function df__transferGuildLeadership(address)",
  "function df__leaveGuild()",
  "function df__disbandGuild()",
  "function df__setMemberRole(address,uint8)",
  "function df__setGrant(uint8)",
]);

type GuildWalletOrder = {
  worldAddress: string;
  account: string;
  chainId: number;
  valueWei: string;
} & (
  | GuildAction
  | { call: "df__createGuild"; name: string }
  | { call: "df__inviteToGuild"; invitee: string }
  | { call: "df__acceptInvitation"; guildId: number }
);

export const guildActionKey = (call: string, target?: string | number) =>
  `guild:${call}:${target?.toString().toLowerCase() ?? ""}`;

export async function guildWithMainWallet(order: string) {
  const input = JSON.parse(
    order.slice(order.indexOf("\n") + 1),
  ) as GuildWalletOrder;
  if (
    input.chainId !== chain.chain.id ||
    !guildAbi.some((entry) => entry.name === input.call)
  )
    throw Error(t("无效的公会操作"));
  const target =
    input.call === "df__createGuild" || input.call === "df__inviteToGuild"
      ? undefined
      : input.call === "df__acceptInvitation"
        ? input.guildId
        : input.args[0];
  return mainWalletAction(
    input.call.slice(4),
    input.worldAddress,
    input.account,
    async (signer, scope) => {
      const args =
        input.call === "df__createGuild"
          ? [input.name]
          : input.call === "df__inviteToGuild"
            ? [input.invitee]
            : input.call === "df__acceptInvitation"
              ? [input.guildId]
              : input.args;
      const value = BigInt(input.valueWei);
      if (input.call === "df__createGuild") {
        const { fixed } = await mainWalletSnapshot();
        const [[config]] = await chain.multicall({
          ...fixed,
          contracts: [worldRecord(scope.world, "GuildConfig")],
        });
        if (config.length !== 66 || BigInt(sliceHex(config, 0, 16)) !== value)
          throw Error(t("创建公会的费用已变化，请重新确认"));
      } else if (value !== 0n) throw Error(t("公会操作金额不匹配"));
      return signer.send(
        scope.world,
        encodeFunctionData({
          abi: guildAbi as Abi,
          functionName: input.call,
          args,
        }),
        value,
      );
    },
    guildActionKey(input.call, target),
  );
}

const portalAbi = parseAbi([
  "function df__depositArtifact(uint256,uint256)",
  "function df__withdrawArtifact(uint256,uint256)",
]);
const artifactNftAbi = parseAbi([
  "function getApproved(uint256) view returns(address)",
  "function ownerOf(uint256) view returns(address)",
  "function holderOf(uint256) view returns(address)",
  "function approve(address,uint256)",
  "function portalOf(address) view returns(address)",
  "function seasonWorld() view returns(address)",
  "function market() view returns(address)",
]);
const marketAbi = parseAbi([
  "function collection() view returns(address)",
  "function paymentToken() view returns(address)",
  "function burnBps() view returns(uint16)",
  "function listings(uint256) view returns(address,uint256,uint256)",
  "function list(uint256,uint256)",
  "function buy(uint256,uint256,uint256)",
  "function cancel(uint256)",
]);
const artifactPortalId = resourceToHex({
  type: "system",
  namespace: "df",
  name: "ArtifactPortalSy",
});
const addressAt = (hex: `0x${string}`, offset = 0) =>
  getAddress(sliceHex(hex, offset, offset + 20));

export const artifactActionKey = (action: string, id: string | bigint) =>
  `${action}-artifact:${id.toString(16).replace(/^0+/, "").toLowerCase()}`;

export function moveArtifactWithMainWallet(
  action: "deposit" | "withdraw" | "claim",
  world: string,
  player: string,
  { planetHash, artifactId }: { planetHash: bigint; artifactId: bigint },
) {
  return mainWalletAction(
    action + "-artifact",
    world,
    player,
    async (signer, scope) => {
      if (action === "deposit") {
        async function approval() {
          const { fixed } = await mainWalletSnapshot();
          const [[collection], [system]] = await chain.multicall({
            ...fixed,
            contracts: [
              worldRecord(scope.world, "ArtifactNFT"),
              worldRecord(scope.world, "Systems", [artifactPortalId], "world"),
            ],
          });
          if (collection.length !== 42 || system.length !== 44)
            throw Error(t("神器市场尚未同步"));
          const nft = addressAt(collection),
            portal = addressAt(system);
          if (nft === zeroAddress || portal === zeroAddress)
            throw Error(t("神器合约尚未配置"));
          const [registered, holder, approved] = await chain.multicall({
            ...fixed,
            contracts: [
              {
                address: nft,
                abi: artifactNftAbi,
                functionName: "portalOf",
                args: [scope.world],
              },
              {
                address: nft,
                abi: artifactNftAbi,
                functionName: "holderOf",
                args: [artifactId],
              },
              {
                address: nft,
                abi: artifactNftAbi,
                functionName: "getApproved",
                args: [artifactId],
              },
            ],
          });
          if (registered !== portal || holder !== getAddress(scope.player))
            throw Error(t("神器持有人或入口已变化"));
          return { nft, portal, approved };
        }
        const first = await approval();
        if (first.approved !== first.portal) {
          await signer.send(
            first.nft,
            encodeFunctionData({
              abi: artifactNftAbi,
              functionName: "approve",
              args: [first.portal, artifactId],
            }),
          );
          const verified = await approval();
          if (
            verified.nft !== first.nft ||
            verified.portal !== first.portal ||
            verified.approved !== first.portal
          )
            throw Error(t("神器存入授权未生效"));
        }
      }
      return signer.send(
        scope.world,
        encodeFunctionData({
          abi: portalAbi,
          functionName:
            action === "deposit"
              ? "df__depositArtifact"
              : "df__withdrawArtifact",
          args: [planetHash, artifactId],
        }),
      );
    },
    artifactActionKey(action, artifactId),
  );
}

type MarketTrade = {
  action: "list" | "cancel" | "buy";
  world: string;
  player: Address;
  market: Address;
  token: Address;
  nft: Address;
  seller?: Address;
  id: bigint;
  price: bigint;
  nonce?: bigint;
  burnBps: number;
};

export function tradeArtifactWithMainWallet(trade: MarketTrade) {
  const {
    action,
    player,
    world,
    market,
    token,
    nft,
    seller,
    id,
    price,
    nonce,
    burnBps,
  } = trade;
  return mainWalletAction(
    "artifact-market-" + action,
    world,
    player,
    async (signer, scope) => {
      if (
        id <= 0n ||
        price <= 0n ||
        price % 100n !== 0n ||
        (action !== "list" && nonce === undefined)
      )
        throw Error(t("无效神器价格"));
      async function checkMarket() {
        const { fixed } = await mainWalletSnapshot();
        const [[collection]] = await chain.multicall({
          ...fixed,
          contracts: [worldRecord(scope.world, "ArtifactNFT")],
        });
        if (
          collection.length !== 42 ||
          addressAt(collection) !== getAddress(nft)
        )
          throw Error(t("当前神器系列已变化"));
        const [
          registeredMarket,
          season,
          registeredNft,
          payment,
          currentBurn,
          listing,
        ] = await chain.multicall({
          ...fixed,
          contracts: [
            { address: nft, abi: artifactNftAbi, functionName: "market" },
            { address: nft, abi: artifactNftAbi, functionName: "seasonWorld" },
            { address: market, abi: marketAbi, functionName: "collection" },
            { address: market, abi: marketAbi, functionName: "paymentToken" },
            { address: market, abi: marketAbi, functionName: "burnBps" },
            {
              address: market,
              abi: marketAbi,
              functionName: "listings",
              args: [id],
            },
          ],
        });
        if (
          registeredMarket !== getAddress(market) ||
          season !== getAddress(scope.world) ||
          registeredNft !== getAddress(nft) ||
          payment !== getAddress(token) ||
          currentBurn !== burnBps
        )
          throw Error(t("神器市场配置已变化，请刷新报价"));
        if (action === "list") {
          const [owner, approved] = await chain.multicall({
            ...fixed,
            contracts: [
              {
                address: nft,
                abi: artifactNftAbi,
                functionName: "ownerOf",
                args: [id],
              },
              {
                address: nft,
                abi: artifactNftAbi,
                functionName: "getApproved",
                args: [id],
              },
            ],
          });
          if (owner !== getAddress(scope.player) || listing[0] !== zeroAddress)
            throw Error(t("神器持有人或挂单状态已变化"));
          return approved === getAddress(market);
        }
        if (
          !seller ||
          listing[0] !== getAddress(seller) ||
          listing[1] !== price ||
          listing[2] !== nonce ||
          (action === "cancel") !== (listing[0] === getAddress(scope.player))
        )
          throw Error(t("挂单已变化，请刷新市场"));
        if (action === "cancel") return true;
        const [allowed, balance] = await chain.multicall({
          ...fixed,
          contracts: [
            {
              address: token,
              abi: spendingAbi,
              functionName: "allowance",
              args: [scope.player, market],
            },
            {
              address: token,
              abi: spendingAbi,
              functionName: "balanceOf",
              args: [scope.player],
            },
          ],
        });
        if (balance < price) throw Error(t("购买所需游戏代币余额不足"));
        return allowed >= price;
      }
      if (!(await checkMarket())) {
        if (action === "list")
          await signer.send(
            nft,
            encodeFunctionData({
              abi: artifactNftAbi,
              functionName: "approve",
              args: [market, id],
            }),
          );
        else
          await signer.send(
            token,
            encodeFunctionData({
              abi: spendingAbi,
              functionName: "approve",
              args: [market, price],
            }),
          );
        if (!(await checkMarket())) throw Error(t("神器交易授权未生效"));
      }
      const data =
        action === "list"
          ? encodeFunctionData({
              abi: marketAbi,
              functionName: "list",
              args: [id, price],
            })
          : action === "cancel"
            ? encodeFunctionData({
                abi: marketAbi,
                functionName: "cancel",
                args: [id],
              })
            : encodeFunctionData({
                abi: marketAbi,
                functionName: "buy",
                args: [id, price, nonce ?? 0n],
              });
      return signer.send(market, data);
    },
  );
}

const seasonNftAbi = parseAbi([
  "function communityTokenPrice() view returns(uint256)",
  "function nativePrice() view returns(uint256)",
  "function remainingPaidMints() view returns(uint256)",
  "function ammVault() view returns(address)",
  "function mint(uint256) payable returns(uint256)",
]);
const handleAbi = parseAbi(["function handleOf(address) view returns(string)"]);
const ammAbi = parseAbi([
  "function inventoryCount() view returns(uint256)",
  "function oldestTokenId() view returns(uint256)",
  "function tokensPerNFT() view returns(uint256)",
  "function quoteNormalNativeFee() view returns(uint256)",
  "function buyNextNFT() payable",
]);

type SeasonNftBlock = {
  blockNumber: bigint;
  multicallAddress: Address;
  allowFailure: false;
};

async function readSeasonNftRoutes(
  client: PublicClient,
  fixed: SeasonNftBlock,
  player: Address,
  nft: Address,
  registry: Address,
) {
  const [handle, left, vault, held] = await client.multicall({
    ...fixed,
    contracts: [
      {
        address: registry,
        abi: handleAbi,
        functionName: "handleOf",
        args: [player],
      },
      { address: nft, abi: seasonNftAbi, functionName: "remainingPaidMints" },
      { address: nft, abi: seasonNftAbi, functionName: "ammVault" },
      {
        address: nft,
        abi: spendingAbi,
        functionName: "balanceOf",
        args: [player],
      },
    ],
  });
  return { held, mint: Boolean(handle) && left > 0n, vault };
}

const seasonLockerAbi = parseAbi([
  "function nft() view returns(address)",
  "function handleRegistry() view returns(address)",
]);

export async function readSeasonNftAvailability(
  client: PublicClient,
  blockNumber: bigint,
  player: Address,
  locker: Address,
): Promise<"held" | "available" | "unavailable"> {
  const multicall = client.chain?.contracts?.multicall3;
  if (!multicall || BigInt(multicall.blockCreated ?? 0) > blockNumber)
    throw Error("Multicall3 is unavailable at the selected block");
  const fixed = {
    blockNumber,
    multicallAddress: multicall.address,
    allowFailure: false,
  } as const;
  const [nft, registry] = await client.multicall({
    ...fixed,
    contracts: [
      { address: locker, abi: seasonLockerAbi, functionName: "nft" },
      { address: locker, abi: seasonLockerAbi, functionName: "handleRegistry" },
    ],
  });
  const { held, mint, vault } = await readSeasonNftRoutes(
    client,
    fixed,
    player,
    nft,
    registry,
  );
  if (held > 0n) return "held";
  if (mint) return "available";
  if (vault === zeroAddress) return "unavailable";
  const [stock] = await client.multicall({
    ...fixed,
    contracts: [
      { address: vault, abi: ammAbi, functionName: "inventoryCount" },
    ],
  });
  return stock > 0n ? "available" : "unavailable";
}

export async function quoteSeasonNft(
  player: Address,
  nft: Address,
  registry: Address,
  token: Address,
) {
  const { fixed } = await mainWalletSnapshot();
  const { held, mint, vault } = await readSeasonNftRoutes(
    chain,
    fixed,
    player,
    nft,
    registry,
  );
  if (held > 0n) throw Error(t("主钱包已持有本局 NFT，请直接质押"));
  const target = mint ? nft : vault;
  if (target === zeroAddress) throw Error(t("当前没有可购买的本局 NFT"));
  const [cost, fee, stock, id, balance, allowance] = await chain.multicall({
    ...fixed,
    contracts: [
      mint
        ? {
            address: nft,
            abi: seasonNftAbi,
            functionName: "communityTokenPrice",
          }
        : { address: vault, abi: ammAbi, functionName: "tokensPerNFT" },
      mint
        ? { address: nft, abi: seasonNftAbi, functionName: "nativePrice" }
        : {
            address: vault,
            abi: ammAbi,
            functionName: "quoteNormalNativeFee",
          },
      mint
        ? {
            address: nft,
            abi: seasonNftAbi,
            functionName: "remainingPaidMints",
          }
        : { address: vault, abi: ammAbi, functionName: "inventoryCount" },
      mint
        ? {
            address: nft,
            abi: seasonNftAbi,
            functionName: "remainingPaidMints",
          }
        : { address: vault, abi: ammAbi, functionName: "oldestTokenId" },
      {
        address: token,
        abi: spendingAbi,
        functionName: "balanceOf",
        args: [player],
      },
      {
        address: token,
        abi: spendingAbi,
        functionName: "allowance",
        args: [player, target],
      },
    ],
  });
  if (!stock) throw Error(t("本局 NFT 暂无可购买库存"));
  if (balance < cost) throw Error(t("购买 NFT 的游戏代币余额不足"));
  return { mint, target, cost, fee, id, allowance };
}

type SeasonNftQuote = Awaited<ReturnType<typeof quoteSeasonNft>>;

export async function buySeasonNft(
  signer: GameSigner,
  player: Address,
  nft: Address,
  registry: Address,
  token: Address,
  approvedQuote: SeasonNftQuote,
) {
  async function recheck() {
    const current = await quoteSeasonNft(player, nft, registry, token);
    if (
      current.target !== approvedQuote.target ||
      current.mint !== approvedQuote.mint ||
      (!current.mint && current.id !== approvedQuote.id) ||
      current.cost !== approvedQuote.cost ||
      current.fee !== approvedQuote.fee
    )
      throw Error(t("NFT 报价或库存已变化，请重新确认"));
    return current;
  }
  let current = await recheck();
  if (current.allowance < current.cost) {
    await signer.send(
      token,
      encodeFunctionData({
        abi: spendingAbi,
        functionName: "approve",
        args: [current.target, current.cost],
      }),
    );
    current = await recheck();
    if (current.allowance < current.cost)
      throw Error(t("NFT 购买授权额度不足"));
  }
  const data = current.mint
    ? encodeFunctionData({
        abi: seasonNftAbi,
        functionName: "mint",
        args: [0n],
      })
    : encodeFunctionData({ abi: ammAbi, functionName: "buyNextNFT" });
  await signer.send(current.target, data, current.fee);
}
