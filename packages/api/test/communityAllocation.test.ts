import assert from "node:assert/strict";
import { test } from "node:test";
import { zeroHash } from "viem";

import { allocationPeriods } from "../src/communityAllocation";

test("uses the final ratio at the same hour and preserves prior intervals and closures", () => {
  const change = (block: number, log: number, hour: number, bps: number) => ({
    tx: zeroHash,
    block,
    log,
    hour,
    bps,
  });
  assert.deepEqual(
    allocationPeriods(
      [
        change(11, 2, 7200, 3000),
        change(9, 0, 3600, 2000),
        change(11, 1, 7200, 2500),
        change(15, 0, 10800, 0),
      ],
      14400,
    ),
    [
      { from: 3600n, to: 7200n, bps: 2000n },
      { from: 7200n, to: 10800n, bps: 3000n },
      { from: 10800n, to: 14400n, bps: 0n },
    ],
  );
});
