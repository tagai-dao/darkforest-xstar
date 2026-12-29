import assert from "node:assert/strict";
import { test } from "node:test";

import type { Pool } from "mysql2/promise";

import { catalogRounds } from "../src/roundCatalog";
import { RoundIndexDb } from "../src/roundIndexDb";

test("local catalog keeps round numbers with the newest round first", () => {
  const local = catalogRounds(31337)[0];
  assert.equal(local?.rounds[0]?.round, 2);
  assert.equal(
    local?.rounds[0]?.address.toLowerCase(),
    "0x0bba61c9641f07a8c2b9291f0e88a942230d1b50",
  );
  assert.equal(local?.rounds[1]?.round, 1);
});

test("a stale database cannot add a retired World back to the published catalog", async () => {
  const live = catalogRounds(31337)[0]!.rounds[0]!;
  const rows = [
    {
      chain_id: 31337,
      round_number: live.round,
      world_address: "0x" + "a".repeat(40),
      initial_block: 101,
    },
    {
      chain_id: 31337,
      round_number: live.round,
      world_address: live.address,
      initial_block: live.blockNumber,
    },
  ];
  const statements: string[] = [];
  const db = new RoundIndexDb({
    query: async (sql: string) => {
      statements.push(sql);
      return [rows];
    },
  } as unknown as Pool);
  await db.seedFromCatalog();
  assert.ok(
    statements.every((sql) =>
      /world_address = VALUES\(world_address\)/.test(sql),
    ),
  );
  assert.deepEqual(await db.list(31337), [
    {
      chainId: 31337,
      round: live.round,
      world: live.address,
      initialBlock: live.blockNumber,
    },
  ]);
  assert.deepEqual(await db.list(9999), []);
});
