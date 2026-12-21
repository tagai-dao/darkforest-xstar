import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  encodeAbiParameters,
  getAddress,
  parseAbiParameters,
  parseEther,
  zeroAddress,
} from "viem";
import {
  send,
  rejects,
  read,
  order,
  payload,
  record,
  query,
  word,
  id,
  advance,
  game,
  block,
  rehearsal,
  balance,
  nft,
} from "./chain.mjs";
import { context } from "./bind.mjs";
import { player, agent, other, signer, handle } from "./assets.mjs";

export async function loadRound(files, pinned) {
  const [{ scenario, proofs }, ...additional] = files.map((file) =>
    JSON.parse(readFileSync(file, "utf8")),
  );
  const { points } = scenario;
  for (const extra of additional) {
    assert.equal(extra.scenario.world, scenario.world);
    for (const key of [
      "planetHashKey",
      "spaceTypeKey",
      "biomeBaseKey",
      "perlinLengthScale",
    ])
      assert.equal(extra.scenario[key], scenario[key]);
    for (const [name, point] of Object.entries(extra.scenario.points)) {
      if (Object.hasOwn(points, name))
        assert.deepEqual(point, points[name], "Conflicting point " + name);
    }
    Object.assign(points, extra.scenario.points);
    Object.assign(proofs, extra.proofs);
  }
  const ctx = await context(getAddress(scenario.world), pinned);
  const { world, keys } = ctx;
  assert.deepEqual(keys, [
    scenario.planetHashKey,
    scenario.biomeBaseKey,
    scenario.spaceTypeKey,
    scenario.perlinLengthScale,
  ]);
  const { fee } = ctx;
  const key = (name) => BigInt(points[name].id);
  const inspect = (name) => game(world, "readPlanet", [key(name)]);
  const planet = async (name) => (await query(inspect(name)))[0];
  const write = (from, method, args = [], value = 0n) =>
    send(from, order(world, method, args, value), method);
  const clock = async (seconds) => {
    await advance(seconds);
    await write(player, "tick");
  };
  const proof = (name) => {
    const row = proofs[name];
    assert(row, "Missing proof " + name);
    return [row.proof, row.signals.map(BigInt)];
  };
  const junk = async (who, name) => {
    const [bytes, [hash, biome]] = proof("biome:" + name);
    assert.equal(key(name), hash);
    await write(who, "addJunkBls", [hash, biome, bytes], fee);
    const p = await planet(name);
    assert.equal(p.owner, who);
    assert.equal(p.junkOwner, who);
    console.log(name, "registered", Number(p.level), p.planetType);
    return p;
  };
  const moveArgs = (
    from,
    to,
    population,
    silver = 0n,
    materials = [],
    artifact = 0n,
  ) => [
    ...proof(from + ":" + to),
    population,
    silver,
    artifact,
    0n,
    encodeAbiParameters(
      parseAbiParameters("(uint8 resourceId,uint256 amount)[]"),
      [materials],
    ),
  ];
  const move = async (who, from, to, population, silver, materials, artifact) =>
    write(
      who,
      "moveBls",
      moveArgs(from, to, population, silver, materials, artifact),
      fee,
    );
  const capture = async (who, from, to) => {
    await clock(2400);
    const origin = await planet(from);
    await move(who, from, to, (origin.population * 9n) / 10n);
    await clock(2400);
    const target = await planet(to);
    assert.equal(
      target.owner,
      who,
      "Capture of " + to + " incomplete. Population " + target.population,
    );
    return junk(who, to);
  };
  return {
    ...ctx,
    points,
    fee,
    key,
    inspect,
    planet,
    write,
    clock,
    proof,
    junk,
    moveArgs,
    move,
    capture,
  };
}

export async function open(ctx) {
  const { world, owner, write, proof, junk, key, fee } = ctx;
  await rejects(other, order(world, "unpause"), "non-owner launch");
  await rejects(
    other,
    order(world, "spawnPlayerBls", proof("spawn:c")),
    "spawn before launch",
  );
  await rejects(
    other,
    order(world, "updateSilverBurnBps", [999]),
    "non-owner burn update",
  );
  await rejects(other, order(world, "endGame"), "non-owner end");
  await write(owner, "unpause");
  const [owned, identity] = await query(balance(other, nft), handle(other));
  assert.equal(owned, 0n);
  assert.equal(identity, "");
  for (const [wallet, name] of [
    [other, "c"],
    [player, "a"],
    [agent, "b"],
  ]) {
    await write(wallet, "registerPlayer", ["fork-" + name, wallet]);
    const [data, signals] = proof("spawn:" + name);
    const wrong = [...signals];
    wrong[3] ^= 1n;
    await rejects(
      wallet,
      order(world, "spawnPlayerBls", [data, wrong]),
      "wrong map",
    );
    await write(wallet, "spawnPlayerBls", [data, signals]);
    await advance(3);
    await junk(wallet, name);
    const [[spawn]] = await query(record(world, "SpawnPlanet", [word(wallet)]));
    assert.equal(BigInt(spawn), key(name));
  }
  await write(player, "changePlayerName", ["pilot-A"]);
  await write(player, "revealLocationBls", proof("reveal:a"), fee);
  await write(owner, "pause");
  await rejects(other, order(world, "tick"), "tick while paused");
  await rejects(
    player,
    order(world, "setPlanetEmoji", [key("a"), "X"], fee),
    "paused play",
  );
  await write(owner, "unpause");
  await write(player, "buyJunk", [2n], parseEther("0.003"));
  await write(player, "buyGPTTokens", [3n], parseEther("0.00003"));
  await write(player, "sendGPTTokens", [agent, 1n]);
  await write(agent, "spendGPTTokens", [1n]);
  await write(player, "setPlanetEmoji", [key("a"), "🌍"], fee);
  const [[allocation], [credits]] = await query(
    record(world, "PlayerJunkLimit", [word(player)]),
    record(world, "GPTTokens", [word(player)]),
  );
  assert.equal(BigInt(allocation), 2000n);
  assert.equal(BigInt(credits), 2n);
}

