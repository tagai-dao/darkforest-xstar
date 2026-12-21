import {
  type Address,
  type PublicClient,
  isAddress,
  parseAbi,
  zeroAddress,
} from "viem";

const lockerAbi = parseAbi([
  "function isPlayerInActiveSeason(address) view returns (bool)",
  "function nft() view returns (address)",
]);
const nftAbi = parseAbi(["function balanceOf(address) view returns (uint256)"]);

export async function readNftAction(
  client: PublicClient,
  locker: Address,
  player: Address,
): Promise<"buy" | "stake" | "staked"> {
  const mc = client.chain?.contracts?.multicall3;
  if (!mc || !isAddress(mc.address) || mc.address === zeroAddress)
    throw new Error("Multicall3 not configured for NFT status");
  const blockNumber = await client.getBlockNumber({ cacheTime: 0 });
  if (blockNumber < BigInt(mc.blockCreated ?? 0))
    throw new Error("Multicall3 unavailable at NFT snapshot");
  const snapshot = {
    blockNumber,
    multicallAddress: mc.address,
    allowFailure: false,
  } as const;
  const [staked, collection] = await client.multicall({
    ...snapshot,
    contracts: [
      {
        address: locker,
        abi: lockerAbi,
        functionName: "isPlayerInActiveSeason",
        args: [player],
      },
      { address: locker, abi: lockerAbi, functionName: "nft" },
    ],
  });
  if (
    typeof staked !== "boolean" ||
    !collection ||
    !isAddress(collection) ||
    collection === zeroAddress
  )
    throw new Error("Incomplete NFT locker snapshot");
  if (staked) return "staked";
  const [balance] = await client.multicall({
    ...snapshot,
    contracts: [
      {
        address: collection,
        abi: nftAbi,
        functionName: "balanceOf",
        args: [player],
      },
    ],
  });
  if (typeof balance !== "bigint" || balance < 0n)
    throw new Error("Missing NFT balance");
  return balance === 0n ? "buy" : "stake";
}
