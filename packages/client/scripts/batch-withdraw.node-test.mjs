import { test } from "node:test";
import assert from "node:assert/strict";
import { buildWithdrawal } from "../../../skills/darkforest-punk-player/batch-withdraw.mjs";

test("batch Skill sends the exact selected raw quantities, fee and score", () => {
  const row = buildWithdrawal("42", "1000000000000", [
    "0=40000",
    "9=40000",
    "3=40000",
  ]);
  assert.equal(row.call, "df__withdrawResources");
  assert.equal(row.points, "16840000");
  assert.equal(row.amounts.length, 11);
  assert.equal(row.silver, "40000");
  assert.equal(row.amounts[2], "40000");
  assert.equal(row.amounts[8], "40000");
  assert.equal(row.entryFeeWei, "1000000000000");
  for (const pairs of [
    [],
    ["1=10", "1=10"],
    ["12=1"],
    ["0=-1"],
    ["1=0"],
    ["1=0.1"],
  ])
    assert.throws(() => buildWithdrawal("42", "1", pairs));
});
