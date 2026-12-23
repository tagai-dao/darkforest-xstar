import { resourceToHex } from "@latticexyz/common";
import { t } from "@frontend/i18n/locale";
import {
  encodeFunctionData,
  getAddress,
  keccak256,
  padHex,
  parseAbi,
  sliceHex,
  zeroAddress,
  type Address,
  type Hex,
} from "viem";
import { bsc } from "viem/chains";
import { browserAction, recordConfirmedAction } from "./history";
import type { BuySilverOrderInput } from "../GameLogic/moveOrder";
import { locationIdToDecStr } from "@df/serde";
import { describeOrderError } from "./orderFailure";
import { beginAction } from "./pending";
import { announce, chain, type Scope } from "./session";
import { openGameSigner, type GameSigner } from "./spawnSigner";
import { identity, localGame, roundWorld } from "./tagai";

export async function mainWalletAction(
  action: string,
  world: string,
  player: string | undefined,
  execute: (signer: GameSigner, scope: Scope) => Promise<Hex>,
  pendingKey = action,
) {
  const bound = identity()?.address;
  if (
    !localGame ||
    !bound ||
    !player ||
    bound.toLowerCase() !== player.toLowerCase() ||
    world.toLowerCase() !== roundWorld.toLowerCase()
  )
    throw Error(t("当前钱包或 World 已变化，请重试"));
  const release = beginAction(pendingKey);
  if (!release) throw Error(t("上一笔操作确认后请重试"));
  let signer: GameSigner | undefined;
  try {
    signer = openGameSigner(bound);
    const scope = { player: bound, world: roundWorld };
    announce(t("正在准备交易…"));
    const hash = await execute(signer, scope);
    recordConfirmedAction(
      scope,
      browserAction(action, hash, undefined, "tagai"),
    );
    announce(t("链上已确认"));
    return hash;
  } finally {
    signer?.close();
    release();
  }
}

export function handleMainWalletError(error: unknown) {
  announce(
    describeOrderError(error instanceof Error ? error : Error(String(error))),
  );
}

const recordAbi = parseAbi([
  "function getRecord(bytes32,bytes32[]) view returns (bytes,bytes32,bytes)",
]);
export const worldRecord = (
  world: Address,
  table: string,
  keys: Hex[] = [],
  namespace = "df",
) =>
  ({
    address: world,
    abi: recordAbi,
    functionName: "getRecord",
    args: [resourceToHex({ type: "table", namespace, name: table }), keys],
  }) as const;

export async function mainWalletSnapshot() {
  const block = await chain.getBlock();
  const multicallAddress = bsc.contracts.multicall3.address;
  const code = await chain.getCode({
    address: multicallAddress,
    blockNumber: block.number,
  });
  if (
    !code ||
    keccak256(code) !==
      "0xd5c15df687b16f2ff992fc8d767b4216323184a2bbc6ee2f9c398c318e770891"
  )
    throw Error(t("Multicall3 校验失败"));
  return {
    block,
    fixed: {
      blockNumber: block.number,
      multicallAddress,
      allowFailure: false,
      batchSize: 0,
    } as const,
  };
}

export const spendingAbi = parseAbi([
  "function balanceOf(address) view returns (uint256)",
  "function allowance(address,address) view returns (uint256)",
  "function approve(address,uint256) returns (bool)",
]);

const purchaseAbi = parseAbi([
  "function df__buyJunk(uint256) payable",
  "function df__quoteBuySilver(uint256,uint8) view returns (uint256 price,uint256 silver)",
  "function df__buySilver(uint256,uint8,uint256,uint256) payable",
  "function trustedWorld() view returns (address)",
]);

export const junkPurchaseAction = (target: number, custom = false) =>
  `buy-junk:${target}${custom ? ":custom" : ""}`;
export const silverPurchaseAction = (planet: string, tier: number) =>
  `buy-silver:${planet}:${tier}`;

