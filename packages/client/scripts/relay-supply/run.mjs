import { ethers } from 'ethers';
import { readFileSync, appendFileSync, openSync, closeSync, unlinkSync } from 'node:fs';
import { connect } from 'node:net';
import { createContext, runInContext } from 'node:vm';
import { Worker } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const clientRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const repoRoot = resolve(clientRoot, '../..');
const player = '0x4CD965a737f6D4cfa9C85EBaED1d7958525BbDeD';
const world = '0xfDf868Ea710FfD8cd33b829c5AFf79eDd15EcD5f';
const multicall = '0xcA11bde05977b3631167028862bE2a173976CA11';
const multicallCodeHash = '0xd5c15df687b16f2ff992fc8d767b4216323184a2bbc6ee2f9c398c318e770891';
const signerSocket = '/private/tmp/df-test-signer.sock';
const walletDir = process.env.DF_LOCAL_SAVE_DIR;
if (!walletDir) throw Error('Configure a local test wallet and save directory first');
const logPath = resolve(walletDir, 'actions.ndjson');
const lockPath = resolve(walletDir, '.relay-supply.lock');
const intervalMs = 20_000;
const tickerId = '0x746264660000000000000000000000005469636b657200000000000000000000';
const sources = [
  { x: 80233, y: 400, hash: '0x000097d941308398adcc0a9bfada344c7289e3a7859ae461a0637ceb5a008d55' },
  { x: 81512, y: 1314, hash: '0x0000c1387c1f4401c8c243c634fb88ce78ceea84bce9fcafbb108d1fb4004f51' },
];
const destination = { x: 79105, y: 1681, hash: '0x0000afb8042c34d6954b0169f66b3ae0c17cf3f3e984ccbabb5746c5f100df3c' };
const provider = new ethers.providers.JsonRpcProvider('http://127.0.0.1:8545');
const worldAbi = JSON.parse(readFileSync(resolve(repoRoot, 'packages/contracts/out/IWorld.sol/IWorld.json'))).abi;
const worldInterface = new ethers.utils.Interface(worldAbi);
const multicallInterface = new ethers.utils.Interface([
  'function aggregate3(tuple(address target,bool allowFailure,bytes callData)[] calls) view returns(tuple(bool success,bytes returnData)[])',
]);
const storeInterface = new ethers.utils.Interface(['function getRecord(bytes32,bytes32[]) view returns(bytes,bytes32,bytes)']);
const proofCache = new Map();
let stopped = false;

function socketRequest(message) {
  return new Promise((resolveRequest, reject) => {
    const socket = connect(signerSocket);
    let response = '';
    socket.on('error', reject);
    socket.on('data', chunk => { response += chunk; });
    socket.on('end', () => {
      try {
        const result = JSON.parse(response);
        if (result.error) reject(new Error(result.error));
        else resolveRequest(result);
      } catch (error) { reject(error); }
    });
    socket.write(JSON.stringify(message) + '\n');
  });
}

async function multicallRead(callData, blockTag) {
  const data = multicallInterface.encodeFunctionData('aggregate3', [
    callData.map(data => ({ target: world, allowFailure: false, callData: data })),
  ]);
  const result = multicallInterface.decodeFunctionResult(
    'aggregate3', await provider.call({ to: multicall, data }, blockTag),
  )[0];
  if (result.length !== callData.length) throw new Error('Multicall result count mismatch');
  return result.map((item, index) => {
    if (!item.success) throw new Error(`Multicall subcall ${index} failed`);
    return item.returnData;
  });
}

async function snapshot() {
  const block = await provider.getBlock('latest');
  const [tickerResult] = await multicallRead([
    storeInterface.encodeFunctionData('getRecord', [tickerId, []]),
  ], block.number);
  const packed = Buffer.from(storeInterface.decodeFunctionResult('getRecord', tickerResult)[0].slice(2), 'hex');
  if (packed.length < 25) throw new Error('Ticker record missing');
  const storedTick = Number(packed.readBigUInt64BE(0));
  const tickRate = Number(packed.readBigUInt64BE(8));
  const timestamp = Number(packed.readBigUInt64BE(16));
  const tick = storedTick + (packed[24] ? 0 : Math.max(0, block.timestamp - timestamp) * tickRate);
  if (!Number.isSafeInteger(tick)) throw new Error('Tick exceeds safe integer range');
  const results = await multicallRead(
    [...sources, destination].map(planet => worldInterface.encodeFunctionData('df__readPlanetAt', [planet.hash, tick])),
    block.number,
  );
  const planets = results.map(result => worldInterface.decodeFunctionResult('df__readPlanetAt', result)[0]);
  return { block: block.number, tick, sources: planets.slice(0, 2), destination: planets[2] };
}

const field = 21888242871839275222246405745257275088548364400416034343698204186575808495617n;
function fieldValue(value) { return ((BigInt(value) % field) + field) % field; }

