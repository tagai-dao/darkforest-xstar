import { ethers } from 'ethers';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createContext, runInContext } from 'node:vm';
import { Worker } from 'node:worker_threads';

const root = fileURLToPath(new URL('../', import.meta.url));
const player = '0x379cd90c1802721dfc3db5381d2437f735cb7c42';
const world = '0xfDf868Ea710FfD8cd33b829c5AFf79eDd15EcD5f';
const multicall = '0xcA11bde05977b3631167028862bE2a173976CA11';
const destination = '00006a5cb165c5c2d8267a9233c594c96ad7e65302cec15796bd2ad1e500486d';
const sources = [
  ['89104','83768','1488','000007a477065a6240f8472e825c8df709de3d4b1f8ebab7ad8d0fb38d0051d2'],
  ['89090','80804','3226','00005608ccc2eaee49bc593ee2a75bd459431018664a817d69192cc9b200acac'],
  ['92044','81798','4807','00008e7a25711fa50000b9b5483dd4a66adee0c9d757c84f60e28a61a9002558'],
];
const target = { hex: destination, x: '87619', ySuffix: '83674', distanceSquared: '7819724410' };
const hash = hex => BigInt('0x' + hex).toString();
const y = suffix => '218882428718392752222464057452572750885483644004160343436982041865758084' + suffix;
const provider = new ethers.providers.JsonRpcProvider('http://127.0.0.1:8545');
const keyFile = process.env.DF_LOCAL_KEY_FILE;
if (!keyFile) throw Error('Configure a local test wallet and save directory first');
const wallet = new ethers.Wallet(JSON.parse(fs.readFileSync(keyFile)).privateKey, provider);
const save = process.env.DF_LOCAL_SAVE_DIR;
if (!save) throw Error('Configure a local test wallet and save directory first');
const log = path.join(save, 'actions.ndjson');
const abi = new ethers.utils.Interface(JSON.parse(fs.readFileSync(path.join(root,'../contracts/out/IWorld.sol/IWorld.json'))).abi);
const store = new ethers.utils.Interface(['function getRecord(bytes32,bytes32[]) view returns(bytes)']);
const multi = new ethers.Contract(multicall, ['function aggregate3(tuple(address target,bool allowFailure,bytes callData)[] calls) payable returns(tuple(bool success,bytes returnData)[])'], provider);

async function snapshot() {
  const block = await provider.getBlock('latest');
  const blockTag = block.number;
  if (ethers.utils.keccak256(await provider.getCode(multicall, blockTag)) !== '0xd5c15df687b16f2ff992fc8d767b4216323184a2bbc6ee2f9c398c318e770891') throw Error('Multicall mismatch');
  async function read(iface, method, argsList) {
    const calls = argsList.map(args => [world, false, iface.encodeFunctionData(method, args)]);
    const results = await multi.callStatic.aggregate3(calls, {blockTag});
    if (results.length !== calls.length || results.some(r => !r.success)) throw Error('Snapshot read failed');
    return results.map(r => iface.decodeFunctionResult(method, r.returnData)[0]);
  }
  const [data] = await read(store, 'getRecord', [['0x746264660000000000000000000000005469636b657200000000000000000000', []]]);
  const raw = Buffer.from(data.slice(2), 'hex');
  if (raw.length !== 25) throw Error('Invalid ticker');
  if (raw[24]) return null;
  const tick = raw.readBigUInt64BE(0) + (BigInt(block.timestamp) - raw.readBigUInt64BE(16)) * raw.readBigUInt64BE(8);
  return read(abi, 'df__readPlanetAt', [...sources.map(s => s[3]), destination].map(h => [hash(h), String(tick)]));
}

const context = createContext({console,Worker,setTimeout,clearTimeout,setImmediate,clearImmediate,queueMicrotask,Buffer,process,URL,TextEncoder,TextDecoder,btoa,atob,performance,Uint8Array,ArrayBuffer});
context.self = context;
context.global = context;
const bundle = fs.readFileSync(path.join(root,'public/snarkjs.min.js'),'utf8');
runInContext(bundle.replace('async function De(t, e) {','async function De(t, e) { t = true;').replace('runtime: {\n          exceptionHandler:', 'runtime: { printErrorMessage() {}, writeBufferMessage() {}, exceptionHandler:'),context);
const proofDir = process.env.DF_TRANSPORT_PROOF_DIR ?? path.join(root, 'src/Shared/snarks');
const wasm = fs.readFileSync(path.join(proofDir, 'move.wasm'));
const zkey = fs.readFileSync(path.join(proofDir, 'move.zkey'));
const proofs = new Map();
const previousRoutes = {
  '89104': '0x68a49d0eeee195a322f8b585ff35991ae0bb58b48e01704a5474bd45bb9f672b',
  '89090': '0x4b464c63eb6147b1121b1be65de52f9d7fb704d25c93e91216c5a0efbe7eb307',
};
const proofWarnings = new Set();
async function proofFor([x1,suffix,distMax,from], target) {
  if (!proofs.has(from) && previousRoutes[x1]) {
    const tx = await provider.getTransaction(previousRoutes[x1]);
    const [proof,input] = abi.decodeFunctionData('df__move',tx.data);
    if (tx.to.toLowerCase() !== world.toLowerCase() || String(input[0]) !== hash(from) || String(input[1]) !== hash(target.hex)) throw Error('Previous route proof mismatch');
    proofs.set(from,[proof,input]);
  }
  if (!proofs.has(from)) {
    const circuit = {x1,y1:y(suffix),x2:target.x,y2:y(target.ySuffix),r:'100000',distMax,PLANETHASH_KEY:'1729',SPACETYPE_KEY:'1730',SCALE:'8192',xMirror:'0',yMirror:'0',targetDistFromOriginSquare:target.distanceSquared};
    const {proof,publicSignals} = await context.snarkjs.groth16.fullProve(circuit, wasm, zkey);
    if (publicSignals.length !== 11 || publicSignals[0] !== hash(from) || publicSignals[1] !== hash(target.hex)) throw Error('Proof mismatch: ' + JSON.stringify(publicSignals));
    proofs.set(from, [[proof.pi_a.slice(0,2),proof.pi_b.slice(0,2).map(pair=>pair.slice(0,2).reverse()),proof.pi_c.slice(0,2)],publicSignals]);
  }
  return proofs.get(from);
}

