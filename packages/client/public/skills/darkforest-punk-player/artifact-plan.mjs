// Read-only planner. No key, wallet connection or transaction submission.
import { parseArgs } from "node:util";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  CHAIN_ID,
  WORLD,
  address,
  aggregate,
  cast,
  createRpc,
  decode,
  recordAddress,
  recordCall,
  requireContractCode,
  requireValue,
  resourceId,
  routeKey,
  staticRecord,
  uint,
  verifiedSnapshot,
  createLocalMarketRpc,
} from "./check-buy-silver.mjs";

const system = resourceId("sy", "df", "ArtifactPortalSystem");
const view = (target, signature, ...args) => [
  target,
  cast("calldata", signature, ...args),
];
function asAddress(data) {
  requireValue(/^0x0{24}[a-f0-9]{40}$/i.test(data), "Invalid ABI address");
  return ("0x" + data.slice(26)).toLowerCase();
}

export async function planArtifact({
  rpc,
  action,
  player,
  planetHash,
  artifactId,
  localWorld,
}) {
  const world = localWorld ? address(localWorld, "local World") : WORLD;
  const chainId = localWorld ? 31337 : CHAIN_ID;
  const record = (table, keys = []) => [world, recordCall(table, keys)[1]];
  const byName = (name, keys = []) =>
    record(resourceId("tb", "df", name), keys);
  const owner = address(player, "player");
  const planet = uint(planetHash, "planet");
  const id = uint(artifactId, "artifact");
  requireValue(id > 0n && id <= 0xffffffffn && planet > 0n, "Out of range");
  requireValue(
    ["claim", "deposit", "withdraw"].includes(action),
    "Unknown action",
  );
  const claim = action === "claim",
    deposit = action === "deposit";
  const method =
    (deposit ? "depositArtifact" : "withdrawArtifact") + "(uint256,uint256)";
  const signature = "df__" + method;
  const keys = ["0x" + planet.toString(16).padStart(64, "0")];
  const block = await verifiedSnapshot(rpc, chainId, world);
  const [collectionData, registration, route, endedData, ...extra] =
    await aggregate(rpc, block.number, [
      byName("ArtifactNFT"),
      record(resourceId("tb", "world", "Systems"), [system]),
      record(resourceId("tb", "world", "FunctionSelector"), [
        routeKey(signature),
      ]),
      view(world, "df__gameEnded()"),
      ...(claim
        ? [
            view(
              world,
              "df__finalArtifactOwner(uint256,uint256)",
              planetHash,
              artifactId,
            ),
          ]
        : [
            byName("Ticker"),
            byName("ArtifactWithdrawal"),
            byName("PlanetConstants", keys),
            byName("PlanetOwner", keys),
            byName("PlanetJunkOwner", keys),
          ]),
    ]);
  const nft = recordAddress(
    staticRecord(collectionData, 20, "ArtifactNFT"),
    0,
    "artifact collection",
  );
  const registered = staticRecord(registration, 21, "Systems");
  const portal = recordAddress(registered, 0, "portal");
  requireValue(
    registered.endsWith("01") &&
      staticRecord(route, 36, "selector") ===
        system + cast("sig", method).slice(2),
    "Unexpected Portal route",
  );
  requireValue(
    /^0x0{63}[01]$/i.test(endedData) && BigInt(endedData) === (claim ? 1n : 0n),
    "Wrong round state",
  );
  if (claim)
    requireValue(
      asAddress(extra[0]) === owner,
      "Artifact is not claimable by this player",
    );
  else {
    const disabled = decode(
      "getRecord(bytes32,bytes32[])(bytes,bytes32,bytes)",
      extra[1],
    )[0];
    requireValue(
      ["0x", "0x00"].includes(disabled) &&
        staticRecord(extra[0], 25, "Ticker").endsWith("00"),
      "Portal paused or disabled",
    );
    const constants = staticRecord(extra[2], 4, "planet constants");
    requireValue(
      constants.slice(6, 8) === "04" &&
        staticRecord(extra[3], 20, "owner") === owner &&
        staticRecord(extra[4], 20, "junk owner") === owner,
      "Expected your registered spacetime rip",
    );
  }
  await requireContractCode(rpc, portal, block.number, "Portal");
  await requireContractCode(rpc, nft, block.number, "collection");
  const [pinned, holder, ...details] = await aggregate(rpc, block.number, [
    view(nft, "portalOf(address)", world),
    view(nft, "holderOf(uint256)", artifactId),
    ...(deposit
      ? [
          view(nft, "getApproved(uint256)", artifactId),
          view(nft, "getArtifact(uint256)", artifactId),
          view(nft, "depositAvailableAt(uint256)", artifactId),
        ]
      : []),
  ]);
  requireValue(
    asAddress(pinned) === portal,
    "Portal does not match collection",
  );
  let target = world,
    data = cast("calldata", signature, planetHash, artifactId);
  if (deposit) {
    requireValue(asAddress(holder) === owner, "Not the artifact holder");
    const [, rarity] = decode(
      "getArtifact(uint256)(uint8,uint8,uint8)",
      details[1],
    );
    const level = parseInt(
      staticRecord(extra[2], 4, "planet constants").slice(4, 6),
      16,
    );
    requireValue(Number(rarity) < level, "Rip level too low");
    requireValue(
      /^0x[0-9a-f]{64}$/i.test(details[2]) &&
        BigInt(details[2]) > 0n &&
        /^0x[0-9a-f]+$/i.test(block.timestamp),
      "Missing cooldown",
    );
    requireValue(
      BigInt(block.timestamp) >= BigInt(details[2]),
      "Artifact cannot be deposited until Unix " + BigInt(details[2]),
    );
    if (asAddress(details[0]) !== portal) {
      target = nft;
      data = cast("calldata", "approve(address,uint256)", portal, artifactId);
    }
  } else
    requireValue(
      [world, "0x" + "0".repeat(40)].includes(asAddress(holder)),
      "Artifact is already outside this World",
    );
  const transaction = { from: owner, to: target, value: "0x0", data };
  // A single write simulation needs the actual sender. Contract state queries above use only aggregate3.
  requireValue(
    (await rpc("eth_call", [transaction, block.number])) === "0x",
    "Simulation failed",
  );
  const check = await rpc("eth_getBlockByNumber", [block.number, false]);
  requireValue(check?.hash === block.hash, "Snapshot changed");
  return {
    chainId,
    world,
    blockNumber: block.number,
    blockHash: block.hash,
    nft,
    portal,
    artifactId,
    planetHash,
    action: target === nft ? "approve" : action,
    rerunAfterApproval: target === nft,
    transaction,
  };
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: { "local-world": { type: "string" }, rpc: { type: "string" } },
  });
  requireValue(
    positionals.length === 4,
    "Expected action player planetHash artifactId",
  );
  const [action, player, planetHash, artifactId] = positionals;
  const localWorld = values["local-world"];
  if (localWorld !== undefined) address(localWorld, "local World");
  const rpc = localWorld
    ? createLocalMarketRpc(values.rpc)
    : createRpc(
        values.rpc ||
          process.env.BSC_RPC_URL ||
          "https://bsc-rpc.publicnode.com",
      );
  console.log(
    JSON.stringify(
      await planArtifact({
        rpc,
        action,
        player,
        planetHash,
        artifactId,
        localWorld,
      }),
      null,
      2,
    ),
  );
}
