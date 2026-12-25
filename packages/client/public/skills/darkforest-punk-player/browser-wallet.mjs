// Node 22 + viem. Prepares requests only. The connected Agent wallet signs separately.
import {
  createPublicClient,
  http,
  encodeFunctionData,
  getAddress,
  parseAbi,
  padHex,
  sliceHex,
  stringToHex,
  verifyMessage,
  zeroAddress,
  formatEther,
} from "viem";
import { loadRound } from "./round.mjs";

const round = await loadRound();
const world = round.world;
const MULTICALL3 = "0xcA11bde05977b3631167028862bE2a173976CA11";
const playerTable =
  "0x" +
  stringToHex("tbdf", { size: 16 }).slice(2) +
  stringToHex("Player", { size: 16 }).slice(2);
const [command, address, tx] = process.argv.slice(2);
const player = getAddress(address).toLowerCase();
const chain = createPublicClient({
  chain: {
    id: round.chainId,
    name: "darkforest",
    nativeCurrency: { name: "BNB", symbol: "BNB", decimals: 18 },
    rpcUrls: { default: { http: [round.rpc] } },
    contracts: { multicall3: { address: MULTICALL3 } },
  },
  transport: http(round.rpc),
});
const abi = parseAbi([
  "function getRecord(bytes32,bytes32[]) view returns(bytes,bytes32,bytes)",
  "function df__changeBurnerWallet(address)",
]);
if ((await chain.getChainId()) !== round.chainId) throw Error("Wrong RPC chain");
const { number: blockNumber, timestamp } = await chain.getBlock({
  blockTag: "latest",
});
const snapshot = {
  blockNumber,
  allowFailure: false,
  multicallAddress: MULTICALL3,
};
const [[profile]] = await chain.multicall({
  ...snapshot,
  contracts: [
    {
      address: world,
      abi,
      functionName: "getRecord",
      args: [playerTable, [padHex(player)]],
    },
  ],
});
if (profile.length < 50 || BigInt(sliceHex(profile, 20, 24)) === 0n)
  throw Error("Player not registered");
// Player 静态字段前 20 字节是 burner。页面上的代理地址绑定后就是这个 burner。
const current = getAddress(sliceHex(profile, 0, 20));
const api = "https://df-api.tagai.fun/api/pairing/";
async function request(path, body) {
  const create = path === "create";
  const id = process.env.DF_PAIR_ID;
  const token = process.env.DF_PAIR_SECRET;
  if (!create && (!id || !token))
    throw Error("Missing private pairing credentials");
  const r = await fetch(api + path + (create ? "" : "?id=" + id), {
    method: body ? "POST" : "GET",
    headers: {
      "content-type": "application/json",
      ...(!create ? { authorization: "Bearer " + token } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    redirect: "error",
    signal: AbortSignal.timeout(10000),
  });
  if (!r.ok) throw Error("Pairing failed: " + r.status);
  return r.json();
}
function prepare(functionName, args) {
  console.log(
    JSON.stringify({
      chainId: round.chainId,
      from: player,
      to: world,
      value: "0",
      data: encodeFunctionData({ abi, functionName, args }),
    }),
  );
}
function grantUntilValid(grantUntil) {
  const until = Number(grantUntil);
  return until === 0 || (until > timestamp && until <= timestamp + 604800);
}
if (command === "create") {
  const created = await request("create", { player });
  if (!created.link.startsWith(round.gameUrl + "#pair="))
    throw Error("Unexpected domain");
  console.log(JSON.stringify(created));
} else if (command === "status") {
  const pair = await request("status");
  if (
    pair.player !== player ||
    pair.world !== world ||
    Date.now() >= pair.expires
  )
    throw Error("Invalid pairing scope");
  if (!pair.delegate) {
    console.log("Waiting for browser");
    process.exit(0);
  }
  const delegate = getAddress(pair.delegate);
  const message = [
    "DF Browser v1",
    // 配对签名目前与页面、API 一样使用 56，避免本地链 ID 对不上。
    56,
    world,
    player,
    process.env.DF_PAIR_ID,
    delegate.toLowerCase(),
    pair.grantUntil,
    pair.funding,
  ].join("\n");
  if (
    !(await verifyMessage({
      address: delegate,
      message,
      signature: pair.signature,
    })) ||
    delegate.toLowerCase() === player ||
    delegate === zeroAddress ||
    !grantUntilValid(pair.grantUntil) ||
    !/^\d{1,17}$/.test(pair.funding) ||
    BigInt(pair.funding) > 10000000000000000n
  )
    throw Error("Invalid browser request");
  const authorized = current.toLowerCase() === delegate.toLowerCase();
  console.log({
    player,
    delegate,
    code: delegate.slice(-8).toUpperCase(),
    requestedBNB: formatEther(BigInt(pair.funding)),
    gameplayScope:
      "Includes clearing junk, abandoning owned planets carrying artifacts with fleets, charging, activating and shutting down artifacts, and pink bomb destruction.",
    current,
    authorized,
  });
  if (!authorized) prepare("df__changeBurnerWallet", [delegate]);
} else if (command === "complete") {
  const pair = await request("status");
  if (
    pair.player !== player ||
    pair.world !== world ||
    current.toLowerCase() !== String(pair.delegate).toLowerCase()
  )
    throw Error("Grant not confirmed");
  const receipt = await chain.getTransactionReceipt({ hash: tx });
  if (
    receipt.status !== "success" ||
    receipt.from.toLowerCase() !== player ||
    receipt.to?.toLowerCase() !== world
  )
    throw Error("Invalid receipt");
  await request("complete", { transaction: tx });
  console.log("Paired");
} else if (command === "inspect" || command === "revoke" || command === "renew") {
  if (current === zeroAddress || current.toLowerCase() === player)
    throw Error("No browser proxy");
  console.log({
    player,
    current,
    authorized: true,
  });
  if (command === "revoke") prepare("df__changeBurnerWallet", [player]);
  if (command === "renew")
    console.log("Proxy binding does not expire. Renewal is unnecessary.");
} else
  throw Error("Expected create, status, complete, inspect, renew or revoke");
