import assert from "node:assert/strict";
import { zeroAddress } from "viem";
import {
  query,
  game,
  order,
  record,
  system,
  addressOf,
  word,
  send,
  rejects,
  saved,
  restore,
  advance,
  rehearsal,
} from "./chain.mjs";
import { agent, player, other, approve, nftOwner } from "./assets.mjs";
import { buy } from "./economy.mjs";
import { loadRound } from "./play.mjs";

export async function discover(ctx) {
  const { capture, write, fee, key, proof } = ctx;
  await capture(player, "mine", "relay");
  await capture(player, "relay", "mid");
  await capture(player, "mid", "forge");
  await write(player, "prospectPlanet", [key("forge")], fee);
  await advance(3);
  await write(player, "findArtifactBls", proof("biome:forge"), fee);
}

async function claims(ctx, site, artifactId, recipient, collection) {
  const { world, owner, write, key } = ctx;
  const snap = await saved();
  try {
    await write(owner, "endGame");
    await advance(86400);
    const [claimant] = await query(
      game(world, "finalArtifactOwner", [key(site), artifactId]),
    );
    assert.equal(claimant, recipient);
    const tx = order(world, "withdrawArtifact", [key(site), artifactId]);
    await rejects(other, tx, "third-party artifact claim");
    await send(recipient, tx, "claim " + site);
    const [after, holder] = await query(
      game(world, "finalArtifactOwner", [key(site), artifactId]),
      nftOwner(artifactId, collection),
    );
    assert.equal(after, zeroAddress);
    assert.equal(holder, recipient);
    await rejects(recipient, tx, "duplicate artifact claim");
  } finally {
    await restore(snap);
  }
}

export async function artifacts(ctx) {
  const { world, write, fee, key, planet, move, clock, capture } = ctx;
  const [foundry, [collectionData], [portalData]] = await query(
    ctx.inspect("forge"),
    record(world, "ArtifactNFT"),
    system(world, "ArtifactPortalSy"),
  );
  const collection = addressOf(collectionData),
    portal = addressOf(portalData);
  const artifactId = foundry.artifactStorage.artifacts;
  assert(artifactId > 0n && foundry.artifactStorage.number === 1n);
  const [artifact] = await query(game(world, "readArtifact", [artifactId]));
  console.log(
    "discovered",
    artifactId,
    artifact.artifactIndex,
    artifact.rarity,
  );
  if (artifact.artifactIndex === 5n) {
    await write(
      player,
      "activateArtifact",
      [key("forge"), artifactId, word(key("relay"))],
      fee,
    );
    await claims(ctx, "forge", artifactId, player, collection);
    await write(player, "shutdownArtifact", [key("forge"), artifactId], fee);
    await clock(14401);
  } else await claims(ctx, "forge", artifactId, player, collection);
  await buy(ctx, player, "relay", 2, 2000);
  await write(player, "upgradePlanet", [key("relay"), 2n, 0n, 0n], fee);
  await capture(player, "relay", "far");
  async function transport(source, target) {
    await clock(4000);
    const origin = await planet(source);
    await move(
      player,
      source,
      target,
      (origin.population * 9n) / 10n,
      0n,
      [],
      artifactId,
    );
  }
  await transport("forge", "mid");
  await claims(ctx, "mid", artifactId, player, collection);
  await transport("mid", "relay");
  await clock(4000);
  const diverted = await saved();
  try {
    await transport("relay", "rip");
    await clock(4000);
    await move(player, "rip", "ripB", 140000n, 0n, [], artifactId);
    await claims(ctx, "ripB", artifactId, player, collection);
    await clock(1800);
    assert.equal((await planet("ripB")).owner, agent);
    await claims(ctx, "ripB", artifactId, agent, collection);
  } finally {
    await restore(diverted);
  }

  await transport("relay", "far");
  await clock(4000);
  if (artifact.rarity >= Number((await planet("far")).level)) {
    await claims(ctx, "far", artifactId, player, collection);
    console.log("Active extraction unavailable for this rarity");
    return;
  }
  await write(player, "withdrawArtifact", [key("far"), artifactId]);
  const deposit = order(world, "depositArtifact", [key("far"), artifactId]);
  await rejects(player, deposit, "unapproved artifact deposit");
  await send(
    player,
    approve(collection, portal, artifactId),
    "approve pinned Portal",
  );
  await rejects(player, deposit, "withdrawal cooldown");
  await advance(7200);
  await send(player, deposit, "deposit NFT");
  const [holder] = await query(nftOwner(artifactId, collection));
  assert.equal(holder, world);
  await claims(ctx, "far", artifactId, player, collection);
}
if (process.argv[1]?.endsWith("/artifacts.mjs"))
  await rehearsal(async () => {
    const ctx = await loadRound(process.argv.slice(2));
    await discover(ctx);
    await artifacts(ctx);
  });
