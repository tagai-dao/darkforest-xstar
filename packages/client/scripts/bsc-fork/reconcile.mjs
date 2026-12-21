// Reconcile the burn counter against each successful payment, including 100% burn and empty-pool cases.
import assert from "node:assert/strict";
import {
  createPublicClient,
  formatEther,
  getAddress,
  http,
  parseAbiItem,
  zeroAddress,
} from "viem";
import {
  community,
  dead,
  endpoint,
  game,
  balance,
  read,
  record,
  snapshot,
  start,
  token,
} from "./chain.mjs";
import { context } from "./bind.mjs";
const [address, first] = process.argv.slice(2);
const world = getAddress(address);
const fromBlock = BigInt(first);
await start();
const batch = await snapshot();
const { spender, pool, bound, calculator } = await context(world, batch);
assert.notEqual(pool, zeroAddress);
assert.equal(pool, bound);
const allowance = (target) =>
  read(token, "allowance(address,address) view returns(uint256)", [
    spender,
    target,
  ]);
const [[burn], ended, residual, calculatorAuthorization, poolAuthorization] =
  await batch([
    record(world, "SilverBurnStats"),
    game(world, "gameEnded"),
    balance(spender),
    allowance(calculator),
    allowance(pool),
  ]);
assert.equal(residual, 0n);
assert.equal(calculatorAuthorization, 0n);
assert.equal(poolAuthorization, 0n);
const logs = createPublicClient({
  transport: http(endpoint, {
    batch: false,
    fetchOptions: { redirect: "error" },
  }),
});
const toBlock = batch.blockNumber;
assert(fromBlock > 0n && fromBlock <= toBlock);
const transfer = parseAbiItem(
  "event Transfer(address indexed from, address indexed to, uint256 value)",
);
const injection = parseAbiItem(
  "event InjectedRewards(address indexed injector, uint256 amount, uint256 totalStaked)",
);
const events = new Map();
function row(log) {
  const key = log.transactionHash;
  assert(key && !log.removed);
  if (!events.has(key))
    events.set(key, {
      tx: key,
      block: log.blockNumber,
      paid: 0n,
      community: 0n,
      burned: 0n,
      dfx: 0n,
      indexed: 0n,
    });
  return events.get(key);
}
for (let startBlock = fromBlock; startBlock <= toBlock; startBlock += 500n) {
  const range = {
    fromBlock: startBlock,
    toBlock: startBlock + 499n < toBlock ? startBlock + 499n : toBlock,
    strict: true,
  };
  for (const log of await logs.getLogs({
    ...range,
    address: token,
    event: transfer,
  })) {
    const { from, to, value } = log.args;
    if (to === spender) row(log).paid += value;
    if (from !== spender) continue;
    const dest =
      to === community
        ? "community"
        : to === dead
          ? "burned"
          : to === pool
            ? "dfx"
            : null;
    assert(dest, "Unknown payment recipient");
    row(log)[dest] += value;
  }
  for (const log of await logs.getLogs({
    ...range,
    address: pool,
    event: injection,
  })) {
    assert.equal(
      log.args.injector,
      spender,
      "Unexpected injector in rehearsal",
    );
    row(log).indexed += log.args.amount;
  }
}
const totals = { paid: 0n, community: 0n, burned: 0n, dfx: 0n };
const purchases = Array.from(events.values());
assert(purchases.length > 0, "No silver payments in the block interval");
for (const p of purchases) {
  assert(p.paid > 0n);
  assert.equal(p.paid, p.burned + p.community + p.dfx);
  assert.equal(p.dfx, p.indexed);
  assert(p.community === 0n || p.community === p.paid);
  for (const k of Object.keys(totals)) totals[k] += p[k];
}
assert.equal(totals.burned, burn === "0x" ? 0n : BigInt(burn));
const head = await logs.getBlock({ blockNumber: toBlock });
const format = (p) =>
  Object.fromEntries(Object.keys(totals).map((k) => [k, formatEther(p[k])]));
console.log(
  JSON.stringify(
    {
      world,
      pool,
      token,
      fromBlock: String(fromBlock),
      toBlock: String(toBlock),
      hash: head.hash,
      ended,
      totals: format(totals),
      purchases: purchases.map((p) => ({
        tx: p.tx,
        block: Number(p.block),
        ...format(p),
      })),
    },
    null,
    2,
  ),
);
