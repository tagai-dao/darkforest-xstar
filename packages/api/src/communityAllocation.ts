import {
  getAddress,
  keccak256,
  parseAbi,
  parseAbiItem,
  parseEventLogs,
  type Address,
  type Hash,
  type PublicClient,
} from "viem";
import type { Pool, RowDataPacket } from "mysql2/promise";
import type { RewardScope } from "./rewardIndexDb";

const hour = 3600n;
const ratioScale = 10000n;
const cadence = 600_000;
const indexBase = "https://bsc-api.tagai.fun/nutbox/communities";
const eventAbi = [
  parseAbiItem("event AdminSetPoolRatio(address[] pools, uint16[] ratios)"),
];
const communityAbi = parseAbi([
  "function rewardCalculator() view returns(address)",
]);
const calculatorAbi = parseAbi([
  "function rewardHead() view returns(uint256)",
  "function calculateReward(address community,uint256 from,uint256 to) view returns(uint256)",
]);
const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
type Change = {
  tx: Hash;
  block: number;
  log: number;
  hour: number;
  bps: number;
};
type History = { txHash: Hash; opTimestamp: number; opType: string };
type State = {
  throughBlock: number;
  changes: Change[];
  calculator: Address;
  closedAmount: string;
  amount: string;
};

export function allocationPeriods(changes: readonly Change[], head: number) {
  const byHour = new Map<number, number>();
  for (const event of [...changes].sort(
    (a, b) => a.block - b.block || a.log - b.log,
  )) {
    if (event.hour > head)
      throw new Error("Allocation change is after reward head");
    byHour.set(event.hour, event.bps);
  }
  const boundaries = [...byHour].sort(([a], [b]) => a - b);
  return boundaries.map(([from, bps], index) => ({
    from: BigInt(from),
    to: BigInt(boundaries[index + 1]?.[0] ?? head),
    bps: BigInt(bps),
  }));
}

export class CommunityAllocationDb {
  constructor(private readonly pool: Pool) {}
  async init() {
    await this.pool.query(`
      CREATE TABLE IF NOT EXISTS df_community_allocations (
        chain_id BIGINT UNSIGNED NOT NULL,
        world_address CHAR(42) NOT NULL,
        pool_address CHAR(42) NOT NULL,
        through_block BIGINT UNSIGNED NOT NULL,
        snapshot JSON NOT NULL,
        PRIMARY KEY (chain_id, world_address, pool_address)
      )
    `);
  }
  private key(scope: RewardScope) {
    return [scope.chainId, scope.world.toLowerCase(), scope.pool.toLowerCase()];
  }
  async read(scope: RewardScope): Promise<State | undefined> {
    const [[row]] = await this.pool.query<RowDataPacket[]>(
      "SELECT snapshot FROM df_community_allocations WHERE chain_id = ? AND world_address = ? AND pool_address = ?",
      this.key(scope),
    );
    return (
      row &&
      (typeof row.snapshot === "string"
        ? JSON.parse(row.snapshot)
        : row.snapshot)
    );
  }
  async save(scope: RewardScope, state: State) {
    await this.pool.query(
      `
      INSERT INTO df_community_allocations
        (chain_id, world_address, pool_address, snapshot, through_block)
      VALUES (?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        snapshot = IF(through_block < ?, ?, snapshot),
        through_block = GREATEST(through_block, ?)
    `,
      [
        ...this.key(scope),
        JSON.stringify(state),
        state.throughBlock,
        state.throughBlock,
        JSON.stringify(state),
        state.throughBlock,
      ],
    );
  }
}

async function fetchChanges(community: Address, since: number) {
  const hashes = new Set<Hash>();
  const indexes = new Set<string>();
  for (let page = 0; ; page++) {
    const url = `${indexBase}/${community}/history?page=${page}&size=100`;
    const res = await fetch(url, {
      signal: AbortSignal.timeout(10_000),
      redirect: "error",
    });
    if (!res.ok) throw new Error(`TagAI history HTTP ${res.status}`);
    const result = (await res.json()) as {
      success: boolean;
      community: string;
      history: (History & { index: number })[];
      hasMore: boolean;
    };
    if (
      result.success !== true ||
      !same(result.community, community) ||
      !Array.isArray(result.history)
    )
      throw new Error("Invalid TagAI community history");
    if (!result.history.length) return hashes;
    for (const row of result.history) {
      if (
        !Number.isSafeInteger(row.opTimestamp) ||
        !Number.isSafeInteger(row.index) ||
        indexes.has(String(row.index))
      )
        throw new Error("TagAI history pagination changed");
      indexes.add(String(row.index));
      if (row.opTimestamp < since) return hashes;
      if (row.opType !== "ADMINSETRATIO") continue;
      if (!/^0x[0-9a-f]{64}$/i.test(row.txHash))
        throw new Error("Invalid ratio transaction");
      hashes.add(row.txHash.toLowerCase() as Hash);
    }
    if (result.hasMore === false) return hashes;
    if (result.hasMore !== true) throw new Error("Invalid TagAI history page");
  }
}

