import assert from "node:assert/strict";
import { parseAbi, parseEventLogs, formatEther } from "viem";
import {
  advance,
  block,
  balance,
  community,
  dead,
  game,
  fund,
  nft,
  order,
  payload,
  query,
  read,
  record,
  rehearsal,
  rejects,
  restore,
  saved,
  send,
  token,
  word,
} from "./chain.mjs";
import {
  agent,
  approve,
  deposit,
  sponsor,
  transferNft,
  nftOwner,
  player,
  stakeStatus,
  unlock,
} from "./assets.mjs";
import { loadRound } from "./play.mjs";

const raw = ([hex]) => (hex === "0x" ? 0n : BigInt(hex));
const total = (pool) =>
  read(pool, "getTotalStakedAmount() view returns(uint256)");
const stake = (pool, who) =>
  read(pool, "getUserStakedAmount(address) view returns(uint256)", [who]);
const score = (world, who) => record(world, "PlayerScore", [word(who)]);
const injected = (calculator) =>
  read(calculator, "totalInjected(address) view returns(uint256)", [community]);
export const rewards = (pool, who) =>
  read(pool, "getPendingAllRewards(address) view returns(uint256,uint256)", [
    who,
  ]);
const events = parseAbi([
  "event InjectedRewards(address indexed injector, uint256 amount, uint256 totalStaked)",
  "event Injected(address community, uint256 hourIndex, uint256 amount, uint256 totalInjectedSoFar)",
]);

export async function buy(ctx, who, name, tier, bps) {
  const { world, spender, pool, calculator, key, fee, write, inspect } = ctx;
  const assetState = () =>
    query(
      balance(who),
      balance(dead),
      balance(community),
      balance(pool),
      balance(spender),
      record(world, "SilverBurnStats"),
      injected(calculator),
      total(pool),
      inspect(name),
      game(world, "quoteBuySilver", [key(name), tier]),
      record(world, "DFXStarConfig"),
    );
  const before = await assetState();
  const [price, silver] = before[9];
  assert.equal(parseInt(before[10][0].slice(-4), 16), bps);
  const deadline = (await block()).timestamp + 300n;
  await send(who, approve(token, spender, price), "approve exact silver quote");
  const receipt = await write(
    who,
    "buySilver",
    [key(name), tier, price, deadline],
    fee,
  );
  const after = await assetState();
  const burn = before[7] ? (price * BigInt(bps)) / 10000n : 0n;
  const toPool = before[7] ? price - burn : 0n;
  const toCommunity = before[7] ? 0n : price;
  assert.equal(before[0] - after[0], price);
  assert.equal(after[1] - before[1], burn);
  assert.equal(after[2] - before[2], toCommunity);
  assert.equal(after[3] - before[3], toPool);
  assert.equal(before[4], 0n);
  assert.equal(after[4], 0n);
  assert.equal(raw(after[5]) - raw(before[5]), burn);
  assert.equal(after[6] - before[6], toCommunity);
  assert.equal(after[8].silver - before[8].silver, silver);
  const logs = parseEventLogs({ abi: events, logs: receipt.logs });
  const poolEvents = logs.filter(
    (log) =>
      log.address.toLowerCase() === pool.toLowerCase() &&
      log.eventName === "InjectedRewards",
  );
  assert.deepEqual(
    poolEvents.map((e) => e.args.amount),
    toPool ? [toPool] : [],
  );
  console.log(
    "AIPRO paid / community / burned / DFX / cumulative burn",
    ...[price, toCommunity, burn, toPool, raw(after[5])].map((x) =>
      formatEther(x),
    ),
  );
  return toPool;
}

export async function lock(ctx, who, id) {
  const { locker } = ctx;
  const [owner, previous] = await query(nftOwner(id), stakeStatus(locker, who));
  assert.equal(owner, who);
  assert(!previous);
  const holder = sponsor(id);
  await fund(holder);
  await send(who, transferNft(who, holder, id), "prepare separate NFT holder");
  await send(holder, approve(nft, locker, id), "approve one game NFT");
  await send(holder, deposit(locker, id, who), "stake NFT for player");
  await rejects(who, unlock(locker, id), "beneficiary cannot withdraw");
  const [held, now] = await query(nftOwner(id), stakeStatus(locker, who));
  assert.equal(held, locker);
  assert(now);
}

export async function convert(ctx, who, name, amount, material = 0) {
  const { world, locker, pool, write, key, fee } = ctx;
  const state = () =>
    query(
      score(world, who),
      stake(pool, who),
      total(pool),
      stakeStatus(locker, who),
      rewards(pool, who),
    );
  const before = await state();
  if (material)
    await write(who, "withdrawMaterial", [key(name), material, amount], fee);
  else await write(who, "withdrawSilver", [key(name), amount], fee);
  const after = await state();
  const factor = [
    1n,
    105n,
    110n,
    120n,
    130n,
    150n,
    180n,
    200n,
    250n,
    300n,
    400n,
    600n,
  ][material];
  const expected = raw(before[0]) + amount * factor;
  assert.equal(raw(after[0]), expected);
  assert.equal(after[1], before[3] ? expected : before[1]);
  assert.equal(after[2] - before[2], after[1] - before[1]);
  assert.equal(after[4][1], before[4][1]);
  assert(after[4][0] >= before[4][0]);
  console.log("score / stake / pool", expected, after[1], after[2]);
}