async function moveProof(source) {
  if (proofCache.has(source.hash)) return proofCache.get(source.hash);
  const snarkSource = readFileSync(resolve(clientRoot, 'public/snarkjs.min.js'), 'utf8');
  const context = createContext({ console, Worker, setTimeout, clearTimeout, setImmediate, clearImmediate,
    queueMicrotask, Buffer, process, URL, TextEncoder, TextDecoder, btoa, atob, performance, Uint8Array, ArrayBuffer });
  context.self = context;
  context.global = context;
  runInContext(snarkSource.replace('async function De(t, e) {', 'async function De(t, e) { t = true;'), context);
  const input = {
    x1: fieldValue(source.x).toString(), y1: fieldValue(source.y).toString(),
    x2: fieldValue(destination.x).toString(), y2: fieldValue(destination.y).toString(),
    r: '100000', distMax: String(Math.ceil(Math.hypot(destination.x - source.x, destination.y - source.y))),
    PLANETHASH_KEY: '1729', SPACETYPE_KEY: '1730', SCALE: '8192', xMirror: '0', yMirror: '0',
    targetDistFromOriginSquare: String(destination.x ** 2 + destination.y ** 2),
  };
  const { proof, publicSignals } = await context.snarkjs.groth16.fullProve(
    input,
    readFileSync(resolve(clientRoot, 'src/Shared/snarks/move.wasm')),
    readFileSync(resolve(clientRoot, 'src/Shared/snarks/move.zkey')),
  );
  if (BigInt(publicSignals[0]) !== BigInt(source.hash) || BigInt(publicSignals[1]) !== BigInt(destination.hash)) {
    throw new Error(`Move proof hash mismatch for ${source.x},${source.y}`);
  }
  const args = [proof.pi_a.slice(0, 2), proof.pi_b.slice(0, 2).map(part => part.slice(0, 2).reverse()),
    proof.pi_c.slice(0, 2), publicSignals];
  proofCache.set(source.hash, args);
  return args;
}

async function sendMove(source, amount, proof) {
  const data = worldInterface.encodeFunctionData('df__move', [proof.slice(0, 3), proof[3], amount, 0, 0, []]);
  const nonce = await provider.getTransactionCount(player);
  const gasPrice = await provider.getGasPrice();
  const signed = await socketRequest({ action: 'sign', tx: {
    type: 'legacy', chainId: 31337, nonce, to: world, data,
    value: 1e12, gas: 3_000_000, gasPrice: gasPrice.toNumber(),
  } });
  if (ethers.utils.parseTransaction(signed.serialized).from.toLowerCase() !== player.toLowerCase()) {
    throw new Error('Signer returned a transaction from another wallet');
  }
  const transaction = await provider.sendTransaction(signed.serialized);
  const receipt = await transaction.wait();
  if (receipt.status !== 1) throw new Error(`Move failed: ${transaction.hash}`);
  const block = await provider.getBlock(receipt.blockNumber);
  const entry = {
    time: new Date(block.timestamp * 1000).toISOString(), strategy: 'manual.md', action: 'move',
    detail: '95% threshold; reserve 20% of energy cap; transfer to relay', tx: transaction.hash,
    from: source.hash.slice(2), to: destination.hash.slice(2),
  };
  if (!readFileSync(logPath, 'utf8').includes(transaction.hash)) appendFileSync(logPath, JSON.stringify(entry) + '\n');
  console.log(JSON.stringify({ event: 'move', source: [source.x, source.y], sent: amount, tx: transaction.hash, block: receipt.blockNumber }));
}

async function runRound() {
  const state = await snapshot();
  const targetOwner = state.destination.owner.toLowerCase();
  if (targetOwner !== ethers.constants.AddressZero.toLowerCase() && targetOwner !== player.toLowerCase()) {
    throw new Error('Relay is owned by another player');
  }
  const plans = sources.flatMap((source, index) => {
    const planet = state.sources[index];
    if (planet.owner.toLowerCase() !== player.toLowerCase() || planet.junkOwner.toLowerCase() !== player.toLowerCase()) {
      throw new Error(`Source ${source.x},${source.y} is no longer owned and registered`);
    }
    const energy = Number(planet.population);
    const cap = Number(planet.populationCap);
    if (!Number.isSafeInteger(energy) || !Number.isSafeInteger(cap)) throw new Error('Energy exceeds safe integer range');
    if (energy * 100 < cap * 95) return [];
    const amount = energy - Math.ceil(cap * 0.2);
    return amount > 0 ? [{ source, amount }] : [];
  });
  for (const plan of plans) {
    const proof = await moveProof(plan.source);
    await sendMove(plan.source, plan.amount, proof);
  }
}

async function main() {
  let lock;
  try { lock = openSync(lockPath, 'wx'); }
  catch { throw new Error(`Another relay supply runner may hold ${lockPath}`); }
  try {
    const chain = await provider.getNetwork();
    if (chain.chainId !== 31337) throw new Error(`Wrong chain ${chain.chainId}`);
    if (await provider.getCode(world) === '0x') throw new Error('World has no code');
    const code = await provider.getCode(multicall);
    if (ethers.utils.keccak256(code).toLowerCase() !== multicallCodeHash) throw new Error('Multicall3 code mismatch');
    const signer = await socketRequest({ action: 'address' });
    if (String(signer.address).toLowerCase() !== player.toLowerCase()) throw new Error('Signer address mismatch');
    while (!stopped) {
      await runRound();
      if (!stopped && !process.argv.includes('--once')) await new Promise(done => setTimeout(done, intervalMs));
      else break;
    }
  } finally {
    closeSync(lock);
    unlinkSync(lockPath);
  }
}

process.on('SIGINT', () => { stopped = true; });
process.on('SIGTERM', () => { stopped = true; });
main().catch(error => { console.error(error); process.exitCode = 1; });
