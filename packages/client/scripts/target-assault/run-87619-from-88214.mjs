import { ethers } from 'ethers';
import { readFileSync, appendFileSync, openSync, closeSync, unlinkSync } from 'node:fs';
import { createContext, runInContext } from 'node:vm';
import { Worker } from 'node:worker_threads';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const client = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const world = '0xfDf868Ea710FfD8cd33b829c5AFf79eDd15EcD5f';
const mc = '0xcA11bde05977b3631167028862bE2a173976CA11';
const mcHash = '0xd5c15df687b16f2ff992fc8d767b4216323184a2bbc6ee2f9c398c318e770891';
const player = '0x379cD90c1802721Dfc3Db5381d2437F735cb7C42';
const source = { x: 88214, y: -11654, hash: '0x00003a4456e558db492f06647c4e685328fb26a63bd81f0a12a8affb34039848' };
const target = { x: 87619, y: -11943, hash: '0x00006a5cb165c5c2d8267a9233c594c96ad7e65302cec15796bd2ad1e500486d', biome: 14 };
const walletDir = process.env.DF_LOCAL_SAVE_DIR;
if (!walletDir) throw Error('Configure a local test wallet and save directory first');
const keyFile = process.env.DF_LOCAL_KEY_FILE;
if (!keyFile) throw Error('Configure a local test wallet and save directory first');
const lockFile = resolve(walletDir, '.target-assault-87619-from-88214.lock');
const actionsFile = resolve(walletDir, 'actions.ndjson');
const transactionLock = resolve(walletDir, '.wallet-transactions.lock');
const tickerTable = '0x746264660000000000000000000000005469636b657200000000000000000000';
const provider = new ethers.providers.JsonRpcProvider('http://127.0.0.1:8545');
const key = JSON.parse(readFileSync(keyFile, 'utf8')).privateKey;
const wallet = new ethers.Wallet(key, provider);
const worldInterface = new ethers.utils.Interface(JSON.parse(readFileSync(resolve(client, '../contracts/out/IWorld.sol/IWorld.json'))).abi);
const mcInterface = new ethers.utils.Interface(['function aggregate3(tuple(address target,bool allowFailure,bytes callData)[] calls) view returns(tuple(bool success,bytes returnData)[])']);
const storeInterface = new ethers.utils.Interface(['function getRecord(bytes32,bytes32[]) view returns(bytes,bytes32,bytes)']);
let stop = false;
process.on('SIGINT', () => { stop = true; });
process.on('SIGTERM', () => { stop = true; });

async function readBatch(data, block) {
  const encoded = mcInterface.encodeFunctionData('aggregate3', [data.map(callData => ({ target: world, allowFailure: false, callData }))]);
  const result = mcInterface.decodeFunctionResult('aggregate3', await provider.call({ to: mc, data: encoded }, block))[0];
  if (result.length !== data.length || result.some(item => !item.success)) throw new Error('Multicall subcall failed');
  return result.map(item => item.returnData);
}

async function readState() {
  const block = await provider.getBlock('latest');
  const [ticker] = await readBatch([storeInterface.encodeFunctionData('getRecord', [tickerTable, []])], block.number);
  const bytes = Buffer.from(storeInterface.decodeFunctionResult('getRecord', ticker)[0].slice(2), 'hex');
  if (bytes.length < 25) throw new Error('Missing Ticker record');
  const tick = Number(bytes.readBigUInt64BE(0)) + (bytes[24] ? 0 : Math.max(0, block.timestamp - Number(bytes.readBigUInt64BE(16))) * Number(bytes.readBigUInt64BE(8)));
  if (!Number.isSafeInteger(tick)) throw new Error('Invalid tick');
  const [a, b] = await readBatch([source, target].map(planet => worldInterface.encodeFunctionData('df__readPlanetAt', [planet.hash, tick])), block.number);
  return { block: block.number, tick, from: worldInterface.decodeFunctionResult('df__readPlanetAt', a)[0], to: worldInterface.decodeFunctionResult('df__readPlanetAt', b)[0] };
}

