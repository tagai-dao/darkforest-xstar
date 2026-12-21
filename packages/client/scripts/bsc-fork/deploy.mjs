// Deploy a new game to an already running, allowlisted BSC fork. No mainnet mode.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { createPublicClient, http, getAddress } from "viem";
import {
  asLocalOwner,
  endpoint,
  fund,
  start,
  community,
  factory,
  read,
  snapshot,
  send,
  payload,
  useForkFactory,
} from "./chain.mjs";
import { bind } from "./bind.mjs";

const contracts = fileURLToPath(
  new URL("../../../contracts/", import.meta.url),
);
const keys = process.env.DF_BLS_VERIFIER_KEYS;
assert(
  keys?.startsWith(".mud/local/") && !keys.includes(".."),
  "Supply test verifier keys under packages/contracts/.mud/local",
);
assert.equal(
  JSON.parse(readFileSync(join(contracts, keys), "utf8")).benchmarkOnly,
  true,
  "Use only local BLS test keys",
);
const local = process.argv[2] === "--local";
const rpc = async (method, params = []) => {
  const result = await fetch(endpoint, {
    method: "POST",
    redirect: "error",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  }).then((r) => r.json());
  if (result.error) throw Error(result.error.message);
  return result.result;
};
if (local) {
  assert.equal(await rpc("eth_chainId"), "0x7a69");
  assert.match(await rpc("web3_clientVersion"), /anvil/i);
  const mc = "0xcA11bde05977b3631167028862bE2a173976CA11";
  const code = readFileSync(
    join(contracts, "script/multicall3.bytecode"),
    "utf8",
  ).trim();
  if ((await rpc("eth_getCode", [mc, "latest"])) === "0x")
    await rpc("anvil_setCode", [mc, code]);
  assert.equal(await rpc("eth_getCode", [mc, "latest"]), code);
} else await start();
const ephemeral = generatePrivateKey();
const owner = privateKeyToAccount(ephemeral).address;
if (local) await rpc("anvil_setBalance", [owner, "0x1b1ae4d6e2ef500000"]);
else await fund(owner, 500n * 10n ** 18n);
const env = {
  ...process.env,
  DF_FORK: "true",
  DF_AIPRO: String(!local),
  PRIVATE_KEY: ephemeral,
  NO_PROXY: "127.0.0.1,localhost",
  no_proxy: "127.0.0.1,localhost",
  FOUNDRY_PROFILE: "default",
  PATH: join(contracts, "node_modules/.bin") + ":" + process.env.PATH,
};
function run(bin, args) {
  const result = spawnSync(bin, args, {
    cwd: contracts,
    env,
    encoding: "utf8",
    maxBuffer: 16 * 1024 * 1024,
  });
  const text = (result.stdout + "\n" + result.stderr).replaceAll(
    ephemeral.slice(2),
    "[redacted]",
  );
  if (result.status !== 0) throw Error(text.slice(-3500));
  return text;
}
// Old BSC snapshots contain a deposit-only pool template. Upgrade the
// factory on this guarded fork before MUD writes the immutable World config.
if (!local && !process.env.DF_STAKE_FACTORY) {
  const batch = await snapshot();
  const [creator, committee] = await batch([
    read(factory, "communityFactory() view returns(address)"),
    read(community, "committee() view returns(address)"),
  ]);
  const [manager] = await batch([
    read(committee, "owner() view returns(address)"),
  ]);
  const output = await asLocalOwner(owner, () =>
    run("forge", [
      "script",
      "script/DeployScoreFactory.s.sol:DeployScoreFactory",
      "--sig",
      "run(address)",
      creator,
      "--broadcast",
      "--slow",
      "--rpc-url",
      endpoint,
      "--sender",
      owner,
      "--unlocked",
    ]),
  );
  const upgraded = getAddress(
    output.match(/DF_STAKE_FACTORY\s+(0x[0-9a-f]{40})/i)?.[1] ?? "",
  );
  await fund(manager);
  await send(
    manager,
    payload(committee, "adminAddContract(address)", [upgraded]),
    "approve new score factory",
  );
  env.DF_STAKE_FACTORY = upgraded;
  useForkFactory(upgraded);
  console.log("DF_STAKE_FACTORY=" + upgraded);
}
const deployment = run(process.execPath, [
  "script/mud.mjs",
  "deploy",
  "--rpc",
  endpoint,
  "--rpcBatch",
  "false",
  "--saveDeployment",
  "false",
  "--skipBuild",
  "--forgeScriptOptions=--slow",
]);
const deployed = deployment.match(
  /worldAddress: ['"](0x[0-9a-f]{40})['"],\s*blockNumber: (\d+)/i,
);
assert(
  deployed,
  "Check local deployment receipts. Could not identify the new World.",
);
const world = getAddress(deployed[1]);
console.log("World", world, "first block", deployed[2]);
async function withOwner(task) {
  if (!local) return asLocalOwner(owner, task);
  await rpc("anvil_impersonateAccount", [owner]);
  try {
    return await task();
  } finally {
    await rpc("anvil_stopImpersonatingAccount", [owner]);
  }
}
await withOwner(() =>
  run("forge", [
    "script",
    "browser/DeployBrowserSession.s.sol:DeployBrowserSession",
    "--sig",
    "run(address)",
    world,
    "--rpc-url",
    endpoint,
    "--broadcast",
    "--slow",
    "--sender",
    owner,
    "--unlocked",
  ]),
);
if (local) {
  const { toFunctionSelector } = await import("viem");
  await withOwner(async () => {
    const hash = await rpc("eth_sendTransaction", [
      {
        from: owner,
        to: world,
        data: toFunctionSelector("df__unpause()"),
        gas: "0x989680",
      },
    ]);
    const client = createPublicClient({
      transport: http(endpoint),
      pollingInterval: 300,
    });
    assert.equal(
      (await client.waitForTransactionReceipt({ hash, timeout: 30000 })).status,
      "success",
    );
  });
  console.log("Local round ready", world);
  process.exit(0);
}
const prior = process.argv[2];
const ctx = await bind(world, prior ? getAddress(prior) : undefined);
assert.equal(ctx.owner, owner);
console.log("Ready for local proof generation", world);
