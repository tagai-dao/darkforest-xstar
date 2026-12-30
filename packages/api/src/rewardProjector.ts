import { setTimeout as delay } from "node:timers/promises";

import {
  getAddress,
  parseAbi,
  parseAbiItem,
  sliceHex,
  zeroAddress,
  BaseError,
  type Address,
  type PublicClient,
} from "viem";

import type { CommunityClaimsProjector } from "./communityClaimsProjector";
import type { Injection, RewardIndexDb, RewardScope } from "./rewardIndexDb";

const configTable =
  "0x7462646600000000000000000000000044465853746172436f6e666967000000";
const worldAbi = parseAbi([
  "function getRecord(bytes32 tableId, bytes32[] keyTuple) view returns (bytes, bytes32, bytes)",
]);
const poolAbi = parseAbi([
  "function world() view returns (address)",
  "function getCommunity() view returns (address)",
]);
const communityAbi = parseAbi([
  "function getCommunityToken() view returns (address)",
]);
const injected = parseAbiItem(
  "event InjectedRewards(address indexed injector, uint256 amount, uint256 totalStaked)",
);
const blocksPerRequest = 500n;

const same = (a: Address, b: Address) => a.toLowerCase() === b.toLowerCase();

export class RewardProjector {
  constructor(
    private readonly db: Pick<RewardIndexDb, "read" | "initialize" | "apply">,
    private readonly client: PublicClient,
    private readonly world: Address,
    private readonly creationBlock?: bigint,
    private readonly communityClaims?: CommunityClaimsProjector,
  ) {}

  async syncOnce() {
    const { number: blockNumber } = await this.client.getBlock({
      blockTag: "finalized",
    });
    const chain = this.client.chain;
    const multicall = chain?.contracts?.multicall3;
    if (
      !chain ||
      !multicall ||
      BigInt(multicall.blockCreated ?? 0) > blockNumber
    ) {
      throw new Error("Multicall3 unavailable for reward snapshot");
    }
    const snapshot = {
      blockNumber,
      multicallAddress: multicall.address,
      allowFailure: false,
    } as const;
    const [[record]] = await this.client.multicall({
      ...snapshot,
      contracts: [
        {
          address: this.world,
          abi: worldAbi,
          functionName: "getRecord",
          args: [configTable, []],
        },
      ],
    });
    if (record.length < 162)
      throw new Error("Incomplete World reward configuration");
    const pool = getAddress(sliceHex(record, 0, 20));
    const token = getAddress(sliceHex(record, 20, 40));
    const community = getAddress(sliceHex(record, 60, 80));
    if ([pool, token, community].includes(zeroAddress)) return;

    const [poolWorld, poolCommunity, communityToken] =
      await this.client.multicall({
        ...snapshot,
        contracts: [
          { address: pool, abi: poolAbi, functionName: "world" },
          { address: pool, abi: poolAbi, functionName: "getCommunity" },
          {
            address: community,
            abi: communityAbi,
            functionName: "getCommunityToken",
          },
        ],
      });
    if (
      !same(poolWorld, this.world) ||
      !same(poolCommunity, community) ||
      !same(communityToken, token)
    ) {
      throw new Error("Reward pool, World and token do not match");
    }
    const scope: RewardScope = { chainId: chain.id, world: this.world, pool };
    let state = await this.db.read(scope);
    if (!state) {
      // Existing installations retain their cursor. New rounds start at pool creation.
      const first = this.creationBlock ?? blockNumber + 1n;
      if (first < 1n || first > blockNumber + 1n)
        throw new Error("Invalid DFX pool creation block");
      await this.db.initialize(scope, token, first - 1n);
      state = await this.db.read(scope);
      if (!state) throw new Error("Missing reward cursor");
    }
    if (!same(state.token, token))
      throw new Error("Reward token changed for the indexed pool");

    while (state.throughBlock < blockNumber) {
      const fromBlock = state.throughBlock + 1n;
      if (fromBlock < state.startBlock)
        throw new Error("Reward cursor precedes its start block");
      const through: bigint = state.throughBlock + blocksPerRequest;
      const toBlock: bigint = through < blockNumber ? through : blockNumber;
      const logs = await this.client.getLogs({
        address: pool,
        event: injected,
        strict: true,
        fromBlock,
        toBlock,
      });
      const events = new Map<string, Injection>();
      for (const log of logs) {
        if (
          !same(log.address, pool) ||
          log.removed ||
          log.transactionHash === null ||
          log.logIndex === null ||
          log.blockNumber === null ||
          log.blockNumber < fromBlock ||
          log.blockNumber > toBlock
        ) {
          throw new Error("Unexpected log in finalized reward batch");
        }
        const hash =
          log.transactionHash.toLowerCase() as Injection["transactionHash"];
        const key = `${hash}:${log.logIndex}`;
        const previous = events.get(key);
        if (
          previous &&
          (previous.amount !== log.args.amount ||
            previous.blockNumber !== log.blockNumber)
        ) {
          throw new Error("Conflicting duplicate reward event");
        }
        events.set(key, {
          transactionHash: hash,
          logIndex: log.logIndex,
          blockNumber: log.blockNumber,
          amount: log.args.amount,
        });
      }
      if (!(await this.db.apply(scope, state, toBlock, [...events.values()])))
        return;
      state = { ...state, throughBlock: toBlock };
    }
    if (this.communityClaims && this.creationBlock !== undefined) {
      const factory = getAddress(sliceHex(record, 40, 60));
      if (factory === zeroAddress)
        throw new Error("Missing factory for Graph claims");
      await this.communityClaims.sync(
        { ...scope, community, token, factory },
        this.creationBlock,
        blockNumber,
      );
    }
  }

  async run() {
    let chainVerified = false;
    for (;;) {
      try {
        if (!chainVerified) {
          if ((await this.client.getChainId()) !== this.client.chain?.id) {
            throw new Error("Reward index RPC is on the wrong chain");
          }
          chainVerified = true;
        }
        await this.syncOnce();
      } catch (error) {
        const message =
          error instanceof BaseError
            ? error.shortMessage
            : error instanceof Error
              ? error.message
              : "Unknown error";
        console.error("[rewards] incremental sync failed:", message);
      }
      await delay(30_000);
    }
  }
}