const prime = 21888242871839275222246405745257275088548364400416034343698204186575808495617n;
const field = value => ((BigInt(value) % prime) + prime) % prime;
function prover() {
  const context = createContext({ console, Worker, setTimeout, clearTimeout, setImmediate, clearImmediate, queueMicrotask,
    Buffer, process, URL, TextEncoder, TextDecoder, btoa, atob, performance, Uint8Array, ArrayBuffer });
  context.self = context;
  context.global = context;
  runInContext(readFileSync(resolve(client, 'public/snarkjs.min.js'), 'utf8').replace('async function De(t, e) {', 'async function De(t, e) { t = true;'), context);
  return context.snarkjs;
}
async function proveMove(snarkjs) {
  const input = { x1: field(source.x).toString(), y1: field(source.y).toString(), x2: field(target.x).toString(), y2: field(target.y).toString(),
    r: '100000', distMax: String(Math.ceil(Math.hypot(source.x - target.x, source.y - target.y))),
    PLANETHASH_KEY: '1729', SPACETYPE_KEY: '1730', SCALE: '8192', xMirror: '0', yMirror: '0',
    targetDistFromOriginSquare: String(target.x ** 2 + target.y ** 2) };
  const { proof, publicSignals } = await snarkjs.groth16.fullProve(input, readFileSync(resolve(client, 'src/Shared/snarks/move.wasm')), readFileSync(resolve(client, 'src/Shared/snarks/move.zkey')));
  if (BigInt(publicSignals[0]) !== BigInt(source.hash) || BigInt(publicSignals[1]) !== BigInt(target.hash)) throw new Error('Move proof hash mismatch');
  return [proof.pi_a.slice(0, 2), proof.pi_b.slice(0, 2).map(pair => pair.slice(0, 2).reverse()), proof.pi_c.slice(0, 2), publicSignals];
}
async function proveJunk(snarkjs) {
  const input = { x: field(target.x).toString(), y: field(target.y).toString(), PLANETHASH_KEY: '1729', BIOMEBASE_KEY: '1731', SCALE: '8192', xMirror: '0', yMirror: '0' };
  const { proof, publicSignals } = await snarkjs.groth16.fullProve(input, readFileSync(resolve(client, 'src/Shared/snarks/biomebase.wasm')), readFileSync(resolve(client, 'src/Shared/snarks/biomebase.zkey')));
  if (BigInt(publicSignals[0]) !== BigInt(target.hash) || Number(publicSignals[1]) !== target.biome) throw new Error('Junk proof mismatch');
  return [proof.pi_a.slice(0, 2), proof.pi_b.slice(0, 2).map(pair => pair.slice(0, 2).reverse()), proof.pi_c.slice(0, 2)];
}
async function submit(action, data, extra) {
  let transactionFd;
  while (!stop && transactionFd === undefined) {
    try { transactionFd = openSync(transactionLock, 'wx'); }
    catch (error) { if (error.code !== 'EEXIST') throw error; await new Promise(done => setTimeout(done, 500)); }
  }
  if (transactionFd === undefined) throw new Error('Stopped while waiting for transaction lock');
  try {
  const tx = await wallet.sendTransaction({ to: world, data, value: ethers.BigNumber.from('1000000000000'), gasLimit: 3000000, type: 0 });
  const receipt = await tx.wait();
  if (receipt.status !== 1) throw new Error(`${action} failed: ${tx.hash}`);
  const block = await provider.getBlock(receipt.blockNumber);
  if (!readFileSync(actionsFile, 'utf8').includes(tx.hash)) appendFileSync(actionsFile, JSON.stringify({
    time: new Date(block.timestamp * 1000).toISOString(), strategy: 'manual.md', action, tx: tx.hash, ...extra,
  }) + '\n');
  console.log(JSON.stringify({ action, tx: tx.hash, block: receipt.blockNumber, ...extra }));
  } finally { closeSync(transactionFd); unlinkSync(transactionLock); }
}

async function main() {
  let lock;
  try { lock = openSync(lockFile, 'wx'); } catch { throw new Error('Assault runner already started or stale lock exists'); }
  try {
    if ((await provider.getNetwork()).chainId !== 31337 || wallet.address.toLowerCase() !== player.toLowerCase()) throw new Error('Chain or wallet mismatch');
    if (await provider.getCode(world) === '0x' || ethers.utils.keccak256(await provider.getCode(mc)).toLowerCase() !== mcHash) throw new Error('Deployment mismatch');
    const snarkjs = prover();
    const moveProof = await proveMove(snarkjs);
    while (!stop) {
      const state = await readState();
      const owner = state.to.owner.toLowerCase();
      if (owner === player.toLowerCase()) {
        if (state.to.junkOwner.toLowerCase() !== player.toLowerCase()) {
          const junkProof = await proveJunk(snarkjs);
          await submit('add-junk', worldInterface.encodeFunctionData('df__addJunk', [target.hash, target.biome, junkProof]), { planet: target.hash.slice(2) });
        }
        console.log(JSON.stringify({ status: 'captured', target: [target.x, target.y], block: state.block }));
        break;
      }
      if (owner !== ethers.constants.AddressZero.toLowerCase()) throw new Error('Target was captured by another wallet');
      if (state.from.owner.toLowerCase() !== player.toLowerCase() || state.from.junkOwner.toLowerCase() !== player.toLowerCase()) throw new Error('Source ownership changed');
      const energy = Number(state.from.population), cap = Number(state.from.populationCap);
      if (!Number.isSafeInteger(energy) || !Number.isSafeInteger(cap)) throw new Error('Energy overflow');
      if (energy * 100 >= cap * 95) {
        const amount = energy - Math.ceil(cap * 0.2);
        if (amount > 0) await submit('move', worldInterface.encodeFunctionData('df__move', [moveProof.slice(0, 3), moveProof[3], amount, 0, 0, []]),
          { from: source.hash.slice(2), to: target.hash.slice(2), sent: amount, detail: '95% threshold; reserve 20% energy cap' });
      }
      if (!stop) await new Promise(done => setTimeout(done, 5_000));
    }
  } finally { closeSync(lock); unlinkSync(lockFile); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
