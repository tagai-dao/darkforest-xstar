import { loadRound } from "./round.mjs";

const SNARK_CONFIG =
  "0x74626466000000000000000000000000536e61726b436f6e6669670000000000";
const BLS_FIELD =
  52435875175126190479447740508185965837690552500527637822603658699938581184513n;
const BN254_FIELD =
  21888242871839275222246405745257275088548364400416034343698204186575808495617n;
// getRecord(bytes32,bytes32[]) 与 df__proofField()
const GET_RECORD = "0xcc49db7e";
const PROOF_FIELD = "0x6c53ef1d";

async function rpc(endpoint, method, params) {
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    redirect: "error",
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) throw new Error("RPC failed for " + method);
  const payload = await response.json();
  if (payload.error) throw new Error(payload.error.message || method);
  return payload.result;
}

function encodeGetRecord(table) {
  return (
    GET_RECORD +
    table.slice(2).padStart(64, "0") +
    "40".padStart(64, "0") +
    "0".repeat(64)
  );
}

function decodeStaticBytes(record) {
  const hex = record.slice(2);
  const offset = Number(BigInt("0x" + hex.slice(0, 64))) * 2;
  const size = Number(BigInt("0x" + hex.slice(offset, offset + 64)));
  return "0x" + hex.slice(offset + 64, offset + 64 + size * 2);
}

function readKey(data, offset) {
  return Number(BigInt("0x" + data.slice(2 + offset * 2, 2 + offset * 2 + 16)));
}

/** 先读站点 round.json，再向该 World 读取本局地图参数。 */
export async function loadRoundMap() {
  const round = await loadRound();
  const chainId = Number(await rpc(round.rpc, "eth_chainId", []));
  if (chainId !== round.chainId)
    throw new Error("RPC chain does not match round.json");
  const [record, fieldHex] = await Promise.all([
    rpc(round.rpc, "eth_call", [
      { to: round.world, data: encodeGetRecord(SNARK_CONFIG) },
      "latest",
    ]),
    rpc(round.rpc, "eth_call", [
      { to: round.world, data: PROOF_FIELD },
      "latest",
    ]),
  ]);
  const data = decodeStaticBytes(record);
  if (!/^0x[0-9a-f]{68}$/i.test(data)) throw new Error("Missing SnarkConfig");
  const proofField = BigInt(fieldHex);
  const bls = proofField === BLS_FIELD;
  if (!bls && proofField !== BN254_FIELD) throw new Error("Unknown proof field");
  const planetHashKey = readKey(data, 0);
  const biomeBaseKey = readKey(data, 8);
  const spaceTypeKey = readKey(data, 16);
  const perlinLengthScale = readKey(data, 24);
  const keys = [planetHashKey, biomeBaseKey, spaceTypeKey];
  if (
    keys.some((x) => !Number.isSafeInteger(x) || x <= 0) ||
    new Set(keys).size !== 3 ||
    perlinLengthScale < 1 ||
    perlinLengthScale > 8192 ||
    perlinLengthScale & (perlinLengthScale - 1) ||
    data.slice(66) !== "0000"
  )
    throw new Error("Unsupported SnarkConfig");
  return {
    chainId: round.chainId,
    rpc: round.rpc,
    origin: round.origin,
    gameUrl: round.gameUrl,
    bls,
    world: round.world,
    planetHashKey,
    spaceTypeKey,
    biomeBaseKey,
    perlinLengthScale,
  };
}

export const roundMap = await loadRoundMap();
