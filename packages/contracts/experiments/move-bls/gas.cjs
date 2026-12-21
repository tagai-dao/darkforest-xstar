const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ethers } = require("../../../client/node_modules/ethers");

const [resultFile, worldAddress, verifierAddress, port = "26831"] = process.argv.slice(2);
const result = JSON.parse(fs.readFileSync(resultFile, "utf8"));
const proof = result.example.proof;
const signals = result.example.publicSignals;
const rpc = new ethers.providers.StaticJsonRpcProvider(`http://127.0.0.1:${Number(port)}`, 31337);

const fp = (word) => ethers.utils.hexZeroPad(ethers.BigNumber.from(word).toHexString(), 64);
const g1 = (point) => point.slice(0, 2).map(fp);
const g2 = (point) => point.slice(0, 2).flatMap((coordinate) => coordinate.map(fp));
const encoded = ethers.utils.hexConcat([...g1(proof.pi_a), ...g2(proof.pi_b), ...g1(proof.pi_c)]);
const moveType = "(uint256,uint256,uint256,uint256,uint256,uint256,uint256,uint256,uint256,uint256,uint256)";
const verifierAbi = new ethers.utils.Interface(["function verifyCore(bytes,uint256[]) view returns (bool)"]);
const worldAbi = new ethers.utils.Interface([
  `function df__moveBls(bytes,${moveType},uint256,uint256,uint256,(uint8,uint256)[]) payable`,
]);
const multicallAddress = "0xcA11bde05977b3631167028862bE2a173976CA11";
const multicallAbi = new ethers.utils.Interface([
  "function aggregate3(tuple(address target,bool allowFailure,bytes callData)[]) payable returns(tuple(bool success,bytes returnData)[])",
]);

function traceFrames(root) {
  return [root, ...(root.calls ?? []).flatMap(traceFrames)];
}

async function main() {
  assert.equal(await rpc.send("eth_chainId", []), "0x7a69");
  assert.equal(signals.length, 11);
  assert.equal(proof.curve, "bls12381");
  const signer = rpc.getSigner(1);
  const code = "0x" + fs.readFileSync(path.resolve(__dirname, "../../script/multicall3.bytecode"), "utf8").trim().replace(/^0x/, "");
  await rpc.send("anvil_setCode", [multicallAddress, code]);
  const block = await rpc.getBlockNumber();
  assert.equal(ethers.utils.keccak256(await rpc.getCode(multicallAddress, block)),
    "0xd5c15df687b16f2ff992fc8d767b4216323184a2bbc6ee2f9c398c318e770891");
  const invalid = [...signals];
  invalid[4] = String(BigInt(invalid[4]) - 1n);
  const calls = [signals, invalid].map((inputs) => [
    verifierAddress, false, verifierAbi.encodeFunctionData("verifyCore", [encoded, inputs]),
  ]);
  assert.equal(calls.length, 2);
  const multicallData = multicallAbi.encodeFunctionData("aggregate3", [calls]);
  const response = await rpc.call({to: multicallAddress, data: multicallData}, block);
  const [results] = multicallAbi.decodeFunctionResult("aggregate3", response);
  assert.equal(results.length, 2);
  assert.deepEqual(results.map(({ success, returnData }) => {
    assert.ok(success);
    return verifierAbi.decodeFunctionResult("verifyCore", returnData)[0];
  }), [true, false], "The browser proof must verify and a modified public distance must fail");

  const verifyData = verifierAbi.encodeFunctionData("verifyCore", [encoded, signals]);
  fs.writeFileSync(path.join(path.dirname(resultFile), "verify-call.json"), JSON.stringify({
    verifyData, runtimeBytecode: await rpc.getCode(verifierAddress, block),
  }));
  // A view verifier can return false instead of reverting when a precompile runs out of gas.
  const coreReceipt = await (await signer.sendTransaction({
    to: verifierAddress, data: verifyData, gasLimit: 1_000_000,
  })).wait();
  const coreTrace = await rpc.send("debug_traceTransaction", [coreReceipt.transactionHash, {tracer: "callTracer"}]);
  assert.equal(BigInt(coreTrace.output), 1n, "Standalone verifier transaction must return true");

  const moveData = worldAbi.encodeFunctionData("df__moveBls", [encoded, signals, 100000, 1000, 0, []]);
  const receipt = await (await signer.sendTransaction({to: worldAddress, data: moveData, value: "1000000000000"})).wait();
  assert.equal(receipt.status, 1);
  const storeSetRecord = ethers.utils.id("Store_SetRecord(bytes32,bytes32[],bytes,bytes32,bytes)");
  const moveTable = "0x746264660000000000000000000000004d6f7665000000000000000000000000";
  assert.ok(receipt.logs.some(({topics}) => topics[0] === storeSetRecord && topics[1] === moveTable), "Move must reach the real fleet queue");
  const trace = await rpc.send("debug_traceTransaction", [receipt.transactionHash, {tracer: "callTracer"}]);
  const frames = traceFrames(trace);
  const verification = frames.find(({to}) => to?.toLowerCase() === verifierAddress.toLowerCase());
  const routedVerification = frames.find(({calls}) => calls?.includes(verification));
  assert.ok(verification && routedVerification, "Expected the World to call the BLS verifier");
  const sample = {
    chainId: 31337,
    verifyOnlyTransactionGas: coreReceipt.gasUsed.toNumber(),
    verifyFrameGas: Number(verification.gasUsed),
    verificationWithWorldGas: Number(routedVerification.gasUsed),
    moveTransactionGas: receipt.gasUsed.toNumber(),
    moveCalldataBytes: ethers.utils.hexDataLength(moveData),
    proofBytes: ethers.utils.hexDataLength(encoded),
    localMoveHash: receipt.transactionHash,
    precompileGas: traceFrames(verification)
      .filter(({to}) => [11, 12, 15].includes(Number(to)))
      .map(({to, gasUsed}) => ({address: to, gas: Number(gasUsed)})),
  };
  fs.writeFileSync(path.join(path.dirname(resultFile), "gas-result.json"), JSON.stringify(sample, null, 2) + "\n");
  const replay = await rpc.send("debug_traceTransaction", [receipt.transactionHash, {tracer: "prestateTracer"}]);
  const accounts = Object.fromEntries(Object.entries(replay)
    .filter(([address]) => BigInt(address) > 0x100n)
    .map(([address, account]) => [address, {
      balance: account.balance,
      nonce: account.nonce === undefined ? undefined : ethers.utils.hexValue(account.nonce),
      code: account.code ?? "0x",
      state: account.storage ?? {},
    }]));
  assert.ok(accounts[worldAddress.toLowerCase()]?.code.length > 2);
  fs.writeFileSync(path.join(path.dirname(resultFile), "move-call.json"), JSON.stringify({
    tx: {from: await signer.getAddress(), to: worldAddress, data: moveData, value: ethers.utils.hexValue(1e12)},
    accounts,
  }));
  console.log(JSON.stringify(sample, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