export async function delegation(ctx) {
  const { world, write, fee, key, moveArgs } = ctx;
  await rejects(
    player,
    order(world, "changeBurnerWallet", [signer]),
    "burner without consent",
  );
  await write(signer, "authorizeBurnerFor", [player]);
  await write(player, "changeBurnerWallet", [signer]);
  const via = (target, call) =>
    payload(
      world,
      "callFrom(address,bytes32,bytes) payable",
      [player, id("sy", "df", target), call],
      fee,
    );
  const emoji = via(
    "PlanetEmojiSyste",
    payload(world, "setPlanetEmoji(uint256,string)", [key("a"), "⭐"]).data,
  );
  await send(signer, emoji, "burner play");
  await rejects(
    signer,
    via(
      "PlayerSystem",
      payload(world, "changeBurnerWallet(address)", [other]).data,
    ),
    "burner key rotation",
  );
  await write(player, "changeBurnerWallet", [player]);
  await rejects(signer, emoji, "revoked burner");
  const expires = (await block()).timestamp + 3600n;
  const init = payload(world, "authorize(address,uint64)", [signer, expires]);
  await send(
    player,
    payload(world, "registerDelegation(address,bytes32,bytes)", [
      signer,
      id("sy", "df", "BrowserSession"),
      init.data,
    ]),
    "browser grant",
  );
  const launch = via(
    "MoveSystem",
    payload(
      world,
      "moveBls(bytes,uint256[11],uint256,uint256,uint256,uint256,bytes)",
      moveArgs("a", "shop", 30000n),
    ).data,
  );
  await send(signer, launch, "browser BLS fleet");
  const recall = via(
    "MoveSystem",
    payload(world, "revertMove(uint64,bytes32)", [1n, word(key("shop"))]).data,
  );
  await send(signer, recall, "browser recall");
  await send(
    player,
    payload(world, "unregisterDelegation(address)", [signer]),
    "browser revoke",
  );
  await rejects(signer, launch, "revoked browser session");
}

export async function guild(ctx) {
  const { write, clock } = ctx;
  await clock(14401);
  await write(player, "createGuild", ["fork"], parseEther("0.02"));
  await write(player, "inviteToGuild", [agent]);
  await write(agent, "acceptInvitation", [1]);
  await write(other, "applyToGuild", [1]);
  await write(player, "approveApplication", [other]);
  await write(player, "setMemberRole", [agent, 2]);
  await write(agent, "setGrant", [2]);
  const delegated = (system, signature, args) =>
    payload(ctx.world, "callFrom(address,bytes32,bytes) payable", [
      player,
      id("sy", "df", system),
      payload(ctx.world, signature, args).data,
    ]);
  const emoji = delegated(
    "PlanetEmojiSyste",
    "setPlanetEmoji(uint256,string)",
    [ctx.key("a"), "🌍"],
  );
  await rejects(agent, emoji, "guild without a grant");
  await write(player, "setGrant", [2]);
  await rejects(other, emoji, "guild member below required role");
  await send(agent, emoji, "guild officer authorized");
  await rejects(
    agent,
    delegated("PlayerSystem", "changeBurnerWallet(address)", [signer]),
    "guild cannot rotate burner",
  );
  await rejects(
    agent,
    delegated("AdminSystem", "updateSilverBurnBps(uint16)", [1]),
    "guild cannot administer World",
  );
  await write(player, "setGrant", [0]);
  await rejects(agent, emoji, "revoked guild grant");
  await write(player, "kickMember", [other]);
  await write(player, "transferGuildLeadership", [agent]);
  await write(player, "leaveGuild");
  await write(agent, "disbandGuild");
}

export async function colonies(ctx) {
  const { capture } = ctx;
  await capture(player, "a", "shop");
  await capture(agent, "b", "shopB");
  await capture(player, "shop", "mine");
  await capture(player, "mine", "rip");
  await capture(agent, "shopB", "ripB");
}
if (process.argv[1]?.endsWith("/play.mjs"))
  await rehearsal(async () => {
    const ctx = await loadRound(process.argv.slice(2));
    await open(ctx);
    await delegation(ctx);
    await guild(ctx);
    await colonies(ctx);
  });
