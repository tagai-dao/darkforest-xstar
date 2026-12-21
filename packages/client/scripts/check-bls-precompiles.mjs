// Read-only, standard curve vectors. No game coordinates, keys, accounts or proofs.
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createPublicClient, http, keccak256, parseAbi, toHex } from "viem";
import { bsc } from "viem/chains";

const mc = bsc.contracts.multicall3.address;
const runtimeHash =
  "0xd5c15df687b16f2ff992fc8d767b4216323184a2bbc6ee2f9c398c318e770891";
const abi = parseAbi([
  "function aggregate3((address target,bool allowFailure,bytes callData)[] calls) payable returns ((bool success,bytes returnData)[])",
]);
const at = (n) => toHex(n, { size: 20 });
const scalar = (n) => toHex(n, { size: 32 }).slice(2);
// Generator coordinates from BLS12-381, encoded as EIP-2537 Fp and Fp2 elements.
const [x, y, negY, x0, x1, y0, y1] = [
  "17f1d3a73197d7942695638c4fa9ac0fc3688c4f9774b905a14e3a3f171bac586c55e83ff97a1aeffb3af00adb22c6bb",
  "8b3f481e3aaa0f1a09e30ed741d8ae4fcf5e095d5d00af600db18cb2c04b3edd03cc744a2888ae40caa232946c5e7e1",
  "114d1d6855d545a8aa7d76c8cf2e21f267816aef1db507c96655b9d5caac42364e6f38ba0ecb751bad54dcd6b939c2ca",
  "24aa2b2f08f0a91260805272dc51051c6e47ad4fa403b02b4510b647ae3d1770bac0326a805bbefd48056c8c121bdb8",
  "13e02b6052719f607dacd3a088274f65596bd0d09920b61ab5da61bbdc7f5049334cf11213945d57e5ac7d055d042b7e",
  "ce5d527727d6e118cc9cdc6da2e351aadfd9baa8cbdd3a76d429a695160d12c923ac9cc3baca289e193548608b82801",
  "606c4a02ea734cc32acd2b02bc28b99cb3e287e85a763af267492ab572e99ab3f370d275cec1da1aaa9075ff05f79be",
].map((s) => s.padStart(128, "0"));
const p = x + y,
  negative = x + negY,
  q = x0 + x1 + y0 + y1;
const vectors = [
  [at(11), p + "0".repeat(256), p],
  ...[7, 9, 11].map((count) => [
    at(12),
    p + scalar(1) + (p + scalar(0)).repeat(count - 1),
    p,
  ]),
  [at(15), (p + q + negative + q).repeat(2), scalar(1)],
  [at(15), (p + q).repeat(4), scalar(0)],
];

export async function checkPrecompiles(client) {
  assert.equal(await client.getChainId(), 56);
  const block = await client.getBlock({ blockTag: "finalized" });
  assert(typeof block.number === "bigint" && block.hash);
  const code = await client.getCode({ address: mc, blockNumber: block.number });
  assert(code && keccak256(code) === runtimeHash, "Unverified Multicall3");
  const calls = [[mc, "42cbb15c", scalar(block.number)], ...vectors].map(
    ([target, data]) => ({
      target,
      callData: "0x" + data,
      allowFailure: false,
    }),
  );
  const rows = await client.readContract({
    address: mc,
    abi,
    functionName: "aggregate3",
    blockNumber: block.number,
    args: [calls],
  });
  assert.equal(rows.length, calls.length);
  const expected = [scalar(block.number), ...vectors.map((row) => row[2])];
  rows.forEach((row, i) => {
    assert(row.success, "Precompile call failed");
    assert.equal(
      row.returnData,
      "0x" + expected[i],
      "Unexpected result at " + calls[i].target + " (case " + i + ")",
    );
  });
  assert.equal(
    (await client.getBlock({ blockNumber: block.number })).hash,
    block.hash,
  );
  return {
    block: block.number.toString(),
    hash: block.hash,
    checks: vectors.length,
  };
}
if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const url = process.env.BSC_RPC_URL || "https://bsc-rpc.publicnode.com";
  console.log(
    await checkPrecompiles(
      createPublicClient({
        chain: bsc,
        transport: http(url, { batch: false }),
      }),
    ),
  );
}
