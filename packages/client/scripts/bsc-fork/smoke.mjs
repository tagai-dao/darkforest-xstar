// One fresh game on the current BSC snapshot. All writes use the guarded loopback transport.
import { sponsor, transferNft } from "./assets.mjs";
import assert from "node:assert/strict";
import { parseEther, zeroAddress } from "viem";
import {
  game,
  nft,
  order,
  query,
  record,
  rehearsal,
  rejects,
  send,
  advance,
} from "./chain.mjs";
import { assets, player, agent, nftOwner, unlock } from "./assets.mjs";
import { loadRound, delegation } from "./play.mjs";
import { buy, claim, convert, lock } from "./economy.mjs";
import { checkListing } from "./listed.mjs";

await rehearsal(async () => {
  const ctx = await loadRound(process.argv.slice(2));
  const { world, owner, locker, fee, key, proof, write, clock, capture } = ctx;
  assert.notEqual(ctx.pool, zeroAddress);
  assert.equal(ctx.bound, ctx.pool);
  await assets(world);
  // Listing simulation is isolated from the subsequent game by its own snapshot.
  await checkListing();
  await rejects(
    agent,
    order(world, "spawnPlayerBls", proof("spawn:a")),
    "pre-launch spawn",
  );
  await write(owner, "unpause");
  await write(player, "registerPlayer", ["collector", player]);
  await write(player, "spawnPlayerBls", proof("spawn:a"));
  await advance(1);
  await ctx.junk(player, "a");
  await write(player, "revealLocationBls", proof("reveal:a"), fee);
  await delegation(ctx);
  await capture(player, "a", "shop");
  await capture(player, "shop", "far");
  await buy(ctx, player, "shop", 2, 2000);
  await clock(3600);
  const source = await ctx.planet("shop");
  await ctx.move(player, "shop", "far", (source.population * 8n) / 10n, 80000n);
  await clock(2400);
  await convert(ctx, player, "far", 40000n);
  await lock(ctx, player, 6n);
  await convert(ctx, player, "far", 40000n);
  await write(owner, "updateSilverBurnBps", [123]);
  const amount = await buy(ctx, player, "shop", 0, 123);
  assert.equal(amount, parseEther("987.7"));
  await write(owner, "pause");
  await rejects(
    player,
    unlock(locker, 6n),
    "beneficiary cannot withdraw while paused",
  );
  await write(owner, "endGame");
  await rejects(owner, order(world, "unpause"), "permanent end");
  await send(sponsor(6n), unlock(locker, 6n), "release game NFT");
  await send(
    sponsor(6n),
    transferNft(sponsor(6n), player, 6n),
    "return fixture NFT",
  );
  await claim(ctx, player, false);
  const [holder, ended, [burned]] = await query(
    nftOwner(6n, nft),
    game(world, "gameEnded"),
    record(world, "SilverBurnStats"),
  );
  assert.deepEqual(
    [holder, ended, BigInt(burned)],
    [player, true, parseEther("12.3")],
  );
  console.log("Game complete", world, "pool", ctx.pool, "burned 12.3 AIPRO");
});
