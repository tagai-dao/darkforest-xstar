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
import { bsc } from "viem/chains";
const world = "0xfad1cddad97113e4c0335ff5a815955c21b2ddca";
const idFor = (name) =>
  "0x" +
  stringToHex("tbworld", { size: 16 }).slice(2) +
  stringToHex(name, { size: 16 }).slice(2);
const controlId =
  "0x" +
  stringToHex("sydf", { size: 16 }).slice(2) +
  stringToHex("BrowserSession", { size: 16 }).slice(2);
const [command, address, tx] = process.argv.slice(2);
const player = getAddress(address).toLowerCase();
const chain = createPublicClient({
  chain: bsc,
  transport: http("https://bsc.publicnode.com"),
});
const abi = parseAbi([
  "function getRecord(bytes32,bytes32[]) view returns(bytes,bytes32,bytes)",
  "function registerDelegation(address,bytes32,bytes)",
  "function unregisterDelegation(address)",
]);
const sessionAbi = parseAbi([
  "function authorize(address,uint64)",
  "function grants(address) view returns(address,uint64)",
  "function world() view returns(address)",
]);
if ((await chain.getChainId()) !== 56) throw Error("Wrong RPC chain");
const { number: blockNumber, timestamp } = await chain.getBlock({
  blockTag: "latest",
});
const snapshot = {
  blockNumber,
  allowFailure: false,
  multicallAddress: bsc.contracts.multicall3.address,
};
const record = (table, keys) => ({
  address: world,
  abi,
  functionName: "getRecord",
  args: [table, keys],
});
const [[system], [profile]] = await chain.multicall({
  ...snapshot,
  contracts: [
    record(idFor("Systems"), [controlId]),
    record(
      "0x" +
        stringToHex("tbdf", { size: 16 }).slice(2) +
        stringToHex("Player", { size: 16 }).slice(2),
      [padHex(player)],
    ),
  ],
});
const controller = sliceHex(system, 0, 20);
if (
  controller === zeroAddress ||
  profile.length < 50 ||
  BigInt(sliceHex(profile, 20, 24)) === 0n
)
  throw Error("Controller not installed or player not registered");
const [configuredWorld, [current, until]] = await chain.multicall({
  ...snapshot,
  contracts: ["world", "grants"].map((name) => ({
    address: controller,
    abi: sessionAbi,
    functionName: name,
    args: name === "world" ? [] : [player],
  })),
});
if (configuredWorld.toLowerCase() !== world) throw Error("World mismatch");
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
      chainId: 56,
      from: player,
      to: world,
      value: "0",
      data: encodeFunctionData({ abi, functionName, args }),
    }),
  );
}
if (command === "create") {
  const created = await request("create", { player });
  if (
    !created.link.startsWith(
      "https://starlinkdf.tagai.fun/redpill/" + world + "#pair=",
    )
  )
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
    delegate.toLowerCase() === sliceHex(profile, 0, 20) ||
    delegate.toLowerCase() === player ||
    delegate === zeroAddress ||
    BigInt(pair.grantUntil) <= timestamp ||
    BigInt(pair.grantUntil) > timestamp + 604800n ||
    !/^\d{1,17}$/.test(pair.funding) ||
    BigInt(pair.funding) > 10000000000000000n
  )
    throw Error("Invalid browser request");
  console.log({
    player,
    delegate,
    code: delegate.slice(-8).toUpperCase(),
    expires: new Date(pair.grantUntil * 1000).toISOString(),
    requestedBNB: formatEther(BigInt(pair.funding)),
    gameplayScope: "Includes clearing junk, abandoning owned planets carrying artifacts with fleets, charging, activating and shutting down artifacts, and pink bomb destruction.",
    current,
  });
  prepare("registerDelegation", [
    delegate,
    controlId,
    encodeFunctionData({
      abi: sessionAbi,
      functionName: "authorize",
      args: [delegate, BigInt(pair.grantUntil)],
    }),
  ]);
} else if (command === "complete") {
  const pair = await request("status");
  if (
    pair.player !== player ||
    pair.world !== world ||
    current !== pair.delegate ||
    until !== BigInt(pair.grantUntil)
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
} else if (
  command === "inspect" ||
  command === "revoke" ||
  command === "renew"
) {
  if (current === zeroAddress) throw Error("No device");
  const [[delegation]] = await chain.multicall({
    ...snapshot,
    contracts: [
      record(idFor("UserDelegationCo"), [padHex(player), padHex(current)]),
    ],
  });
  if (delegation !== controlId) throw Error("No registered browser delegation");
  console.log({
    player,
    current,
    until: new Date(Number(until) * 1000).toISOString(),
    active: until > timestamp,
  });
  if (command === "revoke") prepare("unregisterDelegation", [current]);
  if (command === "renew")
    prepare("registerDelegation", [
      current,
      controlId,
      encodeFunctionData({
        abi: sessionAbi,
        functionName: "authorize",
        args: [current, timestamp + 604800n],
      }),
    ]);
} else
  throw Error("Expected create, status, complete, inspect, renew or revoke");
