import type { Address } from "viem";

import { API_BASE_URL } from "./homeLeaderboard";

export type PoolRewards = {
  amount: bigint;
  communityAllocatedAmount: bigint;
  startBlock: bigint;
  throughBlock: bigint;
};

type PoolScope = {
  chainId: number;
  world: Address;
  pool: Address;
  token: Address;
};

export async function fetchPoolRewards(
  scope: PoolScope,
): Promise<PoolRewards | undefined> {
  const { chainId, world, pool, token } = scope;
  try {
    const response = await fetch(
      `${API_BASE_URL}/api/rewards/${chainId}/${world}/${pool}`,
      {
        signal: AbortSignal.timeout(8000),
      },
    );
    if (!response.ok) return;
    const row = (await response.json()) as Partial<
      Record<
        | keyof PoolScope
        | "amount"
        | "startBlock"
        | "throughBlock"
        | "communityAllocatedAmount",
        unknown
      >
    >;
    if (
      row.chainId !== chainId ||
      row.world !== world.toLowerCase() ||
      row.pool !== pool.toLowerCase() ||
      row.token !== token.toLowerCase()
    )
      return;
    const uint = (value: unknown): value is string =>
      typeof value === "string" && /^\d{1,100}$/.test(value);
    const { amount, startBlock, throughBlock } = row;
    if (
      !uint(amount) ||
      !uint(startBlock) ||
      !uint(throughBlock) ||
      BigInt(startBlock) > BigInt(throughBlock)
    )
      return;
    return {
      amount: BigInt(amount),
      communityAllocatedAmount: uint(row.communityAllocatedAmount)
        ? BigInt(row.communityAllocatedAmount)
        : 0n,
      startBlock: BigInt(startBlock),
      throughBlock: BigInt(throughBlock),
    };
  } catch {
    return undefined;
  }
}
