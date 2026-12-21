import assert from "node:assert/strict";
import test from "node:test";
import { encodePacked } from "viem";
import { readMapRecord } from "./round-map.mjs";

const world = "0x1111111111111111111111111111111111111111";
const blockNumber = 139644087n;
const table =
  "0x74626466000000000000000000000000536e61726b436f6e6669670000000000";
function client(
  data,
  field = 52435875175126190479447740508185965837690552500527637822603658699938581184513n,
) {
  return {
    multicall: async (request) => {
      assert.equal(request.blockNumber, blockNumber);
      assert.equal(
        request.multicallAddress.toLowerCase(),
        "0xca11bde05977b3631167028862be2a173976ca11",
      );
      assert.equal(request.allowFailure, false);
      assert.deepEqual(
        request.contracts.map(({ address, functionName, args }) => [
          address,
          functionName,
          args,
        ]),
        [
          [world, "getRecord", [table, []]],
          [world, "df__proofField", undefined],
        ],
      );
      return [[data], field];
    },
  };
}
function record(scale) {
  return encodePacked(
    ["uint64", "uint64", "uint64", "uint64", "uint8", "uint8"],
    [495220560887470n, 1049736586323603n, 760461823283939n, scale, 0, 0],
  );
}
test("publishes the finalized World map in the correct space and biome order", async () => {
  assert.deepEqual(
    await readMapRecord(client(record(8192n)), world, blockNumber),
    {
      chainId: 56,
      bls: true,
      world,
      planetHashKey: 495220560887470,
      spaceTypeKey: 760461823283939,
      biomeBaseKey: 1049736586323603,
      perlinLengthScale: 8192,
    },
  );
});
test("rejects incomplete or unsupported maps", async () => {
  for (const data of ["0x", record(0n), record(4095n)])
    await assert.rejects(
      readMapRecord(client(data), world, blockNumber),
      /SnarkConfig/,
    );
});

test("distinguishes the legacy field and rejects unknown fields", async () => {
  const bn254 =
    21888242871839275222246405745257275088548364400416034343698204186575808495617n;
  const map = await readMapRecord(
    client(record(8192n), bn254),
    world,
    blockNumber,
  );
  assert.equal(map.bls, false);
  await assert.rejects(
    readMapRecord(client(record(8192n), 42n), world, blockNumber),
    /Unknown proof field/,
  );
});
