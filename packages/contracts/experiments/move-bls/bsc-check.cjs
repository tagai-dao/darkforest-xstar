const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ethers } = require("../../../client/node_modules/ethers");

async function main() {
  const [callFile, rpcUrl = "https://bsc-dataseed.bnbchain.org"] = process.argv.slice(2);
  const fixture = JSON.parse(fs.readFileSync(callFile, "utf8"));
  const rpc = new ethers.providers.StaticJsonRpcProvider(rpcUrl, 56);
  assert.equal(await rpc.send("eth_chainId", []), "0x38");
  const block = await rpc.send("eth_blockNumber", []);
  const address = "0x000000000000000000000000000000000000b153";
  assert.equal(await rpc.send("eth_getCode", [address, block]), "0x");
  const tx = { to: address, data: fixture.verifyData, gas: "0xf4240" };
  const override = { [address]: { code: fixture.runtimeBytecode } };
  const verified = await rpc.send("eth_call", [tx, block, override]);
  assert.equal(BigInt(verified), 1n, "BSC must accept the browser proof");
  let estimateGas;
  try {
    const gas = await rpc.send("eth_estimateGas", [tx, block, override]);
    if (BigInt(await rpc.send("eth_call", [{...tx, gas}, block, override])) !== 1n) {
      throw new Error("Returned estimate does not leave enough gas for a true result");
    }
    estimateGas = Number(gas);
  } catch (error) {
    console.error("Gas estimate unavailable:", error.error?.message ?? error.reason ?? error.message);
  }
  const move = JSON.parse(fs.readFileSync(path.join(path.dirname(callFile), "move-call.json"), "utf8"));
  const moveEstimateGas = Number(await rpc.send("eth_estimateGas", [move.tx, block, move.accounts]));
  console.log(JSON.stringify({ chainId: 56, block: Number(block), verified: true, estimateGas, moveEstimateGas }));
}

main().catch((error) => {
  console.error(error.error?.message ?? error.reason ?? error.message);
  process.exitCode = 1;
});