if (wallet.address.toLowerCase() !== player || (await provider.getNetwork()).chainId !== 31337) throw Error('Wallet or chain mismatch');
fs.accessSync(log, fs.constants.W_OK);
const lock = path.join(save, '.reinforce-90263.lock');
fs.writeFileSync(lock, String(process.pid), {flag:'wx'});
let running = true;
for (const signal of ['SIGTERM','SIGINT']) process.on(signal, () => { running = false; });
const min = (a, b) => a < b ? a : b;
const units = value => BigInt(value.toString());
const registered = planet => planet.owner.toLowerCase() === player && planet.junkOwner.toLowerCase() === player;
const fee = ethers.BigNumber.from('1000000000000');

async function send(method, args, details) {
  const tx = await wallet.sendTransaction({to:world,data:abi.encodeFunctionData(method,args),value:fee,gasLimit:3000000,type:0});
  console.log('Submitted', details.action, tx.hash);
  const receipt = await provider.waitForTransaction(tx.hash,1,45000);
  if (!receipt) throw Error('Missing receipt ' + tx.hash);
  if (receipt.status !== 1) {
    console.error('Reverted', details.action, tx.hash);
    return false;
  }
  const block = await provider.getBlock(receipt.blockNumber);
  fs.appendFileSync(log, JSON.stringify({time:new Date(block.timestamp*1000).toISOString(),strategy:'reinforce-90263.mjs',tx:tx.hash,...details})+'\n');
  console.log('Confirmed', receipt.blockNumber, tx.hash);
  return true;
}

async function runRound() {
  const planets = await snapshot();
  if (!planets || !running) return;
  const rip = planets[sources.length];
  if (!registered(rip) || rip.planetType !== 4) return;
  const cap = units(rip.silverCap);
  if (cap === 0n) return;
  const silverAtRip = units(rip.silver);
  const materialAtRip = rip.materialStorage.amount.map(units);
  let withdrew = false;
  if (silverAtRip > 0n && silverAtRip * 5n >= cap) {
    if (!await send('df__withdrawSilver',[hash(destination),String(silverAtRip)],{action:'withdraw-silver',planet:destination,amount:String(silverAtRip)})) return;
    withdrew = true;
  }
  for (const [materialType, balance] of materialAtRip.entries()) {
    if (!running) return;
    if (balance === 0n || balance * 5n < cap) continue;
    if (!await send('df__withdrawMaterial',[hash(destination),materialType,String(balance)],{action:'withdraw-material',planet:destination,materialType,amount:String(balance)})) return;
    withdrew = true;
  }
  // Wait for a fresh snapshot after withdrawals. Reserve the rip for one incoming load at a time.
  if (withdrew || units(rip.moveQueue.number) !== 0n) return;
  for (const [index, source] of sources.entries()) {
    if (!running) return;
    const planet = planets[index];
    if (!registered(planet)) continue;
    const sourceCap = units(planet.silverCap);
    const amounts = planet.materialStorage.amount.map(units);
    if (sourceCap === 0n || !amounts.some(amount => amount >= sourceCap)) continue;
    const materials = amounts.flatMap((amount, resourceId) => {
      const cargo = min(amount, cap - (materialAtRip[resourceId] ?? 0n));
      return cargo > 0n ? [{resourceId,amount:String(cargo)}] : [];
    });
    if (materials.length === 0) continue;
    const energy = units(planet.population);
    const reserve = (units(planet.populationCap) * 30n + 99n) / 100n;
    if (energy <= reserve) continue;
    const population = String(energy - reserve);
    const silver = String(min(units(planet.silver), cap - silverAtRip));
    if (proofWarnings.has(source[0])) continue;
    let proof, input;
    try {
      [proof,input] = await proofFor(source,target);
    } catch (error) {
      if (!proofWarnings.has(source[0])) console.error('Transport proof unavailable',source[0],error.message);
      proofWarnings.add(source[0]);
      continue;
    }
    if (!running) return;
    const args = [proof,input,population,silver,0,materials];
    try {
      const result = await provider.call({from:player,to:world,data:abi.encodeFunctionData('df__move',args),value:fee});
      if (result !== '0x') {
        if (result === '0x217623c0') proofWarnings.add(source[0]);
        throw Error(result === '0x217623c0' ? 'InvalidMoveProof' : 'Call reverted: ' + result);
      }
    } catch (error) {
      console.error('Transport simulation failed', source[0], error.reason ?? error.message);
      continue;
    }
    await send('df__move',args,{action:'move',from:source[3],to:destination,population,silver,artifactId:'0',materials});
    return;
  }
}

try {
  console.log('Resource transport running', process.pid);
  while (running) {
    await runRound();
    if (running) await new Promise(resolve => setTimeout(resolve,1000));
  }
} finally {
  fs.unlinkSync(lock);
}