export async function claim(ctx, who, communitySide) {
  const { pool } = ctx;
  const state = () => query(balance(who), rewards(pool, who));
  const [before, pending] = await state();
  const index = communitySide ? 0 : 1;
  assert(pending[index] > 0n);
  const tx = communitySide
    ? payload(community, "withdrawPoolsRewards(address[]) payable", [[pool]])
    : payload(pool, "claimExternalRewards() payable");
  await send(who, tx, communitySide ? "claim community" : "claim game");
  const [after, remaining] = await state();
  assert.equal(remaining[index], 0n);
  assert.equal(after - before, pending[index]);
  if (!communitySide) await rejects(who, tx, "duplicate game reward claim");
  console.log("paid", formatEther(after - before));
}

async function weightedRewards(ctx) {
  const { manager, settingsFee, clock, pool } = ctx;
  const snap = await saved();
  try {
    await send(
      manager,
      payload(
        community,
        "adminSetPoolRatios(uint16[]) payable",
        [[500, 2500, 1500, 4000, 1000, 500]],
        settingsFee,
      ),
      "local 5% DFX allocation",
    );
    await clock(7200);
    const [a, b] = await query(rewards(pool, player), rewards(pool, agent));
    assert(a[0] > 0n && b[0] > 0n);
    console.log(
      "pending after two hours",
      formatEther(a[0]),
      formatEther(b[0]),
    );
    await convert(ctx, player, "rip", 40000n);
    await clock(3600);
    await convert(ctx, agent, "ripB", 40000n);
    await claim(ctx, agent, true);
    await claim(ctx, player, true);
  } finally {
    await restore(snap);
  }
}

export async function economy(ctx) {
  const { pool, world, owner, clock, move, write, fee, key, planet } = ctx;
  const [empty] = await query(total(pool));
  assert.equal(empty, 0n);
  await buy(ctx, player, "shop", 1, 2000);
  await write(player, "upgradePlanet", [key("shop"), 1n, 0n, 0n], fee);
  assert.equal((await planet("shop")).rangeUpgrades, 1n);
  await buy(ctx, agent, "shopB", 2, 2000);
  await clock(24000);
  const [mine, shopB] = await query(ctx.inspect("mine"), ctx.inspect("shopB"));
  const resource = mine.materialStorage.growth.findIndex(Boolean);
  assert(resource > 0);
  console.log("mine", resource, mine.silver, mine.population);
  await move(player, "mine", "rip", (mine.population * 3n) / 4n, 180000n, [
    { resourceId: resource, amount: 160000n },
  ]);
  await move(agent, "shopB", "ripB", (shopB.population * 3n) / 4n, 80000n);
  await clock(1800);
  await convert(ctx, player, "rip", 40000n);
  await convert(ctx, player, "rip", 40000n, resource);
  const [stillEmpty] = await query(total(pool));
  assert.equal(stillEmpty, 0n);
  await lock(ctx, player, 6n);
  assert((await query(total(pool)))[0] > 0n);
  await convert(ctx, player, "rip", 40000n);
  assert.deepEqual((await query(rewards(pool, player)))[0], [0n, 0n]);
  const first = await buy(ctx, player, "shop", 0, 2000);
  await lock(ctx, agent, 7n);
  await convert(ctx, agent, "ripB", 40000n);
  assert.deepEqual((await query(rewards(pool, agent)))[0], [0n, 0n]);
  await write(owner, "updateSilverBurnBps", [2500]);
  const second = await buy(ctx, agent, "shopB", 0, 2500);
  const [pendingA, pendingB, stakedA, stakedB] = await query(
    rewards(pool, player),
    rewards(pool, agent),
    stake(pool, player),
    stake(pool, agent),
  );
  const precision = 10n ** 12n;
  const share = (second * precision) / (stakedA + stakedB);
  assert.equal(
    pendingA[1],
    (((first * precision) / stakedA + share) * stakedA) / precision,
  );
  // New deposits start with a truncated debt at the previous accumulator.
  const firstAcc = (first * precision) / stakedA;
  const agentDebt = (firstAcc * stakedB) / precision;
  assert.equal(
    pendingB[1],
    ((firstAcc + share) * stakedB) / precision - agentDebt,
  );
  assert(pendingA[1] + pendingB[1] <= first + second);
  assert.equal(pendingA[0] + pendingB[0], 0n);
  await weightedRewards(ctx);
  await convert(ctx, player, "rip", 40000n, resource);
  await claim(ctx, player, false);
  await write(owner, "updateSilverBurnBps", [10000]);
  await buy(ctx, player, "shop", 0, 10000);
  await write(owner, "updateSilverBurnBps", [0]);
  await buy(ctx, agent, "shopB", 0, 0);
  await write(owner, "updateSilverBurnBps", [2000]);
  const [burn, pooled] = await query(
    record(world, "SilverBurnStats"),
    balance(pool),
  );
  assert(raw(burn) > 0n && pooled > 0n);
  console.log(
    "World burned / pool balance",
    formatEther(raw(burn)),
    formatEther(pooled),
  );
}
if (process.argv[1]?.endsWith("/economy.mjs"))
  await rehearsal(async () => economy(await loadRound(process.argv.slice(2))));
