import assert from "node:assert/strict";
import { test } from "node:test";

import { catalogRounds } from "../src/roundCatalog";

test("local catalog keeps round numbers with the newest round first", () => {
  const local = catalogRounds(31337)[0];
  assert.equal(local?.rounds[0]?.round, 2);
  assert.equal(
    local?.rounds[0]?.address.toLowerCase(),
    "0x0bba61c9641f07a8c2b9291f0e88a942230d1b50",
  );
  assert.equal(local?.rounds[1]?.round, 1);
});
