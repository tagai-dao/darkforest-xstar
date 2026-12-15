import { t } from "@frontend/i18n/locale";
import { resourceToHex } from "@latticexyz/common";
import {
  type Address,
  parseAbi,
  type PublicClient,
  size,
  sliceHex,
  zeroAddress,
  zeroHash,
} from "viem";

const GUILD_CONFIG = resourceToHex({
  type: "table",
  namespace: "df",
  name: "GuildConfig",
});
const STORE_ABI = parseAbi([
  "function getRecord(bytes32 tableId, bytes32[] keyTuple) view returns (bytes, bytes32, bytes)",
]);

export async function readGuildCreateFee(
  client: PublicClient,
  worldAddress: Address,
) {
  const chain = client.chain;
  const multicall = chain?.contracts?.multicall3;
  if (!chain || !multicall || worldAddress === zeroAddress)
    throw new Error(t("公会费用读取配置不完整"));

  const chainId = await client.getChainId();
  if (chainId !== chain.id) throw new Error(t("RPC 链与当前游戏网络不一致"));

  const blockNumber = await client.getBlockNumber({ cacheTime: 0 });
  if (blockNumber < BigInt(multicall.blockCreated ?? 0))
    throw new Error(t("当前区块无法使用 Multicall3"));

  const [record] = await client.multicall({
    blockNumber,
    multicallAddress: multicall.address,
    allowFailure: false,
    contracts: [
      {
        address: worldAddress,
        abi: STORE_ABI,
        functionName: "getRecord",
        args: [GUILD_CONFIG, []],
      },
    ],
  });
  const [staticData, encodedLengths, dynamicData] = record;
  // GuildConfig packs uint128 createFee, uint8 maxMembers and uint120 cooldownTicks.
  if (
    size(staticData) !== 32 ||
    encodedLengths !== zeroHash ||
    dynamicData !== "0x"
  )
    throw new Error(t("World 的公会配置不完整"));

  return BigInt(sliceHex(staticData, 0, 16));
}
