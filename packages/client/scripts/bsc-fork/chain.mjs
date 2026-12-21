// Rehearsal transport. Never accept a public write endpoint or a user signer.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  createPublicClient,
  encodeFunctionData,
  getAddress,
  http,
  keccak256,
  parseAbi,
  toHex,
  zeroAddress,
} from "viem";
import { bsc } from "viem/chains";

// Only allow explicitly pinned BSC fork origins. Verify the block hash before local writes.
const origins = new Map([
  [
    139652634,
    "0xd2e84c425c3586317f7f9772a24a4e8c4db00fb87265e19cfb505d6898b4b0cc",
  ],
  [
    139662898,
    "0x64809a921375bf7cb4bb89fb71d2eabbf1ad297d2679bf6297ad5df261db49f7",
  ],
]);
const fixtureBlock = Number(process.env.DF_FIXTURE_HEIGHT ?? 139652634);
assert(origins.has(fixtureBlock), "Unrecognized BSC fork origin");
const parent = "http://127.0.0.1:18546";
const nested = process.env.DF_NESTED_FORK === "1";
const port = Number(process.env.DF_FORK_PORT ?? 18546);
assert(
  Number.isInteger(port) && port >= 1024 && port <= 65535,
  "Expected a local port",
);
export const endpoint = nested
  ? "http://127.0.0.1:18551"
  : "http://127.0.0.1:" + port;
const base = nested
  ? createPublicClient({
      transport: http(parent, {
        batch: false,
        fetchOptions: { redirect: "error" },
      }),
    })
  : undefined;
const local = createPublicClient({
  chain: { ...bsc, id: 31337 },
  cacheTime: 0,
  transport: http(endpoint, {
    batch: false,
    timeout: 120000,
    retryCount: 0,
    fetchOptions: { redirect: "error" },
  }),
});
const rpc = (method, params = []) => local.request({ method, params });
const multicallAddress = bsc.contracts.multicall3.address;
const mcHash =
  "0xd5c15df687b16f2ff992fc8d767b4216323184a2bbc6ee2f9c398c318e770891";
export const token = getAddress("0xfa81c13f979f0dff4a40b68c4aba147fa0723333");
export const community = getAddress(
  "0x67DdB10B8F15a1D87a2237d9b51b97fc00e1FC7F",
);
export let factory = getAddress(
  process.env.DF_STAKE_FACTORY ?? "0xC3C8180A675E9Fd83Cb0deB15b4af3e95613820F",
);
export function useForkFactory(address) {
  factory = getAddress(address);
}
export const nft = getAddress("0xe86c2E52A5Ebaf4afd18020834D5c771Aff59cDE");
export const amm = getAddress("0xA6C5DfCd15F1c2B212bb7B911d7c2eaD49ceBF3C");
export const registry = getAddress(
  "0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F",
);
export const dead = getAddress("0x000000000000000000000000000000000000dead");
export const schema = JSON.parse(
  readFileSync(
    new URL("../../../contracts/out/IWorld.sol/IWorld.json", import.meta.url),
  ),
).abi;
export const id = (type, ns, name = "") =>
  "0x" +
  Buffer.from(type + ns)
    .toString("hex")
    .padEnd(32, "0") +
  Buffer.from(name).toString("hex").padEnd(32, "0");
export const word = (value) => toHex(BigInt(value), { size: 32 });
export const addressOf = (data, offset = 0) =>
  getAddress("0x" + data.slice(2 + offset * 2, 42 + offset * 2));
export const read = (address, signature, args = []) => ({
  address,
  abi: parseAbi(["function " + signature]),
  functionName: signature.split("(")[0],
  args,
});
export const balance = (holder, asset = token) =>
  read(asset, "balanceOf(address) view returns(uint256)", [holder]);
export const game = (address, name, args = []) => ({
  address,
  abi: schema,
  functionName: "df__" + name,
  args,
});
export const record = (world, name, keys = [], ns = "df") => ({
  address: world,
  abi: schema,
  functionName: "getRecord",
  args: [id("tb", ns, name), keys],
});
export const system = (world, name, ns = "df") =>
  record(world, "Systems", [id("sy", ns, name)], "world");
export const payload = (address, signature, args = [], value = 0n) => ({
  to: address,
  data: encodeFunctionData(read(address, signature, args)),
  value,
});
export const order = (world, name, args = [], value = 0n) => ({
  to: world,
  data: encodeFunctionData(game(world, name, args)),
  value,
});
export const block = () => local.getBlock({ blockTag: "latest" });
export const saved = () => rpc("evm_snapshot");
export const restore = async (snapshot) =>
  assert.equal(await rpc("evm_revert", [snapshot]), true);
