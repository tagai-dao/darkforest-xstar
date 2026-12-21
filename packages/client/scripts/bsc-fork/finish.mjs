import { sponsor, transferNft } from "./assets.mjs";
import assert from "node:assert/strict";
import { parseEther, zeroAddress } from "viem";
import {
  query,
  record,
  game,
  order,
  word,
  send,
  rejects,
  advance,
  rehearsal,
  addressOf,
} from "./chain.mjs";
import {
  agent,
  player,
  other,
  signer,
  nftOwner,
  stakeStatus,
  deposit,
  unlock,
} from "./assets.mjs";
import { loadRound } from "./play.mjs";
import { rewards } from "./economy.mjs";

export async function finish(ctx) {
  const {
    owner,
    locker,
    world,
    pool,
    write,
    fee,
    key,
    proof,
    moveArgs,
    inspect,
  } = ctx;
  const [far, [collectionData], [burn], pendingA, pendingB] = await query(
    inspect("far"),
    record(world, "ArtifactNFT"),
    record(world, "SilverBurnStats"),
    rewards(pool, player),
    rewards(pool, agent),
  );
  assert.equal(BigInt(burn), parseEther("3450"));
  assert.equal(far.artifactStorage.number, 1n);
  assert.equal(far.owner, player);
  const artifactId = far.artifactStorage.artifacts;
  const collection = addressOf(collectionData);
  assert(pendingA[1] > 0n && pendingB[1] > 0n);
  await rejects(
    player,
    order(world, "clearJunk", [key("far")], fee),
    "abandonment with an artifact",
  );
  await write(other, "clearJunk", [key("c")], fee);
  const [cleared] = await query(inspect("c"));
  assert.equal(cleared.owner, zeroAddress);
  assert.equal(cleared.junkOwner, zeroAddress);
  await rejects(player, order(world, "endGame"), "non-owner finish");
  await write(owner, "pause");
  await rejects(player, unlock(locker, 6n), "beneficiary cannot withdraw");
  await rejects(
    signer,
    order(world, "registerPlayer", ["paused", signer]),
    "registration while paused",
  );
  await write(owner, "endGame");
  const recipient = game(world, "finalArtifactOwner", [key("far"), artifactId]);
  const [done, [ticker], claimant] = await query(
    game(world, "gameEnded"),
    record(world, "Ticker"),
    recipient,
  );
  assert(done && ticker.endsWith("01"));
  assert.equal(claimant, player);
  await advance(86400);
  for (const [from, method, args = [], value = 0n] of [
    [owner, "unpause"],
    [owner, "endGame"],
    [owner, "updateTickRate", [1n]],
    [owner, "updateSilverBurnBps", [1234]],
    [owner, "updateEntryFee", [1n]],
    [signer, "registerPlayer", ["late", signer]],
    [signer, "spawnPlayerBls", proof("spawn:c")],
    [player, "tick"],
    [player, "changePlayerName", ["late"]],
    [player, "moveBls", moveArgs("a", "shop", 30000n), fee],
    [player, "depositArtifact", [key("far"), artifactId]],
    [player, "withdrawSilver", [key("rip"), 1000n], fee],
    [player, "withdrawMaterial", [key("rip"), 3, 1000n], fee],
    [player, "buySilver", [key("shop"), 0, 1n, 1n], fee],
    [player, "spendGPTTokens", [1n]],
    [player, "sendGPTTokens", [agent, 1n]],
    [player, "createGuild", ["postgame"], parseEther("0.02")],
    [player, "setPlanetEmoji", [key("a"), "X"], fee],
    [player, "clearJunk", [key("mid")], fee],
  ])
    await rejects(from, order(world, method, args, value), "ended " + method);
  const withdraw = order(world, "withdrawArtifact", [key("far"), artifactId]);
  await rejects(agent, withdraw, "other player artifact claim");
  await send(player, withdraw, "final artifact claim");
  await rejects(player, withdraw, "repeat artifact claim");
  for (const [who, id] of [
    [player, 6n],
    [agent, 7n],
  ]) {
    const tx = unlock(locker, id);
    await rejects(other, tx, "foreign NFT unlock");
    await send(sponsor(id), tx, "unlock " + id);
    await send(
      sponsor(id),
      transferNft(sponsor(id), who, id),
      "return fixture NFT",
    );
    await rejects(who, tx, "repeat NFT unlock");
    await rejects(
      who,
      deposit(locker, id, sponsor(id)),
      "stake in closed World",
    );
  }
  const [
    nftA,
    nftB,
    lockedA,
    lockedB,
    artOwner,
    claimAfter,
    [exit],
    [after],
    [finalBurn],
    rA,
    rB,
  ] = await query(
    nftOwner(6n),
    nftOwner(7n),
    stakeStatus(locker, player),
    stakeStatus(locker, agent),
    nftOwner(artifactId, collection),
    recipient,
    record(world, "ArtifactExit", [word(artifactId)]),
    record(world, "Ticker"),
    record(world, "SilverBurnStats"),
    rewards(pool, player),
    rewards(pool, agent),
  );
  assert.deepEqual(
    [
      nftA,
      nftB,
      lockedA,
      lockedB,
      artOwner,
      claimAfter,
      addressOf(exit),
      after,
      finalBurn,
      rA[1],
      rB[1],
    ],
    [
      player,
      agent,
      false,
      false,
      player,
      zeroAddress,
      player,
      ticker,
      burn,
      pendingA[1],
      pendingB[1],
    ],
  );
  console.log(
    "Closed",
    world,
    "claimed",
    artifactId,
    "frozen burn",
    BigInt(burn),
    "claimable game rewards",
    rA[1],
    rB[1],
  );
}

if (process.argv[1]?.endsWith("/finish.mjs"))
  await rehearsal(async () => finish(await loadRound(process.argv.slice(2))));
