import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync, readdirSync } from "node:fs";
import { adapt, queueRecord } from "./mud-multicall.mjs";

const address = "0xcA11bde05977b3631167028862bE2a173976CA11";
const world = "0x0000000000000000000000000000000000000001";
const client = {};
const request = (i) => ({
  blockNumber: 456n,
  address: world,
  functionName: "getRecord",
  abi: [],
  args: ["table", [i]],
});
const actions = {
  getCode: async (c, params) => {
    assert.equal(c, client);
    assert.deepEqual(params, { address, blockNumber: 456n });
    return "0xff";
  },
  keccak256: () => "0xd5c15df687b16f2ff992fc8d767b4216323184a2bbc6ee2f9c398c318e770891",
};
test("deployed CLI uses the checked adapter", () => {
  const dir = new URL("../node_modules/@latticexyz/cli/dist/", import.meta.url);
  const command = readdirSync(dir).find((name) => /^commands-.*\.js$/.test(name));
  assert(command);
  const result = adapt(readFileSync(new URL(command, dir), "utf8"));
  assert(result.includes("await dfRecord(client, {"));
  assert(!result.includes("await readContract(client, {"));
  assert.throws(() => adapt(""), /changed/);
});
test("pinned ordered MUD Systems reads are aggregated", async () => {
  let batches = 0;
  const responses = [
    ["0xaa", "0x00", "0x"],
    ["0xbb", "0x00", "0x"],
  ];
  const handler = {
    ...actions,
    multicall: async (c, options) => {
      batches++;
      assert.equal(c, client);
      assert.equal(options.multicallAddress, address);
      assert.equal(options.blockNumber, 456n);
      assert.equal(options.allowFailure, false);
      assert.deepEqual(
        options.contracts,
        [1, 2].map((i) => ({ address: world, functionName: "getRecord", abi: [], args: ["table", [i]] })),
      );
      return responses;
    },
  };
  const results = [1, 2].map((i) => queueRecord(client, request(i), handler));
  assert.deepEqual(await results[0], responses[0]);
  assert.deepEqual(await results[1], responses[1]);
  assert.equal(batches, 1);
});
test("incomplete results or wrong code fail closed", async () => {
  for (const overrides of [{ multicall: async () => [] }, { getCode: async () => undefined }]) {
    const calls = [1, 2].map((i) => queueRecord(client, request(i), { ...actions, ...overrides }));
    const results = await Promise.allSettled(calls);
    assert(results.every((row) => row.status === "rejected" && /Incomplete|Unverified/.test(row.reason.message)));
  }
});