export class CommunityAllocation {
  private nextRun = 0;
  constructor(
    private readonly db: CommunityAllocationDb,
    private readonly client: PublicClient,
  ) {}

  async sync(
    scope: RewardScope,
    community: Address,
    creationBlock: bigint,
    blockNumber: bigint,
  ) {
    const now = Date.now();
    if (now < this.nextRun || creationBlock > blockNumber) return;
    this.nextRun = now + cadence;
    const client = this.client;
    const multicallAddress = client.chain?.contracts?.multicall3?.address;
    if (!multicallAddress) throw new Error("Missing allocation Multicall3");
    const code = await client.getCode({
      address: multicallAddress,
      blockNumber,
    });
    if (
      !code ||
      keccak256(code) !==
        "0xd5c15df687b16f2ff992fc8d767b4216323184a2bbc6ee2f9c398c318e770891"
    )
      throw new Error("Unverified allocation Multicall3");
    const batch = {
      multicallAddress,
      blockNumber,
      allowFailure: false,
    } as const;
    const [calculator] = await client.multicall({
      ...batch,
      contracts: [
        {
          address: community,
          abi: communityAbi,
          functionName: "rewardCalculator",
        },
      ],
    });
    const [head] = await client.multicall({
      ...batch,
      contracts: [
        { address: calculator, abi: calculatorAbi, functionName: "rewardHead" },
      ],
    });
    if (head % hour !== 0n || !Number.isSafeInteger(Number(head)))
      throw new Error("Unsupported community reward clock");

    const previous = await this.db.read(scope);
    const since =
      previous?.changes.at(-1)?.hour ??
      Number((await client.getBlock({ blockNumber: creationBlock })).timestamp);
    const hashes = await fetchChanges(community, since);
    const known = new Set(previous?.changes.map((row) => row.tx));
    const changes = [...(previous?.changes ?? [])];
    for (const tx of hashes) {
      if (known.has(tx)) continue;
      const receipt = await client.getTransactionReceipt({ hash: tx });
      if (
        receipt.blockNumber < creationBlock ||
        receipt.blockNumber > blockNumber
      )
        continue;
      if (receipt.status !== "success")
        throw new Error("Invalid ratio transaction receipt");
      const eventBlock = await client.getBlock({
        blockHash: receipt.blockHash,
      });
      if (eventBlock.number !== receipt.blockNumber)
        throw new Error("Ratio receipt block mismatch");
      const logs = parseEventLogs({
        abi: eventAbi,
        logs: receipt.logs,
        strict: true,
      }).filter((log) => same(log.address, community));
      if (!logs.length) throw new Error("TagAI ratio event missing in receipt");
      for (const log of logs) {
        const { pools, ratios } = log.args;
        const index = pools.findIndex((address) => same(address, scope.pool));
        if (
          log.logIndex === null ||
          pools.length !== ratios.length ||
          ratios.some((ratio) => ratio > 10000)
        )
          throw new Error("Invalid community ratio event");
        changes.push({
          tx,
          block: Number(receipt.blockNumber),
          log: log.logIndex,
          hour: Number(eventBlock.timestamp - (eventBlock.timestamp % hour)),
          bps: index < 0 ? 0 : ratios[index],
        });
      }
    }
    changes.sort((a, b) => a.block - b.block || a.log - b.log);
    if (!changes.length || BigInt(changes[0].block) !== creationBlock) {
      // The community API has not indexed the pool's creation yet.
      return;
    }
    const periods = allocationPeriods(changes, Number(head));
    const open = periods.at(-1)!;
    const reuse =
      previous &&
      previous.changes.length === changes.length &&
      same(previous.calculator, calculator);
    const requested = (reuse ? [open] : periods).filter(
      (p) => p.bps > 0n && p.to > p.from,
    );
    const amounts = requested.length
      ? await client.multicall({
          ...batch,
          contracts: requested.map((p) => ({
            address: calculator,
            abi: calculatorAbi,
            functionName: "calculateReward" as const,
            args: [getAddress(community), p.from, p.to] as const,
          })),
        })
      : [];
    let closed = reuse ? BigInt(previous.closedAmount) : 0n;
    let current = 0n;
    requested.forEach((period, index) => {
      const amount = (amounts[index] * period.bps) / ratioScale;
      if (period === open) current = amount;
      else closed += amount;
    });
    await this.db.save(scope, {
      throughBlock: Number(blockNumber),
      changes,
      calculator,
      closedAmount: String(closed),
      amount: String(closed + current),
    });
  }
}