export function buyJunkWithMainWallet(
  world: string,
  player: string | undefined,
  current: number,
  target: number,
  value: bigint,
  custom = false,
) {
  return mainWalletAction(
    "buy-junk",
    world,
    player,
    async (signer, scope) => {
      if (
        !Number.isSafeInteger(current) ||
        !Number.isSafeInteger(target) ||
        target <= current ||
        value < 0n
      )
        throw Error(t("无效的购买额度"));
      const { fixed } = await mainWalletSnapshot();
      const [[limit], [config]] = await chain.multicall({
        ...fixed,
        contracts: [
          worldRecord(scope.world, "PlayerJunkLimit", [padHex(scope.player)]),
          worldRecord(scope.world, "JunkConfig"),
        ],
      });
      if (limit.length !== 66 || BigInt(limit) !== BigInt(current) * 1000n)
        throw Error(t("垃圾额度已变化，请重新选择报价"));
      if (config.length !== 580 || sliceHex(config, 0, 1) !== "0x01")
        throw Error(t("本局未启用垃圾额度购买"));
      const [
        free,
        linearMin,
        linearMax,
        linearPrice,
        quadraticMin,
        maximum,
        quadraticPrice,
      ] = [65, 97, 129, 161, 193, 225, 257].map((offset) =>
        BigInt(sliceHex(config, offset, offset + 32)),
      );
      const amount = BigInt(target);
      const fee = (allocation: bigint) => {
        if (allocation <= free) return 0n;
        if (allocation <= linearMax)
          return (allocation - linearMin + 1n) * linearPrice;
        if (allocation < quadraticMin) return 0n;
        return (
          (linearMax - linearMin + 1n) * linearPrice +
          (allocation - quadraticMin + 1n) ** 2n * quadraticPrice
        );
      };
      if (amount > maximum || fee(amount) - fee(BigInt(current)) !== value)
        throw Error(t("垃圾额度报价已变化，请重新选择"));
      return signer.send(
        scope.world,
        encodeFunctionData({
          abi: purchaseAbi,
          functionName: "df__buyJunk",
          args: [BigInt(target)],
        }),
        value,
      );
    },
    junkPurchaseAction(target, custom),
  );
}

export function buySilverWithMainWallet(
  player: string | undefined,
  input: BuySilverOrderInput,
) {
  return mainWalletAction(
    "buy-silver",
    input.worldAddress,
    player,
    async (signer, scope) => {
      const planet = BigInt(locationIdToDecStr(input.planetId));
      const deadline = BigInt(input.deadline);
      if (
        input.chainId !== chain.chain.id ||
        input.priceWei <= 0n ||
        !Number.isInteger(input.tier) ||
        input.tier < 0 ||
        input.tier > 3
      )
        throw Error(t("无效的购银报价"));
      const quoteArgs = [planet, input.tier] as const;
      async function checkQuote() {
        const { block, fixed } = await mainWalletSnapshot();
        const [[config], [fee], [price, silver], [system]] =
          await chain.multicall({
            ...fixed,
            contracts: [
              worldRecord(scope.world, "DFXStarConfig"),
              worldRecord(scope.world, "EntryFee"),
              {
                address: scope.world,
                abi: purchaseAbi,
                functionName: "df__quoteBuySilver",
                args: quoteArgs,
              },
              worldRecord(
                scope.world,
                "Systems",
                [
                  resourceToHex({
                    type: "system",
                    namespace: "df",
                    name: "BuySilverSystem",
                  }),
                ],
                "world",
              ),
            ],
          });
        if (config.length !== 206 || fee.length !== 66 || system.length !== 44)
          throw Error(t("无法核对本局购银配置"));
        const pool = getAddress(sliceHex(config, 0, 20));
        const token = getAddress(sliceHex(config, 20, 40));
        const spender = getAddress(sliceHex(config, 80, 100));
        if (
          pool === zeroAddress ||
          token === zeroAddress ||
          spender === zeroAddress ||
          token.toLowerCase() !== input.paymentToken.toLowerCase() ||
          spender.toLowerCase() !== input.buySilverSystem.toLowerCase() ||
          spender !== getAddress(sliceHex(system, 0, 20))
        )
          throw Error(t("购银合约已变化，请重新报价"));
        if (
          block.timestamp > deadline ||
          price <= 0n ||
          price > input.priceWei ||
          silver !== BigInt(input.silverDisplay) * 1000n ||
          BigInt(fee) !== input.entryFeeWei
        )
          throw Error(t("购银报价已变化或过期，请重新选择档位"));
        const [trusted, allowance, balance] = await chain.multicall({
          ...fixed,
          contracts: [
            {
              address: spender,
              abi: purchaseAbi,
              functionName: "trustedWorld",
            },
            {
              address: token,
              abi: spendingAbi,
              functionName: "allowance",
              args: [scope.player, spender],
            },
            {
              address: token,
              abi: spendingAbi,
              functionName: "balanceOf",
              args: [scope.player],
            },
          ],
        });
        if (
          trusted.toLowerCase() !== scope.world.toLowerCase() ||
          balance < price
        )
          throw Error(t("购银 World 不匹配或游戏代币余额不足"));
        return { token, spender, price, allowance };
      }
      let quote = await checkQuote();
      if (quote.allowance < quote.price) {
        await signer.approveToken(
          quote.token,
          quote.spender,
          input.priceWei,
          quote.price,
        );
        quote = await checkQuote();
        if (quote.allowance < quote.price) throw Error(t("购银授权额度不足"));
      }
      return signer.send(
        scope.world,
        encodeFunctionData({
          abi: purchaseAbi,
          functionName: "df__buySilver",
          args: [...quoteArgs, input.priceWei, deadline],
        }),
        input.entryFeeWei,
      );
    },
    silverPurchaseAction(input.planetId, input.tier),
  );
}