export async function guard() {
  const node = await rpc("anvil_nodeInfo");
  assert.equal(node.environment.chainId, 31337);
  if (base) {
    assert.equal(node.forkConfig?.forkUrl, parent);
    const origin = await base.request({ method: "anvil_nodeInfo", params: [] });
    assert.equal(origin.environment.chainId, 31337);
    assert.equal(origin.forkConfig.forkBlockNumber, fixtureBlock);
    assert(node.forkConfig.forkBlockNumber > fixtureBlock);
  } else assert.equal(node.forkConfig?.forkBlockNumber, fixtureBlock);
  assert.equal(node.hardFork, "Prague");
}
export async function start() {
  await guard();
  const fork = await (base ?? local).getBlock({
    blockNumber: BigInt(fixtureBlock),
  });
  if (base) {
    const node = await rpc("anvil_nodeInfo");
    const blockNumber = BigInt(node.forkConfig.forkBlockNumber);
    assert.equal(
      (await local.getBlock({ blockNumber })).hash,
      (await base.getBlock({ blockNumber })).hash,
    );
  }
  assert.equal(fork.hash, origins.get(fixtureBlock));
  const height = await local.getBlockNumber();
  const code = await local.getCode({
    address: multicallAddress,
    blockNumber: height,
  });
  assert.equal(keccak256(code), mcHash);
}
export async function fund(account, amount = 20n * 10n ** 18n) {
  await guard();
  await rpc("anvil_setBalance", [account, toHex(amount)]);
}
export async function advance(seconds) {
  await guard();
  await rpc("evm_increaseTime", [Number(seconds)]);
  await rpc("evm_mine");
}
export async function snapshot() {
  const blockNumber = await local.getBlockNumber({ cacheTime: 0 });
  const batch = async (contracts) => {
    const rows = await local.multicall({
      multicallAddress,
      blockNumber,
      contracts,
      allowFailure: false,
      batchSize: 0,
    });
    assert.equal(contracts.length, rows.length);
    assert(rows.every((value) => value !== undefined && value !== null));
    return rows;
  };
  batch.blockNumber = blockNumber;
  return batch;
}
export async function query(...calls) {
  return (await snapshot())(calls);
}
export function quoteClient(batch) {
  assert.equal(typeof batch.blockNumber, "bigint");
  // The front-end uses BSC deployment addresses. Only relay pinned Multicall3 reads to the isolated clone.
  return {
    chain: bsc,
    getBlockNumber: async () => batch.blockNumber,
    multicall: (options) => {
      assert.equal(options.multicallAddress, multicallAddress);
      assert.equal(options.blockNumber, batch.blockNumber);
      assert.equal(options.allowFailure, false);
      return local.multicall(options);
    },
  };
}
export async function asLocalOwner(account, task) {
  await guard();
  await rpc("anvil_impersonateAccount", [account]);
  try {
    return await task();
  } finally {
    await rpc("anvil_stopImpersonatingAccount", [account]);
  }
}
export async function send(from, tx, description) {
  await guard();
  assert.notEqual(from, zeroAddress);
  const call = {
    from,
    to: tx.to,
    data: tx.data,
    value: toHex(tx.value ?? 0n),
    gas: toHex(15000000),
  };
  await rpc("anvil_impersonateAccount", [from]);
  let hash;
  try {
    hash = await rpc("eth_sendTransaction", [call]);
    // Ensure the local block exists before looking up the receipt on a remote-backed fork.
    await rpc("evm_mine");
    const receipt = await local.getTransactionReceipt({ hash });
    if (receipt.status !== "success") {
      await rpc("eth_call", [call, toHex(receipt.blockNumber - 1n)]);
      throw Error("Transaction reverted");
    }
    console.log(
      String(receipt.blockNumber),
      description,
      String(receipt.gasUsed),
    );
    return receipt;
  } catch (error) {
    throw Error(
      description +
        " " +
        (hash ?? "") +
        ": " +
        (error.details ?? error.shortMessage ?? error.message),
      { cause: error },
    );
  } finally {
    await rpc("anvil_stopImpersonatingAccount", [from]);
  }
}
export async function rejects(from, tx, label) {
  await guard();
  try {
    // A single sender-specific write simulation. All state snapshots use query().
    await rpc("eth_call", [
      { from, to: tx.to, data: tx.data, value: toHex(tx.value ?? 0n) },
      "latest",
    ]);
  } catch (error) {
    if (!/revert/i.test(error.details ?? error.message)) throw error;
    console.log("blocked", label);
    return;
  }
  throw Error("Unexpected success: " + label);
}
export async function rehearsal(action) {
  await start();
  const initial = await saved();
  try {
    return await action();
  } catch (error) {
    try {
      await restore(initial);
    } catch (failure) {
      console.error(
        "Local rollback failed",
        failure.shortMessage ?? failure.message,
      );
    }
    console.error(error.shortMessage ?? error.message);
    if (error.details) console.error(error.details);
    console.error(
      error.stack
        ?.split("\n")
        .filter((line) => line.includes("bsc-fork"))
        .slice(0, 5)
        .join("\n"),
    );
    process.exitCode = 1;
  }
}
