// Loaded by ./mud.mjs for the pinned CLI. All chain reads are made by viem in the main thread.
// MUD 2.2 queues getRecord separately for each system and namespace at stateBlock.
// Group those calls before viem reaches its transport. Do not alter transactions.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const address = "0xcA11bde05977b3631167028862bE2a173976CA11";
const hash = "0xd5c15df687b16f2ff992fc8d767b4216323184a2bbc6ee2f9c398c318e770891";
const pending = new WeakMap();

export function queueRecord(client, request, actions) {
  const { blockNumber, address: world, functionName, abi, args } = request;
  if (typeof blockNumber !== "bigint" || functionName !== "getRecord" || !world || !args?.length) {
    throw Error("Expected a pinned MUD record read");
  }
  let batches = pending.get(client);
  if (!batches) pending.set(client, (batches = new Map()));
  const key = world.toLowerCase() + "/" + blockNumber;
  let calls = batches.get(key);
  if (!calls) {
    batches.set(key, (calls = []));
    queueMicrotask(async () => {
      batches.delete(key);
      try {
        const code = await actions.getCode(client, { address, blockNumber });
        if (!code || actions.keccak256(code) !== hash) throw Error("Unverified Multicall3 runtime at " + blockNumber);
        const rows = await actions.multicall(client, {
          blockNumber,
          multicallAddress: address,
          allowFailure: false,
          batchSize: 8192,
          contracts: calls.map(({ contract }) => contract),
        });
        if (
          rows.length !== calls.length ||
          rows.some((row) => !Array.isArray(row) || row.length !== 3 || row.some((field) => field == null))
        ) {
          throw Error("Incomplete MUD deployment snapshot");
        }
        console.log("Multicall3", world, String(blockNumber), calls.length, "records");
        calls.forEach(({ resolve }, index) => resolve(rows[index]));
      } catch (error) {
        calls.forEach(({ reject }) => reject(error));
      }
    });
  }
  return new Promise((resolve, reject) =>
    calls.push({ contract: { address: world, abi, functionName, args }, resolve, reject }),
  );
}

const target = /\/@latticexyz\/cli\/dist\/commands-[^/]+\.js$/;
const marker = "const [staticData, encodedLengths, dynamicData] = await readContract(client, {";
export function adapt(source) {
  if (source.split(marker).length !== 2 || !source.includes("blockNumber: worldDeploy.stateBlock")) {
    throw Error("MUD CLI changed. Review its deployment reads before proceeding.");
  }
  return (
    `import {queueRecord as dfQueue} from "${import.meta.url}";
    import {getCode as dfGetCode,multicall as dfMulticall} from "viem/actions";
    import {keccak256 as dfHash} from "viem";
    function dfRecord(client,request){return dfQueue(client,request,{getCode:dfGetCode,multicall:dfMulticall,keccak256:dfHash})}
    ` + source.replace(marker, marker.replace("readContract(", "dfRecord("))
  );
}
let genesis;
export function initialize(options) {
  genesis = options.genesis;
}
export function load(url, context, next) {
  if (!target.test(url)) return next(url, context);
  let source = adapt(readFileSync(fileURLToPath(url), "utf8"));
  if (genesis) {
    const spawn = 'execa4("anvil", ["--quiet", ["--port", String(opts.port)]';
    if (source.split(spawn).length !== 2) throw Error("Review MUD test node initialization");
    source = source.replace(spawn, spawn + ', "--init", ' + JSON.stringify(genesis));
  }
  return { format: "module", shortCircuit: true, source };
}
