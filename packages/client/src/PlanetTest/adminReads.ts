import { verifiedMulticall } from "@backend/BrowserWallet/worldSnapshot";
import {
  type Address,
  isAddress,
  parseAbi,
  type PublicClient,
  zeroAddress,
} from "viem";

const lockerAbi = parseAbi([
  "function nft() view returns (address)",
  "function handleRegistry() view returns (address)",
  "function owner() view returns (address)",
]);
const stakeAbi = parseAbi([
  "function getTotalStakedAmount() view returns (uint256)",
  "function isAdmin(address) view returns (bool)",
  "function symbol() view returns (string)",
  "function balanceOf(address) view returns (uint256)",
  "function getUserStakedAmount(address) view returns (uint256)",
  "function getPendingExternalRewards(address) view returns (uint256)",
  "function getPendingCommunityRewards(address) view returns (uint256)",
]);

async function localSnapshot(client: PublicClient) {
  if (client.chain?.id !== 31337 || (await client.getChainId()) !== 31337)
    throw Error("需要本地测试链");
  return verifiedMulticall(
    client,
    await client.getBlockNumber({ cacheTime: 0 }),
  );
}

export async function readLocker(client: PublicClient, locker: Address) {
  const fixed = await localSnapshot(client);
  const [nft, registry] = await client.multicall({
    ...fixed,
    contracts: [
      { address: locker, abi: lockerAbi, functionName: "nft" },
      { address: locker, abi: lockerAbi, functionName: "handleRegistry" },
    ],
  });
  if (
    !isAddress(nft) ||
    nft === zeroAddress ||
    !isAddress(registry) ||
    registry === zeroAddress
  )
    throw Error("质押保管合约配置不完整");
  // Only the test registry has an owner/admin. This field is optional on a fork.
  const [owner] = await client.multicall({
    ...fixed,
    allowFailure: true,
    contracts: [{ address: registry, abi: lockerAbi, functionName: "owner" }],
  });
  return {
    nft,
    registry,
    owner: owner?.status === "success" ? owner.result : undefined,
  };
}

export async function readIntegration(
  client: PublicClient,
  pool: Address,
  factory: Address,
  world: Address,
  token: Address,
  user?: Address,
) {
  const calls = [
    ...(pool === zeroAddress
      ? []
      : [{ address: pool, functionName: "getTotalStakedAmount" } as const]),
    ...(factory === zeroAddress || world === zeroAddress
      ? []
      : [
          { address: factory, functionName: "isAdmin", args: [world] } as const,
        ]),
    ...(token === zeroAddress
      ? []
      : [{ address: token, functionName: "symbol" } as const]),
    ...(token === zeroAddress || !user
      ? []
      : [{ address: token, functionName: "balanceOf", args: [user] } as const]),
    ...(pool === zeroAddress || !user
      ? []
      : (
          [
            "getUserStakedAmount",
            "getPendingExternalRewards",
            "getPendingCommunityRewards",
          ] as const
        ).map(
          (functionName) =>
            ({ address: pool, functionName, args: [user] }) as const,
        )),
  ];
  const rows = calls.length
    ? await client.multicall({
        ...(await localSnapshot(client)),
        contracts: calls.map((call) => ({ ...call, abi: stakeAbi })),
      })
    : [];
  if (rows.length !== calls.length || rows.some((value) => value == null))
    throw Error("测试链数据不完整");
  const fields = new Map(
    calls.map(({ functionName }, i) => [functionName, rows[i]]),
  );
  const amount = (name: (typeof calls)[number]["functionName"]) => {
    if (!fields.has(name)) return null;
    const value = fields.get(name);
    if (typeof value !== "bigint") throw Error("测试链金额无效");
    return value;
  };
  const admin = fields.get("isAdmin") ?? null;
  const symbol = fields.get("symbol") ?? "";
  if (
    (admin !== null && typeof admin !== "boolean") ||
    typeof symbol !== "string"
  )
    throw Error("测试链合约返回值无效");
  return {
    total: amount("getTotalStakedAmount"),
    admin,
    symbol,
    balance: amount("balanceOf"),
    staked: amount("getUserStakedAmount"),
    external: amount("getPendingExternalRewards"),
    community: amount("getPendingCommunityRewards"),
  };
}
