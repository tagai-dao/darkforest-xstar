import { parseAbi, sliceHex, keccak256 } from "viem";
import { bsc } from "viem/chains";

const table =
  "0x74626466000000000000000000000000536e61726b436f6e6669670000000000";
const abi = parseAbi([
  "function df__proofField() view returns(uint256)",
  "function getRecord(bytes32,bytes32[]) view returns(bytes,bytes32,bytes)",
]);

export async function loadRoundMap(client, world) {
  if ((await client.getChainId()) !== bsc.id) throw new Error("Expected BSC");
  const { number: blockNumber } = await client.getBlock({
    blockTag: "finalized",
  });
  const multicallAddress = bsc.contracts.multicall3.address;
  const code = await client.getCode({ address: multicallAddress, blockNumber });
  if (
    !code ||
    keccak256(code) !==
      "0xd5c15df687b16f2ff992fc8d767b4216323184a2bbc6ee2f9c398c318e770891"
  )
    throw new Error("Unverified Multicall3");
  return readMapRecord(client, world, blockNumber);
}

export async function readMapRecord(client, world, blockNumber) {
  if (typeof blockNumber !== "bigint")
    throw new Error("Missing finalized block");
  const [[data], field] = await client.multicall({
    multicallAddress: bsc.contracts.multicall3.address,
    blockNumber,
    allowFailure: false,
    contracts: [
      { address: world, abi, functionName: "getRecord", args: [table, []] },
      { address: world, abi, functionName: "df__proofField" },
    ],
  });
  if (!/^0x[0-9a-f]{68}$/i.test(data)) throw new Error("Missing SnarkConfig");
  const bls =
    field ===
    52435875175126190479447740508185965837690552500527637822603658699938581184513n;
  if (
    !bls &&
    field !==
      21888242871839275222246405745257275088548364400416034343698204186575808495617n
  )
    throw new Error("Unknown proof field");
  const read = (offset) => Number(BigInt(sliceHex(data, offset, offset + 8)));
  const [planetHashKey, biomeBaseKey, spaceTypeKey, perlinLengthScale] = [
    0, 8, 16, 24,
  ].map(read);
  const keys = [planetHashKey, biomeBaseKey, spaceTypeKey];
  if (
    keys.some((x) => !Number.isSafeInteger(x) || x <= 0) ||
    new Set(keys).size !== 3 ||
    perlinLengthScale < 1 ||
    perlinLengthScale > 8192 ||
    perlinLengthScale & (perlinLengthScale - 1) ||
    sliceHex(data, 32) !== "0x0000"
  )
    throw new Error("Unsupported SnarkConfig");
  return {
    chainId: bsc.id,
    bls,
    world,
    planetHashKey,
    spaceTypeKey,
    biomeBaseKey,
    perlinLengthScale,
  };
}
