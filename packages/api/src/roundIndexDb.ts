import type { Pool, RowDataPacket } from "mysql2/promise";

import { catalogRounds } from "./roundCatalog";

export type StoredRound = {
  chainId: number;
  round: number;
  world: string;
  initialBlock: number | null;
};

export class RoundIndexDb {
  constructor(private readonly db: Pool) {}

  async init() {
    await this.db.query(`
      CREATE TABLE IF NOT EXISTS df_rounds (
        chain_id BIGINT UNSIGNED NOT NULL,
        round_number INT UNSIGNED NOT NULL,
        world_address CHAR(42) NOT NULL,
        initial_block BIGINT UNSIGNED NULL,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        PRIMARY KEY (chain_id, world_address),
        UNIQUE KEY uniq_chain_round (chain_id, round_number)
      )
    `);
  }

  /** 把 rounds.json 里的期数和 World 写进库，页面只从这里读列表。 */
  async seedFromCatalog() {
    for (const entry of catalogRounds()) {
      for (const round of entry.rounds) {
        await this.db.query(
          `INSERT INTO df_rounds (chain_id, round_number, world_address, initial_block)
           VALUES (?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE
             world_address = VALUES(world_address),
             round_number = VALUES(round_number),
             initial_block = VALUES(initial_block)`,
          [
            entry.chainId,
            round.round,
            round.address.toLowerCase(),
            round.blockNumber ?? null,
          ],
        );
      }
    }
  }

  async list(chainId: number): Promise<StoredRound[]> {
    const catalog = catalogRounds(chainId)[0]?.rounds;
    if (!catalog?.length) return [];
    const [rows] = await this.db.query<RowDataPacket[]>(
      `SELECT chain_id, round_number, world_address,
              CAST(initial_block AS CHAR) AS initial_block
       FROM df_rounds
       WHERE chain_id = ?
       ORDER BY round_number DESC`,
      [chainId],
    );
    // A retired World can still exist in a reused database. Only publish catalogued rounds.
    return rows
      .filter((row) =>
        catalog.some(
          (round) =>
            round.round === Number(row.round_number) &&
            round.address.toLowerCase() ===
              String(row.world_address).toLowerCase(),
        ),
      )
      .map((row) => ({
        chainId: Number(row.chain_id),
        round: Number(row.round_number),
        world: String(row.world_address),
        initialBlock:
          row.initial_block == null ? null : Number(row.initial_block),
      }));
  }
}
