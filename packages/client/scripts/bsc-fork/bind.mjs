import assert from "node:assert/strict";
import {
  getAddress,
  encodeAbiParameters,
  zeroAddress,
  parseEventLogs,
  parseAbi,
} from "viem";
import {
  community,
  factory,
  token,
  nft,
  amm,
  registry,
  id,
  record,
  system,
  snapshot,
  query,
  read,
  game,
  order,
  payload,
  send,
  rejects,
  fund,
  addressOf,
  rehearsal,
} from "./chain.mjs";

// Chain order at the fixture block, checked against the AdminSetPoolRatio receipt.
export const activePools = [
  "0x8588eCE8046377981851caf379bb7C6129CdEd43",
  "0x04654F23d10116063C04a731f049140c915f5016",
  "0x551Dfc54289f72fD8Abc422f8827BAd4DF01368d",
  nft,
  "0x4706431CB8255771B57dA6a88cBb03ad1A73A1b3",
].map((a) => getAddress(a));
export const weights = [1000, 2500, 1500, 4000, 1000];
export const poolOf = (world) =>
  read(factory, "poolOfWorld(address) view returns(address)", [world]);
const get = (address, name) => read(address, name + "() view returns(address)");
const bscField =
  52435875175126190479447740508185965837690552500527637822603658699938581184513n;

export async function context(world, pinned) {
  const batch = pinned ?? (await snapshot());
  const [
    [ownerRecord],
    [config],
    [pass],
    [burnerSystem],
    [test],
    [browser],
    [temp],
    [snark],
    [entryFee],
    field,
    manager,
    committee,
    calculator,
    asset,
    collectionCommunity,
    market,
    pool,
  ] = await batch([
    record(world, "NamespaceOwner", [id("ns", "df")], "world"),
    record(world, "DFXStarConfig"),
    record(world, "GamePassNFT"),
    system(world, "BuySilverSystem"),
    system(world, "TestOnlySystem"),
    system(world, "BrowserSession"),
    record(world, "TempConfigSet"),
    record(world, "SnarkConfig"),
    record(world, "EntryFee"),
    game(world, "proofField"),
    get(community, "owner"),
    get(community, "committee"),
    get(community, "rewardCalculator"),
    get(community, "getCommunityToken"),
    get(nft, "community"),
    get(nft, "ammVault"),
    poolOf(world),
  ]);
  const owner = addressOf(ownerRecord),
    locker = addressOf(pass),
    spender = addressOf(burnerSystem);
  assert.notEqual(owner, zeroAddress);
  assert.equal(addressOf(test), zeroAddress);
  assert.notEqual(addressOf(browser), zeroAddress);
  assert.equal(temp.slice(2, 12), "00ffffffff");
  assert.equal(field, bscField);
  assert.equal(asset, token);
  assert.equal(collectionCommunity, community);
  assert.equal(market, amm);
  assert.equal(addressOf(config, 20), token);
  assert.equal(addressOf(config, 40), factory);
  assert.equal(addressOf(config, 60), community);
  assert.equal(addressOf(config, 80), spender);
  assert([zeroAddress, pool].includes(addressOf(config)));
  const [
    approved,
    settingsFee,
    operationFee,
    collection,
    lockerWorld,
    trustedWorld,
    ammPayment,
    handleRegistry,
    ...pools
  ] = await batch([
    read(committee, "verifyContract(address) view returns(bool)", [factory]),
    read(committee, "getCommunitySettingsFee() view returns(uint256)"),
    read(committee, "getPoolOperationFee() view returns(uint256)"),
    get(locker, "nft"),
    get(locker, "world"),
    get(spender, "trustedWorld"),
    get(amm, "communityToken"),
    get(locker, "handleRegistry"),
    ...activePools.map((_, i) =>
      read(community, "activedPools(uint256) view returns(address)", [
        BigInt(i),
      ]),
    ),
  ]);
  assert(approved);
  assert.equal(operationFee, 0n);
  assert.equal(ammPayment, token);
  assert.equal(handleRegistry, registry);
  assert.equal(collection, nft);
  assert.equal(lockerWorld, world);
  assert.equal(trustedWorld, world);
  assert.deepEqual(pools, activePools);
  const keys = [0, 8, 16, 24].map((offset) =>
    parseInt(snark.slice(2 + offset * 2, 18 + offset * 2), 16),
  );
  assert.equal(keys[3], 8192);
  assert.equal(new Set(keys.slice(0, 3)).size, 3);
  return {
    world,
    owner,
    locker,
    spender,
    pool,
    manager,
    committee,
    calculator,
    settingsFee,
    keys,
    fee: BigInt(entryFee),
    browser: addressOf(browser),
    bound: addressOf(config),
  };
}

