import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { toHex } from "viem";
import { bsc } from "viem/chains";
import { checkPrecompiles } from "./check-bls-precompiles.mjs";

const address = bsc.contracts.multicall3.address;
const runtime = readFileSync(
  new URL("../../contracts/script/multicall3.bytecode", import.meta.url),
  "utf8",
).trim();
const blockNumber = 139664910n;
const hash = toHex(55n, { size: 32 });
const fixture = (broken) => ({
  getChainId: async () => 56,
  getBlock: async (params) => {
    assert(
      params.blockNumber === blockNumber || params.blockTag === "finalized",
    );
    return { number: blockNumber, hash };
  },
  getCode: async (params) => {
    assert.deepEqual(params, { address, blockNumber });
    return runtime;
  },
  readContract: async (params) => {
    assert.equal(params.blockNumber, blockNumber);
    assert.equal(params.address, address);
    assert.equal(params.functionName, "aggregate3");
    const [calls] = params.args;
    assert.deepEqual(
      calls.map((c) => c.target),
      [address, ...[11, 12, 12, 12, 15, 15].map((n) => toHex(n, { size: 20 }))],
    );
    assert(calls.every((c) => c.allowFailure === false));
    assert.deepEqual(
      calls.map((c) => (c.callData.length - 2) / 2),
      [4, 256, 7 * 160, 9 * 160, 11 * 160, 1536, 1536],
    );
    const generator = calls[1].callData.slice(0, 258);
    return [
      toHex(blockNumber, { size: 32 }),
      generator,
      generator,
      generator,
      generator,
      toHex(1, { size: 32 }),
      toHex(broken ? 1 : 0, { size: 32 }),
    ].map((returnData) => ({ success: true, returnData }));
  },
});
test("BLS verification probes all use the same verified BSC Multicall3 block", async () => {
  assert.deepEqual(await checkPrecompiles(fixture(false)), {
    block: String(blockNumber),
    hash,
    checks: 6,
  });
  await assert.rejects(checkPrecompiles(fixture(true)), /Unexpected result/);
});
