import { type Address, type PublicClient, parseAbi } from "viem";

const POOL_ABI = parseAbi([
  "function getTotalStakedAmount() external view returns (uint256)",
]);

const ERC20_ABI = parseAbi(["function symbol() view returns (string)"]);

export async function readSilverPoolState(
  mudClient: PublicClient,
  pool: Address,
  paymentToken: Address,
) {
  const blockNumber = await mudClient.getBlockNumber({ cacheTime: 0 });
  const multicall = mudClient.chain?.contracts?.multicall3;
  if (!multicall || BigInt(multicall.blockCreated ?? 0) > blockNumber)
    throw new Error("Missing Multicall3");
  const [total, symbol] = await mudClient.multicall({
    blockNumber,
    multicallAddress: multicall.address,
    allowFailure: false,
    contracts: [
      {
        address: pool,
        abi: POOL_ABI,
        functionName: "getTotalStakedAmount",
      },
      { address: paymentToken, abi: ERC20_ABI, functionName: "symbol" },
    ],
  });
  if (typeof total !== "bigint" || !symbol)
    throw new Error("Incomplete silver market snapshot");
  return { total, symbol };
}
