import type { Pool, RowDataPacket } from "mysql2/promise";
import type { RewardScope } from "./rewardIndexDb";

export type ClaimRow = { id: string; index: bigint; amount: bigint };
export type ClaimCursor = {
  index: bigint;
  scannedAmount: bigint;
  amount: bigint;
  throughBlock: number | null;
  scanBlock: number | null;
};

const key = (scope: RewardScope, deployment: string) => [
  scope.chainId,
  scope.world.toLowerCase(),
  scope.pool.toLowerCase(),
  deployment,
];
const select = `SELECT last_index, scanned_amount, amount,
    CAST(through_block AS CHAR) AS through_block, CAST(scan_block AS CHAR) AS scan_block
  FROM df_community_claim_totals
  WHERE chain_id = ? AND world_address = ? AND pool_address = ? AND deployment = ?`;

const cursor = (row: RowDataPacket): ClaimCursor => ({
  index: BigInt(row.last_index),
  scannedAmount: BigInt(row.scanned_amount),
  amount: BigInt(row.amount),
  throughBlock: row.through_block === null ? null : Number(row.through_block),
  scanBlock: row.scan_block === null ? null : Number(row.scan_block),
});

export class CommunityClaimsDb {
  constructor(private readonly pool: Pool) {}

  async init() {
    await this.pool.query(`
      CREATE TABLE IF NOT EXISTS df_community_claim_totals (
        chain_id BIGINT UNSIGNED NOT NULL,
        world_address CHAR(42) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
        pool_address CHAR(42) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
        deployment VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
        last_index VARCHAR(80) NOT NULL DEFAULT '-1',
        scanned_amount TEXT NOT NULL,
        amount TEXT NOT NULL,
        through_block BIGINT UNSIGNED NULL,
        scan_block BIGINT UNSIGNED NULL,
        PRIMARY KEY (chain_id, world_address, pool_address, deployment)
      )
    `);
    await this.pool.query(`
      CREATE TABLE IF NOT EXISTS df_community_claim_events (
        chain_id BIGINT UNSIGNED NOT NULL,
        world_address CHAR(42) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
        pool_address CHAR(42) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
        deployment VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
        event_id VARCHAR(192) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
        amount VARCHAR(78) NOT NULL,
        PRIMARY KEY (chain_id, world_address, pool_address, deployment, event_id)
      )
    `);
  }

  async read(scope: RewardScope, deployment: string) {
    const [[row]] = await this.pool.query<RowDataPacket[]>(
      select,
      key(scope, deployment),
    );
    return row ? cursor(row) : undefined;
  }

  async applyPage(
    scope: RewardScope,
    deployment: string,
    expected: ClaimCursor,
    throughBlock: number,
    lastIndex: bigint,
    claims: readonly ClaimRow[],
    complete: boolean,
  ) {
    const id = key(scope, deployment);
    const connection = await this.pool.getConnection();
    try {
      await connection.beginTransaction();
      await connection.query(
        `
        INSERT INTO df_community_claim_totals
          (chain_id, world_address, pool_address, deployment, scanned_amount, amount)
        VALUES (?, ?, ?, ?, '0', '0')
        ON DUPLICATE KEY UPDATE last_index = last_index`,
        id,
      );
      const [[row]] = await connection.query<RowDataPacket[]>(
        select + " FOR UPDATE",
        id,
      );
      const current = cursor(row);
      if (
        current.index !== expected.index ||
        current.throughBlock !== expected.throughBlock ||
        current.scanBlock !== expected.scanBlock
      ) {
        await connection.rollback();
        return false;
      }
      if (claims.length) {
        await connection.query(
          `
          INSERT INTO df_community_claim_events
            (chain_id, world_address, pool_address, deployment, event_id, amount)
          VALUES ?`,
          [claims.map((claim) => [...id, claim.id, String(claim.amount)])],
        );
      }
      const scanned = claims.reduce(
        (sum, claim) => sum + claim.amount,
        current.scannedAmount,
      );
      await connection.query(
        `
        UPDATE df_community_claim_totals
        SET last_index = ?, scanned_amount = ?, amount = ?, through_block = ?, scan_block = ?
        WHERE chain_id = ? AND world_address = ? AND pool_address = ? AND deployment = ?`,
        [
          String(lastIndex),
          String(scanned),
          String(complete ? scanned : current.amount),
          complete ? throughBlock : current.throughBlock,
          complete ? null : throughBlock,
          ...id,
        ],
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
