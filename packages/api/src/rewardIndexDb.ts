import type { Pool, RowDataPacket } from "mysql2/promise";
import type { Address, Hex } from "viem";

export type RewardScope = { chainId: number; world: Address; pool: Address };
export type RewardCursor = {
  token: Address;
  startBlock: bigint;
  throughBlock: bigint;
  amount: bigint;
};
export type Injection = {
  transactionHash: Hex;
  logIndex: number;
  blockNumber: bigint;
  amount: bigint;
};

const key = ({ chainId, world, pool }: RewardScope) => [
  chainId,
  world.toLowerCase(),
  pool.toLowerCase(),
];

function cursor(row: RowDataPacket): RewardCursor {
  return {
    token: row.token_address as Address,
    startBlock: BigInt(row.start_block),
    throughBlock: BigInt(row.through_block),
    amount: BigInt(row.amount),
  };
}

const selectCursor = `
  SELECT token_address, CAST(start_block AS CHAR) AS start_block,
    CAST(through_block AS CHAR) AS through_block, amount
  FROM df_reward_injection_totals
  WHERE chain_id = ? AND world_address = ? AND pool_address = ?`;

export class RewardIndexDb {
  constructor(private readonly db: Pool) {}

  async init() {
    await this.db.query(`
      CREATE TABLE IF NOT EXISTS df_reward_injection_totals (
        chain_id BIGINT UNSIGNED NOT NULL,
        world_address CHAR(42) NOT NULL,
        pool_address CHAR(42) NOT NULL,
        token_address CHAR(42) NOT NULL,
        start_block BIGINT UNSIGNED NOT NULL,
        through_block BIGINT UNSIGNED NOT NULL,
        amount TEXT NOT NULL,
        PRIMARY KEY (chain_id, world_address, pool_address)
      )
    `);
    await this.db.query(`
      CREATE TABLE IF NOT EXISTS df_reward_injections (
        chain_id BIGINT UNSIGNED NOT NULL,
        world_address CHAR(42) NOT NULL,
        pool_address CHAR(42) NOT NULL,
        tx_hash CHAR(66) NOT NULL,
        log_index INT UNSIGNED NOT NULL,
        block_number BIGINT UNSIGNED NOT NULL,
        amount VARCHAR(78) NOT NULL,
        PRIMARY KEY (chain_id, world_address, pool_address, tx_hash, log_index)
      )
    `);
  }

  async read(scope: RewardScope): Promise<RewardCursor | undefined> {
    const [[row]] = await this.db.query<RowDataPacket[]>(
      selectCursor,
      key(scope),
    );
    return row ? cursor(row) : undefined;
  }

  async initialize(scope: RewardScope, token: Address, finalizedBlock: bigint) {
    await this.db.query(
      `INSERT INTO df_reward_injection_totals
        (chain_id, world_address, pool_address, token_address, start_block, through_block, amount)
        VALUES (?, ?, ?, ?, ?, ?, '0')
        ON DUPLICATE KEY UPDATE start_block = start_block`,
      [
        ...key(scope),
        token.toLowerCase(),
        String(finalizedBlock + 1n),
        String(finalizedBlock),
      ],
    );
  }

  async apply(
    scope: RewardScope,
    expected: RewardCursor,
    through: bigint,
    events: readonly Injection[],
  ): Promise<boolean> {
    const connection = await this.db.getConnection();
    try {
      await connection.beginTransaction();
      const [[row]] = await connection.query<RowDataPacket[]>(
        selectCursor + " FOR UPDATE",
        key(scope),
      );
      const current = row && cursor(row);
      if (
        !current ||
        current.throughBlock !== expected.throughBlock ||
        current.token !== expected.token ||
        current.startBlock !== expected.startBlock
      ) {
        await connection.rollback();
        return false;
      }
      if (
        through <= current.throughBlock ||
        events.some(
          (event) =>
            event.blockNumber <= current.throughBlock ||
            event.blockNumber > through,
        )
      ) {
        throw new Error("Reward batch is outside its finalized range");
      }

      if (events.length) {
        await connection.query(
          `INSERT INTO df_reward_injections
            (chain_id, world_address, pool_address, tx_hash, log_index, block_number, amount)
            VALUES ?`,
          [
            events.map((event) => [
              ...key(scope),
              event.transactionHash.toLowerCase(),
              event.logIndex,
              String(event.blockNumber),
              String(event.amount),
            ]),
          ],
        );
      }
      const total = events.reduce(
        (sum, event) => sum + event.amount,
        current.amount,
      );
      await connection.query(
        `UPDATE df_reward_injection_totals SET through_block = ?, amount = ?
          WHERE chain_id = ? AND world_address = ? AND pool_address = ?`,
        [String(through), String(total), ...key(scope)],
      );
      await connection.commit();
      return true;
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }
}