export async function bind(world, priorWorld) {
  const batch = await snapshot();
  const ctx = await context(world, batch);
  const { manager, owner, settingsFee } = ctx;
  const prior = priorWorld ? await context(priorWorld, batch) : null;
  if (prior) {
    assert.notEqual(prior.world, world);
    assert.notEqual(prior.locker, ctx.locker);
    assert.notDeepEqual(prior.keys, ctx.keys);
    assert.notEqual(prior.pool, zeroAddress);
  }
  if (ctx.bound !== zeroAddress) {
    console.log("Already bound", ctx.bound);
    return ctx;
  }
  await fund(manager);
  await fund(owner);
  await rejects(owner, order(world, "unpause"), "opening without a pool");
  if (ctx.pool === zeroAddress) {
    const ratios = [...weights, ...(prior ? [0] : []), 0];
    const tx = await send(
      manager,
      payload(
        community,
        "adminAddPool(string,uint16[],address,bytes) payable",
        [
          "DFXStar Score Staking",
          ratios,
          factory,
          encodeAbiParameters([{ type: "address" }], [world]),
        ],
        settingsFee,
      ),
      "add DFX score pool",
    );
    const events = parseEventLogs({
      abi: parseAbi([
        "event AdminSetPoolRatio(address[] pools, uint16[] ratios)",
      ]),
      logs: tx.logs,
    });
    assert.equal(events.length, 1);
    assert.deepEqual(events[0].args.ratios, ratios);
    const [pool] = await query(poolOf(world));
    assert.deepEqual(events[0].args.pools, [
      ...activePools,
      ...(prior ? [prior.pool] : []),
      pool,
    ]);
    ctx.pool = pool;
  }
  const { pool } = ctx;
  assert.notEqual(pool, zeroAddress);
  const binding = order(world, "bindScorePool", [pool]);
  await rejects(manager, binding, "community owner cannot bind the World");
  if (prior) {
    assert.notEqual(prior.pool, pool);
    await rejects(
      owner,
      order(world, "bindScorePool", [prior.pool]),
      "old pool in new World",
    );
  }
  await send(owner, binding, "bind score pool");
  await rejects(owner, binding, "second binding");
  const [boundWorld, boundCommunity, boundFactory, active, [cfg]] = await query(
    get(pool, "world"),
    get(pool, "getCommunity"),
    get(pool, "getFactory"),
    read(community, "poolActived(address) view returns(bool)", [pool]),
    record(world, "DFXStarConfig"),
  );
  assert(active);
  assert.equal(boundWorld, world);
  assert.equal(boundFactory, factory);
  assert.equal(boundCommunity, community);
  assert.equal(addressOf(cfg), pool);
  assert.equal(parseInt(cfg.slice(-4), 16), 2000);
  console.log("Bound", world, pool, ctx.keys);
  return ctx;
}
if (process.argv[1]?.endsWith("/bind.mjs")) {
  await rehearsal(() =>
    bind(
      getAddress(process.argv[2]),
      process.argv[3] && getAddress(process.argv[3]),
    ),
  );
}
